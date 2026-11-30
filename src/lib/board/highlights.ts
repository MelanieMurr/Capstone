import { Effect } from "effect";
import type { BoardDocument } from "./model";
import { patchObject } from "./operations";
import { highlightColors,resolveHighlight } from "./highlight-model";
export const changeHighlight=(board:BoardDocument,id:string,start:number,end:number,color:string|null)=>Effect.gen(function*(){
 const object=board.objects.find(o=>o.id===id);
 if(!object||!(object.type==="sticky-note"||object.type==="shape"||object.type==="text"))return yield* Effect.fail(new Error("Select a text-bearing object."));
 const text=object.type==="text"?object.content:object.text;
 if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end>text.length||start>=end)return yield* Effect.fail(new Error("Select some text in Content first (mouse or Shift+Arrow)."));
 if(color!==null&&!highlightColors.includes(color as typeof highlightColors[number]))return yield* Effect.fail(new Error("Choose a highlight color."));
 const highlights=yield* Effect.try({try:()=>{
  const next=(object.highlights??[]).flatMap(h=>{
   const range=resolveHighlight(h,text);if(!range)return[];
   if(range.end<=start||range.start>=end)return[h];
   return[{start:range.start,end:Math.min(start,range.end)},{start:Math.max(end,range.start),end:range.end}].filter(r=>r.start<r.end).map(r=>({id:crypto.randomUUID(),...r,color:h.color,source:text}));
  });
  if(color)next.push({id:crypto.randomUUID(),start,end,color:color as typeof highlightColors[number],source:text});
  return next;
 },catch:()=>new Error("Could not prepare highlighting.")});
 return yield* patchObject(board,id,{highlights});
});
