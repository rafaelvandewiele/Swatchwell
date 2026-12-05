-- Reusable wardrobe preferences. All data is account-scoped and Premium-only.
create table public.user_style_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 48),
  is_default boolean not null default false,
  preferred_categories text[] not null default '{}' check (
    cardinality(preferred_categories) <= 8
    and coalesce(array_ndims(preferred_categories),1) = 1
    and array_position(preferred_categories,null) is null
    and preferred_categories <@ array['shirt','tshirt','polo','sweater','pants','jacket','shoes','accessory']::text[]
  ),
  preferred_colours text[] not null default '{}' check (
    cardinality(preferred_colours) <= 8
    and coalesce(array_ndims(preferred_colours),1) = 1
    and array_position(preferred_colours,null) is null
    and array_to_string(preferred_colours,',') ~ '^(#[0-9a-f]{6}(,#[0-9a-f]{6}){0,7})?$'
  ),
  formality text not null default 'casual' check (formality in ('relaxed','casual','smart','formal','sport')),
  excluded_item_ids text[] not null default '{}' check (
    cardinality(excluded_item_ids) <= 250
    and coalesce(array_ndims(excluded_item_ids),1) = 1
    and array_position(excluded_item_ids,null) is null
    and not ('' = any(excluded_item_ids))
    and octet_length(array_to_string(excluded_item_ids,',')) <= 40000
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id,name)
);
create unique index user_style_profiles_one_default_idx on public.user_style_profiles(user_id) where is_default;
alter table public.user_style_profiles enable row level security;
revoke all on public.user_style_profiles from public,anon,authenticated;
grant select, delete on public.user_style_profiles to authenticated;
grant insert (user_id,name,is_default,preferred_categories,preferred_colours,formality,excluded_item_ids) on public.user_style_profiles to authenticated;
grant update (name,is_default,preferred_categories,preferred_colours,formality,excluded_item_ids,updated_at) on public.user_style_profiles to authenticated;
create policy "Premium owners manage their style profiles" on public.user_style_profiles
for all to authenticated
using (user_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and (p.is_premium or p.role='admin')))
with check (user_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and (p.is_premium or p.role='admin')));

-- One transaction per create/edit, including changing the default. The
-- caller's table grants and RLS still apply; the function never elevates.
create function public.save_my_style_profile(
  p_id uuid, p_name text, p_is_default boolean, p_preferred_categories text[],
  p_preferred_colours text[], p_formality text, p_excluded_item_ids text[]
) returns public.user_style_profiles
language plpgsql
security invoker
set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  saved public.user_style_profiles%rowtype;
begin
  if owner_id is null or not exists (
    select 1 from public.profiles p where p.id=owner_id and (p.is_premium or p.role='admin')
  ) then raise exception 'Premium account required' using errcode='42501'; end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('swatchwell:style-profiles:' || owner_id::text,0));

  if p_id is not null then
    perform 1 from public.user_style_profiles where id=p_id and user_id=owner_id for update;
    if not found then raise exception 'Style profile unavailable' using errcode='42501'; end if;
  elsif (select count(*) from public.user_style_profiles where user_id=owner_id) >= 30 then
    raise exception 'Style profile limit reached' using errcode='23514';
  end if;

  if p_is_default then
    update public.user_style_profiles set is_default=false,updated_at=now()
    where user_id=owner_id and is_default and (p_id is null or id<>p_id);
  end if;
  if p_id is null then
    insert into public.user_style_profiles(user_id,name,is_default,preferred_categories,preferred_colours,formality,excluded_item_ids)
    values(owner_id,btrim(p_name),p_is_default,p_preferred_categories,p_preferred_colours,p_formality,p_excluded_item_ids)
    returning * into saved;
  else
    update public.user_style_profiles set name=btrim(p_name),is_default=p_is_default,
      preferred_categories=p_preferred_categories,preferred_colours=p_preferred_colours,
      formality=p_formality,excluded_item_ids=p_excluded_item_ids,updated_at=now()
    where id=p_id and user_id=owner_id returning * into saved;
    if not found then raise exception 'Style profile unavailable' using errcode='42501'; end if;
  end if;
  return saved;
end;
$$;
revoke all on function public.save_my_style_profile(uuid,text,boolean,text[],text[],text,text[]) from public,anon,authenticated;
grant execute on function public.save_my_style_profile(uuid,text,boolean,text[],text[],text,text[]) to authenticated;
