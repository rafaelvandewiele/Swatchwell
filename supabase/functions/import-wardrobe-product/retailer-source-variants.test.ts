
import {describe,it,expect,vi} from "vitest";
import {parseProduct,retailerUrl,isProductPhotoResponse,shopifyProductEndpoint,parseShopifyProduct} from "./product";
import {productLinkRelation,normalizePrivateImportRequestUrl as serverNormalize,productSourceUrl} from "./product-evidence";
import {normalizePrivateImportRequestUrl as clientNormalize,sameProductSourceUrl,normalizeProductSourceUrl} from "@swatchwell/shared";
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

describe("SELECTED and legacy Bestseller product routes",()=>{
  const selected="https://www.selected.com/nl-be/p/katoenen-overhemd/16101696_ChocolateChip_1310601";
  const first="https://checkout.selected.com/dw/image/v2/BDTC_PRD/on/demandware.static/-/Sites-pim-catalog/default/dw42e93f21/pim-static/SL/16101696/16101696_ChocolateChip_1310601_003.jpg?sm=fit&strip=false&sw=1730";
  const second="https://checkout.selected.com/dw/image/v2/BDTC_PRD/on/demandware.static/-/Sites-pim-catalog/default/dwb0b60872/pim-static/SL/16101696/16101696_ChocolateChip_1310601_001.jpg?sm=fit&strip=false&sw=1730";
  it("uses only the published colour-specific SELECTED checkout image route",async()=>{
    const page=new URL(selected);
    const html=jsonld({"@type":"Product",name:"Katoenen overhemd",url:selected,color:"Chocolate Chip",image:first})+
      '<img src="'+second+'" alt="Product only front view"><img src="'+first+'" alt="On model">'+
      '<img src="'+first.replace("ChocolateChip","Black")+'"><img src="'+first.replaceAll("16101696","16101697")+'">'+
      '<img src="'+first+'&crop=bad"><img src="https://checkout.selected.com/account">';
    const parsed=parseProduct(html,page);
    expect(parsed?.imageUrls).toEqual([second,first]);
    expect(retailerUrl(first,"selected")).toBeNull();
    expect(retailerUrl(first,"selected",true)?.retailer).toBe("selected");
    expect(retailerUrl(first,"vila",true)).toBeNull();
    for(const bad of ["https://checkout.selected.com/account",first+"&crop=bad",first+"&sw=1000",first.replace("/SL/","/XX/"),first.replace("/16101696/","/16101697/")])
      expect(retailerUrl(bad,"selected",true)).toBeNull();
    expect(isProductPhotoResponse(new URL(first.replace("sw=1730","sw=1400")),page,new URL(first))).toBe(true);
    expect(isProductPhotoResponse(new URL(first.replace("ChocolateChip","Black")),page,new URL(first))).toBe(false);
    expect(isProductPhotoResponse(new URL(second),page,new URL(first))).toBe(false);
    expect(parseProduct(html,new URL(selected+"?color=black"))?.imageUrls??[]).toEqual([]);
    const get=vi.fn<typeof fetch>().mockResolvedValueOnce(markup(html)).mockResolvedValueOnce(image());
    expect(await fetchRetailerProduct(retailerUrl(selected)!,get,userDirectedRetailerAccess)).toMatchObject({photoStatus:"imported",category:"Shirts"});
    expect(get.mock.calls.map(call=>String(call[0]))).toEqual([selected,second]);
  });
  it.each([
    selected,
    "https://www.vila.com/nl-be/visofie-lange-mouwen-overhemd-14121998_CoffeeBean_1339664.html",
    "https://www.pieces.com/nl-be/pceverett-loose-overhemd-17167784_CoffeeQuartz_1333214.html",
    "https://www.pieces.com/nl-be/pcmelia-overhemd-met-korte-mouwen-17162286_BrightWhite.html",
    "https://www.pieces.com/nl-be/pcluna-gesmokte-taille-overhemd-5716000770519.html"
  ])("recognises observed exact canonical PDP %s, not a wrong canonical URL",(url)=>{
    const image=url===selected?first:"https://images.bestseller.com/fixture-shirt.jpg";
    const html='<meta property="og:url" content="'+url+'"><meta property="og:title" content="Blue shirt"><meta property="og:image" content="'+image+'">';
    expect(parseProduct(html,new URL(url))?.imageUrls).toEqual([image]);
    expect(parseProduct(html.replace(url,new URL(url).origin+"/wrong"),new URL(url))).toBeNull();
  });
});

describe("State of Art, OLYMP and Seidensticker observed product routes",()=>{
  const state="https://www.stateofart.com/products/overhemd-met-ruitpatroon-26902-3614?variant=58354576720259";
  const olymp="https://www.olymp.com/be_nl/OLYMP-Luxor/p/78860500",canonical="https://www.olymp.com/be_nl/p/78860500";
  const seiden="https://www.seidensticker.com/eu/en/regular-business-shirt-structure-white-21272-2650",tracked=seiden+"?emcs0=4&emcs1=Produktdetailseite&emcs2=01.942590&emcs3=01.451350&page=18&refUid=category-herrenhemdenbusiness";
  it("uses the Shopify product candidate only on the observed State of Art product route and keeps the selected variant",async()=>{
    const page=new URL(state),endpoint=state.split("?")[0]+".js";
    const original="https://www.stateofart.com/cdn/shop/files/26902-3614-front.jpg?v=1796560000";
    const small=original+"&width=300",other=original.replace("3614","5611");
    const product={id:123,handle:"overhemd-met-ruitpatroon-26902-3614",title:"Overhemd met ruitpatroon",vendor:"State of Art",type:"Shirt",
      options:[{name:"Size",position:1,values:["S","M"]}],variants:[{id:58354576720259,options:["S"],featured_image:{src:small}},{id:58354576720260,options:["M"]}],featured_image:small,images:[small]};
    expect(shopifyProductEndpoint(page,"stateofart")?.href).toBe(endpoint);
    expect(shopifyProductEndpoint(new URL("https://www.stateofart.com/collections/overhemden"),"stateofart")).toBeNull();
    expect(parseShopifyProduct(product,page)?.imageUrls?.[0]).toBe(original);
    expect(parseShopifyProduct(product,new URL(state.replace("58354576720259","999")))?.imageUrls).toEqual([]);
    expect(isProductPhotoResponse(new URL(other),page,new URL(original))).toBe(false);
    const get=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(JSON.stringify(product),{headers:{"content-type":"application/json"}})).mockResolvedValueOnce(image());
    expect(await fetchRetailerProduct(retailerUrl(state)!,get,userDirectedRetailerAccess)).toMatchObject({name:"Overhemd met ruitpatroon",brand:"State of Art",category:"Shirts",photoStatus:"imported"});
    expect(get.mock.calls.map(call=>String(call[0]))).toEqual([endpoint,original]);
    const denied=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null,{status:403}));
    await expect(fetchRetailerProduct(retailerUrl(state)!,denied,userDirectedRetailerAccess)).rejects.toMatchObject({status:403});
    expect(denied).toHaveBeenCalledTimes(1);
  });
  it("recognises the same OLYMP article across observed breadcrumb paths, never a different colour, locale or selector",async()=>{
    expect(productLinkRelation([canonical],new URL(olymp))).toBe("exact");
    expect(sameProductSourceUrl(olymp,canonical)).toBe(true);
    for(const bad of [canonical.replace("78860500","78860501"),canonical.replace("be_nl","de_en"),canonical.replace("/p/","/account/p/"),canonical+"?color=blue"]){
      expect(productLinkRelation([bad],new URL(olymp))).not.toBe("exact");
      expect(sameProductSourceUrl(olymp,bad)).toBe(false);
    }
    const photo="https://www.olymp.com/media/fixture-white-front.jpg";
    const html='<meta property="og:url" content="'+canonical+'"><meta property="og:title" content="White business shirt"><meta property="og:image" content="'+photo+'">';
    expect(parseProduct(html,new URL(olymp))).toMatchObject({category:"Shirts",imageUrls:[photo]});
    expect(parseProduct(html.replace(canonical,canonical.replace("78860500","78860501"))+'<meta property="og:type" content="product">',new URL(olymp))).toBeNull();
    const get=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null,{status:301,headers:{location:canonical}})).mockResolvedValueOnce(markup(html)).mockResolvedValueOnce(image());
    expect(await fetchRetailerProduct(retailerUrl(olymp)!,get,userDirectedRetailerAccess)).toMatchObject({sourceUrl:canonical,photoStatus:"imported"});
    expect(get.mock.calls.map(call=>String(call[0]))).toEqual([olymp,canonical,photo]);
  });
  it("removes only observed Seidensticker recommendation navigation, not product or colour selectors",async()=>{
    for(const [raw,want] of [[tracked,seiden],[tracked+"&color=white",seiden+"?color=white"],[tracked+"&color=blue",seiden+"?color=blue"],[tracked+"&token=secret",null],[tracked+"&page=2",null],[tracked.replace("emcs2=01.942590","emcs2=private-token"),null],["https://www.seidensticker.com/eu/en/men?refUid=category-herrenhemdenbusiness",null],["https://example.com/eu/en/regular-business-shirt-structure-white-21272-2650?refUid=category-herrenhemdenbusiness",null]] as const){
      expect(serverNormalize(raw)).toBe(want);expect(clientNormalize(raw)).toBe(want);
    }
    expect(productLinkRelation([seiden],new URL(tracked))).toBe("exact");
    expect(productLinkRelation([seiden],new URL(tracked+"&color=blue"))).toBe("path");
    const photo="https://www.seidensticker.com/media/fixture-white-front.jpg";
    const html='<meta property="og:url" content="'+seiden+'"><meta property="og:title" content="White business shirt"><meta property="og:image" content="'+photo+'">';
    expect(parseProduct(html,new URL(seiden))).toMatchObject({category:"Shirts",imageUrls:[photo]});
    expect(parseProduct(html.replace(seiden,seiden.replace("21272","21273")),new URL(seiden))).toBeNull();
    const get=vi.fn<typeof fetch>().mockResolvedValueOnce(markup(html)).mockResolvedValueOnce(image());
    expect(await fetchRetailerProduct(retailerUrl(serverNormalize(tracked)!)!,get,userDirectedRetailerAccess)).toMatchObject({photoStatus:"imported",sourceUrl:seiden});
    expect(get.mock.calls.map(call=>String(call[0]))).toEqual([seiden,photo]);
  });
});


describe("Additional observed Belgian and European product routes",()=>{
  const eterna="https://www.eterna.de/eterna-1863-luxury-shirt-modern-fit-hemd-weiss-einfarbig-8217x65920";
  const seiden="https://www.seidensticker.com/eu/en/regular-business-shirt-structure-white-21128-2650";
  const olympLong="https://www.olymp.com/be_nl/Overhemd/OLYMP-Luxor/Comfort-Fit/Button-down/Lichtblauw/p/11802410";
  const olympShort="https://www.olymp.com/be_nl/Comfort-Fit/Lichtblauw/p/11802410";
  const state="https://www.stateofart.be/products/essentials-strijkvrij-overhemd-91200-1100?variant=58309116297603";
  const les="https://lesdeux.com/products/garment-dyed-shirt-black";
  const cropped="https://cdn.shopify.com/s/files/1/2987/0758/files/23495091_1002735_100-Black_1437.webp?crop=center&height=515&v=1792571618&width=400";
  const source="https://cdn.shopify.com/s/files/1/2987/0758/files/23495091_1002735_100-Black_1437.webp?v=1792571618";
  it("strips ETERNA size only when the exact article and colour agree",()=>{
    for(const normalize of [serverNormalize,clientNormalize]){
      expect(normalize(eterna+"?number=8217.X659.20-39")).toBe(eterna);
      expect(normalize(eterna+"?number=8217.X659.21-39")).toBeNull();
      expect(normalize(eterna+"?number=8217.X659.20-39&number=8217.X659.20-40")).toBeNull();
      expect(normalize("https://example.com/eterna-shirt-8217x65920?number=8217.X659.20-39")).toBeNull();
    }
    expect(productLinkRelation([eterna],new URL(eterna+"?number=8217.X659.20-39"))).toBe("exact");
    expect(productLinkRelation([eterna],new URL(eterna+"?number=8217.X659.21-39"))).not.toBe("exact");
  });
  it("accepts only scoped Seidensticker merchandising context",()=>{
    const context="?emcs0=1&emcs1=Produktdetailseite&emcs2=60.134541&emcs3=60.527411&page=2&refUid=damen-bekleidung-strick";
    for(const normalize of [serverNormalize,clientNormalize]){
      expect(normalize(seiden+context)).toBe(seiden);
      expect(normalize(seiden+context+"&variant=123")).toBe(seiden+"?variant=123");
      for(const suffix of ["?emcs1=secret","?page=2&page=3","?refUid=https%3A%2F%2Fexample.com","?unknown=1"])
        expect(normalize(seiden+suffix)).toBeNull();
    }
    expect(productLinkRelation([seiden],new URL(seiden+context))).toBe("exact");
  });
  it("recognises exact OLYMP article aliases without crossing locale or article",()=>{
    expect(productLinkRelation([olympLong],new URL(olympShort))).toBe("exact");
    expect(sameProductSourceUrl(olympLong,olympShort)).toBe(true);
    for(const other of [olympShort.replace("11802410","11802411"),olympShort.replace("be_nl","be_en"),olympShort+"?color=red"]){
      expect(productLinkRelation([olympLong],new URL(other))).not.toBe("exact");
      expect(sameProductSourceUrl(olympLong,other)).toBe(false);
    }
  });
  it.each([
    olympShort,eterna,seiden,
    "https://www.gant.be/nl-be/p/hemd-van-dobbyweefsel-met-krijtstrepen-eggshell/3263042-113",
    "https://www.superdry.be/be-nl/heren/hemden/katoenen-lumberjack-overhemd-met-lange-mouwen-277859.html",
    les
  ])("recognises matching product Open Graph evidence for %s",url=>{
    const make=(canonical:string)=>'<meta property="og:url" content="'+canonical+'"><meta property="og:type" content="product"><meta property="og:title" content="Blue shirt"><meta property="og:image" content="/fixture-front.jpg">';
    expect(parseProduct(make(url),new URL(url))?.imageUrls).toEqual([new URL("/fixture-front.jpg",url).href]);
    expect(parseProduct(make(new URL(url).origin+"/wrong"),new URL(url))).toBeNull();
    expect(parseProduct(make(new URL(url).origin+"/collections/shirts"),new URL(new URL(url).origin+"/collections/shirts"))).toBeNull();
  });
  it("imports State of Art's exact selected Shopify variant on the Belgian storefront",async()=>{
    const white="https://www.stateofart.be/cdn/shop/files/91200-1100.jpg?v=1782136869";
    const blue="https://www.stateofart.be/cdn/shop/files/91200-5900.jpg?v=1782136869";
    const body={id:123,handle:"essentials-strijkvrij-overhemd-91200-1100",title:"White shirt",vendor:"State of Art",type:"Shirt",
      options:[{name:"Color",position:1,values:["White","Blue"]}],
      variants:[{id:58309116297603,options:["White"],featured_image:{src:white}},{id:58309116297604,options:["Blue"],featured_image:{src:blue}}],
      featured_image:blue,images:[white,blue]};
    expect(retailerUrl(state)?.retailer).toBe("stateofart");
    const endpoint=state.split("?")[0]+".js";
    const get=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(JSON.stringify(body),{headers:{"content-type":"application/json"}})).mockResolvedValueOnce(image());
    expect(await fetchRetailerProduct(retailerUrl(state)!,get,userDirectedRetailerAccess)).toMatchObject({photoStatus:"imported",category:"Shirts",colors:["#FFFFFF"]});
    expect(get.mock.calls.map(call=>String(call[0]))).toEqual([endpoint,white]);
    const refused=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null,{status:403}));
    await expect(fetchRetailerProduct(retailerUrl(state)!,refused,userDirectedRetailerAccess)).rejects.toThrow();
    expect(refused).toHaveBeenCalledTimes(1);
  });
  it("recovers only Les Deux's exact published source from its small centre crop",async()=>{
    const htmlFor=(url:string)=>jsonld({"@type":"Product",name:"Garment dyed shirt",url:les,color:"Black",image:url});
    expect(parseProduct(htmlFor(cropped),new URL(les))?.imageUrls).toEqual([source]);
    expect(parseProduct(htmlFor(cropped.replace("crop=center","crop=region")),new URL(les))?.imageUrls).toEqual([]);
    expect(parseProduct(htmlFor(cropped.replace("/2987/","/2988/")),new URL(les))?.imageUrls).toEqual([]);
    expect(isProductPhotoResponse(new URL(source.replace("100-Black","200-Blue")),new URL(les),new URL(source))).toBe(false);
    expect(isProductPhotoResponse(new URL(source.replace("1792571618","1792571619")),new URL(les),new URL(source))).toBe(false);
    const get=vi.fn<typeof fetch>().mockResolvedValueOnce(markup(htmlFor(cropped))).mockResolvedValueOnce(image());
    expect(await fetchRetailerProduct(retailerUrl(les)!,get,userDirectedRetailerAccess)).toMatchObject({photoStatus:"imported",category:"Shirts"});
    expect(get.mock.calls.map(call=>String(call[0]))).toEqual([les,source]);
  });
});


describe("Sportswear and Foot Locker product routes",()=>{
  const puma="https://eu.puma.com/be/nl/pd/puma-sport-logo-play-tee-men/694317",pumaWhite=puma+"?swatch=02",pumaBlack=puma+"?swatch=01";
  const foot="https://www.footlocker.be/nl/product/nike-air-max-tuned-1-heren-schoenen/314206535404.html",footAlias="https://www.footlocker.be/nl/product/~/314206535404.html";
  const thumb="https://assets.footlocker.com/is/image/FLDM/314206535404_01?bfc=on&fmt=webp-alpha&hei=500&wid=500";
  const original="https://assets.footlocker.com/is/image/FLDM/314206535404_01?bfc=on&fmt=webp-alpha&scl=1";
  const patagonia="https://eu.patagonia.com/be/en/product/mens-p-6-logo-responsili-tee/38504.html";
  it("preserves PUMA's exact colour selector in request and source URLs",()=>{
    for(const normalize of [serverNormalize,clientNormalize]){
      expect(normalize(pumaWhite+"&utm_source=x")).toBe(pumaWhite);
      for(const invalid of [puma+"?swatch=blue",pumaWhite+"&swatch=01","https://example.com/be/nl/pd/shirt/694317?swatch=02","https://eu.puma.com/be/nl/cart?swatch=02"])expect(normalize(invalid)).toBeNull();
    }
    expect(productSourceUrl(pumaWhite)).toBe(pumaWhite);
    expect(normalizeProductSourceUrl(pumaWhite)).toBe(pumaWhite);
    expect(sameProductSourceUrl(pumaWhite,pumaBlack)).toBe(false);
    expect(productLinkRelation([pumaBlack],new URL(pumaWhite))).toBe("path");
  });
  it("never substitutes another PUMA colour's images when the explicit swatch is not proven",()=>{
    const white="https://images.puma.com/fixture-694317-02-front.jpg",black="https://images.puma.com/fixture-694317-01-front.jpg";
    const product=(url:string,photo:string,color:string)=>jsonld({"@type":"Product",name:"Sport T-shirt",url,color,image:photo});
    const og='<meta property="og:url" content="'+pumaBlack+'"><meta property="og:image" content="'+black+'">';
    expect(parseProduct(product(pumaWhite,white,"White")+og,new URL(pumaWhite))?.imageUrls).toEqual([white]);
    expect(parseProduct(product(puma,black,"Black")+og,new URL(pumaWhite))?.imageUrls??[]).toEqual([]);
    expect(parseProduct(jsonld({"@type":"Product",name:"Sport T-shirt",image:black,color:"Black"}),new URL(pumaWhite))?.colors??[]).toEqual([]);
  });
  it("does not borrow default colour, pattern or name for a selected PUMA variant",()=>{
    const white="https://images.puma.com/fixture-694317-02-front.jpg",black="https://images.puma.com/fixture-694317-01-front.jpg";
    const defaultOg='<meta property="og:url" content="'+pumaBlack+'"><meta property="og:title" content="Black striped Sport T-shirt"><meta property="product:color" content="Black"><meta property="og:image" content="'+black+'">';
    const defaultMicro='<div itemtype="https://schema.org/Product"><meta itemprop="name" content="Black striped Sport T-shirt"><meta itemprop="color" content="Black"><meta itemprop="pattern" content="striped"></div>';
    const selected={"@type":"Product",name:"Sport T-shirt",url:pumaWhite,image:white};
    const parsed=parseProduct(jsonld(selected)+defaultOg+defaultMicro,new URL(pumaWhite));
    expect(parsed).toMatchObject({name:"Sport T-shirt",colors:[],imageUrls:[white]});
    expect(parsed?.pattern).toBeUndefined();
    expect(parseProduct(jsonld({...selected,name:undefined})+defaultOg+defaultMicro,new URL(pumaWhite))).toBeNull();
    const exactOg='<meta property="og:url" content="'+pumaWhite+'"><meta property="og:type" content="product"><meta property="og:title" content="Sport T-shirt"><meta property="og:image" content="'+white+'">';
    expect(parseProduct(exactOg+defaultMicro,new URL(pumaWhite))).toMatchObject({name:"Sport T-shirt",colors:[],imageUrls:[white]});
  });
  it("removes Patagonia category navigation without removing colour",()=>{
    for(const normalize of [serverNormalize,clientNormalize]){
      expect(normalize(patagonia+"?cgid=mens-t-shirts")).toBe(patagonia);
      expect(normalize(patagonia+"?cgid=mens-t-shirts&dwvar_38504_color=GLH")).toBe(patagonia+"?dwvar_38504_color=GLH");
      expect(normalize(patagonia+"?cgid=mens-t-shirts&cgid=other")).toBeNull();
    }
    expect(productLinkRelation([patagonia],new URL(patagonia+"?cgid=mens-t-shirts"))).toBe("exact");
  });
  it.each([puma,patagonia,"https://www.nike.com/be/t/sportswear-t-shirt-1iXy9GyQ/IM9339-010","https://www.g-star.com/nl_be/shop/heren/overhemden/d25196-c436-h528"])("accepts exact product evidence, not another canonical: %s",url=>{
    const make=(canonical:string)=>'<meta property="og:url" content="'+canonical+'"><meta property="og:type" content="product"><meta property="og:title" content="Blue shirt"><meta property="og:image" content="/fixture-front.jpg">';
    expect(parseProduct(make(url),new URL(url))?.imageUrls).toEqual([new URL("/fixture-front.jpg",url).href]);
    expect(parseProduct(make(new URL(url).origin+"/wrong"),new URL(url))).toBeNull();
  });
  it("accepts Foot Locker's same article redirect and only its exact gallery asset",async()=>{
    expect(productLinkRelation([footAlias],new URL(foot))).toBe("exact");
    expect(sameProductSourceUrl(foot,footAlias)).toBe(true);
    expect(sameProductSourceUrl(foot,footAlias.replace("314206535404","314206535405"))).toBe(false);
    expect(sameProductSourceUrl(foot,footAlias.replace("/nl/","/fr/"))).toBe(false);
    expect(retailerUrl(thumb,"footlocker",true)?.retailer).toBe("footlocker");
    expect(retailerUrl(thumb,"footlocker")).toBeNull();
    expect(retailerUrl(thumb.replace("/FLDM/","/other/"),"footlocker",true)).toBeNull();
    expect(retailerUrl(thumb+"&layer=1","footlocker",true)).toBeNull();
    const html=jsonld({"@type":"Product",name:"Nike Air Max Tuned 1 shoes",url:footAlias,image:thumb})+
      '<img src="'+thumb.replace("314206535404","314206535405")+'"><img src="https://images.footlocker.com/is/image/FLEU/314206535404?hei=250&wid=250">';
    expect(parseProduct(html,new URL(foot))?.imageUrls).toEqual([original]);
    expect(isProductPhotoResponse(new URL(original.replace("_01","_02")),new URL(foot),new URL(original))).toBe(false);
    expect(isProductPhotoResponse(new URL(original.replace("314206535404","314206535405")),new URL(foot),new URL(original))).toBe(false);
    expect(isProductPhotoResponse(new URL(thumb),new URL(foot),new URL(original))).toBe(false);
    const get=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null,{status:301,headers:{location:footAlias}})).mockResolvedValueOnce(markup(html)).mockResolvedValueOnce(image());
    expect(await fetchRetailerProduct(retailerUrl(foot)!,get,userDirectedRetailerAccess)).toMatchObject({photoStatus:"imported",category:"Shoes"});
    expect(get.mock.calls.map(call=>String(call[0]))).toEqual([foot,footAlias,original]);
  });
});


describe("GANT published PhotoStudio views and BOSS affiliate product URLs",()=>{
  const gant="https://gant.com/p/classic-regular-oxford-shirt-white/3000200-110";
  const model="https://gant.com/dw/image/v2/BFLN_PRD/on/demandware.static/-/Sites-gant-master/default/dwc05c853f/PhotoStudio/time__1786374306__202603-3000200-110-model-fv-1.jpg";
  const flat="https://gant.com/dw/image/v2/BFLN_PRD/on/demandware.static/-/Sites-gant-master/default/dw6abef946/PhotoStudio/time__1782895219__202603-3000200-110-flat-fv-1.jpg";
  const black="https://gant.com/p/regular-fit-pinpoint-oxford-shirt-black/3000300-5";
  const blackFlat="https://gant.com/dw/image/v2/BFLN_PRD/on/demandware.static/-/Sites-gant-master/default/dw6fed2c31/PhotoStudio/time__1772442007__202602-3000300-005-flat-fv-1.jpg";
  const boss="https://www.hugoboss.com/be/t-shirt-van-stretchkatoen/hbeu50542968_237.html";
  const tduid="a".repeat(32);
  it("prefers the exact published flat front over the model across cache hashes and timestamps",async()=>{
    const page=new URL(gant);
    const html=jsonld({"@type":"Product",url:gant,name:"Classic Regular Oxford Shirt",brand:"GANT",color:"White",image:[model,flat.replace("3000200-110","3000200-111")]})+
      '<img src="'+flat+'"><img src="'+blackFlat+'"><img src="'+flat.replace("-flat-fv-","-detail-fv-")+'"><img src="'+flat+'?overlay=bad">';
    expect(parseProduct(html,page)?.imageUrls?.[0]).toBe(flat);
    expect(parseProduct(html,page)?.imageUrls).toEqual([flat,model]);
    expect(isProductPhotoResponse(new URL(flat+"?sw=1200"),page,new URL(flat))).toBe(true);
    for(const other of [model,blackFlat,flat.replace("3000200-110","3000200-111"),flat+"?overlay=bad",flat.replace("-flat-fv-","-detail-fv-")])
      expect(isProductPhotoResponse(new URL(other),page,new URL(flat))).toBe(false);
    const get=vi.fn<typeof fetch>().mockResolvedValueOnce(markup(html)).mockResolvedValueOnce(image());
    expect(await fetchRetailerProduct(retailerUrl(gant)!,get,userDirectedRetailerAccess)).toMatchObject({name:"Classic Regular Oxford Shirt",brand:"GANT",photoStatus:"imported"});
    expect(get.mock.calls.map(call=>String(call[0]))).toEqual([gant,flat]);
  });
  it("matches the observed zero-padded GANT colour, but rejects other articles and wrong canonicals",()=>{
    const page=new URL(black);
    const html='<meta property="og:url" content="'+black+'"><meta property="og:title" content="Regular Fit Pinpoint Oxford Shirt"><meta property="og:image" content="'+blackFlat+'"><img src="'+flat+'">';
    expect(parseProduct(html,page)?.imageUrls).toEqual([blackFlat]);
    expect(parseProduct(html.replace(black,black.replace("-5","-6"))+'<meta property="og:type" content="product">',page)).toBeNull();
    expect(parseProduct(html,new URL(black.replace("-5","-6")))).toBeNull();
    expect(isProductPhotoResponse(new URL(blackFlat.replace("-005-","-006-")),page,new URL(blackFlat))).toBe(false);
  });
  it("removes only the observed BOSS Tradedoubler identifier, retaining variant selectors",()=>{
    const tracked=boss+"?tduid="+tduid;
    for(const [raw,want] of [[tracked,boss],[tracked+"&color=blue",boss+"?color=blue"],[tracked+"&token=secret",null],[tracked+"&tduid="+tduid,null],[boss+"?tduid=invalid",null],["https://www.hugoboss.com/be/men?tduid="+tduid,null],["https://example.com/be/t-shirt/hbeu50542968_237.html?tduid="+tduid,null]] as const){
      expect(clientNormalize(raw)).toBe(want);expect(serverNormalize(raw)).toBe(want);
    }
    expect(productLinkRelation([boss],new URL(tracked))).toBe("exact");
    expect(productLinkRelation([boss],new URL(tracked+"&color=blue"))).toBe("path");
    const photo="https://www.hugoboss.com/media/fixture-shirt-front.jpg";
    const html='<meta property="og:url" content="'+boss+'"><meta property="og:title" content="Stretch cotton T-shirt"><meta property="og:image" content="'+photo+'">';
    expect(parseProduct(html,new URL(boss))).toMatchObject({category:"T-shirts",imageUrls:[photo]});
    expect(parseProduct(html.replace(boss,boss.replace("_237","_238"))+'<meta property="og:type" content="product">',new URL(boss))).toBeNull();
  });
});

describe("Zara exact version links and audited Massimo gallery",()=>{
 const zara="https://www.zara.com/be/nl/relaxed-fit-overhemd-met-zakken-p04391804.html";
 const chosen=zara+"?v1=561615146";
 const photo="https://static.zara.net/assets/public/cbb4/5ae4/b65f48808f9c/4c7ee0eb828e/04391804250-p/04391804250-p.jpg?f=auto&ts=1790241740374&w=1200";
 const m="https://www.massimodutti.com/be/overhemd-regular-fit-popeline-100-katoen-l01906256?pelement=67504306";
 const model="https://static.massimodutti.net/assets/public/4bf9/6a22/07454930addf/533c017593fc/01906256250-o6/01906256250-o6.jpg?f=auto&ts=1793190620954&w=4000";
 const flat="https://static.massimodutti.net/assets/public/d7d5/18d0/c8f944eebc17/690e5e732452/01906256250-o1/01906256250-o1.jpg?f=auto&ts=1793015182507&w=4000";
 it("retains the actual Zara v1 selector on supported product paths in both clients and server",()=>{
  for(const [raw,want] of [[chosen,chosen],[chosen+"&utm_source=test",chosen],[chosen+"&v1=561615147",null],[zara+"?v1=secret",null],["https://www.zara.com/be/nl/contact?v1=561615146",null],["https://example.com/be/nl/shirt-p04391804.html?v1=561615146",null]] as const){
    expect(clientNormalize(raw)).toBe(want);expect(serverNormalize(raw)).toBe(want);
  }
  expect(sameProductSourceUrl(chosen,zara)).toBe(false);
  expect(sameProductSourceUrl(chosen,chosen.replace("561615146","561615147"))).toBe(false);
  const old="https://www.zara.com/be/nl/overhemd-regular-fit-p04493144.html";
  const canonical="https://www.zara.com/be/nl/regular-fit-overhemd-p04493144.html";
  expect(productLinkRelation([canonical],new URL(old))).toBe("exact");
  expect(sameProductSourceUrl(old,canonical)).toBe(true);
  for(const other of [canonical.replace("04493144","04493145"),canonical.replace("/be/nl/","/nl/nl/"),canonical+"?v1=561615146"]){
   expect(productLinkRelation([other],new URL(old))).not.toBe("exact");
   expect(sameProductSourceUrl(old,other)).toBe(false);
  }
 });
 it("requires exact Zara variant evidence and excludes default OG photographs",async()=>{
  const selected={"@type":"Product",url:chosen,name:"Relaxed fit overhemd",brand:"Zara",color:"White",image:photo};
  const defaultPhoto=photo.replace("04391804250","04391804800").replace("04391804250","04391804800");
  const html=jsonld(selected)+'<meta property="og:url" content="'+zara+'"><meta property="og:image" content="'+defaultPhoto+'">';
  expect(parseProduct(html,new URL(chosen))?.imageUrls).toEqual([photo]);
  expect(parseProduct(jsonld({...selected,url:zara}),new URL(chosen))).toBeNull();
  expect(parseProduct(jsonld({...selected,url:undefined}),new URL(chosen))).toBeNull();
  expect(parseProduct(jsonld({...selected,url:chosen.replace("561615146","561615147")}),new URL(chosen))).toBeNull();
  const get=vi.fn<typeof fetch>().mockResolvedValueOnce(markup(html)).mockResolvedValueOnce(image());
  expect(await fetchRetailerProduct(retailerUrl(chosen)!,get,userDirectedRetailerAccess)).toMatchObject({name:"Relaxed fit overhemd",sourceUrl:chosen,photoStatus:"imported"});
  expect(get.mock.calls.map(call=>String(call[0]))).toEqual([chosen,photo]);
 });
 it("does not infer a selected Zara version's colour from a generic slug or default metadata",()=>{
  const blackSlug="https://www.zara.com/be/nl/black-shirt-p04391804.html?v1=561615146";
  const product={"@type":"Product",url:blackSlug,name:"Relaxed fit overhemd",brand:"Zara",image:photo};
  const defaults='<meta property="og:url" content="'+zara+'"><meta property="og:title" content="Black striped shirt"><meta property="product:color" content="Black"><div itemtype="https://schema.org/Product"><meta itemprop="color" content="Black"><meta itemprop="pattern" content="striped"></div>';
  const parsed=parseProduct(jsonld(product)+defaults,new URL(blackSlug));
  expect(parsed).toMatchObject({name:"Relaxed fit overhemd",colors:[],imageUrls:[photo]});
  expect(parsed?.pattern).toBeUndefined();
  expect(parseProduct(jsonld({...product,name:undefined})+defaults,new URL(blackSlug))).toBeNull();
 });
 it("prefers the audited Massimo standalone front only for the exact proven variant",()=>{
   const html=jsonld({"@type":"Product",name:"Overhemd regular fit popeline",url:m,brand:"Massimo Dutti",color:"White",image:model})+
     '<img src="'+flat+'"><img src="'+flat.replaceAll("01906256250","01906256800")+'"><img src="'+flat+'">';
   const parsed=parseProduct(html,new URL(m));
   expect(parsed?.imageUrls?.[0]).toBe(flat);
   expect(parsed?.imageUrls).toEqual([flat,model]);
   expect(parseProduct(html,new URL(m.replace("67504306","67504307")))?.imageUrls??[]).not.toContain(flat);
 });
});

describe("Mayerline scoped ImageKit originals",()=>{
  const page="https://www.mayerline.be/nl-be/shop-ameline/onze-collectie/blouses/loose-fit-blouse-met-pofmouw/001736BLD.html";
  const model="https://media.mayerline.be/ik-seo/may/products/images/001736BLD_10_l_model/tr%3Adi-%40%40may%40%40products%40%40images%40%40404.jpg%2Cw-300/loose-fit-blouse-met-pofmouw.jpg";
  const other=model.replace("_10_l_model","_70_l");
  const original="https://media.mayerline.be/may/products/images/001736BLD_70_l.jpg";
  const modelOriginal=original.replace("_70_l","_10_l_model");
  it("uses only the scoped exact article and removes the 404 default transform",async()=>{
    expect(retailerUrl(other,"mayerline",true)?.retailer).toBe("mayerline");
    expect(retailerUrl(other,"mayerline")).toBeNull();
    expect(retailerUrl(other.replace("/may/","/other/"),"mayerline",true)).toBeNull();
    expect(retailerUrl(other+"&unknown=1","mayerline",true)).toBeNull();
    expect(isProductPhotoResponse(new URL(original),new URL(page),new URL(other))).toBe(true);
    expect(isProductPhotoResponse(new URL(other),new URL(page),new URL(original))).toBe(false);
    expect(isProductPhotoResponse(new URL(modelOriginal),new URL(page),new URL(original))).toBe(false);
    expect(isProductPhotoResponse(new URL(original.replace("001736BLD","001736WTM")),new URL(page),new URL(original))).toBe(false);
    const html=jsonld({"@type":"Product",name:"Loose fit blouse met pofmouw",url:page,color:"Dark blue",image:model})+
      '<img src="'+other+'"><img src="'+other.replace("001736BLD","001736WTM")+'"><img src="'+other.replace("001736BLD","001737BLD")+'">';
    expect(parseProduct(html,new URL(page))?.imageUrls).toEqual([original,modelOriginal]);
    const get=vi.fn<typeof fetch>().mockResolvedValueOnce(markup(html)).mockResolvedValueOnce(image());
    expect(await fetchRetailerProduct(retailerUrl(page)!,get,userDirectedRetailerAccess)).toMatchObject({name:"Loose fit blouse met pofmouw",category:"Shirts",photoStatus:"imported"});
    expect(get.mock.calls.map(call=>String(call[0]))).toEqual([page,original]);
  });
  it("rejects a conflicting or duplicated colour selector even with an explicit gallery",()=>{
    for(const query of ["?dwvar_001736_color=WTM","?dwvar_001736_color=BLD&dwvar_001736_color=BLD","?variant=123"]){
      const selected=page+query;
      const html=jsonld({"@type":"Product",name:"Loose fit blouse met pofmouw",url:selected,image:other});
      expect(parseProduct(html,new URL(selected))?.imageUrls??[]).toEqual([]);
    }
    const selected=page+"?dwvar_001736_color=BLD";
    expect(parseProduct(jsonld({"@type":"Product",name:"Loose fit blouse met pofmouw",url:selected,image:other}),new URL(selected))?.imageUrls).toEqual([original]);
  });
  it("requires exact product evidence for unstructured Mayerline pages",()=>{
    const og=(canonical:string)=>'<meta property="og:url" content="'+canonical+'"><meta property="og:type" content="product"><meta property="og:title" content="Loose fit blouse met pofmouw"><meta property="og:image" content="'+other+'">';
    expect(parseProduct(og(page),new URL(page))?.imageUrls).toEqual([original]);
    expect(parseProduct(og(page.replace("001736BLD","001736WTM")),new URL(page))).toBeNull();
  });
});

describe("Relaunched Belgian Paprika and Xandres product pages",()=>{
  const paprika="https://www.paprika-shopping.be/nl/products/blouse-met-tuniekhals-en-zebraprint-h26t000232";
  const variant="56072514994516";
  const selected=paprika+"?variant="+variant;
  const endpoint=paprika+".js";
  const blue="https://www.paprika-shopping.be/cdn/shop/files/fixture-blue-packshot-front.png?v=1781878190";
  const red=blue.replace("blue","red");
  const sample={id:123,handle:"blouse-met-tuniekhals-en-zebraprint-h26t000232",title:"Blouse met tuniekhals",vendor:"Example brand",type:"Blouses",
    options:[{name:"Kleur",position:1,values:["Blue","Red"]},{name:"Maat",position:2,values:["46"]}],
    variants:[{id:56072514994516,options:["Blue","46"],featured_image:{src:blue+"&width=500"}},{id:56072514994517,options:["Red","46"],featured_image:{src:red}}],
    featured_image:red,images:[red,blue+"&width=500"]};
  it("recognises the current Belgian host and scopes the optional public Ajax route",()=>{
    expect(retailerUrl(selected)?.retailer).toBe("paprika");
    expect(retailerUrl(selected.replace("paprika-shopping.be","paprika-shopping.be.example.org"))).toBeNull();
    expect(shopifyProductEndpoint(new URL(selected),"paprika")?.href).toBe(endpoint);
    expect(shopifyProductEndpoint(new URL(selected.replace(".be/",".com/")),"paprika")).toBeNull();
    expect(shopifyProductEndpoint(new URL("https://www.paprika-shopping.be/nl/collections/blouses"),"paprika")).toBeNull();
  });
  it("keeps the selected colour, published vendor and exact original, never the default photo",async()=>{
    expect(parseShopifyProduct(sample,new URL(selected))).toMatchObject({name:"Blouse met tuniekhals",brand:"Example brand",category:"Shirts",imageUrls:[blue]});
    expect(parseShopifyProduct(sample,new URL(paprika+"?variant=999"))).toMatchObject({colors:[],imageUrls:[]});
    expect(isProductPhotoResponse(new URL(red),new URL(selected),new URL(blue))).toBe(false);
    expect(isProductPhotoResponse(new URL(blue.replace("1781878190","1781878191")),new URL(selected),new URL(blue))).toBe(false);
    const get=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(JSON.stringify(sample),{headers:{"content-type":"application/json"}})).mockResolvedValueOnce(image());
    expect(await fetchRetailerProduct(retailerUrl(selected)!,get,userDirectedRetailerAccess)).toMatchObject({sourceUrl:selected,photoStatus:"imported",brand:"Example brand"});
    expect(get.mock.calls.map(call=>String(call[0]))).toEqual([endpoint,blue]);
  });
  it("requires the exact canonical Xandres product, without inventing a CDN or API",()=>{
    for(const url of [
      "https://www.xandres.com/nl-be/products/hemd-van-organisch-katoen-wit-14621-01-0166",
      "https://www.xandres.com/nl-be/products/hemd-van-organisch-katoen-wit-ess091-01-0161",
      "https://www.xandres.com/nl-nl/products/blouse-met-contrasterende-strepen-blauw-61806-01-2486",
    ]){
      const og=(canonical:string)=>'<meta property="og:url" content="'+canonical+'"><meta property="og:type" content="product"><meta property="og:title" content="Hemd van organisch katoen"><meta property="og:image" content="/fixture-front.jpg">';
      expect(parseProduct(og(url),new URL(url))?.imageUrls).toEqual([new URL("/fixture-front.jpg",url).href]);
      expect(parseProduct(og(url.replace(/-\d{4}$/,"-9999")),new URL(url))).toBeNull();
      expect(shopifyProductEndpoint(new URL(url),"xandres")).toBeNull();
    }
  });
});

describe("Foot Locker exact published resolution fallback",()=>{
  const page="https://www.footlocker.be/nl/product/nike-air-max-tuned-1-heren-schoenen/314206535404.html";
  const root="https://assets.footlocker.com/is/image/FLDM/314206535404_01?bfc=on&fmt=webp-alpha";
  const original=root+"&scl=1",small=root+"&wid=500&hei=500",medium=root+"&wid=800&hei=800";
  const large=root+"&wid=1200&hei=1200",largest=root+"&wid=1600&hei=1600";
  const html=jsonld({"@type":"Product",name:"Nike Air Max Tuned 1 shoes",url:page,image:[small,medium,large,largest]});
  it("tries the original and the largest published eligible rendition of exactly that view",()=>{
    expect(parseProduct(html,new URL(page))?.imageUrls).toEqual([original,largest]);
    expect(parseProduct(jsonld({"@type":"Product",name:"Shoes",url:page,image:[small,medium]}),new URL(page))?.imageUrls).toEqual([original]);
    expect(isProductPhotoResponse(new URL(largest),new URL(page),new URL(original))).toBe(true);
    for(const bad of [small,medium,largest.replace("_01","_02"),largest.replace("314206535404","314206535405"),largest+"&layer=1"]){
      expect(isProductPhotoResponse(new URL(bad),new URL(page),new URL(original))).toBe(false);
    }
  });
  it("uses an eligible published fallback only after ordinary image unavailability",async()=>{
    const get=vi.fn<typeof fetch>().mockResolvedValueOnce(markup(html)).mockResolvedValueOnce(new Response(null,{status:404})).mockResolvedValueOnce(image(1600,1600));
    expect(await fetchRetailerProduct(retailerUrl(page)!,get,userDirectedRetailerAccess)).toMatchObject({photoStatus:"imported",photoDimensions:{width:1600,height:1600}});
    expect(get.mock.calls.map(call=>String(call[0]))).toEqual([page,original,largest]);
    const denied=vi.fn<typeof fetch>().mockResolvedValueOnce(markup(html)).mockResolvedValueOnce(new Response(null,{status:403}));
    expect(await fetchRetailerProduct(retailerUrl(page)!,denied,userDirectedRetailerAccess)).toMatchObject({photoStatus:"restricted",image:null});
    expect(denied.mock.calls.map(call=>String(call[0]))).toEqual([page,original]);
  });
});

describe("Mayerline exact redundant colour selector",()=>{
  const bare="https://www.mayerline.be/nl-be/shop-op-categorie/onze-collectie/blouses/blouse-met-strik/006168WTM.html";
  const selected=bare+"?dwvar_006168_color=WTM";
  const imageUrl="https://media.mayerline.be/may/products/images/006168WTM_70_l.jpg";
  it("accepts a canonical link without the redundant selector, not another colour or size",async()=>{
    expect(productLinkRelation([bare],new URL(selected))).toBe("exact");
    expect(sameProductSourceUrl(bare,selected)).toBe(true);
    for(const bad of [bare+"?dwvar_006168_color=BLD",selected+"&dwvar_006168_color=WTM",selected+"&variant=123",
      bare+"?dwvar_006169_color=WTM",bare.replace("006168WTM","006168BLD"),bare.replace("006168WTM.html","006168WTM42.html")]){
      expect(productLinkRelation([bare],new URL(bad))).not.toBe("exact");
      expect(sameProductSourceUrl(bare,bad)).toBe(false);
    }
    const html=jsonld({"@type":"Product",name:"Blouse met strik",url:bare,color:"White",image:imageUrl});
    expect(parseProduct(html,new URL(selected))?.imageUrls).toEqual([imageUrl]);
    const get=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null,{status:302,headers:{location:bare}})).mockResolvedValueOnce(markup(html)).mockResolvedValueOnce(image());
    expect(await fetchRetailerProduct(retailerUrl(selected)!,get,userDirectedRetailerAccess)).toMatchObject({sourceUrl:bare,photoStatus:"imported"});
    expect(get.mock.calls.map(call=>String(call[0]))).toEqual([selected,bare,imageUrl]);
  });
});

describe("ONLY exact published CDN and observed product links",()=>{
  const page="https://www.only.com/nl-be/product/15401078_127_1378573/regular-fit-overhemd-kraag-verlaagde-schoudernaden-overhemd";
  const large="https://images.only.com/15401078/5310018/002/only-onllaxyl-sstringdetailshirtwvnex-grijs.jpg?bg-color=%23f5f5f5&format=auto&key=productTile_mainImage-DESKTOP&metadata=c2p&quality=90&v=7e9b4073497c3d59a59d5c95a63422b8&width=700";
  const thumbnail=large.replace("mainImage","slideShowThumbnail").replace("quality=90","quality=80").replace("width=700","width=160");
  const other=large.replace("/5310018/","/5310019/");
  const changed=large.replace("7e9b4073497c3d59a59d5c95a63422b8","f433cc6da132ca1a12c38c6e58208eef");
  it("uses only an exact canonical product's published same-version rendition",async()=>{
    expect(retailerUrl(large,"only",true)?.retailer).toBe("only");
    expect(retailerUrl(large,"only")).toBeNull();
    expect(retailerUrl(large,"veromoda",true)).toBeNull();
    const product={"@type":"Product",name:"ONLLAXY Overhemd",url:page,color:"Feather Gray",image:thumbnail};
    const gallery='<img src="'+large+'"><img src="'+other+'"><img src="'+changed+'">';
    const html=jsonld(product)+gallery;
    expect(parseProduct(html,new URL(page))?.imageUrls).toEqual([large]);
    expect(parseProduct(jsonld({...product,url:undefined})+gallery,new URL(page))?.imageUrls??[]).toEqual([]);
    expect(parseProduct(jsonld({...product,image:[thumbnail,other]})+gallery,new URL(page))?.imageUrls??[]).toEqual([]);
    for(const bad of [thumbnail,other,changed,large.replace("/002/","/009/"),large.replace("/15401078/","/15401079/"),large+"&layer=1"]){
      expect(isProductPhotoResponse(new URL(bad),new URL(page),new URL(large))).toBe(false);
    }
    const og='<meta property="og:url" content="'+page+'"><meta property="og:title" content="ONLLAXY Overhemd"><meta property="og:image" content="'+thumbnail+'">';
    expect(parseProduct(og+gallery,new URL(page))?.imageUrls).toEqual([large]);
    expect(parseProduct(og.replace("15401078_127","15401078_128")+gallery,new URL(page))).toBeNull();
    const get=vi.fn<typeof fetch>().mockResolvedValueOnce(markup(html)).mockResolvedValueOnce(image(700,1050));
    expect(await fetchRetailerProduct(retailerUrl(page)!,get,userDirectedRetailerAccess)).toMatchObject({photoStatus:"imported",photoDimensions:{width:700,height:1050}});
    expect(get.mock.calls.map(call=>String(call[0]))).toEqual([page,large]);
  });
  it.each([
    "https://www.nameit.com/nl-be/ni-kids-all-tops/ni-kids-all-tops-shirts/hemden/oxford-overhemd-13218953_Campanula_1183899.html",
    "https://www.nameit.com/nl-be/ni-campaigns/ni-campaign-approved-by-kids/approved-by-kids/oxford-overhemd-13218953_BrightWhite.html",
    "https://www.bershka.com/be/nl/overhemd-met-lange-mouw-en-ruitenprint-c0p251466584.html",
    "https://www.marc-o-polo.com/nl-be/p/oxford-overhemd-regular-gemaakt-van-gestreept-biologisch-katoen-5000009436_4440",
  ])("recognises exact canonical product evidence at %s",(url)=>{
    const html='<meta property="og:url" content="'+url+'"><meta property="og:title" content="Overhemd"><meta property="og:image" content="/fixture-front.jpg">';
    expect(parseProduct(html,new URL(url))?.imageUrls).toEqual([new URL("/fixture-front.jpg",url).href]);
    expect(parseProduct(html.replace(url,new URL(url).origin+"/wrong"),new URL(url))).toBeNull();
  });
});

describe("Converse exact gallery and LolaLiza product paths",()=>{
  const page="https://www.converse.com/fr/shop/p/chuck-taylor-all-star-classic-unisexe/M7652C_120.html";
  const shoe="https://www.converse.com/dw/image/v2/BJJF_PRD/on/demandware.static/-/Sites-cnv-master-catalog-we/default/dw0e0d9210/images/a_107/M7652C_A_107X1.jpg?strip=false&sw=964";
  const original=shoe.split("?")[0].replace("/dw/image/v2/BJJF_PRD","");
  const listing="https://www.converse.com/fr/products/femme/sneakers-femme/converse-hautes-femme";
  const og=(url:string,name:string,photo:string,category:string)=>'<meta property="og:url" content="'+url+'"><meta property="og:type" content="product"><meta property="og:title" content="'+name+'"><meta property="og:image" content="'+photo+'"><meta property="product:category" content="'+category+'">';
  it("rejects a known category page even when it publishes product-like metadata",()=>{
    expect(parseProduct(og(listing,"Chaussures et baskets montantes pour femme",shoe,"Shoes"),new URL(listing))).toBeNull();
    expect(parseProduct(jsonld({"@type":"Product",url:listing,name:"Sneakers",image:shoe}),new URL(listing))).toBeNull();
  });
  it("recovers only the original of the exact published SKU and accepts an explicit category for an opaque model name",async()=>{
    const html=og(page,"Chuck Taylor All Star Classic",shoe,"Shoes");
    expect(parseProduct(html,new URL(page))).toMatchObject({name:"Chuck Taylor All Star Classic",category:"Shoes",imageUrls:[original,shoe]});
    expect(parseProduct(og(page.replace("M7652C","M9166"),"Chuck Taylor All Star Classic",shoe,"Shoes"),new URL(page))).toBeNull();
    expect(parseProduct(html.replace("M7652C_A","M9166_A"),new URL(page))?.imageUrls).toEqual([]);
    expect(isProductPhotoResponse(new URL(shoe),new URL(page),new URL(original))).toBe(true);
    expect(isProductPhotoResponse(new URL(original.replace("dw0e0d9210","dw1e0d9210")),new URL(page),new URL(original))).toBe(false);
    const get=vi.fn<typeof fetch>().mockResolvedValueOnce(markup(html)).mockResolvedValueOnce(image(1400,1300));
    expect(await fetchRetailerProduct(retailerUrl(page)!,get,userDirectedRetailerAccess)).toMatchObject({category:"Shoes",photoStatus:"imported"});
    expect(get.mock.calls.map(call=>String(call[0]))).toEqual([page,original]);
  });
  it("requires exact canonical product evidence for observed safe LolaLiza links",()=>{
    for(const source of [
      "https://www.lolaliza.com/be-nl/wrap-over_blouse-05702694.html",
      "https://www.lolaliza.com/be-nl/blouse_met_kant-optical_white-1115585.html",
      "https://www.lolaliza.com/be-nl/luchtige_blouse_met_fonkelende_details-black-05703333_1119.html",
    ]){
      const photo=new URL("/fixture-front.jpg",source).href;
      expect(parseProduct(og(source,"Blouse",photo,"Shirts"),new URL(source))?.imageUrls).toEqual([photo]);
      expect(parseProduct(og(source.replace(".html","99.html"),"Blouse",photo,"Shirts"),new URL(source))).toBeNull();
    }
    const category="https://www.lolaliza.com/be-nl/vetements/blouses_et_chemisiers/blouses/11056";
    expect(parseProduct(og(category,"Blouses","https://www.lolaliza.com/category.jpg","Shirts"),new URL(category))).toBeNull();
  });
});

describe("Zalando priority: exact article and published full-size gallery",()=>{
  const page="https://www.zalando.be/qs-regular-fit-stehkragen-aus-oxford-overhemd-tiefblau-qs122d0j2-k11.html";
  const selected=page+"?size=42";
  const front="https://img01.ztat.net/article/spp-media-p1/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.jpg";
  const model=front.replace(/b{32}/,"cccccccccccccccccccccccccccccccc");
  const other=front.replace(/b{32}/,"dddddddddddddddddddddddddddddddd");
  const product={"@type":"Product",name:"Regular fit Oxford overhemd",brand:{name:"QS"},color:"Dark blue",sku:"QS122D0J2-K11",image:[
    {url:model+"?imwidth=1800",caption:"On model front view"},
    {url:front+"?imwidth=200",caption:"Product only front view"},
  ]};
  const gallery='<img srcset="'+front+'?imwidth=800 800w, '+front+'?imwidth=1800 1800w" alt="Product only front view"><img src="'+other+'?imwidth=1800" alt="Product only front view">';
  const wrongOg='<meta property="og:url" content="'+page.replace("-k11.html","-a11.html")+'"><meta property="og:title" content="Red Oxford shirt"><meta property="product:color" content="Red"><meta property="og:image" content="'+other+'?imwidth=1800">';
  it("uses the exact SKU even without a product URL; isolates unrelated OG and galleries",()=>{
    const parsed=parseProduct(jsonld(product)+gallery+wrongOg,new URL(selected));
    expect(parsed).toMatchObject({name:"Regular fit Oxford overhemd",brand:"QS",category:"Shirts",colors:["#172D50"],imageUrls:[front+"?imwidth=1800",front+"?imwidth=800",model+"?imwidth=1800"]});
    expect(parseProduct(jsonld({...product,sku:"QS122D0J2-A11"})+gallery,new URL(page))).toBeNull();
    expect(parseProduct(jsonld({...product,sku:undefined})+gallery,new URL(page))).toBeNull();
    expect(parseProduct(jsonld({...product,url:page.replace("-k11.html","-a11.html")})+gallery,new URL(page))).toBeNull();
    expect(parseProduct(jsonld({...product,url:page,sku:"QS122D0J2-A11"}),new URL(page))).toBeNull();
    expect(parseProduct(jsonld(product),new URL(page+"?color=red"))).toBeNull();
    expect(parseProduct(jsonld({...product,url:"https://www.zalando.be/heren/"}),new URL("https://www.zalando.be/heren/"))).toBeNull();
  });
  it("keeps a separately published original and larger renditions, preserving filter and exact file identity",()=>{
    const html=jsonld({...product,url:page,image:[{url:front,caption:"Product only front view"},front+"?imwidth=200"]})+gallery;
    expect(parseProduct(html,new URL(page))?.imageUrls).toEqual([front,front+"?imwidth=1800"]);
    expect(isProductPhotoResponse(new URL(front+"?imwidth=1800"),new URL(page),new URL(front))).toBe(true);
    for(const bad of [other,front+"?imwidth=200",front+"?filter=packshot",front+"?imwidth=1200&crop=center"]){
      expect(isProductPhotoResponse(new URL(bad),new URL(page),new URL(front))).toBe(false);
    }
    expect(retailerUrl(front+"?imwidth=800&imwidth=1200","zalando",true)).toBeNull();
  });
  it("can return exact product metadata when photos are absent, without copying unrelated metadata",()=>{
    const html='<meta property="og:url" content="'+page+'"><meta property="og:type" content="product"><meta property="og:title" content="Oxford overhemd"><meta property="product:brand" content="QS"><meta property="product:color" content="Dark blue">';
    expect(parseProduct(html,new URL(selected))).toMatchObject({brand:"QS",category:"Shirts",colors:["#172D50"],imageUrls:[]});
    expect(parseProduct(html.replace(page,page.replace("-k11.html","-a11.html")),new URL(selected))).toBeNull();
    expect(parseProduct(jsonld({...product,color:undefined,image:[]})+wrongOg,new URL(page))).toMatchObject({colors:[],imageUrls:[]});
  });
  it("uses at most the ordinary image attempts and never retries a refused product source",async()=>{
    const html=jsonld({...product,url:page})+gallery;
    const get=vi.fn<typeof fetch>().mockResolvedValueOnce(markup(html)).mockResolvedValueOnce(image(1400,1800));
    expect(await fetchRetailerProduct(retailerUrl(selected)!,get,userDirectedRetailerAccess)).toMatchObject({name:"Regular fit Oxford overhemd",brand:"QS",sourceUrl:page,photoStatus:"imported"});
    expect(get.mock.calls.map(call=>String(call[0]))).toEqual([selected,front+"?imwidth=1800"]);
    const denied=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null,{status:403}));
    await expect(fetchRetailerProduct(retailerUrl(page)!,denied,userDirectedRetailerAccess)).rejects.toMatchObject({status:403});
    expect(denied.mock.calls.map(call=>String(call[0]))).toEqual([page]);
    const photoDenied=vi.fn<typeof fetch>().mockResolvedValueOnce(markup(html)).mockResolvedValueOnce(new Response(null,{status:403}));
    expect(await fetchRetailerProduct(retailerUrl(page)!,photoDenied,userDirectedRetailerAccess)).toMatchObject({photoStatus:"restricted",image:null});
    expect(photoDenied.mock.calls.map(call=>String(call[0]))).toEqual([page,front+"?imwidth=1800"]);
  });
});

describe("Zalando localized categories and packshot evidence",()=>{
  const page="https://www.zalando.be/polo-ralph-lauren-pet-dark-blue-po254b03r-k11.html";
  const front="https://img01.ztat.net/article/spp-media-p1/6cd9bc992f844c51a0b074ad104c536b/ad01ba08191c429d995cf1af1946cb74.jpg?filter=packshot&imwidth=1800";
  const model="https://img01.ztat.net/article/spp-media-p1/703321e0047d49bdafe366823bbc4814/39b73834864b4a41a46a8c0cbb3373ab.jpg?imwidth=1800";
  it("uses the supplied catalogue category before a brand-containing name",()=>{
    const fixture={"@type":"Product",url:page,name:"Polo Ralph Lauren Pet - dark blue",brand:"Polo Ralph Lauren",category:"Pet",color:"Dark blue",image:front};
    expect(parseProduct(jsonld(fixture),new URL(page))).toMatchObject({category:"Accessories",brand:"Polo Ralph Lauren",colors:["#172D50"]});
    expect(parseProduct(jsonld({...fixture,category:undefined}),new URL(page))?.category).toBe("Accessories");
    expect(parseProduct(jsonld({...fixture,name:"Polo Ralph Lauren",category:undefined}),new URL(page))?.category).toBeUndefined();
  });
  it("prefers an accepted published packshot hint without admitting a thumbnail or an unrelated asset",()=>{
    const fixture={"@type":"Product",url:page,name:"Polo Ralph Lauren Pet",image:[model,front]};
    expect(parseProduct(jsonld(fixture),new URL(page))?.imageUrls).toEqual([front,model]);
    expect(parseProduct(jsonld({...fixture,image:[model,front.replace("1800","156")]}),new URL(page))?.imageUrls).toEqual([model]);
    const unrelated='<img src="'+front+'" alt="Product only front view">';
    expect(parseProduct(jsonld({...fixture,image:[model]})+unrelated,new URL(page))?.imageUrls).toEqual([model]);
    expect(parseProduct(jsonld({...fixture,image:[{url:front,caption:"On model front view"},{url:model,caption:"Product only front view"}]}),new URL(page))?.imageUrls).toEqual([model,front]);
  });
});
