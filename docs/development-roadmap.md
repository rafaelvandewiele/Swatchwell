# Working development roadmap

Last updated: 2026-12-09. This is a working tracker reconstructed from the open GitHub issues and the current implementation; it is not a replacement for any separate original development plan. Review the issue acceptance criteria before implementation. The current [development and CI budget](development-budget.md) applies to every batch.

## 2026-12-09 — expanded active-store and engine validation

- Draft #117: corrected the QA ledger's remaining obsolete Dutch/French Belgian article assertion, preserving rejection of wrong colours and different markets. Added 16 synthetic end-to-end groups on the ten recorded active product routes, including six Shopify variant-isolation checks. All 444 locally available offline groups across 26 files passed; strict TypeScript for the available importer/shared modules passed. Local QA inputs are a projection of the committed ledger fields. Register the new script in the ordinary offline CI suite. No live availability certification, full app builds, runner jobs or production deployment.
- Draft #119: travel ranks bounded pools by weather and activity before shortlisting; Shopping Check now samples and ranks distinct base pairs before optional layer variants consume the candidate limit. Six controlled-harmony checks for each feature passed together; corresponding Vitest tests staged. Normal generator behaviour and the 5,000-combination limit remain unchanged. Actual harmony integration, full Vitest and app builds still pending. Refs #19 and #22.

## 2026-12-09 — reduced release scope (operator decision)

Stop treating all 106 catalogue entries as public automatic-import support. The operator asked to remove unfinished shops and continue other development instead of repeatedly working around upstream access failures. Keep a conservative 10-store candidate list: AMI Paris, Arte Antwerp, Bellerose, Brooklyn, Charles Tyrwhitt, Colorful Standard, Dan John, No Excess, Uniqlo, e5. Each has a last recorded complete diagnostic with a product/photo and a documented reference (6 December); none has current authorised end-to-end live certification. The other 96, including Zalando, River Woods, Pull&Bear, Lacoste and ASICS, are paused. A previous complete result followed by a failed/partial diagnostic does not qualify.

- Draft #117 `d1ab48c`: web/native display only the candidate directory, block automatic imports for other shops, and keep their manually saved links/items/photos intact. The production Edge entry point uses the explicit active-store handler; paused hosts fail before quota and upstream contact. Exact host checks, identity, consent, quota, rights signals and image validation remain in force. Full technical catalog and all historical QA records remain for internal controlled tests, not the public promise.
- **411/411 locally available regression groups passed** with strict TypeScript for the reconstructed server and available shared modules. All 96 paused IDs and their configured page hosts are rejected by the active handler; 10 active fixture imports succeed and cross-store redirects fail. No live imports, app builds, new runner usage or production deployment. New client wiring, ordinary CI and signed-in testing still required.
- Narrow gate #116 to the actual release list; do not make a paused retailer a release blocker. Re-enable one at a time only after a reachable permitted source, exact variant, correct decoded photo and actual signed-in save/reload verification. Preserve 106-store ledger for reactivation. Continue #19/#22 acceptance and other independent development without expanding the import scope. Never call historical diagnostic success a current pass.

## 2026-12-09 — Zalando, River Woods and Pull&Bear release blockers (historical research; superseded by reduced release scope)

- Pull&Bear: preserve documented opaque cS/pelement product selectors in shared and Edge code; use exact product evidence and reject known contradictory article/colour media. Third-party product-link syntax does not establish a current official representative sample. Six new isolated groups passed (14/14 with previous transport/navigation groups); integrated parser/fetcher, builds and live tests remain pending.
- Zalando's archived public Shop API is no longer a product-catalogue source. River Woods' Magento platform is documented but no reachable individual official product page or approved feed has been established. Keep all three unverified; require approved accessible source, exact selected variant, decoded correct photo and signed-in save/reload. See the [retailer QA ledger](retailer-qa-ledger.md) and [rights review](retailer-rights-review.md).
- No new runner usage, provider account, cost, data or production deployment. Maintain draft #117 until exact-head integration, build, and authorised end-to-end release gates pass.

## 2026-12-09 — known catalogue navigation and refusal cleanup

- Draft #117 now rejects known Pull&Bear catalogue and null-placeholder links and the Pull&Bear/River Woods homepages consistently on web, mobile and Edge; no individual reference established for either retailer. Non-blocking response cleanup preserves HTTP refusal and restriction outcomes and the existing request budgets.
- Exact local transport/navigation suite: 8/8 tests passed and strict TypeScript for exercised helpers. Full integrated parser/handler tests, app builds and signed-in save/reload verification still pending. Keep draft; no new runner jobs or production deployment. The QA register remains at 104/106 documented references, 0 verified current live imports; Zalando P0 upstream denial remains unresolved.

## P0 launch priority — Zalando (8 December, draft #117)

- Resolve the recorded HTTP 403 using a permitted and accessible product/image source; do not retry an explicit refusal via another locale, proxy or undocumented endpoint. The technical changes support Belgian Dutch/French links, exact colour-specific SKU evidence, observed size-only navigation, localized metadata and published same-asset image widths. Keep all other 105 retailers in the register.
- Require ordinary CI on the exact candidate within the verified existing Sengi allowance, then authorised NL/FR imports, colour and size regressions, decoded garment photo quality and web/mobile wardrobe save/reload/sync. Do not mark the launch gate complete on indexed evidence or offline fixtures. No new paid service, bulk live QA or production deployment without verification.

- Further Zalando work: ordinary half shoe sizes, localized categories (including caps, long sleeves and shoes), and ranking hints for an already-proven published packshot asset. Twenty dependency-free local test groups passed; integrated parser/client checks remain staged. No upstream access change or newly verified end-to-end pass.

## Product import evidence checkpoint (9 December, draft #117)

- 104/106 technical retailer records have representative product URLs, including references from non-Belgian official storefronts where no Belgian catalogue was established. River Woods and Pull&Bear still lack direct product references. 132 historic diagnostics preserved; zero authorised current end-to-end passes.
- Added exact product/colour and image-file checks for observed retailer routes. The isolated local module/source suite passed 108 tests, including CRC, PNG structure, Hackett colour identity, photo-ranking, shared URL-only fallback, image-payload, bounded stream, page-metadata identity, generic rendition, all 104 documented reference-link checks and the Lacoste selected-polo fallback, with strict TypeScript for exercised source modules. This is not a full parser/fetcher or app build result. Do not deploy the accumulated draft until the full suite and the appropriate end-to-end verification pass.
- Zalando P0 HTTP 403 unresolved. No additional CI runner jobs, no paid scraping provider and no change to production. Exact-head full integration and build validation remain the next release priority.

## Product import release candidate (8 December, after #105)

- Focus on completing #32 without additional retailer or payment services. Distinguish partial photo results (not requested, restricted, no matching asset, rejected quality, unavailable, deadline) and expose the checked encoded dimensions when successful. Web additionally verifies actual browser decoding before accepting an imported file. Preserve manual photo and draft fields when import data is missing or the user edits them during a request. Canonical same-product URLs permit retry without accepting a different selector. Reject opaque different-asset redirects even if the image is high resolution; keep existing exact-source transformations and stop after explicit optional gallery access refusals. Add deterministic regressions; no extra live retailer audit, higher resource limits, or billing/database changes. Signed-in production import/save/sync and independent rights review remain release gates. Do not equate synthetic fixtures with universal retailer availability.

## Product import release candidate follow-up (8 December, draft #117)

- Reconciled sportswear adapters with released Zara/Massimo fixes; added scoped Mayerline, Belgian Paprika and Xandres support. Shopify selected variants without published colour labels no longer inherit the parent gallery; malformed, duplicate or incomplete variant identities do not qualify for automatic colour/photo selection. Foot Locker retains at most one eligible, explicitly published same-view rendition after the original, with the existing byte, time, size and attempt limits. All three isolated helpers and the exact combined dependency-free test file passed locally (84 assertions). Integrated parser/fetcher tests are staged, not yet run on the combined head. Keep as draft until one ordinary Sengi validation is possible within the verified allowance; do not activate live gallery audits or claim live retailer coverage from synthetic tests.

## ASICS production incident (7 December)

- An actual ASICS GEL-1130 request returned 422 after the restored import deployment. Official indexed product evidence confirms article 1203A609-115, White/Storm Cloud, separate full-product and colour-swatch URLs. Extend the exact ASICS product/gallery parser for extensionless Scene7 assets, prefer the same observed original, preserve the raster quality gate, and support local model/brand/category suggestions without guessing colour. Log only retailer and bounded error category/status, never URLs, tokens or user IDs. Live upstream reachability is separate from parser tests; do not claim a denied or timed-out request works.

## ASICS production follow-up (8 December)

- The version 20 production diagnostic recorded ASICS upstream HTTP 403 at 20:54 UTC on 7 December. This confirms upstream refusal, not a local parser failure. Distinguish the upstream access-denied and rate-limit outcomes from Swatchwell's own quota, auth and generic transport errors using a bounded, backwards-compatible response reason; apply the same local link suggestions on both clients and add an explicit original-product-page action in native. Do not retry denied requests through alternate routes. Product link hints do not establish product colour or photo availability. A permitted and accessible source is still needed for a fully automatic ASICS import. Test with synthetic responses; do not activate live gallery workflows.

## Shopify colour and image reliability (8 December, follow-up)

- Explicit Shopify product selectors must resolve a published variant or exact colour label before returning colour or image data. Unknown, contradictory or duplicated selectors remain editable metadata-only results instead of selecting the default gallery. For known Shopify photo paths, recover the original of the exact accepted asset by removing only a single numeric width/height parameter, retain the version and largest published rendition as a bounded fallback, and reject redirects to a different asset or version. Keep existing byte, dimension, host and rights checks. Product and image URL conventions: https://shopify.dev/docs/api/ajax/reference/product and https://shopify.dev/docs/api/liquid/filters/image_url . Synthetic tests cover selector and image regressions; this does not establish additional live retailer availability.

## Independent exact article lookup (8 December, released in #94)

- ASICS product 1203A609-115 is separately listed by Notre with that exact manufacturer style number. The new user-directed import may consult this independent Shopify seller after an ASICS page HTTP 403, not after a rights error. The known listing uses one product request; other exact ASICS article codes may use the documented Predictive Search endpoint, with a unique brand-matching candidate and a second product payload that proves every size SKU is the exact colour article. Keep the original URL, label the alternate data source, retain the shared deadline, quotas, image gates and all host/redirect checks. No request goes back to ASICS or its CDN after refusal. No general search service, proxy, paid API, credentials, or guessed images. Source: https://www.notre-shop.com/collections/asics-mens/products/gel-1130-sneaker-in-white-storm-cloud ; API: https://shopify.dev/docs/api/ajax/reference/predictive-search . Sengi run 48037491293 verified the actual 1203A609-115 listing: ASICS HTTP 403, independent product API HTTP 200, image HTTP 200, exact White/Storm Cloud colours and a quality-validated WebP. 965 unit tests and 133 offline importer checks passed. The exact tested tree was merged and deployed as Edge v21 and Cloudflare commit 96d25bf; both custom domains are active. Signed-in production interaction and broader article coverage remain unverified.

## Priority correction: restore user-directed product link import (7 December)

- #32: operator requested full product details and photo import rather than a facts-only pilot. PR #92 replaces the temporary Dstrezzed scope with the established retailer/CDN allowlist and explicit user-directed handler. Keep authentication, private-use confirmation, existing per-user/global quotas, exact product/variant checks, HTTP/rights stop signals and full-size photo validation. Make full import the primary action on both clients; keep local suggestions as fallback. Verify the exact tested tree and Edge deployment; actual retailer availability remains variable.
- The previous automatic photo pause below is historical. Do not enable live gallery QA, bulk collection or other unrelated workflows.

## Production release verification (8 December)

- Legal #97 merged as a3b631f9e6137c2f912aecd54a64a03acb0002a5 and Cloudflare confirmed successful deployment. Operator name, address and existing contact email are configured on production only. No registration numbers are invented. The public texts remain explicitly marked as drafts pending statutory and operational review.
- The exact billing-operation guard SQL passed the five isolated Supabase suites in Sengi run 48058744381. It was installed additively in production via recorded migration 20261208124942; the file in migrations mirrors the applied SQL. Verified empty lease table, RLS enabled, two restrictive photo-write policies, service-role-only claims/reservations, owner kind visibility but no client token access or writes; the single live paid subscription is unchanged. The production security advisor reports the same existing warnings as before. No billing Edge endpoint was changed by the migration. #98/#99 still need coordinated deployment, current-base checks and provider integration. Do not reapply the review SQL.
- #99 completed Sengi run 48060231521: 1,069 passing unit tests and 135 offline import checks on its previous base. Sandbox catalogue is empty. Do not create real Stripe products or charges to simulate testing; tax/account configuration must be confirmed before creating provider catalogue resources.

## Legal text revision (8 December)

- Six individual legal pages with 46 sections, translated in EN/NL/FR/DE, are prepared against the current code and verified Belgian/EU sources. The supplied operator name and establishment/contact address are kept outside the public Git repository in an untracked configuration; do not ask for them again. Empty enterprise and VAT fields are intentionally not displayed. This is not a claimed exemption.
- Legal content, shared operator configuration, public routes, footer links, accessible navigation and draft noindex/no-store headers are isolated from #44's homepage redesign and #45's disabled withdrawal workflow. The policies describe actual independent-seller import, the primary Supabase European region, subscription cancellation and statutory withdrawal/refund rights. No legal identity, contact number, tax status, provider-retention promise or live withdrawal URL is invented.
- Keep the branch review-only until operator identification, registration, tax/contact details, actual data transfer and retention settings, online withdrawal, durable contract confirmation and coordinated billing checks are complete. Do not equate drafting the policies with an approved commercial launch.

## Live launch readiness check (8 December)

- The exact live Stripe subscription/customer/price, period, cancellation status and Supabase Premium projection agree for the single existing paid subscription (EUR 2.99/month). No duplicate active subscription was observed. Default live billing portal permits at-period-end cancellation, payment method updates and invoice history; the intended Stripe webhook is enabled with the seven expected event types. These are read-only checks, not a new successful Checkout or cancellation test.
- The configured live webhook API version is 2026-10-28.endive, and the actual live subscription uses item-level current period fields. The deployed v2 webhook still reads only parent fields and can lose paid-through dates on a later update. The narrow compatibility patch uses the previously reviewed multi-signature verifier from #43 and validates exact single-item and legacy periods; rejects ambiguous/missing payable periods and returns retryable errors for failed subscription/profile writes. Keep this release separate from the broader draft reconciliation and checkout/account-deletion changes. No provider settings, existing customer, price or subscription changed.
- Current production importer v22 and Cloudflare commit 09b9dd7 are confirmed from the tested tree. No authenticated production browser session or separate Supabase sandbox is available through the current tools. Keep #32 open for signed-in import/save/sync acceptance.
- Before a larger paid launch: test checkout duplication/retry, account deletion with recurring billing, webhook ordering, failed-payment recovery and cancellation in an isolated Stripe/Supabase environment; complete operator disclosures and finalise the withdrawal workflow. Do not treat successful read-only comparison as full end-to-end billing approval. Supabase security check has no reported critical issues, but leaked-password protection is disabled and three intentionally callable security-definer functions require privilege review. No paid upgrade authorised.

## Current batch: account and billing release safety (7 December)

- #86 and #87 were merged and deployed; exact Sengi CI and isolated PostgREST integration passed. Full and production npm audits showed 0 high/critical; 12 moderate findings (4 in production dependencies) remain. Do not downgrade Expo to fix transitive tooling advisories.
- #69 was merged; Sengi passed 942 unit tests, 126 offline importer checks, 4 isolated integration suites and both native bundle exports. Cloudflare production deployment succeeded. The importer Edge Function was deployed as version 18 with JWT verification and all 11 source files verified against main. Local link suggestions work without an external provider; unreviewed sources and photos remain denied. Signed-in production smoke test and legitimate source approval remain open under #32.
- Account/billing UI batch: bind requests to verified account tokens; constrain Stripe redirect hosts, prevent repeated/duplicate checkout actions, preserve the native no-purchase policy, and never sign out an unrelated browser session after an account deletion confirmation. Warn that the current live deletion endpoint does not stop recurring billing. No live Stripe or Edge billing changes in this UI batch. Validate the new tests and builds before release.
- #42/#43: the six live billing/deletion function entrypoints match current main (Stripe webhook differs only in trailing whitespace). Their hardened backend implementations are not released. Restore current dual-domain routing, native policy and current auth lifecycle when carrying forward reviewed changes. Verify sandbox checkout/deletion/reconciliation and real provider mode/ownership; do not merge legacy branches blindly or cancel real subscriptions for tests.
- #44/#45/#29: legal pages and withdrawal intake remain review-only until operator, tax/registration and legal disclosures are confirmed and the intake, acknowledgement and retention operations can be verified.
- #19/#22/#23/#28: features already implemented; finish signed-in acceptance rather than reimplementing. Device installation, auth email links and App Store/Google Play release remain distinct from JS bundle exports.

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

## Protected withdrawal preparation (8 December)

- Exact locally validated withdrawal intake/review SQL (blob `8a8b17922a1b99352d120bacde7773247d8998e5`) was applied to production as migration `20261208131552_protected_withdrawal_intake_and_review.sql`. Both new tables are empty, RLS is enabled, ordinary client/anonymous direct access is denied, and review RPCs enforce verified administrator identity. Existing active paid subscription remains unchanged.
- PR #45 latest local Supabase integration run 48067743742 passed all five tests, including actual HTTP intake/receipt handlers with synthetic provider responses, role isolation, immutable replay and audited review transitions. Canonical migration is recorded here; do not apply the review SQL twice.
- Free managed Turnstile widget configured for both production domains, public site key configured only in production Pages. Intake and review activation flags remain off. Secure server credentials, genuine provider checks, monitored receipt scheduling, operational review/refund process and final legal approval are pending before activation. No live withdrawal submission, email, refund or billing operation was performed.

## Premium travel and shopping cross-device reliability (8 December)

- #100 merged as `bc048760eac0d6dd8879296a49a10126ed72fbd0` and Cloudflare confirmed successful canonical production deployment on both existing domains. Exact tested tree `08f1f28953cd67ad1d35e5a19915e606125c57cb`. Web and native share version/persistence validation. Web data requests and private photo signatures use fixed verified account tokens, owner-scoped paths, conditional updates/deletes and a refreshed snapshot after ambiguous mutations. The travel creation ID survives uncertain responses in the open screen; shopping inserts have no DB idempotency key and require explicit review before retry. Shopping realtime publication remains unchanged. User-triggered reload and foreground/reconnect refresh remain available.
- Sengi CI 48071925801 passed 1,017 unit tests (128 skipped), 166 security header checks, 135 offline import checks and 5 targeted jsdom interactions, web/private-import builds, mobile TypeScript/lint/release configuration. Isolated Supabase 48071930624 passed all 5 integration suites including exact-version concurrent travel/shortlist edits, duplicate travel ID rejection, stale deletion, cross-account isolation and Premium revocation. Production aggregate basic-shape check found no conflicts. No schema or provider/customer data changes. Retain #19/#22 for signed-in live and physical-device acceptance; do not claim installed native binaries from these checks.
- Native follow-up: bind travel and shopping reads, private photo signing, version-filtered writes and post-write entitlement checks to immutable verified account tokens. Shared native Premium resource must hide stale account data after refresh failure or an account change. Other native Premium stores and billing remain outside this scoped change. No new migration, native purchase configuration or paid service. Validate the follow-up with Sengi before merging.

- #101 merged as `f95f8b10a9b5b66ee36fd96a56dc64f0e711a122`; production deployment confirmed. Sengi 48073469443 passed 1,022 unit tests, 135 offline import checks, 166 security header checks, web build and both mobile bundle exports.

## Premium preferences, planner and history follow-up (8 December)

- Extend verified immutable account-token data access to native planner, wear history, wardrobe insights, garment availability and rotation, style profiles and preference loading. Preserve separate active-auth checks and reject stale access or incomplete snapshots. No production data migration or billing changes.
- Use shared complete-profile validation on web and native; detect observed stale edits and changes to the default profile, retain drafts after ambiguous writes, and allow explicit review of removed wardrobe exclusions. Existing style-profile RPC does not provide an atomic compare-and-swap revision, so preflight conflict checks are not a guarantee against simultaneous edits.
- Block new outfit generation when a selected preference cannot be loaded or no longer exists, rather than silently ignoring exclusions. Keep previously saved, worn and pinned outfits intact. Native weekly saves verify the returned owner, week, revision and complete payload; history and availability reads must be complete.
- Validate with one ordinary Sengi PR run, targeted jsdom interactions, actual SDK transport regression tests and both native bundle exports. Do not equate exports with device installation or claim signed-in live acceptance.


### Account and brand polish (8 December)
- Keep ordinary header/footer interface locale as a browser-local setting. The saved preferred language is an independent Settings field and only explicit changes are sent to the owner-scoped RPC. Registration has a separate preferred-language field. The profile RPC now mirrors editable name and language metadata atomically to Auth; the reviewed migration backfills existing profiles, preserves unrelated metadata and retains the verified-email admin guard. Profile initials use the saved profile and update immediately on a successful save, not stale session metadata. Native account names read the same profile. Centre studio swatches and use the new localized brand headline “Tomorrow's outfit starts today.” in the hero, metadata, footer and auth editorial. Email change is a separate release gate: verify secure confirmation to both addresses, callback handling, and billing identity/admin eligibility before exposing the action. No billing or email-provider change in this batch.

- Brand copy clarification: restore the original problem-led homepage hero, authentication editorial, closing CTA and document title. Use a distinct localized brandTagline below the full logo in the public header/footer and desktop workspace brand lockup; compact mobile headers retain the standalone logo. Keep the original logo image and unrelated profile and colour studio fixes.

- Full brand lockup clarification: `apps/web/public/logo-full.svg` embeds the unchanged original logo PNG and an English, font-independent outlined slogan, aligned below the wordmark. Header/footer and desktop workspace use the actual full asset; compact mobile headers retain the original PNG. The problem-led hero remains unchanged. No external fonts or image services required.
