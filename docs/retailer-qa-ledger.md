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
| Zalando | unavailable; HTTP 403 | — | **P0 launch priority**; exact Belgian NL/FR article and media policy implemented in draft; permitted-source verification required |
| Mango | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| COS | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| ARKET | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| ASOS | no_product_link; HTTP 200 | — | Official product URL and gallery route recorded below; current authorised import unverified |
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
| JBC | no_product_link; HTTP 200 | — | Official product URL and ImageKit route recorded below; original binary unverified |
| ZEB | partial | #350 complete (1800×2700); #351 unavailable; #353 unavailable | Current authorised product/photo verification |
| e5 | complete (727×1091) | — | Current authorised product/photo verification |
| C&A | no_product_link; HTTP 200 | — | Official product URL recorded below; direct page unavailable |
| WE Fashion | unavailable; HTTP 404 | — | Current authorised product/photo verification |
| Bel&Bo | partial | #350 partial; #351 complete (1280×1920); #353 unavailable; HTTP 200 | Current authorised product/photo verification |
| INNO | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| Torfs | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| A.S.Adventure | no_product_link; HTTP 200 | — | Official product URL recorded below; direct page unavailable |
| Veritas | no_product_link; HTTP 200 | — | Official product URL recorded below; current authorised import unverified |
| Bellerose | complete (4000×3000) | — | Current authorised product/photo verification |
| Essentiel Antwerp | unavailable; HTTP 404 | — | Current authorised product/photo verification |
| Arte Antwerp | complete (1500×2250) | — | Current authorised product/photo verification |
| CKS | no_product_link; HTTP 200 | — | Official product URL recorded below; current authorised import unverified |
| LolaLiza | no_product_link; HTTP 200 | — | Safe Belgian PDP examples recorded below; current authorised import unverified |
| Xandres | no_product_link; HTTP 200 | — | Official Belgian product links recorded below; CDN unverified |
| Mayerline | unavailable | — | Current authorised product/photo verification |
| Paprika | unavailable | — | Current authorised product/photo verification |
| River Woods | no_product_link; HTTP 200 | — | Find representative official product links |
| Selected | no_product_link; HTTP 200 | — | Official product URL and scoped CDN recorded below; live import unverified |
| ONLY | no_product_link; HTTP 200 | — | Official product and new scoped image host recorded below; binary unverified |
| Vero Moda | no_product_link; HTTP 200 | — | Official product URL recorded below; direct page unavailable |
| NAME IT | no_product_link; HTTP 200 | — | Official legacy nested links recorded below; direct pages unavailable |
| PIECES | no_product_link; HTTP 200 | — | Official legacy PDPs recorded below; current authorised import unverified |
| VILA | no_product_link; HTTP 200 | — | Official legacy PDP recorded below; current authorised import unverified |
| Bershka | no_product_link; HTTP 200 | — | Official Belgian product route recorded below; direct page unavailable |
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
| BOSS / HUGO | no_product_link; HTTP 200 | — | Official product URL recorded below; direct page and photo unavailable |
| GANT | no_product_link; HTTP 200 | — | Official product and front-view photo evidence recorded below; live import unverified |
| Lacoste | unavailable; HTTP 403 | — | Recent production HTTP 403; permitted-source verification required |
| Fred Perry | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| Scotch & Soda | complete (1125×1500) | #350 partial (1125×1500); #351 unavailable; HTTP 200; #353 unavailable | Current authorised product/photo verification |
| Superdry | no_product_link; HTTP 200 | — | Official product URL recorded below; direct page unavailable |
| Marc O'Polo | no_product_link; HTTP 200 | — | Official product route recorded below; direct page unavailable |
| State of Art | no_product_link; HTTP 200 | — | Official product and variant links recorded below; Ajax/binary unverified |
| Cast Iron | unavailable | — | Current authorised product/photo verification |
| Vanguard | unavailable; HTTP 301 | — | Current authorised product/photo verification |
| No Excess | partial | #350 complete (1212×1750); #351 complete (1212×1750); #353 complete (1212×1750) | Current authorised product/photo verification |
| OLYMP | no_product_link; HTTP 200 | — | Official article path recorded below; live import unverified |
| ETERNA | no_product_link; HTTP 200 | — | Official product/colour link recorded below; live import unverified |
| Seidensticker | no_product_link; HTTP 200 | — | Official product route recorded below; live import unverified |
| Hackett London | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| Brooks Brothers | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| Les Deux | no_product_link; HTTP 200 | — | Official product and image route recorded below; original binary unverified |
| Dstrezzed | partial (1800×2600) | #350 partial (1800×2600); #351 partial (1800×2600); #353 partial | Current authorised product/photo verification |
| ARMEDANGELS | partial (1024×1475) | #350 partial; #351 unavailable; HTTP 200; #353 partial (1024×1475) | Current authorised product/photo verification |
| Levi's | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| G-STAR | no_product_link; HTTP 200 | — | Official product URL recorded below; direct page unavailable |
| Diesel | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| Replay | unavailable | — | Current authorised product/photo verification |
| Lee | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| Wrangler | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| Nike | no_product_link; HTTP 200 | — | Official product URL recorded below; direct page unavailable |
| adidas | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| PUMA | no_product_link; HTTP 200 | — | Official variant link recorded below; live import unverified |
| New Balance | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| ASICS | unavailable; HTTP 403 | — | Recent production HTTP 403; permitted-source verification required |
| Notre | Not in baseline | — | Added after baseline; exact ASICS independent-source fixture only; broader coverage unverified |
| Converse | partial (category page, not a PDP) | — | Reject category false positive; scoped French PDP and published same-SKU photo route recorded below |
| Vans | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| Decathlon | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| JD Sports | unavailable | — | Current authorised product/photo verification |
| Foot Locker | no_product_link; HTTP 200 | — | Official article and gallery recorded below; original binary unverified |
| SNIPES | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| Sarenza | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| Clarks | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| Timberland | unavailable; HTTP 403 | — | Confirm permitted product source; do not bypass refusal |
| The North Face | unavailable | — | Current authorised product/photo verification |
| Patagonia | no_product_link; HTTP 200 | — | Official product URL recorded below; live import unverified |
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

## Sportswear and Foot Locker storefront evidence

- [PUMA](https://eu.puma.com/be/nl/pd/puma-sport-logo-play-tee-men/694317?swatch=02) publishes colour 02 as white, and other product pages publish `swatch=01` for black. Preserve only the exact numeric colour selector on the observed EU product path. No inference from numeric colour to hex; require matching product evidence and never borrow another variant's image.
- [Foot Locker](https://www.footlocker.be/nl/product/nike-air-max-tuned-1-heren-schoenen/314206535404.html) redirects to `/nl/product/~/314206535404.html`. Its published 500×500 [gallery photo](https://assets.footlocker.com/is/image/FLDM/314206535404_01?bfc=on&fmt=webp-alpha&hei=500&wid=500) was visible in the research browser; separate FLEU images are colour tiles. The original-size candidate is scoped to the same FLDM product/view and the documented [Adobe scl=1 transform](https://experienceleague.adobe.com/en/docs/dynamic-media-developer-resources/image-serving-api/image-serving-api/http-protocol-reference/command-reference/r-scl). Original-size binary delivery is **unverified**; the research tool could not retrieve that rendition. Do not mark the import as complete. No view number assumed to be a packshot.
- [Patagonia](https://eu.patagonia.com/be/en/product/mens-p-6-logo-responsili-tee/38504.html?cgid=mens-t-shirts): public product linked from its catalogue, with category-navigation `cgid`; colour selectors remain meaningful. The linked placeholder image is not a valid garment photo.
- [Nike](https://www.nike.com/be/t/sportswear-t-shirt-1iXy9GyQ/IM9339-010) and [G-STAR](https://www.g-star.com/nl_be/shop/heren/overhemden/d25196-c436-h528): indexed product detail paths with explicit article/colour evidence. Direct product retrieval was unavailable in the research browser; no new guessed image host.

The new fixtures are synthetic and do not establish live product/photo delivery.


## Follow-up GANT and BOSS product routes

- [GANT white Oxford shirt](https://gant.com/p/classic-regular-oxford-shirt-white/3000200-110): public page and both explicitly published model-fv and flat-fv images were viewable during research. The latter is a standalone front view of the white shirt. The Salesforce PhotoStudio path contains the article and colour, and distinct cache hashes/timestamps. [Black Oxford shirt](https://gant.com/p/regular-fit-pinpoint-oxford-shirt-black/3000300-5) publishes a flat-fv link with colour 005 for article suffix 5, but that image was not retrievable by the research tool. Match only observed photo-route shapes and exact article/colour; numeric colour padding is preserved. Prefer the actual flat front URL already published by the retailer. No derived or invented image URL and no new CDN hostname. Browser display is not a production binary-resolution or signed-in import test.
- [BOSS example product link](https://www.hugoboss.com/be/t-shirt-van-stretchkatoen/hbeu50542968_237.html) was indexed with a 32-character hexadecimal tduid parameter. [Tradedoubler documentation](https://dev.tradedoubler.com/tracking/advertiser/) identifies TDUID as a tracking identifier. Strip only this observed shape on the exact known product route; preserve colour/variant selectors and require matching canonical OG URL for the new metadata fallback. The actual BOSS page/image could not be opened; photo delivery remains unverified. No new CDN allowed.

## Follow-up Zara / Massimo Dutti product evidence

- [Zara Belgium actual numeric v1 link](https://www.zara.com/be/nl/relaxed-fit-overhemd-met-zakken-p04391804.html?v1=561615146) opened in public research. The published primary image at static.zara.net was an on-model view; no standalone binary for this variant was obtained. Preserve v1 only on observed article-route shapes, require exact selected-variant structured/OG identity and do not use default OG images for an explicitly matched structured variant. A same-locale product slug redirect was observed from /be/nl/overhemd-regular-fit-p04493144.html to /be/nl/regular-fit-overhemd-p04493144.html with the same article code. Different locale, article or v1 remains distinct.
- [Massimo Dutti Belgian white shirt](https://www.massimodutti.com/be/overhemd-regular-fit-popeline-100-katoen-l01906256?pelement=67504306): the public page published exact same-colour 01906256250-o6 and -o7 on-model images, and -o1 standalone front, all visually viewed during research. Scope these labels and gallery enrichment to this exact selected article/colour and observed asset route, with an existing proven image anchor. No inference that o1, o6 or o7 mean the same for another product. No new host or invented image URL. Binary size and authenticated import not verified.

## Follow-up Mayerline gallery evidence

- [Mayerline Améline blouse](https://www.mayerline.be/nl-be/shop-ameline/onze-collectie/blouses/loose-fit-blouse-met-pofmouw/001736BLD.html) publishes article 001736BLD (dark blue), three garment gallery links and a separate colour tile. The gallery URLs include `https://media.mayerline.be/ik-seo/may/products/images/001736BLD_10_l_model/tr%3Adi-%40%40may%40%40products%40%40images%40%40404.jpg%2Cw-300/loose-fit-blouse-met-pofmouw.jpg` and same-article views `001736BLD_70_l` and `001736BLD_80`. Scope the image-only hostname to the observed ImageKit tenant/asset pattern; remove the default-image transform and recover the same original, never a different colour. The research tool could not retrieve these image binaries. No numerical view is certified model-free. The model-labelled view ranks below unlabelled full-photo candidates, subject to the existing binary validation. [Another article with exact colour selector](https://www.mayerline.be/nl-be/shop-op-categorie/onze-collectie/blouses/blouse-met-strik/006168WTM.html?dwvar_006168_color=WTM) and [size-specific article](https://www.mayerline.be/nl-be/shop-op-categorie/onze-collectie/blouses/hemdblouse-met-print-in-handpainted-look/003992WTM42.html) establish the supported path shape. Conflicting/unknown colour selectors remain blocked for this CDN. No automatic live pass claimed. The isolated pure URL helper passed 18 local exact-source/negative assertions; the new integrated tests still need the combined CI run.

## Follow-up Paprika / Xandres storefront relaunch evidence

- Paprika's [current Belgian shop](https://www.paprika-shopping.be/nl/products/blouse-met-tuniekhals-en-zebraprint-h26t000232) uses the previously unrecognised `paprika-shopping.be` domain. [RetailDetail, 16 November 2026](https://www.retaildetail.nl/news/mode/failliet-paprika-maakt-online-doorstart-met-internationale-ambities/) independently confirms the relaunch. Its official catalogue also publishes `/products/chemise-en-coton-rayee-avec-broderies?variant=56072514994516` and same-host `/cdn/shop/files/` images with version and width. Enable the documented bounded Product Ajax candidate for the Belgian host only; the old .com remains HTML-only. No unverified external CDN is enabled. Paprika lists third-party brands, so do not invent Paprika as the vendor if absent. Product API and original binary retrieval remain unverified. The fixtures use synthetic images and mock responses, not copied retailer bytes.
- [Xandres regular SKU](https://www.xandres.com/nl-be/products/hemd-van-organisch-katoen-wit-14621-01-0166) and [Essentials SKU](https://www.xandres.com/nl-be/products/hemd-van-organisch-katoen-wit-ess091-01-0161) confirm current product route shapes in the public index. Accept exact canonical OG evidence only on observed Dutch/Belgian locale paths; direct retrieval and CDN could not be verified. No new API or image host is enabled.

## Follow-up ONLY, NAME IT, Bershka and Marc O'Polo — 8 December 2026

- [ONLY ONLLAXY Overhemd, Feather Gray](https://www.only.com/nl-be/product/15401078_127_1378573/regular-fit-overhemd-kraag-verlaagde-schoudernaden-overhemd) publishes `images.only.com` article 15401078, opaque folder 5310018, view 002. Both width-160 thumbnail and width-700 main-image URL have the same path and version hash `7e9b4073497c3d59a59d5c95a63422b8`. The [published larger rendition](https://images.only.com/15401078/5310018/002/only-onllaxyl-sstringdetailshirtwvnex-grijs.jpg?bg-color=%23f5f5f5&format=auto&key=productTile_mainImage-DESKTOP&metadata=c2p&quality=90&v=7e9b4073497c3d59a59d5c95a63422b8&width=700) could not be retrieved by the research tool. Accept only scoped, exact-canonical product evidence and the same published file/version; don't infer the opaque folder from the PDP colour ID, don't manufacture a higher width or call any numbered view a packshot. Actual decoded size, view and live import remain unverified.
- NAME IT's [Campanula Oxford shirt](https://www.nameit.com/nl-be/ni-kids-all-tops/ni-kids-all-tops-shirts/hemden/oxford-overhemd-13218953_Campanula_1183899.html) and [Bright White Oxford shirt](https://www.nameit.com/nl-be/ni-campaigns/ni-campaign-approved-by-kids/approved-by-kids/oxford-overhemd-13218953_BrightWhite.html) are linked by the official Belgian category; exact legacy nested PDPs, not retrieved directly. No new CDN.
- [Bershka brown checked long-sleeve shirt](https://www.bershka.com/be/nl/overhemd-met-lange-mouw-en-ruitenprint-c0p251466584.html) indexed with reference 3625/335/700; direct page unavailable. Support observed Belgian `c0p` product route and exact canonical evidence. No new CDN or variant inference.
- [Marc O'Polo striped organic cotton Oxford shirt](https://www.marc-o-polo.com/nl-be/p/oxford-overhemd-regular-gemaakt-van-gestreept-biologisch-katoen-5000009436_4440) linked from official Belgian catalogue, direct page unavailable. Exact article-colour route only; no new CDN or guessed photo.
- River Woods, Pull&Bear and Stradivarius: representative individual Belgian product URLs not established by this research. Category results are not a successful product import. No guessed routes, access workarounds or live-pass claim.

## Follow-up Converse and LolaLiza — 8 December 2026

- [Converse French Chuck Taylor All Star Classic](https://www.converse.com/fr/shop/p/chuck-taylor-all-star-classic-unisexe/M7652C_120.html) publishes SKU M7652C, colour Blanc optique, and eight photos. Three actual image renditions were viewed: `dw0e0d9210/images/a_107/M7652C_A_107X1.jpg?strip=false&sw=964` (isolated side), `dw21b31ca9/images/a_08/M7652C_A_08X1.jpg?strip=false&sw=406` (isolated side), `dw6c727d8e/images/f_08/M7652C_F_08X1.jpg?strip=false&sw=406` (isolated rear). Preserve the complete published static Salesforce path, remove only its observed resizing wrapper, and require matching SKU and no conflicting selectors. Original-size binary availability unverified. These labels are not assumed for other articles. The historical Converse result was a category URL, not a successful individual-product import. Belgian [Dutch category](https://www.converse.com/be/nl/products/alles/iconen/alle-klassieke-chucks) confirms the listing route; individual Belgian PDP variant delivery remains unverified. No new host.
- LolaLiza: [blouse met overslag](https://www.lolaliza.com/be-nl/wrap-over_blouse-05702694.html), [blouse met kant, optical white](https://www.lolaliza.com/be-nl/blouse_met_kant-optical_white-1115585.html), [luchtige zwarte blouse](https://www.lolaliza.com/be-nl/luchtige_blouse_met_fonkelende_details-black-05703333_1119.html) establish safe seven/eight-digit product ID paths, including a colour suffix. Indexed product pages identify the articles; direct retrieval of the photo/metadata was unavailable. Require exact canonical product evidence for the fallback; no new CDN or encoded-slash exception. The original, category, colour, photo and save/reload must still be checked in a current authorised import.

## Machine-readable per-retailer verification register

[retailer-qa-state.json](retailer-qa-state.json) contains exactly one record for each of the 106 recognised retailer families. It preserves all 132 bounded historical result records from the four existing diagnostics (105 + 9 + 9 + 9), and stores public or historical product references where established. Current register: 74 retailers have a representative product URL; 32 still need one. 31 have a recorded historical HTTP 403 as the current blocker. No current end-to-end pass is recorded. A prior encoded image dimension or diagnostic `complete` is not a current decoded-photo, correct-variant or wardrobe save/reload verification. The register is checked offline for catalog alignment and required fields; it does not fetch any external source. Do not populate verified fields without actual authorised evidence.

## Additional observed article routes — 8 December 2026

- [WE Fashion white slim-fit shirt](https://www.wefashion.com/nl_BE/we-fashion-heren-slim-fit-overhemd-met-structuur-44942793_0100.html) publicly identifies article 44942793 and colour 0100; [olive regular-fit shirt](https://www.wefashion.com/nl_BE/we-fashion-heren-regular-fit-overhemd-99692148_0907.html) identifies the same route shape with a different article and colour. Require exact canonical identity for the observed Belgian product path, not category or search results. Image origins and original-size retrieval not established; no new CDN.
- [HEMA babytrui Noors](https://www.hema.com/nl-be/baby/babykleding/baby-truien-gilets/babytrui-noors-33048681.html), indexed beige article 33048681, matches a historical partial result. Direct retrieval by the research tool failed. Recognise its nested Belgian article path only with exact canonical identity for the fallback; no photo pass.
- [Portuguese Flannel Denim Shirt](https://www.portugueseflannel.com/products/denim-shirt-2) is a public product page matching the historical partial result. The current exact colour/variant and decoded photo are not established. Existing Shopify support remains unchanged.

All three remain unverified end-to-end.

## P0 — Zalando (8 December, draft #117)

- The operator prioritises Zalando while retaining the 106-retailer launch scope. Historical HTTP 403 and a production access denial remain unresolved; no new live import is asserted.
- Public indexed product references: [QS dark blue, size 42](https://www.zalando.be/qs-regular-fit-stehkragen-aus-oxford-overhemd-tiefblau-qs122d0j2-k11.html?size=42), [Pier One dark blue, size S](https://fr.zalando.be/pier-one-chemise-dark-blue-pi922da31-k12.html?size=S), [Pier One light blue, size 3XL](https://fr.zalando.be/pier-one-chemise-light-blue-pi922da31-k11.html?size=3XL). The colour suffix is part of the article identity, unlike the observed size selector. These are indexed references, not successfully retrieved product pages or verified images.
- Added explicit French Belgian storefront, matching URL or explicit colour-specific article SKU, contradictory link rejection, localized colour/category hints, and same-asset published image width handling (imwidth). Preserve content filters and the full opaque media path; no generated gallery URLs or automatic packshot guessing. Keep the existing raster, resource and access checks.
- Seventeen dependency-free local test groups passed; helper modules passed strict TypeScript. Full integrated parser/fetch tests are staged, not executed. DNS prevented full checkout; remaining Sengi allowance is not verified. No live audit, paid service, or new production deployment.
- Acceptance: authorised successful product response on Belgian Dutch and French product URLs; correct article/colour across separate colour SKUs and selected sizes; correct front photo or explicitly documented fallback, largest eligible published same asset, decoded dimensions, verified account wardrobe save/reload and web/mobile sync. A source access denial is a blocker, not a pass. See [rights review](retailer-rights-review.md).

## Zalando P0 — category, half shoe size and image hint follow-up

- Official [adidas Samba](https://www.zalando.be/adidas-originals-samba-sneakers-laag-ad115o03m-a11.html?size=45.5) identifies article AD115O03M-A11, not AD115O03M-Q11, and demonstrates a real decimal shoe-size link. A single whole/half size may be discarded as non-colour navigation; duplicate, malformed and unknown selectors remain rejected.
- Official [Polo Ralph Lauren cap](https://www.zalando.be/polo-ralph-lauren-pet-dark-blue-po254b03r-k11.html), [poloshirt](https://www.zalando.be/polo-ralph-lauren-poloshirt-dark-blue-po222o0sx-k11.html) and [longsleeve](https://www.zalando.be/polo-ralph-lauren-longsleeve-dark-blue-po222p07o-k13.html) show why brand terms must not determine category. The localized last-specific-category helper is mirrored between web/mobile and Edge; explicit product category precedes title on Zalando only. No guessed brand is added to local suggestions.
- The [QS shirt page](https://www.zalando.be/qs-regular-fit-stehkragen-aus-oxford-overhemd-tiefblau-qs122d0j2-k11.html?size=42) exposes a model photo and a separate published packshot-filter thumbnail `https://img01.ztat.net/article/spp-media-p1/6cd9bc992f844c51a0b074ad104c536b/ad01ba08191c429d995cf1af1946cb74.jpg?filter=packshot&imwidth=156`. The latter binary could not be retrieved by research; no assertion that it is visibly model-free. [Zalando image guidelines](https://partner.zalando.com/university/article/zalando-image-guidelines) distinguish packshots and on-model catalogue views. Treat the observed packshot parameter as a ranking hint only on an already article-anchored file; conflicting explicit on-body labels win, thumbnail quality gates and published-only URLs remain. Larger dimensions in synthetic tests are fixtures, not observed live files. No new URL synthesis or fetch after denial.
- 20 local policy/evidence/category test groups passed, including strict TypeScript for changed pure modules. Integrated parser and client tests are staged; no current live import or full build pass. The 106-store register and Zalando HTTP 403 status remain unchanged.


## Integrated local verification and additional PDP evidence — 8 December 2026

- Reconstructed the actual Edge importer and dependency-free test files from the exact Git blobs. The original 141-case integrated parser/fetch suite passed locally. Added 106 synthetic authenticated handler tests (one per allowlisted retailer), exact Zalando same-colour slug alias handling, contradictory OG/canonical rejection and photo redirect validation before requesting a different asset. The expanded four-script suite passed 271/271; strict TypeScript passed for importer and shared source code. This is controlled offline evidence only, not a live shop, real account, storage or wardrobe reload pass.
- [Mango Belgian slim-fit cotton shirt](https://shop.mango.com/be/nl/p/heren/overhemden/effen/100-katoenen-overhemd/37017935/50/00): public page identifies Hemelsblauw, article 37017935 and colour 50. Its image links label `37017935-50-900?wid=2048` as “Artikel zonder model”, `37017935-50-004?wid=2048` as detail, and `37017935-50-020?wid=40` as selected colour tile, all on the new image-only host `media.mango.com/is/image/punto/`. The research tool could not retrieve the image binaries; these are retailer-published hints, not visual inspection. Scoped numeric article/colour/view/width only; no manufactured higher resolution, no cross-colour gallery, and no removal of unobserved content parameters. Larger/smaller synthetic variants test ranking and redirect identity, not live availability.
- [ARKET Regular Oxford Shirt Blue/White](https://www.arket.com/en-eu/product/regular-oxford-shirt-bluewhite-0989216055/) identifies 0989216055. [Decathlon NH500 regular hiking trousers](https://www.decathlon.be/nl/p/wandelbroek-voor-heren-nh500-regular-bruin/327102/c259m8974717) identifies 8974717, Kaneelbruin. Support their observed exact product paths with canonical evidence. Recognize Dutch hiking-trouser category and brown colour family. Both still require authorised product and photo imports.
- After these additions, all 273 local tests across the four dependency-free scripts passed; strict TypeScript passed again. 66/106 sample URLs recorded. The historical 403 records and all live verification statuses remain unchanged. No paid runner, live retailer audit, production deploy or false verified record.

## Lacoste and adidas exact article/photo follow-up

- [Lacoste Belgian colour-suffixed polo](https://www.lacoste.com/be/nl/lacoste/heren/kleding/polos/short-sleeves/L1212-00-59X.html) identifies L1212-00, Vert 59X; [separate colour-selector example](https://www.lacoste.com/be/nl/lacoste/heren/kleding/polos/short-sleeves/L1212-00.html?color=DPD) identifies brown DPD. The [Dutch size example](https://www.lacoste.com/nl/lacoste/heren/kleding/polos/short-sleeves/L1212-00.html?color=031&size=7) establishes ordinary numeric size navigation when colour is explicit. Match the exact locale/path/model/colour across the two URL forms, reject conflicting/duplicate selectors, and scope the new image-only host to the observed Belgian Salesforce media route and content policy. The public page links to `https://image1.lacoste.com/dw/image/v2/AAQM_PRD/on/demandware.static/Sites-BE-Site/Sites-master/nl_BE/dwc4521a78/L1212_59X_20.jpg?impolicy=pctp&imwidth=320`; the binary was not accessible to research. Retain the complete published path and view, no guessed image URL or claim of model-free photography. A larger published rendition must pass the existing quality gate.
- [adidas Belgian Samba OG](https://www.adidas.be/fr/chaussure-samba-og/B75806.html) identifies B75806 in Cloud White/Core Black/Clear Granite. The page publishes 500-pixel media URLs of form `assets.adidas.com/images/w_500%2Cf_auto%2Cq_auto/<opaque-id>_9366/<name>_B75806_01_00_standard.jpg` and distinct view filenames. Recognise exact article routes, accept the same article's explicitly published larger renditions, preserve opaque file identity and never treat the 500-pixel thumbnail as a full-size photo. No new URL synthesis or wider request/byte limits. No binary verification was possible.
- Three new independent local helper test groups passed and strict TypeScript passed; integrated parser, source-identity and mocked fetch regressions are added but still need execution against this new candidate. Previous 273-case integrated result relates to the earlier head. All 106 retailers remain in the register; no new live end-to-end pass.

## ABOUT YOU and Tommy Hilfiger public product evidence

- [ABOUT YOU WE Fashion shirt](https://www.aboutyou.be/p/we-fashion/overhemd-31804808) identifies dark brown, product 31804808, WEFeiu5001000006. The published product gallery links to the opaque JPG asset `https://cdn.aboutstatic.com/file/images/d8f05c32a98bbeac6593c3df5eacbcb1.jpg?brightness=0.96&height=480&quality=75&trim=1&width=360` and separate files `570cf06ce6ee14a06368258170540e2a.jpg` and `8a6e3b39c49b14e75818856dad4fc1f9.jpg`. Research could not retrieve the image binaries. Scope `cdn.aboutstatic.com` to the observed product-image path and bounded width/height/quality/brightness/trim policy; require exact product metadata, retain content-affecting parameters, and accept a larger rendition only when actually published and anchored to the identical file. No inferred packshot from an ambiguous front caption and no claim that a 360x480 thumbnail is usable.
- [Tommy Hilfiger Belgian white Oxford](https://be.tommy.com/regular-fit-lichtgewicht-oxford-overhemd-mw0mw42287ybr) identifies full article MW0MW42287YBR. Recognise the observed menswear style + colour suffix and require exact product identity for structured/canonical fallback. No new Tommy image host without evidence.
- Three additional independent local helper test groups passed and strict TypeScript passed for the new helper. Update stale generic Vitest fixtures for scoped Lacoste/ABOUT YOU CDN and exact Zalando route/anchors; new integrated regressions remain pending execution. Registry now has 70/106 sample URLs. No new live verification, no paid runner, and no deployment.

## Private browser preview reliability (Zalando P0)

The existing unpublished desktop preview now preserves every bounded canonical link and the published source alongside the browser's responsive image; it no longer overwrites a larger published source with currentSrc. The popup and transfer parser apply the existing automatic-import URL validation, and capture/copy use consistent case-insensitive page restriction signals, including noimageindex. Four new dependency-free local capture tests passed (canonical conflict preservation, bounded declarations, restriction denial without fetch, explicit selected photo only). Added integrated transfer regressions, not yet executed. This is not a server-access workaround or a live import pass; normal browser restrictions, manual confirmation, rights and photo quality checks are unchanged.

## Levi's and COS product route and gallery follow-up (8 December)

- [Levi's Belgian Original Black 501](https://www.levi.com/BE/nl_BE/kleding/heren/jeans/501-levis-original-jeans/p/005010165) establishes full PC9 005010165 and a new official image-only host `lscoglobal.scene7.com`, distinct from the existing host. The gallery publishes an exact 00501-0165 image identifier, with 2000×2500 and thumbnail renditions. The research tool displayed the published DA/D1/BV/SV/FV images; D1 depicts the trousers front on a person, FV full outfit front, DA styled outfit, BV rear and SV side. No garment-only image was observed. Do not equate this with decoded original production bytes, permission or a live Swatchwell import. Reject other colours, generic VD campaign images, SW colour tiles and small/short renditions; retain complete asset path, content parameters and crop aspect ratio. Only URLs actually published are ranked, with the individually observed garment-focused front preferred over full-body alternatives. The shorter `/BE/nl_BE/p/<PC9>` route is linked on Levi's official site. Same-locale aliases preserve the entire PC9 and all meaningful query selectors.
- [COS cotton shirt category](https://www.cos.com/en-eu-e/men/shirts/cotton) links to the [white Oxford article 1307720014](https://www.cos.com/en-eu-e/men/menswear/shirts/cottonshirts/product/cotton-oxford-shirt-white-1307720014). Search and official links establish the exact PDP route/title but the current opened page returns only a storefront shell; no gallery binary or full metadata validation. Add narrow same-storefront exact colour article recognition and retain the existing safe same-article gallery mechanism for explicitly anchored structured metadata. No new COS media host or live claim.
- Reconstructed the actual 29ddb40b0e8fe55f1128f2df6c2375ca71883265 importer, seven dependency-free test scripts and dependencies locally; Git blob hashes verified. All 288 tests passed, with strict TypeScript for changed importer/shared source modules. After the two new retailer additions, 291/291 tests in the same seven scripts passed locally and strict TypeScript passed again. The separate register script and full dependency-based CI/build have not run locally; catalog/register consistency and preserved history checked by readback. All 106 retailer IDs retained; 72 product references, 34 missing. No production changes, paid runner, live wardrobe or account test. Historical denials unchanged.

## Diesel and New Balance selected article follow-up (8 December)

- [Diesel Belgian 2019 D-Strukt slim jeans](https://be.diesel.com/en/slim/slim-jeans-2019-d-strukt-0adbl-blue/A035580ADBL01.html): the published article A035580ADBL01 maps to gallery filenames A03558_0ADBL_01, with C/R/D/F/E/I/A views and exact cache paths. Both the published Salesforce image wrapper and direct static URL for the same C file carry q=80. Preserve the full style, wash, colour, locale, cache path and view. Reject conflicting media and redirects before further fetches. Gallery image binaries could not be opened by the research tool, so no standalone view, resolution or production import is certified; no numeric or letter view meaning guessed.
- [New Balance Belgian 574](https://www.newbalance.be/fr/pd/574/U574V2-51505.html?dwvar_U574V2-51505_style=U574BGR): the official parent route has a style selector bound to its exact parent ID. The published page identifies style U574BGR and gallery images `u574bgr_nb_02_i`, `05_i`, `03_i` on the existing CDN `nb.scene7.com`, with the square `$pdpflexf2$` preset at 440×440. The research tool displayed the 02 side image without a person; other views and full-resolution source bytes were not verified. The current page does not provide a reliable colour name. Preserve the selected style in web/mobile/server URL validation, source references and comparison. Accept only the narrowly recognised 574 family and exact selected article evidence; no guessed default variant on unselected parent routes. Direct size/width-specific article paths remain distinct. Reject thumbnail dimensions; accept a larger same-asset rendition only if actually published, then check encoded bytes. No invented URLs, no new host or access workaround. Unrecognised Diesel and New Balance product routes retain their existing handling.
- All 296 tests across the same seven locally runnable offline scripts pass; strict TypeScript for changed parser/source/handler dependencies passes. Five new test groups cover article/variant identity, selector normalisation, gallery/redirect identity, thumbnail rejection and unaffected legacy routes. The separate register script now uses the same scoped New Balance selector rule; its full execution and dependency-based CI/build are still pending. All 106 retailer IDs retained, 74 representative URLs, 32 missing, 132 historical records preserved; no current live imports certified.
