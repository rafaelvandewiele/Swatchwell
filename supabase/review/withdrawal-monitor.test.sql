-- Disposable integration only, after delivery and monitor review SQL.
begin;
do $permissions$
begin
 if has_function_privilege('anon','public.withdrawal_monitor_health()','execute')
 or has_function_privilege('authenticated','public.withdrawal_monitor_health()','execute')
 or not has_function_privilege('service_role','public.withdrawal_monitor_health()','execute')
 or has_function_privilege('authenticated','withdrawal_ops.assert_receipt_health()','execute')
 or has_function_privilege('authenticated','withdrawal_ops.assert_delivery_health()','execute') then
   raise exception 'monitor permissions regression';
 end if;
end;$permissions$;
set local role service_role;
do $no_heartbeat$
begin
 if public.withdrawal_monitor_health() then raise exception 'missing heartbeat passed';end if;
end;$no_heartbeat$;
reset role;
do $heartbeat$
declare stamp timestamptz:=clock_timestamp();
begin
 insert into withdrawal_ops.scheduler_runs(id,proof_hash,issued_at,expires_at,claimed_at,finished_at,outcome,configured,pending_receipts,overdue_receipts,pending_review)
 values('9b6bdd7e-b8a5-4db4-bf49-0fe7da16d400',decode(repeat('00',32),'hex'),stamp-interval '10 seconds',stamp+interval '80 seconds',
   stamp-interval '5 seconds',stamp-interval '4 seconds','ok',true,0,0,0);
end;$heartbeat$;
set local role service_role;
do $health$
declare ident uuid:='d709c53e-516a-47c7-b774-157ae3541d8f'; lease jsonb; original jsonb; provider text:='970f3457-7229-455e-a9a8-e1bc67d111cb'; destination text:='monitor-fixture@example.invalid'; subject text:='Monitor fixture';
begin
 if not public.withdrawal_monitor_health() then raise exception 'healthy heartbeat rejected';end if;
 original:=public.record_withdrawal_request(ident,'en','Monitor Fixture','TEST ONLY',destination);
 update public.withdrawal_requests set submitted_at=clock_timestamp()-interval '6 minutes' where id=ident;
 if public.withdrawal_monitor_health() then raise exception 'overdue receipt missed';end if;
 lease:=public.claim_withdrawal_receipt(ident,'en','Monitor Fixture','TEST ONLY',destination,
   jsonb_build_object('from',jsonb_build_object('email','no-reply@swatchwell.app','name','Swatchwell'),
     'to',jsonb_build_object('email',destination),'subject',subject,'text','fixture')::text);
 if lease->>'status'<>'claimed' then raise exception 'fixture lease failed';end if;
 if not public.finish_withdrawal_receipt(ident,(lease->>'claim')::timestamptz,provider) then raise exception 'fixture finish failed';end if;
 if not exists(select 1 from public.withdrawal_requests where id=ident and receipt_provider='sender'
   and receipt_status='accepted' and receipt_delivery_status='unconfirmed' and receipt_delivery_changed_at is null) then
   raise exception 'Sender acceptance was misreported as delivery';
 end if;
 if not public.withdrawal_monitor_health() then raise exception 'accepted Sender receipt incorrectly flagged unhealthy';end if;
 if public.record_withdrawal_delivery(provider,destination,'no-reply@swatchwell.app',subject,'email.delivered')<>'ignored' then
   raise exception 'Sender API acceptance must not fabricate a delivery event';
 end if;
 if not exists(select 1 from public.withdrawal_requests where id=ident and receipt_delivery_status='unconfirmed'
   and receipt_delivery_changed_at is null) then raise exception 'Sender event changed delivery state';end if;
 update public.withdrawal_requests set submitted_at=clock_timestamp()-interval '25 hours' where id=ident;
 if public.withdrawal_monitor_health() then raise exception 'stale manual review missed';end if;
end;$health$;
reset role;
rollback;
