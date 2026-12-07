# Disposable billing integration gate

7 December 2026. Candidate checkout/deletion #42 and reconciliation #43 were jointly unit-tested in #89. This validation-only follow-up exercises their actual helper code and production SQL migrations through a disposable local Auth/Postgres/PostgREST/Storage stack. The only provider responses are deterministic in-memory fixtures. No Stripe or Resend credentials, paid services, live customer data, real emails or live HTTP provider requests are permitted.

Use a single explicit `run-local-billing` label on the reviewed validation PR; it selects the existing Sengi Basic 4 isolated job and runs only the billing integration tests. Ordinary PR CI runs once on Basic 2. Do not run the expensive integration on unrelated branches. Never merge the validation-only branch as a production release.

Coverage: service-role RPC grants and RLS; initial concurrent subscription projection; stale failure/recovery CAS; concurrent reminder marker; five-day grace expiry; preservation of manual Premium; subscription replacement and stale events; paginated scoped storage deletion, local Auth cascade and stale JWT rejection. Fake provider boundaries do not substitute for actual Stripe sandbox Checkout, webhook delivery, refund/cancellation, invoice/retention, or Deno Edge Function HTTP tests.

Still required: isolated real Stripe sandbox catalogue, safe configuration of sandbox-only credentials, actual provider contract tests and coordinated production deployment. In particular, account deletion/checkout race conditions and pending sessions require separate validation. Do not apply a production migration or modify the live billing configuration for this test.
