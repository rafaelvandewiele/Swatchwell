-- Disposable integration only. Serialize account confirmation claims and roll back all fixture data.
begin;
do $permissions$
begin
 if has_function_privilege('anon','public.claim_account_deletion_email(uuid,text,timestamptz)','execute')
 or has_function_privilege('authenticated','public.claim_account_deletion_email(uuid,text,timestamptz)','execute')
 or not has_function_privilege('service_role','public.claim_account_deletion_email(uuid,text,timestamptz)','execute') then
   raise exception 'account deletion email claim permissions regression';
 end if;
end;$permissions$;
insert into auth.users(id,email,email_confirmed_at)
 values('b27bc90e-c9ce-4b68-a858-1f93a1824a35','deletion-claim-fixture@example.invalid',clock_timestamp());
set local role service_role;
do $claims$
declare first jsonb; second jsonb;
begin
 first:=public.claim_account_deletion_email('b27bc90e-c9ce-4b68-a858-1f93a1824a35',repeat('a',64),clock_timestamp()+interval '30 minutes');
 second:=public.claim_account_deletion_email('b27bc90e-c9ce-4b68-a858-1f93a1824a35',repeat('b',64),clock_timestamp()+interval '30 minutes');
 if first->>'status'<>'created' or second->>'status'<>'recent' then raise exception 'duplicate deletion email claim was allowed';end if;
 if (select count(*) from public.account_deletion_requests where user_id='b27bc90e-c9ce-4b68-a858-1f93a1824a35')<>1
   or not exists(select 1 from public.account_deletion_requests where token_hash=repeat('a',64)) then
   raise exception 'account deletion claim persisted an incorrect token';
 end if;
 if public.claim_account_deletion_email('b27bc90e-c9ce-4b68-a858-1f93a1824a35','invalid',clock_timestamp()+interval '30 minutes')->>'status'<>'invalid' then
   raise exception 'malformed deletion token accepted';
 end if;
end;$claims$;
reset role;
rollback;
