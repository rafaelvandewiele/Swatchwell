# Stripe setup for Swatchwell Premium

This integration uses Stripe Checkout, Stripe Billing Portal, Supabase Edge Functions and Resend. The application code does not contain live credentials.

## Before going live

Stripe requires the account owner or authorised representative to meet its age and legal-capacity requirements. A minor must not open or operate a Stripe account independently. An eligible parent/guardian or legally authorised adult business representative must own and verify the Stripe account, accept Stripe's terms, complete identity/business verification and manage payouts, tax and customer-support obligations.

Use Stripe test mode first. Do not paste secret keys into GitHub, source files, chat, or a client-side environment variable.

## 1. Create the product and recurring price

1. Sign in to the Swatchwell Stripe account in test mode.
2. Open Product catalogue → Add product.
3. Name it Swatchwell Premium.
4. Add a recurring price of €2.99 every month.
5. Set `STRIPE_CHECKOUT_PRICE_ID` to the recurring sandbox price in the isolated sandbox environment. The candidate looks up the price and its product before creating a session. In live mode it accepts the reviewed Swatchwell Premium catalogue price only. Leave existing subscriptions on their original prices.
6. In Settings → Billing → Customer portal, enable subscription cancellation at the end of the current billing period, payment-method updates and invoice history. Do not configure immediate cancellation for normal customer-requested cancellations.

## 2. Configure Stripe invoice emails and PDFs

1. In Stripe Billing settings, enable customer emails for successful payments and payment failures as appropriate.
2. Enable invoice finalisation and automatic collection for the subscription.
3. Confirm that invoice PDFs are generated and that the customer portal exposes invoice history and PDF downloads.
4. The Checkout function sets the Stripe customer's preferred locale from the Swatchwell profile (en, nl, fr or de). Verify the resulting invoice/email locale in test mode. Stripe controls the invoice PDF layout and tax fields.
5. Add the correct legal business name, address, VAT/tax details and support contact in Stripe before accepting live payments.

## 3. Configure webhook

Deploy stripe-webhook with JWT verification disabled. For local sandbox testing, use the Stripe CLI listener in the [sandbox instructions](billing-sandbox-smoke.md). For production, update the existing Stripe webhook destination:

https://uafuoobiouxscsqkkcep.supabase.co/functions/v1/stripe-webhook

Subscribe to:
- checkout.session.completed
- checkout.session.async_payment_succeeded
- checkout.session.async_payment_failed
- customer.subscription.created
- customer.subscription.updated
- customer.subscription.deleted
- invoice.paid
- invoice.payment_succeeded
- invoice.payment_failed

Copy the endpoint's signing secret. Store it as the Supabase Edge Function secret STRIPE_WEBHOOK_SECRET.

## 4. Configure Supabase secrets

Set these secrets in the Supabase project (never in Vite or Expo public environment variables):

- STRIPE_SECRET_KEY — use a key from the Swatchwell sandbox in the isolated test environment and a live-mode key in production. Keep each environment's webhook signing secret with its corresponding Stripe destination.
- STRIPE_WEBHOOK_SECRET — webhook endpoint signing secret.
- RESEND_API_KEY — existing verified Resend key used for Swatchwell email.
- STRIPE_CHECKOUT_TERMS_REVISION — the approved revision expected by the candidate.
- STRIPE_CONTRACT_PROFILE — the approved merchant details used for the pre-contract document and order confirmation. The candidate requires a valid Belgian enterprise number. For a registered VAT operator it also requires the matching VAT number. The separate confirmed VAT-inapplicable setting still requires the enterprise number. Keep the synthetic profile in the sandbox.
- BILLING_CRON_SECRET — a newly generated long random secret used only by the scheduled dunning function.

Supabase already supplies SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY to Edge Functions.

## 5. Deploy functions and migration

1. Compare the target migration ledger with the tested candidate. The original billing tables, operation guards, durable contract evidence and `20261212195445_contract_checkout_recovery.sql` are dependencies. Apply missing migrations in order and verify the corresponding integration checks.
2. Deploy create-checkout-session and create-billing-portal with normal JWT verification.
3. Deploy stripe-webhook with --no-verify-jwt.
4. Deploy billing-dunning with --no-verify-jwt.
5. Verify the deployed `billing-dunning` uses `reconcileBilling` to re-read Stripe and leaves final cancellation to Stripe. The older function sends a Stripe cancellation after five days based on the stored status. Activating a scheduler against that older version can cancel a recovered subscription.
6. After verification, check for an existing scheduler and configure one daily authenticated POST to `billing-dunning`. Store `BILLING_CRON_SECRET` in the scheduler’s secure credentials. Confirm an actual successful run and monitor failures and deferred accounts.

## 6. Test before live mode

Use Stripe test cards and verify:
- A new customer can subscribe for €2.99/month.
- The webhook creates a billing_subscriptions row and sets profiles.premium_source = subscription.
- Admin accounts retain Premium regardless of Stripe state.
- Cancelling in the customer portal sets cancel_at_period_end; access remains until the paid-through date.
- A successful invoice clears the failed-payment timer.
- An overdue account receives eligible localised reminders during the five-day grace period. Verify that a recovered payment clears the timer before a reminder, an overdue account loses subscription-based access when its grace expires, and final cancellation follows the Stripe recovery settings. Check the actual retry schedule and final action in the correct Stripe account.
- The customer portal shows invoices and allows PDF downloads.
- Admin manual Premium grants and revocations update profiles.is_premium immediately.

## 7. Go-live checklist

Complete the [genuine Stripe sandbox smoke test](billing-sandbox-smoke.md) against the release candidate. The database and signed webhook must demonstrate checkout, confirmation, Premium access, cancellation and account deletion before the live cutover.

Keep the existing production Stripe configuration in place during testing. At cutover, inspect the existing live webhook destination and make its configured event list match section 3 after the new receiver is deployed. Keep previously supported events enabled. Verify the approved operator and tax configuration and complete the controlled production verification before promoting public Checkout.
