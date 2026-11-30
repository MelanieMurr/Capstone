create table public.user_appearance (
  user_id uuid primary key references auth.users(id) on delete cascade,
  theme text not null default 'system' check(theme in ('light','dark','system')),
  background text check(background ~ '^#[0-9a-fA-F]{6}$')
);
alter table public.user_appearance enable row level security;
revoke all on public.user_appearance from public,anon,authenticated;
grant select,insert,update on public.user_appearance to authenticated;
create policy own_appearance_read on public.user_appearance for select to authenticated using(user_id=(select auth.uid()));
create policy own_appearance_create on public.user_appearance for insert to authenticated with check(user_id=(select auth.uid()));
create policy own_appearance_update on public.user_appearance for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
