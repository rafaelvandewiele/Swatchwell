# Withdrawal scheduler: one-use ticket release candidate

Status: review only. The existing production database has pg_cron and pg_net installed, but no scheduled jobs. The public intake is intentionally disabled. No recurring invocation or production schema change is made by this branch.

## Why this design
Supabase manages the net schema grants; ordinary database roles had privileges on its unlogged request and response tables despite attempted revocation. Do not copy a persistent Edge Function secret into a queued HTTP request. The proposed operator-only issuer generates a cryptographically random 256-bit ticket, stores only its SHA-256 digest in a dedicated isolated schema and sends a one-use UUID/proof pair with a 90-second deadline. Service-role-only, invoker RPCs atomically claim and complete it. The scheduler has no consumer-data input, and the worker returns only an opaque success boolean for scheduled calls. Manual secret-authenticated calls remain supported. An intercepted ticket could only trigger the already authorised bounded receipt job once before expiry; it grants no consumer-data access. Delayed or missing dispatch is detectable in the private ledger. The worker does not trust net response rows for monitoring. No static secret is copied from Edge Functions into Vault, cron SQL or the request queue. The scheduler records configuration presence, not credential validity. In an enabled worker that presence report is diagnostic only: a missing intake flag or Turnstile credential must not interrupt acknowledgement of accepted declarations. It retains operational metadata for seven days, no declaration text or email addresses.

## Validation and release gates
1. Run the existing isolated withdrawal integration and the new scheduler tests, including actual database permissions and independent concurrent claims. Verify the review SQL and privileges on the actual PostgreSQL/Supabase version; do not assume pg_net is inaccessible through the API. Create a timestamped migration only after validation. Keep both activation flags false.
2. Deploy the reviewed worker with the matching schema. The operator-only enqueue function accepts only a hosted Supabase project origin; supply the exact current project URL, never a third-party endpoint. Execute a single controlled invocation with WITHDRAWAL_WORKER_ENABLED=false. Confirm a private ledger entry with outcome=disabled, configured=true, no receipt sends and no withdrawal rows. This checks presence only, not a valid Turnstile credential or Resend key. Reject malformed, expired and replayed tickets.
3. Verify genuine Turnstile browser interaction and controlled Resend provider acceptance/delivery without touching the existing subscriber. Verify inbox staffing, cancellation/refund review, retention, recovery, rate limits and independent operator alerting. Do not make a customer pay merely to test. Record evidence without secrets or consumer information.
4. Only after approval, enable the worker before intake and schedule the issuer every minute and watchdog every minute using Supabase Cron. The watchdog checks the private ledger and real overdue receipts even when the Edge endpoint is unavailable. Failed Cron runs alone are not operator alert delivery: connect an independent notification route and test that it reaches the responsible operator. Observe normal and failure runs; then enable intake. Keep retry processing active during intake pauses.
5. The operator should inspect the latest private scheduler run fields (id, issued_at, claimed_at, finished_at, outcome, configured, aggregate counts) without selecting proof_hash. Keep pending declarations and original timestamps untouched. Do not publish actual worker secrets, ticket proofs, private rows or provider responses.

Example scheduling commands, for approved release only (not part of migration or automated tests):
```sql
select cron.schedule('swatchwell-withdrawal-receipts','* * * * *',
  $$select withdrawal_ops.enqueue_worker('https://uafuoobiouxscsqkkcep.supabase.co');$$);
select cron.schedule('swatchwell-withdrawal-watchdog','* * * * *',
  $$select withdrawal_ops.assert_receipt_health();$$);
```

If rolling back a deployment, pause public intake first; preserve existing requests, private run history and the ability to process pending acknowledgements. Do not disable ongoing receipt processing just to hide a watchdog failure. The scheduler never cancels a contract, deletes an account, changes billing or issues a refund.

References: https://supabase.com/docs/guides/functions/schedule-functions ; https://supabase.com/docs/guides/database/extensions/pg_net ; https://supabase.com/docs/guides/cron
