-- Isolated PostgreSQL/PGlite only. Requires atomic-wear-history.sql.
begin;
insert into auth.users(id,email,raw_user_meta_data,email_confirmed_at) values
 ('8ba153e0-9c70-4ff0-8ff1-f3c799d4fc01','wear-plan-a@example.invalid','{}',now()),
 ('8ba153e0-9c70-4ff0-8ff1-f3c799d4fc02','wear-plan-b@example.invalid','{}',now()),
 ('8ba153e0-9c70-4ff0-8ff1-f3c799d4fc03','wear-plan-free@example.invalid','{}',now());
update public.profiles set premium_source='admin' where id in ('8ba153e0-9c70-4ff0-8ff1-f3c799d4fc01','8ba153e0-9c70-4ff0-8ff1-f3c799d4fc02');
-- Synthetic historical plan: day 1 unmarked, day 2 legacy-marked.
insert into public.user_weekly_plans(id,user_id,week_start,days)
select '8ba153e0-9c70-4ff0-8ff1-f3c799d4fd01','8ba153e0-9c70-4ff0-8ff1-f3c799d4fc01','2026-01-05',
 jsonb_agg(jsonb_build_object('date',to_char(date '2026-01-05'+n,'YYYY-MM-DD'),'item_ids',jsonb_build_array('shared','planner-only'),
 'worn_at',case when n=1 then '2026-01-06T08:00:00Z' else null end,'occasion','Everyday','weather','Any weather','pinned',false) order by n)
from generate_series(0,6)n;
insert into public.user_garment_wear_events(user_id,item_id,worn_on,legacy_unknown)
values('8ba153e0-9c70-4ff0-8ff1-f3c799d4fc01','legacy',date '2026-01-06',true);
set local role service_role;
do $test$
declare
 a constant uuid:='8ba153e0-9c70-4ff0-8ff1-f3c799d4fc01';
 b constant uuid:='8ba153e0-9c70-4ff0-8ff1-f3c799d4fc02';
 free constant uuid:='8ba153e0-9c70-4ff0-8ff1-f3c799d4fc03';
 plan constant uuid:='8ba153e0-9c70-4ff0-8ff1-f3c799d4fd01';
 outfit constant uuid:='8ba153e0-9c70-4ff0-8ff1-f3c799d4fd02';
 other constant uuid:='8ba153e0-9c70-4ff0-8ff1-f3c799d4fd03';
 d constant date:='2026-01-05';
 r jsonb; page jsonb; cursor_id uuid;
begin
 r:=public.mutate_wear_history(a,a,0,'manual_add',null,array['shared'],null,d);
 if r->>'status' is distinct from 'applied' then raise exception 'manual seed failed';end if;
 r:=public.mutate_weekly_plan_wear(a,a,1,'planner_mark',plan,1,d,outfit,array['shared','planner-only'],'fixture');
 if r->>'status' is distinct from 'conflict' then raise exception 'stale plan accepted';end if;
 r:=public.mutate_weekly_plan_wear(a,a,1,'planner_mark',plan,0,d,outfit,array['other'],'fixture');
 if r->>'status' is distinct from 'conflict' then raise exception 'wrong day items accepted';end if;
 r:=public.mutate_weekly_plan_wear(a,a,1,'planner_mark',plan,0,d,outfit,array['shared','planner-only'],'fixture');
 if r->>'status' is distinct from 'applied' or (r->>'revision')::int<>2 then raise exception 'planner mark failed';end if;
 if not exists(select 1 from public.weekly_plan_wear_links where user_id=a and plan_id=plan and outfit_id=outfit and day_date=d)
  or not exists(select 1 from public.user_weekly_plans where id=plan and plan_revision=1 and days->0->>'worn_at' is not null) then raise exception 'non-atomic mark';end if;
 r:=public.mutate_wear_history(a,a,2,'outfit_add',other,array['shared'],null,d);
 if r->>'status' is distinct from 'applied' then raise exception 'other outfit seed failed';end if;
 r:=public.mutate_wear_history(a,a,3,'outfit_remove',outfit);
 if r->>'status' is distinct from 'planner_linked' then raise exception 'planner link bypassed';end if;
 r:=public.mutate_wear_history(a,a,3,'outfit_move',outfit,null,null,d+1);
 if r->>'status' is distinct from 'planner_linked' then raise exception 'planner date bypassed';end if;
 r:=public.mutate_weekly_plan_wear(b,b,0,'planner_undo',plan,1,d);
 if r->>'status' is distinct from 'not_found' then raise exception 'other account plan accessible';end if;
 begin
  perform public.mutate_weekly_plan_wear(free,free,0,'planner_undo',plan,1,d);
  raise exception 'free plan access accepted';
 exception when insufficient_privilege then null;end;
 r:=public.mutate_weekly_plan_wear(a,a,3,'planner_undo',plan,1,d);
 if r->>'status' is distinct from 'applied' or r->>'entry_id' is not null then raise exception 'planner undo failed';end if;
 if exists(select 1 from public.user_outfit_wear_events where id=outfit)
  or exists(select 1 from public.weekly_plan_wear_links where outfit_id=outfit)
  or exists(select 1 from public.user_garment_wear_events where user_id=a and item_id='planner-only')
  or not exists(select 1 from public.user_outfit_wear_events where id=other)
  or not exists(select 1 from public.user_garment_wear_events where user_id=a and item_id='shared' and manual_support)
  or not exists(select 1 from public.user_weekly_plans where id=plan and plan_revision=2 and days->0->>'worn_at' is null)
  then raise exception 'undo removed other data or left marker';end if;
 r:=public.mutate_weekly_plan_wear(a,a,4,'planner_undo',plan,2,d+1);
 if r->>'status' is distinct from 'applied' or (r->>'legacy_preserved')::boolean is distinct from true
  or not exists(select 1 from public.user_garment_wear_events where user_id=a and item_id='legacy') then raise exception 'legacy undo lost records';end if;
 -- Failed nested insertion rolls back the plan marker, link and version.
 begin
  perform public.mutate_weekly_plan_wear(a,a,5,'planner_mark',plan,3,d,other,array['shared','planner-only'],'duplicate');
  raise exception 'duplicate outfit accepted';
 exception when unique_violation then null;end;
 if public.wear_history_revision(a,a)<>5 or not exists(select 1 from public.user_weekly_plans where id=plan and plan_revision=3 and days->0->>'worn_at' is null)
  or exists(select 1 from public.weekly_plan_wear_links where plan_id=plan) then raise exception 'partial plan write';end if;
 r:=public.mutate_weekly_plan_wear(a,a,5,'planner_mark',plan,3,d,outfit,array['shared','planner-only'],'fixture');
 if r->>'status' is distinct from 'applied' then raise exception 'second mark failed';end if;

 -- Bounded, revision-pinned pages; synthetic rows are initial fixtures only.
 insert into public.user_garment_wear_events(user_id,item_id,worn_on,manual_support)
 select a,'page-fixture-'||n,d,true from generate_series(1,251)n;
 insert into public.user_garment_wear_events(user_id,item_id,worn_on,manual_support) values(b,'foreign-fixture',d,true);
 page:=public.wear_history_page(a,a,'garment');
 if page->>'status' is distinct from 'ok' or jsonb_array_length(page->'rows')<>250 or page->>'next_after_id' is null then raise exception 'first page malformed';end if;
 cursor_id:=(page->>'next_after_id')::uuid;
 if exists(select 1 from jsonb_array_elements(page->'rows') x where x->>'item_id'='foreign-fixture') then raise exception 'foreign data on page';end if;
 page:=public.wear_history_page(a,a,'garment',6,cursor_id);
 if page->>'status' is distinct from 'ok' or page->>'next_after_id' is not null or jsonb_array_length(page->'rows')<1 then raise exception 'last page malformed';end if;
 r:=public.mutate_wear_history(a,a,6,'manual_add',null,array['new-page-item'],null,d);
 if r->>'status' is distinct from 'applied' then raise exception 'page change failed';end if;
 page:=public.wear_history_page(a,a,'garment',6,cursor_id);
 if page->>'status' is distinct from 'conflict' then raise exception 'mixed revision page accepted';end if;
 begin
  perform public.wear_history_page(a,b,'garment');
  raise exception 'foreign actor page accepted';
 exception when insufficient_privilege then null;end;
 begin
  perform public.wear_history_page(free,free,'outfit');
  raise exception 'free page accepted';
 exception when insufficient_privilege then null;end;
end
$test$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','8ba153e0-9c70-4ff0-8ff1-f3c799d4fc01',true);
do $direct$
declare plan constant uuid:='8ba153e0-9c70-4ff0-8ff1-f3c799d4fd01'; changed integer;
begin
 begin
  update public.user_weekly_plans set days=jsonb_set(days,'{0,worn_at}','null'::jsonb) where id=plan;
  raise exception 'direct worn-marker clear accepted';
 exception when insufficient_privilege then null;end;
 begin
  update public.user_weekly_plans set days=jsonb_set(days,'{0,item_ids}','["changed"]'::jsonb) where id=plan;
  raise exception 'direct worn item replacement accepted';
 exception when insufficient_privilege then null;end;
 begin
  delete from public.user_weekly_plans where id=plan;
  raise exception 'direct worn plan deletion accepted';
 exception when insufficient_privilege then null;end;
 update public.user_weekly_plans set days=jsonb_set(days,'{0,occasion}','"Formal"'::jsonb) where id=plan and plan_revision=4;
 get diagnostics changed=row_count;if changed<>1 then raise exception 'ordinary plan update failed';end if;
 update public.user_weekly_plans set days=jsonb_set(days,'{0,occasion}','"Sport"'::jsonb) where id=plan and plan_revision=4;
 get diagnostics changed=row_count;if changed<>0 then raise exception 'stale plan CAS accepted';end if;
end
$direct$;
reset role;
update public.profiles set premium_source='none' where id='8ba153e0-9c70-4ff0-8ff1-f3c799d4fc01';
set local role service_role;
do $lost$
begin
 begin
  perform public.mutate_weekly_plan_wear('8ba153e0-9c70-4ff0-8ff1-f3c799d4fc01','8ba153e0-9c70-4ff0-8ff1-f3c799d4fc01',7,'planner_undo','8ba153e0-9c70-4ff0-8ff1-f3c799d4fd01',5,date '2026-01-05');
  raise exception 'lost Premium still mutated plan';
 exception when insufficient_privilege then null;end;
end
$lost$;
reset role;
do $privileges$
begin
 if has_function_privilege('authenticated','public.mutate_weekly_plan_wear(uuid,uuid,bigint,text,uuid,bigint,date,uuid,text[],text)','EXECUTE')
  or has_function_privilege('anon','public.wear_history_page(uuid,uuid,text,bigint,uuid)','EXECUTE')
  or has_table_privilege('authenticated','public.weekly_plan_wear_links','SELECT') then raise exception 'public internal access';end if;
end
$privileges$;
delete from auth.users where id='8ba153e0-9c70-4ff0-8ff1-f3c799d4fc01';
do $cascade$
begin
 if exists(select 1 from public.weekly_plan_wear_links where user_id='8ba153e0-9c70-4ff0-8ff1-f3c799d4fc01')
  or exists(select 1 from public.wear_history_versions where user_id='8ba153e0-9c70-4ff0-8ff1-f3c799d4fc01')
  or exists(select 1 from public.outfit_wear_contributions where user_id='8ba153e0-9c70-4ff0-8ff1-f3c799d4fc01') then raise exception 'account deletion left internal records';end if;
end
$cascade$;
rollback;
