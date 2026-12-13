import { jpegFixture } from "./image-fixtures";
import { describe, expect, it, vi } from "vitest";
import { fetchRetailerProduct as importWithRights, readBounded, readBoundedPrefix } from "./fetch-product";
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

describe("real raster size before importing",()=>{
  const exact=retailerUrl("https://www.charlestyrwhitt.com/eu/en_IE/pure-merino-zip-neck-jumper---olive-green/KNJ0432OLV.html")!;
  const markup='<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Olive merino jumper",image:["/KNJ0432OLV_PACKSHOT_FRONT_01.jpg","/KNJ0432OLV_FOLDED_02.jpg","/KNJ0432OLV_MODEL_FRONT_03.jpg","/KNJ0432OLV_SWATCH.jpg"]})+'</script>';
  const response=(bytes:Uint8Array)=>new Response(bytes,{headers:{"content-type":"image/jpeg"}});
  it("skips a genuine tiny JPEG and a truncated high-resolution JPEG, then keeps the original valid bytes",async()=>{
    const valid=jpegFixture(1200,1800);
    const get=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(markup,{headers:{"content-type":"text/html"}}))
      .mockResolvedValueOnce(response(jpegFixture(40,40))).mockResolvedValueOnce(response(valid.slice(0,200))).mockResolvedValueOnce(response(valid));
    const result=await fetchRetailerProduct(exact,get);
    expect(result.image).toEqual({contentType:"image/jpeg",base64:Buffer.from(valid).toString("base64")});
    expect(result).toMatchObject({photoStatus:"imported",photoDimensions:{width:1200,height:1800}});
    expect(get.mock.calls.map(x=>new URL(String(x[0])).pathname).slice(1)).toEqual(["/KNJ0432OLV_PACKSHOT_FRONT_01.jpg","/KNJ0432OLV_FOLDED_02.jpg","/KNJ0432OLV_MODEL_FRONT_03.jpg"]);
  });
  it("returns metadata but no image if only tiny or invalid photos are available",async()=>{
    const get=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(markup,{headers:{"content-type":"text/html"}}))
      .mockResolvedValueOnce(response(jpegFixture(32,32))).mockResolvedValueOnce(response(jpegFixture(500,1200))).mockResolvedValueOnce(response(jpegFixture(800,800)));
    expect(await fetchRetailerProduct(exact,get)).toMatchObject({image:null,photoStatus:"quality_rejected"});
    expect(get).toHaveBeenCalledTimes(4);
  });
});


describe("validate every redirected product photo before the next request",()=>{
  it("skips a high-resolution wrong-variant or colour tile redirect and keeps the correct garment",async()=>{
    const target=retailerUrl("https://www.charlestyrwhitt.com/eu/KNJ0432OLV.html")!;
    const markup='<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Olive jumper",image:["/KNJ0432OLV_PACKSHOT_FRONT.jpg","/KNJ0432OLV_FOLDED.jpg","/KNJ0432OLV_MODEL_FRONT.jpg"]})+'</script>';
    const fetcher=vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(markup,{headers:{"content-type":"text/html"}}))
      .mockResolvedValueOnce(new Response(null,{status:302,headers:{location:"/KNJ0432NAV_FRONT.jpg"}}))
      .mockResolvedValueOnce(new Response(null,{status:302,headers:{location:"/KNJ0432OLV_SWATCH.jpg"}}))
      .mockResolvedValueOnce(new Response(jpegFixture(),{headers:{"content-type":"image/jpeg"}}));
    expect((await fetchRetailerProduct(target,fetcher)).image?.contentType).toBe("image/jpeg");
    expect(fetcher.mock.calls.map(call=>new URL(String(call[0])).pathname)).toEqual([
      "/eu/KNJ0432OLV.html","/KNJ0432OLV_PACKSHOT_FRONT.jpg",
      "/KNJ0432OLV_FOLDED.jpg","/KNJ0432OLV_MODEL_FRONT.jpg"]);
  });
});


it("does not accept a same-SKU model redirect in place of a ranked standalone photo",async()=>{
  const exact=retailerUrl("https://www.charlestyrwhitt.com/eu/KNJ0432OLV.html")!;
  const markup='<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Olive jumper",image:["/KNJ0432OLV_PACKSHOT_FRONT.jpg","/KNJ0432OLV_FOLDED.jpg","/KNJ0432OLV_MODEL_FRONT.jpg"]})+'</script>';
  const fetcher=vi.fn<typeof fetch>()
    .mockResolvedValueOnce(new Response(markup,{headers:{"content-type":"text/html"}}))
    .mockResolvedValueOnce(new Response(null,{status:302,headers:{location:"/KNJ0432OLV_MODEL_FRONT.jpg"}}))
    .mockResolvedValueOnce(new Response(jpegFixture(),{headers:{"content-type":"image/jpeg"}}));
  expect((await fetchRetailerProduct(exact,fetcher)).image?.contentType).toBe("image/jpeg");
  expect(fetcher.mock.calls.map(call=>new URL(String(call[0])).pathname).slice(1)).toEqual([
    "/KNJ0432OLV_PACKSHOT_FRONT.jpg","/KNJ0432OLV_FOLDED.jpg"]);
});


it("rejects a known model redirect for a standalone front on any supported retailer",async()=>{
  const shop=retailerUrl("https://www.brooklyn.be/products/shirt")!;
  const front="/ART123456_packshot_front.jpg",fallback="/ART123456_folded.jpg";
  const html='<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Blue shirt",image:[front,fallback]})+'</script>';
  const fetcher=vi.fn<typeof fetch>()
    .mockResolvedValueOnce(new Response(html,{headers:{"content-type":"text/html"}}))
    .mockResolvedValueOnce(new Response(null,{status:302,headers:{location:"/ART123456_model_front.jpg"}}))
    .mockResolvedValueOnce(new Response(jpegFixture(),{headers:{"content-type":"image/jpeg"}}));
  expect((await fetchRetailerProduct(shop,fetcher)).image?.contentType).toBe("image/jpeg");
  expect(fetcher.mock.calls.map(call=>new URL(String(call[0])).pathname).slice(1)).toEqual([front,fallback]);
});


it("tries the published high-resolution same-view PME rendition after an oversized original",async()=>{
  const page=retailerUrl("https://www.pme-legend.com/be/nl/overhemd-obsidian-bruin-psi2606204-9140")!;
  const original="/media/1772554684/catalog/product/upload/PSI2606204-9140_1.jpg";
  const large="/thumbnail/1772554684/catalog/product/upload/PSI2606204-9140_1_1920x1920.jpg";
  const html='<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Overhemd",url:page.url.href,image:original})+'</script><img src="'+large+'">';
  const fetcher=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(html,{headers:{"content-type":"text/html"}}))
    .mockResolvedValueOnce(new Response(jpegFixture(),{headers:{"content-type":"image/jpeg","content-length":"2000001"}}))
    .mockResolvedValueOnce(new Response(jpegFixture(1280,1920),{headers:{"content-type":"image/jpeg"}}));
  expect((await fetchRetailerProduct(page,fetcher)).image?.contentType).toBe("image/jpeg");
  expect(fetcher.mock.calls.map(call=>new URL(String(call[0])).pathname).slice(1)).toEqual([original,large]);
});


it("falls back to PME Legend's actual published width-only CDN route after an oversized source",async()=>{
  const page=retailerUrl("https://www.pme-legend.com/be/nl/overhemd-obsidian-bruin-psi2606204-9140")!;
  const original=page.url.origin+"/media/1772554684/catalog/product/upload/PSI2606204-9140_1.jpg";
  const proxy=(w:number)=>"https://webcdn.justbrands.nl/imgproxy/_/w:"+w+"/plain/"+original;
  const html='<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Overhemd",url:page.url.href,image:original})+'</script><img srcset="'+proxy(1400)+' 1400w, '+proxy(1900)+' 1900w">';
  const fetcher=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(html,{headers:{"content-type":"text/html"}}))
    .mockResolvedValueOnce(new Response(jpegFixture(),{headers:{"content-type":"image/jpeg","content-length":"2000001"}}))
    .mockResolvedValueOnce(new Response(jpegFixture(),{headers:{"content-type":"image/jpeg","content-length":"2000001"}}))
    .mockResolvedValueOnce(new Response(jpegFixture(1400,2100),{headers:{"content-type":"image/jpeg"}}));
  expect((await fetchRetailerProduct(page,fetcher)).image?.contentType).toBe("image/jpeg");
  expect(fetcher.mock.calls.map(call=>String(call[0])).slice(1)).toEqual([original,proxy(1900),proxy(1400)]);
});


describe("Scotch & Soda public gallery enrichment without metadata regression",()=>{
  const page=retailerUrl("https://www.scotchandsoda.com/fr-fr/products/cotton-seersucker-check-relaxed-shirt-185088-270-eggnog-check")!;
  const model="/cdn/shop/files/185088_270_R_10_FNT_C_6b7cae20-6b6f-403d-9317-3b12171867dc.png";
  const front="/cdn/shop/files/185088_270_S_10_FNT_61816e11-9e3a-4bf7-a71d-860c28f1825d.png";
  const other=front.replace("_270_","_999_");
  const abs=(name:string)=>new URL(name,page.url).href;
  const markup=(image:unknown)=>'<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Cotton check shirt - Eggnog",url:page.url.href,color:"Eggnog",brand:"Scotch & Soda",image})+'</script>';
  const html=(image:unknown)=>new Response(markup(image),{headers:{"content-type":"text/html"}});
  const data={id:123,handle:page.url.pathname.split("/").pop(),title:"Generic gallery title",featured_image:model,images:[model,other,front]};
  const raster=()=>new Response(jpegFixture(1125,1500),{headers:{"content-type":"image/jpeg"}});
  it("preserves proven HTML details and imports the exact colour studio image",async()=>{
    const fetcher=vi.fn<typeof fetch>().mockResolvedValueOnce(html(model))
      .mockResolvedValueOnce(new Response(JSON.stringify(data),{headers:{"content-type":"application/json"}})).mockResolvedValueOnce(raster());
    expect(await fetchRetailerProduct(page,fetcher)).toMatchObject({name:"Cotton check shirt - Eggnog",brand:"Scotch & Soda",colors:["#F2EBDD"],image:{contentType:"image/jpeg"}});
    expect(fetcher.mock.calls.map(call=>call[0])).toEqual([page.url.href,page.url.href+".js",abs(front)]);
  });
  it("does not request the optional gallery when HTML already contains the studio photo",async()=>{
    const fetcher=vi.fn<typeof fetch>().mockResolvedValueOnce(html([model,front])).mockResolvedValueOnce(raster());
    expect((await fetchRetailerProduct(page,fetcher)).image?.contentType).toBe("image/jpeg");
    expect(fetcher.mock.calls.map(call=>call[0])).toEqual([page.url.href,abs(front)]);
  });
  it("preserves metadata but stops photo retrieval after an explicit gallery refusal",async()=>{
    for(const status of [401,403,429,451]){
      const denied=vi.fn<typeof fetch>().mockResolvedValueOnce(html(model)).mockResolvedValueOnce(new Response(null,{status}));
      expect(await fetchRetailerProduct(page,denied)).toMatchObject({name:"Cotton check shirt - Eggnog",image:null,photoStatus:"restricted"});
      expect(denied.mock.calls.map(call=>call[0])).toEqual([page.url.href,page.url.href+".js"]);
    }
  });
  it("keeps the existing model fallback if the optional public route is absent or unproven",async()=>{
    const fetcher=vi.fn<typeof fetch>().mockResolvedValueOnce(html(model)).mockResolvedValueOnce(new Response(null,{status:404})).mockResolvedValueOnce(raster());
    expect((await fetchRetailerProduct(page,fetcher)).image?.contentType).toBe("image/jpeg");
    expect(fetcher.mock.calls.map(call=>call[0])).toEqual([page.url.href,page.url.href+".js",abs(model)]);
    const wrong=vi.fn<typeof fetch>().mockResolvedValueOnce(html(model))
      .mockResolvedValueOnce(new Response(JSON.stringify({...data,images:[other],featured_image:other}),{headers:{"content-type":"application/json"}})).mockResolvedValueOnce(raster());
    expect((await fetchRetailerProduct(page,wrong)).image?.contentType).toBe("image/jpeg");
    expect(wrong.mock.calls.map(call=>call[0])).toEqual([page.url.href,page.url.href+".js",abs(model)]);
  });
  it("rejects a redirect from the selected studio view to a model photo",async()=>{
    const fetcher=vi.fn<typeof fetch>().mockResolvedValueOnce(html([model,front]))
      .mockResolvedValueOnce(new Response(null,{status:302,headers:{location:model}})).mockResolvedValueOnce(raster());
    expect((await fetchRetailerProduct(page,fetcher)).image?.contentType).toBe("image/jpeg");
    expect(fetcher.mock.calls.map(call=>call[0])).toEqual([page.url.href,abs(front),abs(model)]);
  });
});


// Synthetic mocked fixtures only, never production permissions.
function fetchRetailerProduct(target:Parameters<typeof importWithRights>[0],fetcher:typeof fetch){return importWithRights(target,fetcher,()=>true);}

describe("partial product import results",()=>{
  it("distinguishes no photo, download failure, refusal, quality rejection and an expired deadline",async()=>{
    const exact=retailerUrl("https://www.brooklyn.be/products/blue-shirt")!;
    const markup=(image?:string)=>new Response('<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Blue shirt",image})+'</script>',{headers:{"content-type":"text/html"}});
    for(const [response,status] of [[new Response(null,{status:404}),"unavailable"],[new Response(null,{status:403}),"restricted"],[new Response(jpegFixture(40,40),{headers:{"content-type":"image/jpeg"}}),"quality_rejected"]] as const){
      const get=vi.fn<typeof fetch>().mockResolvedValueOnce(markup("/opaque.jpg")).mockResolvedValueOnce(response);
      expect(await fetchRetailerProduct(exact,get)).toMatchObject({image:null,photoStatus:status});
    }
    const empty=vi.fn<typeof fetch>().mockResolvedValueOnce(markup());
    expect(await fetchRetailerProduct(exact,empty)).toMatchObject({image:null,photoStatus:"not_found"});
    const aborted=new AbortController();
    const timeout=vi.fn<typeof fetch>().mockImplementationOnce(async()=>{aborted.abort();return markup("/opaque.jpg");});
    expect(await importWithRights(exact,timeout,()=>true,{signal:aborted.signal})).toMatchObject({image:null,photoStatus:"timed_out"});
    expect(timeout).toHaveBeenCalledTimes(1);
  });
  it("rejects opaque cross-product redirects and content-changing queries, but permits same-file sizing",async()=>{
    const exact=retailerUrl("https://www.brooklyn.be/products/blue-shirt")!;
    const markup='<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Blue shirt",image:["/opaque-a.jpg","/opaque-b.jpg"]})+'</script>';
    const html=()=>new Response(markup,{headers:{"content-type":"text/html"}});
    const photo=()=>new Response(jpegFixture(1200,1800),{headers:{"content-type":"image/jpeg"}});
    for(const location of ["/other-article.jpg","/opaque-a.jpg?variant=red"]){
      const get=vi.fn<typeof fetch>().mockResolvedValueOnce(html()).mockResolvedValueOnce(new Response(null,{status:302,headers:{location}})).mockResolvedValueOnce(photo());
      expect(await fetchRetailerProduct(exact,get)).toMatchObject({photoStatus:"imported"});
      expect(get.mock.calls.map(call=>new URL(String(call[0])).pathname)).toEqual(["/products/blue-shirt","/opaque-a.jpg","/opaque-b.jpg"]);
    }
    const same=vi.fn<typeof fetch>().mockResolvedValueOnce(html()).mockResolvedValueOnce(new Response(null,{status:302,headers:{location:"/opaque-a.jpg?width=1800"}})).mockResolvedValueOnce(photo());
    expect(await fetchRetailerProduct(exact,same)).toMatchObject({photoStatus:"imported"});
    expect(same).toHaveBeenCalledTimes(3);
  });
});

it("checks each image redirect against its original identity, even after a valid rendition hop",async()=>{
 const target=retailerUrl("https://www.brooklyn.be/products/blue-shirt")!;
 const html=new Response('<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Blue shirt",image:"/opaque-a.jpg"})+'</script>',{headers:{"content-type":"text/html"}});
 const get=vi.fn<typeof fetch>().mockResolvedValueOnce(html)
  .mockResolvedValueOnce(new Response(null,{status:302,headers:{location:"/opaque-a.jpg?width=1800"}}))
  .mockResolvedValueOnce(new Response(null,{status:302,headers:{location:"/unrelated.jpg"}}));
 expect(await fetchRetailerProduct(target,get)).toMatchObject({name:"Blue shirt",image:null,photoStatus:"quality_rejected"});
 expect(get.mock.calls.map(call=>String(call[0]))).toEqual([target.url.href,"https://www.brooklyn.be/opaque-a.jpg","https://www.brooklyn.be/opaque-a.jpg?width=1800"]);
});

it("Uniqlo never downloads a generic fallback after the selected colour image fails",async()=>{
 const url="https://www.uniqlo.com/be/en/products/E486578-000/00?colorDisplayCode=65";
 const target=retailerUrl(url)!;
 const root="https://image.uniqlo.com/UQ/ST3/eu/imagesgoods/486578/item/";
 const photo=root+"eugoods_65_486578_3x4.jpg";
 const opaque=root+"packshot_front.jpg";
 const markup=()=>new Response('<script type="application/ld+json">'+JSON.stringify({"@type":"Product",url,name:"Oxford shirt",image:[opaque,photo]})+'</script>',{headers:{"content-type":"text/html"}});
 for(const response of [new Response(null,{status:404}),new Response(null,{status:302,headers:{location:opaque}}),new Response(null,{status:302,headers:{location:photo.replace("_65_","_01_")}})]){
  const get=vi.fn<typeof fetch>().mockResolvedValueOnce(markup()).mockResolvedValueOnce(response);
  expect(await importWithRights(target,get,()=>true)).toMatchObject({name:"Oxford shirt",image:null});
  expect(get.mock.calls.map(call=>String(call[0]))).toEqual([url,photo]);
 }
 const get=vi.fn<typeof fetch>().mockResolvedValueOnce(markup()).mockResolvedValueOnce(new Response(null,{status:302,headers:{location:photo+"?width=1800"}})).mockResolvedValueOnce(new Response(jpegFixture(1200,1800),{headers:{"content-type":"image/jpeg"}}));
 expect(await importWithRights(target,get,()=>true)).toMatchObject({photoStatus:"imported",photoDimensions:{width:1200,height:1800}});
 expect(get.mock.calls.map(call=>String(call[0]))).toEqual([url,photo,photo+"?width=1800"]);
});
