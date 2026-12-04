import { Effect } from "effect";
import { chatRequestSchema, resolveChatNotes } from "../../../../../../lib/ai/chat";
import { chatWithOpenAI } from "../../../../../../lib/ai/chat-provider";
import { AIQuotaError, apiConfiguration, reserveAPIRequest } from "../../../../../../lib/ai/openai-api";
import { supabaseServer } from "../../../../../../lib/supabase/server";
import { getBoard } from "../../../../../../lib/foundation/services";
import { AppError } from "../../../../../../lib/foundation/contracts";
import { mutationOrigin, readJSON } from "../../../../../../lib/foundation/http";
export const runtime = "nodejs";
export const maxDuration = 100;
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!mutationOrigin(request)) return Response.json({ error: "Invalid request origin." }, { status: 403 });
  return Effect.runPromise(Effect.match(Effect.gen(function* () {
    const { id } = yield* Effect.promise(() => context.params);
    const client = yield* Effect.tryPromise({ try: supabaseServer, catch: () => new AppError("Database is unavailable.", 503) });
    const saved = yield* getBoard(client, id);
    if (!saved.canEdit) return yield* Effect.fail(new AppError("Editor access is required to use this board's assistant.", 403));
    const body = yield* readJSON(request, 160000);
    const input = yield* Effect.try({ try: () => chatRequestSchema.parse(body), catch: () => new AppError("Enter a valid message and choose up to 20 notes.", 400) });
    const notes = yield* resolveChatNotes(saved.document, input.noteIds);
    yield* apiConfiguration();
    yield* reserveAPIRequest(client, id);
    return yield* chatWithOpenAI(input, notes, request.signal);
  }), {
    onSuccess: result => Response.json(result, { headers: { "Cache-Control": "private, no-store" } }),
    onFailure: error => Response.json({ error: error.message }, { status: error instanceof AppError ? error.status : 503, headers: { "Cache-Control": "private, no-store", ...(error instanceof AIQuotaError ? { "Retry-After": String(error.retryAfter) } : {}) } }),
  }));
}
