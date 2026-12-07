# Working development roadmap

Last updated: 2026-12-07. This is a working tracker reconstructed from the open GitHub issues and the current implementation; it is not a replacement for any separate original development plan. Review the issue acceptance criteria before implementation. The current [development and CI budget](development-budget.md) applies to every batch.

## Current batch: synchronization, security and release verification (7 December)

- Main at `90c2955` already contains web dual-domain wardrobe/favourites fixes (#71–72) and native app preparation, account-secure storage, all seven Premium tools, profile preferences, shopping, travel, wear history, outfit rotation, colour illustrations and purchase details (#73–85). Do not rebuild these features. App-store binaries and signed-in device tests remain separate release gates.
- Web colour-profile conflict/recovery and npm advisory reporting are combined in #86 with the previously separate #87 test changes. Use one Basic 2 run for ordinary CI and the optional real React DOM regression. Before production merge, also verify the isolated PostgREST conditional-write test; do not infer a live two-client pass from mocked stores or browser DOM tests.
- Triage actual high/critical npm advisories before changing versions. Keep importer photo access behind the reviewed rights gate. No production billing, migrations or live retailer requests in this batch.
- Finish remaining #19/#22 acceptance against existing implementation; #32 remains open for lawful, verified product links and photo rights. Keep older billing, legal and importer PRs separate until their specific release gates are satisfied. Do not merge superseded diffs just to close issues.

## Previous batch: Occasion-based style profiles (#23)

- Dedicated seventh Premium page at /style-profiles with five editable templates, optional default, colour/category/formality preferences and explicit garment exclusions. All four locales supported.
- Exclusions precede candidate generation, preference bonus ranks candidates without changing colour harmony scores. Preserve available owned pieces, complete layers, recent-repeat avoidance and pinned/worn weekly outfits. Temporary page choice, one-outfit preview and one-day refresh override do not alter the saved default.
- Atomic SECURITY INVOKER profile saves with per-owner lock, unique default constraint, explicit expected account ID, RLS and limited mutation grants. Migrations 20261205143213 and 20261205143505 applied on production. No paid integration.
- Release only after ordinary CI and isolated real Auth/Postgres profile tests. Browser walkthrough remains separate. Supersede the old draft without merging its stale changes.

## Previous batch: Smart shopping check (#22) — deployed in #40

- Wardrobe-only candidate analysis; bounded outfit search requires the exact proposed item, with colour and pattern comparisons, category gaps, and optional price/brand.
- Private shortlist CRUD, owner and Premium RLS, column-level mutation privileges and typed database constraints. Migration 20261205141946 is applied on the Swatchwell project. Optional image is an in-tab preview, not persisted or analysed.
- Register the sixth Premium destination across the shared paywall, navigation, product and pricing pages, and all four languages.
- Standard CI passed 380 tests (107 skipped); both local integration tests passed and the tested tree was deployed. Real signed-in browser behaviour remains a separate verification step.

## Previous batch: public launch experience (#31) — deployed in #39

- Public homepage and distinct Product, Solutions, Resources and Pricing pages on the existing Swatchwell origin.
- Dedicated login, register, forgot-password, callback and account pages; no authentication popup. Safe internal deep-link return destinations. Preserve Supabase PKCE, email confirmation, recovery and existing Stripe/deletion URLs.
- Dashboard at /dashboard, with the original feature paths, wider overview, quick-start steps and improved small-screen navigation.
- Pricing presents the existing individual Free and €2.99/month Premium plans. Team plans are explicitly unavailable. No new Stripe products, custom domain, database migration or paid service is introduced.
- Keep #31 open until authenticated flows, recovery links, pricing, actual responsive UI and final operator/legal information have been reviewed. The requested dashboard.swatchwell.app domain is not configured in this batch.

## Release verification

- The public-site batch adds route, render and authentication-page regression coverage. Sengi Basic 2 CI passed (364 tests, 106 skipped), the reviewed tree was merged, and Cloudflare production deployment succeeded. Signed-in browser behaviour and actual verification/reset email delivery still require a functional check; the legal draft and final domain remain separate launch prerequisites.

## Previous batch: consistent Premium and practical planning

- Shared paywall for the five existing Premium destinations: colour combinations, weekly planner, wardrobe insights, travel capsule and outfit history. New Premium tools should register in the same access layer.
- Keep sign-in, free-account upgrade, checking and failed-access states distinct. Do not mount private Premium tools before access is confirmed. The server-side profile, RLS and billing checks remain authoritative.
- #19: improve compact travel packing, manual extras, weather classification, owned-item references and saved-plan handling. Keep open until the complete signed-in workflow and account isolation have been checked.
- #28: layer the original garment illustrations into one dressed outfit and keep an accessible three-colour legend. The older CSS-only PR conflicts with main; use the updated implementation and verify the actual Premium screen before closing it.

## Next implementation priorities

1. #31 — public launch experience. Separate the marketing homepage, product/solutions and pricing content from the app. Add dedicated sign-in/register routes and route signed-in visitors to their dashboard. Preserve existing links and authentication redirects. Use the existing deployment and URL structure until the owner confirms the final domain; do not purchase a domain or invent team subscriptions/pricing. Add an optional onboarding tour after the navigation is stable.
2. #22 — Smart shopping check. Use owned garments and existing outfit/colour logic for a proposed item, understandable duplicate warnings, potential outfit combinations, and a private shortlist. Manual entry is the baseline; no paid AI or search API. Register the tool in the shared Premium gate. Test ownership and persistence before release.
3. #32 — product import reliability. Keep the 105 recognised store domains distinct from stores whose live product import is verified. Collect concrete failing product URLs, use bounded fixtures and local checks first, then run only targeted live coverage when necessary. Do not imply every domain works.
4. #23 — occasion-based style profiles and preferences. Rebuilt on current main; validate profile CRUD, atomic default switching, filtering, one-off overrides and weekly planner integration before release.
5. #30 and #29 — separate launch-readiness and legal review. Do not merge old CI workflows with GitHub-hosted runners or stale billing jobs. Verify the legal operator details and release prerequisites with the owner before publishing. Audit database migrations and privacy boundaries separately.

## Release checklist

- Batch compatible changes; keep interim checkpoints out of CI and Cloudflare builds.
- Use local deterministic/visual checks where possible.
- Run a single ordinary Sengi Basic 2 PR check for the release batch, with costly integration and retailer workflows only when their scope is affected.
- Merge only the tested tree; verify the production deployment independently.
- Record what was actually tested; signed-in UI, real checkout, mobile installation and live retailer coverage are not implied by unit tests or a successful build.
