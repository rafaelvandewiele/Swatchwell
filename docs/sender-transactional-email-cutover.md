# Swatchwell transactional email cutover to Sender

Status: code and migration candidate for review; they are not deployed yet. Keep the existing Swatchwell Resend secret until Sender credentials are configured and every required test has passed.

## Scope

All application-controlled Swatchwell transactional mail moves to Sender: Supabase Auth messages over Sender SMTP; account deletion confirmations; billing dunning; precontract and paid-contract notices; withdrawal acknowledgements; and the independent Cloudflare monitor. Sender API mail uses noreply@swatchwell.app. Supabase Auth SMTP uses the same verified domain and Sender SMTP.

Stripe-generated invoices and Stripe-hosted billing notices remain managed by Stripe. They are not sent through Resend today and are outside the application mail transport.

Sender shows swatchwell.app as ready, with SPF, DKIM and DMARC verified. The account is on Free Forever. Monthly sending and subscriber limits still apply; this design uses no paid Sender or Cloudflare feature.

## Secrets and settings

- Store a Sender API access token as SENDER_API_TOKEN in the Swatchwell Supabase Edge Function secrets and Cloudflare Worker secret. Keep it out of source, SQL, browser code, logs and chat.
- Supabase Auth → SMTP Settings: a dedicated Sender SMTP username/password; smtp.sender.net, port 587, STARTTLS, sender noreply@swatchwell.app.
- Do not place any of these credentials in source, SQL, a browser bundle, GitHub Actions logs or chat. Do not change credentials belonging to Civori or other projects.

## Duplicate-send protections

The migration marks every existing withdrawal or contract notice with a prior attempt, claim or acceptance as resend_legacy. The Sender candidate queries exclude those rows, so uncertain Resend attempts are never retried through Sender. Fresh rows are marked sender.

Each Sender retry reuses the same frozen request body and idempotency key. Automatic retries stop after 55 minutes, before Sender's one-hour idempotency window ends. After that, an uncertain outcome requires manual review. Billing reminders and deletion confirmations claim a local send window before calling Sender. The monitor stores its pending slot before sending, retries the same body/key only within 55 minutes, and sends nothing if its KV state is unavailable.

This implementation does not consume Sender delivery webhooks. An API success means Sender accepted/queued the request; it does not prove mailbox delivery. Check Sender Transactional email logs and the test inbox for the controlled test.

## Manual unconfirmed-delivery review

Primary owner: Rafael Van de Wiele, Swatchwell project owner/operator. The existing `swatchwell-withdrawal-monitor` schedule runs every two minutes. Health checks flag an unresolved Sender confirmation or withdrawal receipt that remains unconfirmed for more than five minutes; the Worker sends its generic alert to the configured operator mailbox, with its existing one-hour cooldown. An alert acceptance is not proof that the alert arrived.

For each alert, review the oldest cases in the verified-admin withdrawal review panel and the authenticated contract case queue (`public.admin_contract_cases`). Compare the Sender Transactional log with recipient confirmation. Do not label an API-accepted message as delivered. If delivery cannot be independently confirmed, arrange the required durable acknowledgement through a verified route and keep the case open until that action is complete; record the evidence through the admin resolution flow. Never replay an ambiguous attempt or a legacy Resend row. Automatic retries remain capped at 55 minutes; anything unresolved after that stays for manual follow-up. The panel must be enabled and the alert recipient verified before release. This uses the existing free services and adds no cost.

## Verification order

1. Run the normal unit suite and disposable Supabase integration suite. No live mailbox or real customer record is used by these automated tests.
2. Run the migration on a disposable Supabase database. Confirm old attempted/accepted rows are labelled resend_legacy, fresh rows default to sender, and candidates never contain legacy rows.
3. Before any release, confirm the exact production Supabase Edge Function secret list and the exact `swatchwell-withdrawal-monitor` Worker secret list contain `SENDER_API_TOKEN`. Check names only: never reveal, copy or rotate a token. Also verify the Sender Auth SMTP settings and the operator-mailbox alert route. On 29 December 2026, the two production secret names were confirmed present without opening their values.
4. Send one explicit test message to the owner's test mailbox from the Sender API and check Sender Transactional email logs plus mailbox receipt.
5. Use a disposable Swatchwell test account to exercise signup verification, password reset and resend/verification paths through Supabase Auth SMTP. Check Sender logs and inbox; never use a real customer's address.
6. Exercise the app-controlled transactional paths with isolated/synthetic test records and a stubbed Stripe test API: account-deletion request without confirming deletion, dunning reminder/cancellation branches without changing a real subscription, precontract and contract notices, and withdrawal receipt. Confirm each exact intended recipient, From address, Sender log, and single-send behavior.
7. Test a Sender 429/error and a network timeout after an accepted request. Confirm the same idempotency key/body is reused, the retry cutoff is 55 minutes, and no path re-sends a legacy or uncertain old Resend row.
8. Test the monitor's unhealthy, cooldown, recovery, missing KV and ambiguous Sender response cases. An unavailable KV must stop email dispatch rather than risk a duplicate.
9. Keep the existing Resend webhook and WITHDRAWAL_RESEND_WEBHOOK_SECRET for delivery events tied to legacy Resend message IDs. Do not remove or disable them during this cutover. Leave the old RESEND_API_KEY untouched until a later explicit cleanup or rollback decision. Do not alter any other project or shared Resend configuration.
10. Do not deploy the migration or application code until the normal full CI passes with the audit gate enabled, the lockfile is verified, production secret names and Auth SMTP settings are confirmed, the controlled non-AutoConfirm signup succeeds, and the relevant manual-review alert path is verified. Keep public withdrawal intake and scheduled jobs in their current states during staging.
11. After an approved cutover, inspect Sender logs and Supabase/Cloudflare health for a full day. A missing Sender API acceptance is an operational failure; do not infer delivery from an accepted response.

## Rollback

Do not send any legacy or uncertain message again through another provider. If Sender is unavailable, preserve the original outbox rows and send state, stop automatic retries after the cutoff, and handle each pending case manually. The Resend provider key may be restored only for future new mail after an explicit rollback decision; do not replay legacy rows or send a duplicate confirmation.
