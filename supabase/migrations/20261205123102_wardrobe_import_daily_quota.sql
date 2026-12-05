-- Durable budget for external garment import. No client access to quota data.
create schema if not exists swatchwell_import;
revoke all on schema swatchwell_import from public, anon, authenticated;
grant usage on schema swatchwell_import to service_role;

create table swatchwell_import.global_quota (
  singleton boolean primary key default true check (singleton),
  day date not null,
  used integer not null check (used >= 0)
);
create table swatchwell_import.user_quota (
  user_id uuid primary key references auth.users(id) on delete cascade,
  day date not null,
  used integer not null check (used >= 0)
);
alter table swatchwell_import.global_quota enable row level security;
alter table swatchwell_import.user_quota enable row level security;
revoke all on table swatchwell_import.global_quota, swatchwell_import.user_quota from public, anon, authenticated;
grant select, insert, update on table swatchwell_import.global_quota, swatchwell_import.user_quota to service_role;
insert into swatchwell_import.global_quota (singleton, day, used)
values (true, (now() at time zone 'UTC')::date, 0);

-- Called only by the authenticated Edge Function using its server-only service role.
-- The global row lock serialises reservations across all function instances.
create function public.reserve_wardrobe_import(p_user_id uuid)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  today date := (now() at time zone 'UTC')::date;
  quota_day date;
  global_used integer;
  user_used integer;
begin
  if p_user_id is null then return false; end if;
  select q.day, q.used into quota_day, global_used
  from swatchwell_import.global_quota q
  where q.singleton = true
  for update;
  if not found then return false; end if;
  if quota_day = today and global_used >= 40 then return false; end if;

  insert into swatchwell_import.user_quota as q (user_id, day, used)
  values (p_user_id, today, 1)
  on conflict (user_id) do update
    set day = excluded.day,
        used = case when q.day = excluded.day then q.used + 1 else 1 end
  where q.day <> excluded.day or q.used < 15
  returning used into user_used;

  if not found then return false; end if;
  update swatchwell_import.global_quota
  set day = today, used = case when quota_day = today then global_used + 1 else 1 end
  where singleton = true;
  return true;
end;
$$;
revoke all on function public.reserve_wardrobe_import(uuid) from public, anon, authenticated;
grant execute on function public.reserve_wardrobe_import(uuid) to service_role;
