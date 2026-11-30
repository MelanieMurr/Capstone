import { z } from "zod";
export const highlightColors=["#fff176","#a5d6a7","#90caf9","#f8bbd0"] as const;
const boundary=(text:string,index:number)=>!(index>0&&/[\uD800-\uDBFF]/.test(text[index-1]??"")&&/[\uDC00-\uDFFF]/.test(text[index]??""));
export const highlightSchema=z.strictObject({id:z.uuid(),start:z.number().int().nonnegative(),end:z.number().int().positive(),color:z.enum(highlightColors),source:z.string().max(10000)}).refine(h=>h.start<h.end&&h.end<=h.source.length&&boundary(h.source,h.start)&&boundary(h.source,h.end),"Select a valid text range.");
export type Highlight=z.infer<typeof highlightSchema>;
export const highlightsSchema=z.array(highlightSchema).max(12).refine(items=>new Set(items.map(h=>h.id)).size===items.length,"Highlight IDs must be unique.");
/** Immutable source anchors make concurrent text/range changes deterministic. */
export function resolveHighlight(h:Highlight,text:string){
 if(h.source===text)return{start:h.start,end:h.end,color:h.color,id:h.id};
 const old=h.source;let prefix=0,suffix=0;
 while(prefix<old.length&&prefix<text.length&&old[prefix]===text[prefix])prefix++;
 while(suffix<old.length-prefix&&suffix<text.length-prefix&&old[old.length-1-suffix]===text[text.length-1-suffix])suffix++;
 const oldEnd=old.length-suffix,newEnd=text.length-suffix,delta=text.length-old.length;
 let start=h.start>=oldEnd?h.start+delta:h.start<=prefix?h.start:prefix;
 let end=h.end<=prefix?h.end:h.end>=oldEnd?h.end+delta:newEnd;
 // Preserve a uniquely identifiable unchanged quote after disjoint/concurrent edits.
 const quote=old.slice(h.start,h.end),found=text.indexOf(quote);
 if(found>=0&&text.indexOf(quote,found+1)<0){start=found;end=found+quote.length;}
 if(start<0||end>text.length||start>=end)return null;
 return{start,end,color:h.color,id:h.id};
}
export function highlightSegments(text:string,highlights:readonly Highlight[]=[]){
 const ranges=highlights.map(h=>resolveHighlight(h,text)).filter(h=>h!==null).sort((a,b)=>a.id.localeCompare(b.id));
 const cuts=[...new Set([0,text.length,...ranges.flatMap(h=>[h.start,h.end])])].sort((a,b)=>a-b);
 return cuts.slice(0,-1).map((start,i)=>{const end=cuts[i+1]!,active=ranges.filter(h=>h.start<=start&&h.end>=end).at(-1);return{text:text.slice(start,end),start,end,color:active?.color};});
}
