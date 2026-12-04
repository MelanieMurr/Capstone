import { Effect } from "effect";
import { boardDocumentSchema } from "./model";
import type { BoardDocument } from "./model";
import { pasteSelection, encodeSelection } from "./interaction";
export const templateNames={blank:"Blank board",mindmap:"Mind map",retrospective:"Retrospective",planner:"Project planner"} as const;
export type TemplateId=keyof typeof templateNames;
const seed="00000000-0000-4000-8000-000000000000";
const id=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
/** Version 1 uses the existing board schema; template IDs are never instance IDs. */
export function templatePreview(template:TemplateId):BoardDocument {
 if(!Object.hasOwn(templateNames,template))throw new Error("Unknown board template.");
 const note=(n:number,text:string,x:number,y:number,color="#fff0b5")=>({id:id(n),type:"sticky-note" as const,text,x,y,width:220,height:170,backgroundColor:color,zIndex:n});
 const objects=template==="blank"?[]:template==="mindmap"?[
  note(1,"Our big idea",340,220),note(2,"Who is it for?",40,40,"#d9ede5"),note(3,"What could we try?",640,40,"#eadff3"),note(4,"Next steps",340,460,"#d5e7f5"),
  ...[2,3,4].map((n,i)=>({id:id(10+i),type:"connector" as const,start:{kind:"attached" as const,objectId:id(1),anchorX:.5,anchorY:.5},end:{kind:"attached" as const,objectId:id(n),anchorX:.5,anchorY:.5},zIndex:0}))
 ]:template==="retrospective"?[
  note(1,"What went well?",40,40,"#d9ede5"),note(2,"What was difficult?",320,40,"#f7d6c7"),note(3,"What will we try next?",600,40,"#d5e7f5"),note(4,"Add a win…",40,260),note(5,"Add a challenge…",320,260),note(6,"Add an experiment…",600,260)
 ]:[note(1,"To do",40,40,"#eadff3"),note(2,"In progress",320,40,"#d5e7f5"),note(3,"Done",600,40,"#d9ede5"),note(4,"Define the goal",40,260),note(5,"Break it into tasks",40,470),note(6,"Add your current task",320,260),note(7,"Celebrate a milestone",600,260)];
 return boardDocumentSchema.parse({schemaVersion:1,boardId:seed,objects});
}
export const instantiateTemplate=(template:TemplateId,boardId:string)=>Effect.gen(function*(){
 const source=yield* Effect.try({try:()=>templatePreview(template),catch:()=>new Error("Unknown board template.")});
 const empty=yield* Effect.try({try:()=>boardDocumentSchema.parse({schemaVersion:1,boardId,objects:[]}),catch:()=>new Error("Invalid new board identity.")});
 if(!source.objects.length)return empty;
 return (yield* pasteSelection(empty,yield* encodeSelection(source,source.objects.map(o=>o.id)),{x:40,y:40})).board;
});
