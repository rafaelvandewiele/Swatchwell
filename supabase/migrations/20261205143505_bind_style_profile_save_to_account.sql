-- Bind the atomic profile save to the account that started the request.
create function public.save_my_style_profile(
  p_account_id uuid, p_id uuid, p_name text, p_is_default boolean, p_preferred_categories text[],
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
  if owner_id is null or owner_id is distinct from p_account_id or not exists (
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
revoke all on function public.save_my_style_profile(uuid,uuid,text,boolean,text[],text[],text,text[]) from public,anon,authenticated;
grant execute on function public.save_my_style_profile(uuid,uuid,text,boolean,text[],text[],text,text[]) to authenticated;

-- The initial overload has not been used by a released client.
drop function public.save_my_style_profile(uuid,text,boolean,text[],text[],text,text[]);
