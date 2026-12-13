# Retailer-specific local link expansion — 13 December 2026

This release adds 21 retailer-specific local path recognisers on top of the existing Shopify and other route recognisers. It is not a new automatic import grant or a photo test. Every recogniser uses only text already in the pasted URL. Opaque variant IDs stay opaque. Multi-brand retailers do not become the garment's brand. Links that cannot identify a garment can still be retained manually. No retailer page or CDN is contacted by these new rules.

The existing ten provisional automatic import retailers and their Edge quota, transport and rights checks remain unchanged. The other 96 remain paused for automatic import; the existing history includes Zalando HTTP 403. Do not retry refusals through proxies or claim live photo support based on a URL fixture.

| Retailer | Observed product-link fixture | Evidence | Local category example |
| --- | --- | --- | --- |
| Ralph Lauren | https://www.ralphlauren.be/en/classic-fit-oxford-shirt-100117243.html | Public product URL checked 2026-12-13 | Shirts |
| Jack & Jones | https://www.jackjones.com/nl-be/product/12289342_2078_1236630/slim-fit-overhemd-kraag-overhemd | Public product URL checked 2026-12-13 | Shirts |
| Selected | https://www.selected.com/nl-be/p/katoenen-overhemd/16101696_ChocolateChip_1310601 | Existing recorded product route in retailer QA fixtures | Shirts |
| VILA | https://www.vila.com/nl-be/visofie-lange-mouwen-overhemd-14121998_CoffeeBean_1339664.html | Existing recorded product route in retailer QA fixtures | Shirts |
| PIECES | https://www.pieces.com/nl-be/pceverett-loose-overhemd-17167784_CoffeeQuartz_1333214.html | Existing recorded product route in retailer QA fixtures | Shirts |
| JBC | https://www.jbc.be/nl-be/heren/kleding/hemden/blauw-hemd-slim-fit-lichtblauw-iveo/318946BLL.html | Existing recorded product route in retailer QA fixtures | Shirts |
| ASOS | https://www.asos.com/nl/asos-design/asos-design-regular-fit-oxford-overhemd-in-blauw/prd/211324690 | Existing recorded product route in retailer QA fixtures | Shirts |
| CKS | https://www.cks-fashion.com/nl-nl/blouse-korte-mouwen-rosaline-blauw-143727BLM.html | Existing recorded product route in retailer QA fixtures | Shirts |
| Veritas | https://www.veritas.be/nl_be/effen-thermosokken-met-comfortboord-118159560002-i40 | Existing recorded product route in retailer QA fixtures | Accessories |
| C&A | https://www.c-and-a.com/be/nl/shop/business-overhemd-regular-fit-kent-strijkvrij-gestreept-2258399/2 | Existing recorded product route in retailer QA fixtures | Shirts |
| GANT | https://gant.com/p/classic-regular-oxford-shirt-white/3000200-110 | Existing recorded product route in retailer QA fixtures | Shirts |
| Superdry | https://www.superdry.be/be-nl/heren/hemden/katoenen-lumberjack-overhemd-met-lange-mouwen-277859.html | Existing recorded product route in retailer QA fixtures | Shirts |
| BOSS / HUGO | https://www.hugoboss.com/be/t-shirt-van-stretchkatoen/hbeu50542968_237.html | Existing recorded product route in retailer QA fixtures | T-shirts |
| ETERNA | https://www.eterna.de/eterna-1863-luxury-shirt-modern-fit-hemd-weiss-einfarbig-8217x65920 | Existing recorded product route in retailer QA fixtures | Shirts |
| Boggi Milano | https://www.boggi.com/it_IT/camicia-a-righe-in-cotone-slim-fit-BO25A0416.html?dwvar_BO25A0416_color=LTBL | Existing recorded product route in retailer QA fixtures | Shirts |
| Carhartt WIP | https://www.carhartt-wip.com/en-be/p/l-s-lucas-shirt-blue-bleached-1085 | Existing recorded product route in retailer QA fixtures | Shirts |
| Bel&Bo | https://www.bel-bo.be/nl/bruin-jeanshemd-met-strik-en-studs-1203133.html | Existing recorded product route in retailer QA fixtures | Shirts |
| e5 | https://www.e5.be/nl/matinique-blauw-hemd-regular-fit-30205626-8337249 | Existing recorded product route in retailer QA fixtures | Shirts |
| A.S.Adventure | https://www.asadventure.com/nl/p/fynch-hatton-hemd-16098780-A12BCB1024.html | Existing recorded product route in retailer QA fixtures | Shirts |
| Marks & Spencer | https://www.marksandspencer.com/embellished-funnel-neck-knitted-top-with-wool/p/clp61248223 | Existing recorded product route in retailer QA fixtures | Sweaters |

| Nike | https://www.nike.com/be/t/air-force-1-07-lv8-herenschoenen-QyX8jhR0/IM5751-100 | Direct product link published on the official Belgian category page; product detail retrieval unavailable | Shoes |

The Nike P-6000 route also has an individual fixture. Its opaque article/colour code is not translated into a colour. The web and native wardrobe editors now show the local link action as the primary action when automatic import is unavailable; no unnecessary private-use checkbox or disabled automatic action in that mode. This is a local suggestion/manual fallback, not an expanded automatic directory. Web messages are localised in the existing four languages.

Sources: existing `retailer-coverage.test.ts`, `retailer-source-variants.test.ts`, `retailers.test.ts` under `supabase/functions/import-wardrobe-product`; current public Ralph Lauren and Jack & Jones product URL results. These are URL observations, not captured retailer content or a new live integration result. All new rules reject impostor hosts, navigation pages, opaque colour guesses and token propagation. The automatic allowlist remains separately tested.

Next: Zalando remains the highest-priority full-import candidate, but its recorded access refusal requires an authorised product source/feed and exact variant/photo verification. H&M and Uniqlo article-only URLs cannot reliably supply garment names from their URL alone. Do not invent names or photos for those links. Continue retailer-by-retailer only from observed direct product routes and permitted sources. No new paid service.
