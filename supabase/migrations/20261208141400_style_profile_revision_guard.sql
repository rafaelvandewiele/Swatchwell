-- Additive revision guard: old clients keep using save_my_style_profile.
-- New clients submit the captured revision and observed default identity.
alter table public.user_style_profiles
  add column revision integer not null default 0 check (revision >= 0);

create function public.bump_style_profile_revision()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  new.revision := old.revision + 1;
  return new;
end;
$$;
revoke all on function public.bump_style_profile_revision() from public,anon,authenticated;
create trigger style_profile_revision_guard
  before update on public.user_style_profiles
  for each row execute function public.bump_style_profile_revision();

create function public.save_my_style_profile_checked(
  p_account_id uuid, p_id uuid, p_expected_revision integer, p_expected_default_id uuid,
  p_name text, p_is_default boolean, p_preferred_categories text[],
  p_preferred_colours text[], p_formality text, p_excluded_item_ids text[]
) returns public.user_style_profiles
language plpgsql security invoker set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  actual_revision integer;
  actual_default_id uuid;
  saved public.user_style_profiles%rowtype;
begin
  if owner_id is null or owner_id is distinct from p_account_id or not exists (
    select 1 from public.profiles p where p.id=owner_id and (p.is_premium or p.role='admin')
  ) then raise exception 'Premium account required' using errcode='42501'; end if;

  if p_is_default is null or (p_id is null and p_expected_revision is not null)
    or (p_id is not null and (p_expected_revision is null or p_expected_revision<0)) then
    raise exception 'Invalid profile revision' using errcode='22023';
  end if;

  -- Same account lock as the legacy atomic save. Also lock existing rows
  -- against direct updates/deletes before checking their versions.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('swatchwell:style-profiles:' || owner_id::text,0));
  perform 1 from public.user_style_profiles where user_id=owner_id order by id for update;

  if p_id is not null then
    select revision into actual_revision from public.user_style_profiles where id=p_id and user_id=owner_id;
    if not found or actual_revision is distinct from p_expected_revision then
      raise exception 'Style profile changed; reload before saving' using errcode='40001';
    end if;
  elsif (select count(*) from public.user_style_profiles where user_id=owner_id) >= 30 then
    raise exception 'Style profile limit reached' using errcode='23514';
  end if;

  if p_is_default then
    select id into actual_default_id from public.user_style_profiles where user_id=owner_id and is_default;
    if actual_default_id is distinct from p_expected_default_id then
      raise exception 'Default style profile changed; reload before saving' using errcode='40001';
    end if;
    -- Clear only the default that the client actually observed. If a
    -- concurrent direct insert supplies another default, the existing
    -- unique index rejects the write instead of silently clearing it.
    if actual_default_id is not null and actual_default_id is distinct from p_id then
      update public.user_style_profiles set is_default=false,updated_at=now()
      where id=actual_default_id and user_id=owner_id and is_default;
      if not found then raise exception 'Default style profile changed' using errcode='40001'; end if;
    end if;
  end if;

  if p_id is null then
    insert into public.user_style_profiles(user_id,name,is_default,preferred_categories,preferred_colours,formality,excluded_item_ids)
    values(owner_id,btrim(p_name),p_is_default,p_preferred_categories,p_preferred_colours,p_formality,p_excluded_item_ids)
    returning * into saved;
  else
    update public.user_style_profiles set name=btrim(p_name),is_default=p_is_default,
      preferred_categories=p_preferred_categories,preferred_colours=p_preferred_colours,
      formality=p_formality,excluded_item_ids=p_excluded_item_ids,updated_at=now()
    where id=p_id and user_id=owner_id and revision=p_expected_revision returning * into saved;
    if not found then raise exception 'Style profile changed; reload before saving' using errcode='40001'; end if;
  end if;
  return saved;
end;
$$;
revoke all on function public.save_my_style_profile_checked(uuid,uuid,integer,uuid,text,boolean,text[],text[],text,text[]) from public,anon,authenticated;
grant execute on function public.save_my_style_profile_checked(uuid,uuid,integer,uuid,text,boolean,text[],text[],text,text[]) to authenticated;
