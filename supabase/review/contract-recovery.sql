-- REVIEW ONLY. Disposable stack before generating an actual migration.
-- Must precede the first activation of contract-aware Checkout. If any such
-- Checkout has already been attempted, stop and backfill the immutable binding
-- from verified provider history; do not infer an unused Stripe idempotency key.
-- One root per stable Stripe key; replacement notices never change that key.
create table contract_ops.checkout_recoveries (
 livemode boolean not null,
 root_attempt text not null check(root_attempt ~ '^[0-9a-f]{64}$'),
 generation integer not null check(generation between 1 and 2),
 previous_notice_id text not null references contract_ops.notices(id),
 previous_version timestamptz not null,
 attempt text not null check(attempt ~ '^[0-9a-f]{64}$' and attempt<>root_attempt),
 user_id uuid not null,
 customer_id text not null check(customer_id ~ '^cus_[A-Za-z0-9_]+$' and length(customer_id)<=150),
 recipient text not null check(length(recipient) between 3 and 254 and recipient !~ '[[:space:][:cntrl:]]' and recipient ~ '^[^@]+@[^@]+$'),
 language text not null check(language in ('en','nl','fr','de')),
 packet_sha256 text not null check(packet_sha256 ~ '^[0-9a-f]{64}$'),
 reason text not null check(reason in ('delivery_repaired','packet_changed')),
 actor_id uuid not null,
 evidence_reference text not null check(evidence_reference ~ '^[A-Za-z0-9_./:-]{3,120}$'),
 created_at timestamptz not null default clock_timestamp(),
 primary key(livemode,root_attempt,generation),
 unique(livemode,attempt), unique(previous_notice_id,previous_version)
);
alter table contract_ops.checkout_recoveries enable row level security;
revoke all on contract_ops.checkout_recoveries from public,anon,authenticated,service_role;
grant select on contract_ops.checkout_recoveries to service_role;

-- Fence BEFORE the first possible external Checkout POST. An unknown provider
-- outcome cannot be interpreted as permission to change metadata or form bytes.
create table contract_ops.checkout_bindings (
 livemode boolean not null,
 root_attempt text not null check(root_attempt ~ '^[0-9a-f]{64}$'),
 attempt text not null check(attempt ~ '^[0-9a-f]{64}$'),
 notice_id text not null references contract_ops.notices(id),
 user_id uuid not null,
 customer_id text not null,
 form_sha256 text not null check(form_sha256 ~ '^[0-9a-f]{64}$'),
 created_at timestamptz not null default clock_timestamp(),
 primary key(livemode,root_attempt), unique(livemode,attempt), unique(notice_id)
);
alter table contract_ops.checkout_bindings enable row level security;
revoke all on contract_ops.checkout_bindings from public,anon,authenticated,service_role;
grant select,insert on contract_ops.checkout_bindings to service_role;

-- Only trusted server code with a current exact billing lease may select an
-- attempt, and only AFTER independently verifying complete Stripe customer,
-- session and subscription history. Never expose this as a client action.
create function public.select_contract_checkout_attempt(
 p_root text,p_livemode boolean,p_user uuid,p_customer text,p_lease uuid,
 p_recipient text,p_language text,p_digest text
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r contract_ops.checkout_recoveries%rowtype; b contract_ops.checkout_bindings%rowtype;
begin
 if current_user<>'service_role' then raise exception 'service role required' using errcode='42501';end if;
 if p_root is null or p_root !~ '^[0-9a-f]{64}$' or p_livemode is null or p_user is null or p_customer is null
   or p_lease is null or p_recipient is null or length(p_recipient) not between 3 and 254
   or p_recipient ~ '[[:space:][:cntrl:]]' or p_recipient !~ '^[^@]+@[^@]+$'
   or p_language is null or p_language not in ('en','nl','fr','de')
   or p_digest is null or p_digest !~ '^[0-9a-f]{64}$' then return jsonb_build_object('status','invalid');end if;
 -- Same lock order as billing operations and operator approval: profile, root.
 perform 1 from public.profiles where id=p_user for update;
 if not found or not exists(select 1 from public.billing_operation_leases l where l.user_id=p_user and l.kind='checkout'
   and l.lease_id=p_lease and l.lease_until>clock_timestamp())
   or not exists(select 1 from public.billing_customers c where c.user_id=p_user and c.stripe_customer_id=p_customer)
   then return jsonb_build_object('status','conflict');end if;
 perform pg_advisory_xact_lock(hashtextextended('swatchwell-contract-root:'||p_livemode::text||':'||p_root,0));
 if exists(select 1 from contract_ops.checkout_recoveries x where x.livemode=p_livemode and x.attempt=p_root) then return jsonb_build_object('status','conflict');end if;
 select * into r from contract_ops.checkout_recoveries x where x.livemode=p_livemode and x.root_attempt=p_root
   order by generation desc limit 1;
 if found and (r.user_id is distinct from p_user or r.customer_id is distinct from p_customer
   or r.recipient is distinct from p_recipient or r.language is distinct from p_language
   or r.packet_sha256 is distinct from p_digest) then return jsonb_build_object('status','recovery_required');end if;
 select * into b from contract_ops.checkout_bindings x where x.livemode=p_livemode and x.root_attempt=p_root;
 if found and (b.user_id is distinct from p_user or b.customer_id is distinct from p_customer
   or b.attempt is distinct from coalesce(r.attempt,p_root)) then return jsonb_build_object('status','conflict');end if;
 return jsonb_build_object('status','selected','attempt',coalesce(r.attempt,p_root));
end;$$;
revoke all on function public.select_contract_checkout_attempt(text,boolean,uuid,text,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.select_contract_checkout_attempt(text,boolean,uuid,text,uuid,text,text,text) to service_role;

-- Append-only authenticated operator authorization, not a payment or send.
-- The operator verifies the recipient repair or changed packet using restricted
-- evidence. Activation still requires a new server-side complete Stripe history
-- and a valid account lease. No browser assertion of provider state is trusted.
create function contract_ops.approve_checkout_recovery(
 p_actor uuid,p_root text,p_livemode boolean,p_previous_notice text,p_previous_version timestamptz,
 p_recipient text,p_language text,p_digest text,p_reason text,p_evidence text,p_confirmed boolean
) returns text language plpgsql security definer set search_path='' as $$
declare n contract_ops.notices%rowtype; r contract_ops.checkout_recoveries%rowtype;
 gen integer; next_attempt text;
begin
 if auth.uid() is null or auth.uid() is distinct from p_actor or not public.is_admin()
   then raise exception 'administrator access required' using errcode='42501';end if;
 if p_confirmed is distinct from true or p_root is null or p_root !~ '^[0-9a-f]{64}$' or p_livemode is null
   or p_previous_notice is null or p_previous_notice !~ '^[0-9a-f]{64}$' or p_previous_version is null
   or p_recipient is null or length(p_recipient) not between 3 and 254 or p_recipient ~ '[[:space:][:cntrl:]]'
   or p_recipient !~ '^[^@]+@[^@]+$' or p_language is null or p_language not in ('en','nl','fr','de')
   or p_digest is null or p_digest !~ '^[0-9a-f]{64}$' or p_reason is null or p_reason not in ('delivery_repaired','packet_changed')
   or p_evidence is null or p_evidence !~ '^[A-Za-z0-9_./:-]{3,120}$'
   then raise exception 'explicit recovery evidence required' using errcode='22023';end if;
 -- Read the immutable owner first, then serialize with the same profile/root
 -- lock as the trusted server path. Never acquire a notice before that lock.
 select * into n from contract_ops.notices where id=p_previous_notice and livemode=p_livemode and kind='precontract';
 if not found then return 'conflict';end if;
 perform 1 from public.profiles where id=n.user_id for update;
 if not found then return 'conflict';end if;
 perform pg_advisory_xact_lock(hashtextextended('swatchwell-contract-root:'||p_livemode::text||':'||p_root,0));
 if exists(select 1 from public.billing_operation_leases l where l.user_id=n.user_id
      and (l.kind='deletion' or l.lease_until>clock_timestamp()))
   or not exists(select 1 from public.billing_customers c where c.user_id=n.user_id and c.stripe_customer_id=n.customer_id)
   or exists(select 1 from contract_ops.checkout_bindings b where b.livemode=p_livemode and (b.root_attempt=p_root or b.attempt=n.attempt))
   or exists(select 1 from contract_ops.checkout_recoveries x where x.livemode=p_livemode and x.attempt=p_root)
   then return 'conflict';end if;
 select * into r from contract_ops.checkout_recoveries x where x.livemode=p_livemode and x.root_attempt=p_root
   order by generation desc limit 1;
 gen:=coalesce(r.generation,0)+1;
 -- A stale approval cannot supersede a later notice. Two replacements maximum.
 if gen>2 or n.attempt is distinct from coalesce(r.attempt,p_root)
   or (r.generation is not null and (r.user_id is distinct from n.user_id or r.customer_id is distinct from n.customer_id))
   then return 'conflict';end if;
 select * into n from contract_ops.notices where id=p_previous_notice for update;
 if not found or n.case_version is distinct from p_previous_version
   or exists(select 1 from contract_ops.notices c where c.livemode=p_livemode and c.attempt=n.attempt and c.kind='confirmation')
   or (n.provider_id is null and n.claim_at>clock_timestamp()-interval '60 seconds') then return 'conflict';end if;
 -- Failed or uncertain stale delivery needs explicit independent repair.
 -- Changing language or packet alone must not bypass a bounce or pending send.
 if p_reason='delivery_repaired' then
   if not (n.delivery='failed' or (n.delivery<>'delivered' and
      ((n.provider_id is null and n.attempts=5 and n.claim_at<=clock_timestamp()-interval '60 seconds') or (n.first_attempt_at is not null and n.first_attempt_at<=clock_timestamp()-interval '23 hours'))))
     then return 'conflict';end if;
 else
   if not (n.delivery='delivered' or n.attempts=0)
     or (n.recipient=p_recipient and n.language=p_language and n.packet_sha256=p_digest)
     then return 'conflict';end if;
 end if;
 if not public.is_admin() then raise exception 'administrator access required' using errcode='42501';end if;
 next_attempt:=encode(sha256(convert_to('swatchwell-contract-recovery-v1:'||p_livemode::text||':'||p_root||':'||gen::text,'UTF8')),'hex');
 insert into contract_ops.checkout_recoveries(livemode,root_attempt,generation,previous_notice_id,previous_version,attempt,
   user_id,customer_id,recipient,language,packet_sha256,reason,actor_id,evidence_reference)
 values(p_livemode,p_root,gen,p_previous_notice,p_previous_version,next_attempt,n.user_id,n.customer_id,p_recipient,p_language,p_digest,p_reason,p_actor,p_evidence)
 on conflict do nothing;
 if not found then return 'conflict';end if;
 return 'approved';
end;$$;
revoke all on function contract_ops.approve_checkout_recovery(uuid,text,boolean,text,timestamptz,text,text,text,text,text,boolean) from public,anon,authenticated,service_role;
grant execute on function contract_ops.approve_checkout_recovery(uuid,text,boolean,text,timestamptz,text,text,text,text,text,boolean) to authenticated;
create function public.approve_checkout_recovery(
 p_actor uuid,p_root text,p_livemode boolean,p_previous_notice text,p_previous_version timestamptz,
 p_recipient text,p_language text,p_digest text,p_reason text,p_evidence text,p_confirmed boolean
) returns text language sql security invoker set search_path='' as $$
 select contract_ops.approve_checkout_recovery(p_actor,p_root,p_livemode,p_previous_notice,p_previous_version,
   p_recipient,p_language,p_digest,p_reason,p_evidence,p_confirmed);
$$;
revoke all on function public.approve_checkout_recovery(uuid,text,boolean,text,timestamptz,text,text,text,text,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.approve_checkout_recovery(uuid,text,boolean,text,timestamptz,text,text,text,text,text,boolean) to authenticated;

-- The trusted checkout handler must hash the exact final URLSearchParams
-- serialization and call this immediately before POST using the original root
-- Stripe idempotency key. A repeat is allowed only with identical request bytes.
create function public.reserve_contract_checkout_binding(
 p_root text,p_livemode boolean,p_user uuid,p_customer text,p_lease uuid,p_attempt text,
 p_recipient text,p_language text,p_digest text,p_form_sha256 text
) returns text language plpgsql security invoker set search_path='' as $$
declare selected jsonb; n contract_ops.notices%rowtype; b contract_ops.checkout_bindings%rowtype;
begin
 if current_user<>'service_role' then raise exception 'service role required' using errcode='42501';end if;
 if p_attempt is null or p_attempt !~ '^[0-9a-f]{64}$' or p_form_sha256 is null or p_form_sha256 !~ '^[0-9a-f]{64}$' then return 'conflict';end if;
 selected:=public.select_contract_checkout_attempt(p_root,p_livemode,p_user,p_customer,p_lease,p_recipient,p_language,p_digest);
 if selected->>'status' is distinct from 'selected' or selected->>'attempt' is distinct from p_attempt then return 'conflict';end if;
 select * into n from contract_ops.notices x where x.livemode=p_livemode and x.attempt=p_attempt and x.kind='precontract' for update;
 if not found or n.user_id is distinct from p_user or n.customer_id is distinct from p_customer
   or n.recipient is distinct from p_recipient or n.language is distinct from p_language or n.packet_sha256 is distinct from p_digest
   or n.delivery is distinct from 'delivered' then return 'conflict';end if;
 insert into contract_ops.checkout_bindings(livemode,root_attempt,attempt,notice_id,user_id,customer_id,form_sha256)
 values(p_livemode,p_root,p_attempt,n.id,p_user,p_customer,p_form_sha256) on conflict do nothing;
 select * into b from contract_ops.checkout_bindings x where x.livemode=p_livemode and x.root_attempt=p_root;
 if not found or b.attempt is distinct from p_attempt or b.notice_id is distinct from n.id
   or b.user_id is distinct from p_user or b.customer_id is distinct from p_customer
   or b.form_sha256 is distinct from p_form_sha256 then return 'conflict';end if;
 return 'reserved';
end;$$;
revoke all on function public.reserve_contract_checkout_binding(text,boolean,uuid,text,uuid,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.reserve_contract_checkout_binding(text,boolean,uuid,text,uuid,text,text,text,text,text) to service_role;

-- Distinguish pending delivery from a terminal retry window; no recipient,
-- provider message ID or frozen body is returned by this status function.
create function public.contract_precheckout_state(
 p_root text,p_livemode boolean,p_user uuid,p_customer text,p_lease uuid,p_attempt text,
 p_recipient text,p_language text,p_digest text
) returns text language plpgsql security invoker set search_path='' as $$
declare selected jsonb; n contract_ops.notices%rowtype;
begin
 if current_user<>'service_role' then raise exception 'service role required' using errcode='42501';end if;
 selected:=public.select_contract_checkout_attempt(p_root,p_livemode,p_user,p_customer,p_lease,p_recipient,p_language,p_digest);
 if selected->>'status' is distinct from 'selected' or selected->>'attempt' is distinct from p_attempt then return 'unverified';end if;
 select * into n from contract_ops.notices x where x.livemode=p_livemode and x.attempt=p_attempt and x.kind='precontract';
 if not found or n.user_id is distinct from p_user or n.customer_id is distinct from p_customer
   or n.recipient is distinct from p_recipient or n.language is distinct from p_language or n.packet_sha256 is distinct from p_digest
   then return 'unverified';end if;
 if n.delivery='failed' then return 'failed';end if;
 if n.delivery='delivered' then return 'delivered';end if;
 -- An in-flight final attempt may still be accepted. After acceptance do
 -- not call it exhausted merely because it was the fifth provider request.
 if n.first_attempt_at<clock_timestamp()-interval '23 hours' or
    (n.provider_id is null and n.attempts=5 and n.claim_at<=clock_timestamp()-interval '60 seconds')
    then return 'exhausted';end if;
 return 'pending';
end;$$;
revoke all on function public.contract_precheckout_state(text,boolean,uuid,text,uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.contract_precheckout_state(text,boolean,uuid,text,uuid,text,text,text,text) to service_role;

-- Mutable, bounded support proposal, not contract or delivery evidence.
-- At most one proposal per root; the append-only approval ledger above
-- contains the actual operator decision. No client can create or edit it.
create table contract_ops.checkout_recovery_requests (
 livemode boolean not null,
 root_attempt text not null check(root_attempt ~ '^[0-9a-f]{64}$'),
 previous_notice_id text not null references contract_ops.notices(id),
 previous_version timestamptz not null,
 user_id uuid not null,
 customer_id text not null,
 recipient text not null check(length(recipient) between 3 and 254 and recipient !~ '[[:space:][:cntrl:]]' and recipient ~ '^[^@]+@[^@]+$'),
 language text not null check(language in ('en','nl','fr','de')),
 packet_sha256 text not null check(packet_sha256 ~ '^[0-9a-f]{64}$'),
 reason text not null check(reason in ('delivery_repaired','packet_changed')),
 version uuid not null default gen_random_uuid(),
 requested_at timestamptz not null default clock_timestamp(),
 primary key(livemode,root_attempt)
);
alter table contract_ops.checkout_recovery_requests enable row level security;
revoke all on contract_ops.checkout_recovery_requests from public,anon,authenticated,service_role;
grant select,insert,update on contract_ops.checkout_recovery_requests to service_role;

-- Called by the verified checkout handler on an actionable pre-sale failure.
-- The exact currently validated packet tuple is computed on the server.
create function public.request_contract_checkout_recovery(
 p_root text,p_livemode boolean,p_user uuid,p_customer text,p_lease uuid,
 p_recipient text,p_language text,p_digest text
) returns text language plpgsql security invoker set search_path='' as $$
declare r contract_ops.checkout_recoveries%rowtype; n contract_ops.notices%rowtype; why text;
begin
 if current_user<>'service_role' then raise exception 'service role required' using errcode='42501';end if;
 if p_root is null or p_root !~ '^[0-9a-f]{64}$' or p_livemode is null or p_user is null or p_customer is null
   or p_lease is null or p_recipient is null or length(p_recipient) not between 3 and 254
   or p_recipient ~ '[[:space:][:cntrl:]]' or p_recipient !~ '^[^@]+@[^@]+$'
   or p_language is null or p_language not in ('en','nl','fr','de')
   or p_digest is null or p_digest !~ '^[0-9a-f]{64}$' then return 'unverified';end if;
 perform 1 from public.profiles where id=p_user for update;
 if not found or not exists(select 1 from public.billing_operation_leases l where l.user_id=p_user and l.kind='checkout'
   and l.lease_id=p_lease and l.lease_until>clock_timestamp())
   or not exists(select 1 from public.billing_customers c where c.user_id=p_user and c.stripe_customer_id=p_customer) then return 'unverified';end if;
 perform pg_advisory_xact_lock(hashtextextended('swatchwell-contract-root:'||p_livemode::text||':'||p_root,0));
 if exists(select 1 from contract_ops.checkout_bindings b where b.livemode=p_livemode and b.root_attempt=p_root)
   or exists(select 1 from contract_ops.checkout_recoveries x where x.livemode=p_livemode and x.attempt=p_root) then return 'locked';end if;
 select * into r from contract_ops.checkout_recoveries x where x.livemode=p_livemode and x.root_attempt=p_root order by generation desc limit 1;
 if found and (r.generation>=2 or r.user_id is distinct from p_user or r.customer_id is distinct from p_customer) then return 'locked';end if;
 select * into n from contract_ops.notices x where x.livemode=p_livemode and x.attempt=coalesce(r.attempt,p_root) and x.kind='precontract' for update;
 if not found or n.user_id is distinct from p_user or n.customer_id is distinct from p_customer
   or exists(select 1 from contract_ops.notices x where x.livemode=p_livemode and x.attempt=n.attempt and x.kind='confirmation') then return 'unverified';end if;
 if n.provider_id is null and n.claim_at>clock_timestamp()-interval '60 seconds' then return 'waiting';end if;
 if n.delivery='failed' or (n.delivery<>'delivered' and (n.first_attempt_at<clock_timestamp()-interval '23 hours'
    or (n.provider_id is null and n.attempts=5 and n.claim_at<=clock_timestamp()-interval '60 seconds'))) then why:='delivery_repaired';
 elsif (n.delivery='delivered' or n.attempts=0) and (n.recipient<>p_recipient or n.language<>p_language or n.packet_sha256<>p_digest) then why:='packet_changed';
 else return 'waiting';end if;
 insert into contract_ops.checkout_recovery_requests as q(livemode,root_attempt,previous_notice_id,previous_version,user_id,customer_id,recipient,language,packet_sha256,reason)
 values(p_livemode,p_root,n.id,n.case_version,p_user,p_customer,p_recipient,p_language,p_digest,why)
 on conflict(livemode,root_attempt) do update set
 previous_notice_id=excluded.previous_notice_id,previous_version=excluded.previous_version,recipient=excluded.recipient,
 language=excluded.language,packet_sha256=excluded.packet_sha256,reason=excluded.reason,
 version=gen_random_uuid(),requested_at=clock_timestamp()
 where q.user_id=excluded.user_id and q.customer_id=excluded.customer_id
 and (q.previous_notice_id,q.previous_version,q.recipient,q.language,q.packet_sha256,q.reason)
     is distinct from (excluded.previous_notice_id,excluded.previous_version,excluded.recipient,excluded.language,excluded.packet_sha256,excluded.reason);
 if not exists(select 1 from contract_ops.checkout_recovery_requests q where q.livemode=p_livemode and q.root_attempt=p_root
   and q.user_id=p_user and q.customer_id=p_customer and q.previous_notice_id=n.id and q.previous_version=n.case_version
   and q.recipient=p_recipient and q.language=p_language and q.packet_sha256=p_digest and q.reason=why) then return 'unverified';end if;
 return 'recorded';
end;$$;
revoke all on function public.request_contract_checkout_recovery(text,boolean,uuid,text,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.request_contract_checkout_recovery(text,boolean,uuid,text,uuid,text,text,text) to service_role;

-- Only the minimum support fields. Do not expose packet text, provider
-- credentials, payment history, or arbitrary owner lookup to the browser.
create function contract_ops.admin_checkout_recovery_requests(p_actor uuid,p_after_at timestamptz,p_after_mode boolean,p_after_root text)
returns table(livemode boolean,root_attempt text,version uuid,requested_at timestamptz,reason text,old_recipient text,
 old_language text,old_delivery text,recipient text,language text,packet_sha256 text)
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or auth.uid() is distinct from p_actor or not public.is_admin()
   then raise exception 'administrator access required' using errcode='42501';end if;
 if not ((p_after_at is null and p_after_mode is null and p_after_root is null) or
    (p_after_at is not null and p_after_mode is not null and p_after_root is not null and p_after_root ~ '^[0-9a-f]{64}$'))
    then raise exception 'invalid cursor' using errcode='22023';end if;
 return query select q.livemode,q.root_attempt,q.version,q.requested_at,q.reason,n.recipient,n.language,n.delivery,
   q.recipient,q.language,q.packet_sha256
 from contract_ops.checkout_recovery_requests q join contract_ops.notices n on n.id=q.previous_notice_id and n.case_version=q.previous_version
 join public.billing_customers c on c.user_id=q.user_id and c.stripe_customer_id=q.customer_id
 where not exists(select 1 from contract_ops.checkout_bindings b where b.livemode=q.livemode and b.root_attempt=q.root_attempt)
   and not exists(select 1 from contract_ops.checkout_recoveries r where r.previous_notice_id=q.previous_notice_id and r.previous_version=q.previous_version)
   and not exists(select 1 from public.billing_operation_leases l where l.user_id=q.user_id and l.kind='deletion')
   and (p_after_at is null or (q.requested_at,q.livemode,q.root_attempt)>(p_after_at,p_after_mode,p_after_root))
 order by q.requested_at,q.livemode,q.root_attempt limit 51;
end;$$;
revoke all on function contract_ops.admin_checkout_recovery_requests(uuid,timestamptz,boolean,text) from public,anon,authenticated,service_role;
grant execute on function contract_ops.admin_checkout_recovery_requests(uuid,timestamptz,boolean,text) to authenticated;
create function public.admin_checkout_recovery_requests(p_actor uuid,p_after_at timestamptz default null,p_after_mode boolean default null,p_after_root text default null)
returns table(livemode boolean,root_attempt text,version uuid,requested_at timestamptz,reason text,old_recipient text,
 old_language text,old_delivery text,recipient text,language text,packet_sha256 text)
language sql security invoker set search_path='' as $$
 select * from contract_ops.admin_checkout_recovery_requests(p_actor,p_after_at,p_after_mode,p_after_root);
$$;
revoke all on function public.admin_checkout_recovery_requests(uuid,timestamptz,boolean,text) from public,anon,authenticated,service_role;
grant execute on function public.admin_checkout_recovery_requests(uuid,timestamptz,boolean,text) to authenticated;

-- Approve the exact server-generated proposal version. Recheck after locking
-- the owner/root, so a concurrent changed request cannot be approved by mistake.
create function contract_ops.admin_approve_checkout_recovery_request(p_actor uuid,p_root text,p_livemode boolean,p_version uuid,p_evidence text,p_confirmed boolean)
returns text language plpgsql security definer set search_path='' as $$
declare q contract_ops.checkout_recovery_requests%rowtype;
begin
 if auth.uid() is null or auth.uid() is distinct from p_actor or not public.is_admin()
   then raise exception 'administrator access required' using errcode='42501';end if;
 if p_root is null or p_root !~ '^[0-9a-f]{64}$' or p_livemode is null or p_version is null or p_confirmed is distinct from true
   or p_evidence is null or p_evidence !~ '^[A-Za-z0-9_./:-]{3,120}$' then raise exception 'explicit recovery evidence required' using errcode='22023';end if;
 select * into q from contract_ops.checkout_recovery_requests x where x.livemode=p_livemode and x.root_attempt=p_root and x.version=p_version;
 if not found then return 'conflict';end if;
 perform 1 from public.profiles where id=q.user_id for update;
 if not found then return 'conflict';end if;
 perform pg_advisory_xact_lock(hashtextextended('swatchwell-contract-root:'||p_livemode::text||':'||p_root,0));
 select * into q from contract_ops.checkout_recovery_requests x where x.livemode=p_livemode and x.root_attempt=p_root and x.version=p_version;
 if not found then return 'conflict';end if;
 return contract_ops.approve_checkout_recovery(p_actor,p_root,p_livemode,q.previous_notice_id,q.previous_version,
   q.recipient,q.language,q.packet_sha256,q.reason,p_evidence,p_confirmed);
end;$$;
revoke all on function contract_ops.admin_approve_checkout_recovery_request(uuid,text,boolean,uuid,text,boolean) from public,anon,authenticated,service_role;
grant execute on function contract_ops.admin_approve_checkout_recovery_request(uuid,text,boolean,uuid,text,boolean) to authenticated;
create function public.admin_approve_checkout_recovery_request(p_actor uuid,p_root text,p_livemode boolean,p_version uuid,p_evidence text,p_confirmed boolean)
returns text language sql security invoker set search_path='' as $$
 select contract_ops.admin_approve_checkout_recovery_request(p_actor,p_root,p_livemode,p_version,p_evidence,p_confirmed);
$$;
revoke all on function public.admin_approve_checkout_recovery_request(uuid,text,boolean,uuid,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.admin_approve_checkout_recovery_request(uuid,text,boolean,uuid,text,boolean) to authenticated;
-- The browser cannot supply arbitrary notice, packet or recipient fields.
revoke execute on function contract_ops.approve_checkout_recovery(uuid,text,boolean,text,timestamptz,text,text,text,text,text,boolean) from authenticated;
revoke execute on function public.approve_checkout_recovery(uuid,text,boolean,text,timestamptz,text,text,text,text,text,boolean) from authenticated;
