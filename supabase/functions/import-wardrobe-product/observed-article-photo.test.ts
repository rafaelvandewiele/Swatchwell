import {describe,it,expect,vi} from "vitest";
import {parseProduct,retailerUrl,isProductPhotoResponse} from "./product.ts";
import {fetchRetailerProduct} from "./fetch-product.ts";
import {userDirectedRetailerAccess,createActiveImportHandler} from "./handler.ts";
import {jpegFixture} from "./image-fixtures.ts";
import {zalandoCategoryHint as clientCategory} from "../../../packages/shared/src/zalando-category.ts";
import {zalandoCategoryHint as edgeCategory} from "./zalando-category.ts";

const ld=(data:unknown)=>'<script type="application/ld+json">'+JSON.stringify(data)+'</script>';
const og=(page:string,name:string,image?:string)=>'<meta property="og:url" content="'+page.replace(/&/g,"&amp;")+'"><meta property="og:type" content="product"><meta property="og:title" content="'+name+'">'+(image?'<meta property="og:image" content="'+image.replace(/&/g,"&amp;")+'">':'');
const markup=(html:string)=>new Response(html,{headers:{"content-type":"text/html"}});
const image=()=>new Response(jpegFixture(1200,1800),{headers:{"content-type":"image/jpeg"}});
const zalando="https://www.zalando.be/polo-ralph-lauren-pet-dark-blue-po254b03r-k11.html";
const zfront="https://img01.ztat.net/article/spp-media-p1/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.jpg?filter=packshot";
const zmodel="https://img01.ztat.net/article/spp-media-p1/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/cccccccccccccccccccccccccccccccc.jpg";
const mango="https://shop.mango.com/be/nl/p/heren/overhemden/linnen/100-linnen-regular-fit-overhemd/27085939/99/00";
const mfront="https://media.mango.com/is/image/punto/27085939-99-900?wid=1800";
const msmall=mfront.replace("1800","200"),mother=mfront.replace("-99-","-07-");
const nb="https://www.newbalance.be/fr/pd/574/U574V2-51505.html?dwvar_U574V2-51505_style=U574BGR";
const nfront="https://nb.scene7.com/is/image/NB/u574bgr_nb_02_i?$pdpflexf2$&hei=1800&wid=1800";
const nother=nfront.replace("u574bgr","u574bgb");
const zdata={"@type":"Product",sku:"PO254B03R-K11",name:"Polo Ralph Lauren Pet - dark blue",brand:"Polo Ralph Lauren",category:"Pet",color:"Dark blue",image:[zmodel+"?imwidth=1800",zfront+"&imwidth=200"]};
const mdata={"@type":"Product",url:mango,name:"Linen regular fit shirt",color:"Dark blue",image:[mother,msmall]};
const ndata={"@type":"Product",url:nb,name:"574",color:"Green",image:[nother,nfront]};

describe("Zalando exact SKU and published packshot variants",()=>{
 it("selects only anchored images, preferring the published larger packshot",()=>{
  const gallery='<img srcset="'+zfront.replace("&","&amp;")+'&amp;imwidth=800 800w, '+zfront+'&amp;imwidth=1800 1800w"><img src="'+zmodel.replace("cccc","dddd")+'?imwidth=1800">';
  const result=parseProduct(ld(zdata)+gallery,new URL(zalando+"?size=S"));
  expect(result).toMatchObject({name:zdata.name,brand:"Polo Ralph Lauren",category:"Accessories",colors:["#416A9B"],imageUrls:[zfront+"&imwidth=1800",zfront+"&imwidth=800",zmodel+"?imwidth=1800"]});
  expect(clientCategory(zdata.name)).toBe(edgeCategory(zdata.name));
 });
 it("refuses a conflicting full SKU or a different explicit product link",()=>{
  for(const fixture of [{...zdata,sku:"PO254B03R-A11"},{...zdata,sku:undefined},{...zdata,url:zalando.replace("-k11.","-a11.")},{...zdata,url:zalando,offers:{url:zalando.replace("-k11.","-a11.")}}])
   expect(parseProduct(ld(fixture),new URL(zalando))).toBeNull();
  expect(parseProduct(ld(zdata),new URL(zalando+"?color=red"))).toBeNull();
 });
 it("does not copy conflicting page-level metadata over an exact structured article",()=>{
  const result=parseProduct(ld({...zdata,color:undefined,image:[]})+og(zalando.replace("-k11.","-a11."),"Red cap",zmodel),new URL(zalando));
  expect(result?.imageUrls).toEqual([]);
  expect(result?.category).toBe("Accessories");
  expect(parseProduct(og(zalando,"Polo Ralph Lauren Pet"),new URL(zalando))?.category).toBe("Accessories");
 });
 it("does not conflate filters, foreign assets, duplicates or thumbnails",()=>{
  const requested=new URL(zfront+"&imwidth=1800");
  expect(isProductPhotoResponse(new URL(zfront+"&imwidth=1200"),new URL(zalando),requested)).toBe(true);
  for(const url of [zfront+"&imwidth=200",zfront.replace("?filter=packshot","?imwidth=1800"),zmodel+"?imwidth=1800",zfront+"&imwidth=1200&imwidth=1800",zfront+"&imwidth=1800&crop=center"])
   expect(isProductPhotoResponse(new URL(url),new URL(zalando),requested)).toBe(false);
  expect(retailerUrl(zfront+"&imwidth=1200&imwidth=1800","zalando",true)).toBeNull();
  expect(retailerUrl(zfront,"mango",true)).toBeNull();
 });
});
describe("Mango exact product-colour image route",()=>{
 it("uses only the selected colour, and only a retailer-published eligible rendition",()=>{
  const result=parseProduct(ld(mdata)+'<img src="'+mfront+'"><img src="'+mother+'"><img src="'+mfront.replace("-900","-020")+'">',new URL(mango));
  expect(result?.imageUrls).toEqual([mfront]);
  expect(parseProduct(ld({...mdata,image:[mother]}),new URL(mango))?.imageUrls).toEqual([]);
  expect(parseProduct(ld({...mdata,url:mango.replace("/99/","/07/")}),new URL(mango))).toBeNull();
  expect(parseProduct(ld(mdata),new URL(mango+"?color=red"))).toBeNull();
 });
 it("does not guess original URLs, alternate views, sizes or CDN tenants",()=>{
  expect(isProductPhotoResponse(new URL(mfront.replace("1800","1200")),new URL(mango),new URL(mfront))).toBe(true);
  for(const url of [msmall,mother,mfront.replace("-900","-020"),mfront+"&wid=800",mfront+"&crop=center",mfront.replace("media.mango.com","media.mango.com.example.org")]){
   expect(isProductPhotoResponse(new URL(url),new URL(mango),new URL(mfront))).toBe(false);
  }
  expect(retailerUrl("https://media.mango.com/unrelated.jpg","mango",true)).toBeNull();
 });
});
describe("New Balance selected 574 style and exact product gallery",()=>{
 it("retains the selected style, never a default or conflicting photo",()=>{
  expect(parseProduct(ld(ndata),new URL(nb))).toMatchObject({name:"574",category:"Shoes",imageUrls:[nfront]});
  expect(parseProduct(ld({...ndata,url:nb.replace("U574BGR","U574BGB")}),new URL(nb))).toBeNull();
  expect(parseProduct(ld(ndata),new URL(nb.split("?")[0]))).toBeNull();
  expect(parseProduct(ld({...ndata,image:[nother]}),new URL(nb))?.imageUrls).toEqual([]);
 });
 it("retains one published square rendition and refuses foreign styles and transforms",()=>{
  expect(isProductPhotoResponse(new URL(nfront.replaceAll("1800","1200")),new URL(nb),new URL(nfront))).toBe(true);
  for(const url of [nother,nfront.replaceAll("1800","600"),nfront.replace("hei=1800","hei=1600"),nfront+"&wid=1200",nfront+"&fmt=png"])
   expect(isProductPhotoResponse(new URL(url),new URL(nb),new URL(nfront))).toBe(false);
 });
});
const adidasPage="https://www.adidas.be/nl/samba-og-schoenen/JR8848.html";
const adidasFront="https://assets.adidas.com/images/w_1200,f_auto,q_auto/0123456789abcdef0123456789abcdef_9366/Samba_OG_JR8848_01_standard.jpg";
const adata={"@type":"Product",url:adidasPage,sku:"JR8848",name:"Samba OG schoenen",category:"Shoes",color:"Black",image:[adidasFront]};
describe("four independent controlled provider photo flows",()=>{
 const examples=[
  ["zalando",zalando,ld({...zdata,image:[zfront+"&imwidth=1800"]}),zfront+"&imwidth=1800"],
  ["mango",mango,ld({...mdata,image:[mfront]}),mfront],
  ["newbalance",nb,ld(ndata),nfront],
  ["adidas",adidasPage,ld(adata),adidasFront]
 ] as const;
 it.each(examples)("%s validates a published selected raster and stops on provider refusal",async(id,page,html,photo)=>{
  const target=retailerUrl(page,id)!;expect(target).toBeTruthy();
  const ok=vi.fn<typeof fetch>().mockResolvedValueOnce(markup(html)).mockResolvedValueOnce(image());
  const result=await fetchRetailerProduct(target,ok,userDirectedRetailerAccess);
  expect(result.photoStatus).toBe("imported");
  expect(result.photoDimensions).toEqual({width:1200,height:1800});
  expect(ok.mock.calls.map(call=>String(call[0]))).toEqual([page,photo]);
  const refused=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null,{status:403}));
  await expect(fetchRetailerProduct(target,refused,userDirectedRetailerAccess)).rejects.toMatchObject({status:403});
  expect(refused.mock.calls.map(call=>String(call[0]))).toEqual([page]);
  const denied=vi.fn<typeof fetch>().mockResolvedValueOnce(markup(html)).mockResolvedValueOnce(new Response(null,{status:403}));
  expect(await fetchRetailerProduct(target,denied,userDirectedRetailerAccess)).toMatchObject({photoStatus:"restricted",image:null});
  expect(denied.mock.calls.map(call=>String(call[0]))).toEqual([page,photo]);
  // The actual production handler still rejects these stores before quota
  // reservation or any external request. These are offline parser tests.
  const projectUrl="https://fixture.supabase.co";
  const fetcher=vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({id:"11111111-2222-4333-8444-555555555555",email_confirmed_at:"2026-01-01T00:00:00Z"}));
  const handler=createActiveImportHandler({projectUrl,anonKey:"fixture",serviceKey:"fixture"},fetcher);
  const response=await handler(new Request(projectUrl+"/import",{method:"POST",headers:{Authorization:"Bearer fixture"},body:JSON.stringify({url:page,purpose:"private-wardrobe-v1",privateUse:true,includePhoto:true})}));
  expect(await response.json()).toEqual({error:"unsupported_retailer"});
  expect(fetcher.mock.calls.map(call=>String(call[0]))).toEqual([projectUrl+"/auth/v1/user"]);
 });
});
