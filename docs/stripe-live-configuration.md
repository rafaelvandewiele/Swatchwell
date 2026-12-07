# Swatchwell — live Stripe branding and safe configuration

**Status: pending access to the correct live Stripe account.** Swatchwell already has a paying subscriber. Preserve the existing live account, recurring EUR 2.99/month subscription(s), customer IDs, existing invoice numbers and payment history. Do not switch production keys to test mode, create a new live subscription for testing, cancel/refund an existing payment, or migrate prices without a separately verified plan. Use a separate sandbox for destructive integration tests. The authorised adult operator is responsible for Stripe business verification and official invoicing details.

## 1. Brand configuration (apply only to the verified Swatchwell live account)

Source: `apps/web/src/App.css`, `apps/web/src/index.css`, `apps/web/src/features/marketing/MarketingSite.css`.

| Stripe setting | Intended value |
|---|---|
| Brand / invoice PDF colour | #243247 (navy) |
| Accent / background | #F5F3EE (cream) |
| Checkout background, where separately configurable | #FBFAF7 (paper) |
| Checkout and portal button colour | #243247 |
| Logo | Existing `apps/web/public/logo.png` (448,709 bytes) |
| Icon | Existing `apps/web/public/favicon.png`, identical to mobile icon (515,801 bytes; near Stripe's file-size limit) |
| Public-facing product name | Swatchwell Premium |

Use the original brand image, not the unused Vite favicon.svg. Verify actual image dimensions, visual appearance, transparency and file size before uploading (Stripe requires suitable PNG/JPG, at least 128 px, below its size limit). If needed, create a lossless, size-compliant export from the original; don't redesign the logo. Preview invoices, receipts, Checkout and the portal on desktop/mobile. Stripe's invoice PDFs inherit account branding, not a per-Checkout-Session colour override. Choose a readable navy/cream contrast; Stripe controls its PDF layout and supported fonts. Do not issue replacement invoices solely for cosmetic changes.

Dashboard: https://dashboard.stripe.com/settings/branding
Docs: https://docs.stripe.com/get-started/account/branding
Receipt requirements: https://docs.stripe.com/receipts

## 2. Read-only live verification before any changes

- Confirm Stripe account identity, livemode, active subscription/customer mapping and existing EUR 2.99 monthly renewal. Read the actual product/price, subscription, invoice and webhook configuration; don't expose personal customer data or secrets.
- Inspect successful invoice/receipt history and settings, account branding, public support contact, portal settings, payment methods, retry/cancellation policy, enabled tax handling and actual webhook delivery health.
- Verify that the existing customer retains Premium. Confirm the existing recurring amount, renewal date and payment method are unchanged after cosmetic updates.
- Verify webhook destination matches Swatchwell's existing Supabase URL; preserve signing secret and API version unless a coordinated migration is explicitly justified. Do not display secrets in logs/chat.
- Validate portal options: invoice history/PDF downloads, payment-method management and ordinary cancellation at period end. Don't enable subscription price changes, retention offers or immediate cancellation blindly.

## 3. Official invoice content (operator confirmation required)

Check the registered legal name, address, enterprise number, applicable VAT identification/tax treatment, support details, invoice numbering, invoice date, supply period, currency, amount, tax presentation and required disclosures with the authorised operator/accountant. Do not invent business identifiers or claim VAT exemption without confirmation. Do not set automatic tax, paid add-ons, new tax registrations or change customer amounts before approval and verified pricing impact. Use the existing legal release checklist; publish legal URLs only when approved and complete. Keep prior issued invoices and accounting history intact.

## 4. Security and rollout

- PR #42: checkout/customer ownership, duplicate prevention and account deletion. New code verifies provider customer metadata and mode, uses an insert instead of replacing existing customer mappings, and refuses missing mappings with prior subscription history. It is not deployed; legacy customers without verifiable metadata require read-only review and an explicit remediation plan. A provider customer created before a failed database insert may be orphaned; provider idempotency alone is not a permanent distributed lock.
- PR #43: atomic subscription/Premium reconciliation, guarded reminder registration, Stripe portal and webhook checks. Use separate sandbox integration tests and coordinate backend/client deployment. Existing live billing configuration is not changed by these PRs.
- Review restricted keys and permissions, session ownership, webhook signature verification, payment failure handling and event retries. Never rotate live credentials or change Stripe payment settings without testing the rollout/rollback impact. No actual charge, refund, email, subscription or account action for testing.
- Online withdrawal is still a release blocker; a standard cancellation button does not replace the required online withdrawal function.

No live Stripe settings, invoices or customer records have been changed by this preparation. The correct Stripe account connection must be verified before applying branding.

## Live audit and catalog correction — 5 December 2026

The correct Swatchwell live and separate sandbox accounts are now connected. Live branding is set to navy `#243247`, cream `#F5F3EE`, paper `#FBFAF7` and Lora; the previously uploaded logo is preserved. Default portal headline is Swatchwell Premium and return URL is `https://swatchwell.veyca.dev/settings`. Invoice history, payment method changes and at-period-end cancellation remain enabled; plan changes and shareable login remain disabled. The active catalog product now has a feature description, pricing URL and product-level statement descriptor SWATCHWELL. The account-level descriptor has not been changed. No incomplete legal-page links or unverified tax details were added. Stripe reported no pending/failed deliveries for the inspected billing events within its event retention window.

Read-only audit confirmed one active live EUR 2.99 monthly subscription with its own default payment method, customer ownership metadata matching the subscription, and one paid invoice. The subscription uses legacy inactive inline price `price_1UeLwSET0AdWrKcTRIkVKjz7`; the active official catalog price is `price_1UagPwET0AdWrKcT9xk02H4R` on product `prod_VbuEjCzLS5iBeU`, also EUR 2.99 monthly. The new checkout code verifies the official live price and expanded product before creating NEW sessions, retaining existing-session handling. It never migrates, cancels or reprices existing subscriptions. Keep the optional single-price filter `STRIPE_PREMIUM_PRICE_ID` in the reconciliation PR unset pending a reviewed legacy allowlist, otherwise it would reject the first subscriber's historical price. `STRIPE_CHECKOUT_PRICE_ID` is optional for live (must match the verified live ID if set) and required for isolated sandbox testing. The sandbox has no recurring price yet; configure an appropriate test product/price after tax treatment has been confirmed. No new Stripe objects, payments, tax registrations or paid add-ons were created. Old idempotency keys are preserved across the checkout change; a cached conflicting request can fail closed rather than create a duplicate.

The catalog price/product response was verified against the exact new helper before committing. Test fixtures cover mismatched price, currency, provider mode, product, amount, interval, pricing scheme and metered billing. The current live endpoints have not been replaced by this PR. Keep deployment blocked pending end-to-end testing and coordinated migration. Logo image identity and PDF visual appearance remain unverified; the current connector cannot independently upload distinct logo and icon files. Review invoice legal details and customer-facing tax presentation with the operator.

## Current-base reconciliation — 7 December 2026

The account-bound frontend was extracted into #88, tested on Sengi and merged separately. This backend draft preserves the current web/native frontend and both production domains. Checkout accepts a new expectedUserId binding while allowing older empty checkout requests; account deletion requests require the verified expected owner and email. Customer cleanup additionally validates Stripe resource type, account ownership and provider mode, with bounded network timeouts. Existing legacy customers or subscriptions without verified metadata must be reviewed manually. This draft must not be deployed until the isolated Stripe/Supabase checkout, concurrent retry/deletion and retention checks are complete; the existing live endpoint does not stop recurring billing. No live subscription, customer, charge, email, schema or secret has been modified. Do not treat source reconciliation as a provider integration test.
