import {describe,it,expect,vi} from "vitest";
import {parseProduct,retailerUrl,isProductPhotoResponse} from "./product.ts";
import {fetchRetailerProduct} from "./fetch-product.ts";
import {createActiveImportHandler,userDirectedRetailerAccess} from "./handler.ts";
import {jpegFixture} from "./image-fixtures.ts";
import {productLinkRelation,normalizePrivateImportRequestUrl as edgeNormalize,productSourceUrl} from "./product-evidence.ts";
import {observedArticlePhotoRoute} from "./observed-article-photo.ts";
import {isActiveImportUrl,sameProductSourceUrl,normalizePrivateImportRequestUrl,normalizeProductSourceUrl,suggestProductFromLink} from "../../../packages/shared/src/index.ts";
const lacoste="https://www.lacoste.com/be/nl/lacoste/heren/kleding/polos/short-sleeves/L1212-00-59X.html";
const lacosteQuery=lacoste.replace("-59X.html",".html")+"?color=59X";
const north="https://www.thenorthface.com/nl-be/p/heren-211701/1996-retro-nuptse-jas-voor-heren-NF0A3C8D?color=RH1";
const columbia="https://www.columbiasportswear.be/NLBE/p/inner-limits-iii-waterdichte-jas-voor-heren-2071215.html?dwvar_2071215_color=013";
// The larger Lacoste/Columbia renditions and North Face cache version here
// are synthetic, not a claim that the live page publishes those URLs.
const fixtures=[
 {id:"lacoste",page:lacoste,alias:lacosteQuery+"&size=7",parent:"L1212-00",sku:"L1212_59X",wrongSku:"L1212_DPD",wrongPage:lacoste.replace("59X","DPD"),name:"Classic Fit L.12.12 Polo shirt",category:"Polo shirts",photo:"https://image1.lacoste.com/dw/image/v2/AAQM_PRD/on/demandware.static/Sites-BE-Site/Sites-master/nl_BE/dwc4521a78/L1212_59X_20.jpg?impolicy=pctp&imwidth=1200",small:"https://image1.lacoste.com/dw/image/v2/AAQM_PRD/on/demandware.static/Sites-BE-Site/Sites-master/nl_BE/dwc4521a78/L1212_59X_20.jpg?impolicy=pctp&imwidth=320",badQuery:lacoste+"?color=DPD"},
 {id:"thenorthface",page:north,alias:north+"&utm_source=fixture",parent:"NF0A3C8D",sku:"NF0A3C8DRH1",wrongSku:"NF0A3C8D2EK",wrongPage:north.replace("RH1","2EK"),name:"1996 Retro Nuptse Jacket",category:"Outerwear",photo:"https://assets.thenorthface.eu/images/t_img/c_fill,f_auto,h_2500,e_sharpen:60,w_2000/v1751996223/NF0A3C8DRH1-HERO/Nuptse-Jacket-HERO.jpg",small:"https://assets.thenorthface.eu/images/t_img/c_fill,f_auto,h_625,e_sharpen:60,w_500/dpr_2.0/v1751996223/NF0A3C8DRH1-HERO/Nuptse-Jacket-HERO.jpg",badQuery:north+"&color=2EK"},
 {id:"columbia",page:columbia,alias:columbia+"&dwvar_2071215_size=M",parent:"2071215",sku:"2071215_013",wrongSku:"2071215_349",wrongPage:columbia.replace("013","349"),name:"Inner Limits III Waterproof Jacket",category:"Outerwear",photo:"https://media.columbia.com/i/columbia/2071215_013_f_om?fmt=auto&h=1612&w=1536",small:"https://media.columbia.com/i/columbia/2071215_013_f_om?fmt=auto&h=806&w=768",badQuery:columbia.replace("dwvar_2071215","dwvar_2189971")}
] as const;
const ld=(data:unknown)=>'<script type="application/ld+json">'+JSON.stringify(data)+'</script>';
const markup=(html:string)=>new Response(html,{headers:{"content-type":"text/html"}});
const raster=()=>new Response(jpegFixture(1200,1800),{headers:{"content-type":"image/jpeg"}});
describe("Exact Lacoste, North Face and Columbia colour identity",()=>{
 it.each(fixtures)("$id keeps exact selected article on web, native and Edge",({page,alias,sku,wrongPage,badQuery})=>{
  const u=new URL(page);
  expect(observedArticlePhotoRoute(u)?.article).toBe(sku);
  expect(isActiveImportUrl(page)).toBe(false);
  expect(sameProductSourceUrl(page,alias)).toBe(true);
  expect(productLinkRelation([alias],u)).toBe("exact");
  expect(sameProductSourceUrl(page,wrongPage)).toBe(false);
  expect(productLinkRelation([wrongPage],u)).not.toBe("exact");
  expect(normalizePrivateImportRequestUrl(alias)).toBe(edgeNormalize(alias));
  expect(normalizeProductSourceUrl(alias)).toBe(productSourceUrl(alias));
  for(const bad of [badQuery,page+(page.includes("?")?"&":"?")+"variant=123"]){
    expect(normalizePrivateImportRequestUrl(bad)).toBeNull();
    expect(edgeNormalize(bad)).toBeNull();
    expect(sameProductSourceUrl(page,bad)).toBe(false);
    expect(productLinkRelation([bad],u)).not.toBe("exact");
    expect(observedArticlePhotoRoute(new URL(bad))?.article).toBeNull();
  }
 });
 it.each(fixtures)("$id accepts only a selected, explicitly anchored full-size photo",({id,page,alias,parent,sku,wrongSku,wrongPage,name,category,photo,small})=>{
  const u=new URL(page),wrong=photo.replace(sku,wrongSku);
  const data={"@type":"Product",url:alias,sku,name,category,image:[wrong,photo]};
  expect(retailerUrl(photo,id,true)?.retailer).toBe(id);
  expect(retailerUrl(photo,id)).toBeNull();
  expect(parseProduct(ld(data),u)).toMatchObject({name,category,imageUrls:[photo]});
  expect(parseProduct(ld({...data,sku:parent}),u)?.imageUrls).toEqual([photo]);
  expect(parseProduct(ld({...data,sku:wrongSku}),u)).toBeNull();
  expect(parseProduct(ld({...data,url:wrongPage}),u)).toBeNull();
  expect(parseProduct(ld({...data,offers:{url:wrongPage}}),u)).toBeNull();
  expect(parseProduct(ld({...data,url:undefined}),u)).toBeNull();
  expect(parseProduct(ld({...data,image:[small]}),u)?.imageUrls).toEqual([]);
  expect(parseProduct(ld({...data,image:[small]})+'<img src="'+photo+'">',u)?.imageUrls).toEqual([photo]);
  expect(parseProduct(ld({...data,image:[wrong]})+'<img src="'+photo+'">',u)?.imageUrls).toEqual([]);
  expect(isProductPhotoResponse(new URL(photo),u,new URL(photo))).toBe(true);
  expect(isProductPhotoResponse(new URL(wrong),u,new URL(photo))).toBe(false);
  expect(isProductPhotoResponse(new URL(small),u,new URL(photo))).toBe(false);
 });
 it.each(fixtures)("$id controlled photo fetch, refusal and production release gate",async({id,page,sku,name,category,photo})=>{
  const target=retailerUrl(page,id)!;
  const html=ld({"@type":"Product",url:page,sku,name,category,image:photo});
  const get=vi.fn<typeof fetch>().mockResolvedValueOnce(markup(html)).mockResolvedValueOnce(raster());
  expect(await fetchRetailerProduct(target,get,userDirectedRetailerAccess)).toMatchObject({name,category,photoStatus:"imported",photoDimensions:{width:1200,height:1800}});
  expect(get.mock.calls.map(call=>String(call[0]))).toEqual([page,photo]);
  const refused=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null,{status:403}));
  await expect(fetchRetailerProduct(target,refused,userDirectedRetailerAccess)).rejects.toMatchObject({status:403});
  expect(refused.mock.calls.map(call=>String(call[0]))).toEqual([page]);
  const denied=vi.fn<typeof fetch>().mockResolvedValueOnce(markup(html)).mockResolvedValueOnce(new Response(null,{status:403}));
  expect(await fetchRetailerProduct(target,denied,userDirectedRetailerAccess)).toMatchObject({photoStatus:"restricted",image:null});
  expect(denied.mock.calls.map(call=>String(call[0]))).toEqual([page,photo]);
  const projectUrl="https://fixture.supabase.co";
  const auth=vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({id:"11111111-2222-4333-8444-555555555555",email_confirmed_at:"2026-01-01T00:00:00Z"}));
  const handler=createActiveImportHandler({projectUrl,anonKey:"fixture",serviceKey:"fixture"},auth);
  const response=await handler(new Request(projectUrl+"/import",{method:"POST",headers:{Authorization:"Bearer fixture"},body:JSON.stringify({url:page,purpose:"private-wardrobe-v1",privateUse:true,includePhoto:true})}));
  expect(await response.json()).toEqual({error:"unsupported_retailer"});
  expect(auth.mock.calls.map(call=>String(call[0]))).toEqual([projectUrl+"/auth/v1/user"]);
 });
});
it("Lacoste colour aliases do not change market, and only proven size navigation is ignored",()=>{
 const u=new URL(lacoste);
 expect(sameProductSourceUrl(lacosteQuery+"&size=7",lacoste)).toBe(true);
 expect(suggestProductFromLink(lacosteQuery+"&size=7")).toMatchObject({name:"L1212 polo shirt",category:"Polo shirts",brand:"Lacoste"});
 expect(suggestProductFromLink(lacosteQuery+"&size=7")?.color).toBeUndefined();
 expect(sameProductSourceUrl(lacoste,lacoste.replace("/be/nl/","/be/fr/"))).toBe(false);
 expect(productLinkRelation([lacoste.replace("/be/nl/","/nl/")],u)).not.toBe("exact");
 const p=fixtures[0].photo;
 expect(isProductPhotoResponse(new URL(p.replace("nl_BE","fr_BE")),u,new URL(p))).toBe(false);
 expect(isProductPhotoResponse(new URL(p.replace("dwc4521a78","dwc4521a79")),u,new URL(p))).toBe(false);
 expect(observedArticlePhotoRoute(new URL(lacosteQuery.split("?")[0]))?.article).toBeNull();
});
it("Columbia does not replace an unknown colour or accept a different ratio",()=>{
 const p=fixtures[2].photo,u=new URL(columbia);
 expect(observedArticlePhotoRoute(new URL(columbia.split("?")[0]))?.article).toBeNull();
 expect(isProductPhotoResponse(new URL(p.replace("h=1612","h=1500")),u,new URL(p))).toBe(false);
 expect(isProductPhotoResponse(new URL(p.replace("_f_","_b_")),u,new URL(p))).toBe(false);
 expect(edgeNormalize(columbia+"&dwvar_2071215_size=M&dwvar_2071215_size=L")).toBeNull();
});
it("H&M marketplace products keep explicit brand rather than the seller name",()=>{
 const page="https://www2.hm.com/nl_be/productpage.0989216049.html";
 const data={"@type":"Product",url:page,name:"Oxford shirt",color:"Cream"};
 expect(parseProduct(ld(data),new URL(page))?.brand).toBe("");
 expect(parseProduct(ld({...data,brand:"ARKET"}),new URL(page))?.brand).toBe("ARKET");
 const weekday="https://www2.hm.com/nl_be/productpage.1331292002.html";
 expect(parseProduct(ld({...data,url:weekday,brand:"Weekday"}),new URL(weekday))?.brand).toBe("Weekday");
 expect(isActiveImportUrl(page)).toBe(false);
});

it.each(fixtures)("$id rejects the wrong colour redirect before fetching its bytes",async({id,page,sku,wrongSku,name,category,photo})=>{
 const target=retailerUrl(page,id)!;
 const html=ld({"@type":"Product",url:page,sku,name,category,image:photo});
 const get=vi.fn<typeof fetch>().mockResolvedValueOnce(markup(html)).mockResolvedValueOnce(new Response(null,{status:302,headers:{location:photo.replace(sku,wrongSku)}}));
 expect(await fetchRetailerProduct(target,get,userDirectedRetailerAccess)).toMatchObject({name,category,image:null,photoStatus:"quality_rejected"});
 expect(get.mock.calls.map(call=>String(call[0]))).toEqual([page,photo]);
});
it("a discarded fragment cannot hide an invalid selected colour",()=>{
 const bad=lacoste+"?color=DPD#detail";
 expect(normalizeProductSourceUrl(bad)).toBeNull();
 expect(productSourceUrl(bad)).toBeNull();
 expect(sameProductSourceUrl(lacoste,bad)).toBe(false);
});
