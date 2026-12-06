# Wardrobe product import (issue #32)

Paste an HTTPS product page from a supported retailer, then review the imported garment before saving. Import is best-effort: product pages that are JS-only, blocked, too large or lack product metadata cannot be reliably imported. Manual entry remains available.

The authenticated Supabase Edge Function `import-wardrobe-product` uses structured Product/ProductGroup JSON-LD and product Open Graph metadata, never executes retailer scripts, and fetches at most one validated product photo. Colour names are mapped to approximate HEX values; never assume a retailer's colour text is calibrated. The function limits redirects, bytes, candidate images and request time. HTTPS hosts are explicitly allowlisted per retailer; extend only with verified retailer-owned domains. No external API or paid AI dependency.

The catalog in `retailers.ts` currently recognizes 105 retailer families, including all fourteen requested retailers. An allowlisted domain is not a guarantee of extraction; anti-bot protections and regional hosts vary. Exact host matches only, and image-only CDNs are not product-page hosts. See the [retailer catalog](./retailer-catalog.md) for all entries.

Deployment: deploy `supabase/functions/import-wardrobe-product` to the **Swatchwell** Supabase project (never a different project), with JWT verification enabled. The function validates the signed-in, email-confirmed user again before fetching. Apply the tracked daily-quota migration before deployment. Uses built-in Supabase URL, anon key and server-only service role key. Review retailer terms and monitor project usage.

Smoke test: sign in, import a specific product URL, verify name, photo, colour(s), category and pattern; correct guesses, save, reload, edit, and confirm the same garment in the other client. Test unsupported hosts, redirects, unavailable images, failed imports, account switch during import and manual entry. Do not mark the issue complete until tested against real retailer pages.

## Verification and limits

The unit suite covers URL allowlists, variant selection, redirects, maximum response size, image signature checks and in-isolate throttling. The live retailer diagnostic runs only on importer changes in pull requests and is non-blocking because retailer availability can change. Run locally with `SWATCHWELL_LIVE_IMPORT=1 npm test -- supabase/functions/import-wardrobe-product/live-smoke.test.ts`.

The Edge Function includes a best-effort per-isolate limit of 10 imports per verified user per minute, one concurrent request per user, and four per isolate. A separate atomic Postgres reservation limits external import attempts to 15 per user and 40 globally per UTC day. Failed retailer attempts also consume a reservation; database errors fail closed. These conservative initial limits can be adjusted by a reviewed migration. They are not a guarantee of zero provider charges.

Shopify stores with explicitly configured hosts (Colorful Standard, Portuguese Flannel, AMI Paris, Dan John, Bellerose and Arte Antwerp) use the documented [Shopify Product Ajax API](https://shopify.dev/docs/api/ajax/reference/product) rather than parsing HTML. The importer honours a selected variant and avoids mixing photos from ambiguous colour variants. This uses public product data only, no access tokens or paid API.

## Product photo selection

Prefer standalone/model-free images first, with an explicit front view above other views in the same class. Flat lays, packshots, invisible/ghost-mannequin images, hangers and folded garment images take priority over labelled model or visible-mannequin photos. Unlabelled images remain usable but are not proven model-free. Known model/mannequin photos are a fallback only after higher-ranked candidates, within the existing three-image attempt limit. Rank using image filenames and image-specific JSON-LD captions/descriptions, Open Graph image alt, HTML alt/gallery attributes and Shopify image/media metadata. Only attach metadata to the same allowlisted asset, ignoring numeric resizing parameters, never content-selecting query parameters. Explicitly associated same-colour Shopify variant photos may be ranked together; unrelated colours and ambiguous parent galleries remain excluded. Do not select known detail, swatch, logo or styled suit/tie images. This is metadata-based ranking, not pixel-level human/mannequin recognition; opaque filenames or incomplete/misleading retailer descriptions can still lead to an on-model image. No additional HTTP requests, quota use, AI service or client API change. For retailer URLs with an exact article SKU, require that SKU in the image filename and prefer the gallery over a misleading structured metadata image. UNIQLO colour-specific CDN assets are checked against the selected colour code when identifiable. Ambiguous parent product images are not used in place of selected variants. Existing saved photos are not rewritten; the user can replace them manually.

The separate Retailer coverage workflow probes a single public product per store where a link is available. `complete` means the diagnostic returned a name, category, colour and validated image; `partial` means metadata was usable but one or more details were missing; `no_product_link` or `unavailable` is not verified support. This workflow does not use a production account or circumvent retailer access restrictions.


## Safer identity, images and inexpensive development

The parser distinguishes an exact product/variant URL from a related path and rejects unrelated structured metadata. Unresolved variants leave uncertain colours and photos for manual review. A bounded HTML prefix may be used for large retailer pages only when a complete metadata block proves the exact product identity; the existing byte and request-time budgets remain unchanged. The legacy `image/jpg` MIME alias is accepted only when the bytes have a JPEG signature. These changes do not circumvent retailer access restrictions.

See [development budget](./development-budget.md). Live retailer diagnostics and disposable Supabase integration tests are opt-in workflow dispatches; ordinary deterministic CI is run for a ready PR, not again automatically after merging it.

The web and mobile forms display the same recognised-shop directory (checked against the server catalog) and allow a safe HTTPS source link to be kept without calling the importer. This manual path does not fetch the link, spend an import quota reservation or claim the shop was successfully imported. Unrelated tracking and credential query parameters are removed from saved links. An existing manually selected photo is retained when the import supplies no photo, except when switching to a different source product.
