import { Effect } from "effect";
import { AppError } from "../../../lib/foundation/contracts";
import { supabaseServer } from "../../../lib/supabase/server";
import { appearanceRequest } from "../../../lib/appearance/service";
import { mutationOrigin,readJSON,jsonResult } from "../../../lib/foundation/http";
export const runtime="nodejs";
export async function GET(){return jsonResult(Effect.gen(function*(){const client=yield* Effect.tryPromise({try:supabaseServer,catch:()=>new AppError("Settings are unavailable.",503)});return yield* appearanceRequest(client);}));}
export async function PATCH(request:Request){
  if(!mutationOrigin(request))return Response.json({error:"Invalid request origin."},{status:403});
  return jsonResult(Effect.gen(function*(){const body=yield* readJSON(request,1024);const client=yield* Effect.tryPromise({try:supabaseServer,catch:()=>new AppError("Settings are unavailable.",503)});return yield* appearanceRequest(client,body);}));
}
