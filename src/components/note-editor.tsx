"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { Effect } from "effect";
import { noteInk, noteTextBox, noteAlignment } from "../lib/board/note-text";
import type { TextCard } from "../lib/board/note-text";
import { highlightColors } from "../lib/board/highlight-model";
export function NoteInput({note,onChange,onRange,onFinish}:{note:TextCard;onChange:(text:string)=>void;onRange:(start:number,end:number,source:string)=>void;onFinish:()=>void}){
 const input=useRef<HTMLTextAreaElement>(null);
 const box=noteTextBox(note);
 useLayoutEffect(()=>{Effect.runSync(Effect.sync(()=>{input.current?.focus({preventScroll:true});}));},[]);
 return <textarea ref={input} className="inline-note-input" aria-label={note.type==="shape"?"Edit shape text":"Edit sticky note text"} maxLength={10000} value={note.text} style={{left:box.x,top:box.y,width:box.width,height:box.height,fontSize:note.fontSize??17,color:noteInk(note),fontWeight:note.fontWeight??"normal",textAlign:noteAlignment(note),lineHeight:note.type==="shape"?1.3:1.5}}
 onPointerDown={e=>e.stopPropagation()} onSelect={e=>onRange(e.currentTarget.selectionStart,e.currentTarget.selectionEnd,e.currentTarget.value)} onChange={e=>onChange(e.target.value)}
 onKeyDown={e=>{e.stopPropagation();if((e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing)||e.key==="Escape"){e.preventDefault();onFinish();}}}/>;
}
export function NoteToolbar({note,pan,zoom,onEdit,onChange,onHighlight}:{note:TextCard;pan:{x:number;y:number};zoom:number;onEdit:()=>void;onChange:(patch:Record<string,unknown>)=>void;onHighlight:(color:string|null)=>void}){
 const ref=useRef<HTMLDivElement>(null),[size,setSize]=useState({width:0,height:0});
 useLayoutEffect(()=>{const host=ref.current?.parentElement;if(!host)return;const measure=()=>Effect.runSync(Effect.sync(()=>setSize({width:host.clientWidth,height:host.clientHeight})));measure();const observer=new ResizeObserver(measure);observer.observe(host);return()=>observer.disconnect();},[]);
 const a=note.rotation*Math.PI/180;
 const corners=[[0,0],[note.width,0],[0,note.height],[note.width,note.height]].map(([x,y])=>({x:pan.x+(note.x+x!*Math.cos(a)-y!*Math.sin(a))*zoom,y:pan.y+(note.y+x!*Math.sin(a)+y!*Math.cos(a))*zoom}));
 const width=Math.min(440,Math.max(0,size.width-16));
 const kind=note.type==="shape"?"Shape":"Note";
 return <div ref={ref} className="note-context-bar" role="toolbar" aria-label={note.type==="shape"?"Shape text tools":"Sticky note text tools"} style={{width,left:Math.max(8,Math.min(Math.min(...corners.map(p=>p.x)),size.width-width-8)),top:Math.max(8,Math.min(Math.max(...corners.map(p=>p.y))+12,size.height-150))}}
 onPointerDown={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
 <button className="button" onClick={onEdit}>Edit text</button>
 <label>Size<select aria-label={`${kind} font size`} value={note.fontSize??17} onChange={e=>onChange({fontSize:Number(e.target.value)})}>{[12,14,17,20,24,32,48,64].map(n=><option key={n}>{n}</option>)}</select></label>
 <button className="button" aria-label={`Bold ${kind.toLowerCase()} text`} aria-pressed={note.fontWeight==="bold"} onPointerDown={e=>e.preventDefault()} onClick={()=>onChange({fontWeight:note.fontWeight==="bold"?"normal":"bold"})}><b>B</b></button>
 <label>Align<select aria-label={`${kind} text alignment`} value={noteAlignment(note)} onChange={e=>onChange({textAlign:e.target.value})}>{["left","center","right"].map(v=><option key={v}>{v}</option>)}</select></label>
 <label>Ink<input aria-label={`${kind} text color`} type="color" value={noteInk(note)} onChange={e=>onChange({textColor:e.target.value})}/></label>
 <div role="group" aria-label={`Highlight selected ${kind.toLowerCase()} text`}>{[...highlightColors,null].map((color,i)=><button key={color??"clear"} className="button" aria-label={color?`${kind} highlight ${["yellow","green","blue","pink"][i]}`:`Clear ${kind.toLowerCase()} highlighting`} style={color?{background:color,color:"#17251f"}:undefined} onPointerDown={e=>e.preventDefault()} onClick={()=>onHighlight(color)}>{color?"▰":"Clear"}</button>)}</div>
 <small>Double-click to type. Enter finishes; Shift+Enter adds a line. Select text to highlight.</small>
 </div>;
}
