import {describe,it,expect,vi} from "vitest";
import {parseProduct,retailerUrl,isProductPhotoResponse} from "./product.ts";
import {fetchRetailerProduct} from "./fetch-product.ts";
import {userDirectedRetailerAccess,createActiveImportHandler} from "./handler.ts";
import {jpegFixture} from "./image-fixtures.ts";
const footPage="https://www.footlocker.be/nl/product/nike-air-max-tuned-1-heren-schoenen/314206535404.html",footAlias="https://www.footlocker.be/nl/product/~/314206535404.html";
const onlyPage="https://www.only.com/nl-be/product/15401078_127_1378573/regular-fit-overhemd-kraag-verlaagde-schoudernaden-overhemd";
const conversePage="https://www.converse.com/fr/shop/p/chuck-taylor-all-star-classic-unisexe/M7652C_120.html";
const foot="https://assets.footlocker.com/is/image/FLDM/314206535404_01?bfc=on&fmt=webp-alpha&wid=1600&hei=1600",only="https://images.only.com/15401078/5310018/002/only-onllaxyl-sstringdetailshirtwvnex-grijs.jpg?bg-color=%23f5f5f5&format=auto&key=productTile_mainImage-DESKTOP&metadata=c2p&quality=90&v=7e9b4073497c3d59a59d5c95a63422b8&width=700",converse="https://www.converse.com/dw/image/v2/BJJF_PRD/on/demandware.static/-/Sites-cnv-master-catalog-we/default/dw0e0d9210/images/a_107/M7652C_A_107X1.jpg?strip=false&sw=964";
const ld=(data:unknown)=>'<script type="application/ld+json">'+JSON.stringify(data)+'</script>';
const markup=(html:string)=>new Response(html,{headers:{"content-type":"text/html"}});
const image=(w=1200,h=1800)=>new Response(jpegFixture(w,h),{headers:{"content-type":"image/jpeg"}});
const thumb=only.replace("mainImage","slideShowThumbnail").replace("quality=90","quality=80").replace("width=700","width=160");

describe("Foot Locker exact published gallery",()=>{
 it("selects only published eligible views for the full selected article",()=>{
  const data={"@type":"Product",url:footAlias,sku:"314206535404",name:"Nike Air Max Tuned 1 shoes",image:[foot.replaceAll("1600","500"),foot]};
  expect(parseProduct(ld(data),new URL(footPage))?.imageUrls).toEqual([foot]);
  expect(parseProduct(ld({...data,sku:"314206535405"}),new URL(footPage))).toBeNull();
  expect(parseProduct(ld({...data,url:footAlias.replace("/nl/","/fr/")}),new URL(footPage))).toBeNull();
  expect(parseProduct(ld({...data,image:[foot.replace("314206535404","314206535405")]}),new URL(footPage))?.imageUrls).toEqual([]);
  expect(isProductPhotoResponse(new URL(foot.replaceAll("1600","1200")),new URL(footPage),new URL(foot))).toBe(true);
  for(const url of [foot.replaceAll("1600","500"),foot.replace("hei=1600","hei=1200"),foot.replace("_01","_02"),foot+"&layer=1",foot+"&wid=1200",foot.replace("314206535404","314206535405")]){
   expect(isProductPhotoResponse(new URL(url),new URL(footPage),new URL(foot))).toBe(false);
  }
  expect(retailerUrl(foot,"footlocker",true)?.retailer).toBe("footlocker");
  expect(retailerUrl(foot,"footlocker")).toBeNull();
  expect(retailerUrl(foot.replace("/FLDM/","/unrelated/"),"footlocker",true)).toBeNull();
 });
 it("accepts an explicitly published original but never invents it",()=>{
  const original=foot.split("&wid=")[0]+"&scl=1";
  const data={"@type":"Product",url:footPage,name:"Nike Air Max Tuned 1 shoes",image:[original,foot]};
  expect(parseProduct(ld(data),new URL(footPage))?.imageUrls).toEqual([original,foot]);
  expect(parseProduct(ld({...data,image:[foot]}),new URL(footPage))?.imageUrls).toEqual([foot]);
 });
});
describe("ONLY exact page and anchored opaque colour family",()=>{
 it("finds a larger published image only for the same anchored view and version",()=>{
  const data={"@type":"Product",url:onlyPage,sku:"15401078",name:"ONLLAXY Overhemd",color:"Feather Gray",image:[thumb]};
  const gallery='<img src="'+only+'"><img src="'+only.replace("/5310018/","/5310019/")+'"><img src="'+only.replace("7e9b4073497c3d59a59d5c95a63422b8","f433cc6da132ca1a12c38c6e58208eef")+'">';
  expect(parseProduct(ld(data)+gallery,new URL(onlyPage))?.imageUrls).toEqual([only]);
  expect(parseProduct(ld({...data,sku:"15401079"})+gallery,new URL(onlyPage))).toBeNull();
  expect(parseProduct(ld({...data,url:onlyPage.replace("_127_","_128_")})+gallery,new URL(onlyPage))).toBeNull();
  expect(parseProduct(ld({...data,image:[thumb,only.replace("/5310018/","/5310019/")]})+gallery,new URL(onlyPage))?.imageUrls).toEqual([]);
  expect(parseProduct(ld({...data,url:undefined})+gallery,new URL(onlyPage))).toBeNull();
  expect(parseProduct(ld({...data,image:[]})+gallery,new URL(onlyPage))?.imageUrls).toEqual([]);
  for(const bad of [thumb,only.replace("/5310018/","/5310019/"),only.replace("/002/","/009/"),only+"&layer=1",only+"&width=1200"]){
   expect(isProductPhotoResponse(new URL(bad),new URL(onlyPage),new URL(only))).toBe(false);
  }
  expect(retailerUrl(only,"veromoda",true)).toBeNull();
 });
 it("does not infer the ONLY brand merely from the seller",()=>{
  const page="https://www.only.com/nl-be/product/22023693_2161/regular-fit-overhemd-kraag-overhemd";
  expect(parseProduct(ld({"@type":"Product",name:"ONSREMY Overhemd",url:page,sku:"22023693"}),new URL(page))?.brand).toBe("");
  expect(parseProduct(ld({"@type":"Product",name:"ONSREMY Overhemd",url:page,sku:"22023693",brand:"ONLY & SONS"}),new URL(page))?.brand).toBe("ONLY & SONS");
 });
});
describe("Converse documented M7652C_120 selected article",()=>{
 it("keeps the complete article, exact cache path and view",()=>{
  const data={"@type":"Product",url:conversePage,sku:"M7652C",name:"Chuck Taylor All Star Classic",category:"Shoes",image:converse};
  expect(parseProduct(ld(data),new URL(conversePage))).toMatchObject({category:"Shoes",imageUrls:[converse]});
  expect(parseProduct(ld({...data,url:conversePage.replace("_120","_070")}),new URL(conversePage))).toBeNull();
  expect(parseProduct(ld({...data,image:converse.replaceAll("M7652C","M9166")}),new URL(conversePage))?.imageUrls).toEqual([]);
  expect(isProductPhotoResponse(new URL(converse.replace("sw=964","sw=1200")),new URL(conversePage),new URL(converse))).toBe(true);
  for(const other of [converse.replace("dw0e0d9210","dw1e0d9210"),converse.replaceAll("107","08"),converse.replace("sw=964","sw=100"),converse+"&layer=1"]){
   expect(isProductPhotoResponse(new URL(other),new URL(conversePage),new URL(converse))).toBe(false);
  }
 });
});
describe("Independent controlled fetch flows",()=>{
 const rows=[
  ["footlocker",footPage,"Nike Air Max Tuned 1 shoes","Shoes",foot,1600,1600],
  ["only",onlyPage,"ONLLAXY Overhemd","Shirts",only,700,1050],
  ["converse",conversePage,"Chuck Taylor All Star Classic","Shoes",converse,1400,1300]
 ] as const;
 it.each(rows)("%s validates a selected raster and stops on provider refusal",async(id,page,name,category,photo,w,h)=>{
  const target=retailerUrl(page,id)!;
  const html=ld({"@type":"Product",url:page,name,category,image:photo});
  const get=vi.fn<typeof fetch>().mockResolvedValueOnce(markup(html)).mockResolvedValueOnce(image(w,h));
  expect(await fetchRetailerProduct(target,get,userDirectedRetailerAccess)).toMatchObject({name,category,photoStatus:"imported",photoDimensions:{width:w,height:h}});
  expect(get.mock.calls.map(call=>String(call[0]))).toEqual([page,photo]);
  const deny=vi.fn<typeof fetch>().mockResolvedValueOnce(markup(html)).mockResolvedValueOnce(new Response(null,{status:403}));
  expect(await fetchRetailerProduct(target,deny,userDirectedRetailerAccess)).toMatchObject({photoStatus:"restricted",image:null});
  expect(deny.mock.calls.map(call=>String(call[0]))).toEqual([page,photo]);
  const projectUrl="https://fixture.supabase.co";
  const auth=vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({id:"11111111-2222-4333-8444-555555555555",email_confirmed_at:"2026-01-01T00:00:00Z"}));
  const handler=createActiveImportHandler({projectUrl,anonKey:"fixture",serviceKey:"fixture"},auth);
  const response=await handler(new Request(projectUrl+"/import",{method:"POST",headers:{Authorization:"Bearer fixture"},body:JSON.stringify({url:page,purpose:"private-wardrobe-v1",privateUse:true,includePhoto:true})}));
  expect(await response.json()).toEqual({error:"unsupported_retailer"});
  expect(auth.mock.calls.map(call=>String(call[0]))).toEqual([projectUrl+"/auth/v1/user"]);
 });
});
