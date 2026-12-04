"use client";
import { Effect } from "effect";
import { templateNames,templatePreview } from "../lib/board/templates";
import type { TemplateId } from "../lib/board/templates";
import { resolveEndpoint } from "../lib/board/model";
export default function TemplateGallery({value,onChange,disabled}:{value:TemplateId;onChange:(id:TemplateId)=>void;disabled:boolean}){
 return <fieldset className="template-gallery" disabled={disabled}><legend>Choose a starting point</legend>{(Object.keys(templateNames) as TemplateId[]).map(id=>{
 const preview=Effect.runSync(Effect.match(Effect.try({try:()=>templatePreview(id),catch:()=>new Error("Preview unavailable")}),{onSuccess:board=>board,onFailure:()=>null}));
 return <label key={id} className={value===id?"template-choice chosen":"template-choice"}><input type="radio" name="board-template" value={id} checked={value===id} onChange={()=>onChange(id)}/><strong>{templateNames[id]}</strong>
 <svg viewBox="0 0 900 700" role="img" aria-label={`${templateNames[id]} layout preview`}>
 {preview?.objects.map(o=>{if(o.type==="connector"){const a=resolveEndpoint(o.start,preview.objects),b=resolveEndpoint(o.end,preview.objects);return a&&b?<line key={o.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#52664e" strokeWidth={5}/>:null;}return <g key={o.id}><rect x={o.x} y={o.y} width={o.width} height={o.height} rx={8} fill={o.type==="sticky-note"?o.backgroundColor:"#fff"}/><text x={o.x+12} y={o.y+48} fontSize={20} fill="#293e36">{o.type==="sticky-note"?o.text:""}</text></g>;})}
 {id==="blank"&&<text x={450} y={350} textAnchor="middle" fill="#52664e" fontSize={46}>Your ideas start here</text>}
 </svg></label>;
 })}</fieldset>;
}
