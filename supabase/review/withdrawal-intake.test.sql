-- Execute only after loading review SQL into an isolated empty test database.
-- Never use this script in production. All fixtures roll back.
begin;
set local role service_role;
do $test$
declare
  a uuid:='12d708f0-c353-4ec1-9af0-47f81c2f115e';
  b uuid:='12d708f0-c353-4ec1-9af0-47f81c2f115f';
  result jsonb; first_result jsonb; claim jsonb; first_claim jsonb;
  body_a text:='{"from":"Swatchwell <swatchwell@veyca.dev>","to":["test@example.invalid"],"subject":"Receipt subject","text":"Original receipt"}';
  changed_body text:='{"from":"Swatchwell <swatchwell@veyca.dev>","to":["test@example.invalid"],"subject":"Updated copy","text":"Updated receipt"}';
  malformed_body text;
begin
  first_result:=public.record_withdrawal_request(a,'nl','Test Consumer','INV-001','test@example.invalid');
  if first_result->>'status'<>'recorded' then raise exception 'record failed';end if;
  result:=public.record_withdrawal_request(a,'nl','Test Consumer','INV-001','test@example.invalid');
  if result->>'submitted_at' is distinct from first_result->>'submitted_at' then raise exception 'submission time changed';end if;
  result:=public.record_withdrawal_request(a,'nl','Other Consumer','INV-001','test@example.invalid');
  if result->>'status'<>'conflict' or result ? 'submitted_at' then raise exception 'conflicting replay disclosed data';end if;
  foreach malformed_body in array array['not json','null','[]','"scalar"','{}',
    (body_a::jsonb-'text')::text,(body_a::jsonb||'{"bcc":["other@example.invalid"]}'::jsonb)::text,
    (body_a::jsonb||'{"from":"other@example.invalid"}'::jsonb)::text,
    (body_a::jsonb||jsonb_build_object('subject',E'bad\nsubject'))::text] loop
    result:=public.claim_withdrawal_receipt(a,'nl','Test Consumer','INV-001','test@example.invalid',malformed_body);
    if result->>'status'<>'pending' or (select receipt_attempts<>0 or receipt_body is not null from public.withdrawal_requests where id=a) then raise exception 'invalid body consumed claim';end if;
  end loop;
  claim:=public.claim_withdrawal_receipt(a,'nl','Test Consumer','INV-001','test@example.invalid',body_a);
  if claim->>'status'<>'claimed' or claim->>'receipt_body' is distinct from body_a then raise exception 'claim did not freeze body';end if;
  if (select receipt_body from public.withdrawal_requests where id=a) is distinct from body_a then raise exception 'body not persisted before send';end if;
  result:=public.claim_withdrawal_receipt(a,'nl','Test Consumer','INV-001','test@example.invalid',changed_body);
  if result->>'status'<>'pending' then raise exception 'duplicate lease';end if;
  result:=public.claim_withdrawal_receipt(a,'nl','Other Consumer','INV-001','test@example.invalid',changed_body);
  if result is distinct from '{"status":"conflict"}'::jsonb then raise exception 'claim conflict disclosed receipt';end if;
  if public.finish_withdrawal_receipt(a,(claim->>'claim')::timestamptz-interval '1 second','email_wrong') then raise exception 'stale marker accepted';end if;
  first_claim:=claim;
  update public.withdrawal_requests set receipt_claimed_at=clock_timestamp()-interval '61 seconds' where id=a;
  claim:=public.claim_withdrawal_receipt(a,'nl','Test Consumer','INV-001','test@example.invalid',changed_body);
  if claim->>'status'<>'claimed' or claim->>'receipt_body' is distinct from body_a then raise exception 'retry changed original provider body';end if;
  if public.finish_withdrawal_receipt(a,(first_claim->>'claim')::timestamptz,'email_stale') then raise exception 'replaced lease marker accepted';end if;
  if not public.finish_withdrawal_receipt(a,(claim->>'claim')::timestamptz,'email_fixture') then raise exception 'marker failed';end if;
  result:=public.claim_withdrawal_receipt(a,'nl','Test Consumer','INV-001','test@example.invalid',changed_body);
  if result->>'status'<>'accepted' then raise exception 'sent receipt retried';end if;
  perform public.record_withdrawal_request(b,'nl','Second Consumer','INV-002','second@example.invalid');
  result:=public.claim_withdrawal_receipt(b,'nl','Second Consumer','INV-002','second@example.invalid',body_a);
  if result->>'status'<>'pending' or (select receipt_attempts<>0 or receipt_body is not null from public.withdrawal_requests where id=b) then raise exception 'misaddressed body accepted';end if;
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
    has_function_privilege('anon','public.claim_withdrawal_receipt(uuid,text,text,text,text,text)','execute') or
    has_function_privilege('authenticated','public.claim_withdrawal_receipt(uuid,text,text,text,text,text)','execute') or
    has_function_privilege('authenticated','public.list_withdrawal_receipt_candidates()','execute') then raise exception 'public access granted';end if;
end
$privileges$;
rollback;
