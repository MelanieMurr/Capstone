import { Effect } from "effect";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "../foundation/contracts";
import { authenticated } from "../foundation/services";
import { voteCommandSchema,voteStatusSchema } from "./contracts";
export const voting=(client:SupabaseClient,boardId:string,input?:unknown)=>Effect.gen(function*(){
 yield* authenticated(client);
 if(!z.uuid().safeParse(boardId).success)return yield* Effect.fail(new AppError("Board not found.",404));
 const command=input===undefined?undefined:yield* Effect.try({try:()=>voteCommandSchema.parse(input),catch:()=>new AppError("Invalid voting request.",400)});
 return yield* Effect.tryPromise({try:async()=>{
  const {data,error}=command?await client.rpc("change_board_vote",{target_board:boardId,command}):await client.rpc("board_voting_status",{target_board:boardId});
  if(error)throw new AppError(error.code==="42501"?"You do not have permission for this voting action.":error.code==="P0001"?error.message:error.code==="22023"?error.message:"Voting is unavailable. Please try again.",error.code==="42501"?403:error.code==="P0001"?409:error.code==="22023"?400:503);
  return voteStatusSchema.parse(data);
 },catch:(e)=>e instanceof AppError?e:new AppError("Voting is unavailable. Please try again.",503)});
});
