import {describe,it,expect,vi,beforeEach,afterEach} from "vitest";
import {robotsAllows,IMPORT_AGENT} from "./robots-policy.ts";
import {reviewedRetailerAccess} from "./rights-policy.ts";
import {retailerUrl} from "./product.ts";
import {fetchRetailerProduct} from "./fetch-product.ts";
const url="https://www.dstrezzed.com/products/blue-shirt?variant=123";
const target=retailerUrl(url)!;
const robots=(body:string)=>new Response(body,{headers:{"content-type":"text/plain; charset=utf-8"}});
const html=()=>new Response('<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Blue shirt",url,brand:"Dstrezzed",color:"Blue",image:"https://cdn.shopify.com/s/files/example.jpg"})+'</script>',{headers:{"content-type":"text/html"}});
describe("bounded facts-only pilot",()=>{
  beforeEach(()=>{vi.spyOn(Date,"now").mockReturnValue(Date.parse("2026-12-07T12:00:00Z"));});
  afterEach(()=>{vi.restoreAllMocks();});
  it("uses explicit robots rules, including query strings and wildcard end anchors",()=>{
    expect(robotsAllows("User-agent: *\nDisallow: /account\nDisallow: /products/*?variant=999$","/products/shirt?variant=123")).toBe(true);
    expect(robotsAllows("User-agent: *\nDisallow: /products/*?variant=999$","/products/shirt?variant=999")).toBe(false);
    expect(robotsAllows("User-agent: *\nDisallow: /products/\nAllow: /products/shirt$","/products/shirt")).toBe(true);
    expect(robotsAllows("User-agent: *\nDisallow: /products/\nAllow: /products/shirt$","/products/shirt-other")).toBe(false);
    expect(robotsAllows("User-agent: *\nDisallow: /\nUser-agent: SwatchwellProductImport\nDisallow: /products/","/products/shirt")).toBe(false);
    expect(robotsAllows("User-agent: *\nDisallow: /collections/*%2B*\nDisallow: /products/%73hirt$","/products/shirt")).toBe(false);
    expect(robotsAllows("User-agent: *\nDisallow: /collections/*%2B*\nDisallow: /products/%73hirt$","/products/blue-shirt")).toBe(true);
    for(const value of ["","<html>not robots</html>","User-agent: Other\nAllow: /","User-agent: *\nCrawl-delay: 10\nAllow: /","User-agent: *\nDisallow: /products/%xx","User-agent: *\nDisallow: /","User-agent: *\nAllow: /\nDisallow: /"])
      expect(robotsAllows(value,"/products/shirt")).toBe(false);
  });
  it("limits the production pilot to exact factual routes and never grants image rights",()=>{
    expect(reviewedRetailerAccess("dstrezzed",new URL(url),"product-metadata")).toBe(true);
    for(const value of [url.replace("www.",""),url.replace("blue-shirt","blue-shirt.js"),url.replace("variant=123","variant=abc"),url+"&token=x","https://www.dstrezzed.com/account"])
      expect(reviewedRetailerAccess("dstrezzed",new URL(value),"product-metadata")).toBe(false);
    expect(reviewedRetailerAccess("dstrezzed",new URL(url),"wardrobe-photo")).toBe(false);
    expect(reviewedRetailerAccess("dstrezzed",new URL("https://cdn.shopify.com/s/files/example.jpg"),"wardrobe-photo")).toBe(false);
    vi.spyOn(Date,"now").mockReturnValue(Date.parse("2027-01-07T00:00:00Z"));
    expect(reviewedRetailerAccess("dstrezzed",new URL(url),"product-metadata")).toBe(false);
  });
  it("checks robots before reading the product and never fetches a photo or optional API",async()=>{
    const request=vi.fn<typeof fetch>().mockResolvedValueOnce(robots("User-agent: *\nAllow: /products/")).mockResolvedValueOnce(html());
    expect(await fetchRetailerProduct(target,request)).toMatchObject({name:"Blue shirt",brand:"Dstrezzed",image:null,sourceUrl:url});
    expect(request.mock.calls.map(x=>x[0])).toEqual(["https://www.dstrezzed.com/robots.txt",url]);
    for(const [,init] of request.mock.calls){
      const h=new Headers(init?.headers);expect(h.get("user-agent")).toBe(IMPORT_AGENT);expect(h.get("authorization")).toBeNull();
      expect(init).toMatchObject({credentials:"omit",redirect:"manual",referrerPolicy:"no-referrer"});
    }
  });
  it("fails closed when the current robots policy is unavailable or prohibits access",async()=>{
    for(const response of [robots("User-agent: *\nDisallow: /products/"),new Response(null,{status:403}),new Response(null,{status:302,headers:{location:"https://other.invalid/robots.txt"}}),new Response("<html>",{headers:{"content-type":"text/html"}})]){
      const request=vi.fn<typeof fetch>().mockResolvedValueOnce(response);
      await expect(fetchRetailerProduct(target,request)).rejects.toThrow("rights_not_verified");
      expect(request.mock.calls.map(x=>x[0])).toEqual(["https://www.dstrezzed.com/robots.txt"]);
    }
  });
});
