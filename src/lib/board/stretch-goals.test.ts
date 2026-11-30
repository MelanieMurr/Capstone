import { describe,it,expect } from "vitest";
import { Effect } from "effect";
import * as Y from "yjs";
import { boardDocumentSchema,resolveEndpoint } from "./model";
import { patchObject, resizeObject, deleteObject } from "./operations";
import { shapeTypes,shapeAnchor,shapeTextBox } from "./shapes";
import { boardBounds,minimapLayout,fitContent } from "./minimap";
import { changeHighlight } from "./highlights";
import { resolveHighlight,highlightSegments } from "./highlight-model";
import { changesBetween,applyChanges,writeBoard,readBoard } from "../collaboration/shared-board";
import { appearanceSchema,readableColor,luminance } from "../appearance/model";
const run=<A,>(program:Effect.Effect<A,Error>)=>Effect.runSync(program);
const boardId="10000000-0000-4000-8000-000000000001",id="10000000-0000-4000-8000-000000000002";
const board=()=>boardDocumentSchema.parse({schemaVersion:1,boardId,objects:[{id,type:"sticky-note",text:"Alpha beta gamma"}]});
describe("new canvas geometry and personal appearance",()=>{
 it.each(shapeTypes)("renders %s labels inside the supported shape footprint and resolves rotated attachments",shapeType=>{
  const b=boardDocumentSchema.parse({schemaVersion:1,boardId,objects:[{id,type:"shape",shapeType,width:200,height:160,rotation:90,text:"Label"}]});
  const shape=b.objects[0]!;if(shape.type!=="shape")throw Error();
  const box=shapeTextBox(shape);expect(box.x).toBeGreaterThanOrEqual(0);expect(box.width).toBeLessThanOrEqual(shape.width);
  const resized=run(resizeObject(b,id,"bottom-right",{x:30,y:50}));
  const styled=run(patchObject(resized,id,{fill:"#aabbcc",rotation:315}));expect(styled.objects[0]).toMatchObject({text:"Label",fill:"#aabbcc",shapeType});expect(run(deleteObject(styled,id)).objects).toHaveLength(0);
  const p=shapeAnchor(shape,1,.5),endpoint=resolveEndpoint({kind:"attached",objectId:id,anchorX:1,anchorY:.5},b.objects)!;
  expect(endpoint.x).toBeCloseTo(-p.y);expect(endpoint.y).toBeCloseTo(p.x);
 });
 it("preserves old shape defaults and bounds rotated objects and detached connectors",()=>{
  const b=boardDocumentSchema.parse({schemaVersion:1,boardId,objects:[{id,type:"shape",x:100,y:100,width:200,height:100,rotation:90},{id:"10000000-0000-4000-8000-000000000003",type:"connector",start:{kind:"free",x:-500,y:-100},end:{kind:"free",x:0,y:0}}]});
  expect(b.objects[0]).toMatchObject({shapeType:"rectangle",text:""});expect(run(boardBounds(b))).toMatchObject({x:-500,y:-100,width:600,height:400});
 });
 it("keeps overview rendering bounded and covers distant content and viewport",()=>{
  const b=boardDocumentSchema.parse({schemaVersion:1,boardId,objects:Array.from({length:10000},(_,i)=>({id:`20000000-0000-4000-8000-${String(i).padStart(12,"0")}`,type:"shape",x:i*300,y:i%100*200}))});
  const start=performance.now();const m=run(minimapLayout(b,{x:300,y:100,scale:.25},{width:800,height:600}));
  expect(m.cells.length).toBeLessThanOrEqual(1536);expect(m.bounds.width).toBeGreaterThan(2999700);expect(m.visible.x).toBe(-1200);
  console.info(`10,000-object minimap computation: ${(performance.now()-start).toFixed(1)}ms; ${m.cells.length} cells`);
  expect(run(fitContent(b,{width:800,height:600})).scale).toBe(.25);
  expect(run(boardBounds({...b,objects:[]}))).toEqual({x:0,y:0,width:800,height:600});
 });
 it("rejects executable colors and provides readable contrast",()=>{
  expect(appearanceSchema.safeParse({theme:"dark",background:"url(https://example.com)"}).success).toBe(false);
  for(const background of ["#ffffff","#000000","#ff0000","#00ff00","#0000ff"]){const foreground=readableColor("#222222",background);const a=luminance(foreground),b=luminance(background);expect((Math.max(a,b)+.05)/(Math.min(a,b)+.05)).toBeGreaterThanOrEqual(4.5);}
 });
});
describe("anchored text highlights",()=>{
 it("supports selected subranges, overlap replacement, removal, and escaped plain text",()=>{
  let b=run(changeHighlight(board(),id,0,10,"#fff176"));b=run(changeHighlight(b,id,6,10,"#90caf9"));
  const o=b.objects[0]!;if(o.type!=="sticky-note")throw Error();
  expect(highlightSegments(o.text,o.highlights).filter(s=>s.color).map(s=>[s.text,s.color])).toEqual([["Alpha ","#fff176"],["beta","#90caf9"]]);
  b=run(changeHighlight(b,id,0,5,null));const item=b.objects[0]!;if(item.type!=="sticky-note")throw Error();
  expect(highlightSegments(item.text,item.highlights)[0]!.color).toBeUndefined();
 });
 it("rebases insertion, deletion, replacement and disjoint text changes",()=>{
  const h={id,start:6,end:10,color:"#fff176" as const,source:"Alpha beta gamma"};
  expect(resolveHighlight(h,"XX Alpha beta gamma")?.start).toBe(9);
  expect(resolveHighlight(h,"Alpha gamma")).toBeNull();
  expect(resolveHighlight(h,"Alpha better gamma")).toMatchObject({start:6,end:12});
  expect(resolveHighlight(h,"New Alpha beta gamma!!!")).toMatchObject({start:10,end:14});
 });
 it("replaces a range at capacity and rejects splitting emoji",()=>{
  let b=run(patchObject(board(),id,{text:"abcdefghijklmnopqrstuvwx"}));
  for(let i=0;i<12;i++)b=run(changeHighlight(b,id,i*2,i*2+1,"#fff176"));
  const next=run(changeHighlight(b,id,0,1,"#90caf9"));const doc=new Y.Doc();run(writeBoard(doc,b,"seed"));
  expect(()=>run(applyChanges(doc,boardId,run(changesBetween(b,next)),"replace"))).not.toThrow();
  const object=run(readBoard(doc,boardId)).objects[0]!;expect("highlights" in object&&object.highlights?.length).toBe(12);doc.destroy();
  const emoji=run(patchObject(board(),id,{text:"😀 emoji"}));expect(()=>run(changeHighlight(emoji,id,0,1,"#fff176"))).toThrow();
 });
 it("merges independent ranges and text edits, scopes undo, restores binary and copies exports",()=>{
  const base=board(),doc=new Y.Doc();run(writeBoard(doc,base,"seed"));
  const a={},b={};const undo=new Y.UndoManager(doc.getMap("objects"),{trackedOrigins:new Set([a]),captureTimeout:0});
  const first=run(changeHighlight(base,id,0,5,"#fff176")),second=run(changeHighlight(base,id,11,16,"#90caf9"));
  run(applyChanges(doc,boardId,run(changesBetween(base,first)),a));run(applyChanges(doc,boardId,run(changesBetween(base,second)),b));
  run(applyChanges(doc,boardId,[{kind:"patch",id,patch:{text:"NEW Alpha beta gamma"}}],b));
  undo.undo();let current=run(readBoard(doc,boardId)).objects[0]!;if(current.type!=="sticky-note")throw Error();
  expect(current.text).toBe("NEW Alpha beta gamma");expect(current.highlights).toHaveLength(1);expect(highlightSegments(current.text,current.highlights).filter(s=>s.color).map(s=>s.text)).toEqual(["gamma"]);
  undo.redo();const restored=new Y.Doc();Y.applyUpdate(restored,Y.encodeStateAsUpdate(doc));expect(run(readBoard(restored,boardId))).toEqual(run(readBoard(doc,boardId)));
  expect(boardDocumentSchema.parse(JSON.parse(JSON.stringify(run(readBoard(doc,boardId)))))).toEqual(run(readBoard(doc,boardId)));
  undo.destroy();doc.destroy();restored.destroy();
 });
});
