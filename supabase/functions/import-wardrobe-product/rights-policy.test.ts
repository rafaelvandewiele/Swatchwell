import {describe,it,expect,vi} from "vitest";
import {createReviewedRetailerAccess,reviewedRetailerAccess,responseReservesRights,pageReservesRights,type ReviewedRetailerGrant,type ReviewedRetailerScope} from "./rights-policy";
import {retailerUrl} from "./product";
import {fetchRetailerProduct,getRetailerResponse} from "./fetch-product";
import {createImportHandler} from "./handler";
import {jpegFixture} from "./image-fixtures";

const page="https://www.charlestyrwhitt.com/eu/shirt.html";
const photo="https://www.charlestyrwhitt.com/front.jpg";
const other="https://www.charlestyrwhitt.com/other.jpg";
const target=retailerUrl(page)!;
const grant=(url:string,purpose:ReviewedRetailerGrant["purpose"]):ReviewedRetailerGrant=>({
  retailer:target.retailer,url,purpose,evidenceRef:"synthetic-fixture-only",validUntil:"2030-01-01T00:00:00Z"
});
const clock=()=>Date.parse("2026-12-06T00:00:00Z");
const permit=(...grants:ReviewedRetailerGrant[])=>createReviewedRetailerAccess(grants,clock);
const html=()=>new Response('<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Blue shirt",url:page,image:[photo,other]})+'</script>',{headers:{"content-type":"text/html"}});
const jpeg=()=>new Response(jpegFixture(),{headers:{"content-type":"image/jpeg"}});
describe("source-specific rights gate",()=>{
  it("denies unreviewed retailers before making any request",async()=>{
    const mock=vi.fn<typeof fetch>();
    expect(reviewedRetailerAccess(target.retailer,target.url,"product-metadata")).toBe(false);
    await expect(fetchRetailerProduct(target,mock)).rejects.toThrow("rights_not_verified");
    await expect(getRetailerResponse(new URL(photo),target.retailer,true,AbortSignal.timeout(1000),mock)).rejects.toThrow("rights_not_verified");
    expect(mock).not.toHaveBeenCalled();
  });
  it("requires a current exact URL, purpose and evidence, and snapshots permissions",()=>{
    const records=[grant(page,"product-metadata")];
    const access=permit(...records);
    records.push(grant(photo,"wardrobe-photo"));
    expect(access(target.retailer,new URL(page),"product-metadata")).toBe(true);
    for(const url of [photo,page+"?variant=1",page+"#x",page.replace("www.",""),page.replace("https:","http:")]){
      expect(access(target.retailer,new URL(url),"product-metadata")).toBe(false);
    }
    expect(access("zeb",new URL(page),"product-metadata")).toBe(false);
    expect(access(target.retailer,new URL(page),"wardrobe-photo")).toBe(false);
    expect(access(target.retailer,new URL(photo),"wardrobe-photo")).toBe(false);
    const expired=permit({...grant(page,"product-metadata"),validUntil:"2020-01-01T00:00:00Z"});
    const revoked=permit({...grant(page,"product-metadata"),revoked:true});
    const empty=permit({...grant(page,"product-metadata"),evidenceRef:""});
    for(const invalid of [expired,revoked,empty])expect(invalid(target.retailer,new URL(page),"product-metadata")).toBe(false);
  });
  it("returns metadata only when copying a photo has not separately been authorised",async()=>{
    const mock=vi.fn<typeof fetch>().mockResolvedValueOnce(html());
    expect(await fetchRetailerProduct(target,mock,permit(grant(page,"product-metadata")))).toMatchObject({name:"Blue shirt",image:null});
    expect(mock.mock.calls.map(call=>call[0])).toEqual([page]);
  });
  it("copies only an explicitly approved exact photo",async()=>{
    const mock=vi.fn<typeof fetch>().mockResolvedValueOnce(html()).mockResolvedValueOnce(jpeg());
    expect((await fetchRetailerProduct(target,mock,permit(grant(page,"product-metadata"),grant(photo,"wardrobe-photo")))).image?.contentType).toBe("image/jpeg");
    expect(mock.mock.calls.map(call=>call[0])).toEqual([page,photo]);
  });
  it("checks redirect destinations independently even on the same host",async()=>{
    const mock=vi.fn<typeof fetch>().mockResolvedValueOnce(html()).mockResolvedValueOnce(new Response(null,{status:302,headers:{location:other}}));
    expect((await fetchRetailerProduct(target,mock,permit(grant(page,"product-metadata"),grant(photo,"wardrobe-photo")))).image).toBeNull();
    expect(mock.mock.calls.map(call=>call[0])).toEqual([page,photo]);
    const redirect=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null,{status:302,headers:{location:page+"?variant=1"}}));
    await expect(fetchRetailerProduct(target,redirect,permit(grant(page,"product-metadata")))).rejects.toThrow("rights_not_verified");
    expect(redirect).toHaveBeenCalledTimes(1);
  });
  it("honours explicit rights reservations and does not retry another image after access denial",async()=>{
    expect(responseReservesRights(new Headers({"tdm-reservation":"1"}),true)).toBe(true);
    expect(responseReservesRights(new Headers({"x-robots-tag":"googlebot: noimageai, noarchive"}),true)).toBe(true);
    expect(responseReservesRights(new Headers({"x-robots-tag":"index, follow"}),true)).toBe(false);
    for(const response of [new Response(null,{status:403}),new Response(jpegFixture(),{headers:{"content-type":"image/jpeg","tdm-reservation":"1"}})]){
      const mock=vi.fn<typeof fetch>().mockResolvedValueOnce(html()).mockResolvedValueOnce(response);
      expect((await fetchRetailerProduct(target,mock,permit(grant(page,"product-metadata"),grant(photo,"wardrobe-photo"),grant(other,"wardrobe-photo")))).image).toBeNull();
      expect(mock.mock.calls.map(call=>call[0])).toEqual([page,photo]);
    }
    const blocked=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null,{headers:{"tdm-reservation":"1"}}));
    await expect(fetchRetailerProduct(target,blocked,permit(grant(page,"product-metadata")))).rejects.toThrow("rights_not_verified");
    expect(blocked).toHaveBeenCalledTimes(1);
  });
  it("does not charge quota or accept a client-side override for unreviewed sources",async()=>{
    const auth=new Response(JSON.stringify({id:"11111111-2222-4333-8444-555555555555",email_confirmed_at:"2026-12-01T10:00:00Z"}));
    const mock=vi.fn<typeof fetch>().mockResolvedValueOnce(auth);
    const handler=createImportHandler({projectUrl:"https://example.supabase.co",anonKey:"test-anon",serviceKey:"test-service"},mock);
    const res=await handler(new Request("https://example.supabase.co/functions/v1/import-wardrobe-product",{method:"POST",headers:{authorization:"Bearer test-user-token"},body:JSON.stringify({url:page,approved:true,rights:"granted",photo:true})}));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({error:"rights_not_verified"});
    expect(mock.mock.calls.map(call=>call[0])).toEqual(["https://example.supabase.co/auth/v1/user"]);
  });
});


describe("reviewed private-import route scope",()=>{
  const scope:ReviewedRetailerScope={
    retailer:"dstrezzed",origin:"https://www.dstrezzed.com",
    pathPattern:/^\/products\/[a-z0-9-]{3,100}$/,
    purpose:"product-metadata",basis:"reviewed-facts",allowedQueryKeys:["variant"],
    evidenceRef:"synthetic-review-only",validUntil:"2030-01-01T00:00:00Z"
  };
  const page=new URL("https://www.dstrezzed.com/products/blue-shirt?variant=123");
  it("accepts only the independently reviewed route, origin, purpose and query keys",()=>{
    const access=createReviewedRetailerAccess([],clock,[scope]);
    expect(access("dstrezzed",page,"product-metadata")).toBe(true);
    expect(access("dstrezzed",page,"wardrobe-photo")).toBe(false);
    expect(access("other",page,"product-metadata")).toBe(false);
    for(const url of ["https://dstrezzed.com/products/blue-shirt","https://www.dstrezzed.com/account","https://www.dstrezzed.com/products/blue%2fshirt","https://www.dstrezzed.com/products/blue-shirt?token=secret","https://www.dstrezzed.com/products/blue-shirt?variant=1&variant=2","https://www.dstrezzed.com/products/blue-shirt#x"])
      expect(access("dstrezzed",new URL(url),"product-metadata")).toBe(false);
  });
  it("does not use a facts review to permit photo copying, expired or broad scopes",()=>{
    const photo={...scope,purpose:"wardrobe-photo" as const};
    expect(createReviewedRetailerAccess([],clock,[photo])("dstrezzed",page,"wardrobe-photo")).toBe(false);
    for(const invalid of [{...scope,revoked:true},{...scope,validUntil:"2020-01-01"},{...scope,evidenceRef:""},{...scope,pathPattern:/^.*$/},{...scope,pathPattern:/products/}]){
      expect(createReviewedRetailerAccess([],clock,[invalid])("dstrezzed",page,"product-metadata")).toBe(false);
    }
    expect(createReviewedRetailerAccess([],clock,[{...photo,basis:"reviewed-private-copy"}])("dstrezzed",page,"wardrobe-photo")).toBe(true);
  });
});


describe("HTML rights signals",()=>{
  it("stops automatic copying even when the image host itself has been reviewed",async()=>{
    expect(pageReservesRights('<meta content="noimageai, noarchive" name="ROBOTS">')).toEqual({metadata:false,photo:true});
    expect(pageReservesRights('<meta name="tdm-reservation" content="1">')).toEqual({metadata:true,photo:true});
    expect(pageReservesRights('<meta name="robots" content="index, follow">')).toEqual({metadata:false,photo:false});
    const body=await html().text();
    const denied=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response('<meta content="noimageai" name="robots">'+body,{headers:{"content-type":"text/html"}}));
    expect((await fetchRetailerProduct(target,denied,permit(grant(page,"product-metadata"),grant(photo,"wardrobe-photo")))).image).toBeNull();
    expect(denied).toHaveBeenCalledTimes(1);
    const reserved=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response('<meta name="tdm-reservation" content="1">'+body,{headers:{"content-type":"text/html"}}));
    await expect(fetchRetailerProduct(target,reserved,permit(grant(page,"product-metadata")))).rejects.toThrow("rights_not_verified");
    expect(reserved).toHaveBeenCalledTimes(1);
  });
});


it("does not fetch an approved but different product or variant after a redirect",async()=>{
  for(const changed of [page.replace("shirt.html","other.html"),page+"?variant=123"]){
    const mock=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null,{status:302,headers:{location:changed}}));
    await expect(fetchRetailerProduct(target,mock,permit(grant(page,"product-metadata"),grant(changed,"product-metadata")))).rejects.toThrow("not_a_product");
    expect(mock).toHaveBeenCalledTimes(1);
  }
});
it("respects photo restrictions exposed on the product HTML response headers",async()=>{
  const body=await html().text();
  const mock=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(body,{headers:{"content-type":"text/html","x-robots-tag":"noarchive"}}));
  expect((await fetchRetailerProduct(target,mock,permit(grant(page,"product-metadata"),grant(photo,"wardrobe-photo")))).image).toBeNull();
  expect(mock).toHaveBeenCalledTimes(1);
  expect(mock.mock.calls[0][1]).toMatchObject({credentials:"omit",referrerPolicy:"no-referrer",redirect:"manual"});
});
