# Active-candidate navigation and Zalando identity — 13 December 2026

This batch does not activate any store or fetch retailer images. It preserves the ten provisional active candidates and existing refusal, rights, quota and raster controls.

## Individually observed navigation routes

These public collection/category URLs do not identify a garment. The existing pre-quota navigation guard in both clients and Edge now recognises these paths; category links with unknown filter parameters continue to fail at request normalization before quota.

| Retailer | Current public example |
| --- | --- |
| AMI Paris | https://www.amiparis.com/en-be/collections/men-shirts |
| Arte Antwerp | https://arte-antwerp.com/collections/shirts |
| Bellerose | https://bellerose.com/collections/men-shirts |
| Brooklyn | https://www.brooklyn.be/nl/heren/hemden |
| Charles Tyrwhitt | https://www.charlestyrwhitt.com/eu/en_IE/mens-shirts/ |
| Colorful Standard | https://colorfulstandard.com/collections/tees |
| Dan John | https://danjohn.com/en-de/collections?page=2 |
| e5 | https://www.e5.be/nl/heren/herenkleding/hemden |
| No Excess | https://no-excess.com/collections/shirts |
| Uniqlo | https://www.uniqlo.com/be/en/men/shirts-and-polos |

The six documented Shopify catalogue families exclude /collections/name/products/handle. Non-Shopify rules remain narrow. Existing positive product-path examples and synthetic equivalents are not blocked. No generic ban on all unknown routes is added.

## Zalando P0

- https://www.zalando.be/polo-ralph-lauren-basic-slim-fit-poloshirt-po222p0cr-k15.html?size=s : official indexed page has lowercase size navigation with full article PO222P0CR-K15. Accept ordinary case-insensitive size values without discarding the selected colour. Reject conflicting, duplicate or unreviewed Belgian article selectors before saved-source and structured-link matching.
- https://www.zalando.be/polo-ralph-lauren-custom-slim-fit-mesh-polo-shirt-longsleeve-pale-cream-po222p0lk-a11.html : the page identifies a long-sleeve polo, although the URL heuristic formerly selected T-shirts from the terminal longsleeve token.
- https://fr.zalando.be/polo-ralph-lauren-long-sleeve-t-shirt-a-manches-longues-spring-navy-heather-po222p0mb-k11.html : the indexed French page identifies a polo, not a T-shirt, despite its URL slug. Full SKU-specific local editable category hints fix these two known articles. No shade or photo is invented.

All three article references are public indexed product information, not current authenticated import evidence. The earlier HTTP 403 remains unresolved. Do not retry via another locale, use proxies, or expand the release allowlist. River Woods direct and Pull&Bear direct product routes are still unverified; Pull&Bear's current indexed Belgian shirt pages are catalogue pages, not article URLs.

## Validation

14/14 local Node test groups passed using the exact new modules and existing release module; strict TypeScript passed for all three modules. Git blobs: Zalando helper 34323d9e45cd3b8c8c3855b450d8db1c6769a66f; navigation e6c73022032bf25d2289c51bf9e3aa533d2a9a66; release e26d6444f1ca50c2b0a0f6b76fe94f35597946c9; test 0a9180332975869d3ec98a0c6a5a20a17138e883. The tested script is in test:import:offline. Further client/Edge integration and controlled-handler regressions are committed but not claimed executed. No full checkout or CI run was available. No live import, save/reload, or photo-rights validation. Keep #116 open.
