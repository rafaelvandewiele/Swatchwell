import {describe,it,expect,vi} from "vitest";
import {parseProduct,retailerUrl,isProductPhotoResponse} from "./product.ts";
import {fetchRetailerProduct} from "./fetch-product.ts";
import {userDirectedRetailerAccess} from "./handler.ts";
import {jpegFixture} from "./image-fixtures.ts";
const nl="https://www.e5.be/nl/matinique-blauw-hemd-regular-fit-30205626-8337249";
const fr="https://www.e5.be/fr/matinique-chemise-bleue-regular-fit-30205626-8337249";
const photo="https://cdn.e5.be/products/magento/medium/blauw-hemd-regular-fit-matinique-8337249-10.jpg";
const wrong=photo.replace("8337249","8486991");
const nested=(u:string)=>"https://www.e5.be/media/catalog/product/"+u;
const ld=(data:unknown)=>'<script type="application/ld+json">'+JSON.stringify(data)+'</script>';
const product=(images:unknown,url=nl)=>({"@type":"Product",url,name:"Blue shirt",brand:"Matinique",color:"Blue",category:"Shirts",image:images});
const html=(images:unknown)=>ld(product(images));
describe("e5 documented nested CDN media",()=>{
 it("extracts only the explicitly published matching article image",()=>{
  const page=new URL(nl);
  expect(retailerUrl(nested(photo),"e5")).toBeNull();
  expect(retailerUrl(nested(photo),"e5",true)).toBeNull();
  expect(retailerUrl(photo,"e5",true)?.url.href).toBe(photo);
  expect(parseProduct(html([wrong,nested(wrong),nested(photo)]),page)).toMatchObject({name:"Blue shirt",brand:"Matinique",imageUrls:[photo]});
  expect(parseProduct(html([nested(wrong),nested(photo.replace("cdn.e5.be","example.org"))]),page)?.imageUrls).toEqual([]);
  expect(parseProduct(ld(product(nested(photo),fr)),page)?.imageUrls).toEqual([photo]);
  expect(isProductPhotoResponse(new URL(photo),page,new URL(photo))).toBe(true);
  for(const other of [wrong,photo.replace("-10.jpg","-11.jpg"),photo+"?width=1800",nested(photo)])expect(isProductPhotoResponse(new URL(other),page,new URL(photo))).toBe(false);
 });
 it("does not fetch the nested URL or a redirected wrong article",async()=>{
  const target=retailerUrl(nl,"e5")!;
  const good=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(html(nested(photo)),{headers:{"content-type":"text/html"}})).mockResolvedValueOnce(new Response(jpegFixture(1200,1800),{headers:{"content-type":"image/jpeg"}}));
  expect(await fetchRetailerProduct(target,good,userDirectedRetailerAccess)).toMatchObject({name:"Blue shirt",photoStatus:"imported",photoDimensions:{width:1200,height:1800}});
  expect(good.mock.calls.map(call=>String(call[0]))).toEqual([nl,photo]);
  const redirect=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(html(nested(photo)),{headers:{"content-type":"text/html"}})).mockResolvedValueOnce(new Response(null,{status:302,headers:{location:wrong}}));
  expect(await fetchRetailerProduct(target,redirect,userDirectedRetailerAccess)).toMatchObject({name:"Blue shirt",photoStatus:"quality_rejected",image:null});
  expect(redirect.mock.calls.map(call=>String(call[0]))).toEqual([nl,photo]);
 });
});
