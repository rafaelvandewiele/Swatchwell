-- Review only: apply to an isolated Supabase database before production.
-- No cron job is installed, no outbound request is made by this SQL.
-- pg_net's managed ACLs are not assumed private. The queue receives only a
-- random, single-use, short-lived ticket; never a durable credential or PII.
create schema withdrawal_ops;
revoke all on schema withdrawal_ops from public, anon, authenticated, service_role;
grant usage on schema withdrawal_ops to service_role;

create table withdrawal_ops.scheduler_runs (
  id uuid primary key,
  proof_hash bytea not null check(octet_length(proof_hash)=32),
  issued_at timestamptz not null,
  expires_at timestamptz not null check(expires_at>issued_at),
  claimed_at timestamptz,
  finished_at timestamptz,
  outcome text check(outcome in ('ok','overdue','disabled','unavailable','failed','dispatch_failed')),
  configured boolean,
  pending_receipts bigint check(pending_receipts>=0),
  overdue_receipts bigint check(overdue_receipts>=0 and overdue_receipts<=pending_receipts),
  pending_review bigint check(pending_review>=0),
  check((finished_at is null and outcome is null) or (finished_at is not null and outcome is not null)),
  check(claimed_at is null or (claimed_at>=issued_at and claimed_at<expires_at)),
  check(finished_at is null or finished_at>=coalesce(claimed_at,issued_at)),
  check((pending_receipts is null and overdue_receipts is null and pending_review is null)
     or (pending_receipts is not null and overdue_receipts is not null and pending_review is not null))
);
alter table withdrawal_ops.scheduler_runs enable row level security;
revoke all on withdrawal_ops.scheduler_runs from public,anon,authenticated,service_role;
grant select on withdrawal_ops.scheduler_runs to service_role;
grant update(claimed_at,finished_at,outcome,configured,pending_receipts,overdue_receipts,pending_review)
  on withdrawal_ops.scheduler_runs to service_role;
create index withdrawal_scheduler_runs_time on withdrawal_ops.scheduler_runs(issued_at desc);

-- Only the database operator/cron owner may issue tickets. A fresh ticket
-- is committed before pg_net sends it. No static secret needs to be copied
-- from Edge Function settings into Vault or a cron command.
create function withdrawal_ops.issue_ticket()
returns table(run_id uuid,proof text)
language plpgsql security invoker set search_path='' as $$
declare stamp timestamptz; ticket text; ident uuid;
begin
  perform pg_advisory_xact_lock(821463,3);
  stamp:=clock_timestamp();
  delete from withdrawal_ops.scheduler_runs where issued_at<stamp-interval '7 days';
  if exists(select 1 from withdrawal_ops.scheduler_runs r where
    r.issued_at>stamp-interval '55 seconds' or
    (r.finished_at is null and
      ((r.claimed_at is null and r.expires_at>stamp) or
       r.claimed_at>stamp-interval '100 seconds'))) then return;end if;
  ident:=gen_random_uuid();
  ticket:=encode(extensions.gen_random_bytes(32),'hex');
  insert into withdrawal_ops.scheduler_runs(id,proof_hash,issued_at,expires_at)
  values(ident,extensions.digest(ticket,'sha256'),stamp,stamp+interval '90 seconds');
  return query select ident,ticket;
end;$$;
revoke all on function withdrawal_ops.issue_ticket() from public,anon,authenticated,service_role;

-- These two public RPCs are service-role-only and security INVOKER. The
-- isolated schema has no anonymous/authenticated grants, and service_role
-- cannot issue tickets or change their identity, hash or expiration.
create function public.claim_withdrawal_scheduler_ticket(p_id uuid,p_proof text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare stamp timestamptz;
begin
  if current_user<>'service_role' then raise exception 'service role required' using errcode='42501';end if;
  if p_id is null or p_proof is null or p_proof !~ '^[0-9a-f]{64}$' then return false;end if;
  -- Lock the matching unclaimed row before sampling the expiry clock.
  perform 1 from withdrawal_ops.scheduler_runs r
    where r.id=p_id and r.proof_hash=extensions.digest(p_proof,'sha256')
      and r.claimed_at is null and r.finished_at is null for update;
  if not found then return false;end if;
  stamp:=clock_timestamp();
  update withdrawal_ops.scheduler_runs r set claimed_at=stamp
  where r.id=p_id and r.issued_at<=stamp and r.expires_at>stamp
    and r.claimed_at is null and r.finished_at is null;
  return found;
end;$$;
revoke all on function public.claim_withdrawal_scheduler_ticket(uuid,text) from public,anon,authenticated;
grant execute on function public.claim_withdrawal_scheduler_ticket(uuid,text) to service_role;

create function public.finish_withdrawal_scheduler_ticket(
  p_id uuid,p_proof text,p_outcome text,p_configured boolean,
  p_pending bigint,p_overdue bigint,p_review bigint)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  if current_user<>'service_role' then raise exception 'service role required' using errcode='42501';end if;
  if p_id is null or p_proof is null or p_proof !~ '^[0-9a-f]{64}$' or p_configured is null
    or p_outcome is null or p_outcome not in ('ok','overdue','disabled','unavailable','failed') then return false;end if;
  if not ((p_pending is null and p_overdue is null and p_review is null)
    or (p_pending is not null and p_overdue is not null and p_review is not null
      and p_pending>=0 and p_overdue>=0 and p_overdue<=p_pending and p_review>=0)) then return false;end if;
  if p_outcome in ('ok','overdue') and (p_pending is null
    or (p_outcome='ok' and p_overdue<>0) or (p_outcome='overdue' and p_overdue=0)) then return false;end if;
  update withdrawal_ops.scheduler_runs r set finished_at=clock_timestamp(),outcome=p_outcome,
    configured=p_configured,pending_receipts=p_pending,overdue_receipts=p_overdue,pending_review=p_review
  where r.id=p_id and r.proof_hash=extensions.digest(p_proof,'sha256')
    and r.claimed_at is not null and r.finished_at is null;
  return found;
end;$$;
revoke all on function public.finish_withdrawal_scheduler_ticket(uuid,text,text,boolean,bigint,bigint,bigint)
  from public,anon,authenticated;
grant execute on function public.finish_withdrawal_scheduler_ticket(uuid,text,text,boolean,bigint,bigint,bigint)
  to service_role;

-- Deployment-specific endpoint is deliberately supplied by the privileged
-- operator, never by a client. Only the exact hosted project origin format
-- is accepted. No redirect, provider response or request body is trusted
-- for monitoring; completion is recorded by the authenticated Edge Function.
create function withdrawal_ops.enqueue_worker(p_project_url text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare ticket record;
begin
  if p_project_url is null or p_project_url !~ '^https://[a-z0-9]{20}\.supabase\.co$' then
    raise exception 'Invalid withdrawal scheduler project origin' using errcode='22023';
  end if;
  select * into ticket from withdrawal_ops.issue_ticket();
  if not found then return null;end if;
  begin
    perform net.http_post(
      url:=p_project_url||'/functions/v1/withdrawal-receipt-worker',
      headers:=jsonb_build_object('Content-Type','application/json',
        'X-Swatchwell-Withdrawal-Ticket',ticket.run_id::text||'.'||ticket.proof),
      body:='{}'::jsonb,timeout_milliseconds:=80000);
  exception when others then
    update withdrawal_ops.scheduler_runs set finished_at=clock_timestamp(),outcome='dispatch_failed' where id=ticket.run_id;
  end;
  return ticket.run_id;
end;$$;
revoke all on function withdrawal_ops.enqueue_worker(text) from public,anon,authenticated,service_role;

-- A separate watchdog raises a generic failed cron status on missing or
-- unhealthy work, even if an attacker could tamper with net._http_response.
-- The operator must connect actual independent alerting and verify it before
-- release. Run only after enabling the worker; disabled is not a healthy run.
create function withdrawal_ops.assert_receipt_health()
returns void language plpgsql security invoker set search_path='' as $$
declare latest withdrawal_ops.scheduler_runs%rowtype;
begin
  if exists(select 1 from public.withdrawal_requests where receipt_status='pending'
     and submitted_at<clock_timestamp()-interval '5 minutes') then
    raise exception 'Withdrawal receipt watchdog: overdue acknowledgement';
  end if;
  select * into latest from withdrawal_ops.scheduler_runs order by issued_at desc limit 1;
  if not found or latest.issued_at<clock_timestamp()-interval '3 minutes'
    or (latest.finished_at is not null and latest.outcome<>'ok')
    or not exists(select 1 from withdrawal_ops.scheduler_runs where outcome='ok'
       and finished_at>=clock_timestamp()-interval '3 minutes') then
    raise exception 'Withdrawal receipt watchdog: worker unavailable or unhealthy';
  end if;
end;$$;
revoke all on function withdrawal_ops.assert_receipt_health() from public,anon,authenticated,service_role;
