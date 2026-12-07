-- Only the trusted billing backend may apply a verified Stripe projection.
-- Existing billing functions remain unchanged until the coordinated rollout.
create function public.apply_billing_projection(
  p_user_id uuid,
  p_customer_id text,
  p_expected_subscription_id text,
  p_expected_updated_at timestamptz,
  p_projection jsonb
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  previous public.billing_subscriptions%rowtype;
  mapped_customer text;
  sub_id text;
  price_id text;
  next_status text;
  period_start timestamptz;
  period_end timestamptz;
  cancel_end boolean;
  failure_at timestamptz;
  reminder_at timestamptz;
  version_at timestamptz;
  entitled boolean;
begin
  if current_user <> 'service_role' then
    raise exception 'Billing service role required' using errcode = '42501';
  end if;
  if p_user_id is null or p_customer_id is null or p_customer_id !~ '^cus_[A-Za-z0-9_]+$'
    or p_projection is null or jsonb_typeof(p_projection) <> 'object'
    or (p_expected_subscription_id is null) <> (p_expected_updated_at is null) then
    raise exception 'Invalid billing projection' using errcode = '22023';
  end if;
  sub_id := p_projection->>'stripe_subscription_id';
  price_id := p_projection->>'stripe_price_id';
  next_status := p_projection->>'status';
  if sub_id is null or sub_id !~ '^sub_[A-Za-z0-9_]+$'
    or price_id is null or price_id !~ '^price_[A-Za-z0-9_]+$'
    or next_status is null or next_status not in ('active','trialing','past_due','unpaid','incomplete','paused','canceled','incomplete_expired')
    or jsonb_typeof(p_projection->'cancel_at_period_end') is distinct from 'boolean' then
    raise exception 'Invalid subscription identity or status' using errcode = '22023';
  end if;
  period_start := (p_projection->>'current_period_start')::timestamptz;
  period_end := (p_projection->>'current_period_end')::timestamptz;
  cancel_end := (p_projection->>'cancel_at_period_end')::boolean;
  if (period_start is not null and not isfinite(period_start))
    or (period_end is not null and not isfinite(period_end))
    or (period_start is not null and period_end is not null and period_end <= period_start)
    or (next_status in ('active','trialing','past_due','unpaid') and (period_start is null or period_end is null)) then
    raise exception 'Invalid billing period' using errcode = '22023';
  end if;
  -- Serialize entitlement writes, including concurrent administrator grants.
  perform 1 from public.profiles where id = p_user_id for update;
  if not found then return jsonb_build_object('status','missing_account'); end if;
  select stripe_customer_id into mapped_customer from public.billing_customers
    where user_id = p_user_id for update;
  if mapped_customer is distinct from p_customer_id then
    return jsonb_build_object('status','missing_mapping');
  end if;
  select * into previous from public.billing_subscriptions where user_id = p_user_id for update;
  if previous.stripe_subscription_id is distinct from p_expected_subscription_id
    or previous.updated_at is distinct from p_expected_updated_at then
    return jsonb_build_object('status','conflict');
  end if;
  version_at := greatest(clock_timestamp(), previous.updated_at + interval '1 microsecond');
  -- Compute access at the database, not from a caller-supplied boolean.
  -- A replacement subscription never inherits another subscription's grace period.
  if next_status in ('past_due','unpaid') then
    failure_at := case when previous.stripe_subscription_id = sub_id
      then coalesce(previous.failed_at, version_at) else version_at end;
    reminder_at := case when previous.stripe_subscription_id = sub_id
      and previous.status in ('past_due','unpaid') then previous.last_dunning_email_at else null end;
  else
    failure_at := null;
    reminder_at := null;
  end if;
  entitled := next_status in ('active','trialing')
    or (next_status in ('past_due','unpaid') and failure_at > version_at - interval '5 days');
  insert into public.billing_subscriptions (
    user_id,stripe_subscription_id,stripe_price_id,status,current_period_start,current_period_end,
    cancel_at_period_end,failed_at,last_dunning_email_at,updated_at
  ) values (p_user_id,sub_id,price_id,next_status,period_start,period_end,cancel_end,failure_at,reminder_at,version_at)
  on conflict (user_id) do update set
    stripe_subscription_id=excluded.stripe_subscription_id,stripe_price_id=excluded.stripe_price_id,
    status=excluded.status,current_period_start=excluded.current_period_start,current_period_end=excluded.current_period_end,
    cancel_at_period_end=excluded.cancel_at_period_end,failed_at=excluded.failed_at,
    last_dunning_email_at=excluded.last_dunning_email_at,updated_at=excluded.updated_at;
  update public.profiles set premium_source=case when entitled then 'subscription' else 'none' end, updated_at=version_at
    where id=p_user_id and role <> 'admin' and premium_source <> 'admin'
      and premium_source is distinct from (case when entitled then 'subscription' else 'none' end);
  return jsonb_build_object('status','applied','updated_at',version_at,'failed_at',failure_at,
    'last_dunning_email_at',reminder_at,'subscription_entitled',entitled);
end;
$$;
revoke all on function public.apply_billing_projection(uuid,text,text,timestamptz,jsonb) from public, anon, authenticated;
grant execute on function public.apply_billing_projection(uuid,text,text,timestamptz,jsonb) to service_role;

