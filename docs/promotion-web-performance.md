# Promotion web performance and sharing

This narrow web release reduces the initial public-site payload without changing checkout, paid access, auth, account data, import scope, withdrawal or legal approval. The previous #142 web build reported a single 1,038.32 kB minified JavaScript bundle (329.09 kB gzip) and 155.29 kB CSS (28.54 kB gzip).

- Eleven workspace feature entrypoints load on demand using React.lazy, with a localized pending state and explicit refresh after a loading/render failure. The navigation shell stays visible. Auth and withdrawal remain eager; Premium feature chunks mount only through the existing access gate.
- Generate exactly five marketing HTML entries after Vite builds, matching the existing sitemap. Use absolute canonical URLs on swatchwell.app, existing editorial artwork, and Open Graph/Twitter tags. Cloudflare Pages serves extensionless HTML paths and retains index.html as the fallback for other SPA routes. No top-level 404 or new worker, no external scripts, tracking pixels, image service or paid infrastructure. Non-public routes retain current HTTP noindex/no-store protections and clear sharing metadata on client navigation.
- Prefer the existing small vector favicon while retaining PNG fallback. Default static metadata is English; client navigation updates metadata to the chosen language. Social platforms may crop or cache previews.
- Do not infer commercial launch approval from these changes. PR #139 still requires genuine isolated Stripe/contract-mail testing and legal/operator confirmation; optional #141 requires explicit owner approval before pausing new sales. The existing active paid member and billing endpoints are unchanged.

Validation: ordinary Sengi CI plus exact Cloudflare build/preview, including public HTML metadata tests. Check build output and production deployment separately. Actual logged-in browser acceptance, external social crawler cards and paid launch remain distinct.
