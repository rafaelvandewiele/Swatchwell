// Suspended: live photo/metadata QA needs separately reviewed rights.
// A workflow label or environment flag is not an authorisation.
import { describe, expect, it } from "vitest";
import { fetchRetailerProduct, readBoundedPrefix } from "./fetch-product";
import { parseProduct, retailerUrl } from "./product";

// Public product URLs. No user credentials, tracking parameters, or private data.
// Intentionally opt-in: retailer network/stock changes are not unit-test failures.
describe.skip("live retailer product import", () => {
  it.each([
    ["Charles Tyrwhitt", "https://www.charlestyrwhitt.com/eu/en_IE/non-iron-herringbone-stripe-shirt-%E2%80%93-light-blue/FOH0004LBU.html"],
    ["Massimo Dutti", "https://www.massimodutti.com/nl/regular-fit-overhemd-met-fijne-strepenprint-l02107263?pelement=65420130"],
    ["Suitsupply", "https://suitsupply.com/en-be/men/shirts/light-blue-striped-widespread-collar-shirt/H7002.html"],
    ["Colorful Standard", "https://colorfulstandard.com/products/organic-button-down-shirt-shirt-polar-blue-male"],
    ["Ralph Lauren", "https://www.ralphlauren.be/en/classic-fit-striped-poplin-shirt-100111314.html"],
    ["Uniqlo", "https://www.uniqlo.com/be/en/products/E486578-000/00?colorDisplayCode=65"],
    ["Zara", "https://www.zara.com/be/nl/gestreept-overhemd-met-strik-p07079320.html"],
    ["H&M", "https://www2.hm.com/nl_be/productpage.1269599002.html"],
  ])("imports %s", async (retailer, link) => {
    const target = retailerUrl(link);
    expect(target).not.toBeNull();
    const successfulImageRequests: string[] = [];
    const diagnosticFetch: typeof fetch = async (input, init) => {
      const response = await fetch(input, init);
      const contentType = response.headers.get("content-type") ?? "";
      if (response.ok && /text\/html|application\/xhtml\+xml/i.test(contentType)) {
        const { bytes, truncated } = await readBoundedPrefix(response, 2_500_000);
        const html = new TextDecoder().decode(bytes);
        const title = html.match(/<title[^>]*>([\s\S]{0,250}?)<\/title>/i)?.[1]?.replace(/\s+/g, " ").trim() ?? "";
        const metaKeys = [...html.matchAll(/<meta\b[^>]*(?:property|name)\s*=\s*["']([^"']+)["'][^>]*>/gi)].map(match => match[1]).slice(0, 40);
        const linkedData = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)].filter(match => /application\/ld\+json/i.test(match[1])).slice(0, 8).map(match => {
          try {
            const value = JSON.parse(match[2].trim());
            const nodes = Array.isArray(value) ? value : [value];
            return { length: match[2].length, types: nodes.slice(0, 10).map(node => node?.["@type"] ?? null), keys: Object.keys(nodes[0] ?? {}).slice(0, 20) };
          } catch { return { length: match[2].length, parsed: false, prefix: match[2].trim().slice(0, 90).replace(/\s+/g, " ") }; }
        });
        console.info(retailer, JSON.stringify({
          status: response.status, contentType, bytes: bytes.length, title, linkedData,
          metaKeys, jsonLdCount: (html.match(/application\/ld\+json/gi) ?? []).length,
          productScopeCount: (html.match(/schema\.org\/Product/gi) ?? []).length,
          challenge: /access denied|verify you are human|captcha|pardon our interruption|just a moment|enable javascript and cookies/i.test(title + " " + html.slice(0, 3000)),
        }));
        if (retailer === "Uniqlo" || retailer === "Charles Tyrwhitt") {
          console.info(retailer, "ranked gallery files:", JSON.stringify(parseProduct(html,new URL(String(input)))?.imageUrls.map(url => new URL(url).pathname.split("/").pop()) ?? []));
        }
        const headers = new Headers(response.headers);
        headers.delete("content-encoding");
        headers.set("content-length", String(bytes.byteLength));
        if (truncated) console.info("HTML byte limit reached; exact product identity required");
        return new Response(bytes, { status: response.status, headers });
      }
      if (response.ok && contentType.startsWith("image/")) successfulImageRequests.push(new URL(String(input)).pathname.split("/").pop() ?? "");
      console.info(retailer, JSON.stringify({ status: response.status, contentType }));
      return response;
    };
    const result = await fetchRetailerProduct(target!, diagnosticFetch);
    // Log only a diagnostic summary, not the image itself or raw HTML.
    console.info(retailer, JSON.stringify({
      name: result.name, category: result.category, pattern: result.pattern,
      colors: result.colors, photo: result.image?.contentType ?? null,
    }));
    expect(result.name.length).toBeGreaterThan(0);
    expect(result.category).toBe("Shirts");
    expect(result.colors.length).toBeGreaterThan(0);
    if (retailer !== "Colorful Standard") expect(["striped", "herringbone"]).toContain(result.pattern);
    expect(result.image).not.toBeNull();
    console.info(retailer, "selected image candidate:", successfulImageRequests[0] ?? "none");
    if (retailer === "Uniqlo") {
      expect(successfulImageRequests[0]).not.toMatch(/chip|swatch|detail|feature/i);
      expect(successfulImageRequests[0]).toMatch(/goods_65_486578/i);
    }
    if (retailer === "Charles Tyrwhitt") {
      expect(successfulImageRequests[0]).toMatch(/FOH0004LBU_(?:MODEL_FRONT|FRONT|FLAT|PACKSHOT|FOLDED)/i);
      expect(successfulImageRequests[0]).not.toMatch(/DETAIL|SWATCH|CUFF/i);
    }
  }, 20_000);
});
