-- Review SQL: not a production migration. Run against disposable Postgres.
-- Both message types preserve exact text and provider request bytes.
create schema contract_ops;
revoke all on schema contract_ops from public,anon,authenticated;
grant usage on schema contract_ops to service_role;
create table contract_ops.notices (
 id text primary key check(id ~ '^[0-9a-f]{64}$'),
 attempt text not null check(attempt ~ '^[0-9a-f]{64}$'),
 livemode boolean not null,
 kind text not null check(kind in ('precontract','confirmation')),
 user_id uuid not null,
 customer_id text not null check(customer_id ~ '^cus_[A-Za-z0-9_]+$' and length(customer_id)<=150),
 session_id text check(session_id ~ '^cs_(test|live)_[A-Za-z0-9_]+$' and length(session_id)<=150),
 recipient text not null check(length(recipient) between 3 and 254 and recipient !~ '[[:space:][:cntrl:]]' and recipient ~ '^[^@]+@[^@]+$'),
 language text not null check(language in ('en','nl','fr','de')),
 revision text not null check(revision='2026-12-08'),
 packet_sha256 text not null check(packet_sha256 ~ '^[0-9a-f]{64}$'),
 message_body text not null check(octet_length(message_body) between 1 and 150000),
 created_at timestamptz not null default clock_timestamp(),
 first_attempt_at timestamptz,
 claim_at timestamptz,
 attempts integer not null default 0 check(attempts between 0 and 5),
 provider_id text unique check(provider_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
 accepted_at timestamptz,
 delivery text not null default 'unconfirmed' check(delivery in ('unconfirmed','delayed','delivered','failed')),
 delivery_changed_at timestamptz,
 case_version timestamptz generated always as (greatest(created_at,claim_at,accepted_at,delivery_changed_at)) stored,
 unique(livemode,attempt,kind),
 unique(livemode,session_id),
 check((kind='precontract' and session_id is null) or
       (kind='confirmation' and session_id is not null and
        ((livemode and session_id like 'cs_live_%') or (not livemode and session_id like 'cs_test_%')))),
 check((attempts=0 and first_attempt_at is null and claim_at is null) or
       (attempts>0 and first_attempt_at is not null and claim_at is not null and claim_at>=first_attempt_at)),
 check((provider_id is null and accepted_at is null and delivery='unconfirmed' and delivery_changed_at is null)
       or (provider_id is not null and accepted_at is not null and attempts>0 and
         ((delivery='unconfirmed' and delivery_changed_at is null) or
          (delivery<>'unconfirmed' and delivery_changed_at is not null))))
);
alter table contract_ops.notices enable row level security;
revoke all on contract_ops.notices from public,anon,authenticated,service_role;
grant select,insert on contract_ops.notices to service_role;
grant update(first_attempt_at,claim_at,attempts,provider_id,accepted_at,delivery,delivery_changed_at) on contract_ops.notices to service_role;
create index contract_notice_work on contract_ops.notices(kind,created_at) where provider_id is null;
create index contract_notice_recipient on contract_ops.notices(recipient,first_attempt_at);

-- Separate durable incident records cover failures BEFORE a confirmation row
-- exists. No webhook payload, email body, secret or card data is stored.
create table contract_ops.payment_incidents (
 livemode boolean not null,
 event_id text not null check(event_id ~ '^evt_[A-Za-z0-9_]+$' and length(event_id)<=150),
 customer_id text not null check(customer_id ~ '^cus_[A-Za-z0-9_]+$' and length(customer_id)<=150),
 subscription_id text not null check(subscription_id ~ '^sub_[A-Za-z0-9_]+$' and length(subscription_id)<=150),
 first_seen_at timestamptz not null default clock_timestamp(),
 resolved_at timestamptz check(resolved_at>=first_seen_at),
 primary key(livemode,event_id)
);
alter table contract_ops.payment_incidents enable row level security;
revoke all on contract_ops.payment_incidents from public,anon,authenticated,service_role;
grant select,insert on contract_ops.payment_incidents to service_role;
grant update(resolved_at) on contract_ops.payment_incidents to service_role;
create index contract_payment_incidents_open on contract_ops.payment_incidents(first_seen_at) where resolved_at is null;

-- An operator's manual follow-up is separate from signed provider evidence.
-- New delivery state after follow-up creates a new version/case.
create table contract_ops.resolutions (
 kind text not null check(kind in ('notice','incident')),
 case_id text not null check(length(case_id) between 1 and 160 and case_id ~ '^[A-Za-z0-9_:-]+$'),
 case_version timestamptz not null,
 actor_id uuid not null,
 resolved_at timestamptz not null default clock_timestamp() check(resolved_at>=case_version),
 evidence_reference text not null check(length(evidence_reference) between 3 and 120 and evidence_reference ~ '^[A-Za-z0-9_./:-]+$'),
 primary key(kind,case_id,case_version)
);
alter table contract_ops.resolutions enable row level security;
revoke all on contract_ops.resolutions from public,anon,authenticated,service_role;
grant select on contract_ops.resolutions to service_role;

create function public.record_contract_payment_incident(p_livemode boolean,p_event text,p_customer text,p_subscription text,p_resolved boolean)
returns boolean language plpgsql security invoker set search_path='' as $$
declare r contract_ops.payment_incidents%rowtype;
begin
 if current_user<>'service_role' then raise exception 'service role required' using errcode='42501';end if;
 if p_livemode is null or p_event is null or p_event !~ '^evt_[A-Za-z0-9_]+$' or length(p_event)>150
   or p_customer is null or p_customer !~ '^cus_[A-Za-z0-9_]+$' or length(p_customer)>150
   or p_subscription is null or p_subscription !~ '^sub_[A-Za-z0-9_]+$' or length(p_subscription)>150 or p_resolved is null then return false;end if;
 if not p_resolved then
   insert into contract_ops.payment_incidents(livemode,event_id,customer_id,subscription_id)
   values(p_livemode,p_event,p_customer,p_subscription) on conflict do nothing;
 end if;
 select * into r from contract_ops.payment_incidents i where i.livemode=p_livemode and i.event_id=p_event for update;
 if not found then return p_resolved;end if;
 if r.customer_id is distinct from p_customer or r.subscription_id is distinct from p_subscription then return false;end if;
 if p_resolved and r.resolved_at is null then
   update contract_ops.payment_incidents set resolved_at=clock_timestamp() where livemode=p_livemode and event_id=p_event;
 end if;
 return true;
end;$$;
revoke all on function public.record_contract_payment_incident(boolean,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.record_contract_payment_incident(boolean,text,text,text,boolean) to service_role;
-- Deliberately no FK cascade on user deletion: retention and deletion of this
-- evidence need a separate approved, purpose-limited operator policy.
-- Only verified server code may call this, never browser-supplied identity.
create function public.stage_contract_notice(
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
 frozen:=jsonb_build_object('from','Swatchwell <swatchwell@veyca.dev>','to',jsonb_build_array(p_recipient),'subject',p_subject,'text',p_text)::text;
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

create function public.claim_contract_notice(p_id text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r contract_ops.notices%rowtype; stamp timestamptz;
begin
 if current_user<>'service_role' then raise exception 'service role required' using errcode='42501';end if;
 -- Global bounded reservation. No provider request is made under a DB lock.
 perform pg_advisory_xact_lock(821463,31);
 stamp:=clock_timestamp();
 select * into r from contract_ops.notices where id=p_id for update;
 if not found then return jsonb_build_object('status','missing');end if;
 if r.provider_id is not null then return jsonb_build_object('status','accepted','delivery',r.delivery);end if;
 if exists(select 1 from contract_ops.resolutions a where a.kind='notice' and a.case_id=r.id and a.case_version=r.case_version) then return jsonb_build_object('status','pending');end if;
 if r.attempts>=5 or r.claim_at>stamp-interval '60 seconds' or r.first_attempt_at<stamp-interval '23 hours' then
   return jsonb_build_object('status','pending');end if;
 -- Do not start a new automatic send to an address with a known failure in
 -- this attempt; manual remediation is required. Existing paid access is not touched.
 if exists(select 1 from contract_ops.notices n where n.attempt=r.attempt and n.livemode=r.livemode and n.recipient=r.recipient and n.delivery='failed') then
   return jsonb_build_object('status','pending');end if;
 -- Count distinct messages, not retries; reserve half the initial daily
 -- budget for contract confirmations. Never claim these limits are total
 -- account-wide Resend quotas. Independent alerts must cover pending jobs.
 if r.first_attempt_at is null and (
   (select count(*) from contract_ops.notices n where n.first_attempt_at>=stamp-interval '24 hours')>=20
   or (r.kind='precontract' and (select count(*) from contract_ops.notices n where n.kind='precontract' and n.first_attempt_at>=stamp-interval '24 hours')>=10)
   or (select count(*) from contract_ops.notices n where lower(n.recipient)=lower(r.recipient) and n.first_attempt_at>=stamp-interval '24 hours')>=6) then
   return jsonb_build_object('status','pending');end if;
 update contract_ops.notices set claim_at=stamp,first_attempt_at=coalesce(first_attempt_at,stamp),attempts=attempts+1 where id=r.id;
 return jsonb_build_object('status','claimed','claim',stamp,'recipient',r.recipient,'body',r.message_body);
end;$$;

create function public.finish_contract_notice(p_id text,p_claim timestamptz,p_provider_id text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if current_user<>'service_role' then raise exception 'service role required' using errcode='42501';end if;
 if p_provider_id is null or p_provider_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false;end if;
 update contract_ops.notices set provider_id=p_provider_id,accepted_at=clock_timestamp()
 where id=p_id and claim_at=p_claim and provider_id is null;
 return found;
end;$$;

create function public.record_contract_delivery(p_provider_id text,p_email text,p_sender text,p_subject text,p_event text) returns text language plpgsql security invoker set search_path='' as $$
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
      and n.message_body::jsonb->>'subject'=p_subject and n.first_attempt_at>clock_timestamp()-interval '23 hours') then return 'retry';end if;
   return 'ignored';
 end if;
 if lower(r.recipient) is distinct from lower(p_email) or r.message_body::jsonb->>'subject' is distinct from p_subject then return 'ignored';end if;
 next_state:=case p_event when 'email.delivery_delayed' then 'delayed' when 'email.delivered' then 'delivered' else 'failed' end;
 if array_position(array['unconfirmed','delayed','delivered','failed'],next_state)>array_position(array['unconfirmed','delayed','delivered','failed'],r.delivery) then
   update contract_ops.notices set delivery=next_state,delivery_changed_at=clock_timestamp() where id=r.id;
 end if;
 return 'recorded';
end;$$;
revoke all on function public.stage_contract_notice(text,boolean,text,uuid,text,text,text,text,text,text,text,text) from public,anon,authenticated;
revoke all on function public.claim_contract_notice(text) from public,anon,authenticated;
revoke all on function public.finish_contract_notice(text,timestamptz,text) from public,anon,authenticated;
revoke all on function public.record_contract_delivery(text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.stage_contract_notice(text,boolean,text,uuid,text,text,text,text,text,text,text,text) to service_role;
grant execute on function public.claim_contract_notice(text) to service_role;
grant execute on function public.finish_contract_notice(text,timestamptz,text) to service_role;
grant execute on function public.record_contract_delivery(text,text,text,text,text) to service_role;

-- Read only the exact frozen attempt from trusted server code. A completed
-- payment may arrive after an account has been deleted, so the existing frozen
-- tuple remains authoritative for confirmation evidence.
create function public.read_contract_packet(p_attempt text,p_livemode boolean,p_user uuid,p_customer text)
returns jsonb language sql security invoker set search_path='' as $$
 select jsonb_build_object('attempt',n.attempt,'livemode',n.livemode,'user_id',n.user_id,'customer_id',n.customer_id,
   'recipient',n.recipient,'language',n.language,'revision',n.revision,'packet_sha256',n.packet_sha256,
   'text',n.message_body::jsonb->>'text','delivery',n.delivery)
 from contract_ops.notices n where current_user='service_role' and n.kind='precontract'
   and n.attempt=p_attempt and n.livemode=p_livemode and n.user_id=p_user and n.customer_id=p_customer;
$$;
revoke all on function public.read_contract_packet(text,boolean,uuid,text) from public,anon,authenticated;
grant execute on function public.read_contract_packet(text,boolean,uuid,text) to service_role;
-- Candidate retry/health APIs. No scheduler is installed by this review SQL.
-- Confirmation work takes priority over abandoned pre-purchase attempts.
create function public.list_contract_notice_candidates()
returns table(id text) language sql security invoker set search_path='' as $$
 select n.id from contract_ops.notices n where current_user='service_role' and n.kind='confirmation'
   and n.provider_id is null and n.attempts<5 and (n.claim_at is null or n.claim_at<=clock_timestamp()-interval '60 seconds')
   and (n.first_attempt_at is null or n.first_attempt_at>=clock_timestamp()-interval '23 hours')
   and not exists(select 1 from contract_ops.notices f where f.attempt=n.attempt and f.livemode=n.livemode and f.delivery='failed')
   and not exists(select 1 from contract_ops.resolutions a where a.kind='notice' and a.case_id=n.id and a.case_version=n.case_version)
 order by n.claim_at nulls first,n.created_at,n.id limit 10;
$$;
revoke all on function public.list_contract_notice_candidates() from public,anon,authenticated;
grant execute on function public.list_contract_notice_candidates() to service_role;
create function public.contract_notice_health() returns boolean language sql security invoker set search_path='' as $$
 select current_user='service_role' and not exists(select 1 from contract_ops.notices n
   where n.kind='confirmation' and (n.delivery='failed' or
     (n.delivery<>'delivered' and n.created_at<clock_timestamp()-interval '5 minutes'))
   and not exists(select 1 from contract_ops.resolutions a where a.kind='notice' and a.case_id=n.id and a.case_version=n.case_version))
 and not exists(select 1 from contract_ops.payment_incidents i where i.resolved_at is null
   and not exists(select 1 from contract_ops.resolutions a where a.kind='incident' and a.case_id=(i.livemode::text||':'||i.event_id) and a.case_version=i.first_seen_at));
$$;
revoke all on function public.contract_notice_health() from public,anon,authenticated;
grant execute on function public.contract_notice_health() to service_role;

-- Private guarded admin functions. The public wrappers are SECURITY INVOKER.
-- Authenticated users get schema USAGE and EXECUTE on these two narrow
-- functions only; RLS plus zero table privileges still deny direct data access.
grant usage on schema contract_ops to authenticated;
create function contract_ops.admin_cases(p_actor uuid,p_after_at timestamptz,p_after_kind text,p_after_id text)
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
  select 'notice'::text as kind,n.id,n.case_version as version,n.created_at,n.livemode,n.delivery as state,n.session_id as reference,n.recipient
   from contract_ops.notices n where n.kind='confirmation'
    and (n.delivery='failed' or (n.delivery<>'delivered' and n.created_at<clock_timestamp()-interval '5 minutes'))
  union all
  select 'incident'::text,i.livemode::text||':'||i.event_id,i.first_seen_at,i.first_seen_at,i.livemode,'unverified_payment'::text,i.subscription_id,null::text
   from contract_ops.payment_incidents i where i.resolved_at is null
 )
 select c.kind,c.id,c.version,c.created_at,c.livemode,c.state,c.reference,c.recipient from cases c
 where not exists(select 1 from contract_ops.resolutions a where a.kind=c.kind and a.case_id=c.id and a.case_version=c.version)
   and (p_after_at is null or (c.created_at,c.kind,c.id)>(p_after_at,p_after_kind,p_after_id))
 order by c.created_at,c.kind,c.id limit 51;
end;$$;
revoke all on function contract_ops.admin_cases(uuid,timestamptz,text,text) from public,anon,authenticated,service_role;
grant execute on function contract_ops.admin_cases(uuid,timestamptz,text,text) to authenticated;
create function public.admin_contract_cases(p_actor uuid,p_after_at timestamptz default null,p_after_kind text default null,p_after_id text default null)
returns table(kind text,id text,version timestamptz,created_at timestamptz,livemode boolean,state text,reference text,recipient text)
language sql security invoker set search_path='' as $$
 select * from contract_ops.admin_cases(p_actor,p_after_at,p_after_kind,p_after_id);
$$;
revoke all on function public.admin_contract_cases(uuid,timestamptz,text,text) from public,anon,authenticated,service_role;
grant execute on function public.admin_contract_cases(uuid,timestamptz,text,text) to authenticated;

create function contract_ops.admin_resolve_case(p_actor uuid,p_kind text,p_id text,p_version timestamptz,p_reference text,p_confirmed boolean)
returns text language plpgsql security definer set search_path='' as $$
declare n contract_ops.notices%rowtype; i contract_ops.payment_incidents%rowtype;
begin
 if auth.uid() is null or auth.uid() is distinct from p_actor or not public.is_admin() then
    raise exception 'administrator access required' using errcode='42501';end if;
 if p_kind is null or p_kind not in ('notice','incident') or p_id is null or length(p_id)>160 or p_version is null or p_confirmed is distinct from true
    or p_reference is null or length(p_reference) not between 3 and 120 or p_reference !~ '^[A-Za-z0-9_./:-]+$' then
    raise exception 'explicit resolution and evidence reference required' using errcode='22023';end if;
 if p_kind='notice' then
   select * into n from contract_ops.notices x where x.id=p_id for update;
   if not found or n.kind<>'confirmation' or n.case_version is distinct from p_version or n.delivery='delivered'
      or (n.delivery<>'failed' and n.created_at>=clock_timestamp()-interval '5 minutes')
      or (n.provider_id is null and n.claim_at>clock_timestamp()-interval '60 seconds') then return 'conflict';end if;
 else
   select * into i from contract_ops.payment_incidents x where (x.livemode::text||':'||x.event_id)=p_id for update;
   if not found or i.resolved_at is not null or i.first_seen_at is distinct from p_version then return 'conflict';end if;
 end if;
 -- Check current verified-email admin privileges again after locking the case.
 if not public.is_admin() then raise exception 'administrator access required' using errcode='42501';end if;
 insert into contract_ops.resolutions(kind,case_id,case_version,actor_id,evidence_reference)
 values(p_kind,p_id,p_version,p_actor,p_reference) on conflict do nothing;
 if not found then return 'conflict';end if;
 return 'updated';
end;$$;
revoke all on function contract_ops.admin_resolve_case(uuid,text,text,timestamptz,text,boolean) from public,anon,authenticated,service_role;
grant execute on function contract_ops.admin_resolve_case(uuid,text,text,timestamptz,text,boolean) to authenticated;
create function public.admin_resolve_contract_case(p_actor uuid,p_kind text,p_id text,p_version timestamptz,p_reference text,p_confirmed boolean)
returns text language sql security invoker set search_path='' as $$
 select contract_ops.admin_resolve_case(p_actor,p_kind,p_id,p_version,p_reference,p_confirmed);
$$;
revoke all on function public.admin_resolve_contract_case(uuid,text,text,timestamptz,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.admin_resolve_contract_case(uuid,text,text,timestamptz,text,boolean) to authenticated;
