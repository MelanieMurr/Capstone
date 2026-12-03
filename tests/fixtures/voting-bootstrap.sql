-- TEST ONLY. Minimal auth and board-access fixture in a disposable local database.
create role anon;create role authenticated;create schema auth;create schema private;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth,private to authenticated;grant execute on function auth.uid() to authenticated;
create table public.boards(id uuid primary key,owner_id uuid references auth.users(id));
create table public.board_documents(board_id uuid primary key references public.boards(id),snapshot jsonb);
create table public.board_collaborators(board_id uuid references public.boards(id),user_id uuid references auth.users(id),permission text,primary key(board_id,user_id));
create function private.can_access_board(target uuid,editing boolean) returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.boards b where b.id=target and (b.owner_id=auth.uid() or exists(select 1 from public.board_collaborators c where c.board_id=target and c.user_id=auth.uid() and (not editing or c.permission='editor')))) $$;
