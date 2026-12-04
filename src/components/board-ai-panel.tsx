"use client";

import { useEffect, useRef, useState } from "react";
import { Effect } from "effect";
import type { BoardDocument } from "../lib/board/model";
import { operationSchema } from "../lib/ai/evaluation";
import type { AIOperation, AIResult } from "../lib/ai/evaluation";
import { requestBoardAI } from "../lib/ai/board-request";
import type { SubmittedNote } from "../lib/ai/categorization";
import BoardAIChat from "./board-ai-chat";
import ChatGPTConnectionPanel from "./chatgpt-connection";
import type { ChatGPTSelection } from "./chatgpt-connection";

type Preview = { operation: AIOperation; notes: SubmittedNote[]; result: AIResult };
const labels = { categorize: "categorization", summary: "summary", "action-items": "action items" };

export default function BoardAIPanel({ board, savedBoardId, onConfirmResult, onAddReply, editingDisabled = false }: {
  onAddReply?: ((text: string) => Effect.Effect<void, Error>) | undefined;
  board: BoardDocument;
  savedBoardId?: string | undefined;
  editingDisabled?: boolean;
  onConfirmResult: (operation: AIOperation, input: unknown, notes: SubmittedNote[]) => Effect.Effect<void, Error>;
}) {
  const [mode,setMode]=useState<"chat"|"tools">("chat");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [operation, setOperation] = useState<AIOperation>("summary");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [provider, setProvider] = useState<"openai-api" | "chatgpt" | "local-codex">("openai-api");
  const [connection, setConnection] = useState<ChatGPTSelection | null>(null);
  const inFlight = useRef(false);
  const generation = useRef(0);
  useEffect(() => () => { generation.current++; }, []);
  useEffect(() => { setPreview(null); setMessage(""); setFailed(false); }, [connection?.connectionId, connection?.model]);
  const notes = board.objects.filter((object) => object.type === "sticky-note");
  const selectedCount = notes.filter((note) => selectedIds.includes(note.id)).length;
  function clearPreview() { setPreview(null); setMessage(""); setFailed(false); }
  async function submit() {
    if (inFlight.current || editingDisabled || (provider === "openai-api" && !savedBoardId)) return;
    const attempt = ++generation.current;
    inFlight.current = true; setBusy(true); clearPreview();
    setMessage(provider === "openai-api" ? "Analyzing your selected notes…" : provider === "chatgpt" ? "Sending your selected notes using your ChatGPT plan…" : "Sending your selected notes to local Codex…");
    const chosen = operation;
    try {
      await Effect.runPromise(Effect.match(requestBoardAI(board, selectedIds, chosen, savedBoardId, { provider, ...(provider === "chatgpt" && connection ? connection : {}) }), {
        onFailure: (error) => { if (attempt === generation.current) { setFailed(true); setMessage(error.message); } },
        onSuccess: ({ result, notes: submitted }) => {
          if (attempt !== generation.current) return;
          setPreview({ operation: chosen, notes: submitted, result });
          setMessage("Response validated. Review before confirming; your board has not changed.");
        },
      }));
    } finally { inFlight.current = false; if (attempt === generation.current) setBusy(false); }
  }
  function confirm() {
    if (inFlight.current || editingDisabled || !preview) return;
    inFlight.current = true;
    try {
      Effect.runSync(Effect.match(onConfirmResult(preview.operation, preview.result, preview.notes), {
        onFailure: (error) => { setFailed(true); setMessage(error.message); },
        onSuccess: () => { setPreview(null); setFailed(false); setMessage("AI content added below your existing objects. Check board status for saving and synchronization."); },
      }));
    } finally { inFlight.current = false; }
  }
  return <div className="assistant-panel"><div className="assistant-mode-tabs" role="tablist" aria-label="Assistant mode" onKeyDown={event=>{
    if(!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;
    event.preventDefault();const next=event.key==="Home"?"chat":event.key==="End"?"tools":mode==="chat"?"tools":"chat";
    setMode(next);const host=event.currentTarget;Effect.runSync(Effect.sync(()=>host.querySelector<HTMLButtonElement>(`#assistant-${next}-tab`)?.focus()));
  }}>
    <button id="assistant-chat-tab" role="tab" tabIndex={mode==="chat"?0:-1} aria-selected={mode==="chat"} aria-controls="assistant-chat-content" onClick={()=>setMode("chat")}>Chat</button>
    <button id="assistant-tools-tab" role="tab" tabIndex={mode==="tools"?0:-1} aria-selected={mode==="tools"} aria-controls="assistant-tools-content" onClick={()=>setMode("tools")}>Board tools</button>
  </div><div id="assistant-chat-content" role="tabpanel" aria-labelledby="assistant-chat-tab" hidden={mode!=="chat"}><BoardAIChat key={savedBoardId??board.boardId} board={board} savedBoardId={savedBoardId} editingDisabled={editingDisabled} onAddReply={onAddReply}/></div>
  <section id="assistant-tools-content" role="tabpanel" aria-labelledby="assistant-tools-tab" hidden={mode!=="tools"} className="panel-content">
    <span className="eyebrow">YOUR BOARD ASSISTANT</span><h2>Explore your notes</h2>
    <p>Choose sticky notes and an operation. Results are previews until you confirm.</p>
    <label className="field">AI provider<select aria-label="AI provider" disabled={busy} value={provider} onChange={(event) => {
      Effect.runSync(Effect.match(Effect.try({ try: () => event.target.value === "openai-api" ? "openai-api" as const : event.target.value === "chatgpt" ? "chatgpt" as const : event.target.value === "local-codex" ? "local-codex" as const : (() => { throw new Error("Invalid provider."); })(), catch: () => new Error("Choose a valid AI provider.") }), {
        onSuccess: (value) => { setProvider(value); clearPreview(); }, onFailure: (error) => { setFailed(true); setMessage(error.message); },
      }));
    }}><option value="openai-api">CoCanvas AI</option>{process.env.NODE_ENV !== "production" && <><option value="chatgpt">ChatGPT subscription (local)</option><option value="local-codex">Local Codex CLI</option></>}</select></label>
    {provider === "openai-api" ? null : provider === "chatgpt" ? <ChatGPTConnectionPanel onChange={setConnection} disabled={busy} /> : <p>Uses the Codex CLI account signed in on this computer. This is an explicit provider choice; requests never fall back to API-key billing.</p>}
    {editingDisabled && <p>Board editing is paused. You can connect ChatGPT now; AI generation and insertion become available when you have an active editor connection.</p>}
    {provider === "openai-api" && !savedBoardId && <p>Open a saved board to use CoCanvas AI.</p>}
    <fieldset disabled={busy || editingDisabled || (provider === "openai-api" && !savedBoardId)}>
      <legend>Select sticky notes</legend>
      {!notes.length && <p>Add a sticky note to get started.</p>}
      {notes.map((note) => <label key={note.id} style={{ display: "flex", gap: 8, alignItems: "flex-start", marginBottom: 12, overflowWrap: "anywhere" }}>
        <input type="checkbox" checked={selectedIds.includes(note.id)} aria-label={`Include note: ${note.text.trim() || "Empty note"}`} onChange={() => {
          setSelectedIds((ids) => ids.includes(note.id) ? ids.filter((id) => id !== note.id) : [...ids, note.id]); clearPreview();
        }} /><span>{note.text.trim() || "Empty note"}</span>
      </label>)}
      <p>{selectedCount} selected · Maximum 20 notes / 12,000 characters for CoCanvas AI</p>
      <button type="button" className="button" onClick={() => { setSelectedIds([]); clearPreview(); }}>Clear selection</button>
      <label className="field">AI operation<select value={operation} onChange={(event) => {
        Effect.runSync(Effect.match(Effect.try({ try: () => operationSchema.parse(event.target.value), catch: () => new Error("Choose a valid operation.") }), {
          onSuccess: (value) => { setOperation(value); clearPreview(); }, onFailure: (error) => { setFailed(true); setMessage(error.message); },
        }));
      }}><option value="categorize">Categorize notes</option><option value="summary">Generate summary</option><option value="action-items">Generate action items</option></select></label>
      <button type="button" className="button primary" disabled={!selectedCount || (provider === "chatgpt" && !connection)} onClick={submit}>{busy ? "Working…" : "Run AI request"}</button>
    </fieldset>
    {message && <p role={failed ? "alert" : "status"}>{message}</p>}
    {preview && <section aria-label="AI response"><h3>Review {labels[preview.operation]}</h3>
      <p>Based on {preview.notes.length} submitted notes. Later source changes require a new request.</p>
      {preview.operation === "summary" && <p style={{ whiteSpace: "pre-wrap" }}>{preview.result.summary}</p>}
      {preview.operation === "categorize" && <><p>Confirmation creates headings and categorized copies. Original notes stay unchanged.</p><ul>{preview.result.categories.map((category, index) => <li key={index}><strong>{category.name}</strong><ul>{category.noteIds.map((id) => <li key={id}>{preview.notes.find((note) => note.id === id)?.text}</li>)}</ul></li>)}</ul></>}
      {preview.operation === "action-items" && (preview.result.actionItems.length ? <ul>{preview.result.actionItems.map((item, index) => <li key={index}>{item.text}<small style={{ display: "block" }}>Sources: {item.sourceNoteIds.map((id) => preview.notes.find((note) => note.id === id)?.text).join(" · ")}</small></li>)}</ul> : <p>No supported action items were found.</p>)}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <button type="button" className="button primary" disabled={busy || editingDisabled || (preview.operation === "action-items" && !preview.result.actionItems.length)} onClick={confirm}>Confirm {labels[preview.operation]}</button>
        <button type="button" className="button" disabled={busy} onClick={() => { clearPreview(); setMessage("Cancelled. Your board was not changed."); }}>Cancel</button>
      </div>
    </section>}
  </section></div>;
}
