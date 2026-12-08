# Swatchwell private browser import — developer preview

This is an experimental **desktop Chromium** extension (Chrome/Edge). It is not published to a browser store. The existing server importer remains paused for unreviewed sources. The extension is an alternative user-directed local workflow, not a licence or a legal guarantee.

## Setup

From a trusted checkout of this repository, with the existing dependencies installed:

    npm ci
    npm run build:private-import

Open chrome://extensions (or edge://extensions), enable Developer mode, select Load unpacked, and select tools/private-import-extension/dist. Only load a build you trust. No account or browser-store fee is required for this developer preview. Do not distribute unsigned or unreviewed extension builds to customers.

## Usage

1. Open the exact product link yourself in the browser. Confirm the selected colour. Use only public, lawful sources; do not bypass restrictions or use content you may not copy.
2. Open the extension and confirm private use, then choose Read this product page. Structured product metadata is parsed locally; the existing garment-view ranking suggests associated published image URLs.
3. Optionally select a photo and explicitly choose Copy selected photo locally. The ordinary browser request is subject to browser CORS and site restrictions; it uses no credentials, redirects or proxies. The original encoded JPEG/PNG/WebP bytes are preserved if they pass the existing 2 MB, minimum-dimension and 32 MP validation. Review the preview. If blocked or uncertain, export the details and add an independently lawful photo manually. No model or mannequin detector is included.
4. Save the local product file. In Swatchwell's web wardrobe, add a piece, expand Private browser import (preview), select that file and review before saving. The file is not sent to Supabase as a bundle. Only the normal, confirmed wardrobe entry and selected photo are saved under the existing private account rules. Delete the local transfer file when no longer needed.

The extension requests only activeTab and scripting, has no persistent host permission, background worker, analytics, remote code or extension-origin network access. The injected functions read bounded structured metadata and published image attributes on the top-level active page and make at most one ordinary image request per explicit photo-copy action. No raw HTML, browsing history, cookies, account tokens or unselected image bytes are transmitted to Swatchwell. Explicit exposed restriction signals are respected; absence of a signal is not permission. The browser may not expose all response headers. If the exact product, colour or supported photo cannot be established, the operation fails or returns metadata only. Product fact/colour estimates remain subject to user review.

Official browser references: https://developer.chrome.com/docs/extensions/develop/concepts/activeTab and https://developer.chrome.com/docs/extensions/reference/api/scripting . See docs/retailer-rights-review.md for legal limits. Local processing does not by itself establish the Belgian private-copy exception or override website/database/portrait rights; obtain a workflow-specific review before public distribution. This preview does not support Safari or mobile browsers and does not restore one-click server link import. Tests use synthetic content only.

The web transfer importer uses only product metadata for inferred colours. It does not automatically analyse transferred pixels. Any existing local quality check remains an explicit separate user action. The prototype is not a production image-recognition system.

The bounded snapshot preserves canonical product declarations and both the published image source and the actual responsive rendition. Unknown automatic product selectors and case-insensitive explicit page restriction signals (including noimageindex) fail closed. These changes do not expand permissions or make unavailable image requests accessible. Local capture tests use synthetic DOM/response fixtures only.
