import {describe,it,expect,vi} from "vitest";
import {parseProduct,retailerUrl,isProductPhotoResponse} from "./product.ts";
import {fetchRetailerProduct} from "./fetch-product.ts";
import {createActiveImportHandler,userDirectedRetailerAccess} from "./handler.ts";
import {jpegFixture} from "./image-fixtures.ts";
import {denimPrimarkPublishedAsset,denimPrimarkPhotoLabel} from "./denim-primark-photo.ts";
import {productLinkRelation,normalizePrivateImportRequestUrl as edgeNormalize} from "./product-evidence.ts";
import {isActiveImportUrl,sameProductSourceUrl,normalizePrivateImportRequestUrl,suggestProductFromLink} from "../../../packages/shared/src/index.ts";
const fixtures=[
  {id:"lee",page:"https://eu.lee.com/be-nl/shop/heren/stijlen/daren-regular-straight/daren-regular-straight-medium-stretch-jean-in-rinse-112118455.html",sku:"112118455",wrongSku:"112118456",name:"Daren Regular Straight Jeans",category:"Trousers",photo:"https://imageseu.lee.com/is/image/EULee/112118455_1?%24PDP24-XXLARGE%24=&fit=crop"},
  {id:"wrangler",page:"https://eu.wrangler.com/be-nl/shop/jeans/heren-jeans-per-stijl/texas-regular-straight/texas-straight-high-stretch-jean-in-texas-sky-112386860.html",sku:"112386860",wrongSku:"112370854",name:"Texas Straight Jeans",category:"Trousers",photo:"https://imageseu.wrangler.com/is/image/EUWrangler/112386860_1?%24PDP24-XXLARGE%24=&fit=crop"},
  {id:"primark",page:"https://www.primark.com/nl-be/p/oxford-overhemd-van-puur-katoen-met-regular-fit-zwart-991183046804",sku:"991183046804",wrongSku:"991183046002",name:"Oxford Shirt",category:"Shirts",photo:"https://cdn.media.amplience.net/i/primark/991183046804_05"}
] as const;
const ld=(data:unknown)=>'<script type="application/ld+json">'+JSON.stringify(data)+'</script>';
const markup=(html:string)=>new Response(html,{headers:{"content-type":"text/html"}});
const raster=()=>new Response(jpegFixture(1200,1800),{headers:{"content-type":"image/jpeg"}});
describe("Lee, Wrangler and Primark exact article and media contracts (synthetic transport)",()=>{
 it.each(fixtures)("$id rejects wrong article, photo and unanchored gallery",({id,page,sku,wrongSku,name,category,photo})=>{
   const u=new URL(page),wrong=photo.replace(sku,wrongSku),wrongPage=page.replace(sku,wrongSku);
   const data={"@type":"Product",url:page,sku,name,category,color:"Blue",image:[wrong,{url:photo,caption:"Product front view"}]};
   expect(isActiveImportUrl(page)).toBe(false);
   expect(retailerUrl(photo,id,true)?.retailer).toBe(id);
   expect(parseProduct(ld(data),u)).toMatchObject({name,category,imageUrls:[photo]});
   expect(parseProduct(ld({...data,sku:wrongSku}),u)).toBeNull();
   expect(parseProduct(ld({...data,url:wrongPage}),u)).toBeNull();
   expect(parseProduct(ld({...data,offers:{url:wrongPage}}),u)).toBeNull();
   expect(parseProduct(ld({...data,url:undefined}),u)).toBeNull();
   expect(parseProduct(ld(data),new URL(page+"?color=red"))).toBeNull();
   expect(parseProduct(ld({...data,image:[wrong]})+'<img src="'+photo+'">',u)?.imageUrls).toEqual([]);
   expect(isProductPhotoResponse(new URL(photo),u,new URL(photo))).toBe(true);
   expect(isProductPhotoResponse(new URL(wrong),u,new URL(photo))).toBe(false);
   expect(isProductPhotoResponse(new URL(photo.replace(/_(?:1|05)(?=\?|$)/,"_02")),u,new URL(photo))).toBe(false);
   expect(retailerUrl(photo,id==="lee"?"wrangler":"lee",true)).toBeNull();
 });
 it.each(fixtures)("$id controlled handler stops on refusal and remains paused in production",async({id,page,sku,name,category,photo})=>{
   const target=retailerUrl(page,id)!;
   const html=ld({"@type":"Product",url:page,sku,name,category,image:photo});
   const ok=vi.fn<typeof fetch>().mockResolvedValueOnce(markup(html)).mockResolvedValueOnce(raster());
   expect(await fetchRetailerProduct(target,ok,userDirectedRetailerAccess)).toMatchObject({name,category,photoStatus:"imported",photoDimensions:{width:1200,height:1800}});
   expect(ok.mock.calls.map(call=>String(call[0]))).toEqual([page,photo]);
   const refused=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null,{status:403}));
   await expect(fetchRetailerProduct(target,refused,userDirectedRetailerAccess)).rejects.toMatchObject({status:403});
   expect(refused.mock.calls.map(call=>String(call[0]))).toEqual([page]);
   const denied=vi.fn<typeof fetch>().mockResolvedValueOnce(markup(html)).mockResolvedValueOnce(new Response(null,{status:403}));
   expect(await fetchRetailerProduct(target,denied,userDirectedRetailerAccess)).toMatchObject({photoStatus:"restricted",image:null});
   expect(denied.mock.calls.map(call=>String(call[0]))).toEqual([page,photo]);
   const projectUrl="https://fixture.supabase.co";
   const fetcher=vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({id:"11111111-2222-4333-8444-555555555555",email_confirmed_at:"2026-01-01T00:00:00Z"}));
   const handler=createActiveImportHandler({projectUrl,anonKey:"fixture",serviceKey:"fixture"},fetcher);
   const response=await handler(new Request(projectUrl+"/import",{method:"POST",headers:{Authorization:"Bearer fixture"},body:JSON.stringify({url:page,purpose:"private-wardrobe-v1",privateUse:true,includePhoto:true})}));
   expect(await response.json()).toEqual({error:"unsupported_retailer"});
   expect(fetcher.mock.calls.map(call=>String(call[0]))).toEqual([projectUrl+"/auth/v1/user"]);
 });
});
describe("Scoped exact denim navigation",()=>{
 const urls=[
  fixtures[0].page,
  fixtures[1].page,
  "https://eu.lee.com/be-nl/shop/heren/stijlen/daren-regular-straight/daren-regular-straight-medium-stretch-jean-in-skyfall-112377696.html",
  "https://eu.wrangler.com/be-nl/shop/outlet/heren/texas-straight-medium-stretch-jean-in-midnight-shadow-112356794.html"
 ];
 it.each(urls)("preserves exact article and removes only documented merchandising navigation: %s",page=>{
  const u=new URL(page);
  for(const key of ["c010203","c030200","slot"]){
    const withNav=page+"?merchCategory="+key;
    expect(normalizePrivateImportRequestUrl(withNav)).toBe(page);
    expect(edgeNormalize(withNav)).toBe(page);
    expect(productLinkRelation([withNav],u)).toBe("exact");
    expect(suggestProductFromLink(withNav)).toMatchObject({sourceUrl:page,category:"Trousers"});
  }
  for(const query of ["merchCategory=secret","merchCategory=slot&merchCategory=slot","MerchCategory=slot"]){
    expect(normalizePrivateImportRequestUrl(page+"?"+query)).toBeNull();
    expect(edgeNormalize(page+"?"+query)).toBeNull();
    expect(productLinkRelation([page+"?"+query],u)).not.toBe("exact");
  }
  const id=page.match(/\d{9}\.html$/)![0],different=page.replace(id,"999999999.html");
  expect(sameProductSourceUrl(page,different)).toBe(false);
  expect(productLinkRelation([different],u)).not.toBe("exact");
  expect(sameProductSourceUrl(page,page.replace("be-nl","be-fr"))).toBe(false);
  expect(sameProductSourceUrl(page,page.replace(u.hostname,u.hostname==="eu.lee.com"?"eu.wrangler.com":"eu.lee.com"))).toBe(false);
  const alias=page.replace(/\/shop\/(?:[a-z0-9-]+\/)+/,"/shop/outlet/heren/");
  expect(sameProductSourceUrl(page,alias)).toBe(true);
  expect(productLinkRelation([alias],u)).toBe("exact");
 });
 it("does not extend merchandising navigation to Primark, categories or other domains",()=>{
  for(const page of [fixtures[2].page,"https://eu.lee.com/be-nl/shop/jeans-c030000",fixtures[0].page.replace("eu.lee.com","example.org")]){
   expect(normalizePrivateImportRequestUrl(page+"?merchCategory=slot")).toBeNull();
   expect(edgeNormalize(page+"?merchCategory=slot")).toBeNull();
  }
 });
});
it("denim large preset is not interchangeable with thumbnails or foreign tenants",()=>{
 for(const item of fixtures.slice(0,2)){
   const a=denimPrimarkPublishedAsset(new URL(item.photo))!;
   expect(a.article).toBe(item.sku);
   for(const bad of [item.photo.replace("XXLARGE","SMALL"),item.photo+"&fit=crop",item.photo.replace("fit=crop","fit=stretch"),item.photo.replace(/EU(?:Lee|Wrangler)/,item.id==="lee"?"EUWrangler":"EULee")]){
     expect(denimPrimarkPublishedAsset(new URL(bad))).toBeNull();
     expect(retailerUrl(bad,item.id,true)).toBeNull();
   }
   expect(denimPrimarkPublishedAsset(new URL(item.photo.replace("?%24PDP24-XXLARGE%24=&fit=crop","?fit=crop&$PDP24-XXLARGE$")))?.key).toBe(a.key);
 }
});
it("Primark uses only the exact Amplience tenant and historically inspected view",()=>{
 const {page,photo}=fixtures[2],asset=denimPrimarkPublishedAsset(new URL(photo))!;
 expect(denimPrimarkPhotoLabel(asset,new URL(page))).toBe("product only front view");
 expect(denimPrimarkPhotoLabel({...asset,view:"06"},new URL(page))).toBe("");
 expect(retailerUrl(photo.replace("/primark/","/carhartt_wip/"),"primark",true)).toBeNull();
 expect(retailerUrl(photo+"?w=1200","primark",true)).toBeNull();
 expect(sameProductSourceUrl(page,page.replace("nl-be","fr-be"))).toBe(false);
});
