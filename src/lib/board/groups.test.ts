import {describe,it,expect} from "vitest";
import {Effect} from "effect";
import * as Y from "yjs";
import {boardDocumentSchema,resolveEndpoint} from "./model";
import {expandGroups,groupObjects,ungroupObjects,lockObjects,enforceBoardRules} from "./groups";
import {moveSelection,deleteSelection,encodeSelection,pasteSelection} from "./interaction";
import {patchObject,resizeObject,connectObjects} from "./operations";
import {applyChanges,changesBetween,readBoard,writeBoard} from "../collaboration/shared-board";
const run=Effect.runSync,boardId='10000000-0000-4000-8000-000000000001',a='10000000-0000-4000-8000-000000000002',b='10000000-0000-4000-8000-000000000003';
const original=()=>boardDocumentSchema.parse({schemaVersion:1,boardId,objects:[{id:a,type:'sticky-note',text:'Alpha',x:20,y:30},{id:b,type:'shape',text:'Beta',x:250,y:80}]});
describe('flat groups and editor locks',()=>{
 it('expands selection and moves/deletes full groups while preserving attachments',()=>{
  const linked=run(connectObjects(original(),a,b));const grouped=run(groupObjects(linked,[a,b]));expect(expandGroups(grouped,[a])).toEqual([a,b]);
  expect(()=>run(patchObject(grouped,a,{x:900}))).toThrow("group member");
  const moved=run(moveSelection(grouped,[a],{x:40,y:-10}));expect(moved.objects.find(o=>o.id===b)).toMatchObject({x:290,y:70});const connector=moved.objects.find(o=>o.type==='connector')!;if(connector.type!=='connector')throw Error();expect(resolveEndpoint(connector.start,moved.objects)).toBeTruthy();
  expect(run(deleteSelection(moved,[a])).objects).toHaveLength(0);
 });
 it('copies a group to a fresh unlocked group with remapped object identities',()=>{
  const locked=run(lockObjects(run(groupObjects(original(),[a,b])),[a],true));const copy=run(pasteSelection(locked,run(encodeSelection(locked,[a])),{x:500,y:500}));
  const added=copy.board.objects.filter(o=>copy.ids.includes(o.id));expect(added).toHaveLength(2);expect(new Set(added.map(o=>o.groupId)).size).toBe(1);expect(added[0]!.groupId).not.toBe(locked.objects[0]!.groupId);expect(added.every(o=>o.locked===false)).toBe(true);
 });
 it('rejects every direct mutation of locked objects including highlights, deletion and combined unlock/edit',()=>{
  const locked=run(lockObjects(run(groupObjects(original(),[a,b])),[a],true));
  for(const patch of [{x:500},{text:'Forged'},{width:10},{groupId:null},{locked:false,x:90}])expect(()=>run(patchObject(locked,a,patch))).toThrow();
  expect(()=>run(deleteSelection(locked,[a]))).toThrow();expect(()=>run(resizeObject(locked,a,'bottom-right',{x:10,y:10}))).toThrow();

  const doc=new Y.Doc();run(writeBoard(doc,locked,'seed'));const prior=Y.encodeStateAsUpdate(doc);
  expect(()=>run(applyChanges(doc,boardId,[{kind:'patch',id:a,patch:{locked:false}},{kind:'patch',id:a,patch:{text:'Bypass'}}],{}))).toThrow();expect(Y.encodeStateAsUpdate(doc)).toEqual(prior);
  expect(()=>run(applyChanges(doc,boardId,[{kind:"highlight",id:a,highlightId:b,value:{id:b,start:0,end:3,color:"#fff176",source:"Alpha"}}],{}))).toThrow();
  doc.destroy();
  const unlocked=run(lockObjects(locked,[a],false));expect(run(patchObject(unlocked,a,{text:'Allowed'})).objects[0]).toMatchObject({text:'Allowed'});
 });
 it('requires complete ungrouping before resize or partial deletion and preserves old-board compatibility',()=>{
  const grouped=run(groupObjects(original(),[a,b]));expect(()=>run(resizeObject(grouped,a,'bottom-right',{x:10,y:20}))).toThrow();
  expect(()=>enforceBoardRules(grouped,{...grouped,objects:grouped.objects.slice(0,1)})).toThrow();
  const ungrouped=run(ungroupObjects(grouped,[a]));expect(ungrouped.objects.every(o=>o.groupId===null)).toBe(true);expect(run(resizeObject(ungrouped,a,'bottom-right',{x:10,y:20})).objects[0]!.width).toBe(210);
  expect(original().objects.every(o=>o.groupId===undefined&&o.locked===undefined)).toBe(true);
 });
 it('does not undo a teammates newer regrouping when undoing an older group',()=>{
  const third='10000000-0000-4000-8000-000000000004';
  const base=boardDocumentSchema.parse({...original(),objects:[...original().objects,{id:third,type:"text",content:"Third"}]});
  const doc=new Y.Doc();run(writeBoard(doc,base,"seed"));const aOrigin={},bOrigin={},history=new Y.UndoManager(doc.getMap("objects"),{trackedOrigins:new Set([aOrigin]),captureTimeout:0});
  const first=run(groupObjects(base,[a,b]));run(applyChanges(doc,boardId,run(changesBetween(base,first)),aOrigin));
  const current=run(readBoard(doc,boardId)),next=run(groupObjects(current,[a,third]));run(applyChanges(doc,boardId,run(changesBetween(current,next)),bOrigin));
  history.undo();expect(run(readBoard(doc,boardId)).objects.every(o=>o.groupId===next.objects[0]!.groupId)).toBe(true);history.destroy();doc.destroy();
 });
 it('round-trips binary group/lock state and removes singletons after stale grouping of a deleted member',()=>{
  const grouped=run(lockObjects(run(groupObjects(original(),[a,b])),[a],true));const doc=new Y.Doc();run(writeBoard(doc,grouped,'seed'));const restored=new Y.Doc();Y.applyUpdate(restored,Y.encodeStateAsUpdate(doc));expect(run(readBoard(restored,boardId))).toEqual(grouped);
  const stale=run(changesBetween(original(),run(groupObjects(original(),[a,b]))));const deleted=new Y.Doc();run(writeBoard(deleted,{...original(),objects:original().objects.slice(1)},'seed'));run(applyChanges(deleted,boardId,stale,{}));expect(run(readBoard(deleted,boardId)).objects[0]!.groupId).toBeNull();doc.destroy();restored.destroy();deleted.destroy();
 });
});
