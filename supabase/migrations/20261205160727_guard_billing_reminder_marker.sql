-- Persist the receipt of a reminder only while the same overdue projection is current.
-- Use database time so the optimistic concurrency version cannot move backwards.
create function public.mark_billing_reminder_sent(
  p_user_id uuid,
  p_subscription_id text,
  p_expected_updated_at timestamptz
) returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  marked_at timestamptz;
begin
  if current_user <> 'service_role' then
    raise exception 'Billing service role required' using errcode = '42501';
  end if;
  if p_user_id is null or p_subscription_id is null or p_subscription_id !~ '^sub_[A-Za-z0-9_]+$'
    or p_expected_updated_at is null then
    raise exception 'Invalid reminder identity' using errcode = '22023';
  end if;
  marked_at := greatest(clock_timestamp(), p_expected_updated_at + interval '1 microsecond');
  update public.billing_subscriptions
  set last_dunning_email_at=marked_at, updated_at=marked_at
  where user_id=p_user_id and stripe_subscription_id=p_subscription_id
    and updated_at=p_expected_updated_at and status in ('past_due','unpaid')
    and failed_at is not null and failed_at <= marked_at
    and failed_at > marked_at - interval '5 days'
    and (last_dunning_email_at is null or last_dunning_email_at <= marked_at - interval '23 hours');
  return found;
end;
$$;
revoke all on function public.mark_billing_reminder_sent(uuid,text,timestamptz) from public, anon, authenticated;
grant execute on function public.mark_billing_reminder_sent(uuid,text,timestamptz) to service_role;

