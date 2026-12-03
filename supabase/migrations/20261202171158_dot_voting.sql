-- Voting is separate from canvas/Yjs edits; only guarded RPCs mutate these tables.
create table public.board_vote_rounds (
 board_id uuid primary key references public.boards(id) on delete cascade,
 round_id uuid not null default gen_random_uuid(),
 state text not null check(state in ('idle','open','closed')),
 allowance integer not null check(allowance between 1 and 10),
 allow_viewers boolean not null,
 eligible_ids uuid[] not null default '{}'
);
create table public.board_votes (
 board_id uuid not null references public.board_vote_rounds(board_id) on delete cascade,
 round_id uuid not null,
 voter_id uuid not null references auth.users(id) on delete cascade,
 object_id uuid not null,
 primary key(board_id,round_id,voter_id,object_id)
);
create index board_votes_voter on public.board_votes(voter_id);
alter table public.board_vote_rounds enable row level security;
alter table public.board_votes enable row level security;
revoke all on public.board_vote_rounds,public.board_votes from public,anon,authenticated;
-- No direct access, including individual ballots. Totals are exposed by the checked RPC.
create policy no_direct_round_access on public.board_vote_rounds for all to authenticated using(false) with check(false);
create policy no_direct_vote_access on public.board_votes for all to authenticated using(false) with check(false);

create function private.board_voting_status(target_board uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare r public.board_vote_rounds%rowtype; owner uuid; own jsonb; counts jsonb; editor boolean;
begin
 if auth.uid() is null or not private.can_access_board(target_board,false) then raise exception 'Board access required' using errcode='42501'; end if;
 select owner_id into owner from public.boards where id=target_board;
 editor:=private.can_access_board(target_board,true);
 select * into r from public.board_vote_rounds where board_id=target_board;
 if not found then return jsonb_build_object('roundId',null,'state','idle','allowance',3,'allowViewers',true,'eligibleIds','[]'::jsonb,'ownVotes','[]'::jsonb,'totals','{}'::jsonb,'canManage',owner=auth.uid(),'canVote',false); end if;
 select coalesce(jsonb_agg(object_id order by object_id),'[]'::jsonb) into own from public.board_votes where board_id=target_board and round_id=r.round_id and voter_id=auth.uid();
 select coalesce(jsonb_object_agg(v.object_id,v.amount),'{}'::jsonb) into counts from (select object_id,count(*) amount from public.board_votes where board_id=target_board and round_id=r.round_id group by object_id) v;
 return jsonb_build_object('roundId',r.round_id,'state',r.state,'allowance',r.allowance,'allowViewers',r.allow_viewers,'eligibleIds',to_jsonb(r.eligible_ids),'ownVotes',own,'totals',counts,'canManage',owner=auth.uid(),'canVote',r.state='open' and (editor or r.allow_viewers));
end;
$$;
revoke all on function private.board_voting_status(uuid) from public,anon;
grant execute on function private.board_voting_status(uuid) to authenticated;
create function public.board_voting_status(target_board uuid) returns jsonb language sql stable security invoker set search_path='' as $$ select private.board_voting_status(target_board); $$;
revoke all on function public.board_voting_status(uuid) from public,anon;
grant execute on function public.board_voting_status(uuid) to authenticated;

create function private.change_board_vote(target_board uuid, command jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r public.board_vote_rounds%rowtype; owner uuid; permission text; saved jsonb; action text:=command->>'action'; object uuid; desired boolean; eligible uuid[];
begin
 if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
 select owner_id into owner from public.boards where id=target_board for share;
 if owner is null then raise exception 'Board access required' using errcode='42501'; end if;
 -- Every writer takes document -> membership -> round locks in this order.
 select snapshot into saved from public.board_documents where board_id=target_board for share;
 if owner<>auth.uid() then
  select c.permission into permission from public.board_collaborators c where c.board_id=target_board and c.user_id=auth.uid() for share;
  if permission is null then raise exception 'Board access required' using errcode='42501'; end if;
 end if;
 if jsonb_typeof(command)<>'object' or action is null or action not in ('start','close','reset','vote') then raise exception 'Invalid voting action' using errcode='22023'; end if;
 if action='start' then
  if owner<>auth.uid() then raise exception 'Only the owner can manage voting' using errcode='42501'; end if;
  if (command-'action'-'allowance'-'allowViewers'-'expectedRoundId')<>'{}'::jsonb
    or jsonb_typeof(command->'allowance') is distinct from 'number' or (command->>'allowance') !~ '^[0-9]+$'
    or (command->>'allowance')::numeric not between 1 and 10 or jsonb_typeof(command->'allowViewers') is distinct from 'boolean' then raise exception 'Invalid round settings' using errcode='22023'; end if;
  insert into public.board_vote_rounds(board_id,state,allowance,allow_viewers) values(target_board,'idle',3,true) on conflict do nothing;
 end if;
 select * into r from public.board_vote_rounds where board_id=target_board for update;
 if not found then raise exception 'No voting round' using errcode='P0001'; end if;
 if action='start' then
  if r.state<>'idle' then raise exception 'Reset the existing round before starting another' using errcode='P0001'; end if;
  select coalesce(array_agg((o->>'id')::uuid),'{}') into eligible from jsonb_array_elements(coalesce(saved->'objects','[]')) o where o->>'type'='sticky-note';
  if cardinality(eligible)=0 then raise exception 'Add a saved sticky note before starting voting' using errcode='P0001'; end if;
  if cardinality(eligible)>1000 then raise exception 'Voting supports at most 1000 sticky notes per round' using errcode='22023'; end if;
  update public.board_vote_rounds set round_id=gen_random_uuid(),state='open',allowance=(command->>'allowance')::int,allow_viewers=(command->>'allowViewers')::boolean,eligible_ids=eligible where board_id=target_board;
 elsif action in ('close','reset') then
  if owner<>auth.uid() then raise exception 'Only the owner can manage voting' using errcode='42501'; end if;
  if (command-'action'-'roundId')<>'{}'::jsonb then raise exception 'Invalid voting action' using errcode='22023'; end if;
  if (command->>'roundId')::uuid is distinct from r.round_id then raise exception 'Voting round changed; refresh' using errcode='P0001'; end if;
  if action='reset' then
   delete from public.board_votes where board_id=target_board;
   update public.board_vote_rounds set state='idle',round_id=gen_random_uuid(),eligible_ids='{}' where board_id=target_board;
  elsif r.state='open' then update public.board_vote_rounds set state='closed' where board_id=target_board; end if;
 else
  if (command-'action'-'roundId'-'objectId'-'selected')<>'{}'::jsonb or jsonb_typeof(command->'selected') is distinct from 'boolean' then raise exception 'Invalid vote' using errcode='22023'; end if;
  if r.state<>'open' or (command->>'roundId')::uuid is distinct from r.round_id then raise exception 'Voting round is closed or changed; refresh' using errcode='P0001'; end if;
  if owner<>auth.uid() and permission<>'editor' and not r.allow_viewers then raise exception 'Viewers cannot vote in this round' using errcode='42501'; end if;
  object:=(command->>'objectId')::uuid;desired:=(command->>'selected')::boolean;
  if object is null or not object=any(r.eligible_ids) then raise exception 'This note is not eligible' using errcode='22023'; end if;
  if desired then
   if not exists(select 1 from public.board_votes where board_id=target_board and round_id=r.round_id and voter_id=auth.uid() and object_id=object) then
    if (select count(*) from public.board_votes where board_id=target_board and round_id=r.round_id and voter_id=auth.uid())>=r.allowance then raise exception 'No votes remaining; withdraw a vote first' using errcode='P0001'; end if;
    insert into public.board_votes values(target_board,r.round_id,auth.uid(),object);
   end if;
  else delete from public.board_votes where board_id=target_board and round_id=r.round_id and voter_id=auth.uid() and object_id=object; end if;
 end if;
 return private.board_voting_status(target_board);
end;
$$;
revoke all on function private.change_board_vote(uuid,jsonb) from public,anon;
grant execute on function private.change_board_vote(uuid,jsonb) to authenticated;
create function public.change_board_vote(target_board uuid,command jsonb) returns jsonb language sql security invoker set search_path='' as $$ select private.change_board_vote(target_board,command); $$;
revoke all on function public.change_board_vote(uuid,jsonb) from public,anon;
grant execute on function public.change_board_vote(uuid,jsonb) to authenticated;

create function private.clean_deleted_vote_notes() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.snapshot is null then return new; end if;
 update public.board_vote_rounds r set eligible_ids=array(select id from unnest(r.eligible_ids) id where exists(select 1 from jsonb_array_elements(coalesce(new.snapshot->'objects','[]')) o where o->>'type'='sticky-note' and o->>'id'=id::text)) where board_id=new.board_id;
 delete from public.board_votes v where v.board_id=new.board_id and not exists(select 1 from public.board_vote_rounds r where r.board_id=v.board_id and v.object_id=any(r.eligible_ids));
 return new;
end; $$;
revoke all on function private.clean_deleted_vote_notes() from public,anon,authenticated;
create trigger clean_deleted_vote_notes after update of snapshot on public.board_documents for each row execute function private.clean_deleted_vote_notes();
create function private.clean_revoked_votes() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if TG_OP='DELETE' then delete from public.board_votes where board_id=old.board_id and voter_id=old.user_id;
 elsif new.permission='viewer' then delete from public.board_votes v using public.board_vote_rounds r where v.board_id=new.board_id and v.voter_id=new.user_id and r.board_id=v.board_id and not r.allow_viewers; end if;
 return null;
end; $$;
revoke all on function private.clean_revoked_votes() from public,anon,authenticated;
create trigger clean_revoked_votes after delete or update of permission on public.board_collaborators for each row execute function private.clean_revoked_votes();
