create role anon;
create role authenticated;
create schema auth;
create schema private;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth,private to authenticated;
grant execute on function auth.uid() to authenticated;
insert into auth.users values('10000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002');
-- TEST ONLY board-access double: owner may edit the one synthetic board, viewer may not.
create function private.can_access_board(target_board uuid,editing boolean) returns boolean
language sql stable as $$ select target_board='20000000-0000-4000-8000-000000000001'::uuid and auth.uid()='10000000-0000-4000-8000-000000000001'::uuid $$;
