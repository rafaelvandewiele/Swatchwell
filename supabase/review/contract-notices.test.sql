-- Disposable integration only. All synthetic evidence rolls back.
begin;
do $permissions$
begin
 if has_schema_privilege('anon','contract_ops','usage') or not has_schema_privilege('authenticated','contract_ops','usage')
 or has_table_privilege('authenticated','contract_ops.notices','select') or has_table_privilege('anon','contract_ops.notices','insert')
 or has_column_privilege('service_role','contract_ops.notices','message_body','update')
 or has_table_privilege('service_role','contract_ops.notices','delete')
 or has_function_privilege('anon','public.stage_contract_notice(text,boolean,text,uuid,text,text,text,text,text,text,text,text)','execute')
 or has_function_privilege('authenticated','public.claim_contract_notice(text)','execute')
 or has_function_privilege('authenticated','public.finish_contract_notice(text,timestamptz,text)','execute')
 or has_function_privilege('authenticated','public.record_contract_delivery(text,text,text,text,text)','execute')
 or has_function_privilege('authenticated','public.read_contract_packet(text,boolean,uuid,text)','execute')
 or has_function_privilege('anon','public.list_contract_notice_candidates()','execute')
 or has_function_privilege('authenticated','public.contract_notice_health()','execute')
 or has_table_privilege('authenticated','contract_ops.payment_incidents','select')
 or has_table_privilege('authenticated','contract_ops.resolutions','insert')
 or has_table_privilege('service_role','contract_ops.resolutions','insert')
 or has_function_privilege('authenticated','public.record_contract_payment_incident(boolean,text,text,text,boolean)','execute')
 or has_function_privilege('anon','contract_ops.admin_cases(uuid,timestamptz,text,text)','execute')
 or has_function_privilege('anon','public.admin_resolve_contract_case(uuid,text,text,timestamptz,text,boolean)','execute')
 or not has_function_privilege('service_role','public.stage_contract_notice(text,boolean,text,uuid,text,text,text,text,text,text,text,text)','execute')
 or not (select relrowsecurity from pg_class where oid='contract_ops.notices'::regclass) then raise exception 'contract permission regression';end if;
end;$permissions$;
insert into auth.users(id,email,email_confirmed_at) values
 ('d551e4e6-17e4-4cc7-9376-75546e17a731','contract-fixture@example.invalid',clock_timestamp()),
 ('955c5eb3-9bc5-4296-a8f7-281656d6ac8b','other-fixture@example.invalid',clock_timestamp()),
 ('73b05ab6-bfc2-492f-8571-12c98a459dfb','hello@veyca.dev',clock_timestamp());
insert into public.billing_customers(user_id,stripe_customer_id) values
 ('d551e4e6-17e4-4cc7-9376-75546e17a731','cus_fixture'),
 ('955c5eb3-9bc5-4296-a8f7-281656d6ac8b','cus_other');
set local role service_role;
do $checks$
declare actor uuid:='d551e4e6-17e4-4cc7-9376-75546e17a731'; other uuid:='955c5eb3-9bc5-4296-a8f7-281656d6ac8b';
 attempt text:=repeat('a',64); packet text:='Immutable contract fixture'; digest text; addr text:='contract-fixture@example.invalid';
 subject text:='Swatchwell fixture contract'; sender text:='swatchwell@veyca.dev';
 provider text:='ep2W4y-7pn8o21-YPpLY9PR5Jy9-x7GYQ'; provider2 text:='ep2W4y-7pn8o21-YPpLY9PR5Jy9-x7GYR';
 staged jsonb; claimed jsonb; first_id text; order_id text; original_time timestamptz;
begin
 digest:=encode(sha256(convert_to(packet,'UTF8')),'hex');
 if public.stage_contract_notice(attempt,false,'precontract',other,'cus_fixture',null,addr,'nl','2026-12-08',digest,subject,packet)->>'status'<>'conflict' then raise exception 'cross-account mapping accepted';end if;
 if public.stage_contract_notice(attempt,false,'precontract',actor,'cus_fixture',null,addr,'nl','2026-12-08',repeat('0',64),subject,packet)->>'status'<>'invalid' then raise exception 'incorrect packet hash accepted';end if;
 if public.stage_contract_notice(attempt,false,'confirmation',actor,'cus_fixture','cs_test_fixture',addr,'nl','2026-12-08',digest,subject,'Order '||packet)->>'status'<>'conflict' then raise exception 'order without packet accepted';end if;
 staged:=public.stage_contract_notice(attempt,false,'precontract',actor,'cus_fixture',null,addr,'nl','2026-12-08',digest,subject,packet);
 first_id:=staged->>'id';
 if staged->>'status'<>'staged' or length(first_id)<>64 then raise exception 'packet stage failed';end if;
 if public.stage_contract_notice(attempt,false,'precontract',actor,'cus_fixture',null,addr,'nl','2026-12-08',digest,subject,packet) is distinct from staged then raise exception 'idempotent stage changed';end if;
 if public.read_contract_packet(attempt,false,other,'cus_fixture') is not null or public.read_contract_packet(attempt,true,actor,'cus_fixture') is not null then raise exception 'cross-owner or mode packet read';end if;
 if public.read_contract_packet(attempt,false,actor,'cus_fixture')->>'text' is distinct from packet then raise exception 'frozen packet read failed';end if;
 if public.stage_contract_notice(attempt,false,'precontract',actor,'cus_fixture',null,'changed@example.invalid','nl','2026-12-08',digest,subject,packet)->>'status'<>'conflict' then raise exception 'recipient overwritten';end if;
 claimed:=public.claim_contract_notice(first_id);
 if claimed->>'status'<>'claimed' or (claimed->>'body')::jsonb->>'text' is distinct from packet then raise exception 'frozen lease missing';end if;
 if public.claim_contract_notice(first_id)->>'status'<>'pending' then raise exception 'concurrent send permitted';end if;
 if public.record_contract_delivery(provider,addr,sender,subject,'email.delivered')<>'ignored' then raise exception 'Sender early event must not be treated as delivery proof';end if;
 if public.finish_contract_notice(first_id,clock_timestamp()-interval '1 hour',provider) then raise exception 'stale lease accepted';end if;
 if not public.finish_contract_notice(first_id,(claimed->>'claim')::timestamptz,provider) then raise exception 'finish failed';end if;
 if public.record_contract_delivery(provider,'other@example.invalid',sender,subject,'email.delivered')<>'ignored' then raise exception 'foreign delivery accepted';end if;
 if public.record_contract_delivery(provider,addr,sender,subject,'email.delivered')<>'ignored' then raise exception 'Sender acceptance must not claim delivery';end if;
 if not exists(select 1 from contract_ops.notices n where n.id=first_id and n.provider='sender'
   and n.delivery='unconfirmed' and n.delivery_changed_at is null and n.attempts=1) then raise exception 'Sender acceptance was misreported as delivery';end if;
 if public.stage_contract_notice(attempt,false,'confirmation',actor,'cus_fixture','cs_live_fixture',addr,'nl','2026-12-08',digest,subject,'Order '||packet)->>'status'<>'invalid' then raise exception 'mixed provider mode accepted';end if;
 if public.stage_contract_notice(attempt,false,'confirmation',actor,'cus_fixture','cs_test_fixture',addr,'nl','2026-12-08',digest,subject,'Order wrong text')->>'status'<>'conflict' then raise exception 'changed packet accepted';end if;
 staged:=public.stage_contract_notice(attempt,false,'confirmation',actor,'cus_fixture','cs_test_fixture',addr,'nl','2026-12-08',digest,subject,'Order '||packet);
 order_id:=staged->>'id';
 if staged->>'status'<>'staged' or order_id=first_id then raise exception 'confirmation stage failed';end if;
 if (select count(*) from public.list_contract_notice_candidates() c where c.id=order_id)<>1 then raise exception 'pending confirmation not queued';end if;
 claimed:=public.claim_contract_notice(order_id);
 if claimed->>'status'<>'claimed' or not public.finish_contract_notice(order_id,(claimed->>'claim')::timestamptz,provider2) then raise exception 'confirmation send failed';end if;
 if public.record_contract_delivery(provider2,addr,sender,subject,'email.bounced')<>'ignored' then raise exception 'Sender bounce must not be fabricated';end if;
 if public.record_contract_delivery(provider2,addr,sender,subject,'email.delivered')<>'ignored' then raise exception 'Sender delivery must not be fabricated';end if;
 if public.claim_contract_notice(order_id)->>'delivery'<>'unconfirmed' then raise exception 'Sender API acceptance changed delivery state';end if;
 update contract_ops.notices set created_at=clock_timestamp()-interval '6 minutes' where id=order_id;
 if public.contract_notice_health() then raise exception 'unconfirmed Sender confirmation was not flagged for manual review';end if;
 if not public.record_contract_payment_incident(false,'evt_fixture','cus_fixture','sub_fixture',false) or not public.record_contract_payment_incident(false,'evt_fixture','cus_fixture','sub_fixture',false) then raise exception 'incident recording failed';end if;
 if public.record_contract_payment_incident(false,'evt_fixture','cus_other','sub_fixture',true) then raise exception 'foreign incident resolution allowed';end if;
 if (select count(*) from contract_ops.payment_incidents)<>1 or not exists(select 1 from contract_ops.payment_incidents where resolved_at is null) then raise exception 'incident replay changed or duplicated';end if;
 if public.contract_notice_health() then raise exception 'unresolved incident was not flagged';end if;
 if exists(select 1 from public.list_contract_notice_candidates()) then raise exception 'failed confirmation automatically queued again';end if;
 if (select count(*) from contract_ops.notices)<>2 then raise exception 'duplicate rows';end if;
end;$checks$;
reset role;
-- Check actual authenticated guard and append-only manual resolution.
set local role authenticated;
select set_config('request.jwt.claim.sub','955c5eb3-9bc5-4296-a8f7-281656d6ac8b',true);
do $denied$
begin
 begin perform public.admin_contract_cases('955c5eb3-9bc5-4296-a8f7-281656d6ac8b');
   raise exception 'non-admin queue access'; exception when insufficient_privilege then null;end;
 begin perform public.admin_resolve_contract_case('955c5eb3-9bc5-4296-a8f7-281656d6ac8b','notice',repeat('a',64),clock_timestamp(),'CASE-001',true);
   raise exception 'non-admin resolution access';exception when insufficient_privilege then null;end;
end;$denied$;
select set_config('request.jwt.claim.sub','73b05ab6-bfc2-492f-8571-12c98a459dfb',true);
do $admin$
declare r record; actor uuid:='73b05ab6-bfc2-492f-8571-12c98a459dfb';
begin
 if not public.is_admin() then raise exception 'fixture admin unverified';end if;
 select * into r from public.admin_contract_cases(actor) where kind='notice' limit 1;
 if not found or r.id<>order_id or r.state<>'unconfirmed' or r.recipient<>addr then raise exception 'unconfirmed confirmation missing from manual queue';end if;
 if public.admin_resolve_contract_case(actor,r.kind,r.id,r.version-interval '1 second','CASE-DELIVERY-001',true)<>'conflict' then raise exception 'stale delivery follow-up allowed';end if;
 begin perform public.admin_resolve_contract_case(actor,r.kind,r.id,r.version,'CASE-DELIVERY-001',false);raise exception 'unconfirmed delivery follow-up';exception when invalid_parameter_value then null;end;
 if public.admin_resolve_contract_case(actor,r.kind,r.id,r.version,'CASE-DELIVERY-001',true)<>'updated' then raise exception 'delivery follow-up failed';end if;
 if public.admin_resolve_contract_case(actor,r.kind,r.id,r.version,'CASE-DELIVERY-001',true)<>'conflict' then raise exception 'duplicate delivery follow-up';end if;
 select * into r from public.admin_contract_cases(actor) where kind='incident' limit 1;
 if not found or r.state<>'unverified_payment' or r.recipient is not null or r.reference<>'sub_fixture' or r.livemode then raise exception 'wrong incident case';end if;
 if public.admin_resolve_contract_case(actor,r.kind,r.id,r.version-interval '1 second','CASE-001',true)<>'conflict' then raise exception 'stale manual resolution allowed';end if;
 begin perform public.admin_resolve_contract_case(actor,r.kind,r.id,r.version,'CASE-001',false);raise exception 'unconfirmed manual resolution';exception when invalid_parameter_value then null;end;
 if public.admin_resolve_contract_case(actor,r.kind,r.id,r.version,'CASE-001',true)<>'updated' then raise exception 'manual resolution failed';end if;
 if public.admin_resolve_contract_case(actor,r.kind,r.id,r.version,'CASE-001',true)<>'conflict' then raise exception 'duplicate manual resolution';end if;
 if exists(select 1 from public.admin_contract_cases(actor)) then raise exception 'resolved cases still open';end if;
end;$admin$;
reset role;
set local role service_role;
do $followup$
begin
 if not public.contract_notice_health() then raise exception 'audited follow-up did not recover health';end if;
 if exists(select 1 from contract_ops.notices where delivery='failed') or
   (select count(*) from contract_ops.resolutions where evidence_reference='CASE-001' and actor_id='73b05ab6-bfc2-492f-8571-12c98a459dfb' and kind='incident')<>1 then raise exception 'manual incident resolution overwrote evidence';end if;
end;$followup$;
reset role;
delete from auth.users where id='d551e4e6-17e4-4cc7-9376-75546e17a731';
do $retention$
begin
 if (select count(*) from contract_ops.notices)<>2 then raise exception 'account deletion erased contract evidence';end if;
end;$retention$;
rollback;
