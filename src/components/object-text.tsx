"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { Effect } from "effect";
import type { CSSProperties } from "react";
import type { BoardObject } from "../lib/board/model";
import { highlightSegments } from "../lib/board/highlight-model";
import { noteInk, noteTextBox, noteAlignment } from "../lib/board/note-text";
import { readableColor } from "../lib/appearance/model";
export default function ObjectText({object,background,autoText=false}:{object:BoardObject;background:string;autoText?:boolean}) {
 const host=useRef<HTMLDivElement>(null),label=useRef<HTMLSpanElement>(null);
 const card=object.type==="sticky-note"||object.type==="shape"?object:null;
 const desired="fontSize" in object?(object.fontSize??17):17;
 const [fontSize,setFontSize]=useState(desired);
 const textValue="text" in object?object.text:"content" in object?object.content:"";
 const box=card?noteTextBox(card):{x:0,y:0,width:object.width,height:object.height};
 const weight=card?(card.fontWeight??"normal"):500;
 const alignment=card?noteAlignment(card):undefined;
 useLayoutEffect(()=>{setFontSize(desired);},[desired,textValue,box.width,box.height,weight,alignment]);
 useLayoutEffect(()=>{
  if(object.type!=="shape"||!host.current||!label.current)return;
  Effect.runSync(Effect.sync(()=>{
   const bounds=label.current!.getBoundingClientRect(),container=host.current!.getBoundingClientRect();
   if(bounds.height>container.height+.5||bounds.width>container.width+.5)setFontSize(previous=>Math.max(8,Math.floor(previous*Math.min(Math.sqrt(container.height/Math.max(1,bounds.height)),container.width/Math.max(1,bounds.width))*.98)));
  }));
 },[object.type,textValue,box.width,box.height,fontSize,weight,alignment]);
 if(object.type==="connector"||object.type==="sticker")return null;
 const text=object.type==="text"?object.content:object.text;
 const color=card?noteInk(card):readableColor(object.type==="text"?object.textColor:"#222222",background);
 const explicitInk=card?.textColor!==undefined;
 return <div ref={host} data-auto-text={autoText&&object.type==="text"?true:undefined} className={`board-text ${object.type==="shape"?"shape-label":""}`} style={{...({"--object-ink-light":readableColor(object.type==="text"?object.textColor:"#222222","#f8faf6"),"--object-ink-dark":readableColor(object.type==="text"?object.textColor:"#222222","#17251f")} as CSSProperties),left:box.x,top:box.y,width:box.width,height:box.height,fontWeight:weight,textAlign:alignment,fontSize:object.type==="shape"?fontSize:desired,color,lineHeight:object.type==="shape"?1.3:1.5,fontFamily:object.type==="text"?"Manrope, sans-serif":"DM Sans, sans-serif"}}><span ref={label}>{highlightSegments(text,object.highlights).map((segment,i)=>segment.color?<mark key={i} style={{backgroundColor:segment.color,color:explicitInk?color:readableColor(color,segment.color)}}>{segment.text}</mark>:<span key={i}>{segment.text}</span>)}</span></div>;
}
