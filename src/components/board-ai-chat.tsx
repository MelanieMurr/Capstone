"use client";
import { useEffect, useRef, useState } from "react";
import { Effect } from "effect";
import type { BoardDocument } from "../lib/board/model";
import { prepareChat, requestChat } from "../lib/ai/chat";
import type { ChatMessage } from "../lib/ai/chat";
import AssistantMessage from "./assistant-message";

export default function BoardAIChat({board,savedBoardId,editingDisabled,onAddReply}: {
  board:BoardDocument;savedBoardId?:string|undefined;editingDisabled:boolean;
  onAddReply?:((text:string)=>Effect.Effect<void,Error>)|undefined;
}) {
  const [messages,setMessages]=useState<ChatMessage[]>([]),[draft,setDraft]=useState("");
  const [selected,setSelected]=useState<string[]>([]),[pending,setPending]=useState<string|null>(null);
  const [error,setError]=useState(""),[status,setStatus]=useState("");
  const [added,setAdded]=useState<number[]>([]);
  const controller=useRef<AbortController|null>(null),generation=useRef(0),inFlight=useRef(false);
  const transcript=useRef<HTMLDivElement>(null),composer=useRef<HTMLTextAreaElement>(null);
  const busy=pending!==null,disabled=editingDisabled||!savedBoardId;
  const notes=board.objects.filter(object=>object.type==="sticky-note");
  const selectedIds=selected.filter(id=>notes.some(note=>note.id===id));
  useEffect(()=>()=>{generation.current++;controller.current?.abort();},[]);
  useEffect(()=>{Effect.runSync(Effect.sync(()=>{const host=transcript.current;if(host)host.scrollTop=host.scrollHeight;}));},[messages,pending,error]);
  async function send(prompt=draft) {
    if(inFlight.current||disabled||!savedBoardId)return;
    inFlight.current=true;const attempt=++generation.current;
    const abort=new AbortController();controller.current=abort;setError("");setStatus("");
    try {
      await Effect.runPromise(Effect.match(Effect.gen(function*(){
        const payload=yield* prepareChat(messages,prompt,selectedIds);
        setPending(payload.messages.at(-1)!.content);setDraft("");
        const reply=yield* requestChat(savedBoardId,payload,abort.signal);
        return {reply,prompt:payload.messages.at(-1)!.content};
      }),{
        onSuccess:result=>{if(attempt===generation.current)setMessages(previous=>[...previous,{role:"user",content:result.prompt},{role:"assistant",content:result.reply}]);},
        onFailure:cause=>{if(attempt===generation.current){setError(cause.message);setDraft(prompt);}},
      }));
    } finally {
      if(attempt===generation.current){inFlight.current=false;setPending(null);controller.current=null;Effect.runSync(Effect.sync(()=>composer.current?.focus({preventScroll:true})));}
    }
  }
  function clear() {
    generation.current++;controller.current?.abort();controller.current=null;inFlight.current=false;
    setMessages([]);setPending(null);setDraft("");setSelected([]);setError("");setStatus("");setAdded([]);
  }
  function stop() {
    const prompt=pending;
    generation.current++;controller.current?.abort();controller.current=null;inFlight.current=false;
    setPending(null);if(prompt!==null)setDraft(prompt);setError("Response stopped.");
  }
  function copy(text:string) {
    void Effect.runPromise(Effect.match(Effect.tryPromise({try:()=>navigator.clipboard.writeText(text),catch:()=>new Error("Couldn't copy this reply. Select its text to copy it manually.")}),{
      onSuccess:()=>setStatus("Reply copied."),onFailure:cause=>setError(cause.message),
    }));
  }
  return <section className="ai-chat" aria-label="Assistant chat">
    <header className="ai-chat-heading"><div><span className="eyebrow">YOUR BOARD ASSISTANT</span><h2>Let's think it through.</h2></div><button className="button" onClick={clear} disabled={!messages.length&&!busy&&!draft}>New chat</button></header>
    <div ref={transcript} className="ai-transcript" role="log" aria-label="Conversation" aria-live="polite" aria-relevant="additions" tabIndex={0}>
      {!messages.length&&!busy&&<div className="ai-chat-empty"><span aria-hidden="true">✦</span><p>What would you like to work on?</p><div>{["Help me brainstorm ideas","Explain a concept","Help me make a plan"].map(prompt=><button key={prompt} className="button" disabled={disabled} onClick={()=>{setDraft(prompt);composer.current?.focus();}}>{prompt}</button>)}</div></div>}
      {messages.map((message,index)=><article className={`ai-chat-message ${message.role}`} key={index} aria-label={message.role==="user"?"You":"Assistant"}>
        <strong className="ai-chat-author">{message.role==="user"?"You":"Assistant"}</strong>
        {message.role==="assistant"?<AssistantMessage text={message.content}/>:<p>{message.content}</p>}
        {message.role==="assistant"&&<div className="ai-message-actions"><button className="text-button" onClick={()=>copy(message.content)}>Copy</button><button className="text-button" disabled={editingDisabled||!onAddReply||added.includes(index)} onClick={()=>{
          if(!onAddReply)return;
          Effect.runSync(Effect.match(onAddReply(message.content),{onSuccess:()=>{setAdded(previous=>[...previous,index]);setStatus("Reply added to the board.");},onFailure:cause=>setError(cause.message)}));
        }}>{added.includes(index)?"Added to board":"Add to board"}</button></div>}
      </article>)}
      {pending&&<><article className="ai-chat-message user" aria-label="You"><strong className="ai-chat-author">You</strong><p>{pending}</p></article><p className="ai-thinking" role="status">Assistant is thinking…</p></>}
    </div>
    <details className="ai-chat-context"><summary>Include board notes{selectedIds.length?` (${selectedIds.length})`:""}</summary>
      <fieldset disabled={busy||disabled}><legend>Choose context for your next message</legend>
        {!notes.length&&<p>No sticky notes on this board yet.</p>}
        {notes.map(note=><label key={note.id}><input type="checkbox" aria-label={`Chat context: ${note.text.trim()||"Empty note"}`} checked={selectedIds.includes(note.id)} disabled={!selectedIds.includes(note.id)&&selectedIds.length>=20} onChange={()=>setSelected(previous=>previous.includes(note.id)?previous.filter(id=>id!==note.id):[...previous,note.id])}/><span>{note.text.trim()||"Empty note"}</span></label>)}
        {!!selectedIds.length&&<button className="button" onClick={()=>setSelected([])}>Clear notes</button>}
      </fieldset>
    </details>
    {error&&<p className="ai-chat-error" role="alert">{error}</p>}{status&&<p className="ai-chat-status" role="status">{status}</p>}
    {!savedBoardId?<p>Open a saved board to chat with your assistant.</p>:editingDisabled&&<p>Chat is available when you have an active editor connection.</p>}
    <form className="ai-chat-composer" onSubmit={event=>{event.preventDefault();void send();}}>
      <label htmlFor="assistant-message" className="sr-only">Message the assistant</label><textarea ref={composer} id="assistant-message" aria-label="Message the assistant" placeholder="Ask anything, or talk through an idea…" value={draft} maxLength={4000} disabled={disabled||busy} onChange={event=>setDraft(event.target.value)} onKeyDown={event=>{
        if(event.key==="Enter"&&!event.shiftKey&&!event.nativeEvent.isComposing){event.preventDefault();void send();}
      }}/>
      <div><small>Enter to send · Shift+Enter for a new line</small>{busy?<button key="stop" type="button" className="button" onClick={event=>{event.preventDefault();stop();}}>Stop</button>:<button key="send" type="submit" className="button primary" disabled={disabled||!draft.trim()}>Send</button>}</div>
    </form>
  </section>;
}
