-- Keep the existing, owner-scoped settings RPC and synchronize display
-- metadata atomically. No credentials, emails, roles or billing writes.
set local lock_timeout = '3s';

-- The existing auth.users trigger recomputes verified-email admin status.
-- Do not run a metadata backfill if that would change an existing entitlement.
do $preflight$
begin
  if exists (
    select 1 from public.profiles p join auth.users u on u.id=p.id
    left join private.admin_allowlist a on a.email=lower(u.email)
    where (p.role='admin') is distinct from (u.email_confirmed_at is not null and a.email is not null)
       or (p.role='admin' and p.premium_source is distinct from 'admin')
  ) then raise exception 'Administrator entitlement requires review before metadata synchronization'; end if;
end
$preflight$;

create or replace function public.update_my_profile(
  p_first_name text, p_last_name text, p_language text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  current_user_id uuid := (select auth.uid());
  existing_metadata jsonb;
  normalized_first_name text;
  normalized_last_name text;
  normalized_language text;
  display_name text;
  next_metadata jsonb;
begin
  if current_user_id is null then raise exception 'Authentication required.' using errcode='42501'; end if;
  -- Lock in Auth -> profile order, matching the existing Auth trigger.
  select u.raw_user_meta_data into existing_metadata from auth.users u
    where u.id=current_user_id and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
    for update;
  if not found then raise exception 'Verified account required.' using errcode='42501'; end if;
  select p.first_name,p.last_name,p.language
    into normalized_first_name,normalized_last_name,normalized_language
    from public.profiles p where p.id=current_user_id for update;
  if not found then raise exception 'Profile not found.'; end if;
  -- NULL means the user did not edit this field. Legacy callers can still
  -- submit all three fields; an empty name retains its previous clear semantics.
  if p_first_name is not null then normalized_first_name:=nullif(trim(p_first_name),''); end if;
  if p_last_name is not null then normalized_last_name:=nullif(trim(p_last_name),''); end if;
  if p_language is not null then normalized_language:=lower(trim(p_language)); end if;
  if normalized_language not in ('en','nl','fr','de') then raise exception 'Unsupported language.' using errcode='22023'; end if;
  if length(coalesce(normalized_first_name,''))>80 or length(coalesce(normalized_last_name,''))>80 then
    raise exception 'Name is too long.' using errcode='22023';
  end if;
  display_name:=nullif(concat_ws(' ',normalized_first_name,normalized_last_name),'');
  next_metadata:=coalesce(existing_metadata,'{}'::jsonb)||jsonb_build_object(
    'first_name',normalized_first_name,'last_name',normalized_last_name,
    'full_name',display_name,'name',display_name,'preferred_language',normalized_language
  );
  -- Only mirror the editable user_metadata fields used by Auth and the
  -- display-name UI. Never change app_metadata, identity, email or credentials.
  update auth.users set raw_user_meta_data=next_metadata,updated_at=now()
    where id=current_user_id and raw_user_meta_data is distinct from next_metadata;
  -- The existing trigger syncs non-null names; explicitly support legacy
  -- clears and keep both representations consistent within this transaction.
  update public.profiles set first_name=normalized_first_name,last_name=normalized_last_name,
    language=normalized_language,updated_at=now()
    where id=current_user_id and (first_name,last_name,language)
      is distinct from (normalized_first_name,normalized_last_name,normalized_language);
end
$function$;
revoke all on function public.update_my_profile(text,text,text) from public,anon;
grant execute on function public.update_my_profile(text,text,text) to authenticated;

-- Existing profiles contain the most recently saved Settings values.
-- Repair drift in display fields only, preserving every unrelated metadata key.
update auth.users u
set raw_user_meta_data=coalesce(u.raw_user_meta_data,'{}'::jsonb)||jsonb_build_object(
  'first_name',p.first_name,'last_name',p.last_name,
  'full_name',nullif(concat_ws(' ',p.first_name,p.last_name),''),
  'name',nullif(concat_ws(' ',p.first_name,p.last_name),''),
  'preferred_language',p.language
),updated_at=now()
from public.profiles p
where p.id=u.id and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
  and (u.raw_user_meta_data->>'first_name',u.raw_user_meta_data->>'last_name',
       u.raw_user_meta_data->>'preferred_language',u.raw_user_meta_data->>'full_name',
       u.raw_user_meta_data->>'name')
  is distinct from (p.first_name,p.last_name,p.language,
      nullif(concat_ws(' ',p.first_name,p.last_name),''),nullif(concat_ws(' ',p.first_name,p.last_name),''));

