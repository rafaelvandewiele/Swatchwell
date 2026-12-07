// Suspended: live photo/metadata QA needs separately reviewed rights.
// A workflow label or environment flag is not an authorisation.
import { describe, it, expect } from "vitest";
import { fetchRetailerProduct, readBoundedPrefix, readBounded } from "./fetch-product";
import { retailerUrl, parseProduct } from "./product";
import { inspectRasterImage, isFullSizeProductPhoto } from "./image-quality";

// Real public retailer reproduction. No user account, service key, quota or writes.
// Deliberate opt-in only: normal tests remain deterministic and network-free.
describe.skip("reported Charles Tyrwhitt photo", () => {
  it("imports a high-resolution product photo of the exact olive merino jumper", async () => {
    const url = "https://www.charlestyrwhitt.com/eu/en_IE/pure-merino-zip-neck-jumper---olive-green/KNJ0432OLV.html";
    const candidates: { filename: string; url: string; base64: string }[] = [];
    const get: typeof fetch = async (input, init) => {
      const response = await fetch(input, init);
      const filename = new URL(String(input)).pathname.split("/").pop() ?? "";
      const mime = response.headers.get("content-type") ?? "";
      console.info("Retailer response", response.status, filename, mime);
      if (!response.ok) return response;
      if (/text\/html|application\/xhtml\+xml/i.test(mime)) {
        const { bytes, truncated } = await readBoundedPrefix(response, 2_500_000);
        const html = new TextDecoder().decode(bytes);
        const parsed = parseProduct(html, new URL(String(input)), { requireExplicitIdentity: truncated });
        console.info("Ranked product photos", JSON.stringify(parsed?.imageUrls.map(x => {const u=new URL(x);return {filename:u.pathname.split("/").pop(),queryKeys:[...u.searchParams.keys()]};}) ?? []));
        // Inventory exact-article names observed anywhere in the bounded HTML.
        // Diagnostic only; not a promise that every named asset is a valid photo.
        console.info("Published exact article filenames",JSON.stringify([...new Set(html.match(/KNJ0432OLV(?:[_-][a-z0-9_-]+)?\.(?:jpe?g|png|webp)/gi)??[])].slice(0,60)));
        console.info("HTML coverage",JSON.stringify({bytes:bytes.length,truncated}));
        // Identify exact filenames, including those in data or scripts. Avoid
        // logging unrelated HTML, cookies, or any request query parameter values.
        const names=[...new Set(html.match(/KNJ0432OLV(?:[_-][a-z0-9_-]+)?\.(?:jpe?g|png|webp)/gi)??[])];
        for(const name of names.slice(0,30)){
          const positions=[...html.matchAll(new RegExp(name.replace(/\./g,"\\."),"gi"))].slice(0,3).map(match=>match.index??0);
          console.info("Exact asset context",JSON.stringify({name,positions:positions.map(position=>({position,attributes:[...html.slice(Math.max(0,position-200),position).matchAll(/\b(data-[\w-]+|srcset|src|href|content|url|image|style)\s*[:=]/gi)].map(match=>match[1])}))}));
        }
        const headers = new Headers(response.headers);
        headers.delete("content-encoding");
        headers.set("content-length", String(bytes.length));
        return new Response(bytes, { status: response.status, headers });
      }
      if (/^image\/(?:jpeg|jpg|pjpeg|png|webp)(?:;|$)/i.test(mime)) {
        const bytes = await readBounded(response, 2_000_000);
        const info = inspectRasterImage(bytes);
        console.info("Downloaded photo", JSON.stringify({ filename, dimensions: info, encodedBytes: bytes.length }));
        if (isFullSizeProductPhoto(info)) candidates.push({ filename, url: String(input), base64: Buffer.from(bytes).toString("base64") });
        const headers = new Headers(response.headers);
        headers.delete("content-encoding");
        headers.set("content-length", String(bytes.length));
        return new Response(bytes, { status: response.status, headers });
      }
      return response;
    };
    const result = await fetchRetailerProduct(retailerUrl(url)!, get);
    expect(new URL(result.sourceUrl).pathname).toMatch(/\/KNJ0432OLV\.html$/);
    expect(result.category).toBe("Sweaters");
    expect(result.image, "Retailer did not provide an eligible product photo").not.toBeNull();
    const info = inspectRasterImage(Uint8Array.from(atob(result.image!.base64), c => c.charCodeAt(0)));
    expect(isFullSizeProductPhoto(info)).toBe(true);
    const selected = candidates.find(x => x.base64 === result.image!.base64);
    expect(selected?.filename).toMatch(/^KNJ0432OLV[_-]/i);
    // The full gallery is known to publish FULL_04 (run #341); selecting
    // MODEL_FRONT instead is the exact user-reported regression.
    expect(selected?.filename).toBe("KNJ0432OLV_FULL_04.jpg");
    expect(selected?.filename).not.toMatch(/model|swatch|detail|fabric|colour|color|preview|thumb/i);
    const chosenUrl=new URL(selected!.url);
    console.info("Selected original asset path",chosenUrl.origin+chosenUrl.pathname);
    console.info("PASS exact reported article", JSON.stringify({ name: result.name, filename: selected?.filename, dimensions: info, encodedBytes: atob(result.image!.base64).length }));
  }, 20_000);
});
