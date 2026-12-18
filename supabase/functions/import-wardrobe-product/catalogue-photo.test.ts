import {describe,it,expect,vi} from "vitest";
import {catalogueArticle,cataloguePhoto,catalogueSku,cataloguePhotoLabel} from "./catalogue-photo.ts";
import {parseProduct,retailerUrl,isProductPhotoResponse} from "./product.ts";
import {fetchRetailerProduct} from "./fetch-product.ts";
import {createActiveImportHandler,userDirectedRetailerAccess} from "./handler.ts";
import {jpegFixture} from "./image-fixtures.ts";
import {isActiveImportUrl} from "../../../packages/shared/src/retailer-release.ts";

const fixtures=[
  {id:"dickies",page:"https://dickies.eu/en-be/products/hickory-long-sleeve-work-shirt-dk0a889sri21-blue",article:"DK0A889SRI2",sku:"DK0A889SRI21",wrongArticle:"DK0A88N9BLK",name:"Hickory long sleeve work shirt",category:"Shirts",photo:"https://dickies.eu/cdn/shop/files/DK0A889SRI2-1.jpg?v=1780916525&width=800",small:"https://dickies.eu/cdn/shop/files/DK0A889SRI2-1.jpg?v=1780916525&width=160",other:"https://dickies.eu/cdn/shop/files/DK0A889SRI2-2.jpg?v=1780916525&width=800"},
  {id:"sarenza",page:"https://www.sarenza.com/be/nl/lage-sneakers-mr530-wit/PCID_596890.html",article:"596890",sku:"596890",wrongArticle:"596891",name:"Lage sneakers MR530",category:"Shoes",photo:"https://cdn.sarenza.cloud/_img/productsv4/0000226179/0000226179_596890_09.jpg",small:null,other:"https://cdn.sarenza.cloud/_img/productsv4/0000226179/0000226179_596890_10.jpg"},
  {id:"brooksbrothers",page:"https://www.brooksbrothers.eu/en-nl/men/clothing/casual-shirts/regular-fit-oxford-non-iron-button-down-shirt-light-blue-1000095299US100199963.html",article:"1000095299US100199963",sku:"1000095299US_100199963",wrongArticle:"1000095299US100199964",name:"Regular Fit Oxford Non-Iron Button Down Shirt",category:"Shirts",photo:"https://www.brooksbrothers.eu/dw/image/v2/BGDG_PRD/on/demandware.static/-/Sites-42/default/dw29e6fc7a/images/zoom/1000095299US_100199963_5.jpg?sh=1548&sm=fit&sw=1125",small:"https://www.brooksbrothers.eu/dw/image/v2/BGDG_PRD/on/demandware.static/-/Sites-42/default/dw29e6fc7a/images/zoom/1000095299US_100199963_5.jpg?sh=516&sm=fit&sw=375",other:"https://www.brooksbrothers.eu/dw/image/v2/BGDG_PRD/on/demandware.static/-/Sites-42/default/dw29e6fc7a/images/zoom/1000095299US_100199963_6.jpg?sh=1548&sm=fit&sw=1125"},
  {id:"clarks",page:"https://www.clarks.com/en-be/desert-boot/26188312-p",article:"26188312",sku:"26188312",wrongArticle:"26188309",name:"Desert Boot",category:"Shoes",photo:"https://cdn.media.amplience.net/i/clarks/26188312_GW_4?fmt=auto&img404=imageNotFound&qlt=75&w=2088",small:"https://cdn.media.amplience.net/i/clarks/26188312_GW_4?fmt=auto&img404=imageNotFound&qlt=75&w=500",other:"https://cdn.media.amplience.net/i/clarks/26188312_DW_4?fmt=auto&img404=imageNotFound&qlt=75&w=2088"}
] as const;
const ld=(data:unknown)=>'<script type="application/ld+json">'+JSON.stringify(data)+'</script>';
const markup=(html:string)=>new Response(html,{headers:{"content-type":"text/html"}});
const raster=()=>new Response(jpegFixture(1200,1800),{headers:{"content-type":"image/jpeg"}});
const wrongPhoto=(row:typeof fixtures[number])=>row.photo.replace(row.id==="brooksbrothers"?"100199963":row.article,row.id==="brooksbrothers"?"100199964":row.wrongArticle);
describe("Four independent retailer article/photo contracts; synthetic responses only",()=>{
 it.each(fixtures)("$id identifies the full selected article and rejects unrelated media",row=>{
   const {id,page,article,sku,name,category,photo,small,other}=row,u=new URL(page),wrong=wrongPhoto(row);
   expect(catalogueArticle(u)).toEqual({retailer:id,article});
   expect(catalogueSku(id,sku)).toBe(article);
   expect(cataloguePhoto(new URL(photo))?.article).toBe(article);
   expect(retailerUrl(photo,id,true)?.retailer).toBe(id);
   expect(retailerUrl(photo,id)).toBeNull();
   expect(isActiveImportUrl(page)).toBe(false);
   const data={"@type":"Product",url:page,sku,name,category,image:[wrong,photo]};
   expect(parseProduct(ld(data),u)).toMatchObject({name,category,imageUrls:[photo]});
   expect(parseProduct(ld({...data,sku:row.wrongArticle}),u)).toBeNull();
   expect(parseProduct(ld({...data,url:undefined}),u)).toBeNull();
   const wrongPage=id==="dickies"?page.replace("dk0a889sri2","dk0a88n9blk"):page.replace(article,row.wrongArticle);
   expect(parseProduct(ld({...data,url:wrongPage}),u)).toBeNull();
   expect(parseProduct(ld({...data,offers:{url:wrongPage}}),u)).toBeNull();
   expect(parseProduct(ld({...data,image:[wrong]})+'<img src="'+photo+'">',u)?.imageUrls).toEqual([]);
   expect(isProductPhotoResponse(new URL(photo),u,new URL(photo))).toBe(true);
   expect(isProductPhotoResponse(new URL(wrong),u,new URL(photo))).toBe(false);
   expect(isProductPhotoResponse(new URL(other),u,new URL(photo))).toBe(false);
   if(small){
    expect(parseProduct(ld({...data,image:small}),u)?.imageUrls).toEqual([]);
    expect(parseProduct(ld({...data,image:small})+'<img src="'+photo+'">',u)?.imageUrls).toEqual([photo]);
    expect(isProductPhotoResponse(new URL(small),u,new URL(photo))).toBe(false);
   }
   expect(retailerUrl(photo+(photo.includes("?")?"&":"?")+"token=secret",id,true)).toBeNull();
 });
 it.each(fixtures)("$id validates the controlled transport; never fetches a wrong redirect",async row=>{
  const {id,page,sku,name,category,photo}=row,target=retailerUrl(page,id)!;
  const html=ld({"@type":"Product",url:page,sku,name,category,image:photo});
  const get=vi.fn<typeof fetch>().mockResolvedValueOnce(markup(html)).mockResolvedValueOnce(raster());
  expect(await fetchRetailerProduct(target,get,userDirectedRetailerAccess)).toMatchObject({name,category,photoStatus:"imported",photoDimensions:{width:1200,height:1800}});
  expect(get.mock.calls.map(call=>String(call[0]))).toEqual([page,photo]);
  const redirect=vi.fn<typeof fetch>().mockResolvedValueOnce(markup(html)).mockResolvedValueOnce(new Response(null,{status:302,headers:{location:wrongPhoto(row)}}));
  expect(await fetchRetailerProduct(target,redirect,userDirectedRetailerAccess)).toMatchObject({photoStatus:"quality_rejected",image:null});
  expect(redirect.mock.calls.map(call=>String(call[0]))).toEqual([page,photo]);
  const denied=vi.fn<typeof fetch>().mockResolvedValueOnce(markup(html)).mockResolvedValueOnce(new Response(null,{status:403}));
  expect(await fetchRetailerProduct(target,denied,userDirectedRetailerAccess)).toMatchObject({photoStatus:"restricted",image:null});
  expect(denied).toHaveBeenCalledTimes(2);
  const projectUrl="https://fixture.supabase.co";
  const auth=vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({id:"11111111-2222-4333-8444-555555555555",email_confirmed_at:"2026-01-01T00:00:00Z"}));
  const handler=createActiveImportHandler({projectUrl,anonKey:"fixture",serviceKey:"fixture"},auth);
  const response=await handler(new Request(projectUrl+"/import",{method:"POST",headers:{Authorization:"Bearer fixture"},body:JSON.stringify({url:page,purpose:"private-wardrobe-v1",privateUse:true,includePhoto:true})}));
  expect(await response.json()).toEqual({error:"unsupported_retailer"});
  expect(auth.mock.calls.map(call=>String(call[0]))).toEqual([projectUrl+"/auth/v1/user"]);
 });
});
it("Dickies official Belgian site is separate from categories, old domains and opaque version changes",()=>{
 const page="https://dickies.eu/en-be/products/247-garment-dye-work-shirt-dk0a88n9blk1-black";
 expect(catalogueArticle(new URL(page))?.article).toBe("DK0A88N9BLK");
 expect(retailerUrl(page)?.retailer).toBe("dickies");
 expect(catalogueArticle(new URL("https://dickies.eu/en-be/collections/men-shirts"))).toBeNull();
 const {photo}=fixtures[0],u=new URL(fixtures[0].page);
 expect(isProductPhotoResponse(new URL(photo.replace("1780916525","1780916526")),u,new URL(photo))).toBe(false);
 expect(retailerUrl(photo+"&crop=center","dickies",true)).toBeNull();
});
it("shared Amplience tenants and historic view labels remain distinct",()=>{
 const {photo,page}=fixtures[3],asset=cataloguePhoto(new URL(photo))!;
 expect(cataloguePhotoLabel(asset,new URL(page))).toBe("product only front view");
 expect(retailerUrl(photo,"primark",true)).toBeNull();
 expect(retailerUrl(photo,"carharttwip",true)).toBeNull();
 expect(retailerUrl("https://cdn.media.amplience.net/i/primark/991183046804_05","clarks",true)).toBeNull();
 expect(cataloguePhotoLabel({...asset,article:"26188309"},new URL(page))).toBe("");
});
