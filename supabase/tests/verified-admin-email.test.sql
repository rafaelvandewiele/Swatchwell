-- ISOLATED LOCAL DATABASE ONLY. Synthetic accounts and allowlist entries roll back.
-- Requires the verified-email admin migration, existing Auth schema and billing table.
begin;
insert into private.admin_allowlist(email) values ('fixture-verified-role-a@example.invalid'),('fixture-verified-role-b@example.invalid');
insert into auth.users(id,email,raw_user_meta_data,email_confirmed_at) values
 ('cf6a5011-2db1-4f3b-8b78-2088f9cf3c01','fixture-verified-role-a@example.invalid','{}',now()),
 ('cf6a5011-2db1-4f3b-8b78-2088f9cf3c02','fixture-verified-role-b@example.invalid','{"role":"admin"}',null),
 ('cf6a5011-2db1-4f3b-8b78-2088f9cf3c03','fixture-verified-role-c@example.invalid','{"role":"admin","is_premium":true}',now());
set local role authenticated;
do $check$
begin
 perform set_config('request.jwt.claim.sub','cf6a5011-2db1-4f3b-8b78-2088f9cf3c02',true);
 perform set_config('request.jwt.claims','{"sub":"cf6a5011-2db1-4f3b-8b78-2088f9cf3c02","role":"authenticated"}',true);
 if public.is_admin() then raise exception 'unconfirmed authenticated admin';end if;
 begin
  perform public.admin_set_premium('cf6a5011-2db1-4f3b-8b78-2088f9cf3c03',true);
  raise exception 'unconfirmed admin could grant premium';
 exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub','cf6a5011-2db1-4f3b-8b78-2088f9cf3c01',true);
 perform set_config('request.jwt.claims','{"sub":"cf6a5011-2db1-4f3b-8b78-2088f9cf3c01","role":"authenticated"}',true);
 if not public.is_admin() then raise exception 'verified admin role denied';end if;
 perform public.admin_set_premium('cf6a5011-2db1-4f3b-8b78-2088f9cf3c03',true);
 if not exists(select 1 from public.profiles where id='cf6a5011-2db1-4f3b-8b78-2088f9cf3c03' and premium_source='admin' and role='user') then raise exception 'verified admin grant missing';end if;
 begin
  perform public.admin_set_premium('cf6a5011-2db1-4f3b-8b78-2088f9cf3c03',null);
  raise exception 'null grant accepted';
 exception when invalid_parameter_value then null;end;
end
$check$;
reset role;
-- Confirmation changes must re-evaluate admin status without resetting ordinary Premium.
update auth.users set email_confirmed_at=now() where id='cf6a5011-2db1-4f3b-8b78-2088f9cf3c02';
do $confirm$
begin
 if not exists(select 1 from public.profiles where id='cf6a5011-2db1-4f3b-8b78-2088f9cf3c02' and role='admin' and premium_source='admin' and is_premium) then raise exception 'confirmation did not grant admin';end if;
end
$confirm$;
update auth.users set email_confirmed_at=null where id='cf6a5011-2db1-4f3b-8b78-2088f9cf3c02';
update auth.users set raw_user_meta_data='{"first_name":"Updated"}' where id='cf6a5011-2db1-4f3b-8b78-2088f9cf3c03';
do $preserve$
begin
 if not exists(select 1 from public.profiles where id='cf6a5011-2db1-4f3b-8b78-2088f9cf3c02' and role='user' and premium_source='none') then raise exception 'unverified role retained';end if;
 if not exists(select 1 from public.profiles where id='cf6a5011-2db1-4f3b-8b78-2088f9cf3c03' and role='user' and premium_source='admin') then raise exception 'ordinary manual Premium reset';end if;
end
$preserve$;
rollback;
