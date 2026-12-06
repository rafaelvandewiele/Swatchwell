# swatchwell.app domain transition

Both custom domains remain attached to the same Cloudflare Pages project and Supabase project. Do not remove the legacy domain or set a blanket redirect while existing browser sessions and PKCE confirmation links are still in use.

- Primary public canonical URL and sitemap: https://swatchwell.app
- Compatible legacy origin: https://swatchwell.veyca.dev
- Both domains have independent browser storage. Existing Supabase users and subscriptions are shared; users may need to sign in again. Synced wardrobe data and cloud photos remain associated with the same account. Browser-only legacy photos/preferences are not automatically copied across origins. Keep the old site available for this reason.
- Keep Supabase Auth Site URL and explicit redirect allowlist synchronized. Set Site URL to https://swatchwell.app only after adding both domains' /auth/callback and /auth/callback?type=recovery destinations, preserving existing entries including swatchwell://auth/callback and the old root callback. Do not remove existing redirect entries. Verify email templates use the SDK-provided redirect (normally ConfirmationURL), not a hardcoded legacy site URL; do not weaken PKCE.
- Checkout and customer portal return to the exact initiating production host. Native/no-Origin and existing non-production requests keep the legacy fallback. Existing Stripe live keys, prices, webhook signing and subscriptions are unchanged.
- Transactional sender remains swatchwell@veyca.dev; new dunning links point at the primary site. Account deletion links are origin-bound and both hosts are valid. No new mail domain or external image rights are implied.
- Deploy the seven changed Edge Functions with the existing verify_jwt settings, retaining all dependency files. Verify non-mutating OPTIONS requests from both hosts and a spoofed origin. No charge or account deletion is needed for this check.
- No automatic redirect from the old domain. Test existing and new sign-in, signup email verification, password recovery, account data, Premium access and Stripe return in the initiating browser. Avoid creating a live checkout or changing a real subscription solely for testing.
