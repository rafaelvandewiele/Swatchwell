import { jpegFixture, smallJpeg, smallPng, smallWebp } from "./image-fixtures.ts";
import { describe, expect, it, vi } from "vitest";
import { fetchRetailerProduct, readBounded, readBoundedPrefix } from "./fetch-product";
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
      .mockImplementationOnce(async () => new Response(jpegFixture(), { headers: { "content-type": "image/jpeg" } }));
    const result = await fetchRetailerProduct(target, fetcher);
    expect(result).toMatchObject({ name: "Blue striped shirt", pattern: "striped", colors: ["#416A9B","#FFFFFF"], sourceUrl: "https://www.charlestyrwhitt.com/eu/shirt.html?color=blue", image: { contentType: "image/jpeg" } });
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls[1][0]).toBe("https://www.charlestyrwhitt.com/product.jpg");
    for (const [, init] of fetcher.mock.calls) {
      expect(init?.redirect).toBe("manual");
      expect(new Headers(init?.headers).get("Authorization")).toBeNull();
    }
  });
  it("downloads a garment without a model before a model-front photo, not the close-up in metadata", async () => {
    const exact = retailerUrl("https://www.charlestyrwhitt.com/eu/shirt/FOH0004LBU.html")!;
    const markup = '<script type="application/ld+json">{"@type":"Product","name":"Blue shirt","image":"/FOH0004LBU_COLLAR_DETAIL_01.jpg"}</script><img src="/FOH0004LBU_FOLDED_04.jpg"><img src="/FOH0004LBU_MODEL_FRONT_02.jpg">';
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(markup,{headers:{"content-type":"text/html"}}))
      .mockResolvedValueOnce(new Response(jpegFixture(),{headers:{"content-type":"image/jpeg"}}));
    expect((await fetchRetailerProduct(exact,fetcher)).image?.contentType).toBe("image/jpeg");
    expect(fetcher.mock.calls[1][0]).toBe("https://www.charlestyrwhitt.com/FOH0004LBU_FOLDED_04.jpg");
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
  it("normalises the image/jpg alias only when the bytes are actually JPEG", async () => {
    const shop = retailerUrl("https://www.e5.be/nl/blauw-hemd-8337249")!;
    const markup = '<script type="application/ld+json">{"@type":"Product","name":"Blue shirt","image":"https://cdn.e5.be/front.jpg"}</script>';
    for (const [body,expected] of [[jpegFixture(),"image/jpeg"],[Uint8Array.from([1,2,3,4]),null]] as const) {
      const fetcher = vi.fn<typeof fetch>()
        .mockResolvedValueOnce(new Response(markup,{headers:{"content-type":"text/html"}}))
        .mockResolvedValueOnce(new Response(body,{headers:{"content-type":"image/jpg"}}));
      const result = await fetchRetailerProduct(shop,fetcher);
      expect(result.image?.contentType ?? null).toBe(expected);
    }
  });
  it("reads only a bounded HTML prefix and cancels the rest", async () => {
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({
      start(controller) { controller.enqueue(new TextEncoder().encode("123456789")); },
      cancel() { cancelled = true; },
    });
    const result = await readBoundedPrefix(new Response(body),4);
    expect(new TextDecoder().decode(result.bytes)).toBe("1234");
    expect(result.truncated).toBe(true);
    expect(cancelled).toBe(true);
    expect((await readBoundedPrefix(new Response("abc"),4)).truncated).toBe(false);
  });
  it("imports a large HTML page only when the bounded prefix proves the exact product", async () => {
    const page = retailerUrl("https://www.carhartt-wip.com/en-be/p/l-s-lucas-shirt-blue-bleached-1085")!;
    const exact = '<script type="application/ld+json">'+JSON.stringify({"@type":"Product","name":"Blue shirt",url:page.url.href})+'</script>';
    const unresolved = '<script type="application/ld+json">{"@type":"Product","name":"Blue shirt"}</script>';
    const large = " ".repeat(2_500_000);
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(exact+large,{headers:{"content-type":"text/html"}}));
    expect((await fetchRetailerProduct(page,fetcher)).name).toBe("Blue shirt");
    const bad = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(unresolved+large,{headers:{"content-type":"text/html"}}));
    await expect(fetchRetailerProduct(page,bad)).rejects.toThrow("not_a_product");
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

describe("photo fallback preserves import limits", () => {
  const target=retailerUrl("https://www.charlestyrwhitt.com/eu/FOH0004LBU.html")!;
  const html='<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Blue shirt",image:["/FOH0004LBU_MODEL_FRONT.jpg","/FOH0004LBU_PACKSHOT_FRONT.jpg","/FOH0004LBU_FOLDED.jpg","/FOH0004LBU_MODEL_BACK.jpg"]})+'</script>';
  it("tries model-free images first and only uses a model when the better alternatives fail", async () => {
    const fetcher=vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(html,{headers:{"content-type":"text/html"}}))
      .mockResolvedValueOnce(new Response(null,{status:404}))
      .mockResolvedValueOnce(new Response("not a photo",{headers:{"content-type":"image/jpeg"}}))
      .mockResolvedValueOnce(new Response(jpegFixture(),{headers:{"content-type":"image/jpeg"}}));
    expect((await fetchRetailerProduct(target,fetcher)).image?.contentType).toBe("image/jpeg");
    expect(fetcher.mock.calls.slice(1).map(call=>new URL(String(call[0])).pathname)).toEqual([
      "/FOH0004LBU_PACKSHOT_FRONT.jpg","/FOH0004LBU_FOLDED.jpg","/FOH0004LBU_MODEL_FRONT.jpg"
    ]);
    expect(fetcher).toHaveBeenCalledTimes(4);
  });
  it("still stops at three candidates if all fail", async () => {
    const fetcher=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(html,{headers:{"content-type":"text/html"}}))
      .mockImplementation(async()=>new Response(null,{status:404}));
    expect((await fetchRetailerProduct(target,fetcher)).image).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(4);
  });
});

describe("reject actual thumbnail bytes before returning a product photo",()=>{
  const target=retailerUrl("https://www.charlestyrwhitt.com/eu/en_IE/pure-merino-zip-neck-jumper---olive-green/KNJ0432OLV.html")!;
  const front="/KNJ0432OLV_FRONT_02.jpg",other="/KNJ0432OLV_PACKSHOT.jpg",model="/KNJ0432OLV_MODEL_FRONT_01.jpg";
  const html='<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Pure Merino Zip Neck Jumper - Olive Green",image:[front,other,model]})+'</script>';
  it.each([["image/jpeg",smallJpeg],["image/png",smallPng],["image/webp",smallWebp]] as const)("rejects an opaque %s thumbnail and uses the next usable garment photo",async(mime,tiny)=>{
    const fetcher=vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(html,{headers:{"content-type":"text/html"}}))
      .mockResolvedValueOnce(new Response(tiny(),{headers:{"content-type":mime}}))
      .mockResolvedValueOnce(new Response(jpegFixture(),{headers:{"content-type":"image/jpeg"}}));
    const result=await fetchRetailerProduct(target,fetcher);
    expect(result.image?.base64).toBe(btoa(String.fromCharCode(...jpegFixture())));
    expect(fetcher.mock.calls.slice(1).map(call=>new URL(String(call[0])).pathname)).toEqual([front,other]);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });
  it("returns no photo instead of a thumbnail if all three available images are tiny",async()=>{
    const fetcher=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(html,{headers:{"content-type":"text/html"}}))
      .mockImplementation(async()=>new Response(smallJpeg(),{headers:{"content-type":"image/jpeg"}}));
    const result=await fetchRetailerProduct(target,fetcher);
    expect(result.name).toContain("Pure Merino");
    expect(result.image).toBeNull();expect(fetcher).toHaveBeenCalledTimes(4);
  });
});
