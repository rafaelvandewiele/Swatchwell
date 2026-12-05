import { parseProduct, parseShopifyProduct, retailerUrl, shopifyProductEndpoint } from "./product.ts";

export async function readBounded(response: Response, maxBytes: number): Promise<Uint8Array> {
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

class RetailerHttpError extends Error {
  constructor(public readonly status: number) { super("Retailer unavailable"); }
}

// Fixed HTTPS retailer/CDN allowlists and checked redirect hops prevent arbitrary URL fetching.
// No cookies, user tokens or API keys are forwarded to external sites.
export async function getRetailerResponse(url: URL, retailer: string, image: boolean, signal: AbortSignal, fetcher: typeof fetch, accept?: string) {
  let next = url;
  for (let hop = 0; hop <= 3; hop++) {
    if (!retailerUrl(next.href, retailer, image)) throw new Error("Unsupported host");
    const response = await fetcher(next.href, {
      redirect: "manual", signal,
      headers: { Accept: accept ?? (image ? "image/jpeg,image/png,image/webp" : "text/html,application/xhtml+xml") },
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
      throw new RetailerHttpError(response.status);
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


export class ProductImportError extends Error {
  readonly code: "not_a_product";
  constructor(code: "not_a_product") { super(code); this.code = code; }
}

export async function fetchRetailerProduct(target: { url: URL; retailer: string }, fetcher: typeof fetch = fetch) {
  const signal = AbortSignal.timeout(14000);
  let pageUrl = target.url;
  let product: ReturnType<typeof parseProduct> = null;
  const endpoint = shopifyProductEndpoint(target.url, target.retailer);
  if (endpoint) {
    // Some official shops expose HTML product pages but not the optional
    // Ajax endpoint. Fall back only if the endpoint is explicitly absent.
    // Never retry access-denied or rate-limited requests using another route.
    const data = await getRetailerResponse(endpoint, target.retailer, false, signal, fetcher, "application/json").catch(error => {
      if (error instanceof RetailerHttpError && [404,405,415].includes(error.status)) return null;
      throw error;
    });
    if (data) {
    const contentType = data.response.headers.get("content-type") ?? "";
    // Shopify's documented .js endpoint sometimes serves strict JSON with
    // a JavaScript MIME type. Parse as JSON only; never execute the response.
    if (!/^(?:application\/(?:json|javascript|x-javascript)|text\/(?:javascript|json))(?:;|$)/i.test(contentType)) {
      await data.response.body?.cancel();
      throw new ProductImportError("not_a_product");
    }
    const value = JSON.parse(new TextDecoder().decode(await readBounded(data.response, 1_500_000)));
    product = parseShopifyProduct(value, target.url);
    if (!product) throw new ProductImportError("not_a_product");
    }
  }
  if (!product) {
    const page = await getRetailerResponse(target.url, target.retailer, false, signal, fetcher);
    pageUrl = page.url;
    const type = page.response.headers.get("content-type") ?? "";
    if (!/^(text\/html|application\/xhtml\+xml)(;|$)/i.test(type)) {
      await page.response.body?.cancel();
      throw new ProductImportError("not_a_product");
    }
    const html = new TextDecoder().decode(await readBounded(page.response, 2_500_000));
    product = parseProduct(html, page.url);
  }
  if (!product) throw new ProductImportError("not_a_product");
    const { imageUrls, ...details } = product;
    const images: { contentType: string; base64: string }[] = [];
    // Try at most three distinct candidates; keep one verified, bounded image.
    for (const candidate of imageUrls.filter((url) => retailerUrl(url, target.retailer, true)).slice(0, 3)) {
      try {
        const image = await getRetailerResponse(new URL(candidate), target.retailer, true, signal, fetcher);
        const mime = (image.response.headers.get("content-type") ?? "").split(";")[0].toLowerCase();
        if (!["image/jpeg", "image/png", "image/webp"].includes(mime)) { await image.response.body?.cancel(); continue; }
        const bytes = await readBounded(image.response, 2_000_000);
        if (imageMime(bytes) !== mime) continue;
        images.push({ contentType: mime, base64: base64(bytes) });
        break;
      } catch { /* metadata is still useful if a shop blocks its images */ }
    }
    // Store a shareable product path, not tracking parameters or tokens from the pasted link.
    const source = new URL(pageUrl.href);
    for (const key of [...source.searchParams.keys()]) if (!/^(color|colour|colorid|colourid|colordisplaycode|variant|sku|pid|pelement|selectedcolor|dwvar_[a-z0-9]+_(?:color|colour))$/i.test(key)) source.searchParams.delete(key);
    source.hash = "";
    return { ...details, sourceUrl: source.href, image: images[0] ?? null };

}
