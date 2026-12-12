-- Add the native scheduler and HTTP transport; no jobs or requests are created.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
-- These internal schemas must not be callable by application clients or expose
-- queued Authorization headers. Preserve administrative/provider roles.
revoke all on schema net, cron from public, anon, authenticated;
revoke all on all tables in schema net, cron from public, anon, authenticated;
revoke all on all sequences in schema net, cron from public, anon, authenticated;
revoke all on all functions in schema net, cron from public, anon, authenticated;
