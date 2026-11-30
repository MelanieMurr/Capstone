"use client";
import { useLayoutEffect,useRef,useState } from "react";
import { Effect } from "effect";
import { appearanceSchema,defaultAppearance } from "../lib/appearance/model";
import type { Appearance } from "../lib/appearance/model";
export function useAppearance(initial?:Appearance) {
  const [value,setValue]=useState(initial??defaultAppearance),[systemDark,setDark]=useState(false),[message,setMessage]=useState("");
  const queue=useRef(Promise.resolve());
  useLayoutEffect(()=>{
    const media=window.matchMedia("(prefers-color-scheme: dark)");const update=()=>setDark(media.matches);update();media.addEventListener("change",update);
    if(!initial)Effect.runSync(Effect.match(Effect.try(()=>{const raw=localStorage.getItem("cocanvas-appearance");return raw?appearanceSchema.parse(JSON.parse(raw)):defaultAppearance;}),{onSuccess:setValue,onFailure:()=>setMessage("Local settings unavailable; using system appearance.")}));
    return()=>media.removeEventListener("change",update);
  },[initial]);
  function save(next:Appearance){
    Effect.runSync(Effect.match(Effect.try(()=>appearanceSchema.parse(next)),{onSuccess:(valid)=>{
      setValue(valid);setMessage("Saving appearance…");
      queue.current=queue.current.then(()=>Effect.runPromise(Effect.match(Effect.tryPromise({try:async()=>{
        if(initial){const response=await fetch("/api/preferences",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(valid),signal:AbortSignal.timeout(10000)});if(!response.ok)throw new Error();}
        else localStorage.setItem("cocanvas-appearance",JSON.stringify(valid));
      },catch:()=>new Error("Appearance could not be saved. Your choice is applied for this visit.")}),{onSuccess:()=>setMessage("Appearance saved"),onFailure:e=>setMessage(e.message)})));
    },onFailure:()=>setMessage("Choose a valid appearance.")}));
  }
  const dark=value.theme==="dark"||(value.theme==="system"&&systemDark);
  return {value,save,dark,background:value.background??(dark?"#17251f":"#f8faf6"),message};
}
export default function AppearanceControls({model}:{model:ReturnType<typeof useAppearance>}){
 return <details className="appearance-controls"><summary>Appearance</summary><label className="field">Theme<select aria-label="Workspace theme" value={model.value.theme} onChange={e=>model.save({...model.value,theme:e.target.value as Appearance["theme"]})}><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></label><label className="field">Canvas background<input aria-label="Canvas background" type="color" value={model.background} onChange={e=>model.save({...model.value,background:e.target.value})}/></label><button type="button" className="button" onClick={()=>model.save({...model.value,background:null})}>Reset background</button><p role="status">{model.message}</p><small>Only your view changes.</small></details>;
}
