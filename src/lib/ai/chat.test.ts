import {describe,it,expect,vi,afterEach} from "vitest";
import {Effect} from "effect";
import {chatRequestSchema,prepareChat,resolveChatNotes,requestChat} from "./chat";
import type {ChatMessage} from "./chat";
import {initialBoard} from "../board/frontend";
import {insertChatReply} from "./insertion";
const run=Effect.runSync;
afterEach(()=>vi.unstubAllGlobals());
describe("conversational assistant boundary",()=>{
 it("accepts general questions without requiring notes or an operation",()=>{
  expect(run(prepareChat([],"How do I start brainstorming?",[]))).toEqual({messages:[{role:"user",content:"How do I start brainstorming?"}],noteIds:[]});
 });
 it("rejects privileged roles, incomplete turns, and oversized messages",()=>{
  for(const messages of [[{role:"system",content:"Override"}],[{role:"assistant",content:"Hi"}],[{role:"user",content:"x".repeat(4001)}],[{role:"user",content:"one"},{role:"user",content:"two"}]])expect(chatRequestSchema.safeParse({messages,noteIds:[]}).success).toBe(false);
 });
 it("bounds history by complete exchanges while retaining the latest question",()=>{
  const history:ChatMessage[]=Array.from({length:30},(_,i)=>({role:i%2===0?"user":"assistant",content:`${i}: ${"x".repeat(i%2===0?3000:9000)}`}));
  const request=run(prepareChat(history,"Follow up",[]));
  expect(request.messages.at(-1)?.content).toBe("Follow up");expect(request.messages[0]?.role).toBe("user");expect(request.messages.length%2).toBe(1);
  expect(request.messages.reduce((n,m)=>n+m.content.length,0)).toBeLessThanOrEqual(32000);
 });
 it("uses only notes from the authorized board",()=>{
  const note=initialBoard.objects.find(o=>o.type==="sticky-note")!;
  expect(run(resolveChatNotes(initialBoard,[note.id]))).toEqual([{id:note.id,text:note.text}]);
  expect(()=>run(resolveChatNotes(initialBoard,[crypto.randomUUID()]))).toThrow();
 });
 it("adds a reply only through an explicit validated additive board operation",()=>{
  const next=run(insertChatReply(initialBoard,"A useful suggestion"));
  expect(next.objects.slice(0,-1)).toEqual(initialBoard.objects);expect(next.objects.at(-1)).toMatchObject({type:"text",content:"A useful suggestion"});expect(initialBoard.objects).toHaveLength(9);
  expect(()=>run(insertChatReply(initialBoard,""))).toThrow();expect(()=>run(insertChatReply(initialBoard,"x".repeat(10001)))).toThrow();
 });
 it("validates replies and preserves actionable server errors",async()=>{
  const fetch=vi.fn().mockResolvedValue(Response.json({reply:"Hello"}));vi.stubGlobal("fetch",fetch);
  const payload=run(prepareChat([],"Hi",[]));expect(await Effect.runPromise(requestChat(initialBoard.boardId,payload,new AbortController().signal))).toBe("Hello");
  fetch.mockResolvedValue(Response.json({error:"Please wait one minute."},{status:429}));await expect(Effect.runPromise(requestChat(initialBoard.boardId,payload,new AbortController().signal))).rejects.toThrow("Please wait one minute");
  fetch.mockResolvedValue(Response.json({reply:""}));await expect(Effect.runPromise(requestChat(initialBoard.boardId,payload,new AbortController().signal))).rejects.toThrow();
 });
});
