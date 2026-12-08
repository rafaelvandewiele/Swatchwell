-- REVIEW SQL ONLY. Generate a timestamped migration after isolated validation.
-- No public table access. A submission does not cancel an account or issue a refund.
create table public.withdrawal_requests (
  id uuid primary key,
  submitted_at timestamptz not null default clock_timestamp(),
  language text not null check(language in ('en','nl','fr','de')),
  consumer_name text not null check(length(consumer_name) between 1 and 120),
  contract_reference text not null check(length(contract_reference) between 2 and 200),
  acknowledgement_email text not null check(length(acknowledgement_email) between 3 and 254),
  receipt_status text not null default 'pending' check(receipt_status in ('pending','accepted')),
  receipt_claimed_at timestamptz,
  first_receipt_attempt_at timestamptz,
  receipt_attempts integer not null default 0 check(receipt_attempts between 0 and 5),
  receipt_provider_id text,
  -- Exact provider request bytes, frozen by the first successful lease.
  -- Keep this snapshot with the declaration; never regenerate it on retry.
  receipt_body text check(receipt_body is null or octet_length(receipt_body)<=8192),
  review_status text not null default 'pending' check(review_status in ('pending','reviewed','resolved')),
  reviewed_at timestamptz
);
alter table public.withdrawal_requests enable row level security;
revoke all on public.withdrawal_requests from public, anon, authenticated;
grant select,insert,update on public.withdrawal_requests to service_role;
create index withdrawal_receipt_email_idx on public.withdrawal_requests(acknowledgement_email,receipt_claimed_at);
create index withdrawal_receipt_claimed_idx on public.withdrawal_requests(receipt_claimed_at);
create index withdrawal_intake_time_idx on public.withdrawal_requests(submitted_at);
create index withdrawal_intake_email_time_idx on public.withdrawal_requests(acknowledgement_email,submitted_at);
create index withdrawal_pending_review_idx on public.withdrawal_requests(submitted_at) where review_status='pending';

-- The UUID is a client-generated idempotency key, not an account credential.
-- A collision with different fields never reveals the original declaration.
create function public.record_withdrawal_request(p_id uuid,p_language text,p_name text,p_contract text,p_email text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare row_record public.withdrawal_requests%rowtype; stamp timestamptz;
begin
  if current_user<>'service_role' then raise exception 'service role required' using errcode='42501';end if;
  -- Serialize admission, not receipt delivery. Exact replay consumes no new slot.
  perform pg_advisory_xact_lock(821463,2);
  select * into row_record from public.withdrawal_requests where id=p_id;
  if not found then
    stamp:=clock_timestamp();
    if (select count(*) from public.withdrawal_requests where submitted_at>stamp-interval '1 minute')>=60
      or (select count(*) from public.withdrawal_requests where submitted_at>stamp-interval '1 hour')>=300
      or (select count(*) from public.withdrawal_requests where acknowledgement_email=p_email and submitted_at>stamp-interval '1 hour')>=10 then
      return jsonb_build_object('status','rate_limited');
    end if;
    insert into public.withdrawal_requests(id,language,consumer_name,contract_reference,acknowledgement_email,submitted_at)
    values(p_id,p_language,p_name,p_contract,p_email,stamp) returning * into row_record;
  end if;
  if row_record.id is null or row_record.language is distinct from p_language or row_record.consumer_name is distinct from p_name
    or row_record.contract_reference is distinct from p_contract or row_record.acknowledgement_email is distinct from p_email then
    return jsonb_build_object('status','conflict');
  end if;
  return jsonb_build_object('status','recorded','id',row_record.id,'submitted_at',row_record.submitted_at,'receipt_status',row_record.receipt_status);
end;$$;
revoke all on function public.record_withdrawal_request(uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.record_withdrawal_request(uuid,text,text,text,text) to service_role;

-- Serialize email-slot allocation across all requests. Submission is recorded
-- even if the bounded acknowledgement budget is exhausted. Pending receipts
-- must be monitored and promptly handled by the operator.
create function public.claim_withdrawal_receipt(p_id uuid,p_language text,p_name text,p_contract text,p_email text,p_receipt_body text)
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
  -- Resend idempotency expires after 24 hours; do not retry an uncertain
  -- provider call beyond a conservative 23-hour window automatically.
  if r.receipt_attempts>=5 or r.receipt_claimed_at>stamp-interval '60 seconds'
     or r.first_receipt_attempt_at<stamp-interval '23 hours' then return jsonb_build_object('status','pending');end if;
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
      or proposed->>'from' is distinct from 'Swatchwell <swatchwell@veyca.dev>'
      or proposed->'to' is distinct from jsonb_build_array(r.acknowledgement_email)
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
revoke all on function public.claim_withdrawal_receipt(uuid,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.claim_withdrawal_receipt(uuid,text,text,text,text,text) to service_role;

create function public.finish_withdrawal_receipt(p_id uuid,p_claim timestamptz,p_provider_id text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  if current_user<>'service_role' then raise exception 'service role required' using errcode='42501';end if;
  if p_provider_id is null or length(p_provider_id)>150 or length(p_provider_id)<1 then return false;end if;
  update public.withdrawal_requests set receipt_status='accepted',receipt_provider_id=p_provider_id
  where id=p_id and receipt_claimed_at=p_claim and receipt_status='pending';
  return found;
end;$$;
revoke all on function public.finish_withdrawal_receipt(uuid,timestamptz,text) from public,anon,authenticated;
grant execute on function public.finish_withdrawal_receipt(uuid,timestamptz,text) to service_role;

-- These internal RPCs use server time and return only bounded work or counts.
create function public.list_withdrawal_receipt_candidates()
returns setof public.withdrawal_requests language sql security invoker set search_path='' as $$
  select r.* from public.withdrawal_requests r
  where current_user='service_role' and r.receipt_status='pending'
    and r.receipt_attempts<5
    and (r.receipt_claimed_at is null or r.receipt_claimed_at<=clock_timestamp()-interval '60 seconds')
    and (r.first_receipt_attempt_at is null or r.first_receipt_attempt_at>=clock_timestamp()-interval '23 hours')
    and (select count(*) from public.withdrawal_requests other where other.acknowledgement_email=r.acknowledgement_email and other.id<>r.id and other.receipt_claimed_at>clock_timestamp()-interval '24 hours')<3
    and (select count(*) from public.withdrawal_requests other where other.id<>r.id and other.receipt_claimed_at>clock_timestamp()-interval '24 hours')<30
  order by r.receipt_claimed_at nulls first,r.submitted_at,r.id limit 10;
$$;
revoke all on function public.list_withdrawal_receipt_candidates() from public,anon,authenticated;
grant execute on function public.list_withdrawal_receipt_candidates() to service_role;
create function public.withdrawal_queue_health()
returns jsonb language sql security invoker set search_path='' as $$
  select jsonb_build_object(
    'pending_receipts',count(*) filter(where receipt_status='pending'),
    'overdue_receipts',count(*) filter(where receipt_status='pending' and submitted_at<clock_timestamp()-interval '5 minutes'),
    'pending_review',count(*) filter(where review_status='pending'),
    'oldest_pending_receipt',min(submitted_at) filter(where receipt_status='pending')
  ) from public.withdrawal_requests where current_user='service_role';
$$;
revoke all on function public.withdrawal_queue_health() from public,anon,authenticated;
grant execute on function public.withdrawal_queue_health() to service_role;
