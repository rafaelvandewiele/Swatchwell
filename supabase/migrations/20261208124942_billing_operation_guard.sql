-- REVIEW ONLY: run in a disposable Supabase stack before generating a migration.
-- Serialize confirmed account deletion and new checkout creation. No external
-- transaction is claimed to be atomic with PostgreSQL. Ten minutes exceeds the
-- current hosted Edge worker wall-clock limit (400s); uncertain provider writes
-- retain the lease rather than release it early.
create table public.billing_operation_leases (
  user_id uuid primary key references auth.users(id) on delete cascade,
  kind text not null check (kind in ('checkout','deletion')),
  lease_id uuid not null,
  lease_until timestamptz not null
);
alter table public.billing_operation_leases enable row level security;
revoke all on public.billing_operation_leases from public, anon, authenticated;
grant select, insert, update, delete on public.billing_operation_leases to service_role;
-- Expose only the owner's operation kind for restrictive storage RLS. No
-- authenticated writer or reader of the lease token/timestamps is permitted.
grant select(user_id,kind) on public.billing_operation_leases to authenticated;
create policy "Read own billing operation kind" on public.billing_operation_leases
  for select to authenticated using (user_id = (select auth.uid()));

create function public.claim_billing_operation(
  p_user_id uuid, p_kind text, p_lease_id uuid, p_confirmation_hash text default null
) returns text language plpgsql security invoker set search_path = '' as $$
declare
  previous public.billing_operation_leases%rowtype;
  at_time timestamptz;
begin
  if current_user <> 'service_role' then
    raise exception 'Billing service role required' using errcode = '42501';
  end if;
  if p_user_id is null or p_lease_id is null or p_kind is null or p_kind not in ('checkout','deletion')
    or (p_kind='checkout' and p_confirmation_hash is not null)
    or (p_kind='deletion' and (p_confirmation_hash is null or p_confirmation_hash !~ '^[0-9a-f]{64}$')) then
    raise exception 'Invalid billing operation' using errcode = '22023';
  end if;
  -- Stable per-account lock also serializes deletion-token reservation.
  perform 1 from public.profiles where id=p_user_id for update;
  if not found then return 'missing_account'; end if;
  at_time:=clock_timestamp();
  if p_kind='deletion' and not exists(
    select 1 from public.account_deletion_requests where user_id=p_user_id
      and token_hash=p_confirmation_hash and expires_at>at_time
  ) then return 'invalid_confirmation'; end if;
  select * into previous from public.billing_operation_leases where user_id=p_user_id for update;
  if previous.kind='deletion' and p_kind='checkout' then return 'deletion_pending'; end if;
  if previous.lease_until>at_time then return 'busy'; end if;
  insert into public.billing_operation_leases(user_id,kind,lease_id,lease_until)
    values(p_user_id,p_kind,p_lease_id,at_time+interval '10 minutes')
    on conflict(user_id) do update set kind=excluded.kind,lease_id=excluded.lease_id,lease_until=excluded.lease_until;
  return 'acquired';
end;
$$;
revoke all on function public.claim_billing_operation(uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.claim_billing_operation(uuid,text,uuid,text) to service_role;

create function public.release_billing_operation(p_user_id uuid,p_lease_id uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if current_user <> 'service_role' then
    raise exception 'Billing service role required' using errcode='42501';
  end if;
  delete from public.billing_operation_leases where user_id=p_user_id and lease_id=p_lease_id and kind='checkout';
  if found then return true; end if;
  -- A confirmed deletion is a durable fence even when a cleanup attempt fails
  -- or its token expires. A later valid confirmation can resume; only successful
  -- Auth deletion (FK cascade) or an audited operator intervention clears it.
  update public.billing_operation_leases set lease_until=least(lease_until,clock_timestamp())
    where user_id=p_user_id and lease_id=p_lease_id and kind='deletion';
  return found;
end;
$$;
revoke all on function public.release_billing_operation(uuid,uuid) from public,anon,authenticated;
grant execute on function public.release_billing_operation(uuid,uuid) to service_role;

create function public.reserve_account_deletion_confirmation(p_user_id uuid,p_token_hash text)
returns text language plpgsql security invoker set search_path = '' as $$
declare at_time timestamptz;
begin
  if current_user <> 'service_role' then
    raise exception 'Deletion service role required' using errcode='42501';
  end if;
  if p_user_id is null or p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid deletion request' using errcode='22023';
  end if;
  perform 1 from public.profiles where id=p_user_id for update;
  if not found then return 'missing_account'; end if;
  at_time:=clock_timestamp();
  if exists(select 1 from public.billing_operation_leases where user_id=p_user_id
      and kind='deletion' and lease_until>at_time) then return 'busy'; end if;
  if exists(select 1 from public.account_deletion_requests where user_id=p_user_id
      and created_at>at_time-interval '15 minutes') then return 'rate_limited'; end if;
  delete from public.account_deletion_requests where user_id=p_user_id;
  insert into public.account_deletion_requests(user_id,token_hash,created_at,expires_at)
    values(p_user_id,p_token_hash,at_time,at_time+interval '30 minutes');
  return 'reserved';
end;
$$;
revoke all on function public.reserve_account_deletion_confirmation(uuid,text) from public,anon,authenticated;
grant execute on function public.reserve_account_deletion_confirmation(uuid,text) to service_role;

-- New uploads or replacements after confirmed deletion must not recreate
-- wardrobe photos. This does not revoke already-authorized in-flight uploads;
-- final enumeration and Auth/Storage checks are still necessary.
create policy "Confirmed deletion blocks wardrobe photo insert" on storage.objects
  as restrictive for insert to authenticated with check (
    bucket_id <> 'wardrobe-photos' or not exists (
      select 1 from public.billing_operation_leases l
        where l.user_id=(select auth.uid()) and l.kind='deletion'
    )
  );
create policy "Confirmed deletion blocks wardrobe photo update" on storage.objects
  as restrictive for update to authenticated using (
    bucket_id <> 'wardrobe-photos' or not exists (
      select 1 from public.billing_operation_leases l
        where l.user_id=(select auth.uid()) and l.kind='deletion'
    )
  ) with check (
    bucket_id <> 'wardrobe-photos' or not exists (
      select 1 from public.billing_operation_leases l
        where l.user_id=(select auth.uid()) and l.kind='deletion'
    )
  );
