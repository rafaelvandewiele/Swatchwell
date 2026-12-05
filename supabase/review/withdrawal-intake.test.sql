-- Execute only after loading review SQL into an isolated empty test database.
-- Never use this script in production. All fixtures roll back.
begin;
set local role service_role;
do $test$
declare
  a uuid:='12d708f0-c353-4ec1-9af0-47f81c2f115e';
  b uuid:='12d708f0-c353-4ec1-9af0-47f81c2f115f';
  result jsonb; first_result jsonb; claim jsonb;
begin
  first_result:=public.record_withdrawal_request(a,'nl','Test Consumer','INV-001','test@example.invalid');
  if first_result->>'status'<>'recorded' then raise exception 'record failed';end if;
  result:=public.record_withdrawal_request(a,'nl','Test Consumer','INV-001','test@example.invalid');
  if result->>'submitted_at' is distinct from first_result->>'submitted_at' then raise exception 'submission time changed';end if;
  result:=public.record_withdrawal_request(a,'nl','Other Consumer','INV-001','test@example.invalid');
  if result->>'status'<>'conflict' or result ? 'submitted_at' then raise exception 'conflicting replay disclosed data';end if;
  claim:=public.claim_withdrawal_receipt(a,'nl','Test Consumer','INV-001','test@example.invalid');
  if claim->>'status'<>'claimed' then raise exception 'claim failed';end if;
  result:=public.claim_withdrawal_receipt(a,'nl','Test Consumer','INV-001','test@example.invalid');
  if result->>'status'<>'pending' then raise exception 'duplicate lease';end if;
  if public.finish_withdrawal_receipt(a,(claim->>'claim')::timestamptz-interval '1 second','email_wrong') then raise exception 'stale marker accepted';end if;
  if not public.finish_withdrawal_receipt(a,(claim->>'claim')::timestamptz,'email_fixture') then raise exception 'marker failed';end if;
  result:=public.claim_withdrawal_receipt(a,'nl','Test Consumer','INV-001','test@example.invalid');
  if result->>'status'<>'accepted' then raise exception 'sent receipt retried';end if;
  perform public.record_withdrawal_request(b,'nl','Second Consumer','INV-002','second@example.invalid');
  if not exists(select 1 from public.list_withdrawal_receipt_candidates() where id=b) then raise exception 'pending candidate absent';end if;
  if exists(select 1 from public.list_withdrawal_receipt_candidates() where id=a) then raise exception 'accepted candidate included';end if;
  if (public.withdrawal_queue_health()->>'pending_receipts')::integer<1 then raise exception 'pending queue health missing';end if;
end
$test$;
reset role;
do $privileges$
begin
  if has_table_privilege('anon','public.withdrawal_requests','select') or has_table_privilege('authenticated','public.withdrawal_requests','select') or
    has_table_privilege('anon','public.withdrawal_requests','insert') or has_table_privilege('authenticated','public.withdrawal_requests','insert') or
    has_function_privilege('anon','public.record_withdrawal_request(uuid,text,text,text,text)','execute') or
    has_function_privilege('authenticated','public.list_withdrawal_receipt_candidates()','execute') then raise exception 'public access granted';end if;
end
$privileges$;
rollback;
