-- Disposable integration only, after contract-notices.sql and contract-recovery.sql.
begin;
do $permissions$
begin
 if has_table_privilege('authenticated','contract_ops.checkout_recoveries','select')
   or has_table_privilege('service_role','contract_ops.checkout_recoveries','insert')
   or has_table_privilege('service_role','contract_ops.checkout_bindings','update')
   or has_table_privilege('service_role','contract_ops.checkout_bindings','delete')
   or has_function_privilege('authenticated','public.select_contract_checkout_attempt(text,boolean,uuid,text,uuid,text,text,text)','execute')
   or has_function_privilege('authenticated','public.reserve_contract_checkout_binding(text,boolean,uuid,text,uuid,text,text,text,text,text)','execute')
   or has_function_privilege('authenticated','public.request_contract_checkout_recovery(text,boolean,uuid,text,uuid,text,text,text)','execute')
   or has_function_privilege('authenticated','contract_ops.approve_checkout_recovery(uuid,text,boolean,text,timestamptz,text,text,text,text,text,boolean,uuid)','execute')
   or has_function_privilege('anon','public.admin_approve_checkout_recovery_request(uuid,text,boolean,uuid,text,boolean)','execute')
   or has_table_privilege('authenticated','contract_ops.checkout_recovery_requests','select')
   or not (select relrowsecurity from pg_class where oid='contract_ops.checkout_recoveries'::regclass)
   or not (select relrowsecurity from pg_class where oid='contract_ops.checkout_bindings'::regclass)
   then raise exception 'recovery permissions';end if;
end;$permissions$;
insert into auth.users(id,email,email_confirmed_at) values
 ('d551e4e6-17e4-4cc7-9376-75546e17a731','contract-fixture@example.invalid',clock_timestamp()),
 ('955c5eb3-9bc5-4296-a8f7-281656d6ac8b','other-fixture@example.invalid',clock_timestamp()),
 ('73b05ab6-bfc2-492f-8571-12c98a459dfb','hello@veyca.dev',clock_timestamp());
insert into public.billing_customers(user_id,stripe_customer_id) values
 ('d551e4e6-17e4-4cc7-9376-75546e17a731','cus_fixture'),
 ('955c5eb3-9bc5-4296-a8f7-281656d6ac8b','cus_other');
-- Keep shared fixture state in transaction-local settings, no real data.
select set_config('test.root',repeat('a',64),true);
select set_config('test.digest',encode(sha256(convert_to('Old packet','UTF8')),'hex'),true);
select set_config('test.newdigest',encode(sha256(convert_to('New packet','UTF8')),'hex'),true);
set local role service_role;
do $first$
declare uid uuid:='d551e4e6-17e4-4cc7-9376-75546e17a731'; lease uuid:='d551e4e6-17e4-4cc7-9376-75546e17a732';
 root text:=current_setting('test.root'); digest text:=current_setting('test.digest'); addr text:='contract-fixture@example.invalid';
 r jsonb; claim jsonb; notice text; v timestamptz; proposal uuid; old_proposal uuid;
begin
 if public.claim_billing_operation(uid,'checkout',lease,null)<>'acquired' then raise exception 'lease failed';end if;
 if public.select_contract_checkout_attempt(root,false,uid,'cus_fixture',lease,addr,'nl',digest)->>'attempt' is distinct from root then raise exception 'first selection';end if;
 if public.select_contract_checkout_attempt(root,false,uid,'cus_other',lease,addr,'nl',digest)->>'status'<>'conflict' then raise exception 'foreign mapping';end if;
 r:=public.stage_contract_notice(root,false,'precontract',uid,'cus_fixture',null,addr,'nl','2026-12-08',digest,'Fixture contract','Old packet');
 notice:=r->>'id';
 if r->>'status'<>'staged' then raise exception 'stage failed';end if;
 if public.reserve_contract_checkout_binding(root,false,uid,'cus_fixture',lease,root,addr,'nl',digest,repeat('b',64))<>'conflict' then raise exception 'unconfirmed binding';end if;
 claim:=public.claim_contract_notice(notice);
 if claim->>'status'<>'claimed' or not public.finish_contract_notice(notice,(claim->>'claim')::timestamptz,'522053a0-81ba-4ebd-bad1-1057d99072d3') then raise exception 'claim failed';end if;
 perform public.record_contract_delivery('522053a0-81ba-4ebd-bad1-1057d99072d3',addr,'swatchwell@veyca.dev','Fixture contract','email.bounced');
 if public.contract_precheckout_state(root,false,uid,'cus_fixture',lease,root,addr,'nl',digest)<>'failed' then raise exception 'failure not visible';end if;
 select case_version into v from contract_ops.notices where id=notice;
 perform set_config('test.notice',notice,true);perform set_config('test.version',v::text,true);
 if public.request_contract_checkout_recovery(root,false,uid,'cus_fixture',lease,addr,'nl',digest)<>'recorded' then raise exception 'request not recorded';end if;
 select version into old_proposal from contract_ops.checkout_recovery_requests where root_attempt=root and not livemode;
 if public.request_contract_checkout_recovery(root,false,uid,'cus_fixture',lease,addr,'fr',current_setting('test.newdigest'))<>'recorded' then raise exception 'changed proposal not recorded';end if;
 select version into proposal from contract_ops.checkout_recovery_requests where root_attempt=root and not livemode;
 if proposal=old_proposal or public.request_contract_checkout_recovery(root,false,uid,'cus_fixture',lease,addr,'fr',current_setting('test.newdigest'))<>'recorded'
   or not exists(select 1 from contract_ops.checkout_recovery_requests where root_attempt=root and version=proposal and reason='delivery_repaired')
   then raise exception 'proposal did not preserve version / bounce reason';end if;
 perform set_config('test.oldproposal',old_proposal::text,true);perform set_config('test.proposal',proposal::text,true);
 if not public.release_billing_operation(uid,lease) then raise exception 'release failed';end if;
end;$first$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','955c5eb3-9bc5-4296-a8f7-281656d6ac8b',true);
do $denial$
begin
 begin perform public.admin_checkout_recovery_requests('955c5eb3-9bc5-4296-a8f7-281656d6ac8b');raise exception 'non-admin queue';exception when insufficient_privilege then null;end;
 begin perform public.admin_approve_checkout_recovery_request('955c5eb3-9bc5-4296-a8f7-281656d6ac8b',current_setting('test.root'),false,current_setting('test.proposal')::uuid,'CASE-001',true);
 raise exception 'non-admin approval';exception when insufficient_privilege then null;end;
end;$denial$;
select set_config('request.jwt.claim.sub','73b05ab6-bfc2-492f-8571-12c98a459dfb',true);
do $approval$
declare actor uuid:='73b05ab6-bfc2-492f-8571-12c98a459dfb'; root text:=current_setting('test.root'); proposal uuid:=current_setting('test.proposal')::uuid; q record;
begin
 select * into q from public.admin_checkout_recovery_requests(actor);
 if not found or q.version is distinct from proposal or q.reason is distinct from 'delivery_repaired' or q.language is distinct from 'fr' or q.old_delivery is distinct from 'failed' then raise exception 'wrong queue case';end if;
 if public.admin_approve_checkout_recovery_request(actor,root,false,current_setting('test.oldproposal')::uuid,'CASE-001',true)<>'conflict' then raise exception 'stale approval';end if;
 begin perform public.admin_approve_checkout_recovery_request(actor,root,false,proposal,'CASE-001',false);raise exception 'unconfirmed approval';exception when invalid_parameter_value then null;end;
 if public.admin_approve_checkout_recovery_request(actor,root,false,proposal,'CASE-001',true)<>'approved' then raise exception 'recovery approval failed';end if;
 if public.admin_approve_checkout_recovery_request(actor,root,false,proposal,'CASE-001',true)<>'conflict' then raise exception 'duplicate approval';end if;
 if exists(select 1 from public.admin_checkout_recovery_requests(actor)) then raise exception 'approved request still visible';end if;
end;$approval$;
reset role;
set local role service_role;
do $replacement$
declare uid uuid:='d551e4e6-17e4-4cc7-9376-75546e17a731'; lease uuid:='d551e4e6-17e4-4cc7-9376-75546e17a733';
 root text:=current_setting('test.root'); digest text:=current_setting('test.newdigest'); addr text:='contract-fixture@example.invalid';
 active text; notice text; r jsonb; claim jsonb; v timestamptz;
begin
 if public.claim_billing_operation(uid,'checkout',lease,null)<>'acquired' then raise exception 'lease failed';end if;
 if public.select_contract_checkout_attempt(root,false,uid,'cus_fixture',lease,addr,'nl',current_setting('test.digest'))->>'status'<>'recovery_required' then raise exception 'stale packet selected';end if;
 r:=public.select_contract_checkout_attempt(root,false,uid,'cus_fixture',lease,addr,'fr',digest);active:=r->>'attempt';
 if r->>'status'<>'selected' or active is null or active=root then raise exception 'replacement not selected';end if;
 if public.select_contract_checkout_attempt(active,false,uid,'cus_fixture',lease,addr,'fr',digest)->>'status'<>'conflict' then raise exception 'child treated as root';end if;
 r:=public.stage_contract_notice(active,false,'precontract',uid,'cus_fixture',null,addr,'fr','2026-12-08',digest,'New fixture contract','New packet');notice:=r->>'id';
 if r->>'status'<>'staged' then raise exception 'replacement stage';end if;
 if public.reserve_contract_checkout_binding(root,false,uid,'cus_fixture',lease,active,addr,'fr',digest,repeat('b',64))<>'conflict' then raise exception 'replacement bypassed delivery';end if;
 -- A late event for old provider cannot authorize the replacement.
 perform public.record_contract_delivery('522053a0-81ba-4ebd-bad1-1057d99072d3',addr,'swatchwell@veyca.dev','Fixture contract','email.delivered');
 if public.contract_precheckout_state(root,false,uid,'cus_fixture',lease,active,addr,'fr',digest)<>'pending' then raise exception 'old event unlocked replacement';end if;
 claim:=public.claim_contract_notice(notice);
 if claim->>'status'<>'claimed' or not public.finish_contract_notice(notice,(claim->>'claim')::timestamptz,'0813cbd2-6ccc-49dd-a085-6d3e89606ee1') then raise exception 'replacement send';end if;
 perform public.record_contract_delivery('0813cbd2-6ccc-49dd-a085-6d3e89606ee1',addr,'swatchwell@veyca.dev','New fixture contract','email.delivered');
 if public.reserve_contract_checkout_binding(root,false,uid,'cus_fixture',lease,active,addr,'fr',digest,repeat('b',64))<>'reserved'
   or public.reserve_contract_checkout_binding(root,false,uid,'cus_fixture',lease,active,addr,'fr',digest,repeat('b',64))<>'reserved'
   or public.reserve_contract_checkout_binding(root,false,uid,'cus_fixture',lease,active,addr,'fr',digest,repeat('c',64))<>'conflict'
   then raise exception 'exact binding not immutable';end if;
 if public.request_contract_checkout_recovery(root,false,uid,'cus_fixture',lease,addr,'nl',current_setting('test.digest'))<>'locked' then raise exception 'recovery after binding permitted';end if;
 if (select count(*) from contract_ops.checkout_bindings)<>1 or (select count(*) from contract_ops.checkout_recoveries)<>1
   or not exists(select 1 from contract_ops.notices where attempt=root and delivery='failed' and packet_sha256=current_setting('test.digest'))
   then raise exception 'original evidence lost or duplicate binding';end if;
 select case_version into v from contract_ops.notices where id=notice;
 perform set_config('test.nextnotice',notice,true);perform set_config('test.nextversion',v::text,true);
 if not public.release_billing_operation(uid,lease) then raise exception 'release failed';end if;
end;$replacement$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','73b05ab6-bfc2-492f-8571-12c98a459dfb',true);
do $fence$
begin
 if public.admin_approve_checkout_recovery_request('73b05ab6-bfc2-492f-8571-12c98a459dfb',current_setting('test.root'),false,current_setting('test.proposal')::uuid,'CASE-002',true)<>'conflict' then raise exception 'recovery after Stripe binding';end if;
end;$fence$;
reset role;
-- Separate undelivered packet-change case, including superseding an unused
-- approval, the two-generation cap, and active/stale lease protection.
set local role service_role;
do $second_root$
declare uid uuid:='955c5eb3-9bc5-4296-a8f7-281656d6ac8b'; lease uuid:='955c5eb3-9bc5-4296-a8f7-281656d6ac8c';
 root text:=repeat('d',64); addr text:='other-fixture@example.invalid'; digest text:=current_setting('test.digest'); proposal uuid;
begin
 if public.claim_billing_operation(uid,'checkout',lease,null)<>'acquired' then raise exception 'second lease';end if;
 if public.stage_contract_notice(root,false,'precontract',uid,'cus_other',null,addr,'nl','2026-12-08',digest,'Old packet','Old packet')->>'status'<>'staged' then raise exception 'second stage';end if;
 if public.request_contract_checkout_recovery(root,false,uid,'cus_other','955c5eb3-9bc5-4296-a8f7-281656d6ac8d',addr,'fr',current_setting('test.newdigest'))<>'unverified' then raise exception 'stale lease allowed';end if;
 if public.request_contract_checkout_recovery(root,false,uid,'cus_other',lease,addr,'fr',current_setting('test.newdigest'))<>'recorded' then raise exception 'packet change request';end if;
 select version into proposal from contract_ops.checkout_recovery_requests where root_attempt=root and not livemode;
 perform set_config('test.secondproposal',proposal::text,true);
end;$second_root$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','73b05ab6-bfc2-492f-8571-12c98a459dfb',true);
do $busy$
begin
 if public.admin_approve_checkout_recovery_request('73b05ab6-bfc2-492f-8571-12c98a459dfb',repeat('d',64),false,current_setting('test.secondproposal')::uuid,'CASE-003',true)<>'conflict' then raise exception 'approval while billing lease active';end if;
end;$busy$;
reset role;
set local role service_role;
select public.release_billing_operation('955c5eb3-9bc5-4296-a8f7-281656d6ac8b','955c5eb3-9bc5-4296-a8f7-281656d6ac8c');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','73b05ab6-bfc2-492f-8571-12c98a459dfb',true);
do $unused_approval$
begin
 if public.admin_approve_checkout_recovery_request('73b05ab6-bfc2-492f-8571-12c98a459dfb',repeat('d',64),false,current_setting('test.secondproposal')::uuid,'CASE-003',true)<>'approved' then raise exception 'packet change not approved';end if;
end;$unused_approval$;
reset role;
set local role service_role;
do $revert$
declare uid uuid:='955c5eb3-9bc5-4296-a8f7-281656d6ac8b'; lease uuid:='955c5eb3-9bc5-4296-a8f7-281656d6ac8e';
 root text:=repeat('d',64); addr text:='other-fixture@example.invalid'; digest text:=current_setting('test.digest'); proposal uuid; active text;
begin
 if public.claim_billing_operation(uid,'checkout',lease,null)<>'acquired' then raise exception 'revert lease';end if;
 active:=public.select_contract_checkout_attempt(root,false,uid,'cus_other',lease,addr,'fr',current_setting('test.newdigest'))->>'attempt';
 if active is null or active=root then raise exception 'first authorization missing';end if;
 if public.select_contract_checkout_attempt(root,false,uid,'cus_other',lease,addr,'nl',digest)->>'status'<>'recovery_required' then raise exception 'unapproved revert selected';end if;
 if public.request_contract_checkout_recovery(root,false,uid,'cus_other',lease,addr,'nl',digest)<>'recorded' then raise exception 'unused approval cannot be superseded';end if;
 select version into proposal from contract_ops.checkout_recovery_requests where root_attempt=root and not livemode;
 if proposal=current_setting('test.secondproposal')::uuid then raise exception 'revert version not changed';end if;
 perform set_config('test.revertproposal',proposal::text,true);perform set_config('test.unusedattempt',active,true);
 if not public.release_billing_operation(uid,lease) then raise exception 'revert release';end if;
end;$revert$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','73b05ab6-bfc2-492f-8571-12c98a459dfb',true);
do $revert_approval$
begin
 if public.admin_approve_checkout_recovery_request('73b05ab6-bfc2-492f-8571-12c98a459dfb',repeat('d',64),false,current_setting('test.revertproposal')::uuid,'CASE-004',true)<>'approved' then raise exception 'revert authorization failed';end if;
end;$revert_approval$;
reset role;
set local role service_role;
do $cap$
declare uid uuid:='955c5eb3-9bc5-4296-a8f7-281656d6ac8b'; lease uuid:='955c5eb3-9bc5-4296-a8f7-281656d6ac8f';
 root text:=repeat('d',64); addr text:='other-fixture@example.invalid'; digest text:=current_setting('test.digest'); active text;
begin
 if public.claim_billing_operation(uid,'checkout',lease,null)<>'acquired' then raise exception 'cap lease';end if;
 active:=public.select_contract_checkout_attempt(root,false,uid,'cus_other',lease,addr,'nl',digest)->>'attempt';
 if active is null or active=root or active=current_setting('test.unusedattempt') then raise exception 'second distinct authorization missing';end if;
 if public.request_contract_checkout_recovery(root,false,uid,'cus_other',lease,addr,'fr',current_setting('test.newdigest'))<>'locked' then raise exception 'generation cap bypass';end if;
 if (select count(*) from contract_ops.checkout_recoveries where root_attempt=root and not livemode)<>2 then raise exception 'unexpected generation count';end if;
 if exists(select 1 from contract_ops.notices where attempt=active or attempt=current_setting('test.unusedattempt')) then raise exception 'operator approval sent or staged mail';end if;
 if not public.release_billing_operation(uid,lease) then raise exception 'cap release';end if;
end;$cap$;
reset role;
rollback;
