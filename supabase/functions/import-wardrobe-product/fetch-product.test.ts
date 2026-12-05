import { describe, expect, it, vi } from "vitest";
import { fetchRetailerProduct, readBounded } from "./fetch-product";
import { retailerUrl } from "./product";
import { createImportLimiter } from "./limiter";

const target = retailerUrl("https://www.charlestyrwhitt.com/eu/shirt.html?color=blue&utm_source=test")!;
const html = '<script type="application/ld+json">' + JSON.stringify({
  "@type": "Product", name: "Blue striped shirt", color: "blue / white",
  image: ["https://unrelated.example/photo.jpg", "/product.jpg"],
}) + '</script>';
const page = () => new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });

describe("product fetch", () => {
  it("extracts a product and a checked image without contacting unrelated hosts", async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockImplementationOnce(async () => page())
      .mockImplementationOnce(async () => new Response(Uint8Array.from([255,216,255,1,2]), { headers: { "content-type": "image/jpeg" } }));
    const result = await fetchRetailerProduct(target, fetcher);
    expect(result).toMatchObject({ name: "Blue striped shirt", pattern: "striped", colors: ["#416A9B","#FFFFFF"], sourceUrl: "https://www.charlestyrwhitt.com/eu/shirt.html?color=blue", image: { contentType: "image/jpeg" } });
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls[1][0]).toBe("https://www.charlestyrwhitt.com/product.jpg");
    for (const [, init] of fetcher.mock.calls) {
      expect(init?.redirect).toBe("manual");
      expect(new Headers(init?.headers).get("Authorization")).toBeNull();
    }
  });
  it("downloads a full garment before any folded photo, not the close-up in the structured metadata", async () => {
    const exact = retailerUrl("https://www.charlestyrwhitt.com/eu/shirt/FOH0004LBU.html")!;
    const markup = '<script type="application/ld+json">{"@type":"Product","name":"Blue shirt","image":"/FOH0004LBU_COLLAR_DETAIL_01.jpg"}</script><img src="/FOH0004LBU_FOLDED_04.jpg"><img src="/FOH0004LBU_MODEL_FRONT_02.jpg">';
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(markup,{headers:{"content-type":"text/html"}}))
      .mockResolvedValueOnce(new Response(Uint8Array.from([255,216,255,1,2]),{headers:{"content-type":"image/jpeg"}}));
    expect((await fetchRetailerProduct(exact,fetcher)).image?.contentType).toBe("image/jpeg");
    expect(fetcher.mock.calls[1][0]).toBe("https://www.charlestyrwhitt.com/FOH0004LBU_MODEL_FRONT_02.jpg");
  });
  it("never follows a redirect to a disallowed hostname", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: "https://127.0.0.1/" } }));
    await expect(fetchRetailerProduct(target, fetcher)).rejects.toThrow("Unsupported host");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("preserves metadata when a product photo has a misleading content type", async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockImplementationOnce(async () => page())
      .mockResolvedValueOnce(new Response("<svg/>", { headers: { "content-type": "image/jpeg" } }));
    expect(await fetchRetailerProduct(target, fetcher)).toMatchObject({ name: "Blue striped shirt", image: null });
  });
  it("falls back to the official product HTML if the optional Ajax endpoint is absent", async () => {
    const shop = retailerUrl("https://www.amiparis.com/en-be/products/blue-shirt")!;
    const markup = '<script type="application/ld+json">{"@type":"Product","name":"Blue shirt","color":"Blue"}</script>';
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null,{status:404}))
      .mockResolvedValueOnce(new Response(markup,{headers:{"content-type":"text/html"}}));
    expect((await fetchRetailerProduct(shop,fetcher)).name).toBe("Blue shirt");
    expect(fetcher.mock.calls.map(call=>call[0])).toEqual(["https://www.amiparis.com/en-be/products/blue-shirt.js","https://www.amiparis.com/en-be/products/blue-shirt"]);
  });
  it("does not fall back after an access restriction or rate limit", async () => {
    const shop = retailerUrl("https://www.amiparis.com/en-be/products/blue-shirt")!;
    for (const status of [401,403,429]) {
      const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null,{status}));
      await expect(fetchRetailerProduct(shop,fetcher)).rejects.toThrow("Retailer unavailable");
      expect(fetcher).toHaveBeenCalledTimes(1);
    }
  });
  it("rejects oversized responses and non-product pages", async () => {
    await expect(readBounded(new Response("1234"), 3)).rejects.toThrow("Response too large");
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response("not a product", { headers: { "content-type": "text/html" } }));
    await expect(fetchRetailerProduct(target, fetcher)).rejects.toThrow("not_a_product");
  });
});

describe("isolate import limiter", () => {
  it("limits simultaneous work and repeated requests, and recovers after the window", () => {
    let now = 0;
    const reserve = createImportLimiter(() => now);
    const release = reserve("a")!;
    expect(reserve("a")).toBeNull();
    release();
    for (let i = 1; i < 10; i++) reserve("a")!();
    expect(reserve("a")).toBeNull();
    now += 60_001;
    const releases = ["a","b","c","d"].map((id) => reserve(id)!);
    expect(reserve("e")).toBeNull();
    releases.forEach((done) => done());
    expect(reserve("e")).toBeTypeOf("function");
  });
});
