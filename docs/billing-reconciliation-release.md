# Billing reconciliation release notes

This change builds on the verified signature helper and does not change prices or live settings. Swatchwell uses one EUR 2.99/month subscription per verified account, with a customer mapping recorded before Checkout. Read the current Stripe subscription list for the mapped customer for every relevant signed event instead of trusting an old invoice or event snapshot. Reject ambiguous active subscriptions, foreign metadata, incomplete lists and incompatible price/quantity. Support Stripe's item-level billing dates introduced in Basil and legacy subscription-level dates. Preserve manually granted Premium and administrator Premium. Return non-2xx on failed projection writes so Stripe retries.

**Do not deploy yet.** The current projection and entitlement writes remain separate despite optimistic version checks; a service-role-only atomic Postgres RPC with account-level concurrency control is still needed. Admin cancellation and the dunning worker are other writers and must be coordinated; automatic cancellation must not rely on stale payment status. A mixed-customer or over-100-subscription history fails closed and needs investigation. The optional STRIPE_PREMIUM_PRICE_ID must not be set until the operator verifies a stable recurring price and a migration plan for existing inline-price subscriptions. No price ID was invented. Stripe test/live secret prefixes and event mode must match. Provider settings, exact deployed secrets, taxes, portal configuration, webhook event delivery/retry and payment flows must be verified in the correct Stripe account. The currently accessible Stripe account is not Swatchwell, so no Stripe configuration was changed.

References:
- https://docs.stripe.com/webhooks
- https://docs.stripe.com/changelog/basil/2025-03-31/deprecate-subscription-current-period-start-and-end
- https://docs.stripe.com/customer-management/integrate-customer-portal
