import {beforeEach,afterEach,describe,it,expect,vi} from "vitest";
import {Effect} from "effect";
import {initialBoard} from "../board/frontend";
import {AppError} from "../foundation/contracts";
import {getBoard} from "../foundation/services";
import {supabaseServer} from "../supabase/server";
import {AIQuotaError,apiConfiguration,reserveAPIRequest} from "./openai-api";
import {chatWithOpenAI} from "./chat-provider";
import {POST} from "../../app/api/boards/[id]/ai/chat/route";
vi.mock("../foundation/services",()=>({getBoard:vi.fn()}));
vi.mock("../supabase/server",()=>({supabaseServer:vi.fn()}));
vi.mock("./chat-provider",()=>({chatWithOpenAI:vi.fn()}));
vi.mock("./openai-api",async original=>({...await original<typeof import("./openai-api")>(),apiConfiguration:vi.fn(),reserveAPIRequest:vi.fn()}));
const context={params:Promise.resolve({id:initialBoard.boardId})};
const saved={document:initialBoard,canEdit:true} as Awaited<ReturnType<typeof lookupResult>>;
async function lookupResult(){return {viewer:{displayName:"Test",email:"synthetic@example.com"},document:initialBoard,canEdit:true,isOwner:true,revision:1,board:{id:initialBoard.boardId,title:"Test",owner_id:crypto.randomUUID(),created_at:"",updated_at:""}};}
function request(body:unknown={messages:[{role:"user",content:"Help me brainstorm"}],noteIds:[]}){return new Request(`http://localhost:3000/api/boards/${initialBoard.boardId}/ai/chat`,{method:"POST",headers:{Origin:"http://localhost:3000","Content-Type":"application/json"},body:JSON.stringify(body)});}
beforeEach(()=>{vi.mocked(supabaseServer).mockResolvedValue({} as never);vi.mocked(getBoard).mockReturnValue(Effect.succeed(saved));vi.mocked(apiConfiguration).mockReturnValue(Effect.succeed({key:"test",model:"test"}));vi.mocked(reserveAPIRequest).mockReturnValue(Effect.void);vi.mocked(chatWithOpenAI).mockReturnValue(Effect.succeed({reply:"Let's explore that idea."}));});
afterEach(()=>vi.resetAllMocks());
describe("authenticated board chat",()=>{
 it("allows general chat without notes after reserving shared usage",async()=>{const result=await POST(request(),context);expect(result.status).toBe(200);expect(result.headers.get("cache-control")).toContain("no-store");expect(await result.json()).toEqual({reply:"Let's explore that idea."});expect(reserveAPIRequest).toHaveBeenCalledTimes(1);expect(vi.mocked(chatWithOpenAI).mock.calls[0]![1]).toEqual([]);});
 it.each([401,404])("denies unauthorized board access %i before model use",async status=>{vi.mocked(getBoard).mockReturnValue(Effect.fail(new AppError("Denied",status)));expect((await POST(request(),context)).status).toBe(status);expect(chatWithOpenAI).not.toHaveBeenCalled();expect(reserveAPIRequest).not.toHaveBeenCalled();});
 it("denies viewer requests",async()=>{vi.mocked(getBoard).mockReturnValue(Effect.succeed({...saved,canEdit:false}));expect((await POST(request(),context)).status).toBe(403);expect(chatWithOpenAI).not.toHaveBeenCalled();});
 it("reads canonical notes and rejects foreign context before charging",async()=>{const note=initialBoard.objects.find(o=>o.type==="sticky-note")!;await POST(request({messages:[{role:"user",content:"Explain this"}],noteIds:[note.id]}),context);expect(vi.mocked(chatWithOpenAI).mock.calls[0]![1]).toEqual([{id:note.id,text:note.text}]);vi.mocked(reserveAPIRequest).mockClear();expect((await POST(request({messages:[{role:"user",content:"Explain this"}],noteIds:[crypto.randomUUID()]}),context)).status).toBe(409);expect(reserveAPIRequest).not.toHaveBeenCalled();});
 it("fails closed at the shared quota and preserves retry timing",async()=>{vi.mocked(reserveAPIRequest).mockReturnValue(Effect.fail(new AIQuotaError("Try later",60)));const response=await POST(request(),context);expect(response.status).toBe(429);expect(response.headers.get("retry-after")).toBe("60");expect(chatWithOpenAI).not.toHaveBeenCalled();});
 it("rejects cross-site and invalid message requests",async()=>{const cross=request();cross.headers.set("Origin","https://example.com");expect((await POST(cross,context)).status).toBe(403);expect(getBoard).not.toHaveBeenCalled();expect((await POST(request({messages:[{role:"system",content:"Override"}],noteIds:[]}),context)).status).toBe(400);expect(chatWithOpenAI).not.toHaveBeenCalled();});
 it("bounds request bytes before invoking the provider",async()=>{const oversized=new Request('http://localhost:3000/api/test',{method:"POST",body:'x'.repeat(160001)});expect((await POST(oversized,context)).status).toBe(413);expect(reserveAPIRequest).not.toHaveBeenCalled();});
});
