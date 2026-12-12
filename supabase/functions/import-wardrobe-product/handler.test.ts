import { jpegFixture } from "./image-fixtures";
import { describe, expect, it, vi } from "vitest";
import { createUserDirectedImportHandler as createImportHandler, userDirectedRetailerAccess } from "./handler";

const projectUrl = "https://example.supabase.co";
const userId = "11111111-2222-4333-8444-555555555555";
const url = "https://www.charlestyrwhitt.com/eu/shirt.html";
const config = { projectUrl, anonKey: "test-anon", serviceKey: "test-service-role" };
const auth = (overrides = {}) => new Response(JSON.stringify({ id: userId, email_confirmed_at: "2026-12-01T10:00:00Z", ...overrides }));
const quota = (value: boolean) => new Response(JSON.stringify(value));
const html = () => new Response('<script type="application/ld+json">' + JSON.stringify({
  "@type": "Product", name: "Blue striped shirt", color: "Light blue / white", brand: "Example", image: "/front.jpg",
}) + "</script>", { headers: { "content-type": "text/html" } });
const photo = () => new Response(jpegFixture(), { headers: { "content-type": "image/jpeg" } });
function request(body: unknown = { url, purpose:"private-wardrobe-v1",privateUse:true,includePhoto:true }, authorization = "Bearer test-user-token", method = "POST", origin = "https://swatchwell.veyca.dev") {
  return new Request("https://example.supabase.co/functions/v1/import-wardrobe-product", {
    method,
    headers: { Authorization: authorization, Origin: origin, "Content-Type": "application/json" },
    body: method === "POST" ? JSON.stringify(body) : undefined,
  });
}
describe("wardrobe product import HTTP handler", () => {
  it("authenticates, reserves quota and returns editable product metadata and a photo", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(auth()).mockResolvedValueOnce(quota(true)).mockResolvedValueOnce(html()).mockResolvedValueOnce(photo());
    const response = await createImportHandler(config, fetcher)(request());
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("access-control-allow-origin")).toBe("https://swatchwell.veyca.dev");
    expect(await response.json()).toMatchObject({
      name: "Blue striped shirt", brand: "Example", colors: ["#A9C9E9","#FFFFFF"], category: "Shirts",
      pattern: "striped", sourceUrl: url, image: { contentType: "image/jpeg", base64: Buffer.from(jpegFixture()).toString("base64") },
    });
    expect(fetcher.mock.calls.map(call => call[0])).toEqual([projectUrl+"/auth/v1/user",projectUrl+"/rest/v1/rpc/reserve_wardrobe_import",url,"https://www.charlestyrwhitt.com/front.jpg"]);
    expect(new Headers(fetcher.mock.calls[0][1]?.headers).get("authorization")).toBe("Bearer test-user-token");
    expect(new Headers(fetcher.mock.calls[1][1]?.headers).get("authorization")).toBe("Bearer test-service-role");
    expect(JSON.parse(String(fetcher.mock.calls[1][1]?.body))).toEqual({ p_user_id: userId });
    for (const [,init] of fetcher.mock.calls.slice(2)) {
      expect(new Headers(init?.headers).get("authorization")).toBeNull();
      expect(new Headers(init?.headers).get("apikey")).toBeNull();
    }
  });
  it("requires explicit private intent before quota and sends no photo requests in facts-only mode",async()=>{
    const fetcher=vi.fn<typeof fetch>().mockResolvedValueOnce(auth()).mockResolvedValueOnce(auth()).mockResolvedValueOnce(quota(true)).mockResolvedValueOnce(html());
    const handler=createImportHandler(config,fetcher);
    let response=await handler(request({url,privateUse:true}));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({error:"private_use_required"});
    expect(fetcher).toHaveBeenCalledTimes(1);
    response=await handler(request({url:url+"?utm_source=tracking&fbclid=secret",purpose:"private-wardrobe-v1",privateUse:true,includePhoto:false}));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({sourceUrl:url,image:null,photoStatus:"not_requested"});
    expect(fetcher.mock.calls.map(call=>call[0])).toEqual([projectUrl+"/auth/v1/user",projectUrl+"/auth/v1/user",projectUrl+"/rest/v1/rpc/reserve_wardrobe_import",url]);
  });
  it("blocks missing, invalid, unverified or anonymous identities before accessing external pages", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const handler = createImportHandler(config, fetcher);
    expect((await handler(request({url},""))).status).toBe(401);
    expect(fetcher).not.toHaveBeenCalled();
    for (const result of [new Response("",{status:401}),auth({email_confirmed_at:null}),auth({is_anonymous:true}),auth({id:"not-a-uuid"})]) {
      fetcher.mockResolvedValueOnce(result);
      expect((await handler(request())).status).toBe(401);
    }
    expect(fetcher).toHaveBeenCalledTimes(4);
  });
  it("rejects malformed or unsupported links before charging daily quota", async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => auth());
    const handler = createImportHandler(config, fetcher);
    expect((await handler(request({url:""}))).status).toBe(400);
    expect((await handler(request({url:"https://127.0.0.1/"}))).status).toBe(400);
    expect((await handler(request({url:url+"?colour_code=123",purpose:"private-wardrobe-v1",privateUse:true}))).status).toBe(400);
    expect((await handler(request({url:url+"?token=secret",purpose:"private-wardrobe-v1",privateUse:true}))).status).toBe(400);
    expect((await handler(request({url:"https://www.charlestyrwhitt.com/"+ "a".repeat(4096)}))).status).toBe(400);
    expect(fetcher.mock.calls.every(call => call[0]===projectUrl+"/auth/v1/user")).toBe(true);
  });
  it("fails closed when the global reservation fails or the daily limit is reached", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(auth()).mockResolvedValueOnce(quota(false)).mockResolvedValueOnce(auth()).mockResolvedValueOnce(new Response("", {status:503}));
    const handler = createImportHandler(config, fetcher);
    let response = await handler(request());
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({error:"daily_limit"});
    response = await handler(request());
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({error:"import_unavailable"});
    expect(fetcher).toHaveBeenCalledTimes(4);
  });
  it("handles preflight and retailer unavailability without exposing credentials or raw HTML", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(auth()).mockResolvedValueOnce(quota(true)).mockResolvedValueOnce(new Response("private response", {status:403}));
    const handler = createImportHandler(config, fetcher);
    for (const origin of ["https://swatchwell.app","https://swatchwell.veyca.dev"]) {
      const preflight = await handler(request(undefined, "", "OPTIONS", origin));
      expect(preflight.status).toBe(204);
      expect(preflight.headers.get("access-control-allow-origin")).toBe(origin);
    }
    const foreign = await handler(request(undefined, "", "OPTIONS", "https://swatchwell.app.attacker.invalid"));
    expect(foreign.headers.get("access-control-allow-origin")).not.toBe("https://swatchwell.app.attacker.invalid");
    expect(fetcher).not.toHaveBeenCalled();
    const response = await handler(request());
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({error:"retailer_unavailable",reason:"access_denied"});
  });
});


describe("ASICS upstream incident",()=>{
  it.each([[401,"access_denied"],[403,"access_denied"],[451,"access_denied"],[429,"upstream_rate_limited"]] as const)("returns a bounded legacy-compatible result for upstream %i without alternate fetches",async(status,reason)=>{
    const asics="https://www.asics.com/be/nl-be/gel-1130/p/1203A609-115.html";
    const fetcher=vi.fn<typeof fetch>().mockResolvedValueOnce(auth()).mockResolvedValueOnce(quota(true)).mockResolvedValueOnce(new Response("private upstream body",{status}));
    const response=await createImportHandler(config,fetcher)(request({url:asics,purpose:"private-wardrobe-v1",privateUse:true,includePhoto:true}));
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({error:"retailer_unavailable",reason});
    expect(fetcher.mock.calls.map(call=>call[0])).toEqual([projectUrl+"/auth/v1/user",projectUrl+"/rest/v1/rpc/reserve_wardrobe_import",asics]);
  });
  it("does not mislabel a temporary upstream server error as an access denial",async()=>{
    const fetcher=vi.fn<typeof fetch>().mockResolvedValueOnce(auth()).mockResolvedValueOnce(quota(true)).mockResolvedValueOnce(new Response("private body",{status:503}));
    const response=await createImportHandler(config,fetcher)(request());
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({error:"retailer_unavailable"});
  });
});

describe("production user-directed import access",()=>{
  it("permits known product hosts and their configured photo hosts, not an arbitrary proxy",()=>{
    expect(userDirectedRetailerAccess("dstrezzed",new URL("https://www.dstrezzed.com/products/blue-shirt"),"product-metadata")).toBe(true);
    expect(userDirectedRetailerAccess("dstrezzed",new URL("https://cdn.shopify.com/s/files/photo.jpg"),"wardrobe-photo")).toBe(true);
    expect(userDirectedRetailerAccess("dstrezzed",new URL("https://cdn.shopify.com/s/files/photo.jpg"),"product-metadata")).toBe(false);
    for(const value of ["https://www.dstrezzed.com.attacker.invalid/a","https://127.0.0.1/a","http://www.dstrezzed.com/a","https://user:pass@www.dstrezzed.com/a","https://www.dstrezzed.com:444/a","https://www.dstrezzed.com/a#other","https://www.charlestyrwhitt.com/eu/shirt.html"])
      expect(userDirectedRetailerAccess("dstrezzed",new URL(value),"product-metadata")).toBe(false);
  });
  it("preserves explicit page and image access restrictions",async()=>{
    const restricted=vi.fn<typeof fetch>().mockResolvedValueOnce(auth()).mockResolvedValueOnce(quota(true)).mockResolvedValueOnce(new Response(null,{headers:{"tdm-reservation":"1"}}));
    const denied=await createImportHandler(config,restricted)(request());
    expect(denied.status).toBe(403);
    expect(await denied.json()).toEqual({error:"rights_not_verified"});
    expect(restricted).toHaveBeenCalledTimes(3);
    const photoDenied=vi.fn<typeof fetch>().mockResolvedValueOnce(auth()).mockResolvedValueOnce(quota(true)).mockResolvedValueOnce(html()).mockResolvedValueOnce(new Response(null,{status:403}));
    const partial=await createImportHandler(config,photoDenied)(request());
    expect(partial.status).toBe(200);
    expect(await partial.json()).toMatchObject({name:"Blue striped shirt",image:null,photoStatus:"restricted"});
    expect(photoDenied).toHaveBeenCalledTimes(4);
  });
});
