import { test } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
// Deliberately restricted to a disposable local test socket; never use the hosted database.
const socket=process.env.COCANVAS_AI_TEST_SOCKET;
const enabled=socket==="/private/tmp/cocanvas-api-quota-test";
const board="20000000-0000-4000-8000-000000000001",owner="10000000-0000-4000-8000-000000000001",viewer="10000000-0000-4000-8000-000000000002";
test("atomic quota reservations, editor gating, UTC rollover and private storage",{skip:!enabled},async()=>{
 const pool=new pg.Pool({host:socket,port:55449,database:"postgres",max:12});
 const query=async(sql:string)=>pool.query(sql);
 const reserve=async(user=owner)=>{const c=await pool.connect();try{await c.query("begin");await c.query("set local role authenticated");await c.query("select set_config('request.jwt.claim.sub',$1,true)",[user]);const r=await c.query("select public.reserve_board_ai_request($1) as result",[board]);await c.query("commit");return r.rows[0].result;}catch(e){await c.query("rollback");throw e;}finally{c.release();}};
 try {
  await query("truncate private.board_ai_user_limits; update private.board_ai_global_limit set minute_used=0,day_used=0");
  await assert.rejects(reserve(viewer),/Editor access required/);
  const batch=await Promise.all(Array.from({length:12},()=>reserve()));assert.equal(batch.filter(r=>r.allowed).length,4);
  assert.equal((await query("select day_used from private.board_ai_global_limit")).rows[0].day_used,4);
  await query("update private.board_ai_user_limits set minute_start=now()-interval '2 minutes',day_used=20");assert.equal((await reserve()).allowed,false);
  await query("update private.board_ai_user_limits set minute_start=now()-interval '2 minutes',day_start=current_date-1");assert.equal((await reserve()).allowed,true);
  await query("update private.board_ai_global_limit set day_used=100");assert.equal((await reserve()).allowed,false);
  await query("update private.board_ai_global_limit set day_start=current_date-1,minute_start=now()-interval '2 minutes'");assert.equal((await reserve()).allowed,true);
  const perms=await query("select has_table_privilege('authenticated','private.board_ai_user_limits','SELECT') as can_read, has_table_privilege('authenticated','private.board_ai_user_limits','UPDATE') as can_write,has_function_privilege('anon','public.reserve_board_ai_request(uuid)','EXECUTE') as anonymous, (select prosecdef from pg_proc where oid='public.reserve_board_ai_request(uuid)'::regprocedure) as public_definer");
  assert.deepEqual(perms.rows[0],{can_read:false,can_write:false,anonymous:false,public_definer:false});
 } finally {await pool.end();}
});
