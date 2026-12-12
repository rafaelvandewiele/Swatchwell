-- DISPOSABLE TEST STACK ONLY. This file must never be copied into a
-- production migration or deployed to a linked project.
do $guard$
begin
  if not exists(select 1 from private.admin_allowlist where email='withdrawal-admin-fixture@example.invalid') then
    raise exception 'Expected isolated withdrawal fixture marker';
  end if;
end;$guard$;
create function public.fixture_issue_withdrawal_scheduler_ticket(p_expired boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare t record;stamp timestamptz;
begin
  -- Only old rows in this disposable fixture stack; keep safeupdate enabled.
  delete from withdrawal_ops.scheduler_runs where issued_at<=clock_timestamp();
  select * into t from withdrawal_ops.issue_ticket();
  if not found then raise exception 'fixture ticket unavailable';end if;
  if p_expired then
    stamp:=clock_timestamp();
    update withdrawal_ops.scheduler_runs set issued_at=stamp-interval '2 minutes',
      expires_at=stamp-interval '30 seconds' where id=t.run_id;
  end if;
  return jsonb_build_object('id',t.run_id,'proof',t.proof);
end;$$;
revoke all on function public.fixture_issue_withdrawal_scheduler_ticket(boolean) from public,anon,authenticated;
grant execute on function public.fixture_issue_withdrawal_scheduler_ticket(boolean) to service_role;
create function public.fixture_read_withdrawal_scheduler_run(p_id uuid)
returns jsonb language sql security definer set search_path='' as $$
  select jsonb_build_object('claimed_at',r.claimed_at,'finished_at',r.finished_at,'outcome',r.outcome,
    'configured',r.configured,'pending_receipts',r.pending_receipts,'overdue_receipts',r.overdue_receipts,
    'pending_review',r.pending_review) from withdrawal_ops.scheduler_runs r where r.id=p_id;
$$;
revoke all on function public.fixture_read_withdrawal_scheduler_run(uuid) from public,anon,authenticated;
grant execute on function public.fixture_read_withdrawal_scheduler_run(uuid) to service_role;
