import { Effect } from "effect";
import { z } from "zod";
import type { BoardDocument } from "../board/model";
import { AppError } from "../foundation/contracts";

export const chatMessageSchema = z.strictObject({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(10000),
}).refine(message => message.role !== "user" || message.content.length <= 4000, "Keep your message under 4,000 characters.");
export type ChatMessage = z.infer<typeof chatMessageSchema>;
export const chatRequestSchema = z.strictObject({
  messages: z.array(chatMessageSchema).min(1).max(25),
  noteIds: z.array(z.uuid()).max(20).refine(ids => new Set(ids).size === ids.length, "Select each note once."),
}).superRefine((input, ctx) => {
  if (input.messages.length % 2 !== 1 || input.messages.some((message, index) => message.role !== (index % 2 === 0 ? "user" : "assistant"))) {
    ctx.addIssue({ code: "custom", message: "Send complete conversation turns followed by your new message." });
  }
  if (input.messages.reduce((total, message) => total + message.content.length, 0) > 32000) {
    ctx.addIssue({ code: "custom", message: "This conversation is too long. Start a new chat." });
  }
});
export type ChatRequest = z.infer<typeof chatRequestSchema>;
export const chatReplySchema = z.strictObject({ reply: z.string().trim().min(1).max(10000) });

/** Keep complete recent exchanges; never send half a turn or hidden system roles. */
export const prepareChat = (history: readonly ChatMessage[], prompt: string, noteIds: readonly string[]) => Effect.try({
  try: () => {
    const current = chatMessageSchema.parse({ role: "user", content: prompt });
    let previous = history.slice(-24);
    while (previous.length && previous.reduce((total, message) => total + message.content.length, 0) + current.content.length > 32000) previous = previous.slice(2);
    return chatRequestSchema.parse({ messages: [...previous, current], noteIds });
  }, catch: () => new Error("Enter a message of 1–4,000 characters and select up to 20 notes."),
});

/** Context comes from the authorized saved board, never arbitrary client-supplied text. */
export const resolveChatNotes = (board: BoardDocument, ids: readonly string[]) => Effect.try({
  try: () => {
    const notes = ids.map(id => {
      const note = board.objects.find(object => object.id === id);
      if (!note || note.type !== "sticky-note") throw new AppError("A selected note is no longer on this board. Review your selection.", 409);
      if (note.text.length > 2000) throw new AppError("A selected note is too long. Choose notes under 2,000 characters.", 400);
      return { id: note.id, text: note.text };
    });
    if (notes.reduce((total, note) => total + note.text.length, 0) > 12000) throw new AppError("Choose a smaller set of notes for this message.", 400);
    return notes;
  }, catch: error => error instanceof AppError ? error : new AppError("Could not read selected notes.", 400),
});

export const requestChat = (boardId: string, payload: ChatRequest, signal: AbortSignal) => Effect.tryPromise({
  try: async () => {
    const response = await fetch(`/api/boards/${encodeURIComponent(boardId)}/ai/chat`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      signal: AbortSignal.any([signal, AbortSignal.timeout(95000)]),
    });
    const body: unknown = await response.json().catch(() => { throw new Error("The assistant returned an unreadable reply. Please try again."); });
    if (!response.ok) {
      const failure = z.object({ error: z.string() }).safeParse(body);
      throw new Error(failure.success ? failure.data.error : "Couldn't send your message. Please try again.");
    }
    const result = chatReplySchema.safeParse(body);
    if (!result.success) throw new Error("The assistant returned an unreadable reply. Please try again.");
    return result.data.reply;
  }, catch: cause => signal.aborted ? new Error("Response stopped.") : cause instanceof Error && (cause.name === "TimeoutError" || cause.name === "AbortError") ? new Error("The assistant took too long to reply. Please try again.") : new Error(cause instanceof Error ? cause.message : "Couldn't reach the assistant. Please try again."),
});
