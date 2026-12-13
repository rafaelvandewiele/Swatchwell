# Model-code and variant-selector follow-up — 13 December 2026

This adds nine local hint families for specific product routes that either have an opaque model ID or use a marketplace path. The ten provisional automatic import retailers and their quotas remain unchanged. No automatic photo retrieval is introduced. H&M, Next and article-only Uniqlo references still permit keeping a manual source link without inventing garment details. River Woods and Pull&Bear still need current exact product references. Do not treat historical public examples as permission or authenticated import success.

- ABOUT YOU: official Belgian product URLs /p/we-fashion/overhemd-31804808 and /p/we-fashion/overhemd-7701963 identify different products, while the actual colour is not readable from the path. Do not use the marketplace as the garment brand.
- Birkenstock: official Belgian Arizona EVA paths ending in _3716.html and _6774.html have distinct colour identities. Do not map arbitrary numeric colour IDs to a colour.
- Lacoste: documented selected L1212 polo route; only an explicit non-conflicting article colour or opaque matching selector qualifies.
- New Balance: documented Belgian 574 model /fr/pd/574/U574V2-51505.html?dwvar_U574V2-51505_style=U574BGR. Preserve the exact parent-bound opaque style selector.
- Fred Perry: only the documented M3600 polo model route.
- G-STAR: exact overhemden breadcrumb and article ID.
- OLYMP: only the two documented shirt article IDs 78860500 and 11802410.
- JD Sports and SNIPES: only previously documented footwear IDs may imply Shoes from an opaque model name.
- PUMA: preserve the observed swatch=02 selector on the exact eu.puma.com product route. A different swatch remains a different source. Do not permit this selector globally or accept duplicates, conflicting generic colour selections or invalid shapes.

The source normalizers on web/native and Edge retain scoped valid selectors, while malformed/unknown automatic requests fail closed. Local suggestions omit opaque colour information and need review. The previous #117 sample ledger and ordinary public pages are evidence of route shape, not a current full automatic import. Sources: https://www.aboutyou.be/p/we-fashion/overhemd-31804808 ; https://www.aboutyou.be/p/we-fashion/overhemd-7701963 ; https://www.birkenstock.com/be-nl/arizona-eva/arizona-eva-eva-0-eva-u_3716.html ; https://www.birkenstock.com/be-nl/arizona-eva/arizona-eva-eva-0-eva-u_6774.html ; earlier QA ledger at 8e43ac6d7e5597c61b98951c5870fae0508611e8.

Future authorised product-feed option: Awin's publisher API/product feeds may expose product data and images after publisher and advertiser approval (https://www.awin.com/be/faqs). The currently found Belgian Zalando program is specifically Lounge by Zalando, not the main Zalando shop (https://ui.awin.com/merchant-profile/8383). Neither registration nor a feed automatically permits storing images in a private wardrobe app; confirm use rights and costs first. No accounts created, provider switched, secret requested or fee incurred.

## Current-main reconciliation
Reconciled with #147's already released exact two-digit PUMA swatch contract and active-store image-rendition hardening. Fixed shared web TypeScript compilation by using URLSearchParams.forEach rather than its DOM.Iterable keys method; no added compiler lib or dependency. Both manual and automatic normalizers reject a conflicting PUMA/New Balance selector. Two publicly checked Next Belgian product pages share a parent style but have different article identifiers: https://www.nextdirect.com/be/en/style/su354724/e88486 and https://www.nextdirect.com/be/en/style/su354724/912494 . Preserve both codes; the opaque route cannot establish a garment category or title. This is a source-identity regression, not Next automatic-import enablement.
