# Coordinated release acceptance checkpoint — 13 December 2026

This draft combines the exact retailer candidate #152 (aca76bbcfd9e97de3307ebd07c8468858784a935) and billing candidate #139 (dd0c6d6aabd3c56f0c79e6f9f4aabdbcc1b32092) on main 2e884433b7887ff39706002f75d2af33c13bb743. No production cutover. No store added to the active list, no new billing activation and no unverified spend. The current main tree was compared byte for byte with the passing CI head c6ecc969d7a8f863b911f9dac57b7f3fb25e148f (run 49118479810): zero differing paths. That run passed web build, private-import extension build, mobile typecheck/lint and native release config; optional native bundle exports and browser tests were skipped. It does not certify these new candidate changes.

## Source and test checkpoint

- Retailer: 357/357 offline importer tests, strict actual handler TypeScript passed; e5 unnumbered primary image correction reproduced four failures before fix and passed afterward.
- Billing: 34/34 dependency-free tests, including six local replay checks using genuine selected sandbox provider fields (consistent substituted customer/session/subscription/invoice IDs). Actual test catalogue, portal config, historical paid Checkout, linked invoice and current canceled subscription re-read via provider. Historic test customer still exists; do not claim new cleanup. No current candidate Checkout or actual signed event delivery.
- No dependency lockfile change across either candidate. Both sets of changes are conflict-free. This branch is a combined candidate to avoid redundant full builds; source PRs remain separately reviewable.

## Individual public-source checks

These are public text/index results consulted 13 December, with reported crawl age, NOT raw HTTP requests from the deployed importer and NOT a photo-copying diagnostic. No raw image bytes retrieved or saved.

| Active store | Exact reference | Result / freshness |
| --- | --- | --- |
| AMI Paris | https://www.amiparis.com/en-be/products/blue-cotton-shirt-with-ami-de-coeur-hsh958co03074844 | Exact indexed product with HSH958.CO0307.4844 and blue/white colour, last week; direct page extraction unavailable. |
| Arte Antwerp | https://arte-antwerp.com/products/pink-serial-t-shirt-white | Product page text: white colour; last week. |
| Bellerose | https://bellerose.com/products/men-shirts-gollip-blue-fog | Product page text: checked shirt, Blue fog; two weeks. |
| Brooklyn | https://www.brooklyn.be/nl/twelve-ounce-lichtblauw-the-oxford-hemd-blauw-201887186-1264 | Official category still links exact item; direct PDP extraction unavailable, including two alternative articles. Category index last week/two weeks. |
| Charles Tyrwhitt | https://www.charlestyrwhitt.com/eu/en_IE/pure-merino-zip-neck-jumper---olive-green/KNJ0432OLV.html | Product page code and linked image metadata; two days. |
| Colorful Standard | https://colorfulstandard.com/products/organic-button-down-shirt-shirt-polar-blue-male | Product page colour and separate size selectors; two months, not today's availability. |
| Dan John | https://danjohn.com/it-it/products/camicia-misto-lino-coreana-a-righe-celeste | Product code and colour-specific page; three months, not today's availability. |
| e5 | https://www.e5.be/nl/matinique-blauw-hemd-regular-fit-30205626-8337249 and https://www.e5.be/fr/matinique-chemise-bleue-regular-fit-30205626-8337249 | Both product text and article-bound primary/numbered image URL metadata, crawled today; corrected exact primary-photo helper. |
| No Excess | https://no-excess.com/products/sedoc-travel-shirt-dark-brown | Product page, dark brown and article 33410885SN; out of stock in last-week snapshot, not an import failure. |
| Uniqlo | https://www.uniqlo.com/be/en/products/E486578-000/00?colorDisplayCode=65 | Product page, selected colour 65 BLUE; two months. |

Zalando, still deferred: https://www.zalando.be/polo-ralph-lauren-custom-fit-garment-dyed-oxford-shirt-overhemd-brown-po222d0pm-o12.html was indexed with exact PO222D0PM-O12; direct retrieval unavailable. No claim of live importer access.

## Remaining acceptance

1. **Combined full build:** local repository clone and npm registry DNS fail, cache lacks required application dependencies. Actual Sengi credit balance cannot be read here. Keep this PR draft and no runner trigger until verified allowance; use the existing `verify-launch-candidate` label for one ordinary Sengi Basic-2 build with browser checks. If native bundle verification is also intended, review optional export duration and allowance first. Check exact final head and runner policy. Do not enable paid minutes or use GitHub-hosted runners.
2. **Genuine sandbox flow:** existing operator-only procedure in docs/billing-sandbox-smoke.md with disposable local Supabase, Stripe CLI listener and test-only credentials; no actual new hosted Checkout or verified signed callback to this candidate yet. No production key, hosted project, real email or card.
3. **Live store acceptance:** current authenticated private-use import/save/reload per approved store, with correct article, colour and decoded image; no bulk diagnostics or restrictions bypass. Exact sources, result metadata and rights evidence remain required before activation/marketing. The web index review and fixtures do not meet that gate.
4. Existing operator/legal, contract receipt, administrative review and coordinated migration/Edge/UI rollout gates remain as documented. Keep #116/#130/#137 open. No green light yet.
