"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { Effect } from "effect";
import type { Collaborator } from "../lib/collaboration/presence";
import { cursorFrame,shouldSnapCursor } from "../lib/collaboration/cursor-motion";
import { readableColor } from "../lib/appearance/model";
export default function CollaboratorCursor({person,pan,zoom}:{person:Collaborator;pan:{x:number;y:number};zoom:number}){
 const [point,setPoint]=useState(person.cursor),current=useRef(person.cursor),last=useRef(0);
 useLayoutEffect(()=>{
  let frame=0;
  const motion=matchMedia("(prefers-reduced-motion: reduce)");
  const move=()=>Effect.runSync(Effect.sync(()=>{
   cancelAnimationFrame(frame);
   const target=person.cursor,now=performance.now(),from=current.current;
   if(!target||!from||shouldSnapCursor(from,target,now-last.current,motion.matches)){
    current.current=target;setPoint(target);last.current=now;return;
   }
   last.current=now;
   const tick=(time:number)=>{const next=cursorFrame(from,target,time-now);current.current=next;setPoint(next);if(time-now<120)frame=requestAnimationFrame(tick);};
   frame=requestAnimationFrame(tick);
  }));
  move();motion.addEventListener("change",move);
  return()=>{cancelAnimationFrame(frame);motion.removeEventListener("change",move);};
 },[person.cursor?.x,person.cursor?.y]);
 if(!point||!person.cursor)return null;
 return <div className="collaborator-cursor" data-testid="collaborator-cursor" data-peer-id={person.id} aria-label={`${person.name}'s cursor`} style={{left:pan.x+point.x*zoom,top:pan.y+point.y*zoom,color:person.color}}>
 <svg width="18" height="22" viewBox="0 0 18 22" aria-hidden="true"><path d="M1 1L16 13L9 14L6 21Z" fill="currentColor" stroke="white" strokeWidth="1.5"/></svg><span style={{background:person.color,color:readableColor("#ffffff",person.color)}}>{person.name}</span></div>;
}
