-- Review only. The monitor has read-only service-role access to an
-- aggregate health result; no declaration data or mutation is exposed.
grant execute on function withdrawal_ops.assert_receipt_health() to service_role;
grant execute on function withdrawal_ops.assert_delivery_health() to service_role;
create function public.withdrawal_monitor_health()
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  if current_user<>'service_role' then
    raise exception 'service role required' using errcode='42501';
  end if;
  begin
    perform withdrawal_ops.assert_receipt_health();
    perform withdrawal_ops.assert_delivery_health();
    -- An operator review older than 24 hours requires attention. This
    -- operational threshold does not replace statutory response deadlines.
    if exists(select 1 from public.withdrawal_requests w where w.review_status<>'resolved'
      and w.submitted_at<clock_timestamp()-interval '24 hours') then return false;end if;
    return true;
  exception when others then
    -- Do not propagate database internals to the external monitor.
    return false;
  end;
end;$$;
revoke all on function public.withdrawal_monitor_health() from public,anon,authenticated;
grant execute on function public.withdrawal_monitor_health() to service_role;
