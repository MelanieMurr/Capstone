import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Effect } from "effect";
import type { SupabaseClient } from "@supabase/supabase-js";
import { apiConfiguration, evaluateWithOpenAI, reserveAPIRequest } from "./openai-api";
import { evaluationNotes, fixtureResult, requestSchema } from "./evaluation";
const { create } = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("openai", async (original) => {
  const actual = await original<typeof import("openai")>();
  class MockClient { static APIError=actual.default.APIError; responses={create}; }
  return { default: MockClient };
});
const input={notes:evaluationNotes,prompt:"grounded",operation:"summary",provider:"openai-api"};
beforeEach(()=>{vi.stubEnv("OPENAI_API_KEY","synthetic-test-key");vi.stubEnv("OPENAI_AI_ENABLED","true");vi.stubEnv("OPENAI_MODEL","gpt-5.4-mini");create.mockResolvedValue({status:"completed",output_text:JSON.stringify(fixtureResult)});});
afterEach(()=>{vi.unstubAllEnvs();vi.clearAllMocks();});
describe("billed server API provider",()=>{
 it("uses bounded stateless structured output and validates source references",async()=>{
  expect((await Effect.runPromise(evaluateWithOpenAI(input))).result).toEqual(fixtureResult);
  expect(create.mock.calls[0]![0]).toMatchObject({model:"gpt-5.4-mini",store:false,max_output_tokens:4000,text:{format:{strict:true,type:"json_schema"}}});
 });
 it("fails closed when disabled or missing credentials",()=>{
  vi.stubEnv("OPENAI_AI_ENABLED","false");expect(()=>Effect.runSync(apiConfiguration())).toThrow();
  vi.stubEnv("OPENAI_AI_ENABLED","true");vi.stubEnv("OPENAI_API_KEY","");expect(()=>Effect.runSync(apiConfiguration())).toThrow();expect(create).not.toHaveBeenCalled();
 });
 it.each([{status:"incomplete",output_text:"{}"},{status:"completed",output_text:""},{status:"completed",output_text:JSON.stringify({...fixtureResult,categories:[{name:"Forged",noteIds:["90000000-0000-4000-8000-000000000001"]}]})}])("rejects incomplete, refused and unrelated output",async(response)=>{
  create.mockResolvedValue(response);await expect(Effect.runPromise(evaluateWithOpenAI(input))).rejects.toThrow();
 });
 it("does not expose provider errors or keys",async()=>{
  create.mockRejectedValue(new Error("private provider detail synthetic-test-key"));await expect(Effect.runPromise(evaluateWithOpenAI(input))).rejects.toThrow("The AI request failed or timed out");
 });
 it("limits combined paid input and accepts normal selections",()=>{
  expect(requestSchema.safeParse(input).success).toBe(true);
  expect(requestSchema.safeParse({...input,notes:Array.from({length:7},(_,i)=>({id:`20000000-0000-4000-8000-${String(i).padStart(12,"0")}`,text:"x".repeat(2000)}))}).success).toBe(false);
 });
 it("requires a successful shared reservation and fails closed on database errors",async()=>{
  const rpc=vi.fn().mockResolvedValue({data:{allowed:true,retryAfter:0,message:"Reserved"},error:null});
  const client={rpc} as unknown as SupabaseClient;
  await Effect.runPromise(reserveAPIRequest(client,"board"));expect(rpc).toHaveBeenCalledWith("reserve_board_ai_request",{target_board:"board"});
  rpc.mockResolvedValue({data:{allowed:false,retryAfter:60,message:"Limit reached"},error:null});await expect(Effect.runPromise(reserveAPIRequest(client,"board"))).rejects.toThrow("Limit reached");
  rpc.mockResolvedValue({data:null,error:{message:"internal"}});await expect(Effect.runPromise(reserveAPIRequest(client,"board"))).rejects.toThrow("AI usage limits are unavailable");
 });
});
