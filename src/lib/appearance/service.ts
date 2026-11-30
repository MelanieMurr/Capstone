import { Effect } from "effect";
import type { SupabaseClient } from "@supabase/supabase-js";
import { appearanceSchema,defaultAppearance } from "./model";
import { authenticated } from "../foundation/services";
import { AppError } from "../foundation/contracts";
export const readAppearance=(client:SupabaseClient,userId:string)=>Effect.tryPromise({try:async()=>{
  const {data,error}=await client.from("user_appearance").select("theme,background").eq("user_id",userId).maybeSingle();
  if(error)throw error;return appearanceSchema.parse(data??defaultAppearance);
},catch:()=>new AppError("Appearance settings could not be loaded.",503)});
export const appearanceRequest=(client:SupabaseClient,input?:unknown)=>Effect.gen(function*(){
  const user=yield* authenticated(client);
  if(input===undefined)return yield* readAppearance(client,user.id);
  const value=yield* Effect.try({try:()=>appearanceSchema.parse(input),catch:()=>new AppError("Choose a valid theme and background color.",400)});
  yield* Effect.tryPromise({try:async()=>{const {error}=await client.from("user_appearance").upsert({user_id:user.id,...value});if(error)throw error;},catch:()=>new AppError("Appearance settings could not be saved.",503)});
  return value;
});
