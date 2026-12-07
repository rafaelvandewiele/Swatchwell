-- Production cutover for issue #49; tested in the disposable Supabase stack.
-- Frontend 7ca7ae9 and staged Edge v1 confirmed before application.
-- No historical garment/outfit relationship is inferred.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
lock table public.user_weekly_plans,public.user_outfit_wear_events,public.user_garment_wear_events in access exclusive mode;
-- Compare the exact historical rows inside the migration transaction.
create temporary table swatchwell_wear_cutover_guard on commit drop as
select
 (select coalesce(jsonb_agg(to_jsonb(g) order by g.id),'[]'::jsonb) from public.user_garment_wear_events g) as garments,
 (select coalesce(jsonb_agg(to_jsonb(o) order by o.id),'[]'::jsonb) from public.user_outfit_wear_events o) as outfits,
 (select coalesce(jsonb_agg(to_jsonb(p) order by p.id),'[]'::jsonb) from public.user_weekly_plans p) as plans;
do $preflight$
begin
 if exists(select 1 from public.user_weekly_plans p where jsonb_typeof(p.days) is distinct from 'array' or jsonb_array_length(p.days)<>7 or (select count(distinct d->>'date') from jsonb_array_elements(p.days) d)<>7 or exists(select 1 from jsonb_array_elements(p.days) d where jsonb_typeof(d) is distinct from 'object' or not exists(select 1 from generate_series(0,6) n where d->>'date'=to_char(p.week_start+n,'YYYY-MM-DD')))) then
   raise exception 'wear_cutover_invalid_existing_plan';
 end if;
 if exists(select 1 from public.user_garment_wear_events group by user_id,item_id,worn_on having count(*)>1) then
   raise exception 'wear_cutover_duplicate_garment_day';
 end if;
end
$preflight$;


alter table public.user_garment_wear_events
  add column legacy_unknown boolean not null default true,
  add column manual_support boolean not null default false,
  add constraint garment_wear_owner_id_unique unique (user_id,id);
alter table public.user_outfit_wear_events
  add column legacy_unknown boolean not null default true,
  add constraint outfit_wear_owner_id_unique unique (user_id,id);

-- Existing rows remain identical apart from conservative provenance flags.
-- Prevent accidental new legacy rows after cutover.
alter table public.user_garment_wear_events alter column legacy_unknown set default false;
alter table public.user_outfit_wear_events alter column legacy_unknown set default false;

create table public.wear_history_versions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null default 0 check (revision >= 0)
);
create table public.outfit_wear_contributions (
  user_id uuid not null,
  outfit_id uuid not null,
  garment_id uuid not null,
  primary key(user_id,outfit_id,garment_id),
  foreign key(user_id,outfit_id) references public.user_outfit_wear_events(user_id,id) on delete cascade,
  foreign key(user_id,garment_id) references public.user_garment_wear_events(user_id,id) on delete cascade
);
create index outfit_wear_contributions_garment_idx on public.outfit_wear_contributions(user_id,garment_id);
alter table public.wear_history_versions enable row level security;
alter table public.outfit_wear_contributions enable row level security;
revoke all on public.wear_history_versions,public.outfit_wear_contributions from public,anon,authenticated;
grant select,insert,update,delete on public.wear_history_versions,public.outfit_wear_contributions to service_role;

-- Weekly Planner is a fourth wear-history writer. A persisted link, not an
-- outfit/date/item-array guess, identifies the history created by that day.
alter table public.user_weekly_plans add column plan_revision bigint not null default 0
  check(plan_revision>=0), add constraint weekly_plan_owner_id_unique unique(user_id,id);
create table public.weekly_plan_wear_links (
  user_id uuid not null,
  plan_id uuid not null,
  day_date date not null,
  outfit_id uuid not null,
  primary key(user_id,plan_id,day_date),
  unique(user_id,outfit_id),
  foreign key(user_id,plan_id) references public.user_weekly_plans(user_id,id) on delete cascade,
  foreign key(user_id,outfit_id) references public.user_outfit_wear_events(user_id,id) on delete cascade
);
alter table public.weekly_plan_wear_links enable row level security;
revoke all on public.weekly_plan_wear_links from public,anon,authenticated;
grant select,insert,update,delete on public.weekly_plan_wear_links to service_role;
grant select,insert,update,delete on public.user_weekly_plans to service_role;
revoke truncate,references,trigger on public.user_weekly_plans from public,anon,authenticated;

-- These helpers are internal, with no RPC permission for public clients.
-- Match both persisted snake-case and historical camel-case representations.
create function public.weekly_worn_projection(p_days jsonb) returns jsonb
language sql immutable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('date',d->>'date',
   'items',case when jsonb_typeof(d->'item_ids')='array' then d->'item_ids' else d->'itemIds' end,
   'worn',coalesce(nullif(d->'worn_at','null'::jsonb),nullif(d->'wornAt','null'::jsonb))) order by d->>'date'),'[]'::jsonb)
 from jsonb_array_elements(p_days) d
 where coalesce(nullif(d->'worn_at','null'::jsonb),nullif(d->'wornAt','null'::jsonb)) is not null;
$$;
-- Invoker trigger needs execute on this pure helper; it reads no table or secret.
revoke all on function public.weekly_worn_projection(jsonb) from public,anon;
grant execute on function public.weekly_worn_projection(jsonb) to authenticated,service_role;

create function public.guard_weekly_wear_fields() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='DELETE' then
   if current_user='authenticated' and public.weekly_worn_projection(old.days)<>'[]'::jsonb then
     raise exception 'weekly_undo_wear_first' using errcode='42501';
   end if;
   return old;
 end if;
 if tg_op='UPDATE' and (new.user_id is distinct from old.user_id or new.id is distinct from old.id
   or new.week_start is distinct from old.week_start) then
   raise exception 'weekly_identity_immutable' using errcode='22023';
 end if;
 if jsonb_typeof(new.days) is distinct from 'array' or jsonb_array_length(new.days)<>7
   or (select count(distinct d->>'date') from jsonb_array_elements(new.days) d)<>7
   or exists(select 1 from jsonb_array_elements(new.days) d where jsonb_typeof(d) is distinct from 'object'
      or not exists(select 1 from generate_series(0,6) n where d->>'date'=to_char(new.week_start+n,'YYYY-MM-DD'))) then
   raise exception 'weekly_invalid_days' using errcode='22023';
 end if;
 if current_user='authenticated' then
   if (tg_op='INSERT' and public.weekly_worn_projection(new.days)<>'[]'::jsonb)
     or (tg_op='UPDATE' and public.weekly_worn_projection(new.days) is distinct from public.weekly_worn_projection(old.days)) then
     raise exception 'weekly_wear_requires_atomic_api' using errcode='42501';
   end if;
 end if;
 if tg_op='UPDATE' then
   new.plan_revision:=old.plan_revision+1;
   new.updated_at:=greatest(clock_timestamp(),old.updated_at+interval '1 microsecond');
 else
   new.plan_revision:=0;
 end if;
 return new;
end;
$$;
revoke all on function public.guard_weekly_wear_fields() from public,anon,authenticated;
create trigger guard_weekly_wear_fields before insert or update or delete on public.user_weekly_plans
for each row execute function public.guard_weekly_wear_fields();

-- Operator-controlled write pause, installed in the SAME transaction as
-- the protected RPCs and revocation of legacy writers. Never reopen those
-- grants after provenance links have been created.
create table public.wear_history_release_control (
  singleton boolean primary key default true check(singleton),
  writes_enabled boolean not null default false
);
alter table public.wear_history_release_control enable row level security;
revoke all on public.wear_history_release_control from public,anon,authenticated,service_role;
grant select,update(writes_enabled) on public.wear_history_release_control to service_role;
insert into public.wear_history_release_control(singleton,writes_enabled) values(true,true);

create function public.require_wear_history_writes_enabled()
returns void language plpgsql security invoker set search_path='' as $$
declare v_enabled boolean;
begin
  if current_user<>'service_role' then
    raise exception 'wear_access_denied' using errcode='42501';
  end if;
  -- Hold the shared lock for the entire mutation transaction. An operator
  -- pausing writes waits for admitted transactions before returning.
  select writes_enabled into v_enabled from public.wear_history_release_control
    where singleton=true for share;
  if v_enabled is distinct from true then
    raise exception 'wear_writes_paused' using errcode='55000';
  end if;
end;
$$;
revoke all on function public.require_wear_history_writes_enabled() from public,anon,authenticated;
grant execute on function public.require_wear_history_writes_enabled() to service_role;

-- All writers must move to the guarded API together. Old tabs fail closed.
-- This includes the live-only UPDATE grant missing from the original migration.
revoke insert,update,delete,truncate,references,trigger on public.user_garment_wear_events,public.user_outfit_wear_events from public,anon,authenticated;
grant select on public.user_garment_wear_events,public.user_outfit_wear_events to authenticated;
grant select,insert,update,delete on public.user_garment_wear_events,public.user_outfit_wear_events to service_role;

-- This snapshot token is read by a trusted server, never a public SQL caller.
-- The client brackets its RLS-protected reads with this version; if they differ,
-- discard the snapshot and retry before enabling a mutation.
create function public.wear_history_revision(p_actor_id uuid,p_expected_user_id uuid)
returns bigint language plpgsql security invoker set search_path='' as $$
declare v bigint;
begin
  if current_user <> 'service_role' or p_actor_id is null or p_actor_id is distinct from p_expected_user_id then
    raise exception 'wear_access_denied' using errcode='42501';
  end if;
  if not exists(select 1 from public.profiles where id=p_actor_id and (is_premium or role='admin')) then
    raise exception 'wear_access_denied' using errcode='42501';
  end if;
  select revision into v from public.wear_history_versions where user_id=p_actor_id;
  return coalesce(v,0);
end;
$$;
revoke all on function public.wear_history_revision(uuid,uuid) from public,anon,authenticated;
grant execute on function public.wear_history_revision(uuid,uuid) to service_role;

-- The actor ID is supplied ONLY by a server after auth.getUser(access_token).
-- The expected account ID is captured when the client loaded the snapshot.
-- One profile row lock serializes all wear mutations and entitlement changes.
-- A stale revision must never be retried automatically with a newer version.
create function public.mutate_wear_history(
  p_actor_id uuid,
  p_expected_user_id uuid,
  p_expected_revision bigint,
  p_action text,
  p_entry_id uuid default null,
  p_item_ids text[] default null,
  p_name text default null,
  p_worn_on date default null
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  v_revision bigint;
  v_outfit public.user_outfit_wear_events%rowtype;
  v_item text;
  v_garment_id uuid;
  v_old_ids uuid[];
  v_link record;
  v_legacy boolean:=false;
begin
  if current_user <> 'service_role' or p_actor_id is null or p_actor_id is distinct from p_expected_user_id then
    raise exception 'wear_access_denied' using errcode='42501';
  end if;
  if p_expected_revision is null or p_expected_revision<0 or p_action is null or
    p_action not in ('outfit_add','outfit_move','outfit_remove','manual_add','garment_remove','garment_reset') then
    raise exception 'wear_invalid_request' using errcode='22023';
  end if;
  if p_action in ('outfit_add','manual_add','outfit_move') then
    if p_worn_on is null or not isfinite(p_worn_on) or p_worn_on>current_date+1 then
      raise exception 'wear_invalid_date' using errcode='22023';
    end if;
  elsif p_worn_on is not null then
    raise exception 'wear_invalid_request' using errcode='22023';
  end if;
  if p_action in ('outfit_add','manual_add') then
    if p_item_ids is null or array_ndims(p_item_ids) is distinct from 1 or cardinality(p_item_ids) not between 1 and 64
      or (p_action='manual_add' and cardinality(p_item_ids)<>1)
      or exists(select 1 from unnest(p_item_ids) as u(item) where item is null or length(item) not between 1 and 200 or btrim(item)='')
      or (select count(distinct item) from unnest(p_item_ids) as u(item))<>cardinality(p_item_ids) then
      raise exception 'wear_invalid_items' using errcode='22023';
    end if;
  elsif p_item_ids is not null then
    raise exception 'wear_invalid_request' using errcode='22023';
  end if;
  if (p_action in ('outfit_add','outfit_move','outfit_remove','garment_remove')) <> (p_entry_id is not null)
    or (p_name is not null and (p_action<>'outfit_add' or length(p_name)>2000)) then
    raise exception 'wear_invalid_request' using errcode='22023';
  end if;

  perform public.require_wear_history_writes_enabled();
  perform 1 from public.profiles where id=p_actor_id and (is_premium or role='admin') for update;
  if not found then raise exception 'wear_access_denied' using errcode='42501';end if;
  insert into public.wear_history_versions(user_id) values(p_actor_id) on conflict(user_id) do nothing;
  select revision into v_revision from public.wear_history_versions where user_id=p_actor_id for update;
  if v_revision is distinct from p_expected_revision then
    return jsonb_build_object('status','conflict','revision',v_revision);
  end if;

  if p_action='outfit_add' then
    -- Client-generated ID is the real persisted ID, not a second local UUID.
    insert into public.user_outfit_wear_events(id,user_id,item_ids,outfit_name,worn_on,legacy_unknown)
      values(p_entry_id,p_actor_id,p_item_ids,p_name,p_worn_on,false);
    foreach v_item in array p_item_ids loop
      insert into public.user_garment_wear_events(user_id,item_id,worn_on,legacy_unknown,manual_support)
        values(p_actor_id,v_item,p_worn_on,false,false)
        on conflict(user_id,item_id,worn_on) do nothing;
      select id into strict v_garment_id from public.user_garment_wear_events
        where user_id=p_actor_id and item_id=v_item and worn_on=p_worn_on;
      insert into public.outfit_wear_contributions(user_id,outfit_id,garment_id)
        values(p_actor_id,p_entry_id,v_garment_id);
    end loop;
  elsif p_action='manual_add' then
    insert into public.user_garment_wear_events(user_id,item_id,worn_on,legacy_unknown,manual_support)
      values(p_actor_id,p_item_ids[1],p_worn_on,false,true)
      on conflict(user_id,item_id,worn_on) do update set manual_support=true;
  elsif p_action in ('outfit_move','outfit_remove') then
    select * into v_outfit from public.user_outfit_wear_events
      where user_id=p_actor_id and id=p_entry_id for update;
    if not found then return jsonb_build_object('status','not_found','revision',v_revision);end if;
    v_legacy:=v_outfit.legacy_unknown;
    if exists(select 1 from public.weekly_plan_wear_links where user_id=p_actor_id and outfit_id=p_entry_id) then
      return jsonb_build_object('status','planner_linked','revision',v_revision);
    end if;

    if p_action='outfit_move' and p_worn_on is distinct from v_outfit.worn_on then
      -- Only move surviving explicit links. Never reconstruct deleted links
      -- from the outfit's item_ids, including for historical outfits.
      for v_link in
        select c.garment_id,g.item_id,g.worn_on from public.outfit_wear_contributions c
          join public.user_garment_wear_events g on g.user_id=c.user_id and g.id=c.garment_id
          where c.user_id=p_actor_id and c.outfit_id=p_entry_id
      loop
        if v_link.worn_on is distinct from v_outfit.worn_on or not(v_link.item_id=any(v_outfit.item_ids)) then
          raise exception 'wear_corrupt_link';
        end if;
        insert into public.user_garment_wear_events(user_id,item_id,worn_on,legacy_unknown,manual_support)
          values(p_actor_id,v_link.item_id,p_worn_on,false,false)
          on conflict(user_id,item_id,worn_on) do nothing;
        select id into strict v_garment_id from public.user_garment_wear_events
          where user_id=p_actor_id and item_id=v_link.item_id and worn_on=p_worn_on;
        update public.outfit_wear_contributions set garment_id=v_garment_id
          where user_id=p_actor_id and outfit_id=p_entry_id and garment_id=v_link.garment_id;
        delete from public.user_garment_wear_events g
          where g.user_id=p_actor_id and g.id=v_link.garment_id and not g.legacy_unknown and not g.manual_support
          and not exists(select 1 from public.outfit_wear_contributions c where c.user_id=g.user_id and c.garment_id=g.id);
      end loop;
      update public.user_outfit_wear_events set worn_on=p_worn_on where user_id=p_actor_id and id=p_entry_id;
    elsif p_action='outfit_remove' then
      select array_agg(garment_id) into v_old_ids from public.outfit_wear_contributions
        where user_id=p_actor_id and outfit_id=p_entry_id;
      delete from public.user_outfit_wear_events where user_id=p_actor_id and id=p_entry_id;
      delete from public.user_garment_wear_events g
        where g.user_id=p_actor_id and g.id=any(coalesce(v_old_ids,array[]::uuid[]))
          and not g.legacy_unknown and not g.manual_support
          and not exists(select 1 from public.outfit_wear_contributions c where c.user_id=g.user_id and c.garment_id=g.id);
    end if;
  elsif p_action='garment_remove' then
    -- Explicit removal also removes all support links via FK cascade.
    delete from public.user_garment_wear_events where user_id=p_actor_id and id=p_entry_id;
    if not found then return jsonb_build_object('status','not_found','revision',v_revision);end if;
  elsif p_action='garment_reset' then
    delete from public.user_garment_wear_events where user_id=p_actor_id;
  end if;

  update public.wear_history_versions set revision=revision+1 where user_id=p_actor_id returning revision into v_revision;
  return jsonb_build_object('status','applied','revision',v_revision,'entry_id',p_entry_id,'legacy_preserved',v_legacy);
end;
$$;
revoke all on function public.mutate_wear_history(uuid,uuid,bigint,text,uuid,text[],text,date) from public,anon,authenticated;
grant execute on function public.mutate_wear_history(uuid,uuid,bigint,text,uuid,text[],text,date) to service_role;
-- Pin each page to the verified actor and the same revision. A SHARE lock
-- excludes every coordinated mutation while this page is being constructed.
create function public.wear_history_page(p_actor_id uuid,p_expected_user_id uuid,p_kind text,
  p_expected_revision bigint default null,p_after_id uuid default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_revision bigint; v_rows jsonb; v_next uuid;
begin
 if current_user<>'service_role' or p_actor_id is null or p_actor_id is distinct from p_expected_user_id then
   raise exception 'wear_access_denied' using errcode='42501';
 end if;
 if p_kind is null or p_kind not in ('outfit','garment') or (p_expected_revision is null)<>(p_after_id is null)
   or p_expected_revision<0 then raise exception 'wear_invalid_request' using errcode='22023';end if;
 perform 1 from public.profiles where id=p_actor_id and (is_premium or role='admin') for share;
 if not found then raise exception 'wear_access_denied' using errcode='42501';end if;
 select revision into v_revision from public.wear_history_versions where user_id=p_actor_id;
 v_revision:=coalesce(v_revision,0);
 if p_expected_revision is not null and p_expected_revision<>v_revision then
   return jsonb_build_object('status','conflict','revision',v_revision);
 end if;
 if p_kind='outfit' then
   select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]'::jsonb) into v_rows
   from (select id,item_ids,outfit_name,worn_on,created_at from public.user_outfit_wear_events
     where user_id=p_actor_id and (p_after_id is null or id>p_after_id) order by id limit 251) x;
 else
   select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]'::jsonb) into v_rows
   from (select id,item_id,worn_on from public.user_garment_wear_events
     where user_id=p_actor_id and (p_after_id is null or id>p_after_id) order by id limit 251) x;
 end if;
 if jsonb_array_length(v_rows)>250 then
   v_rows:=v_rows-250; v_next:=(v_rows->249->>'id')::uuid;
 end if;
 return jsonb_build_object('status','ok','revision',v_revision,'rows',v_rows,'next_after_id',v_next);
end;
$$;
revoke all on function public.wear_history_page(uuid,uuid,text,bigint,uuid) from public,anon,authenticated;
grant execute on function public.wear_history_page(uuid,uuid,text,bigint,uuid) to service_role;

-- Mark/undo and weekly day marker are one transaction. Legacy markers are
-- never treated as proof of which outfit or garment rows should be removed.
create function public.mutate_weekly_plan_wear(p_actor_id uuid,p_expected_user_id uuid,p_expected_revision bigint,
 p_action text,p_plan_id uuid,p_plan_revision bigint,p_worn_on date,
 p_entry_id uuid default null,p_item_ids text[] default null,p_name text default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 v_plan public.user_weekly_plans%rowtype;
 v_day jsonb; v_index integer; v_count integer; v_revision bigint;
 v_items jsonb; v_worn jsonb; v_outfit_id uuid; v_result jsonb;
begin
 if current_user<>'service_role' or p_actor_id is null or p_actor_id is distinct from p_expected_user_id then
   raise exception 'wear_access_denied' using errcode='42501';
 end if;
 if p_action is null or p_action not in ('planner_mark','planner_undo')
   or p_plan_id is null or p_plan_revision is null or p_plan_revision<0
   or p_expected_revision is null or p_expected_revision<0 or p_worn_on is null or not isfinite(p_worn_on)
   or (p_action='planner_mark' and (p_entry_id is null or p_item_ids is null or p_worn_on>current_date+1))
   or (p_action='planner_undo' and (p_entry_id is not null or p_item_ids is not null or p_name is not null)) then
   raise exception 'wear_invalid_request' using errcode='22023';
 end if;
 perform public.require_wear_history_writes_enabled();
 perform 1 from public.profiles where id=p_actor_id and (is_premium or role='admin') for update;
 if not found then raise exception 'wear_access_denied' using errcode='42501';end if;
 v_revision:=public.wear_history_revision(p_actor_id,p_expected_user_id);
 if v_revision<>p_expected_revision then return jsonb_build_object('status','conflict','revision',v_revision);end if;
 select * into v_plan from public.user_weekly_plans where user_id=p_actor_id and id=p_plan_id for update;
 if not found then return jsonb_build_object('status','not_found','revision',v_revision);end if;
 if v_plan.plan_revision<>p_plan_revision then return jsonb_build_object('status','conflict','revision',v_revision);end if;
 if p_worn_on<v_plan.week_start or p_worn_on>v_plan.week_start+6 then
   raise exception 'weekly_invalid_date' using errcode='22023';
 end if;
 select count(*),min(n-1) into v_count,v_index
 from jsonb_array_elements(v_plan.days) with ordinality as x(d,n) where d->>'date'=to_char(p_worn_on,'YYYY-MM-DD');
 if v_count<>1 then raise exception 'weekly_invalid_day' using errcode='22023';end if;
 v_day:=v_plan.days->v_index;
 v_items:=case when jsonb_typeof(v_day->'item_ids')='array' then v_day->'item_ids' else v_day->'itemIds' end;
 v_worn:=coalesce(nullif(v_day->'worn_at','null'::jsonb),nullif(v_day->'wornAt','null'::jsonb));
 select outfit_id into v_outfit_id from public.weekly_plan_wear_links
   where user_id=p_actor_id and plan_id=p_plan_id and day_date=p_worn_on;
 if p_action='planner_mark' then
   if v_worn is not null or v_outfit_id is not null or v_items is distinct from to_jsonb(p_item_ids) then
     return jsonb_build_object('status','conflict','revision',v_revision);
   end if;
   v_result:=public.mutate_wear_history(p_actor_id,p_expected_user_id,p_expected_revision,'outfit_add',p_entry_id,p_item_ids,p_name,p_worn_on);
   if v_result->>'status' is distinct from 'applied' then raise exception 'weekly_wear_not_applied';end if;
   insert into public.weekly_plan_wear_links(user_id,plan_id,day_date,outfit_id)
     values(p_actor_id,p_plan_id,p_worn_on,p_entry_id);
   v_day:=jsonb_set(v_day-'wornAt','{worn_at}',to_jsonb(clock_timestamp()),true);
 else
   if v_worn is null then return jsonb_build_object('status','conflict','revision',v_revision);end if;
   if v_outfit_id is not null then
     -- Remove this exact link before the ordinary removal. The entire
     -- transaction rolls back if any step fails; unrelated logs survive.
     delete from public.weekly_plan_wear_links where user_id=p_actor_id and plan_id=p_plan_id and day_date=p_worn_on;
     v_result:=public.mutate_wear_history(p_actor_id,p_expected_user_id,p_expected_revision,'outfit_remove',v_outfit_id);
     if v_result->>'status' is distinct from 'applied' then raise exception 'weekly_wear_not_applied';end if;
     v_result:=jsonb_set(v_result,'{entry_id}','null'::jsonb);
   else
     insert into public.wear_history_versions(user_id) values(p_actor_id) on conflict(user_id) do nothing;
     update public.wear_history_versions set revision=revision+1 where user_id=p_actor_id returning revision into v_revision;
     v_result:=jsonb_build_object('status','applied','revision',v_revision,'entry_id',null,'legacy_preserved',true);
   end if;
   v_day:=jsonb_set(v_day-'wornAt','{worn_at}','null'::jsonb,true);
 end if;
 update public.user_weekly_plans set days=jsonb_set(v_plan.days,array[v_index::text],v_day,false)
   where user_id=p_actor_id and id=p_plan_id;
 return v_result;
end;
$$;
revoke all on function public.mutate_weekly_plan_wear(uuid,uuid,bigint,text,uuid,bigint,date,uuid,text[],text) from public,anon,authenticated;
grant execute on function public.mutate_weekly_plan_wear(uuid,uuid,bigint,text,uuid,bigint,date,uuid,text[],text) to service_role;
-- Fail closed if historical values, provenance defaults or direct grants differ.
do $verify_cutover$
begin
 if exists(select 1 from pg_temp.swatchwell_wear_cutover_guard b where
 b.garments is distinct from (select coalesce(jsonb_agg(to_jsonb(g)-'legacy_unknown'-'manual_support' order by g.id),'[]'::jsonb) from public.user_garment_wear_events g) or
 b.outfits is distinct from (select coalesce(jsonb_agg(to_jsonb(o)-'legacy_unknown' order by o.id),'[]'::jsonb) from public.user_outfit_wear_events o) or
 b.plans is distinct from (select coalesce(jsonb_agg(to_jsonb(p)-'plan_revision' order by p.id),'[]'::jsonb) from public.user_weekly_plans p)) then
  raise exception 'wear_cutover_historical_data_changed';
 end if;
 if exists(select 1 from public.user_garment_wear_events where not legacy_unknown or manual_support)
   or exists(select 1 from public.user_outfit_wear_events where not legacy_unknown)
   or exists(select 1 from public.user_weekly_plans where plan_revision<>0)
   or exists(select 1 from public.outfit_wear_contributions)
   or exists(select 1 from public.weekly_plan_wear_links)
   or exists(select 1 from public.wear_history_versions) then
   raise exception 'wear_cutover_unexpected_provenance';
 end if;
 if exists(select 1 from unnest(array['public.user_garment_wear_events','public.user_outfit_wear_events']) as t(name)
   where has_table_privilege('authenticated',t.name,'INSERT,UPDATE,DELETE,TRUNCATE')
      or has_any_column_privilege('authenticated',t.name,'INSERT,UPDATE')
      or has_table_privilege('anon',t.name,'INSERT,UPDATE,DELETE,TRUNCATE')
      or has_any_column_privilege('anon',t.name,'INSERT,UPDATE')
      or not has_table_privilege('authenticated',t.name,'SELECT')
      or not has_table_privilege('service_role',t.name,'SELECT')
      or not has_table_privilege('service_role',t.name,'INSERT')
      or not has_table_privilege('service_role',t.name,'UPDATE')
      or not has_table_privilege('service_role',t.name,'DELETE')) then
  raise exception 'wear_cutover_unexpected_grants';
 end if;
 if not exists(select 1 from public.wear_history_release_control where singleton and writes_enabled)
   or has_table_privilege('authenticated','public.wear_history_release_control','SELECT,INSERT,UPDATE,DELETE')
   or has_any_column_privilege('authenticated','public.wear_history_release_control','SELECT,UPDATE')
   or has_function_privilege('authenticated','public.require_wear_history_writes_enabled()','EXECUTE') then
  raise exception 'wear_cutover_invalid_control';
 end if;
end
$verify_cutover$;
notify pgrst, 'reload schema';
commit;
