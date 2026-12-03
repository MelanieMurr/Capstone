import { Effect } from "effect";
import { boardDocumentSchema } from "./model.ts";
import type { BoardDocument,BoardObject } from "./model.ts";
export class BoardRuleError extends Error {}
export function expandGroups(board:BoardDocument,ids:readonly string[]){const selected=new Set(ids),groups=new Set(board.objects.filter(o=>selected.has(o.id)&&o.groupId).map(o=>o.groupId));return board.objects.filter(o=>selected.has(o.id)||(o.groupId&&groups.has(o.groupId))).map(o=>o.id);}
export function isLocked(board:BoardDocument,object:BoardObject){return object.locked===true||!!object.groupId&&board.objects.some(o=>o.groupId===object.groupId&&o.locked===true);}
export function normalizeGroups(objects:BoardObject[]){const counts=new Map<string,number>();for(const o of objects)if(o.groupId)counts.set(o.groupId,(counts.get(o.groupId)??0)+1);return objects.map(o=>o.groupId&&counts.get(o.groupId)===1?{...o,groupId:null}:o);}
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
/** Enforced on canonical server candidates as well as local previews. Unlock is a separate operation. */
export function enforceBoardRules(before:BoardDocument,after:BoardDocument){
 const next=new Map(after.objects.map(o=>[o.id,o]));
 for(const old of before.objects){const current=next.get(old.id);if(isLocked(before,old)){
  if(!current)throw new BoardRuleError("Unlock the object or group before deleting it (including attached connectors).");
  const {locked:previousLock,...a}=old,{locked:nextLock,...b}=current;
  if(!same(a,b))throw new BoardRuleError("Unlock the object or group before editing it. Unlock must be a separate action.");
 }
 if(old.groupId&&current?.groupId===old.groupId&&old.type!=="connector"&&current.type!=="connector"&&["width","height","rotation"].some(key=>old[key as "width"]!==current[key as "width"]))throw new BoardRuleError("Ungroup objects before resizing or rotating an individual member.");
 }
 const groups=new Map<string,BoardObject[]>();for(const o of before.objects)if(o.groupId)groups.set(o.groupId,[...(groups.get(o.groupId)??[]),o]);
 for(const [id,members] of groups){
  const remaining=members.map(o=>next.get(o.id)).filter(o=>!!o);
  if(remaining.length&&remaining.length!==members.length)throw new BoardRuleError("Delete the whole group or ungroup it first.");
  if(remaining.length&&new Set(remaining.map(o=>o.groupId??null)).size>1)throw new BoardRuleError("The group changed elsewhere. Select it again before regrouping.");
  if(remaining.length&&remaining.every(o=>o.groupId===id)){
    const geometry=members.filter(o=>o.type!=="connector");const first=geometry[0];
    if(first){const target=next.get(first.id)!;const dx=target.x-first.x,dy=target.y-first.y;
      if(geometry.some(o=>{const p=next.get(o.id)!;return Math.abs(p.x-o.x-dx)>1e-6||Math.abs(p.y-o.y-dy)>1e-6;}))throw new BoardRuleError("Move every group member together. The group may have changed elsewhere.");
    }
  }
  const locked=members.some(o=>isLocked(before,o));if(locked&&after.objects.some(o=>o.groupId===id&&!before.objects.some(p=>p.id===o.id)))throw new BoardRuleError("Unlock the group before adding members.");
 }
}
export const assertBoardRules=(before:BoardDocument,after:BoardDocument)=>Effect.try({try:()=>enforceBoardRules(before,after),catch:e=>e instanceof BoardRuleError?e:new BoardRuleError("Could not validate grouping and locks.")});
const operation=(board:BoardDocument,ids:readonly string[],action:"group"|"ungroup"|"lock"|"unlock")=>Effect.gen(function*(){
 const members=expandGroups(board,ids),selected=new Set(members);
 if(!members.length)return yield* Effect.fail(new BoardRuleError("Select objects first."));
 if(members.length>1000)return yield* Effect.fail(new BoardRuleError("Select at most 1,000 objects for a group action."));
 if(action==="group"&&members.length<2)return yield* Effect.fail(new BoardRuleError("Select at least two objects to group."));
 const groupId=action==="group"?yield* Effect.try({try:()=>crypto.randomUUID(),catch:()=>new BoardRuleError("Could not create a group.")}):null;
 const next=yield* Effect.try({try:()=>boardDocumentSchema.parse({...board,objects:board.objects.map(o=>!selected.has(o.id)?o:action==="group"||action==="ungroup"?{...o,groupId}:{...o,locked:action==="lock"})}),catch:()=>new BoardRuleError("Invalid group change.")});
 yield* assertBoardRules(board,next);return next;
});
export const groupObjects=(board:BoardDocument,ids:readonly string[])=>operation(board,ids,"group");
export const ungroupObjects=(board:BoardDocument,ids:readonly string[])=>operation(board,ids,"ungroup");
export const lockObjects=(board:BoardDocument,ids:readonly string[],locked:boolean)=>operation(board,ids,locked?"lock":"unlock");
