# Mango, adidas and Zalando: exact article and photo adapters

Three paused retailer adapters, with an explicit end-to-end parsing contract and separate synthetic regression fixtures. The 10 active / 96 paused gate is unchanged; these are not live certifications. No requests are made to these stores by the tests. Do not retry refusals through alternate hosts.

- Mango: public Belgian PDP routes encode article and colour separately (27085939/99/00 versus /07/00). The documented media.mango.com image form must carry the same eight-digit article and two-digit colour. Only its published width is accepted, not synthesized.
- adidas: Samba OG URLs retain product ID JR8848 or LB0965; exact documented image path retains article, view and opaque directory. No cross-colour gallery fallback.
- Zalando: exact full colour SKU including suffix; Belgian language aliases only. Prefer real product category metadata over marketplace brand words. Photo identities are opaque: only selected product-linked images and equivalent published renditions are eligible; a packshot filter is a retailer hint, not visual proof.

For all three, conflicting Product/Offer URLs and recognised conflicting SKUs are rejected. No unanchored OG image may borrow selected product identity. Existing size, raster, quota, rights and release gates still apply.

Public PDPs checked in this session: https://shop.mango.com/be/nl/p/heren/overhemden/linnen/100-linnen-regular-fit-overhemd/27085939/99/00 and https://www.adidas.be/nl/samba-og-schoenen/JR8848.html. Image-route evidence is from existing PR #117. Zalando live availability remains unresolved. Test JPEG/URLs are synthetic, no new reuse permission is asserted.

## Consolidation
The implementation is consolidated in `observed-article-photo.ts`, alongside the New Balance 574 selected-style contract. The original priority-store fixtures are retained against the unified implementation. No automatic release grant or live image claim is made.
