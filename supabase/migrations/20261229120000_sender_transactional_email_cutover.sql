-- Switch new transactional messages to Sender without re-routing any request
-- that was attempted or accepted by the former provider.
ALTER TABLE public.withdrawal_requests
  ADD COLUMN receipt_provider text NOT NULL DEFAULT 'sender'
    CHECK (receipt_provider IN ('sender','resend_legacy'));

UPDATE public.withdrawal_requests
SET receipt_provider='resend_legacy'
WHERE receipt_status='accepted' OR receipt_attempts>0 OR receipt_claimed_at IS NOT NULL;

ALTER TABLE contract_ops.notices
  ADD COLUMN provider text NOT NULL DEFAULT 'sender'
    CHECK (provider IN ('sender','resend_legacy'));

UPDATE contract_ops.notices
SET provider='resend_legacy'
WHERE provider_id IS NOT NULL OR attempts>0 OR claim_at IS NOT NULL;

ALTER TABLE contract_ops.notices DROP CONSTRAINT notices_provider_id_check;
ALTER TABLE contract_ops.notices
  ADD CONSTRAINT notices_provider_id_check
  CHECK (provider_id IS NULL OR provider_id ~ '^[A-Za-z0-9._-]{1,150}$');

DROP INDEX IF EXISTS contract_ops.contract_notice_work;
CREATE INDEX contract_notice_work ON contract_ops.notices(kind,created_at)
  WHERE provider='sender' AND provider_id IS NULL;


create or replace function public.claim_withdrawal_receipt(p_id uuid,p_language text,p_name text,p_contract text,p_email text,p_receipt_body text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare r public.withdrawal_requests%rowtype; stamp timestamptz; proposed jsonb; frozen_body text;
begin
  if current_user<>'service_role' then raise exception 'service role required' using errcode='42501';end if;
  perform pg_advisory_xact_lock(821463,1);
  stamp:=clock_timestamp();
  select * into r from public.withdrawal_requests where id=p_id for update;
  if r.id is null or r.language is distinct from p_language or r.consumer_name is distinct from p_name
    or r.contract_reference is distinct from p_contract or r.acknowledgement_email is distinct from p_email then
    return jsonb_build_object('status','conflict');
  end if;
  if r.receipt_status='accepted' then return jsonb_build_object('status','accepted');end if;
  -- Never cross-provider retry a row that was touched by the former sender.
  if r.receipt_provider<>'sender' then return jsonb_build_object('status','pending');end if;
  -- Sender idempotency expires after one hour; stop automatic retries early
  -- enough that an uncertain response cannot produce a later duplicate.
  if r.receipt_attempts>=5 or r.receipt_claimed_at>stamp-interval '60 seconds'
     or r.first_receipt_attempt_at<stamp-interval '55 minutes' then return jsonb_build_object('status','pending');end if;
  if (select count(*) from public.withdrawal_requests where acknowledgement_email=p_email and receipt_claimed_at>stamp-interval '24 hours' and id<>p_id)>=3
    or (select count(*) from public.withdrawal_requests where receipt_claimed_at>stamp-interval '24 hours' and id<>p_id)>=30 then
    return jsonb_build_object('status','pending');
  end if;
  frozen_body:=r.receipt_body;
  if frozen_body is null then
    if p_receipt_body is null or octet_length(p_receipt_body)>8192 then return jsonb_build_object('status','pending');end if;
    begin
      proposed:=p_receipt_body::jsonb;
    exception when invalid_text_representation then return jsonb_build_object('status','pending');end;
    if jsonb_typeof(proposed) is distinct from 'object' then return jsonb_build_object('status','pending');end if;
    if proposed-array['from','to','subject','text'] is distinct from '{}'::jsonb
      or proposed->'from' is distinct from jsonb_build_object('email','noreply@swatchwell.app','name','Swatchwell')
      or proposed->'to' is distinct from jsonb_build_object('email',r.acknowledgement_email)
      or jsonb_typeof(proposed->'subject') is distinct from 'string' or length(proposed->>'subject') not between 1 and 200
      or proposed->>'subject' ~ E'[\r\n]'
      or jsonb_typeof(proposed->'text') is distinct from 'string' or length(proposed->>'text') not between 1 and 6000 then
      return jsonb_build_object('status','pending');
    end if;
    frozen_body:=p_receipt_body;
  end if;
  update public.withdrawal_requests set receipt_claimed_at=stamp,first_receipt_attempt_at=coalesce(first_receipt_attempt_at,stamp),
    receipt_attempts=receipt_attempts+1,receipt_body=frozen_body where id=p_id;
  return jsonb_build_object('status','claimed','claim',stamp,'receipt_body',frozen_body);
end;$$;

create or replace function public.finish_withdrawal_receipt(p_id uuid,p_claim timestamptz,p_provider_id text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  if current_user<>'service_role' then raise exception 'service role required' using errcode='42501';end if;
  if p_provider_id is null or length(p_provider_id)>150 or length(p_provider_id)<1 then return false;end if;
  update public.withdrawal_requests set receipt_status='accepted',receipt_provider_id=p_provider_id
  where id=p_id and receipt_claimed_at=p_claim and receipt_status='pending' and receipt_provider='sender';
  return found;
end;$$;

create or replace function public.list_withdrawal_receipt_candidates()
returns setof public.withdrawal_requests language sql security invoker set search_path='' as $$
  select r.* from public.withdrawal_requests r
  where current_user='service_role' and r.receipt_status='pending' and r.receipt_provider='sender'
    and r.receipt_attempts<5
    and (r.receipt_claimed_at is null or r.receipt_claimed_at<=clock_timestamp()-interval '60 seconds')
    and (r.first_receipt_attempt_at is null or r.first_receipt_attempt_at>=clock_timestamp()-interval '55 minutes')
    and (select count(*) from public.withdrawal_requests other where other.acknowledgement_email=r.acknowledgement_email and other.id<>r.id and other.receipt_claimed_at>clock_timestamp()-interval '24 hours')<3
    and (select count(*) from public.withdrawal_requests other where other.id<>r.id and other.receipt_claimed_at>clock_timestamp()-interval '24 hours')<30
  order by r.receipt_claimed_at nulls first,r.submitted_at,r.id limit 10;
$$;

create or replace function public.record_withdrawal_delivery(p_provider_id text,p_email text,p_sender text,p_subject text,p_event text)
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
       where w.receipt_provider='resend_legacy' and w.receipt_status='pending' and w.acknowledgement_email=p_email
       and w.first_receipt_attempt_at>clock_timestamp()-interval '23 hours'
       and w.receipt_body::jsonb->>'subject'=p_subject) then return 'retry';end if;
    return 'ignored';
  end if;
  if r.receipt_provider<>'resend_legacy' or r.receipt_status<>'accepted' or r.acknowledgement_email is distinct from p_email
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

create or replace function public.admin_withdrawal_delivery_queue(p_actor uuid,p_after_at timestamptz default null,p_after_id uuid default null)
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
  where (w.review_status<>'resolved'
    or (w.receipt_provider='sender' and w.receipt_status='pending' and w.submitted_at<clock_timestamp()-interval '5 minutes')
    or (w.receipt_provider='resend_legacy' and w.receipt_delivery_status='failed'
        and w.receipt_delivery_followup_at is null and w.receipt_delivery_changed_at>w.resolved_at)) and (p_after_at is null or (w.submitted_at,w.id)>(p_after_at,p_after_id))
  order by w.submitted_at,w.id limit 51;
end;$$;

create or replace function withdrawal_ops.assert_delivery_health()
returns void language plpgsql security invoker set search_path='' as $$
begin
  if exists(select 1 from public.withdrawal_requests w where
      (w.receipt_provider='sender' and w.receipt_status='pending' and w.submitted_at<clock_timestamp()-interval '5 minutes')
      or (w.receipt_provider='sender' and w.receipt_status='accepted'
          and w.receipt_delivery_status in ('unconfirmed','delayed') and w.review_status<>'resolved'
          and w.submitted_at<clock_timestamp()-interval '5 minutes')
      or (w.receipt_provider='resend_legacy' and w.receipt_status='accepted' and
        ((w.receipt_delivery_status='failed' and w.receipt_delivery_followup_at is null and
          (w.review_status<>'resolved' or w.receipt_delivery_changed_at>w.resolved_at))
        or (w.review_status<>'resolved' and w.receipt_delivery_status in ('unconfirmed','delayed')
            and w.submitted_at<clock_timestamp()-interval '5 minutes')))) then
    raise exception 'Withdrawal delivery watchdog: acknowledgement requires manual follow-up';
  end if;
end;$$;

create or replace function public.stage_contract_notice(
 p_attempt text,p_livemode boolean,p_kind text,p_user uuid,p_customer text,p_session text,
 p_recipient text,p_language text,p_revision text,p_packet_sha256 text,p_subject text,p_text text
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare ident text; frozen text; r contract_ops.notices%rowtype; parent contract_ops.notices%rowtype;
begin
 if current_user<>'service_role' then raise exception 'service role required' using errcode='42501';end if;
 if p_attempt is null or p_attempt !~ '^[0-9a-f]{64}$' or p_livemode is null or p_kind is null or p_kind not in ('precontract','confirmation')
    or p_user is null or p_customer is null or p_customer !~ '^cus_[A-Za-z0-9_]+$' or length(p_customer)>150
    or p_recipient is null or length(p_recipient) not between 3 and 254 or p_recipient ~ '[[:space:][:cntrl:]]' or p_recipient !~ '^[^@]+@[^@]+$'
    or p_language is null or p_language not in ('en','nl','fr','de') or p_revision is distinct from '2026-12-08'
    or p_packet_sha256 is null or p_packet_sha256 !~ '^[0-9a-f]{64}$'
    or p_subject is null or length(p_subject) not between 1 and 200 or p_subject ~ '[[:cntrl:]]'
    or p_text is null or octet_length(p_text) not between 1 and 120000 then return jsonb_build_object('status','invalid');end if;
 -- Shared server caller must hold a verified account/checkout operation lease.
 if p_kind='precontract' and not exists(select 1 from public.billing_customers c where c.user_id=p_user and c.stripe_customer_id=p_customer) then
    return jsonb_build_object('status','conflict');end if;
 if p_kind='precontract' then
   if p_session is not null or encode(sha256(convert_to(p_text,'UTF8')),'hex') is distinct from p_packet_sha256 then
     return jsonb_build_object('status','invalid');end if;
 else
   if p_session is null or p_session !~ '^cs_(test|live)_[A-Za-z0-9_]+$' or length(p_session)>150
      or (p_livemode and p_session not like 'cs_live_%') or (not p_livemode and p_session not like 'cs_test_%') then
     return jsonb_build_object('status','invalid');end if;
   select * into parent from contract_ops.notices where attempt=p_attempt and livemode=p_livemode and kind='precontract' for share;
   if not found or parent.user_id is distinct from p_user or parent.customer_id is distinct from p_customer
      or parent.recipient is distinct from p_recipient or parent.language is distinct from p_language
      or parent.revision is distinct from p_revision or parent.packet_sha256 is distinct from p_packet_sha256
      or right(p_text,length(parent.message_body::jsonb->>'text')) is distinct from (parent.message_body::jsonb->>'text')
      or length(p_text)<=length(parent.message_body::jsonb->>'text') then return jsonb_build_object('status','conflict');end if;
 end if;
 ident:=encode(sha256(convert_to(p_livemode::text||':'||p_attempt||':'||p_kind,'UTF8')),'hex');
 frozen:=jsonb_build_object('from',jsonb_build_object('email','noreply@swatchwell.app','name','Swatchwell'),'to',jsonb_build_object('email',p_recipient),'subject',p_subject,'text',p_text)::text;
 if octet_length(frozen)>150000 then return jsonb_build_object('status','invalid');end if;
 insert into contract_ops.notices(id,attempt,livemode,kind,user_id,customer_id,session_id,recipient,language,revision,packet_sha256,message_body)
 values(ident,p_attempt,p_livemode,p_kind,p_user,p_customer,p_session,p_recipient,p_language,p_revision,p_packet_sha256,frozen)
 on conflict do nothing;
 select * into r from contract_ops.notices where id=ident;
 if not found or r.user_id is distinct from p_user or r.customer_id is distinct from p_customer or r.session_id is distinct from p_session
   or r.recipient is distinct from p_recipient or r.language is distinct from p_language or r.revision is distinct from p_revision
   or r.packet_sha256 is distinct from p_packet_sha256 or r.message_body is distinct from frozen then return jsonb_build_object('status','conflict');end if;
 return jsonb_build_object('status','staged','id',r.id,'delivery',r.delivery,'accepted',r.provider_id is not null);
end;$$;

create or replace function public.claim_contract_notice(p_id text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r contract_ops.notices%rowtype; stamp timestamptz;
begin
 if current_user<>'service_role' then raise exception 'service role required' using errcode='42501';end if;
 -- Global bounded reservation. No provider request is made under a DB lock.
 perform pg_advisory_xact_lock(821463,31);
 stamp:=clock_timestamp();
 select * into r from contract_ops.notices where id=p_id for update;
 if not found then return jsonb_build_object('status','missing');end if;
 if r.provider_id is not null then return jsonb_build_object('status','accepted','delivery',r.delivery);end if;
 if r.provider<>'sender' then return jsonb_build_object('status','pending');end if;
 if exists(select 1 from contract_ops.resolutions a where a.kind='notice' and a.case_id=r.id and a.case_version=r.case_version) then return jsonb_build_object('status','pending');end if;
 if r.attempts>=5 or r.claim_at>stamp-interval '60 seconds' or r.first_attempt_at<stamp-interval '55 minutes' then
   return jsonb_build_object('status','pending');end if;
 -- Do not start a new automatic send to an address with a known failure in
 -- this attempt; manual remediation is required. Existing paid access is not touched.
 if exists(select 1 from contract_ops.notices n where n.attempt=r.attempt and n.livemode=r.livemode and n.recipient=r.recipient and n.delivery='failed') then
   return jsonb_build_object('status','pending');end if;
 -- Count distinct messages, not retries; reserve half the application's initial
 -- daily budget for contract confirmations. These local safeguards are not
 -- Sender's account-wide limits. Independent alerts must cover pending jobs.
 if r.first_attempt_at is null and (
   (select count(*) from contract_ops.notices n where n.first_attempt_at>=stamp-interval '24 hours')>=20
   or (r.kind='precontract' and (select count(*) from contract_ops.notices n where n.kind='precontract' and n.first_attempt_at>=stamp-interval '24 hours')>=10)
   or (select count(*) from contract_ops.notices n where lower(n.recipient)=lower(r.recipient) and n.first_attempt_at>=stamp-interval '24 hours')>=6) then
   return jsonb_build_object('status','pending');end if;
 update contract_ops.notices set claim_at=stamp,first_attempt_at=coalesce(first_attempt_at,stamp),attempts=attempts+1 where id=r.id;
 return jsonb_build_object('status','claimed','claim',stamp,'recipient',r.recipient,'body',r.message_body);
end;$$;
create or replace function public.finish_contract_notice(p_id text,p_claim timestamptz,p_provider_id text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if current_user<>'service_role' then raise exception 'service role required' using errcode='42501';end if;
 if p_provider_id is null or p_provider_id !~ '^[A-Za-z0-9._-]{1,150}$' then return false;end if;
 update contract_ops.notices set provider_id=p_provider_id,accepted_at=clock_timestamp()
 where id=p_id and claim_at=p_claim and provider_id is null and provider='sender';
 return found;
end;$$;

create or replace function public.record_contract_delivery(p_provider_id text,p_email text,p_sender text,p_subject text,p_event text) returns text language plpgsql security invoker set search_path='' as $$
declare r contract_ops.notices%rowtype; next_state text;
begin
 if current_user<>'service_role' then raise exception 'service role required' using errcode='42501';end if;
 if p_provider_id is null or p_provider_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
   or p_sender is distinct from 'swatchwell@veyca.dev' or p_email is null or length(p_email) not between 3 and 254
   or p_subject is null or length(p_subject) not between 1 and 200
   or p_event is null or p_event not in ('email.delivery_delayed','email.delivered','email.bounced','email.failed','email.suppressed','email.complained') then return 'ignored';end if;
 select * into r from contract_ops.notices where provider_id=p_provider_id for update;
 if not found then
   if exists(select 1 from contract_ops.notices n where n.provider_id is null and lower(n.recipient)=lower(p_email)
      and n.provider='resend_legacy' and n.message_body::jsonb->>'subject'=p_subject and n.first_attempt_at>clock_timestamp()-interval '23 hours') then return 'retry';end if;
   return 'ignored';
 end if;
 if r.provider<>'resend_legacy' or lower(r.recipient) is distinct from lower(p_email) or r.message_body::jsonb->>'subject' is distinct from p_subject then return 'ignored';end if;
 next_state:=case p_event when 'email.delivery_delayed' then 'delayed' when 'email.delivered' then 'delivered' else 'failed' end;
 if array_position(array['unconfirmed','delayed','delivered','failed'],next_state)>array_position(array['unconfirmed','delayed','delivered','failed'],r.delivery) then
   update contract_ops.notices set delivery=next_state,delivery_changed_at=clock_timestamp() where id=r.id;
 end if;
 return 'recorded';
end;$$;

create or replace function public.list_contract_notice_candidates()
returns table(id text) language sql security invoker set search_path='' as $$
 select n.id from contract_ops.notices n where current_user='service_role' and n.kind='confirmation'
   and n.provider='sender' and n.provider_id is null and n.attempts<5 and (n.claim_at is null or n.claim_at<=clock_timestamp()-interval '60 seconds')
   and (n.first_attempt_at is null or n.first_attempt_at>=clock_timestamp()-interval '55 minutes')
   and not exists(select 1 from contract_ops.notices f where f.attempt=n.attempt and f.livemode=n.livemode and f.delivery='failed')
   and not exists(select 1 from contract_ops.resolutions a where a.kind='notice' and a.case_id=n.id and a.case_version=n.case_version)
 order by n.claim_at nulls first,n.created_at,n.id limit 10;
$$;

create or replace function public.contract_notice_health() returns boolean language sql security invoker set search_path='' as $$
 select current_user='service_role' and not exists(select 1 from contract_ops.notices n
   where ((n.provider='sender' and n.provider_id is null and n.created_at<clock_timestamp()-interval '5 minutes')
      or (n.provider='sender' and n.kind='confirmation' and n.provider_id is not null
          and n.delivery in ('unconfirmed','delayed') and n.created_at<clock_timestamp()-interval '5 minutes')
      or (n.provider='resend_legacy' and n.kind='confirmation' and (n.delivery='failed' or
          (n.delivery<>'delivered' and n.created_at<clock_timestamp()-interval '5 minutes'))))
   and not exists(select 1 from contract_ops.resolutions a where a.kind='notice' and a.case_id=n.id and a.case_version=n.case_version))
 and not exists(select 1 from contract_ops.payment_incidents i where i.resolved_at is null
   and not exists(select 1 from contract_ops.resolutions a where a.kind='incident' and a.case_id=(i.livemode::text||':'||i.event_id) and a.case_version=i.first_seen_at));
$$;

create or replace function contract_ops.admin_cases(p_actor uuid,p_after_at timestamptz,p_after_kind text,p_after_id text)
returns table(kind text,id text,version timestamptz,created_at timestamptz,livemode boolean,
  state text,reference text,recipient text)
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or auth.uid() is distinct from p_actor or not public.is_admin() then
    raise exception 'administrator access required' using errcode='42501';end if;
 if not ((p_after_at is null and p_after_kind is null and p_after_id is null) or
    (p_after_at is not null and p_after_kind is not null and p_after_kind in ('notice','incident') and p_after_id is not null and length(p_after_id)<=160)) then
    raise exception 'invalid cursor' using errcode='22023';end if;
 return query
 with cases as (
  select 'notice'::text as kind,n.id,n.case_version as version,n.created_at,n.livemode,
     case when n.provider='sender' and n.provider_id is null then 'pending'::text else n.delivery end as state,n.session_id as reference,n.recipient
   from contract_ops.notices n where
     ((n.provider='sender' and n.provider_id is null and n.created_at<clock_timestamp()-interval '5 minutes')
        or (n.provider='sender' and n.kind='confirmation' and n.provider_id is not null
            and n.delivery in ('unconfirmed','delayed') and n.created_at<clock_timestamp()-interval '5 minutes')
        or (n.provider='resend_legacy' and n.kind='confirmation' and (n.delivery='failed' or
          (n.delivery<>'delivered' and n.created_at<clock_timestamp()-interval '5 minutes'))))
  union all
  select 'incident'::text,i.livemode::text||':'||i.event_id,i.first_seen_at,i.first_seen_at,i.livemode,'unverified_payment'::text,i.subscription_id,null::text
   from contract_ops.payment_incidents i where i.resolved_at is null
 )
 select c.kind,c.id,c.version,c.created_at,c.livemode,c.state,c.reference,c.recipient from cases c
 where not exists(select 1 from contract_ops.resolutions a where a.kind=c.kind and a.case_id=c.id and a.case_version=c.version)
   and (p_after_at is null or (c.created_at,c.kind,c.id)>(p_after_at,p_after_kind,p_after_id))
 order by c.created_at,c.kind,c.id limit 51;
end;$$;

-- Serialize deletion-confirmation requests per account before any email send.
CREATE OR REPLACE FUNCTION public.claim_account_deletion_email(
  p_user_id uuid,
  p_token_hash text,
  p_expires_at timestamptz
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  stamp timestamptz;
  ident uuid;
BEGIN
  IF current_user <> 'service_role' THEN
    RAISE EXCEPTION 'service role required' USING errcode='42501';
  END IF;

  IF p_user_id IS NULL OR p_token_hash IS NULL OR p_token_hash !~ '^[a-f0-9]{64}$' THEN
    RETURN jsonb_build_object('status','invalid');
  END IF;

  PERFORM pg_advisory_xact_lock(821464, hashtext(p_user_id::text));
  stamp := clock_timestamp();

  IF p_expires_at IS NULL OR p_expires_at <= stamp OR p_expires_at > stamp + interval '31 minutes' THEN
    RETURN jsonb_build_object('status','invalid');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.account_deletion_requests r
    WHERE r.user_id = p_user_id AND r.created_at > stamp - interval '60 minutes'
  ) THEN
    RETURN jsonb_build_object('status','recent');
  END IF;

  DELETE FROM public.account_deletion_requests WHERE user_id = p_user_id;
  INSERT INTO public.account_deletion_requests(user_id, token_hash, expires_at, created_at)
  VALUES (p_user_id, p_token_hash, p_expires_at, stamp)
  RETURNING id INTO ident;

  RETURN jsonb_build_object('status','created','id',ident);
END;
$$;

REVOKE ALL ON FUNCTION public.claim_account_deletion_email(uuid,text,timestamptz) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_account_deletion_email(uuid,text,timestamptz) TO service_role;