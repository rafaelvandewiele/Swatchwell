-- Review SQL: apply only after isolated integration validation.
-- Delivery status is independent of send acceptance and the declaration.
alter table public.withdrawal_requests
  add column receipt_delivery_status text not null default 'unconfirmed'
    check(receipt_delivery_status in ('unconfirmed','delayed','delivered','failed')),
  add column receipt_delivery_event text check(receipt_delivery_event in
    ('email.delivery_delayed','email.delivered','email.bounced','email.failed','email.suppressed','email.complained')),
  add column receipt_delivery_changed_at timestamptz,
  add column receipt_delivery_followup_at timestamptz,
  add column receipt_delivery_followup_actor uuid,
  add constraint withdrawal_receipt_followup_consistent check (
    (receipt_delivery_followup_at is null and receipt_delivery_followup_actor is null)
    or (receipt_delivery_followup_at is not null and receipt_delivery_followup_actor is not null
      and receipt_delivery_status='failed' and receipt_delivery_changed_at is not null
      and receipt_delivery_followup_at>=receipt_delivery_changed_at)),
  add constraint withdrawal_receipt_delivery_consistent check (
    (receipt_delivery_status='unconfirmed' and receipt_delivery_event is null and receipt_delivery_changed_at is null)
    or (receipt_status='accepted' and receipt_delivery_changed_at is not null and receipt_delivery_event is not null and
      ((receipt_delivery_status='delayed' and receipt_delivery_event='email.delivery_delayed')
        or (receipt_delivery_status='delivered' and receipt_delivery_event='email.delivered')
        or (receipt_delivery_status='failed' and receipt_delivery_event in ('email.bounced','email.failed','email.suppressed','email.complained'))))
  );
create unique index withdrawal_receipt_provider_unique on public.withdrawal_requests(receipt_provider_id)
  where receipt_provider_id is not null;

-- Caller has already verified the raw webhook signature. Match provider
-- ID, destination, fixed sender and frozen subject. No event body stored.
-- Monotonic precedence: failure > delivered > delayed > unconfirmed.
-- A later delivery after a failure needs manual review rather than silently
-- clearing the failure. Replays and older events cannot downgrade a result.
create function public.record_withdrawal_delivery(p_provider_id text,p_email text,p_sender text,p_subject text,p_event text)
returns text language plpgsql security invoker set search_path='' as $$
declare r public.withdrawal_requests%rowtype;next_status text; old_rank integer;next_rank integer;
begin
  if current_user<>'service_role' then raise exception 'service role required' using errcode='42501';end if;
  if p_provider_id is null or p_provider_id !~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'
     or p_email is null or length(p_email) not between 3 and 254
     or p_sender is distinct from 'swatchwell@veyca.dev'
     or p_subject is null or length(p_subject) not between 1 and 200
     or p_event is null or p_event not in ('email.delivery_delayed','email.delivered','email.bounced','email.failed','email.suppressed','email.complained') then
    return 'ignored';
  end if;
  select * into r from public.withdrawal_requests w where w.receipt_provider_id=p_provider_id for update;
  if not found then
    -- A valid delivery event can arrive before finish_withdrawal_receipt.
    -- Request provider retry only for a matching in-flight frozen receipt.
    if exists(select 1 from public.withdrawal_requests w
       where w.receipt_status='pending' and w.acknowledgement_email=p_email
       and w.first_receipt_attempt_at>clock_timestamp()-interval '23 hours'
       and w.receipt_body::jsonb->>'subject'=p_subject) then return 'retry';end if;
    return 'ignored';
  end if;
  if r.receipt_status<>'accepted' or r.acknowledgement_email is distinct from p_email
     or (r.receipt_body::jsonb->>'subject') is distinct from p_subject then return 'ignored';end if;
  next_status:=case p_event when 'email.delivery_delayed' then 'delayed' when 'email.delivered' then 'delivered' else 'failed' end;
  old_rank:=array_position(array['unconfirmed','delayed','delivered','failed'],r.receipt_delivery_status);
  next_rank:=array_position(array['unconfirmed','delayed','delivered','failed'],next_status);
  if next_rank>old_rank then
    update public.withdrawal_requests set receipt_delivery_status=next_status,receipt_delivery_event=p_event,
      receipt_delivery_changed_at=clock_timestamp() where id=r.id;
  end if;
  return 'recorded';
end;$$;
revoke all on function public.record_withdrawal_delivery(text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.record_withdrawal_delivery(text,text,text,text,text) to service_role;

-- New RPC leaves older app versions' original queue contract intact.
-- Include delivery state only, not the provider ID, webhook data or body.
create function public.admin_withdrawal_delivery_queue(p_actor uuid,p_after_at timestamptz default null,p_after_id uuid default null)
returns table(id uuid,submitted_at timestamptz,language text,consumer_name text,contract_reference text,
  acknowledgement_email text,receipt_status text,review_status text,reviewed_at timestamptz,receipt_delivery_status text,
  receipt_delivery_changed_at timestamptz,receipt_delivery_followup_at timestamptz)
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or auth.uid() is distinct from p_actor or not public.is_admin() then
    raise exception 'administrator access required' using errcode='42501';
  end if;
  if (p_after_at is null)<>(p_after_id is null) then
    raise exception 'invalid queue cursor' using errcode='22023';
  end if;
  return query select w.id,w.submitted_at,w.language,w.consumer_name,w.contract_reference,
    w.acknowledgement_email,w.receipt_status,w.review_status,w.reviewed_at,w.receipt_delivery_status,
    w.receipt_delivery_changed_at,w.receipt_delivery_followup_at
  from public.withdrawal_requests w
  where (w.review_status<>'resolved' or (w.receipt_delivery_status='failed'
    and w.receipt_delivery_followup_at is null and w.receipt_delivery_changed_at>w.resolved_at)) and (p_after_at is null or (w.submitted_at,w.id)>(p_after_at,p_after_id))
  order by w.submitted_at,w.id limit 51;
end;$$;
revoke all on function public.admin_withdrawal_delivery_queue(uuid,timestamptz,uuid) from public,anon,authenticated,service_role;
grant execute on function public.admin_withdrawal_delivery_queue(uuid,timestamptz,uuid) to authenticated;

-- Separate manual delivery follow-up, including a failure received after
-- contract resolution. A checked box is not a new provider send.
-- Persist the exact actor and time once, never change the original declaration.
create function public.admin_withdrawal_delivery_followup(p_actor uuid,p_id uuid,p_expected_changed_at timestamptz,p_confirmed boolean)
returns text language plpgsql security definer set search_path='' as $$
declare r public.withdrawal_requests%rowtype;
begin
  if auth.uid() is null or auth.uid() is distinct from p_actor or not public.is_admin() then
    raise exception 'administrator access required' using errcode='42501';
  end if;
  if p_id is null or p_expected_changed_at is null or p_confirmed is distinct from true then
    raise exception 'manual follow-up confirmation required' using errcode='22023';
  end if;
  select * into r from public.withdrawal_requests w where w.id=p_id for update;
  if not found or r.receipt_delivery_status<>'failed' or r.receipt_delivery_followup_at is not null
    or r.receipt_delivery_changed_at is distinct from p_expected_changed_at then return 'conflict';end if;
  if not public.is_admin() then raise exception 'administrator access required' using errcode='42501';end if;
  update public.withdrawal_requests set receipt_delivery_followup_at=greatest(clock_timestamp(),r.receipt_delivery_changed_at),
    receipt_delivery_followup_actor=p_actor where id=p_id;
  return 'updated';
end;$$;
revoke all on function public.admin_withdrawal_delivery_followup(uuid,uuid,timestamptz,boolean) from public,anon,authenticated,service_role;
grant execute on function public.admin_withdrawal_delivery_followup(uuid,uuid,timestamptz,boolean) to authenticated;

-- Private watchdog; only the operator/cron owner can invoke it.
-- Never treat provider acceptance as delivery. Manual resolution is separate.
-- A failure arriving after resolution is still flagged for operator review.
-- The operator can inspect the ledger; no recipient data enters error messages.
create function withdrawal_ops.assert_delivery_health()
returns void language plpgsql security invoker set search_path='' as $$
begin
  if exists(select 1 from public.withdrawal_requests w where w.receipt_status='accepted'
    and ((w.receipt_delivery_status='failed' and w.receipt_delivery_followup_at is null and
          (w.review_status<>'resolved' or w.receipt_delivery_changed_at>w.resolved_at))
      or (w.review_status<>'resolved' and w.receipt_delivery_status in ('unconfirmed','delayed')
          and w.submitted_at<clock_timestamp()-interval '5 minutes'))) then
    raise exception 'Withdrawal delivery watchdog: acknowledgement requires manual follow-up';
  end if;
end;$$;
revoke all on function withdrawal_ops.assert_delivery_health() from public,anon,authenticated,service_role;
