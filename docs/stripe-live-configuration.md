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
