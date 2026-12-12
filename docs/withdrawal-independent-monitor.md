# Independent withdrawal monitoring — review candidate

The public intake must remain disabled until independent alert delivery and real signed Resend events have been tested. The previous receipt-worker readiness and repaired support mailbox are not substitutes for this monitor.

## Architecture
- The read-only service-role RPC reuses both private withdrawal watchdogs, adds a 24-hour operational threshold for unresolved manual review, and returns only true/false. A database or worker outage is unhealthy. It does not expose a consumer's data, contract or count.
- A separate Supabase GET endpoint requires a new 64-character lowercase hexadecimal secret, WITHDRAWAL_MONITOR_SECRET, and uses the internal service role only after authentication. It returns a non-cacheable boolean with no failure details.
- A Cloudflare scheduled Worker fetches the exact owned endpoint without redirects. Any network, status or malformed-result failure is unhealthy. It sends fixed generic alerts and recovery notices independently of Resend using the outbound-only subdomain alerts.swatchwell.app.
- A small dedicated KV namespace stores only the health and last-alert timestamp. It writes on changes or hourly repeated warnings, not every heartbeat. KV eventual consistency can occasionally duplicate alerts; the system prioritizes not suppressing a real failure. If storage is unavailable, the scheduled monitor records an error and attempts a generic alert only on a 30-minute boundary. A failed email send is not marked as sent.
- A schedule of */2 * * * * means 720 checks/day, far below the Workers/KV Free daily read and invocation limits in isolation. Shared account quotas must still be checked. There is no public HTTP send route. Verified-destination Cloudflare Email Sending is free; do not upgrade or allow arbitrary recipients.

## Deployment gates
1. Run the new unit tests and disposable monitor SQL tests together with withdrawal checks. Apply only the reviewed SQL and record the actual production migration version.
2. Deploy withdrawal-monitor-health fail closed, generate a fresh independent 32-byte random hexadecimal token and configure WITHDRAWAL_MONITOR_SECRET in Supabase and MONITOR_TOKEN as a Cloudflare Worker secret. Never store it in source, SQL queues or conversation.
3. Create a dedicated Cloudflare Worker and KV namespace. Bind ALERT_STATE to that namespace and EMAIL to the verified recipient swatchwell@veyca.dev; restrict its sender to monitor@alerts.swatchwell.app if the account API supports that restriction. Use exactly the tested worker source; do not enable a public route or schedule until the bindings are verified.
4. Confirm the Cloudflare destination verification email. Sending DNS for the outbound-only subdomain already reports ready; no root MX or existing mail provider changes are needed.
5. Controlled test with public intake disabled: first an unhealthy check (no scheduler heartbeat) must send an actual independent warning, then configure the receipt cron, verify fresh healthy runs and send a recovery notice. Check provider delivery and operator receipt, plus fail-closed invalid token and invalid HTTP method. Test state outage and provider failure. A successful send API response is not proof of receipt.
6. Only after actual monitoring, signed delivery events, genuine Turnstile/browser acceptance, staffed manual handling and retention are verified may public intake be enabled. Existing billing and subscription remain untouched.

References: https://developers.cloudflare.com/workers/runtime-apis/handlers/scheduled/ ; https://developers.cloudflare.com/kv/platform/limits/ ; https://developers.cloudflare.com/kv/concepts/how-kv-works/ ; https://developers.cloudflare.com/changelog/post/2026-11-24-email-sending-workers-free/ .

## Live prerequisites verified — 12 December

Owner configured the Resend signing secret and confirmed the independent Cloudflare recipient. Hosted unsigned delivery POST now returns 401 rather than 503. The dedicated webhook is enabled; two synthetic declarations through the genuine worker to Resend's delivered and bounced test addresses were both accepted on the first attempt. Actual signed provider events updated their independent delivery states to `delivered/email.delivered` and `failed/email.bounced` respectively. Both exact synthetic records were removed; no live contract or subscription changed. Cloudflare read-back confirmed verified support destination and ready sending DNS with no errors. An independent one-off Cloudflare API mail was accepted into the provider queue, with actual mailbox receipt still to be confirmed. No recurring scheduler or monitor has been activated.
