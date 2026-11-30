-- Shared across all Vercel instances. No prompts or responses are stored here.
create table private.board_ai_user_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  minute_start timestamptz not null,
  minute_used integer not null default 0,
  day_start date not null,
  day_used integer not null default 0
);
alter table private.board_ai_user_limits enable row level security;
revoke all on private.board_ai_user_limits from public,anon,authenticated;
create table private.board_ai_global_limit (
  singleton boolean primary key default true check(singleton),
  minute_start timestamptz not null,
  minute_used integer not null default 0,
  day_start date not null,
  day_used integer not null default 0
);
alter table private.board_ai_global_limit enable row level security;
revoke all on private.board_ai_global_limit from public,anon,authenticated;
insert into private.board_ai_global_limit(singleton,minute_start,day_start)
values(true,date_trunc('minute',now()),(now() at time zone 'UTC')::date);

create function private.reserve_board_ai_request(target_board uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  caller uuid := auth.uid();
  current_minute timestamptz;
  current_day date;
  per_user private.board_ai_user_limits%rowtype;
  global_limit private.board_ai_global_limit%rowtype;
begin
  if caller is null or not private.can_access_board(target_board,true) then
    raise exception 'Editor access required' using errcode='42501';
  end if;
  -- Lock order is always global then user; concurrent invocations cannot overspend.
  select * into global_limit from private.board_ai_global_limit where singleton for update;
  current_minute := date_trunc('minute',clock_timestamp());
  current_day := (clock_timestamp() at time zone 'UTC')::date;
  insert into private.board_ai_user_limits(user_id,minute_start,day_start)
    values(caller,current_minute,current_day) on conflict do nothing;
  select * into per_user from private.board_ai_user_limits where user_id=caller for update;
  if per_user.minute_start<>current_minute then per_user.minute_used:=0; end if;
  if per_user.day_start<>current_day then per_user.day_used:=0; end if;
  if global_limit.minute_start<>current_minute then global_limit.minute_used:=0; end if;
  if global_limit.day_start<>current_day then global_limit.day_used:=0; end if;
  if per_user.day_used>=20 or global_limit.day_used>=100 then
    return jsonb_build_object('allowed',false,'retryAfter',86400,'message','Daily AI limit reached. Please try again after midnight UTC.');
  end if;
  if per_user.minute_used>=4 or global_limit.minute_used>=10 then
    return jsonb_build_object('allowed',false,'retryAfter',60,'message','AI request limit reached. Please wait one minute before trying again.');
  end if;
  update private.board_ai_global_limit set minute_start=current_minute,minute_used=global_limit.minute_used+1,
    day_start=current_day,day_used=global_limit.day_used+1 where singleton;
  update private.board_ai_user_limits set minute_start=current_minute,minute_used=per_user.minute_used+1,
    day_start=current_day,day_used=per_user.day_used+1 where user_id=caller;
  return jsonb_build_object('allowed',true,'retryAfter',0,'message','Reserved');
end;
$$;
revoke all on function private.reserve_board_ai_request(uuid) from public,anon;
grant execute on function private.reserve_board_ai_request(uuid) to authenticated;
create function public.reserve_board_ai_request(target_board uuid) returns jsonb
language sql security invoker set search_path='' as $$
  select private.reserve_board_ai_request(target_board);
$$;
revoke all on function public.reserve_board_ai_request(uuid) from public,anon;
grant execute on function public.reserve_board_ai_request(uuid) to authenticated;
