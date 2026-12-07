-- ISOLATED TEST DATABASE ONLY. Apply review SQL first. All fixtures roll back.
begin;
insert into auth.users(id,email,raw_user_meta_data,email_confirmed_at) values
 ('8ba153e0-9c70-4ff0-8ff1-f3c799d4fa01','wear-fixture-a@example.invalid','{}',now()),
 ('8ba153e0-9c70-4ff0-8ff1-f3c799d4fa02','wear-fixture-b@example.invalid','{}',now()),
 ('8ba153e0-9c70-4ff0-8ff1-f3c799d4fa03','wear-fixture-free@example.invalid','{}',now());
update public.profiles set premium_source='admin' where id in ('8ba153e0-9c70-4ff0-8ff1-f3c799d4fa01','8ba153e0-9c70-4ff0-8ff1-f3c799d4fa02');
set local role service_role;
do $test$
declare
 a constant uuid:='8ba153e0-9c70-4ff0-8ff1-f3c799d4fa01';
 b constant uuid:='8ba153e0-9c70-4ff0-8ff1-f3c799d4fa02';
 free constant uuid:='8ba153e0-9c70-4ff0-8ff1-f3c799d4fa03';
 o1 constant uuid:='8ba153e0-9c70-4ff0-8ff1-f3c799d4fb01';
 o2 constant uuid:='8ba153e0-9c70-4ff0-8ff1-f3c799d4fb02';
 old_outfit constant uuid:='8ba153e0-9c70-4ff0-8ff1-f3c799d4fb03';
 d constant date:='2026-01-01';
 next_day constant date:='2026-01-02';
 other_day constant date:='2026-01-03';
 g uuid; result jsonb;
begin
 -- Seed legacy rows explicitly; no links are reconstructed.
 insert into public.user_garment_wear_events(user_id,item_id,worn_on,legacy_unknown,manual_support) values(a,'legacy',d,true,false);
 insert into public.user_outfit_wear_events(id,user_id,item_ids,worn_on,legacy_unknown) values(old_outfit,a,array['legacy'],d,true);
 if public.wear_history_revision(a,a)<>0 then raise exception 'initial revision wrong';end if;
 begin
   perform public.mutate_wear_history(a,b,0,'garment_reset');
   raise exception 'wrong account accepted';
 exception when insufficient_privilege then null;end;
 begin
   perform public.mutate_wear_history(free,free,0,'manual_add',null,array['x'],null,d);
   raise exception 'free account accepted';
 exception when insufficient_privilege then null;end;
 result:=public.mutate_wear_history(a,a,0,'outfit_add',o1,array['shared','only1','legacy'],null,d);
 if result->>'status' is distinct from 'applied' then raise exception 'first outfit not applied';end if;
 result:=public.mutate_wear_history(a,a,1,'outfit_add',o2,array['shared','only2'],null,d);
 if result->>'status' is distinct from 'applied' then raise exception 'second outfit not applied';end if;
 result:=public.mutate_wear_history(a,a,2,'manual_add',null,array['only1'],null,d);
 if result->>'status' is distinct from 'applied' then raise exception 'manual support not applied';end if;
 result:=public.mutate_wear_history(a,a,3,'manual_add',null,array['shared'],null,next_day);
 if result->>'status' is distinct from 'applied' then raise exception 'target day missing';end if;
 result:=public.mutate_wear_history(a,a,3,'outfit_remove',o1);
 if result->>'status' is distinct from 'conflict' then raise exception 'stale request accepted';end if;
 result:=public.mutate_wear_history(a,a,4,'outfit_move',o1,null,null,next_day);
 if result->>'status' is distinct from 'applied' then raise exception 'move failed';end if;
 if not exists(select 1 from public.user_garment_wear_events where user_id=a and item_id='shared' and worn_on=d)
   or not exists(select 1 from public.user_garment_wear_events where user_id=a and item_id='only1' and worn_on=d and manual_support)
   or not exists(select 1 from public.user_garment_wear_events where user_id=a and item_id='legacy' and worn_on=d and legacy_unknown) then raise exception 'old supported data lost';end if;
 if (select count(*) from public.user_garment_wear_events where user_id=a and item_id='shared' and worn_on=next_day)<>1 then raise exception 'duplicate target';end if;
 result:=public.mutate_wear_history(a,a,5,'outfit_remove',o1);
 if result->>'status' is distinct from 'applied' then raise exception 'delete failed';end if;
 if exists(select 1 from public.user_garment_wear_events where user_id=a and item_id in ('legacy','only1') and worn_on=next_day) then raise exception 'unreferenced aggregates kept';end if;
 if not exists(select 1 from public.user_garment_wear_events where user_id=a and item_id='shared' and worn_on=next_day and manual_support) then raise exception 'manual target lost';end if;
 select id into strict g from public.user_garment_wear_events where user_id=a and item_id='only2' and worn_on=d;
 result:=public.mutate_wear_history(a,a,6,'garment_remove',g);
 if result->>'status' is distinct from 'applied' then raise exception 'explicit garment removal failed';end if;
 result:=public.mutate_wear_history(a,a,7,'outfit_move',o2,null,null,other_day);
 if result->>'status' is distinct from 'applied' or exists(select 1 from public.user_garment_wear_events where user_id=a and item_id='only2') then raise exception 'removed garment resurrected';end if;
 result:=public.mutate_wear_history(a,a,8,'outfit_remove',old_outfit);
 if (result->>'legacy_preserved')::boolean is distinct from true or not exists(select 1 from public.user_garment_wear_events where user_id=a and item_id='legacy' and worn_on=d) then raise exception 'legacy data lost';end if;
 result:=public.mutate_wear_history(b,b,0,'outfit_remove',o2);
 if result->>'status' is distinct from 'not_found' then raise exception 'foreign outfit accessible';end if;
 -- A duplicate outfit ID must roll back the mutation and keep the revision.
 begin
   perform public.mutate_wear_history(a,a,9,'outfit_add',o2,array['new-item'],null,d);
   raise exception 'duplicate outfit accepted';
 exception when unique_violation then null;end;
 if public.wear_history_revision(a,a)<>9 or exists(select 1 from public.user_garment_wear_events where user_id=a and item_id='new-item') then raise exception 'partial duplicate mutation';end if;
 result:=public.mutate_wear_history(a,a,9,'garment_reset');
 if result->>'status' is distinct from 'applied' or exists(select 1 from public.user_garment_wear_events where user_id=a) then raise exception 'reset failed';end if;
 result:=public.mutate_wear_history(a,a,10,'outfit_move',o2,null,null,next_day);
 if result->>'status' is distinct from 'applied' or exists(select 1 from public.user_garment_wear_events where user_id=a) then raise exception 'reset data resurrected';end if;
 -- Lost response retry must not repeat a command after the revision advanced.
 result:=public.mutate_wear_history(a,a,9,'garment_reset');
 if result->>'status' is distinct from 'conflict' then raise exception 'old reset retried';end if;
end
$test$;
reset role;
do $privileges$
begin
 if has_table_privilege('authenticated','public.user_garment_wear_events','INSERT')
   or has_table_privilege('authenticated','public.user_outfit_wear_events','UPDATE')
   or has_table_privilege('authenticated','public.outfit_wear_contributions','SELECT')
   or has_table_privilege('anon','public.wear_history_versions','SELECT')
   or has_function_privilege('authenticated','public.mutate_wear_history(uuid,uuid,bigint,text,uuid,text[],text,date)','EXECUTE')
   or has_function_privilege('anon','public.wear_history_revision(uuid,uuid)','EXECUTE') then raise exception 'unexpected public privilege';end if;
end
$privileges$;
rollback;
