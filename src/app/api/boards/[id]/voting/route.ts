import { Effect } from "effect";
import { supabaseServer } from "../../../../../lib/supabase/server";
import { AppError } from "../../../../../lib/foundation/contracts";
import { mutationOrigin,readJSON,jsonResult } from "../../../../../lib/foundation/http";
import { voting } from "../../../../../lib/voting/service";
export const runtime="nodejs";
function handle(request:Request,context:{params:Promise<{id:string}>},mutate=false){return jsonResult(Effect.gen(function*(){
 const {id}=yield* Effect.promise(()=>context.params);
 const client=yield* Effect.tryPromise({try:supabaseServer,catch:()=>new AppError("Voting is unavailable.",503)});
 return yield* voting(client,id,mutate?yield* readJSON(request,2048):undefined);
}));}
export function GET(request:Request,context:{params:Promise<{id:string}>}){return handle(request,context);}
export function POST(request:Request,context:{params:Promise<{id:string}>}){if(!mutationOrigin(request))return Response.json({error:"Invalid request origin."},{status:403});return handle(request,context,true);}
