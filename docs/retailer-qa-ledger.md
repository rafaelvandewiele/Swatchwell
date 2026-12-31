# Retailer QA ledger — 8 December 2026

This ledger covers every currently recognised retailer (106). Historical live observations are imported from the existing 6 December Sengi coverage logs, not newly executed live tests. The baseline was 105 stores: 8 complete, 12 partial, 1 unclassified, 32 without a discovered product URL and 52 unavailable. A missing discovered URL does not establish an import failure. Later successful samples do not establish coverage across a retailer's catalogue.

The new per-retailer synthetic HTTP tests exercise product metadata, photo validation and failure handling without contacting stores or creating production accounts. They are separate from live verification. All stores still require current, source-authorised product/photo tests; do not mark a retailer fully supported on synthetic results alone. The bulk live workflow remains disabled. No retailer access refusal is bypassed.

Historical logs: [#346](https://github.com/rafaelvandewiele/Swatchwell/actions/runs/47655725476/job/146101558295), [#350](https://github.com/rafaelvandewiele/Swatchwell/actions/runs/47656933059/job/146105417934), [#351](https://github.com/rafaelvandewiele/Swatchwell/actions/runs/47657264157/job/146106471799), [#353](https://github.com/rafaelvandewiele/Swatchwell/actions/runs/47657734085/job/146107943565). Recent production aggregates: Lacoste 2×403, ASICS 1×403, Zalando 1×403; no successful import recorded in the four bounded diagnostic events reviewed.

| Retailer | Baseline #346 | Later historical observations | Current next action |
|---|---|---|---|
| Suitsupply | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| Charles Tyrwhitt | complete (1505×1890) | — | Current authorised product/photo verification |
| Massimo Dutti | unavailable; HTTP 200; product not recognised | — | Current authorised product/photo verification |
| Zara | unavailable; HTTP 200; product not recognised | — | Current authorised product/photo verification |
| Ralph Lauren | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| H&M | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| Uniqlo | partial | #350 complete (1500×2000); #351 complete (1500×2000); #353 complete (1500×2000) | Current authorised product/photo verification |
| Zalando | unavailable; HTTP 403 | — | Recent production HTTP 403; permitted-source verification required |
| Mango | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| COS | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| ARKET | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| ASOS | no_product_link; HTTP 200 | — | Find representative official product links |
| Dickies | unavailable | — | Current authorised product/photo verification |
| Colorful Standard | complete (3000×3750) | — | Current authorised product/photo verification |
| Portuguese Flannel | partial (2000×2500) | — | Current authorised product/photo verification |
| Boggi Milano | unavailable; HTTP 200; product not recognised | — | Current authorised product/photo verification |
| Jack & Jones | partial (4235×5646) | — | Current authorised product/photo verification |
| AMI Paris | complete (2280×2850) | — | Current authorised product/photo verification |
| Carhartt WIP | unavailable; HTTP 200; product not recognised | — | Scoped Amplience gallery patch; live importer not yet verified |
| Brooklyn | partial | #350 partial; #351 partial; #353 complete (1331×1999) | Current authorised product/photo verification |
| Dan John | complete (1800×2700) | — | Current authorised product/photo verification |
| PME Legend | partial | #350 partial; #351 partial; #353 partial | Current authorised product/photo verification |
| Carhartt | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| JBC | no_product_link; HTTP 200 | — | Find representative official product links |
| ZEB | partial | #350 complete (1800×2700); #351 unavailable; #353 unavailable | Current authorised product/photo verification |
| e5 | complete (727×1091) | — | Current authorised product/photo verification |
| C&A | no_product_link; HTTP 200 | — | Find representative official product links |
| WE Fashion | unavailable; HTTP 404 | — | Current authorised product/photo verification |
| Bel&Bo | partial | #350 partial; #351 complete (1280×1920); #353 unavailable; HTTP 200 | Current authorised product/photo verification |
| INNO | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| Torfs | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| A.S.Adventure | no_product_link; HTTP 200 | — | Find representative official product links |
| Veritas | no_product_link; HTTP 200 | — | Find representative official product links |
| Bellerose | complete (4000×3000) | — | Current authorised product/photo verification |
| Essentiel Antwerp | unavailable; HTTP 404 | — | Current authorised product/photo verification |
| Arte Antwerp | complete (1500×2250) | — | Current authorised product/photo verification |
| CKS | no_product_link; HTTP 200 | — | Find representative official product links |
| LolaLiza | no_product_link; HTTP 200 | — | Find representative official product links |
| Xandres | no_product_link; HTTP 200 | — | Find representative official product links |
| Mayerline | unavailable | — | Current authorised product/photo verification |
| Paprika | unavailable | — | Current authorised product/photo verification |
| River Woods | no_product_link; HTTP 200 | — | Find representative official product links |
| Selected | no_product_link; HTTP 200 | — | Find representative official product links |
| ONLY | no_product_link; HTTP 200 | — | Find representative official product links |
| Vero Moda | no_product_link; HTTP 200 | — | Find representative official product links |
| NAME IT | no_product_link; HTTP 200 | — | Find representative official product links |
| PIECES | no_product_link; HTTP 200 | — | Find representative official product links |
| VILA | no_product_link; HTTP 200 | — | Find representative official product links |
| Bershka | no_product_link; HTTP 200 | — | Find representative official product links |
| Pull&Bear | no_product_link; HTTP 200 | — | Find representative official product links |
| Stradivarius | no_product_link; HTTP 200 | — | Find representative official product links |
| Reserved | unavailable; HTTP 301 | — | Current authorised product/photo verification |
| Sinsay | unavailable; HTTP 301 | — | Current authorised product/photo verification |
| Primark | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| Kiabi | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| HEMA | partial | — | Current authorised product/photo verification |
| Next | unavailable | — | Current authorised product/photo verification |
| Marks & Spencer | unclassified | — | Scoped gallery CDN and knitted-top category patch; live importer not yet verified |
| ABOUT YOU | unavailable; HTTP 200; product not recognised | — | Current authorised product/photo verification |
| Peek & Cloppenburg | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| Tommy Hilfiger | unavailable; HTTP 302 | — | Current authorised product/photo verification |
| Calvin Klein | unavailable; HTTP 301 | — | Current authorised product/photo verification |
| BOSS / HUGO | no_product_link; HTTP 200 | — | Find representative official product links |
| GANT | no_product_link; HTTP 200 | — | Find representative official product links |
| Lacoste | unavailable; HTTP 403 | — | Recent production HTTP 403; permitted-source verification required |
| Fred Perry | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| Scotch & Soda | complete (1125×1500) | #350 partial (1125×1500); #351 unavailable; HTTP 200; #353 unavailable | Current authorised product/photo verification |
| Superdry | no_product_link; HTTP 200 | — | Find representative official product links |
| Marc O'Polo | no_product_link; HTTP 200 | — | Find representative official product links |
| State of Art | no_product_link; HTTP 200 | — | Find representative official product links |
| Cast Iron | unavailable | — | Current authorised product/photo verification |
| Vanguard | unavailable; HTTP 301 | — | Current authorised product/photo verification |
| No Excess | partial | #350 complete (1212×1750); #351 complete (1212×1750); #353 complete (1212×1750) | Current authorised product/photo verification |
| OLYMP | no_product_link; HTTP 200 | — | Find representative official product links |
| ETERNA | no_product_link; HTTP 200 | — | Find representative official product links |
| Seidensticker | no_product_link; HTTP 200 | — | Find representative official product links |
| Hackett London | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| Brooks Brothers | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| Les Deux | no_product_link; HTTP 200 | — | Find representative official product links |
| Dstrezzed | partial (1800×2600) | #350 partial (1800×2600); #351 partial (1800×2600); #353 partial | Current authorised product/photo verification |
| ARMEDANGELS | partial (1024×1475) | #350 partial; #351 unavailable; HTTP 200; #353 partial (1024×1475) | Current authorised product/photo verification |
| Levi's | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| G-STAR | no_product_link; HTTP 200 | — | Find representative official product links |
| Diesel | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| Replay | unavailable | — | Current authorised product/photo verification |
| Lee | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| Wrangler | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| Nike | no_product_link; HTTP 200 | — | Find representative official product links |
| adidas | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| PUMA | no_product_link; HTTP 200 | — | Find representative official product links |
| New Balance | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| ASICS | unavailable; HTTP 403 | — | Recent production HTTP 403; permitted-source verification required |
| Notre | Not in baseline | — | Added after baseline; exact ASICS independent-source fixture only; broader coverage unverified |
| Converse | partial | — | Current authorised product/photo verification |
| Vans | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| Decathlon | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| JD Sports | unavailable | — | Current authorised product/photo verification |
| Foot Locker | no_product_link; HTTP 200 | — | Find representative official product links |
| SNIPES | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| Sarenza | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| Clarks | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| Timberland | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| The North Face | unavailable | — | Current authorised product/photo verification |
| Patagonia | no_product_link; HTTP 200 | — | Find representative official product links |
| Columbia | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| Birkenstock | unavailable | — | Current authorised product/photo verification |

## Evidence for new gallery changes

- [Carhartt WIP Lucas shirt](https://www.carhartt-wip.com/en-be/p/l-s-lucas-shirt-blue-bleached-1085): published same-article ST and OF gallery URLs on the Amplience tenant. [Frontier shirt](https://www.carhartt-wip.com/en-be/p/s-s-frontier-t-shirt-white-1220) independently shows the ST-01 product-only front. Preserve exact article and colour identifiers and reject other tenants/unknown transforms. These observations are not a successful live Edge Function import.
- [Marks & Spencer knitted top](https://www.marksandspencer.com/embellished-funnel-neck-knitted-top-with-wool/p/clp61248223): published product image uses the scoped digitalcontent route. Do not infer model-free status from its numerical view suffix. Verify actual binary delivery separately.

## Follow-up public-link evidence — 8 December, after #110

The following are real public product URLs discovered in indexed storefront pages or official catalogue links. This is URL/metadata research, **not** a successful live Swatchwell import or a binary-image audit. No copied retailer image is stored in this repository. Where the source tool could not open the product page, that is explicitly noted.

| Retailer ID | Example | Observation |
|---|---|---|
| as | [Product](https://www.asos.com/nl/asos-design/asos-design-regular-fit-oxford-overhemd-in-blauw/prd/211324690) | indexed product and observed extensionless gallery; direct source handling candidate |
| jbc | [Product](https://www.jbc.be/nl-be/heren/kleding/hemden/blauw-hemd-slim-fit-lichtblauw-iveo/318946BLL.html?dwvar_318946_color=BLL) | indexed product, exact article code and observed 300px ImageKit gallery |
| ca | [Product](https://www.c-and-a.com/be/nl/shop/business-overhemd-regular-fit-kent-strijkvrij-gestreept-2258399/2) | linked by official catalogue; direct page unavailable to browser tool |
| asadventure | [Product](https://www.asadventure.com/nl/p/fynch-hatton-hemd-16098780-A12BCB1024.html?colour=10296) | linked by official catalogue; direct page unavailable to browser tool; no CDN scope inferred from swatch |
| veritas | [Product](https://www.veritas.be/nl_be/effen-thermosokken-met-comfortboord-118159560002-i40) | indexed individual product; socks mapped to Accessories |
| cks | [Product](https://www.cks-fashion.com/nl-nl/blouse-korte-mouwen-rosaline-blauw-143727BLM.html) | indexed individual product; exact URL shape |
| lolaliza | [Product](https://www.lolaliza.com/be-nl/high_waist_straight_7%252F8_jeans-dark_blue-22000675_0501.html) | linked by official catalogue; direct page unavailable; encoded slash remains rejected for automatic import |
| xandres | [Product](https://www.xandres.com/nl-nl/products/blouse-met-contrasterende-strepen-blauw-61806-01-2486) | indexed individual product; no new API/CDN route enabled |
| converse | [Product](https://www.converse.com/shop/p/chuck-taylor-all-star-canvas-unisex-low-top-shoe/M9166_070.html) | indexed US product, not confirmation of Belgian product availability |

JBC publishes an ImageKit SEO URL such as `https://media.jbc.be/ik-seo/jbc/products/images/318946BLL_2_l_model/tr%3Adi-%40%40jbc%40%40products%40%40images%40%40404.jpg%2Cw-300/blauw-hemd%2C-slim-fit.jpg` and an exact same-article gallery view ending in `318946BLL_50_l`. The latter is not claimed to be a verified packshot. The documented `ik-seo` route identifies the underlying asset; the `di` transform can substitute a 404 image. The importer may recover the same original filename without the default-image transform. [ImageKit SEO URLs](https://imagekit.io/docs/seo-friendly-url), [ImageKit transformation and default image](https://imagekit.io/docs/image-transformation).

ASOS publishes `https://images.asos-media.com/products/asos-design-regular-fit-oxford-overhemd-in-blauw/211324690-1-blue?%24n_640w%24=&fit=constrain&wid=513` and same-ID numbered views. The bounded source recovery preserves the exact path and removes only the observed sizing/preset parameters. The direct original's binary dimensions, accessibility and model-free status still need actual verification. No numeric view is automatically classified as a studio photo.

JBC category-navigation `cgid` and ASOS `ctaref` / `featureref1` are ignored only on their observed product path shapes and never remove a meaningful colour/variant. JBC's exact article suffix and matching redundant colour selector may match the bare canonical URL; a conflicting selector must not. New URL-shape and photo-recovery tests use synthetic JPEGs. General image ranking keeps one smaller explicitly published same-identity rendition as a fallback; existing byte, dimension, request and time budgets remain unchanged.

## Follow-up Bestseller storefront evidence

- [SELECTED product](https://www.selected.com/nl-be/p/katoenen-overhemd/16101696_ChocolateChip_1310601): current public `/p/<slug>/<article>_<colour>_<variant>` route. Published product image `https://checkout.selected.com/dw/image/v2/BDTC_PRD/on/demandware.static/-/Sites-pim-catalog/default/dw42e93f21/pim-static/SL/16101696/16101696_ChocolateChip_1310601_003.jpg?sm=fit&strip=false&sw=1730` was viewable through the research browser; other gallery links were published but the browser could not retrieve them. This is not a successful live Swatchwell import. The checkout hostname is image-only, restricted to the observed Salesforce DIS path, with exact article/colour/variant matching and no inferred numbered view types. The test image caption for `_001` is synthetic, not a confirmed studio photo.
- [VILA product](https://www.vila.com/nl-be/visofie-lange-mouwen-overhemd-14121998_CoffeeBean_1339664.html), [PIECES product](https://www.pieces.com/nl-be/pceverett-loose-overhemd-17167784_CoffeeQuartz_1333214.html), [PIECES GTIN product](https://www.pieces.com/nl-be/pcluna-gesmokte-taille-overhemd-5716000770519.html): observed legacy exact product paths, not verified live imports. Require matching canonical Open Graph URL for metadata fallback. No new image host for VILA/PIECES.
- [Vero Moda product](https://www.veromoda.com/nl-be/product/10366078_2051_1372883/relaxed-fit-overhemd-kraag-overhemd): already-supported PDP shape; direct page unavailable to browser tool. No unverified CDN added.

## Follow-up State of Art, OLYMP and Seidensticker evidence

- [State of Art](https://www.stateofart.com/products/overhemd-met-ruitpatroon-26902-3614?variant=58354576720259) and [second product](https://www.stateofart.com/products/overhemd-met-all-over-print-26912-5956?variant=58354584617347): indexed current Shopify-shaped `/products/<handle>?variant=<id>` URLs with named product, article/colour and size selection. Enable the documented bounded Product Ajax candidate and published Shopify image host; actual .js endpoint and image download were unavailable to the research tool, so platform response and photo availability are not verified. Fixture URLs and images are synthetic, not an observed CDN asset. No retry following explicit refusal.
- [OLYMP](https://www.olymp.com/be_nl/OLYMP-Luxor/p/78860500), [same article with other breadcrumb and locale](https://www.olymp.com/nl_nl/Overhemd/OLYMP-Luxor/Button-down/Wit/p/78860500) and [bare path](https://www.olymp.com/be_en/p/78860500): indexed same eight-digit article identifier. Canonical matching is scoped to the same host, same locale, same full code and same query selectors, with bounded breadcrumb segments. No new unverified CDN. Actual photo unverified.
- [Seidensticker product with recommendation context](https://www.seidensticker.com/eu/en/regular-business-shirt-structure-white-21272-2650?emcs0=4&emcs1=Produktdetailseite&emcs2=01.942590&emcs3=01.451350&page=18&refUid=category-herrenhemdenbusiness) and [same product with different context](https://www.seidensticker.com/eu/en/regular-business-shirt-structure-white-21272-2650?emcs0=4&emcs1=Produktdetailseite&emcs2=01.840620&emcs3=01.253690&page=13&refUid=category-herrenhemdenbusiness): same product URL path, varying recommendation navigation. Strip only these observed bounded parameter shapes on exact retailer product routes; retain explicit variant/colour selectors. Require exact canonical identity for plain OG product fallback; do not infer a new image host.

All three improvements are synthetic-tested candidates, not current live import passes.


### Additional storefront evidence (8 December, after #112)

- [State of Art Belgian shirt](https://www.stateofart.be/products/essentials-strijkvrij-overhemd-91200-1100?variant=58309116297603): accessible product page. Published same-host Shopify gallery URLs include `/cdn/shop/files/91200-1100.jpg?v=1782136869&width=3840`. The Belgian hostname was absent. The documented Shopify Product Ajax API is enabled for the observed product paths; real Ajax response and image bytes remain unverified. Explicit variant selection is tested synthetically.
- [Les Deux](https://lesdeux.com/products/garment-dyed-shirt-black): accessible product page; observed gallery URL `https://cdn.shopify.com/s/files/1/2987/0758/files/23495091_1002735_100-Black_1437.webp?crop=center&height=515&v=1792571618&width=400`. Scope recovery to the same tenant, file, version and known centre-crop transform. Original binary availability and studio/model view are not verified; no numbered-view semantics assumed.
- [OLYMP](https://www.olymp.com/be_nl/Comfort-Fit/Lichtblauw/p/11802410): accessible article page with article 11802410; the official collection also publishes a longer path ending in the identical article in the identical locale. Permit only that identity-preserving path equivalence.
- [ETERNA](https://www.eterna.de/eterna-1863-luxury-shirt-modern-fit-hemd-weiss-einfarbig-8217x65920?number=8217.X659.20-39): observed article/colour plus collar size query. Only an exact redundant article/colour may be removed.
- [Seidensticker](https://www.seidensticker.com/eu/en/regular-business-shirt-structure-white-21128-2650?emcs0=1&emcs1=Produktdetailseite&emcs2=60.134541&emcs3=60.527411&page=2&refUid=damen-bekleidung-strick): observed recommendation navigation keys on product URLs; no change to variant selectors.
- [GANT](https://www.gant.be/nl-be/p/hemd-van-dobbyweefsel-met-krijtstrepen-eggshell/3263042-113) and [Superdry](https://www.superdry.be/be-nl/heren/hemden/katoenen-lumberjack-overhemd-met-lange-mouwen-277859.html): product paths linked from official collections; direct product pages unavailable in the research browser. No guessed CDN host.

All changes require synthetic regression tests. None of these observations proves a successful authenticated production import. See [Shopify Product API](https://shopify.dev/docs/api/ajax/reference/product) and [image_url sizing](https://shopify.dev/docs/api/liquid/filters/image_url). Existing external-access restrictions remain in force.


## Follow-up GANT and BOSS product routes

- [GANT white Oxford shirt](https://gant.com/p/classic-regular-oxford-shirt-white/3000200-110): public page and both explicitly published model-fv and flat-fv images were viewable during research. The latter is a standalone front view of the white shirt. The Salesforce PhotoStudio path contains the article and colour, and distinct cache hashes/timestamps. [Black Oxford shirt](https://gant.com/p/regular-fit-pinpoint-oxford-shirt-black/3000300-5) publishes a flat-fv link with colour 005 for article suffix 5, but that image was not retrievable by the research tool. Match only observed photo-route shapes and exact article/colour; numeric colour padding is preserved. Prefer the actual flat front URL already published by the retailer. No derived or invented image URL and no new CDN hostname. Browser display is not a production binary-resolution or signed-in import test.
- [BOSS example product link](https://www.hugoboss.com/be/t-shirt-van-stretchkatoen/hbeu50542968_237.html) was indexed with a 32-character hexadecimal tduid parameter. [Tradedoubler documentation](https://dev.tradedoubler.com/tracking/advertiser/) identifies TDUID as a tracking identifier. Strip only this observed shape on the exact known product route; preserve colour/variant selectors and require matching canonical OG URL for the new metadata fallback. The actual BOSS page/image could not be opened; photo delivery remains unverified. No new CDN allowed.

## Follow-up Zara / Massimo Dutti product evidence

- [Zara Belgium actual numeric v1 link](https://www.zara.com/be/nl/relaxed-fit-overhemd-met-zakken-p04391804.html?v1=561615146) opened in public research. The published primary image at static.zara.net was an on-model view; no standalone binary for this variant was obtained. Preserve v1 only on observed article-route shapes, require exact selected-variant structured/OG identity and do not use default OG images for an explicitly matched structured variant. A same-locale product slug redirect was observed from /be/nl/overhemd-regular-fit-p04493144.html to /be/nl/regular-fit-overhemd-p04493144.html with the same article code. Different locale, article or v1 remains distinct.
- [Massimo Dutti Belgian white shirt](https://www.massimodutti.com/be/overhemd-regular-fit-popeline-100-katoen-l01906256?pelement=67504306): the public page published exact same-colour 01906256250-o6 and -o7 on-model images, and -o1 standalone front, all visually viewed during research. Scope these labels and gallery enrichment to this exact selected article/colour and observed asset route, with an existing proven image anchor. No inference that o1, o6 or o7 mean the same for another product. No new host or invented image URL. Binary size and authenticated import not verified.


## Follow-up Shopify adapter and retailer status (31 December 2026)

Candidate commits: #157 `0df09893a445268f64c2fb94bcc9d94f421151e9`; additive #158 `d87de01731293f367c5377e3e1c964f72acf4e97` (base #153 `0e90b60bca2ce87c645136753b56dafbde0cc468`). Test date: 2026-12-31. All test photos below are synthetic. No retailer product or image bytes were fetched for these checks.

The four separate decision fields below are not interchangeable. “Technically suitable” means only that the shared route/parser is a plausible fit; “live validated” requires current product, variant and image bytes; “rights confirmed” requires permission for the intended fetch, private storage and display; “status” is whether the retailer is enabled.

| Store | Published source, article / variant and region | Photo evidence | Technically suitable | Live validated | Rights confirmed | Status |
|---|---|---|---|---|---|---|
| State of Art | [Belgian Essentials shirt](https://www.stateofart.be/products/essentials-strijkvrij-overhemd-91200-1100?variant=58309116297603), article 91200-1100, variant 58309116297603, BE | Historical page published `/cdn/shop/files/91200-1100.jpg`; binary, actual variant mapping and dimensions not rechecked | Shopify adapter candidate; current Ajax response unverified | No | No evidence for Swatchwell photo reuse | Blocked |
| Portuguese Flannel | [Granular - Blue](https://www.portugueseflannel.com/products/granular); public search result did not establish a variant ID or market-specific selector | Historical ledger result partial (2000×2500); no current article/colour association or binary check | Shared Shopify adapter candidate; current Ajax response unverified | No | No specific photo reuse grant located in [terms](https://www.portugueseflannel.com/pages/terms-conditions) | Blocked |
| Dstrezzed | [The Kirk Shirt](https://www.dstrezzed.com/products/the-kirk-shirt?variant=43583221563641), article 303714-NOS, variant 43583221563641; official .com shop | Historical results partial (1800×2600); no current product-to-colour image bytes validated | Shared Shopify adapter candidate; Dstrezzed truncation guard has synthetic coverage | No | No specific photo reuse grant located in [terms](https://www.dstrezzed.com/pages/terms-conditions) | Blocked |
| ZEB | [ELEMENT shirt, beige](https://www.zeb.be/products/element-hemden-lange-mouwen-beige-elywt00187-sze0-caribou), reference ELYWT00187_SZE0 CARIBOU, BE; current published snippet had sizes but no verified variant ID | Historical #350 sample was 1800×2700; #351 and #353 were unavailable. No current bytes or exact relation to that article were verified | Existing Shopify-shaped route is a candidate | No; temporary unavailability vs parser fault remains unresolved | No current image-use grant found; the available [2017 terms](https://static-cdn.zeb.be/downloads/Algemene_Voorwaarden_v2017.pdf) are stale | Blocked |
| Notre | [Run T-Shirt in White](https://www.notre-shop.com/products/run-t-shirt-in-white); US storefront, no verified variant ID or Belgian market | No current binary or variant/photo relation verified | `/products/` shape alone is insufficient; Ajax interface unverified | No | No evidence found | Blocked |
| Les Deux | [Garment Dyed Shirt Black](https://lesdeux.com/products/garment-dyed-shirt-black); no verified variant selector | Historical crop was 400×515; original image and exact variant mapping not verified | No: adapter is not configured and a Shopify CDN URL alone proves no Ajax interface | No | No; [terms](https://lesdeux.com/pages/terms-conditions) require permission to use site content and say content must not be copied or saved | Blocked |
| Scotch & Soda | [Essential Solid Organic Shirt](https://ae.scotch-soda.com/products/165316-0765), indexed variant 49763610525836, SKU 8719029794082, UAE market | Indexed variant record showed `featured_image:null`; no photo binary validated | No for Belgian/EU import: observed Shopify-shaped source is UAE and the EU adapter flag remains off | No | No evidence found | Blocked |
| Zalando | No product identity was collected after the existing Belgium HTTP 403; current [integration options](https://partner.zalando.com/university/article/integration-options) are Partner Program connections | No photo evidence | No public consumer feed established; partner access/approval would be needed | No | No applicable public feed or reuse permission established | Blocked |
| ASOS | [ASOS Design regular-fit Oxford shirt, blue](https://www.asos.com/nl/asos-design/asos-design-regular-fit-oxford-overhemd-in-blauw/prd/211324690), article 211324690; no verified variant | No new image bytes checked | No under the current public route | No | No; [terms](https://www.asos.com/terms-and-conditions/) prohibit automated extraction/screen scraping and restrict commercial content use | Blocked |

### Existing ten active retailers: unchanged regression status

The following rows record synthetic regression coverage at candidate #158; they do not certify new live imports or image rights. The synthetic variant ID 102 in the six Shopify rows is a fixture ID, not a retailer ID. Active status is preserved.

| Store | Source / article / variant / market represented | Photo evidence | Technically suitable | Live validated | Rights confirmed | Status |
|---|---|---|---|---|---|---|
| AMI Paris | [Belgian shirt path](https://www.amiparis.com/en-be/products/blue-cotton-shirt-with-ami-de-coeur-hsh958co03074844), synthetic `variant=102`, BE locale | Synthetic bytes only | Yes, existing Shopify route | No live check; synthetic regression passed | Not re-assessed | Active, unchanged |
| Arte Antwerp | [Pink Serial T-shirt path](https://arte-antwerp.com/products/pink-serial-t-shirt-white), synthetic `variant=102` | Synthetic bytes only | Yes, existing Shopify route | No live check; synthetic regression passed | Not re-assessed | Active, unchanged |
| Bellerose | [Gollip shirt path](https://bellerose.com/products/men-shirts-gollip-blue-fog), synthetic `variant=102` | Synthetic bytes only | Yes, existing Shopify route | No live check; synthetic regression passed | Not re-assessed | Active, unchanged |
| Colorful Standard | [Organic button-down path](https://colorfulstandard.com/products/organic-button-down-shirt-shirt-polar-blue-male), synthetic `variant=102` | Synthetic bytes only | Yes, existing Shopify route | No live check; synthetic regression passed | Not re-assessed | Active, unchanged |
| Dan John | [Linen shirt path](https://danjohn.com/it-it/products/camicia-misto-lino-coreana-a-righe-celeste), synthetic `variant=102`, IT locale | Synthetic bytes only | Yes, existing Shopify route | No live check; synthetic regression passed | Not re-assessed | Active, unchanged |
| No Excess | [Sedoc shirt path](https://no-excess.com/products/sedoc-travel-shirt-dark-brown), synthetic `variant=102` | Synthetic bytes only | Yes, existing Shopify route | No live check; synthetic regression passed | Not re-assessed | Active, unchanged |
| Charles Tyrwhitt | [Pure merino jumper](https://www.charlestyrwhitt.com/eu/en_IE/pure-merino-zip-neck-jumper---olive-green/KNJ0432OLV.html), article KNJ0432OLV, EU/IE path | Synthetic bytes only | Yes, existing route | No live check; active-reference fixture passed | Not re-assessed | Active, unchanged |
| Uniqlo | [Belgian English colour link](https://www.uniqlo.com/be/en/products/E486578-000/00?colorDisplayCode=65), article E486578-000, colour code 65, BE | Synthetic bytes only | Yes, existing route | No live check; three locale fixtures passed | Not re-assessed | Active, unchanged |
| Brooklyn | [The Oxford shirt](https://www.brooklyn.be/nl/twelve-ounce-lichtblauw-the-oxford-hemd-blauw-201887186-1264), article suffix 201887186-1264, BE/NL | Synthetic bytes only | Yes, existing route | No live check; active-reference fixture passed | Not re-assessed | Active, unchanged |
| e5 | [Matinique blue shirt](https://www.e5.be/nl/matinique-blauw-hemd-regular-fit-30205626-8337249), article suffix 8337249, BE/NL; matching French path is covered | Synthetic bytes only | Yes, existing route | No live check; NL/FR nested image fixtures passed | Not re-assessed | Active, unchanged |

The composed #153/#158 candidate passed 197/197 offline Node TypeScript-transform tests: 132 offline importer, 23 active-reference, 7 active-store selection, 22 Shopify variant-integrity and 13 targeted selector/image cases. These results validate parser behavior against synthetic fixtures only. No new store was enabled and no live storefront or photo fetch was performed.
