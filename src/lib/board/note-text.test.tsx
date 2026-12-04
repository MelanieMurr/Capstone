import { describe,it,expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Effect } from "effect";
import * as Y from "yjs";
import { boardDocumentSchema,boardObjectSchema } from "./model";
import { noteAlignment,noteInk,noteTextBox } from "./note-text";
import { shapeTypes } from "./shapes";
import { patchObject } from "./operations";
import { writeBoard,readBoard } from "../collaboration/shared-board";
import { persistBoard,restoreBoard } from "../collaboration/persistence";
import ObjectText from "../../components/object-text";
import { NoteInput } from "../../components/note-editor";
const id="40000000-0000-4000-8000-000000000001";
const boardId="40000000-0000-4000-8000-000000000002";
const run=Effect.runSync;
describe("note and shape text editing",()=>{
 it("honors chosen note ink even on highlights or a low-contrast background",()=>{
  const note=boardObjectSchema.parse({id,type:"sticky-note",text:"Hello",textColor:"#ff0000",highlights:[{id:crypto.randomUUID(),source:"Hello",start:0,end:5,color:"#fff176"}]});
  if(note.type!=="sticky-note")throw Error("fixture");
  expect(noteInk(note)).toBe("#ff0000");
  const html=renderToStaticMarkup(<ObjectText object={note} background="#fff0b5"/>);
  expect(html).toContain('color:#ff0000');expect(html).toContain('background-color:#fff176;color:#ff0000');
  expect(renderToStaticMarkup(<NoteInput note={note} onChange={()=>{}} onRange={()=>{}} onFinish={()=>{}}/>)).toContain('color:#ff0000');
 });
 it("uses automatic contrast only when no note ink was chosen",()=>{
  const note=boardObjectSchema.parse({id,type:"sticky-note",backgroundColor:"#17251f"});if(note.type!=="sticky-note")throw Error("fixture");
  expect(noteInk(note)).toBe("#ffffff");expect(noteInk({...note,textColor:"#000000"})).toBe("#000000");
 });
 for(const shapeType of shapeTypes)it(`${shapeType} supports the same text styles and binary persistence`,()=>{
  const shape=boardObjectSchema.parse({id,type:"shape",shapeType,text:"A shaped idea",width:240,height:220,textColor:"#ffffff",fill:"#ffffff",fontWeight:"bold",textAlign:"right"});
  if(shape.type!=="shape")throw Error("fixture");
  expect(noteInk(shape)).toBe("#ffffff");expect(noteAlignment(shape)).toBe("right");
  const box=noteTextBox(shape);expect(box.x).toBeGreaterThanOrEqual(0);expect(box.y).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(shape.width);expect(box.y+box.height).toBeLessThanOrEqual(shape.height);
  const html=renderToStaticMarkup(<ObjectText object={shape} background="#fff"/>);expect(html).toContain('font-weight:bold');expect(html).toContain('text-align:right');expect(html).toContain('color:#ffffff');
  const board=boardDocumentSchema.parse({schemaVersion:1,boardId,objects:[shape]});const next=run(patchObject(board,id,{text:"Edited inside",textAlign:"left"}));
  const doc=new Y.Doc({gc:false});run(writeBoard(doc,next,"test"));const saved=run(persistBoard(doc,boardId));const restored=run(restoreBoard(boardId,null,saved.yjsState));expect(run(readBoard(restored,boardId))).toEqual(next);doc.destroy();restored.destroy();
 });
});
