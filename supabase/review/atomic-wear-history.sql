-- REVIEW ONLY: coordinated cutover for issue #49. Do not execute in production.
-- Run in an isolated database with the existing schema, then generate a migration
-- through the Supabase CLI. No historical garment/outfit relationship is inferred.
begin;
lock table public.user_outfit_wear_events, public.user_garment_wear_events in access exclusive mode;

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
commit;
