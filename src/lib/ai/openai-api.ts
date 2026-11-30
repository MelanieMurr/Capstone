import OpenAI from "openai";
import { Effect } from "effect";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "../foundation/contracts";
import { prompts, requestSchema, responseSchema, validateResult } from "./evaluation";

export function apiConfiguration() {
  return Effect.try({ try: () => {
    const key = process.env.OPENAI_API_KEY?.trim();
    if (!key || process.env.OPENAI_AI_ENABLED !== "true") throw new AppError("The board assistant is not configured yet. Please contact the project owner.", 503);
    return { key, model: process.env.OPENAI_MODEL?.trim() || "gpt-5.4-mini" };
  }, catch: (error) => error instanceof AppError ? error : new AppError("AI configuration is unavailable.", 503) });
}

export class AIQuotaError extends AppError {
  constructor(message: string, public readonly retryAfter: number) { super(message, 429); }
}

export const reserveAPIRequest = (client: SupabaseClient, boardId: string) => Effect.tryPromise({
  try: async () => {
    const { data, error } = await client.rpc("reserve_board_ai_request", { target_board: boardId });
    if (error) throw new AppError("AI usage limits are unavailable. Please try again later.", 503);
    const result = z.object({ allowed: z.boolean(), retryAfter: z.number().int().nonnegative(), message: z.string() }).parse(data);
    if (!result.allowed) throw new AIQuotaError(result.message, result.retryAfter);
  }, catch: (error) => error instanceof AppError ? error : new AppError("AI usage limits are unavailable. Please try again later.", 503),
});

export function evaluateWithOpenAI(input: unknown, signal?: AbortSignal) {
  return Effect.gen(function* () {
    const request = yield* Effect.try({ try: () => requestSchema.parse(input), catch: () => new AppError("Invalid AI request.", 400) });
    const config = yield* apiConfiguration();
    const response = yield* Effect.tryPromise({ try: async () => {
      // Explicit endpoint and credentials: do not inherit a local subscription, proxy URL or project override.
      const client = new OpenAI({ apiKey: config.key, baseURL: "https://api.openai.com/v1", maxRetries: 0,
        timeout: 80_000, organization: null, project: null, logLevel: "off" });
      return await client.responses.create({ model: config.model, store: false, max_output_tokens: 4000,
        ...(config.model.startsWith("gpt-5") ? { reasoning: { effort: "low" as const } } : {}),
        instructions: `${prompts.grounded}\nThe user selected ${request.operation}. Return all three fields: categories, summary and actionItems. Keep the summary under 300 words and suggest at most 10 concise actions.`,
        input: [{ role: "user", content: JSON.stringify({ notes: request.notes }) }],
        text: { format: { type: "json_schema", name: "board_analysis", strict: true, schema: z.toJSONSchema(responseSchema) } },
      }, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(80_000)]) : AbortSignal.timeout(80_000) });
    }, catch: (error) => {
      if (error instanceof OpenAI.APIError) {
        if (error.status === 429) return new AppError("The AI provider's usage or credit limit was reached. Please try later or contact the project owner.", 429);
        if (error.status === 401 || error.status === 403) return new AppError("The AI provider configuration needs attention from the project owner.", 503);
      }
      return new AppError("The AI request failed or timed out. No content was inserted. Please try again later.", 502);
    } });
    if (response.status !== "completed" || !response.output_text) return yield* Effect.fail(new AppError("AI returned an incomplete or refused response. No content was inserted.", 502));
    const result = yield* validateResult(response.output_text, request.notes).pipe(Effect.mapError(() => new AppError("AI returned an invalid analysis. No content was inserted.", 502)));
    return { result, source: "openai-api", model: config.model };
  });
}
