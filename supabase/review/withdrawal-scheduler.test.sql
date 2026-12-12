-- Isolated database only, with the scheduler review SQL installed.
-- No HTTP requests, no mail and no persistent fixtures.
begin;
do $permissions$
begin
  if has_schema_privilege('anon','withdrawal_ops','usage') or has_schema_privilege('authenticated','withdrawal_ops','usage')
    or has_table_privilege('anon','withdrawal_ops.scheduler_runs','select')
    or has_table_privilege('authenticated','withdrawal_ops.scheduler_runs','select')
    or has_table_privilege('service_role','withdrawal_ops.scheduler_runs','insert')
    or has_column_privilege('service_role','withdrawal_ops.scheduler_runs','proof_hash','update')
    or has_function_privilege('service_role','withdrawal_ops.issue_ticket()','execute')
    or has_function_privilege('authenticated','public.claim_withdrawal_scheduler_ticket(uuid,text)','execute')
    or has_function_privilege('anon','public.finish_withdrawal_scheduler_ticket(uuid,text,text,boolean,bigint,bigint,bigint)','execute') then
    raise exception 'withdrawal scheduler privilege regression';
  end if;
end;$permissions$;
do $issue$
declare t record;
begin
  select * into t from withdrawal_ops.issue_ticket();
  if not found or length(t.proof)<>64 then raise exception 'ticket not issued';end if;
  if exists(select 1 from withdrawal_ops.issue_ticket()) then raise exception 'duplicate issue';end if;
  perform set_config('withdrawal_test.id',t.run_id::text,true);
  perform set_config('withdrawal_test.proof',t.proof,true);
  if not exists(select 1 from withdrawal_ops.scheduler_runs where id=t.run_id and proof_hash=extensions.digest(t.proof,'sha256')
      and expires_at-issued_at=interval '90 seconds') then raise exception 'ticket not hashed or expiry wrong';end if;
end;$issue$;
set local role service_role;
do $claim$
declare ident uuid:=current_setting('withdrawal_test.id')::uuid; ticket text:=current_setting('withdrawal_test.proof');
begin
  if public.finish_withdrawal_scheduler_ticket(ident,ticket,'ok',true,0,0,0) then raise exception 'unclaimed ticket finished';end if;
  if public.claim_withdrawal_scheduler_ticket(ident,repeat('0',64)) then raise exception 'wrong proof accepted';end if;
  if not public.claim_withdrawal_scheduler_ticket(ident,ticket) then raise exception 'valid proof rejected';end if;
  if public.claim_withdrawal_scheduler_ticket(ident,ticket) then raise exception 'replayed proof accepted';end if;
  if public.finish_withdrawal_scheduler_ticket(ident,ticket,'ok',true,0,1,0) then raise exception 'invalid counts accepted';end if;
  -- Intake-specific configuration may be paused or missing while the worker
  -- must still finish outstanding acknowledgement processing.
  if not public.finish_withdrawal_scheduler_ticket(ident,ticket,'overdue',false,2,1,3) then raise exception 'completion failed';end if;
  if public.finish_withdrawal_scheduler_ticket(ident,ticket,'ok',true,0,0,0) then raise exception 'completed run overwritten';end if;
end;$claim$;
reset role;
do $expiry$
declare ident uuid:=gen_random_uuid(); ticket text:=repeat('b',64);stamp timestamptz:=clock_timestamp();
begin
  insert into withdrawal_ops.scheduler_runs(id,proof_hash,issued_at,expires_at)
    values(ident,extensions.digest(ticket,'sha256'),stamp-interval '2 minutes',stamp-interval '30 seconds');
  perform set_config('withdrawal_test.expired',ident::text,true);
  if not exists(select 1 from withdrawal_ops.scheduler_runs where id=current_setting('withdrawal_test.id')::uuid and outcome='overdue' and overdue_receipts=1 and finished_at is not null) then
    raise exception 'aggregate outcome missing';end if;
end;$expiry$;
set local role service_role;
do $expired$
begin
  if public.claim_withdrawal_scheduler_ticket(current_setting('withdrawal_test.expired')::uuid,repeat('b',64)) then raise exception 'expired proof accepted';end if;
end;$expired$;
reset role;
rollback;
