import {describe,it,expect,vi} from "vitest";
import {parseProduct,retailerUrl,isProductPhotoResponse} from "./product.ts";
import {fetchRetailerProduct} from "./fetch-product.ts";
import {userDirectedRetailerAccess,createActiveImportHandler} from "./handler.ts";
import {jpegFixture} from "./image-fixtures.ts";
import {isActiveImportUrl,sameProductSourceUrl} from "../../../packages/shared/src/index.ts";
const fixtures=[
  {
    "id": "next",
    "page": "https://www.nextdirect.com/be/en/style/su620384/f30002",
    "sku": "F30-002",
    "wrongSku": "F30-003",
    "name": "Regular Fit Oxford Shirt",
    "category": "Shirts",
    "photo": "https://xcdn.next.co.uk/common/items/default/default/itemimages/3_4Ratio/product/lge/F30002s7.jpg?im=Resize,width=1200",
    "wrong": "https://xcdn.next.co.uk/common/items/default/default/itemimages/3_4Ratio/product/lge/F30003s7.jpg?im=Resize,width=1200",
    "wrongPage": "https://www.nextdirect.com/be/en/style/su620384/f30003",
    "small": "https://xcdn.next.co.uk/common/items/default/default/itemimages/3_4Ratio/product/lge/F30002s7.jpg?im=Resize,width=200"
  },
  {
    "id": "levis",
    "page": "https://www.levi.com/BE/nl_BE/kleding/heren/jeans/501-levis-original-jeans/p/005010165",
    "sku": "00501-0165",
    "wrongSku": "00501-0166",
    "name": "501 Original Jeans",
    "category": "Trousers",
    "photo": "https://lscoglobal.scene7.com/is/image/lscoglobal/MB_00501-0165_LSE_CM_D1?fit=crop,1&fmt=jpeg&op_usm=0.6,0.6,8&qlt=70&resMode=sharp2&wid=1200&hei=1600",
    "wrong": "https://lscoglobal.scene7.com/is/image/lscoglobal/MB_00501-0166_LSE_CM_D1?fit=crop,1&fmt=jpeg&op_usm=0.6,0.6,8&qlt=70&resMode=sharp2&wid=1200&hei=1600",
    "wrongPage": "https://www.levi.com/BE/nl_BE/kleding/heren/jeans/501-levis-original-jeans/p/005010166",
    "small": "https://lscoglobal.scene7.com/is/image/lscoglobal/MB_00501-0165_LSE_CM_D1?fit=crop,1&fmt=jpeg&op_usm=0.6,0.6,8&qlt=70&resMode=sharp2&wid=300&hei=400"
  },
  {
    "id": "diesel",
    "page": "https://be.diesel.com/en/slim/slim-jeans-2019-d-strukt-0adbl-blue/A035580ADBL01.html",
    "sku": "A03558_0ADBL_01",
    "wrongSku": "A03558_0ADBL_02",
    "name": "2019 D-Strukt Slim Jeans",
    "category": "Trousers",
    "photo": "https://be.diesel.com/dw/image/v2/BBLG_PRD/on/demandware.static/-/Sites-diesel-master-catalog/default/dw1234abcd/images/large/A03558_0ADBL_01_F.jpg?q=80",
    "wrong": "https://be.diesel.com/dw/image/v2/BBLG_PRD/on/demandware.static/-/Sites-diesel-master-catalog/default/dw1234abcd/images/large/A03558_0ADBL_02_F.jpg?q=80",
    "wrongPage": "https://be.diesel.com/en/slim/slim-jeans-2019-d-strukt-0adbl-blue/A035580ADBL02.html"
  },
  {
    "id": "vans",
    "page": "https://www.vans.com/nl-be/p/old-skool-schoenen-VN000D3HY28",
    "sku": "VN000D3HY28",
    "wrongSku": "VN000D3HY29",
    "name": "Old Skool Shoes",
    "category": "Shoes",
    "photo": "https://assets.vans.eu/images/t_img/c_fill,g_center,f_auto,h_2500,w_2000/v1712345678/VN000D3HY28-HERO/Old-Skool-HERO.jpg",
    "wrong": "https://assets.vans.eu/images/t_img/c_fill,g_center,f_auto,h_2500,w_2000/v1712345678/VN000D3HY29-HERO/Old-Skool-HERO.jpg",
    "wrongPage": "https://www.vans.com/nl-be/p/old-skool-schoenen-VN000D3HY29",
    "small": "https://assets.vans.eu/images/t_img/c_fill,g_center,f_auto,h_70,e_unsharp_mask:100,w_56/dpr_2.0/v1712345678/VN000D3HY28-HERO/Old-Skool-HERO.jpg"
  },
  {
    "id": "timberland",
    "page": "https://www.timberland.com/nl-be/p/heren-10029/timberland-premium-waterdichte-6-inch-boot-voor-heren-in-geel-TB110061713",
    "sku": "TB110061713",
    "wrongSku": "TB110061714",
    "name": "Premium 6 Inch Boots",
    "category": "Shoes",
    "photo": "https://assets.timberland.eu/images/t_img/f_auto,h_1300,e_sharpen:60,w_1300/dpr_2.0/v1712583859/TB110061713-ALT4/Boot-ALT4.png",
    "wrong": "https://assets.timberland.eu/images/t_img/f_auto,h_1300,e_sharpen:60,w_1300/dpr_2.0/v1712583859/TB110061714-ALT4/Boot-ALT4.png",
    "wrongPage": "https://www.timberland.com/nl-be/p/heren-10029/timberland-premium-waterdichte-6-inch-boot-voor-heren-in-geel-TB110061714"
  }
] as const;
const ld=(data:unknown)=>'<script type="application/ld+json">'+JSON.stringify(data)+'</script>';
const markup=(html:string)=>new Response(html,{headers:{"content-type":"text/html"}});
const raster=()=>new Response(jpegFixture(1200,1800),{headers:{"content-type":"image/jpeg"}});
describe("Five individually observed photo route families (synthetic transport)",()=>{
 it.each(fixtures)("$id accepts only the exact item and anchored photo",({id,page,sku,wrongSku,name,category,photo,wrong,wrongPage,...optional})=>{
  const u=new URL(page);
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
  if("small" in optional)expect(isProductPhotoResponse(new URL(optional.small as string),u,new URL(photo))).toBe(false);
  expect(isProductPhotoResponse(new URL(photo.replace("https://","https://evil.example/")),u,new URL(photo))).toBe(false);
 });
 it.each(fixtures)("$id controls real fetch-handler flow and stops on refusal",async({id,page,sku,name,category,photo})=>{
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
it("Next retains the parent style, full article and same published portrait view",()=>{
 const {page,photo,sku,name}=fixtures[0],u=new URL(page);
 const small=photo.replace("1200","200"),large=photo.replace("1200","1800"),other=large.replace("s7.jpg","s8.jpg");
 expect(parseProduct(ld({"@type":"Product",url:page,sku,name,image:[small]})+'<img src="'+large+'"><img src="'+other+'">',u)?.imageUrls).toEqual([large]);
 expect(parseProduct(ld({"@type":"Product",url:page.replace("su620384","su354724"),sku,name,image:photo}),u)).toBeNull();
 expect(sameProductSourceUrl(page,page.replace("su620384","su354724"))).toBe(false);
 expect(isProductPhotoResponse(new URL(photo.replace("1200","600")),u,new URL(photo))).toBe(false);
});
it("Levi's preserves the crop ratio and Diesel preserves the complete view and cache path",()=>{
 const l=fixtures[1],d=fixtures[2];
 expect(isProductPhotoResponse(new URL(l.photo.replace("1200","900").replace("1600","1200")),new URL(l.page),new URL(l.photo))).toBe(true);
 expect(isProductPhotoResponse(new URL(l.photo.replace("1600","1200")),new URL(l.page),new URL(l.photo))).toBe(false);
 expect(isProductPhotoResponse(new URL(d.photo.replace("dw1234abcd","dw1234abce")),new URL(d.page),new URL(d.photo))).toBe(false);
 expect(isProductPhotoResponse(new URL(d.photo.replace("_F.jpg","_R.jpg")),new URL(d.page),new URL(d.photo))).toBe(false);
});
it("Clarks validates the exact article and published photo without admitting unrelated fallback images",()=>{
 const page="https://www.clarks.com/en-be/desert-boot/26188312-p",u=new URL(page);
 const image="https://cdn.media.amplience.net/i/clarks/26188312_GW_4?fmt=auto&img404=imageNotFound&qlt=75&w=2088";
 const data={"@type":"Product",url:page,sku:"26188312",name:"Desert Boot",category:"Shoes",image};
 expect(parseProduct(ld(data),u)).toMatchObject({name:"Desert Boot",category:"Shoes",imageUrls:[image]});
 const wrong=image.replace("26188312","26188313");
 expect(parseProduct(ld({...data,image:wrong}),u)?.imageUrls).toEqual([]);
 expect(parseProduct(ld({...data,image:wrong})+'<img src="'+image+'">',u)?.imageUrls).toEqual([]);
 expect(parseProduct(ld({...data,sku:"26188313"}),u)).toBeNull();
 expect(parseProduct(ld({...data,url:undefined}),u)).toBeNull();
 expect(isProductPhotoResponse(new URL(image),u,new URL(image))).toBe(true);
 expect(isProductPhotoResponse(new URL(wrong),u,new URL(image))).toBe(false);
 expect(isProductPhotoResponse(new URL(image.replace("w=2088","w=500")),u,new URL(image))).toBe(false);
 expect(isActiveImportUrl(page)).toBe(false);
});
