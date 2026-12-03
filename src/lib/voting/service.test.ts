import { describe,it,expect,vi } from "vitest";
import { Effect } from "effect";
import type {SupabaseClient} from "@supabase/supabase-js";
import { voting } from "./service";
import { voteCommandSchema } from "./contracts";
const id="10000000-0000-4000-8000-000000000001";
const status={roundId:null,state:"idle",allowance:3,allowViewers:true,eligibleIds:[],ownVotes:[],totals:{},canManage:true,canVote:false};
const fixture=()=>{const rpc=vi.fn().mockResolvedValue({data:status,error:null});const auth={getUser:vi.fn().mockResolvedValue({data:{user:{id}},error:null})};return{rpc,auth,client:{rpc,auth} as unknown as SupabaseClient};};
describe("voting boundary",()=>{
 it("requires a signed-in user before calling voting RPCs",async()=>{const f=fixture();f.auth.getUser.mockResolvedValue({data:{user:null} as never,error:null});await expect(Effect.runPromise(voting(f.client,id))).rejects.toThrow("Please sign in");expect(f.rpc).not.toHaveBeenCalled();});
 it("validates round settings and rejects spoofed voter identities",()=>{expect(voteCommandSchema.safeParse({action:"start",allowance:11,allowViewers:true}).success).toBe(false);expect(voteCommandSchema.safeParse({action:"vote",roundId:id,objectId:id,selected:true,voterId:id}).success).toBe(false);expect(voteCommandSchema.safeParse({action:"reset"}).success).toBe(false);});
 it("uses the session-bound RPC for status and desired-state votes",async()=>{const f=fixture();expect(await Effect.runPromise(voting(f.client,id))).toEqual(status);const command={action:"vote",roundId:id,objectId:id,selected:true};await Effect.runPromise(voting(f.client,id,command));expect(f.rpc).toHaveBeenLastCalledWith("change_board_vote",{target_board:id,command});});
 it.each([["42501",403],["P0001",409],["22023",400],["internal",503]])("maps %s failures safely",async(code,expected)=>{const f=fixture();f.rpc.mockResolvedValue({data:null,error:{code,message:"Round changed"}});try{await Effect.runPromise(voting(f.client,id));expect.fail();}catch(e){expect((e as {status:number}).status).toBe(expected);}});
});
