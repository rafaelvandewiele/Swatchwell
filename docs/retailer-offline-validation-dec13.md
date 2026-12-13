# Dependency-free importer validation, 13 December 2026

Validated base: `ac80001752925446682963eb09c886ec4466b9f0`. The actual importer, HTTP transport, handler, shared normalization and relevant test modules were reconstructed locally from GitHub source because cloning and raw downloads remained unavailable. Existing files were compared against their Git blob hashes. The root and nested package module settings were retained. No npm dependency installation, remote merchant request, production database change or paid runner was used.

## Results

- Original offline suite: 246 passed, zero failures.
- Added 66 chain tests for 22 deferred retailers: exact published photo import; unrelated image redirect and low-resolution byte rejection; active production handler denial before quota and upstream requests.
- Shared the existing active-store reference fixtures between Vitest and the dependency-free Node runner, avoiding a second maintained copy. 21 handler tests passed, including all ten active candidates, six Shopify variant checks and five additional e5/Uniqlo language-route cases (each checks success, photo opt-out, missing exact photo and unrelated redirect).
- Final `npm run test:import:offline` under Node 22.16.0: **333 passed, 0 failed, 0 skipped**.
- Strict TypeScript check of the actual importer and its transitively imported modules passed: `tsc --noEmit --strict --target es2022 --module esnext --moduleResolution bundler --allowImportingTsExtensions --lib es2022,dom,dom.iterable supabase/functions/import-wardrobe-product/handler.ts`.
- The first reconstructed package-level run was missing the repository's two nested ESM package manifests and failed to load the modules. Both original manifests were recovered byte-for-byte; the rerun of the actual package command passed. No source or project module settings were changed to make the tests pass.

## Retailer coverage

Active-handler references: AMI Paris, Arte Antwerp, Bellerose, Brooklyn, Charles Tyrwhitt, Colorful Standard, Dan John, e5, No Excess, Uniqlo.

Deferred parser/transport references: Lee, Wrangler, Primark, Lacoste, The North Face, Columbia, Dickies, Sarenza, Brooks Brothers, Clarks, Mango, adidas, Zalando, New Balance, Next, Levi's, Diesel, Vans, Timberland, Foot Locker, ONLY, Converse.

The 106-catalogue generic fixtures are also included in the original suite. The 22 new retailer chains are individual historical URL shapes with controlled HTML and JPEG bytes, not a bulk live check. For opaque Zalando/ONLY media, tests anchor a single explicitly supplied image and verify that an unrelated redirect cannot replace it; they do not infer identity from opaque filenames alone.

## Release gate

No retailer was enabled. No production code, policy, source rights, quota, billing or data was changed in this validation commit. These results establish offline behavior of the tested importer, not current merchant availability, visual accuracy of live images, legal authorization, the web/mobile builds, full Vitest, genuine Stripe sandbox flow or end-to-end live user acceptance. The normal CI and browser/live checks remain required before merging/releasing. Do not start a paid runner or exceed the documented Sengi budget. Keep #116 open.
