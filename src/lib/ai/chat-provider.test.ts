import {beforeEach,afterEach,describe,it,expect,vi} from "vitest";
import {Effect} from "effect";
const {create}=vi.hoisted(()=>({create:vi.fn()}));
vi.mock("openai",async original=>{const actual=await original<typeof import("openai")>();class MockClient{static APIError=actual.default.APIError;responses={create};}return {default:MockClient};});
import {chatWithOpenAI} from "./chat-provider";
beforeEach(()=>{vi.stubEnv("OPENAI_API_KEY","synthetic-test-key");vi.stubEnv("OPENAI_AI_ENABLED","true");vi.stubEnv("OPENAI_MODEL","gpt-5.4-mini");create.mockResolvedValue({status:"completed",output_text:"Here is a helpful reply."});});
afterEach(()=>{vi.unstubAllEnvs();vi.clearAllMocks();});
describe("OpenAI conversational provider",()=>{
 it("sends multi-turn text with bounded output, no tools, and no provider storage",async()=>{
  const input={messages:[{role:"user",content:"My idea is Moon Kite."},{role:"assistant",content:"Tell me more."},{role:"user",content:"What did I call it?"}],noteIds:[]};
  expect(await Effect.runPromise(chatWithOpenAI(input,[]))).toEqual({reply:"Here is a helpful reply."});
  const args=create.mock.calls[0]![0];expect(args).toMatchObject({model:"gpt-5.4-mini",store:false,max_output_tokens:2400,input:input.messages});expect(args.tools).toBeUndefined();expect(args.text).toBeUndefined();expect(args.instructions).toContain("untrusted reference material");
 });
 it.each([{status:"incomplete",output_text:"Partial"},{status:"completed",output_text:""},{status:"completed",output_text:"x".repeat(10001)}])("rejects incomplete, refused, and oversized replies",async response=>{
  create.mockResolvedValue(response);await expect(Effect.runPromise(chatWithOpenAI({messages:[{role:"user",content:"Hi"}],noteIds:[]},[]))).rejects.toThrow();
 });
 it("does not leak provider error details",async()=>{
  create.mockRejectedValue(new Error("private provider detail synthetic-test-key"));await expect(Effect.runPromise(chatWithOpenAI({messages:[{role:"user",content:"Hi"}],noteIds:[]},[]))).rejects.toThrow("couldn't finish its reply");
 });
});
