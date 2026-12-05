# Wardrobe product import (issue #32)

Paste an HTTPS product page from a supported retailer, then review the imported garment before saving. Import is best-effort: product pages that are JS-only, blocked, too large or lack product metadata cannot be reliably imported. Manual entry remains available.

The authenticated Supabase Edge Function `import-wardrobe-product` uses structured Product/ProductGroup JSON-LD and product Open Graph metadata, never executes retailer scripts, and fetches at most one validated product photo. Colour names are mapped to approximate HEX values; never assume a retailer's colour text is calibrated. The function limits redirects, bytes, candidate images and request time. HTTPS hosts are explicitly allowlisted per retailer; extend only with verified retailer-owned domains. No external API or paid AI dependency.

Initial retailer allowlist: Suitsupply, Charles Tyrwhitt, Massimo Dutti, Zara, Ralph Lauren, H&M, Uniqlo, Zalando, Mango, COS, ARKET, ASOS and Dickies. An allowlisted domain is not a guarantee of extraction; anti-bot protections and regional hosts vary.

Deployment: deploy `supabase/functions/import-wardrobe-product` to the **Swatchwell** Supabase project (never a different project), with JWT verification enabled. The function validates the signed-in, email-confirmed user again before fetching. No database migration or secret is required beyond built-in Supabase URL and anon key. Review retailer terms and set production invocation/bandwidth abuse controls before enabling public use.

Smoke test: sign in, import a specific product URL, verify name, photo, colour(s), category and pattern; correct guesses, save, reload, edit, and confirm the same garment in the other client. Test unsupported hosts, redirects, unavailable images, failed imports, account switch during import and manual entry. Do not mark the issue complete until tested against real retailer pages.
