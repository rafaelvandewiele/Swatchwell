-- Isolated local database only; synthetic test records are rolled back.
begin;
insert into auth.users(id,email,raw_user_meta_data,email_confirmed_at) values
 ('cf6a5011-2db1-4f3b-8b78-2088f9cf3d01','fixture-settings-one@example.invalid','{"first_name":"Original","last_name":"Person","preferred_language":"en","untouched":"keep"}',now()),
 ('cf6a5011-2db1-4f3b-8b78-2088f9cf3d02','fixture-settings-two@example.invalid','{"first_name":"Other","last_name":"Person","preferred_language":"fr"}',now());
update public.profiles set premium_source='admin' where id='cf6a5011-2db1-4f3b-8b78-2088f9cf3d01';
set local role authenticated;
select set_config('request.jwt.claim.sub','cf6a5011-2db1-4f3b-8b78-2088f9cf3d01',true);
select set_config('request.jwt.claims','{"sub":"cf6a5011-2db1-4f3b-8b78-2088f9cf3d01","role":"authenticated"}',true);
select public.update_my_profile(' TEST ',null,null);
do $check$
begin
  if not exists(select 1 from public.profiles where id=auth.uid() and first_name='TEST' and last_name='Person' and language='en' and premium_source='admin') then raise exception 'name-only patch changed unrelated settings';end if;
  begin
    perform public.update_my_profile(null,null,'invalid');
    raise exception 'invalid locale accepted';
  exception when invalid_parameter_value then null;end;
end
$check$;
select public.update_my_profile(null,'Account','nl');
reset role;
do $sync$
begin
  if not exists(select 1 from auth.users u join public.profiles p on p.id=u.id where u.id='cf6a5011-2db1-4f3b-8b78-2088f9cf3d01' and u.raw_user_meta_data->>'first_name'='TEST' and u.raw_user_meta_data->>'last_name'='Account' and u.raw_user_meta_data->>'name'='TEST Account' and u.raw_user_meta_data->>'full_name'='TEST Account' and u.raw_user_meta_data->>'preferred_language'='nl' and u.raw_user_meta_data->>'untouched'='keep' and p.first_name='TEST' and p.last_name='Account' and p.language='nl' and p.role='user' and p.premium_source='admin') then raise exception 'profile metadata or entitlement changed incorrectly';end if;
  if not exists(select 1 from auth.users u join public.profiles p on p.id=u.id where u.id='cf6a5011-2db1-4f3b-8b78-2088f9cf3d02' and p.first_name='Other' and p.language='fr' and u.raw_user_meta_data->>'preferred_language'='fr') then raise exception 'different account changed';end if;
end
$sync$;
rollback;
