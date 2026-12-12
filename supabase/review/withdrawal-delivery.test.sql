-- Disposable integration only. All synthetic rows roll back.
begin;
do $permissions$
begin
 if has_function_privilege('anon','public.record_withdrawal_delivery(text,text,text,text,text)','execute')
 or has_function_privilege('authenticated','public.record_withdrawal_delivery(text,text,text,text,text)','execute')
 or has_function_privilege('anon','public.admin_withdrawal_delivery_queue(uuid,timestamptz,uuid)','execute')
 or has_function_privilege('service_role','public.admin_withdrawal_delivery_queue(uuid,timestamptz,uuid)','execute')
 or has_function_privilege('anon','public.admin_withdrawal_delivery_followup(uuid,uuid,timestamptz,boolean)','execute')
 or has_function_privilege('service_role','public.admin_withdrawal_delivery_followup(uuid,uuid,timestamptz,boolean)','execute')
 or has_function_privilege('authenticated','withdrawal_ops.assert_delivery_health()','execute') then
   raise exception 'delivery permissions regression';
 end if;
end;$permissions$;
set local role service_role;
do $receipt$
declare ident uuid:='a1752211-9c86-4f4d-8ed7-5c0f5dd9c70a'; provider text:='b3ca0c3f-e578-4d37-b810-a7cf609905fd'; destination text:='fixture@example.invalid'; sender text:='swatchwell@veyca.dev'; subject text:='Swatchwell receipt fixture'; declaration jsonb; lease jsonb; first_stamp timestamptz;
begin
 declaration:=public.record_withdrawal_request(ident,'en','Fixture Consumer','TEST ONLY',destination);
 lease:=public.claim_withdrawal_receipt(ident,'en','Fixture Consumer','TEST ONLY',destination,
   jsonb_build_object('from','Swatchwell <swatchwell@veyca.dev>','to',jsonb_build_array(destination),'subject',subject,'text','fixture')::text);
 if lease->>'status'<>'claimed' then raise exception 'fixture lease failed';end if;
 if public.record_withdrawal_delivery(provider,destination,sender,subject,'email.delivered')<>'retry' then raise exception 'early event lost';end if;
 if public.record_withdrawal_delivery(provider,'foreign@example.invalid',sender,subject,'email.delivered')<>'ignored' then raise exception 'unrelated event not ignored';end if;
 if not public.finish_withdrawal_receipt(ident,(lease->>'claim')::timestamptz,provider) then raise exception 'finish failed';end if;
 if public.record_withdrawal_delivery(provider,destination,sender,'wrong','email.delivered')<>'ignored' then raise exception 'subject mismatch accepted';end if;
 if public.record_withdrawal_delivery(provider,destination,sender,subject,'email.delivery_delayed')<>'recorded' then raise exception 'delay not accepted';end if;
 if public.record_withdrawal_delivery(provider,destination,sender,subject,'email.delivered')<>'recorded' then raise exception 'delivery not accepted';end if;
 select receipt_delivery_changed_at into first_stamp from public.withdrawal_requests where id=ident;
 perform public.record_withdrawal_delivery(provider,destination,sender,subject,'email.delivery_delayed');
 perform public.record_withdrawal_delivery(provider,destination,sender,subject,'email.delivered');
 if not exists(select 1 from public.withdrawal_requests where id=ident and receipt_delivery_status='delivered' and receipt_delivery_changed_at=first_stamp) then raise exception 'delivery downgraded or replay changed time';end if;
 perform public.record_withdrawal_delivery(provider,destination,sender,subject,'email.bounced');
 perform public.record_withdrawal_delivery(provider,destination,sender,subject,'email.delivered');
 if not exists(select 1 from public.withdrawal_requests where id=ident and receipt_delivery_status='failed' and receipt_delivery_event='email.bounced' and receipt_status='accepted' and submitted_at=(declaration->>'submitted_at')::timestamptz and review_status='pending') then raise exception 'bounce lost or original declaration changed';end if;
end;$receipt$;
reset role;
do $watchdog$
begin
 begin
   perform withdrawal_ops.assert_delivery_health();
   raise exception 'expected delivery watchdog failure' using errcode='XX000';
 exception when raise_exception then
   if sqlerrm<>'Withdrawal delivery watchdog: acknowledgement requires manual follow-up' then raise;end if;
 end;
end;$watchdog$;
rollback;
