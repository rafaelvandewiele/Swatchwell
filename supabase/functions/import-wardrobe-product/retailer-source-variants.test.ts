
import {describe,it,expect,vi} from "vitest";
import {parseProduct,retailerUrl,isProductPhotoResponse} from "./product";
import {productLinkRelation,normalizePrivateImportRequestUrl as serverNormalize} from "./product-evidence";
import {normalizePrivateImportRequestUrl as clientNormalize,sameProductSourceUrl} from "@swatchwell/shared";
import {fetchRetailerProduct} from "./fetch-product";
import {userDirectedRetailerAccess} from "./handler";
import {jpegFixture} from "./image-fixtures";
const jbcPage="https://www.jbc.be/nl-be/heren/kleding/hemden/blauw-hemd-slim-fit-lichtblauw-iveo/318946BLL.html";
const jbcLinked="https://www.jbc.be/nl-be/heren/kleding/hemden/blauw-hemd-slim-fit-lichtblauw-iveo/318946BLL.html?dwvar_318946_color=BLL";
const model="https://media.jbc.be/ik-seo/jbc/products/images/318946BLL_2_l_model/tr%3Adi-%40%40jbc%40%40products%40%40images%40%40404.jpg%2Cw-300/blauw-hemd%2C-slim-fit.jpg";
const other="https://media.jbc.be/ik-seo/jbc/products/images/318946BLL_50_l/tr%3Adi-%40%40jbc%40%40products%40%40images%40%40404.jpg%2Cw-300/blauw-hemd%2C-slim-fit.jpg";
const original="https://media.jbc.be/jbc/products/images/318946BLL_50_l.jpg";
const modelOriginal="https://media.jbc.be/jbc/products/images/318946BLL_2_l_model.jpg";
const asosPage="https://www.asos.com/nl/asos-design/asos-design-regular-fit-oxford-overhemd-in-blauw/prd/211324690";
const asosImage="https://images.asos-media.com/products/asos-design-regular-fit-oxford-overhemd-in-blauw/211324690-1-blue";
const asosSized="https://images.asos-media.com/products/asos-design-regular-fit-oxford-overhemd-in-blauw/211324690-1-blue?%24n_640w%24=&fit=constrain&wid=513";
const jsonld=(value:unknown)=>'<script type="application/ld+json">'+JSON.stringify(value)+'</script>';
const markup=(html:string)=>new Response(html,{headers:{"content-type":"text/html"}});
const image=(width=1200,height=1800)=>new Response(jpegFixture(width,height),{headers:{"content-type":"image/jpeg"}});
describe("observed retailer-specific link and image routes",()=>{
  it("strips only scoped navigation parameters and keeps meaningful selections in both clients and server",()=>{
    for(const [raw,expected] of [
      [jbcLinked+"&cgid=25074",jbcLinked],
      [asosPage+"?ctaref=featured+product&featureref1=featured+product",asosPage],
      [jbcLinked.replace("BLL","BLL")+"&cgid=secret",null],
      ["https://www.jbc.be/nl-be/account?cgid=25074",null],
      ["https://www.brooklyn.be/products/shirt?cgid=25074",null],
      [asosPage+"?ctaref=featured+product&color=red",asosPage+"?color=red"],
      [asosPage+"?unknown=1",null]
    ] as const){
      expect(serverNormalize(raw)).toBe(expected);expect(clientNormalize(raw)).toBe(expected);
    }
    expect(productLinkRelation([jbcPage],new URL(jbcLinked))).toBe("exact");
    expect(sameProductSourceUrl(jbcLinked,jbcPage)).toBe(true);
    expect(productLinkRelation([jbcPage],new URL(jbcLinked.replace("color=BLL","color=BLM")))).toBe("path");
    expect(sameProductSourceUrl(jbcLinked.replace("color=BLL","color=BLM"),jbcPage)).toBe(false);
  });
  it("recovers only JBC's exact published article, not the default 404 asset or another colour",async()=>{
    const page=new URL(jbcLinked);
    const html=jsonld({"@type":"Product",name:"Blauw hemd",url:jbcPage,brand:"Example",color:"Blue",image:model})+
      '<img src="'+other+'"><img src="'+other.replace("318946BLL","318946BLM")+'"><img src="'+other.replace("318946BLL","318947BLL")+'"><img src="'+other.replace("w-300","w-300%2Cfoo-1")+'">';
    expect(parseProduct(html,page)?.imageUrls).toEqual([original,modelOriginal]);
    expect(parseProduct(html,new URL(jbcLinked.replace("color=BLL","color=BLM")))?.imageUrls).toEqual([]);
    expect(isProductPhotoResponse(new URL(other),page,new URL(original))).toBe(false);
    expect(isProductPhotoResponse(new URL(original.replace("318946BLL","318946BLM")),page,new URL(original))).toBe(false);
    const get=vi.fn<typeof fetch>().mockResolvedValueOnce(markup(html)).mockResolvedValueOnce(image());
    const result=await fetchRetailerProduct(retailerUrl(jbcLinked)!,get,userDirectedRetailerAccess);
    expect(result).toMatchObject({name:"Blauw hemd",category:"Shirts",photoStatus:"imported",photoDimensions:{width:1200,height:1800}});
    expect(get.mock.calls.map(call=>String(call[0]))).toEqual([jbcLinked,original]);
  });
  it("recovers only ASOS's published exact extensionless asset and never guesses a numbered view",async()=>{
    const page=new URL(asosPage);
    const html=jsonld({"@type":"Product",name:"Blue shirt",url:page.href,image:asosSized,color:"Blue"})+
      '<img src="'+asosSized.replace("211324690","211324691")+'"><img src="'+asosSized+'&asset=other"><img src="'+asosSized.replace("211324690-1-blue","211324690-4")+'">';
    const second=asosImage.replace("211324690-1-blue","211324690-4");
    expect(parseProduct(html,page)?.imageUrls).toEqual([asosImage,second]);
    expect(isProductPhotoResponse(new URL(asosSized),page,new URL(asosImage))).toBe(true);
    expect(isProductPhotoResponse(new URL(second),page,new URL(asosImage))).toBe(false);
    const get=vi.fn<typeof fetch>().mockResolvedValueOnce(markup(html)).mockResolvedValueOnce(image());
    expect(await fetchRetailerProduct(retailerUrl(asosPage)!,get,userDirectedRetailerAccess)).toMatchObject({photoStatus:"imported",category:"Shirts"});
    expect(get.mock.calls.map(call=>String(call[0]))).toEqual([asosPage,asosImage]);
  });
  it.each([
    ["cks","https://www.cks-fashion.com/nl-nl/blouse-korte-mouwen-rosaline-blauw-143727BLM.html","Blue blouse","Shirts"],
    ["veritas","https://www.veritas.be/nl_be/effen-thermosokken-met-comfortboord-118159560002-i40","Blauwe sokken","Accessories"],
    ["ca","https://www.c-and-a.com/be/nl/shop/business-overhemd-regular-fit-kent-strijkvrij-gestreept-2258399/2","Blue shirt","Shirts"],
    ["asadventure","https://www.asadventure.com/nl/p/fynch-hatton-hemd-16098780-A12BCB1024.html","Blue shirt","Shirts"]
  ])("recognises exact canonical product-shaped OG metadata for %s but not a listing",(_id,url,name,category)=>{
    const page=new URL(url);
    const html='<meta property="og:url" content="'+url+'"><meta property="og:title" content="'+name+'"><meta property="og:image" content="/fixture-front.jpg">';
    expect(parseProduct(html,page)).toMatchObject({category,imageUrls:[new URL("/fixture-front.jpg",page).href]});
    expect(parseProduct(html.replace(url,page.origin+"/different"),page)).toBeNull();
    expect(parseProduct(html.replace(url,page.origin+"/"),new URL(page.origin+"/"))).toBeNull();
  });
  it("retains a smaller published same-image rendition after an oversized source, without retrying refusals",async()=>{
    const url="https://www.brooklyn.be/products/shirt";
    const primary="https://www.brooklyn.be/ART123456_blue_packshot_front.jpg?width=3000";
    const alternate=primary.replace("3000","1400");
    const html=jsonld({"@type":"Product",name:"Blue shirt",url,image:primary})+
      '<img srcset="'+alternate+' 1400w, '+primary+' 3000w"><img src="'+primary.replace("blue","red")+'">';
    expect(parseProduct(html,new URL(url))?.imageUrls).toEqual([primary,alternate]);
    const get=vi.fn<typeof fetch>().mockResolvedValueOnce(markup(html))
      .mockResolvedValueOnce(new Response(jpegFixture(),{headers:{"content-type":"image/jpeg","content-length":"2000001"}}))
      .mockResolvedValueOnce(image(1400,2100));
    expect(await fetchRetailerProduct(retailerUrl(url)!,get,userDirectedRetailerAccess)).toMatchObject({photoStatus:"imported",photoDimensions:{width:1400,height:2100}});
    expect(get.mock.calls.map(call=>String(call[0]))).toEqual([url,primary,alternate]);
    const denied=vi.fn<typeof fetch>().mockResolvedValueOnce(markup(html)).mockResolvedValueOnce(new Response(null,{status:403}));
    expect(await fetchRetailerProduct(retailerUrl(url)!,denied,userDirectedRetailerAccess)).toMatchObject({photoStatus:"restricted",image:null});
    expect(denied).toHaveBeenCalledTimes(2);
  });
});
