set local lock_timeout='3s';
do $preflight$
begin
  if exists(select 1 from public.profiles p left join auth.users u on u.id=p.id left join private.admin_allowlist a on a.email=lower(u.email)
    where p.role='admin' and (u.email_confirmed_at is null or a.email is null or p.email is distinct from a.email or not p.is_premium)) then
    raise exception 'Existing administrator requires review before applying the verified-email guard';
  end if;
end
$preflight$;
-- Preserve existing verified admins and subscriber entitlements.
-- Only verified Auth email, not user-editable metadata, grants the admin role.
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  normalized_email text;
  account_is_admin boolean;
  user_first_name text;
  user_last_name text;
  user_language text;
begin
  normalized_email := lower(coalesce(new.email, ''));

  user_first_name := nullif(
    trim(coalesce(new.raw_user_meta_data ->> 'first_name', '')),
    ''
  );
  user_last_name := nullif(
    trim(coalesce(new.raw_user_meta_data ->> 'last_name', '')),
    ''
  );
  user_language := lower(
    coalesce(new.raw_user_meta_data ->> 'preferred_language', 'en')
  );

  if user_language not in ('en', 'nl', 'fr', 'de') then
    user_language := 'en';
  end if;

  select new.email_confirmed_at is not null and exists (
    select 1
    from private.admin_allowlist
    where email = normalized_email
  )
  into account_is_admin;

  insert into public.profiles (
    id, email, first_name, last_name, language, role, premium_source
  )
  values (
    new.id,
    normalized_email,
    user_first_name,
    user_last_name,
    user_language,
    case when account_is_admin then 'admin' else 'user' end,
    case when account_is_admin then 'admin' else 'none' end
  )
  on conflict (id) do update set
    email = excluded.email,
    first_name = coalesce(excluded.first_name, public.profiles.first_name),
    last_name = coalesce(excluded.last_name, public.profiles.last_name),
    language = case
      when lower(coalesce(new.raw_user_meta_data ->> 'preferred_language', ''))
        in ('en', 'nl', 'fr', 'de')
      then excluded.language
      else public.profiles.language
    end,
    role = case
      when account_is_admin then 'admin'
      when public.profiles.role = 'admin' then 'user'
      else public.profiles.role
    end,
    premium_source = case
      when account_is_admin then 'admin'
      when public.profiles.role = 'admin' then 'none'
      else public.profiles.premium_source
    end,
    updated_at = now();

  return new;
end;
$function$;
create or replace trigger on_auth_user_created
after insert or update of email, raw_user_meta_data, email_confirmed_at on auth.users
for each row execute function public.handle_new_user();
CREATE OR REPLACE FUNCTION public.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1
    from public.profiles as p
    join auth.users as u on u.id = p.id
    join private.admin_allowlist as a on a.email = lower(u.email)
    where p.id = (select auth.uid())
      and p.role = 'admin'
      and p.email = a.email
      and u.email_confirmed_at is not null
  );
$function$;
CREATE OR REPLACE FUNCTION public.admin_set_premium(p_user_id uuid, p_enabled boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not (select public.is_admin()) then
    raise exception 'Administrator access required.' using errcode = '42501';
  end if;
  if p_user_id is null or p_enabled is null then
    raise exception 'Invalid Premium change.' using errcode = '22023';
  end if;

  update public.profiles
  set premium_source = case
    when p_enabled then 'admin'
    when premium_source = 'admin' then
      case when exists (
        select 1 from public.billing_subscriptions s
        where s.user_id = p_user_id
          and s.status in ('active', 'trialing', 'past_due', 'unpaid')
          and (s.failed_at is null or s.failed_at > now() - interval '5 days')
      ) then 'subscription' else 'none' end
    else premium_source
  end,
  updated_at = now()
  where id = p_user_id and role <> 'admin';

  if not found then
    raise exception 'User not found or cannot be modified.';
  end if;
end;
$function$;
revoke all on function public.handle_new_user() from public,anon,authenticated;
revoke all on function public.is_admin() from public,anon;
grant execute on function public.is_admin() to authenticated;
revoke all on function public.admin_set_premium(uuid,boolean) from public,anon;
grant execute on function public.admin_set_premium(uuid,boolean) to authenticated;
