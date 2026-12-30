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
   jsonb_build_object('from',jsonb_build_object('email','noreply@swatchwell.app','name','Swatchwell'),'to',jsonb_build_object('email',destination),'subject',subject,'text','fixture')::text);
 if lease->>'status'<>'claimed' then raise exception 'fixture lease failed';end if;
 if public.record_withdrawal_delivery(provider,destination,sender,subject,'email.delivered')<>'ignored' then raise exception 'Sender event must not be treated as delivery proof';end if;
 if public.record_withdrawal_delivery(provider,'foreign@example.invalid',sender,subject,'email.delivered')<>'ignored' then raise exception 'unrelated event not ignored';end if;
 if not public.finish_withdrawal_receipt(ident,(lease->>'claim')::timestamptz,provider) then raise exception 'finish failed';end if;
 if public.record_withdrawal_delivery(provider,destination,sender,'wrong','email.delivered')<>'ignored' then raise exception 'subject mismatch accepted';end if;
 if public.record_withdrawal_delivery(provider,destination,sender,subject,'email.delivery_delayed')<>'ignored' then raise exception 'Sender has no configured delivery webhook';end if;
 if public.record_withdrawal_delivery(provider,destination,sender,subject,'email.delivered')<>'ignored' then raise exception 'Sender acceptance must not claim delivery';end if;
 if not exists(select 1 from public.withdrawal_requests where id=ident and receipt_status='accepted'
   and receipt_provider='sender' and receipt_delivery_status='unconfirmed' and receipt_delivery_event is null
   and receipt_delivery_changed_at is null and submitted_at=(declaration->>'submitted_at')::timestamptz) then
   raise exception 'Sender API acceptance was misreported as delivery';
 end if;
end;$receipt$;
reset role;
update public.withdrawal_requests set submitted_at=clock_timestamp()-interval '6 minutes'
where id='a1752211-9c86-4f4d-8ed7-5c0f5dd9c70a';

do $watchdog$
begin
 begin
  perform withdrawal_ops.assert_delivery_health();
  raise exception 'unconfirmed Sender receipt was not flagged for manual review';
 exception when others then
  if sqlerrm not like 'Withdrawal delivery watchdog:%' then raise;end if;
 end;
end;$watchdog$;
rollback;
