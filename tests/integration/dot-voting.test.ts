import {test} from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
const socket=process.env.COCANVAS_VOTING_TEST_SOCKET;
const board='10000000-0000-4000-8000-000000000010',owner='10000000-0000-4000-8000-000000000001',viewer='10000000-0000-4000-8000-000000000002',outsider='10000000-0000-4000-8000-000000000003';
const notes=[11,12,13].map(i=>`10000000-0000-4000-8000-${String(i).padStart(12,'0')}`);
test('dot voting authorization, last-vote races, close races, cleanup and restoration',{skip:socket!=='/private/tmp/cocanvas-voting-tests'},async()=>{
 const pool=new pg.Pool({host:socket,port:55459,database:'postgres',max:8});
 async function context(user:string){const c=await pool.connect();await c.query('begin');await c.query('set local role authenticated');await c.query("select set_config('request.jwt.claim.sub',$1,true)",[user]);return c;}
 async function call(user:string,command?:unknown){const c=await context(user);try{const r=await c.query(command?'select public.change_board_vote($1,$2) as status':'select public.board_voting_status($1) as status',command?[board,command]:[board]);await c.query('commit');return r.rows[0].status;}catch(e){await c.query('rollback');throw e;}finally{c.release();}}
 const snapshot=(ids=notes)=>JSON.stringify({objects:ids.map(id=>({id,type:'sticky-note'}))});
 try{
  await pool.query('truncate public.board_votes,public.board_vote_rounds,public.board_collaborators,public.board_documents,public.boards,auth.users cascade');
  await pool.query('insert into auth.users values($1),($2),($3)',[owner,viewer,outsider]);await pool.query('insert into public.boards values($1,$2)',[board,owner]);await pool.query('insert into public.board_documents values($1,$2)',[board,snapshot()]);await pool.query("insert into public.board_collaborators values($1,$2,'viewer')",[board,viewer]);
  assert.equal((await call(owner)).state,'idle');await assert.rejects(call(outsider),/Board access required/);await assert.rejects(call(viewer,{action:'start',allowance:1,allowViewers:true}),/Only the owner/);
  let status=await call(owner,{action:'start',allowance:1,allowViewers:true});assert.equal(status.state,'open');assert.equal(status.canVote,true);const roundId=status.roundId;
  const vote=(objectId:string,selected=true)=>({action:'vote',roundId,objectId,selected});
  await assert.rejects(call(outsider,vote(notes[0]!)),/Board access required/);
  const race=await Promise.allSettled([call(viewer,vote(notes[0]!)),call(viewer,vote(notes[1]!))]);assert.equal(race.filter(r=>r.status==='fulfilled').length,1);
  status=await call(viewer);assert.equal(status.ownVotes.length,1);const chosen=status.ownVotes[0];assert.equal((await call(viewer,vote(chosen))).ownVotes.length,1);
  assert.equal((await call(owner,vote(notes[2]!))).ownVotes.length,1);
  await assert.rejects(call(viewer,{...vote(notes[2]!),voter_id:owner}),/Invalid vote/);
  await call(viewer,vote(chosen,false));await call(viewer,vote(chosen,false));assert.equal((await call(viewer)).ownVotes.length,0);
  const closing=await context(owner);await closing.query('select public.change_board_vote($1,$2)',[board,{action:'close',roundId}]);const late=call(viewer,vote(notes[0]!));const outcome=late.then(()=>false,()=>true);await new Promise(r=>setTimeout(r,30));await closing.query('commit');closing.release();assert.equal(await outcome,true);assert.equal((await call(owner)).state,'closed');
  status=await call(owner,{action:'reset',roundId});assert.equal(status.state,'idle');assert.deepEqual(status.totals,{});
  status=await call(owner,{action:'start',allowance:2,allowViewers:false});await assert.rejects(call(viewer,{...vote(notes[0]!),roundId:status.roundId}),/Viewers cannot vote/);
  await pool.query("update public.board_collaborators set permission='editor' where board_id=$1 and user_id=$2",[board,viewer]);await call(viewer,{...vote(notes[0]!),roundId:status.roundId});await pool.query("update public.board_collaborators set permission='viewer' where board_id=$1 and user_id=$2",[board,viewer]);assert.equal((await call(viewer)).ownVotes.length,0);
  await call(owner,{action:'reset',roundId:status.roundId});status=await call(owner,{action:'start',allowance:2,allowViewers:true});
  await call(viewer,{...vote(notes[0]!),roundId:status.roundId});await pool.query('update public.board_documents set snapshot=$2 where board_id=$1',[board,snapshot(notes.slice(1))]);assert.equal((await call(viewer)).ownVotes.length,0);
  await pool.query('update public.board_documents set snapshot=$2 where board_id=$1',[board,snapshot()]);assert.ok(!(await call(owner)).eligibleIds.includes(notes[0]));
  await call(viewer,{...vote(notes[1]!),roundId:status.roundId});await pool.query('delete from public.board_collaborators where board_id=$1 and user_id=$2',[board,viewer]);await assert.rejects(call(viewer),/Board access/);assert.deepEqual((await call(owner)).totals,{});
  const perms=await pool.query("select has_table_privilege('authenticated','public.board_votes','INSERT') as ballot_write,has_table_privilege('authenticated','public.board_votes','SELECT') as ballot_read,has_function_privilege('anon','public.change_board_vote(uuid,jsonb)','EXECUTE') as anonymous,(select prosecdef from pg_proc where oid='public.change_board_vote(uuid,jsonb)'::regprocedure) as public_definer");assert.deepEqual(perms.rows[0],{ballot_write:false,ballot_read:false,anonymous:false,public_definer:false});
 }finally{await pool.end();}
});
