import { parseProduct, retailerUrl } from "./product.ts";

const allowedOrigin = (origin: string) =>
  origin === "https://swatchwell.veyca.dev" ||
  origin === "https://swatchwell.pages.dev" ||
  /^https:\/\/[a-z0-9-]+\.swatchwell\.pages\.dev$/.test(origin) ||
  /^http:\/\/localhost:\d+$/.test(origin);
const cors = (origin: string) => ({
  "Access-Control-Allow-Origin": allowedOrigin(origin) ? origin : "https://swatchwell.veyca.dev",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const json = (origin: string, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(origin), "Content-Type": "application/json", "Cache-Control": "no-store" } });

async function readBounded(response: Response, maxBytes: number): Promise<Uint8Array> {
  if (!response.body) throw new Error("Missing body");
  if (Number(response.headers.get("content-length")) > maxBytes) {
    await response.body.cancel();
    throw new Error("Response too large");
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) throw new Error("Response too large");
      chunks.push(value);
    }
  } finally { await reader.cancel().catch(() => undefined); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}

// Fixed HTTPS retailer/CDN allowlists and checked redirect hops prevent arbitrary URL fetching.
// No cookies, user tokens or API keys are forwarded to external sites.
async function getRetailerResponse(url: URL, retailer: string, image: boolean, signal: AbortSignal) {
  let next = url;
  for (let hop = 0; hop <= 3; hop++) {
    if (!retailerUrl(next.href, retailer, image)) throw new Error("Unsupported host");
    const response = await fetch(next.href, {
      redirect: "manual", signal,
      headers: { Accept: image ? "image/jpeg,image/png,image/webp" : "text/html,application/xhtml+xml" },
    });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (!location) throw new Error("Invalid redirect");
      next = new URL(location, next);
      continue;
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error("Retailer unavailable");
    }
    return { response, url: next };
  }
  throw new Error("Too many redirects");
}

function imageMime(bytes: Uint8Array): string | undefined {
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image/jpeg";
  if (bytes.length >= 8 && [137,80,78,71,13,10,26,10].every((n, i) => bytes[i] === n)) return "image/png";
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return "image/webp";
  return undefined;
}
function base64(bytes: Uint8Array): string {
  let value = "";
  for (let i = 0; i < bytes.length; i += 8192) value += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(value);
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin") ?? "";
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== "POST") return json(origin, { error: "method_not_allowed" }, 405);
  const authorization = req.headers.get("Authorization");
  const projectUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!authorization?.startsWith("Bearer ") || !projectUrl || !anonKey) return json(origin, { error: "authentication_required" }, 401);
  try {
    const auth = await fetch(projectUrl + "/auth/v1/user", {
      headers: { Authorization: authorization, apikey: anonKey },
      signal: AbortSignal.timeout(4000),
    });
    if (!auth.ok) { await auth.body?.cancel(); return json(origin, { error: "authentication_required" }, 401); }
    const user = await auth.json();
    if (!user.id || !user.email_confirmed_at) return json(origin, { error: "authentication_required" }, 401);
  } catch { return json(origin, { error: "authentication_required" }, 401); }

  let link: unknown;
  try { link = JSON.parse(new TextDecoder().decode(await readBounded(new Response(req.body), 4096))).url; }
  catch { return json(origin, { error: "invalid_url" }, 400); }
  const target = typeof link === "string" ? retailerUrl(link.trim()) : null;
  if (!target) return json(origin, { error: "unsupported_retailer" }, 400);

  try {
    const signal = AbortSignal.timeout(14000);
    const page = await getRetailerResponse(target.url, target.retailer, false, signal);
    const type = page.response.headers.get("content-type") ?? "";
    if (!/^(text\/html|application\/xhtml\+xml)(;|$)/i.test(type)) {
      await page.response.body?.cancel();
      return json(origin, { error: "not_a_product" }, 422);
    }
    const html = new TextDecoder().decode(await readBounded(page.response, 2_500_000));
    const product = parseProduct(html, page.url);
    if (!product) return json(origin, { error: "not_a_product" }, 422);
    const { imageUrls, ...details } = product;
    const images: { contentType: string; base64: string }[] = [];
    // Try at most three distinct candidates; keep one verified, bounded image.
    for (const candidate of imageUrls.filter((url) => retailerUrl(url, target.retailer, true)).slice(0, 3)) {
      try {
        const image = await getRetailerResponse(new URL(candidate), target.retailer, true, signal);
        const mime = (image.response.headers.get("content-type") ?? "").split(";")[0].toLowerCase();
        if (!["image/jpeg", "image/png", "image/webp"].includes(mime)) { await image.response.body?.cancel(); continue; }
        const bytes = await readBounded(image.response, 2_000_000);
        if (imageMime(bytes) !== mime) continue;
        images.push({ contentType: mime, base64: base64(bytes) });
        break;
      } catch { /* metadata is still useful if a shop blocks its images */ }
    }
    // Store a shareable product path, not tracking parameters or tokens from the pasted link.
    const sourceUrl = page.url.origin + page.url.pathname;
    return json(origin, { ...details, sourceUrl, image: images[0] ?? null });
  } catch { return json(origin, { error: "retailer_unavailable" }, 422); }
});
