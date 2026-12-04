-- Security invoker preserves existing board/document RLS. Both inserts roll back together.
create function public.create_board_from_template(p_title text,p_board_id uuid,p_snapshot jsonb,p_yjs_state bytea)
returns public.boards language plpgsql security invoker set search_path='' as $$
declare result public.boards;
begin
 if (select auth.uid()) is null then raise exception 'Sign in required'; end if;
 if p_snapshot is null or p_snapshot->>'boardId' is distinct from p_board_id::text
 or p_snapshot->>'schemaVersion' is distinct from '1'
 or jsonb_typeof(p_snapshot->'objects') is distinct from 'array'
 or p_yjs_state is null or octet_length(p_yjs_state)<1 or octet_length(p_yjs_state)>10485760 then
 raise exception 'Invalid initial board state'; end if;
 if jsonb_array_length(p_snapshot->'objects')>10000 then raise exception 'Too many objects'; end if;
 insert into public.boards(id,title) values(p_board_id,btrim(p_title)) returning * into result;
 insert into public.board_documents(board_id,snapshot,yjs_state) values(result.id,p_snapshot,p_yjs_state);
 return result;
end;
$$;
revoke all on function public.create_board_from_template(text,uuid,jsonb,bytea) from public,anon;
grant execute on function public.create_board_from_template(text,uuid,jsonb,bytea) to authenticated;
