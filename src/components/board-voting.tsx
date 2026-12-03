"use client";
import { useEffect,useRef,useState } from "react";
import { Effect } from "effect";
import { voteCommandSchema,voteStatusSchema } from "../lib/voting/contracts";
import type { VoteStatus } from "../lib/voting/contracts";
import type { BoardDocument } from "../lib/board/model";
export function useVoting(boardId?:string){
 const [status,setStatus]=useState<VoteStatus|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const pending=useRef(false),generation=useRef(0),sequence=useRef(0);
 function request(input?:unknown,signal?:AbortSignal){return Effect.tryPromise({try:async()=>{
  const response=await fetch(`/api/boards/${boardId}/voting`,{cache:"no-store",signal:signal?AbortSignal.any([signal,AbortSignal.timeout(12000)]):AbortSignal.timeout(12000),...(input?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(voteCommandSchema.parse(input))}:{})});
  const body=await response.json();if(!response.ok)throw new Error(typeof body.error==="string"?body.error:"Voting is unavailable.");return voteStatusSchema.parse(body);
 },catch:e=>e instanceof Error?e:new Error("Voting is unavailable.")});}
 useEffect(()=>{
  setStatus(null);setError("");const current=++generation.current;const abort=new AbortController();let reading=false;
  if(!boardId)return;
  async function refresh(){if(reading||pending.current)return;reading=true;const version=++sequence.current;await Effect.runPromise(Effect.match(request(undefined,abort.signal),{onSuccess:value=>{if(current===generation.current&&version===sequence.current){setStatus(value);setError("");}},onFailure:e=>{if(!abort.signal.aborted&&current===generation.current&&version===sequence.current){setStatus(null);setError(e.message);}}}));reading=false;}
  void refresh();const timer=setInterval(()=>{void refresh();},2000);
  return()=>{generation.current++;abort.abort();clearInterval(timer);};
 },[boardId]);
 async function act(command:unknown){if(pending.current||!boardId)return false;pending.current=true;setBusy(true);setError("");const current=generation.current;sequence.current++;
  const success=await Effect.runPromise(Effect.match(request(command),{onSuccess:value=>{if(current===generation.current){setStatus(value);setError("");}return true;},onFailure:e=>{if(current===generation.current)setError(e.message);return false;}}));
  pending.current=false;if(current===generation.current)setBusy(false);return success;
 }
 return{status,error,busy,act};
}
export default function BoardVoting({model,board}:{model:ReturnType<typeof useVoting>;board:BoardDocument}){
 const [allowance,setAllowance]=useState(3),[viewers,setViewers]=useState(true),[confirm,setConfirm]=useState(false);
 const status=model.status,notes=board.objects.filter(o=>o.type==="sticky-note"&&status?.eligibleIds.includes(o.id)).sort((a,b)=>(status?.totals[b.id]??0)-(status?.totals[a.id]??0)||a.id.localeCompare(b.id));
 return <section className="panel-content board-voting" aria-label="Dot voting"><h2>Dot voting</h2><p>One vote per sticky note. Totals are visible during voting. Notes added after a round starts join the next round.</p>
 {model.error&&<p role="alert">{model.error}</p>}
 {!status&&!model.error&&<p role="status">Loading voting…</p>}
 {status&&<><p role="status">Round: {status.state}. Votes remaining: {Math.max(0,status.allowance-status.ownVotes.length)} of {status.allowance}.</p>
 {status.state==="open"&&!status.canVote&&<p>Viewers cannot vote in this round. You still have view-only canvas access.</p>}
 {status.canManage&&<fieldset disabled={model.busy}><legend>Owner controls</legend>{status.state==="idle"?<><label className="field">Votes per person<input type="number" aria-label="Votes per person" min={1} max={10} value={allowance} onChange={e=>setAllowance(Number(e.target.value))}/></label><label><input type="checkbox" checked={viewers} onChange={e=>setViewers(e.target.checked)}/> Allow viewers to vote</label><button className="button primary" onClick={()=>void model.act({action:"start",allowance,allowViewers:viewers})}>Start voting</button></>:<>{status.state==="open"&&<button className="button" onClick={()=>void model.act({action:"close",roundId:status.roundId})}>Close voting</button>}<button className="button" onClick={()=>setConfirm(true)}>Reset round</button></>}</fieldset>}
 {confirm&&<section role="alertdialog" aria-labelledby="reset-voting-title" aria-describedby="reset-voting-description"><h3 id="reset-voting-title">Discard existing votes?</h3><p id="reset-voting-description">Reset permanently clears this round’s votes and results. You can then start a new round.</p><button className="button danger" disabled={model.busy} onClick={()=>{void model.act({action:"reset",roundId:status.roundId}).then(ok=>{if(ok)setConfirm(false);});}}>Discard votes and reset</button><button className="button" onClick={()=>setConfirm(false)}>Cancel reset</button></section>}
 <ol aria-label={status.state==="closed"?"Final voting results":"Voting totals"}>{notes.map(note=><li key={note.id}><strong>{note.type==="sticky-note"?note.text.slice(0,80)||"Untitled note":""}</strong><span> — {status.totals[note.id]??0} votes</span>{status.state==="open"&&<button type="button" className="button" aria-pressed={status.ownVotes.includes(note.id)} disabled={model.busy||!status.canVote||(!status.ownVotes.includes(note.id)&&status.ownVotes.length>=status.allowance)} onClick={()=>void model.act({action:"vote",roundId:status.roundId,objectId:note.id,selected:!status.ownVotes.includes(note.id)})}>{status.ownVotes.includes(note.id)?"Withdraw vote":"Vote"}</button>}</li>)}</ol>
 {!notes.length&&<p>{status.state==="idle"?"The owner can start a round after saving sticky notes.":"No eligible notes remain in this round."}</p>}
 </>}
 </section>;
}
