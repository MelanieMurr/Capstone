import { describe,it,expect } from "vitest";
import { Effect } from "effect";
import * as Y from "yjs";
import { instantiateTemplate,templateNames,templatePreview } from "./templates";
import type { TemplateId } from "./templates";
import { writeBoard,readBoard } from "../collaboration/shared-board";
import { persistBoard,restoreBoard } from "../collaboration/persistence";
const run=Effect.runSync;
describe("private template instances",()=>{
 for(const template of Object.keys(templateNames) as TemplateId[])it(`${template} creates independent instances and round trips binary state`,()=>{
  const id=crypto.randomUUID(),other=crypto.randomUUID(),preview=templatePreview(template),a=run(instantiateTemplate(template,id)),b=run(instantiateTemplate(template,other));
  expect(a.boardId).toBe(id);expect(b.boardId).toBe(other);
  expect(a.objects.every(o=>!b.objects.some(p=>p.id===o.id)&&!preview.objects.some(p=>p.id===o.id))).toBe(true);
  for(const o of a.objects)if(o.type==="connector")for(const end of [o.start,o.end])if(end.kind==="attached")expect(a.objects.some(n=>n.id===end.objectId)).toBe(true);
  const doc=new Y.Doc({gc:false});run(writeBoard(doc,a,"test"));const saved=run(persistBoard(doc,id)),restored=run(restoreBoard(id,null,saved.yjsState));
  expect(run(readBoard(restored,id))).toEqual(a);doc.destroy();restored.destroy();
  if(a.objects[0])a.objects[0].x=99999;
  expect(templatePreview(template)).toEqual(preview);
 });
 it("rejects invalid templates and identities",()=>{
  expect(()=>run(instantiateTemplate("invalid" as TemplateId,crypto.randomUUID()))).toThrow();
  expect(()=>run(instantiateTemplate("blank","bad"))).toThrow();
 });
});
