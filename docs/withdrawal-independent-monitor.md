# Independent withdrawal monitoring — review candidate

> **Current code status (29 December 2026):** The Sender version is a code candidate and has not been deployed. The Resend webhook remains available for legacy Resend message IDs; it does not process new Sender messages. The older Cloudflare Email setup below is retained as historical evidence. Follow `docs/sender-transactional-email-cutover.md` for current setup and safe retry rules.

## Current Sender candidate

- The monitor calls the private `withdrawal-monitor-health` endpoint with `MONITOR_TOKEN`. A network failure, non-200 response or malformed health payload is unhealthy.
- The scheduled Worker sends a fixed, generic alert or recovery message from `noreply@swatchwell.app` to the operator mailbox. It has no public send route and does not include consumer or contract data.
- The Worker stores the exact pending event slot in `ALERT_STATE` before sending. It reuses the same body and Sender idempotency key after an uncertain response, retries only inside a 55-minute window, and sends nothing when KV state is missing, invalid or unavailable.
- A successful Sender API response means accepted/queued. This implementation does not treat it as mailbox delivery or consume a delivery webhook.
- Do not activate the schedule or replace the existing Worker configuration until the candidate has passed CI, controlled Sender API tests, safe-state tests and the credential setup in the Sender cutover runbook.

## Resend legacy delivery webhook and prior Cloudflare Email implementation

The 12 December deployment notes below are retained as audit history. Keep the Resend webhook and signing secret for legacy Resend IDs; new Sender email IDs are not passed to it. The earlier public intake gates remain separate from this email-provider change.

## Live prerequisites verified — 12 December

Owner configured the Resend signing secret and confirmed the independent Cloudflare recipient. Hosted unsigned delivery POST now returns 401 rather than 503. The dedicated webhook is enabled; two synthetic declarations through the genuine worker to Resend's delivered and bounced test addresses were both accepted on the first attempt. Actual signed provider events updated their independent delivery states to `delivered/email.delivered` and `failed/email.bounced` respectively. Both exact synthetic records were removed; no live contract or subscription changed. Cloudflare read-back confirmed verified support destination and ready sending DNS with no errors. An independent one-off Cloudflare API mail was accepted into the provider queue, with actual mailbox receipt still to be confirmed. No recurring scheduler or monitor has been activated.

## Staged production infrastructure — 12 December

Regular CI and disposable Supabase integration passed at `557ebc88` (runs 48980075159 and 48980079039). The one cancelled CI job was rerun; the duplicate draft event skipped its checks. Applied the exact tested SQL as migration `20261212133317_withdrawal_independent_monitor_health.sql`. Deployed the tested `withdrawal-monitor-health` version 1. Production ACL read-back: anon/authenticated cannot call the RPC; service_role can. Without a fresh scheduler heartbeat the genuine RPC returned false; with the independent secret not yet configured GET returned 503 and POST returned 405. No cron jobs or real withdrawal requests; one live subscription remains active.

Created dedicated free-tier-compatible KV namespace `swatchwell-withdrawal-alert-state`, and uploaded the exact tested Worker as `swatchwell-withdrawal-monitor` with fixed EMAIL destination `swatchwell@veyca.dev` and allowed sender `monitor@alerts.swatchwell.app`. Read-back confirmed both bindings, no schedules, workers.dev and previews disabled. The Cloudflare one-off mail API returned queued; actual inbox receipt not independently established. Set the same fresh 64-character lowercase hex secret in Supabase `WITHDRAWAL_MONITOR_SECRET` and Worker `MONITOR_TOKEN`. Keep public intake and all schedules disabled until token validation and real alert/recovery testing. No new paid product activated.
