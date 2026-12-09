import { jpegFixture } from "../supabase/functions/import-wardrobe-product/image-fixtures.ts";
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseProduct, parseShopifyProduct, retailerUrl, inferColors, inferTitleColors, shopifyProductEndpoint, isProductPhotoResponse } from '../supabase/functions/import-wardrobe-product/product.ts';
import { mayerlineProductCode, mayerlineImageAsset, mayerlinePhotoSource } from '../supabase/functions/import-wardrobe-product/mayerline-photo.ts';
import { fetchRetailerProduct as importWithRights, fetchWardrobeProduct, readBoundedPrefix } from '../supabase/functions/import-wardrobe-product/fetch-product.ts';
import { createUserDirectedImportHandler, userDirectedRetailerAccess } from '../supabase/functions/import-wardrobe-product/handler.ts';
import { retailers } from '../supabase/functions/import-wardrobe-product/retailers.ts';
import { CATALOG_RETAILER_NAMES } from '../packages/shared/src/retailer-directory.ts';
import { normalizeProductSourceUrl, normalizePrivateImportRequestUrl as clientPullbearRequest, sameProductSourceUrl, matchesImportedProductRequest } from '../packages/shared/src/product-source.ts';
import {suggestProductFromLink as pullbearLinkHint} from '../packages/shared/src/product-link-hints.ts';
import { productSourceUrl, normalizePrivateImportRequestUrl as edgePullbearRequest, productLinkRelation as pullbearRelation, hasMeaningfulProductVariant as pullbearVariant } from '../supabase/functions/import-wardrobe-product/product-evidence.ts';

// Offline fixtures exercise the actual importer; they do not prove live retailer access.
const jsonld = (data: unknown) => '<script type="application/ld+json">' + JSON.stringify(data) + '</script>';
const garment = (overrides = {}) => ({ '@type':'Product', name:'Blue striped Oxford shirt', brand:{name:'Sample brand'}, color:'Light blue / white', image:'/product-front.jpg', ...overrides });
for (const [id, shop] of Object.entries(retailers)) {
  test(shop.name + ': host and structured product fixture', () => {
    for (const host of shop.pages) {
      assert.equal(retailerUrl('https://'+host+'/item')?.retailer,id);
      assert.equal(retailerUrl('https://'+host+'.example.org/item'),null);
      assert.equal(retailerUrl('https://'+host+':444/item'),null);
    }
    for (const host of shop.images) assert.equal(retailerUrl(host==="images.hackett.com"?"https://images.hackett.com/dw/image/v2/BLRQ_PRD/on/demandware.static/-/Sites-hkt-master-catalog/default/dw5919a9b7/images/hi-res/HM309361_513_01_MO.jpg?q=60&sw=600":host==="cdn.sarenza.cloud"?"https://cdn.sarenza.cloud/_img/productsv4/0000226179/0000226179_596890_09.jpg":host==="assets.vans.eu"?"https://assets.vans.eu/images/t_img/c_fill%2Cg_center%2Cf_auto%2Ch_2500%2Cw_2000/v1751996223/VN000D3HY28-HERO/Old-Skool-Shoes-VANS-Black-HERO.jpg":host==="assets.timberland.eu"?"https://assets.timberland.eu/images/t_img/f_auto%2Ch_1300%2Ce_sharpen%3A60%2Cw_1300/dpr_2.0/v1712583859/TB110061713-ALT4/Timberland-Premium-6Inch-Waterproof-Boot-for-Men-in-Yellow-TBL-Yellow-ALT4.png":host==="media.columbia.com"?"https://media.columbia.com/i/columbia/2071215_013_f_om?fmt=auto&h=806&w=768":host==="static.kiabi.be"?"https://static.kiabi.be/images/wit-recht-overhemd-wit-xe383_2_hd1.jpg?width=800":host==="cdn.media.amplience.net"&&id==="clarks"?"https://cdn.media.amplience.net/i/clarks/26188312_GW_4?fmt=auto&img404=imageNotFound&qlt=75&w=2088":host==="assets.thenorthface.eu"?"https://assets.thenorthface.eu/images/t_img/c_fill%2Cf_auto%2Ch_2500%2Ce_sharpen%3A60%2Cw_2000/v1778683660/NF0A3C8DRH1-HERO/Mens-1996-Retro-Nuptse-Jacket-TNF-Burgundy-CrushTNF-Black-HERO.jpg":host==="imageseu.lee.com"?"https://imageseu.lee.com/is/image/EULee/112118455_1?%24PDP24-XXLARGE%24=&fit=crop":host==="imageseu.wrangler.com"?"https://imageseu.wrangler.com/is/image/EUWrangler/112386860_1?%24PDP24-XXLARGE%24=&fit=crop":host==="xcdn.next.co.uk"?"https://xcdn.next.co.uk/common/items/default/default/itemimages/3_4Ratio/product/lge/F30002s7.jpg?im=Resize%2Cwidth%3D750":host==="lscoglobal.scene7.com"?"https://lscoglobal.scene7.com/is/image/lscoglobal/MB_00501-0165_LSE_CM_D1?fit=crop%2C1&fmt=jpeg&hei=2500&op_usm=0.6%2C0.6%2C8&qlt=70&resMode=sharp2&wid=2000":host==="cdn.aboutstatic.com"?"https://cdn.aboutstatic.com/file/images/d8f05c32a98bbeac6593c3df5eacbcb1.jpg?brightness=0.96&height=480&quality=75&trim=1&width=360":host==="image1.lacoste.com"?"https://image1.lacoste.com/dw/image/v2/AAQM_PRD/on/demandware.static/Sites-BE-Site/Sites-master/nl_BE/dwc4521a78/L1212_59X_20.jpg?impolicy=pctp&imwidth=320":host==="media.mango.com"?"https://media.mango.com/is/image/punto/37017935-50-900?wid=2048":host==="images.only.com"?"https://images.only.com/15401078/5310018/002/only-onllaxyl-sstringdetailshirtwvnex-grijs.jpg?bg-color=%23f5f5f5&format=auto&key=productTile_mainImage-DESKTOP&metadata=c2p&quality=90&v=7e9b4073497c3d59a59d5c95a63422b8&width=700":host==="media.mayerline.be"?"https://media.mayerline.be/may/products/images/001736BLD_70_l.jpg":host==="assets.footlocker.com"?"https://assets.footlocker.com/is/image/FLDM/314206535404_01?bfc=on&fmt=webp-alpha&scl=1":host==="checkout.selected.com"?"https://checkout.selected.com/dw/image/v2/BDTC_PRD/on/demandware.static/-/Sites-pim-catalog/default/dw42e93f21/pim-static/SL/16101696/16101696_ChocolateChip_1310601_003.jpg?sm=fit&strip=false&sw=1730":host==="cdn.media.amplience.net"&&id==="primark"?"https://cdn.media.amplience.net/i/primark/991183046804_05":host==="cdn.media.amplience.net"?"https://cdn.media.amplience.net/i/carhartt_wip/I034525_01_35-ST-01?%24ST%24=&fmt=auto&qlt=default&w=3840":host==="assets.digitalcontent.marksandspencer.app"?"https://assets.digitalcontent.marksandspencer.app/images/w_2560%2Cq_auto%2Cf_auto/SD_01_T38_5324_FS_X_EC_0/Embellished-Funnel-Neck-Knitted-Top":'https://'+host+'/image.jpg',id,true)?.retailer,id);
    const page = new URL('https://'+shop.pages[0]+(id==='zalando'?'/fixture-blue-shirt-qs122d0j2-k11.html':'/product'));
    const product = parseProduct(jsonld(garment(id==='zalando'?{url:page.href}:{})),page);
    assert.equal(product?.name,'Blue striped Oxford shirt');
    assert.equal(product?.brand,'Sample brand');
    assert.deepEqual(product?.colors,['#A9C9E9','#FFFFFF']);
    assert.equal(product?.category,'Shirts');
    assert.equal(product?.pattern,'striped');
    assert.deepEqual(product?.imageUrls,[new URL('/product-front.jpg',page).href]);
  });
}
const page = new URL('https://www.brooklyn.be/products/shirt?color=blue');
test('reject unrelated Product data on a product page', () => {
  assert.equal(parseProduct(jsonld(garment({url:'/other-product'})),page),null);
});
test('exact product variant uses its own color, brand and image', () => {
  const group = {'@type':'ProductGroup',name:'Oxford shirt',brand:{name:'Parent brand'},url:'/products/shirt',hasVariant:[garment({url:'/products/shirt?color=red',color:'Red',image:'/red.jpg'}),garment({url:undefined,offers:{url:'https://brooklyn.be/products/shirt?color=blue'},color:'Blue',image:'/blue.jpg',brand:undefined})]};
  const product = parseProduct(jsonld([garment({url:'/other-product'}),group])+'<meta property="og:image" content="/red.jpg">',page);
  assert.equal(product?.brand,'Parent brand');
  assert.deepEqual(product?.colors,inferColors('Blue'));
  assert.deepEqual(product?.imageUrls,['https://www.brooklyn.be/blue.jpg']);
});
test('unresolved variant does not use a different color or photo', () => {
  const result = parseProduct(jsonld(garment({url:'/products/shirt?color=red',color:'Red',image:'/red.jpg'})),page);
  assert.deepEqual(result?.colors,[]);
  assert.deepEqual(result?.imageUrls,[]);
});
test('a color suffix overrides a collection name, Dutch inflection is recognized', () => {
  assert.deepEqual(inferTitleColors('Pink Serial T-shirt - White'),['#FFFFFF']);
  assert.deepEqual(inferTitleColors('Oxford shirt \u2013 Light blue / white | Store'),['#A9C9E9','#FFFFFF']);
  assert.deepEqual(inferColors('witte en blauwe strepen'),['#FFFFFF',...inferColors('blue')]);
});
test('explicit product path may supply color missing in metadata', () => {
  const url = new URL('https://www.armedangels.com/en-us/products/rib-knit-sweater-frosted-rose');
  assert.deepEqual(parseProduct(jsonld(garment({url:url.href,name:'Rib knit sweater',color:undefined})),url)?.colors,['#F1C5D1']);
});
test('truncated pages require exact identity', () => {
  assert.equal(parseProduct(jsonld(garment()),page,{requireExplicitIdentity:true}),null);
  assert.ok(parseProduct(jsonld(garment({url:page.href})),page,{requireExplicitIdentity:true}));
});
test('Shopify unknown variant stays unselected', () => {
  const data = {id:123,handle:'shirt',title:'Red Oxford shirt',type:'Shirt',vendor:'Example',options:[{name:'Color',position:1,values:['Red','Blue']}],variants:[{id:12,options:['Red'],featured_image:{src:'/red.jpg'}},{id:13,options:['Blue'],featured_image:{src:'/blue.jpg'}}],featured_image:'/red.jpg',images:['/red.jpg','/blue.jpg']};
  const url = new URL('https://colorfulstandard.com/products/shirt?variant=99');
  assert.deepEqual(parseShopifyProduct(data,url)?.colors,[]);
  assert.deepEqual(parseShopifyProduct(data,url)?.imageUrls,[]);
  url.searchParams.set('variant','13');
  assert.deepEqual(parseShopifyProduct(data,url)?.colors,inferColors('Blue'));
  assert.deepEqual(parseShopifyProduct(data,url)?.imageUrls,['https://colorfulstandard.com/blue.jpg']);
});
test('retailer directory matches the server catalog', () => {
  assert.deepEqual([...CATALOG_RETAILER_NAMES].sort(),Object.values(retailers).map(x=>x.name).sort());
});
test('shared and server source URL normalization preserve variant and remove tokens', () => {
  const link='https://www.brooklyn.be/products/shirt?variant=13&token=secret&utm_source=x&dwvar_A1_color=BLUE#details';
  assert.equal(normalizeProductSourceUrl(link),'https://www.brooklyn.be/products/shirt?variant=13&dwvar_A1_color=BLUE');
  assert.equal(normalizeProductSourceUrl(link),productSourceUrl(link));
  for(const unsafe of ['javascript:alert(1)','http://www.brooklyn.be/shirt','https://user:pass@www.brooklyn.be/shirt','https://www.brooklyn.be:444/shirt']) assert.equal(normalizeProductSourceUrl(unsafe),null);
});
const htmlResponse = (body:string) => new Response(body,{headers:{'content-type':'text/html'}});
const target = {retailer:'e5',url:new URL('https://www.e5.be/products/shirt')};
test('legacy image/jpg accepted only if JPEG bytes agree; no cookies or auth forwarded',async()=>{
  const jpeg = jpegFixture();
  const urls:string[]=[];
  const mock:typeof fetch = async(input,init)=>{
    const url=String(input); urls.push(url);
    assert.equal(init?.redirect,'manual');
    const headers=new Headers(init?.headers); assert.equal(headers.has('authorization'),false); assert.equal(headers.has('cookie'),false);
    if(url.endsWith('.jpg')) return new Response(jpeg,{headers:{'content-type':'image/jpg'}});
    return htmlResponse(jsonld(garment({url:target.url.href})));
  };
  const result=await fetchRetailerProduct(target,mock);
  assert.deepEqual(result.image,{contentType:'image/jpeg',base64:Buffer.from(jpeg).toString('base64')});
  assert.equal(urls.length,2);
});
test('invalid JPEG bytes are not retained',async()=>{
  const mock:typeof fetch = async(input)=> String(input).endsWith('.jpg') ? new Response('not an image',{headers:{'content-type':'image/jpg'}}) : htmlResponse(jsonld(garment({url:target.url.href})));
  assert.equal((await fetchRetailerProduct(target,mock)).image,null);
});
test('bounded prefix cancels the stream and limits bytes',async()=>{
  let canceled=false;
  const stream=new ReadableStream<Uint8Array>({start(controller){controller.enqueue(new Uint8Array(10));},cancel(){canceled=true;}});
  const result=await readBoundedPrefix(new Response(stream),5);
  assert.equal(result.bytes.length,5); assert.equal(result.truncated,true); assert.equal(canceled,true);
});
test('oversized HTML can use complete exact product metadata, not an anonymous product',async()=>{
  const pad=' '.repeat(2_500_100);
  const mock:typeof fetch = async()=>htmlResponse(jsonld(garment({url:target.url.href,image:undefined}))+pad);
  assert.equal((await fetchRetailerProduct(target,mock)).name,'Blue striped Oxford shirt');
  await assert.rejects(fetchRetailerProduct(target,async()=>htmlResponse(jsonld(garment({image:undefined}))+pad)),/not_a_product/);
});
test('redirect to unknown host is refused without contacting it',async()=>{
  let requests=0;
  const mock:typeof fetch = async()=>{requests++; return new Response(null,{status:302,headers:{location:'https://www.e5.be.example.org/item'}});};
  await assert.rejects(fetchRetailerProduct(target,mock),/Unsupported host/);
  assert.equal(requests,1);
});
test('no alternate-route retry after Shopify access-denied',async()=>{
  let requests=0;
  const mock:typeof fetch = async()=>{requests++;return new Response(null,{status:403});};
  await assert.rejects(fetchRetailerProduct({retailer:'colorfulstandard',url:new URL('https://colorfulstandard.com/products/shirt')},mock),/Retailer unavailable/);
  assert.equal(requests,1);
});


test("opaque image filenames use local graph references and inert gallery labels",()=>{
  const page = new URL("https://www.brooklyn.be/products/oxford-shirt");
  const data={"@graph":[
    {"@type":"Product",name:"Blue Oxford shirt",url:page.href,image:[{"@id":"#a"},{"@id":"#b"}]},
    {"@type":"ImageObject","@id":"#a",contentUrl:"/opaque-a.jpg"},
    {"@type":"ImageObject","@id":"#b",contentUrl:"/opaque-b.jpg"},
    {"@type":"ImageObject","@id":"#other",contentUrl:"/other.jpg"}
  ]};
  const gallery='<script type="application/json">'+JSON.stringify([{src:"/opaque-a.jpg",shot_type:"model front"},{src:"/opaque-b.jpg",image_type:"packshot",view_type:"front"}])+'</script>';
  assert.deepEqual(parseProduct(jsonld(data)+gallery,page)?.imageUrls,["https://www.brooklyn.be/opaque-b.jpg","https://www.brooklyn.be/opaque-a.jpg"]);
});


// Offline synthetic responses, not permission to contact a real retailer.
function fetchRetailerProduct(target:Parameters<typeof importWithRights>[0],fetcher:typeof fetch){return importWithRights(target,fetcher,userDirectedRetailerAccess);}

// ASICS uses extensionless Scene7 asset names and query presets, not JPEG
// filenames. Exact article/colour matching excludes the tiny swatch and other variants.
const asicsPage=new URL("https://www.asics.com/be/nl-be/gel-1130/p/1203A609-115.html");
const asicsAsset="https://images.asics.com/is/image/asics/1203A609_115_SL_LT_GLB";
const asicsCanonical='<link rel="canonical" href="'+asicsPage.href+'">';
const asicsMarkup=asicsCanonical+'<title>GEL-1130 | Unisex | White/Storm Cloud | Unisex SportStyle schoenen | ASICS BE</title><img src="'+asicsAsset+'?$colourSwatch$"><img src="'+asicsAsset+'?$sfcc-product$"><img src="https://images.asics.com/is/image/asics/1203A609_999_SL_LT_GLB?$sfcc-product$">';
test("ASICS exact product and colour, high resolution, no swatch",()=>{
 const parsed=parseProduct(asicsMarkup,asicsPage,{requireExplicitIdentity:true});
 assert.ok(parsed);assert.equal(parsed.name,"GEL-1130");assert.equal(parsed.brand,"ASICS");assert.equal(parsed.category,"Shoes");assert.deepEqual(parsed.colors,["#FFFFFF","#34465B"]);assert.equal(parsed.imageUrls[0],asicsAsset+"?scl=1&fmt=jpg");
 assert.ok(parsed.imageUrls.every(value=>new URL(value).pathname===new URL(asicsAsset).pathname&&!/swatch/i.test(value)));
 assert.equal(parseProduct(asicsMarkup.replace(asicsCanonical,""),asicsPage),null);
 assert.equal(parseProduct(asicsMarkup.replace(asicsCanonical,'<link rel="canonical" href="'+asicsPage.href.replace("-115","-999")+'">'),asicsPage),null);
 assert.equal(parseProduct(asicsMarkup.replaceAll("?$sfcc-product$","?$colourSwatch$"),asicsPage),null);
});
test("ASICS full import retrieves exact original and keeps quality checks",async()=>{
 const calls:string[]=[];
 const result=await fetchRetailerProduct(retailerUrl(asicsPage.href)!,async(input,init)=>{
  const value=String(input);calls.push(value);assert.equal(init?.credentials,"omit");
  if(value===asicsPage.href)return htmlResponse(asicsMarkup);
  assert.equal(value,asicsAsset+"?scl=1&fmt=jpg");return new Response(jpegFixture(),{headers:{"content-type":"image/jpeg"}});
 });
 assert.equal(result.image?.contentType,"image/jpeg");assert.equal(result.sourceUrl,asicsPage.href);assert.equal(calls.length,2);
});

// Independent seller recovery is deliberately limited to an exact manufacturer
// colour article and a normal user-initiated request.
const originalAsics = retailerUrl("https://www.asics.com/be/nl-be/gel-1130/p/1203A609-115.html")!;
const notreProduct = "https://www.notre-shop.com/products/gel-1130-sneaker-in-white-storm-cloud.js";
const notrePhoto = "https://www.notre-shop.com/cdn/shop/files/1203A609-115-front.jpg";
const notrePayload = (sku="1203A609-115-55") => ({
  id: 101, handle: "gel-1130-sneaker-in-white-storm-cloud", vendor:"ASICS",
  title:"GEL-1130 White / Storm Cloud", type:"Sneakers",
  variants:[{id:201,sku,options:["5.5"]},{id:202,sku:"1203A609-115-60",options:["6"]}],
  options:[{name:"Size",position:1,values:["5.5","6"]}],
  featured_image:notrePhoto,images:[notrePhoto]
});
const notreJson=(sku?:string)=>new Response(JSON.stringify(notrePayload(sku)),{headers:{"content-type":"application/json"}});
test("ASICS HTTP 403 can resolve an independent exact-article product without another ASICS request",async()=>{
  const calls:string[]=[];
  const fetcher:typeof fetch=async(input,init)=>{
    const u=String(input);calls.push(u);
    assert.equal(new Headers(init?.headers).get("authorization"),null);
    if(u===originalAsics.url.href)return new Response(null,{status:403});
    if(u===notreProduct)return notreJson();
    if(u===notrePhoto)return new Response(jpegFixture(),{headers:{"content-type":"image/jpeg"}});
    throw new Error("Unexpected URL");
  };
  const result=await fetchWardrobeProduct(originalAsics,fetcher,userDirectedRetailerAccess,{includePhoto:true,allowIndependentSource:true});
  assert.equal(result.sourceUrl,originalAsics.url.href);
  assert.equal(new URL(result.matchedSourceUrl!).hostname,"www.notre-shop.com");
  assert.equal(result.brand,"ASICS");
  assert.equal(result.category,"Shoes");
  assert.equal(result.image?.contentType,"image/jpeg");
  assert.deepEqual(calls,[originalAsics.url.href,notreProduct,notrePhoto]);
});
test("ASICS independent lookup rejects a different colour, and does not fetch its images",async()=>{
  let calls=0;
  const fetcher:typeof fetch=async()=>++calls===1?new Response(null,{status:403}):notreJson("1203A609-999-55");
  await assert.rejects(fetchWardrobeProduct(originalAsics,fetcher,userDirectedRetailerAccess,{allowIndependentSource:true}),/Retailer unavailable/);
  assert.equal(calls,2);
});
test("ASICS alternate lookup is opt-in and does not run after a rights stop or rate limit",async()=>{
  for(const [enabled,status,headers] of [[false,403,{}],[true,429,{}],[true,403,{"tdm-reservation":"1"}]] as const){
    let calls=0;
    const fetcher:typeof fetch=async()=>{calls++;return new Response(null,{status,headers});};
    await assert.rejects(fetchWardrobeProduct(originalAsics,fetcher,userDirectedRetailerAccess,{allowIndependentSource:enabled}));
    assert.equal(calls,1);
  }
});
test("ASICS independent search accepts one exact candidate and rejects ambiguous matches",async()=>{
  const other=retailerUrl("https://www.asics.com/be/nl-be/gel-1130/p/1203A609-999.html")!;
  let calls=0;
  const fetcher:typeof fetch=async(input)=>{
    calls++;
    if(calls===1)return new Response(null,{status:403});
    const search=new URL(String(input));
    assert.equal(search.hostname,"www.notre-shop.com");
    assert.equal(search.searchParams.get("q"),"1203A609-999");
    return new Response(JSON.stringify({resources:{results:{products:[{vendor:"ASICS",handle:"first"},{vendor:"ASICS",handle:"second"}]}}}),{headers:{"content-type":"application/json"}});
  };
  await assert.rejects(fetchWardrobeProduct(other,fetcher,userDirectedRetailerAccess,{allowIndependentSource:true}),/Retailer unavailable/);
  assert.equal(calls,2);
});

test("Shopify explicit colour selectors never silently select the default gallery",()=>{
  const page="https://colorfulstandard.com/products/oxford-shirt";
  const red="https://cdn.shopify.com/red-front.jpg",blue="https://cdn.shopify.com/blue-front.jpg";
  const data={id:123,handle:"oxford-shirt",title:"Oxford Shirt",vendor:"Example",type:"Shirt",
    options:[{name:"Color",position:1,values:["Red","Polar Blue"]}],variants:[
      {id:101,sku:"RED-S",options:["Red"],featured_image:{src:red}},
      {id:102,sku:"BLUE-M",options:["Polar Blue"],featured_image:{src:blue}}],featured_image:red,images:[red,blue]};
  for(const query of ["?VARIANT=102","?color=polar-blue","?sku=BLUE-M","?variant=102&colour=Polar%20Blue"]){
    const value=parseShopifyProduct(data,new URL(page+query));
    assert.deepEqual(value?.colors,["#A9C9E9"]);
    assert.deepEqual(value?.imageUrls,[blue]);
  }
  for(const query of ["?color=green","?colorid=102","?variant=102&color=red","?sku=RED-S&variant=102","?variant=102&VARIANT=101"]){
    const value=parseShopifyProduct(data,new URL(page+query));
    assert.deepEqual(value?.colors,[]);assert.deepEqual(value?.imageUrls,[]);
  }
});
test("Shopify same-file original recovery keeps its version and largest published fallback",()=>{
  const page=new URL("https://colorfulstandard.com/products/oxford-shirt");
  const source="https://cdn.shopify.com/s/files/1/0123/4567/8910/files/blue-packshot-front.jpg?v=1796560000";
  const data=(images:string[])=>({id:123,handle:"oxford-shirt",title:"Oxford Shirt",type:"Shirt",featured_image:images[0],images});
  assert.deepEqual(parseShopifyProduct(data([source+"&width=320"]),page)?.imageUrls,[source]);
  assert.deepEqual(parseShopifyProduct(data([source+"&width=800",source+"&width=1600"]),page)?.imageUrls,[source,source+"&width=1600",source+"&width=800"]);
  assert.deepEqual(parseShopifyProduct(data([source+"&width=1600&crop=center"]),page)?.imageUrls,[source+"&width=1600&crop=center"]);
});

test("opaque image redirect cannot silently replace the exact product image",async()=>{
 const target=retailerUrl("https://www.brooklyn.be/products/shirt")!;
 const calls:string[]=[];
 const result=await fetchRetailerProduct(target,async(input)=>{
   const u=String(input);calls.push(u);
   if(u===target.url.href)return htmlResponse(jsonld(garment({image:["/opaque-one.jpg","/opaque-two.jpg"]})));
   if(u.endsWith("/opaque-one.jpg"))return new Response(null,{status:302,headers:{location:"/unrelated.jpg"}});
   return new Response(jpegFixture(1200,1800),{headers:{"content-type":"image/jpeg"}});
 });
 assert.equal(result.photoStatus,"imported");
 assert.deepEqual(result.photoDimensions,{width:1200,height:1800});
 assert.deepEqual(calls.map(value=>new URL(value).pathname),["/products/shirt","/opaque-one.jpg","/opaque-two.jpg"]);
});
test("partial product response keeps metadata and gives a bounded photo failure",async()=>{
 const target=retailerUrl("https://www.brooklyn.be/products/shirt")!;
 for(const [status,photoStatus] of [[403,"restricted"],[404,"unavailable"]] as const){
   let calls=0;
   const result=await fetchRetailerProduct(target,async()=>++calls===1?htmlResponse(jsonld(garment())):new Response(null,{status}));
   assert.equal(result.name,"Blue striped Oxford shirt");assert.equal(result.image,null);assert.equal(result.photoStatus,photoStatus);assert.equal(calls,2);
 }
});

test('Mayerline: exact published ImageKit path, no colour or fallback substitution',()=>{
  const page=new URL('https://www.mayerline.be/nl-be/shop-ameline/onze-collectie/blouses/loose-fit-blouse-met-pofmouw/001736BLD.html');
  const wrapped=new URL('https://media.mayerline.be/ik-seo/may/products/images/001736BLD_70_l/tr%3Adi-%40%40may%40%40products%40%40images%40%40404.jpg%2Cw-300/loose-fit-blouse-met-pofmouw.jpg');
  const original='https://media.mayerline.be/may/products/images/001736BLD_70_l.jpg';
  assert.equal(mayerlineProductCode(page),'001736BLD');
  assert.equal(mayerlinePhotoSource(wrapped,page)?.href,original);
  assert.equal(mayerlinePhotoSource(new URL(original),page)?.href,original);
  assert.equal(mayerlinePhotoSource(new URL(wrapped.href.replace('001736BLD','001736WTM')),page),null);
  assert.equal(mayerlinePhotoSource(wrapped,new URL(page.href+'?dwvar_001736_color=WTM')),null);
  assert.equal(mayerlinePhotoSource(wrapped,new URL(page.href+'?dwvar_001736_color=BLD'))?.href,original);
  assert.equal(mayerlinePhotoSource(wrapped,new URL(page.href+'?dwvar_001736_color=BLD&dwvar_001736_color=BLD')),null);
  assert.equal(mayerlinePhotoSource(wrapped,new URL(page.href+'?variant=123')),null);
  assert.equal(mayerlinePhotoSource(wrapped,new URL(page.href.replace('001736BLD.html','001736BLD42.html')))?.href,original);
  assert.equal(mayerlineProductCode(new URL(page.href.replace('www.mayerline.be','example.org'))),null);
  assert.equal(mayerlineProductCode(new URL(page.href.replace('/shop-ameline/','/search/'))),null);
  assert.equal(mayerlineImageAsset(new URL(wrapped.href.replace('w-300','w-300%2Cfo-auto'))),null);
  assert.equal(mayerlineImageAsset(new URL(wrapped.href.replace('%40%40may','%40%40other'))),null);
  assert.equal(mayerlineImageAsset(new URL(wrapped.href.replace('/ik-seo/may/','/ik-seo/other/'))),null);
  assert.equal(mayerlineImageAsset(new URL(original+'?width=300')),null);
  assert.equal(mayerlineImageAsset(new URL(original.replace('001736BLD_70_l','404'))),null);
  assert.equal(mayerlineImageAsset(new URL(wrapped.href.replace('media.mayerline.be','media.mayerline.be.example.org'))),null);
  assert.equal(mayerlineImageAsset(new URL(wrapped.href.replace('001736BLD_70_l','001736BLD_10_l_model'))),'001736BLD_10_l_model');
  const model=wrapped.href.replace('_70_l','_10_l_model');
  const html=jsonld(garment({url:page.href,image:model}))+'<img src="'+wrapped.href+'"><img src="'+wrapped.href.replace('001736BLD','001736WTM')+'">';
  assert.deepEqual(parseProduct(html,page)?.imageUrls,[original,original.replace('_70_l','_10_l_model')]);
  assert.equal(isProductPhotoResponse(new URL(original),page,wrapped),true);
  assert.equal(isProductPhotoResponse(wrapped,page,new URL(original)),false);
});
test('Paprika: only the current Belgian host gets the optional Ajax route',()=>{
  const page=new URL('https://www.paprika-shopping.be/nl/products/blouse-met-tuniekhals-en-zebraprint-h26t000232?variant=56072514994516');
  assert.equal(retailerUrl(page.href)?.retailer,'paprika');
  assert.equal(shopifyProductEndpoint(page,'paprika')?.href,page.origin+page.pathname+'.js');
  assert.equal(shopifyProductEndpoint(new URL(page.href.replace('.be/','.com/')),'paprika'),null);
  const blue=page.origin+'/cdn/shop/files/fixture-blue-packshot-front.png?v=1781878190',red=blue.replace('blue','red');
  const product={id:123,handle:'blouse-met-tuniekhals-en-zebraprint-h26t000232',title:'Blouse',vendor:'Example',options:[{name:'Kleur',position:1,values:['Blue','Red']}],variants:[{id:56072514994516,options:['Blue'],featured_image:{src:blue+'&width=500'}},{id:56072514994517,options:['Red'],featured_image:{src:red}}],featured_image:red,images:[red,blue+'&width=500']};
  assert.deepEqual(parseShopifyProduct(product,page)?.imageUrls,[blue]);
  assert.deepEqual(parseShopifyProduct(product,new URL(page.href.replace('56072514994516','999')))?.imageUrls,[]);
});
test('PUMA and Zara: selected variants cannot borrow unscoped default colour or photos',()=>{
  for(const page of [
    new URL('https://eu.puma.com/be/nl/pd/puma-sport-logo-play-tee-men/694317?swatch=02'),
    new URL('https://www.zara.com/be/nl/relaxed-fit-overhemd-met-zakken-p04391804.html?v1=561615146'),
  ]){
    const white=page.origin+'/product-front.jpg',black=page.origin+'/black-front.jpg';
    const html=jsonld({'@type':'Product',url:page.href,name:'Shirt',image:white})+
      '<meta property="og:url" content="'+page.origin+page.pathname+'"><meta property="product:color" content="Black"><meta property="og:image" content="'+black+'"><div itemtype="https://schema.org/Product"><meta itemprop="color" content="Black"></div>';
    assert.deepEqual(parseProduct(html,page)?.colors,[]);
    assert.deepEqual(parseProduct(html,page)?.imageUrls,[white]);
  }
});

test("Shopify missing variant colour never borrows the parent gallery",()=>{
  const page=new URL("https://colorfulstandard.com/products/shirt?variant=102");
  const red="https://cdn.shopify.com/red-packshot-front.jpg",blue="https://cdn.shopify.com/blue-model-front.jpg",front="https://cdn.shopify.com/selected-packshot-front.jpg";
  const product={id:123,handle:"shirt",title:"Red Oxford shirt",options:[{name:"Size",position:1,values:["S","M"]}],
    variants:[{id:101,sku:"RED-S",options:["S"],featured_image:{src:red}},{id:102,sku:"BLUE-M",options:["M"],featured_image:{src:blue}}],
    featured_image:red,images:[red,blue,{src:front,variant_ids:[102]}]};
  assert.deepEqual(parseShopifyProduct(product,page)?.colors,[]);
  assert.deepEqual(parseShopifyProduct(product,page)?.imageUrls,[front,blue]);
  assert.deepEqual(parseShopifyProduct({...product,variants:[...product.variants,{id:"101"}]},page)?.imageUrls,[]);
  assert.deepEqual(parseShopifyProduct({...product,variants:[...product.variants,{id:"101"}]},new URL(page.origin+page.pathname+"?sku=BLUE-M"))?.imageUrls,[]);
  const withoutOwnPhoto={...product,variants:[product.variants[0],{id:102,sku:"BLUE-M",options:["M"]}],images:[red]};
  assert.deepEqual(parseShopifyProduct(withoutOwnPhoto,page)?.imageUrls,[]);
});

test("Foot Locker: largest published same-view fallback, never a small tile",()=>{
  const page=new URL("https://www.footlocker.be/nl/product/nike-air-max-tuned-1-heren-schoenen/314206535404.html");
  const root="https://assets.footlocker.com/is/image/FLDM/314206535404_01?bfc=on&fmt=webp-alpha";
  const original=root+"&scl=1",small=root+"&wid=500&hei=500",medium=root+"&wid=800&hei=800";
  const large=root+"&wid=1200&hei=1200",largest=root+"&wid=1600&hei=1600";
  const html=jsonld({"@type":"Product",name:"Shoes",url:page.href,image:[small,medium,large,largest]});
  assert.deepEqual(parseProduct(html,page)?.imageUrls,[original,largest]);
  assert.equal(isProductPhotoResponse(new URL(largest),page,new URL(original)),true);
  assert.equal(isProductPhotoResponse(new URL(medium),page,new URL(original)),false);
  assert.equal(isProductPhotoResponse(new URL(largest.replace("_01","_02")),page,new URL(original)),false);
});

test("Converse category is not a garment; exact product uses published original",()=>{
  const page=new URL("https://www.converse.com/fr/shop/p/chuck-taylor-all-star-classic-unisexe/M7652C_120.html");
  const photo="https://www.converse.com/dw/image/v2/BJJF_PRD/on/demandware.static/-/Sites-cnv-master-catalog-we/default/dw0e0d9210/images/a_107/M7652C_A_107X1.jpg?strip=false&sw=964";
  const original=photo.split("?")[0].replace("/dw/image/v2/BJJF_PRD","");
  const listing=new URL("https://www.converse.com/fr/products/femme/sneakers-femme/converse-hautes-femme");
  assert.equal(parseProduct(jsonld({"@type":"Product",url:listing.href,name:"Sneakers",image:photo}),listing),null);
  const html='<meta property="og:url" content="'+page.href+'"><meta property="og:type" content="product"><meta property="og:title" content="Chuck Taylor All Star Classic"><meta property="product:category" content="Shoes"><meta property="og:image" content="'+photo+'">';
  assert.deepEqual(parseProduct(html,page)?.imageUrls,[original,photo]);
  assert.equal(parseProduct(html,page)?.category,"Shoes");
  assert.deepEqual(parseProduct(html.replace("M7652C_A","M9166_A"),page)?.imageUrls,[]);
});

test("WE Fashion and HEMA observed article routes require exact OG identity",()=>{
  for(const [href,title,category,colour] of [
    ["https://www.wefashion.com/nl_BE/we-fashion-heren-slim-fit-overhemd-met-structuur-44942793_0100.html","Heren Slim fit overhemd met structuur","Shirts","White"],
    ["https://www.hema.com/nl-be/baby/babykleding/baby-truien-gilets/babytrui-noors-33048681.html","babytrui Noors","Sweaters","Beige"]
  ]){
    const page=new URL(href),photo=page.origin+"/fixture-product-front.jpg";
    const html='<meta property="og:url" content="'+href+'"><meta property="og:title" content="'+title+'"><meta property="og:image" content="'+photo+'"><meta property="product:color" content="'+colour+'">';
    assert.equal(parseProduct(html,page)?.category,category);
    assert.deepEqual(parseProduct(html,page)?.imageUrls,[photo]);
    assert.equal(parseProduct(html.replace(href,page.origin+"/category"),page),null);
    assert.equal(parseProduct(html.replace('<meta property="og:url" content="'+href+'">',""),page),null);
  }
});

test("Zalando exact SKU and published imwidth variants do not admit unrelated media",()=>{
  const page=new URL("https://www.zalando.be/qs-regular-fit-stehkragen-aus-oxford-overhemd-tiefblau-qs122d0j2-k11.html?size=42");
  const front="https://img01.ztat.net/article/spp-media-p1/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.jpg";
  const other=front.replace(/b{32}/,"cccccccccccccccccccccccccccccccc");
  const product={"@type":"Product",name:"Oxford shirt",sku:"QS122D0J2-K11",brand:"QS",color:"Dark blue",image:front+"?imwidth=200"};
  const gallery='<img srcset="'+front+'?imwidth=800 800w, '+front+'?imwidth=1800 1800w" alt="Product only front view"><img src="'+other+'?imwidth=1800" alt="Product only front view">';
  const unrelated='<meta property="og:url" content="'+page.href.replace("-k11.html","-a11.html")+'"><meta property="og:image" content="'+other+'?imwidth=1800">';
  assert.deepEqual(parseProduct(jsonld(product)+gallery+unrelated,page)?.imageUrls,[front+"?imwidth=1800",front+"?imwidth=800"]);
  assert.equal(parseProduct(jsonld({...product,sku:"QS122D0J2-A11"})+gallery,page),null);
  assert.equal(parseProduct(jsonld({...product,sku:undefined})+gallery,page),null);
  assert.equal(parseProduct(jsonld(product),new URL("https://www.zalando.be/heren/")),null);
  assert.equal(isProductPhotoResponse(new URL(front+"?imwidth=1800"),page,new URL(front)),true);
  assert.equal(isProductPhotoResponse(new URL(other),page,new URL(front)),false);
  assert.equal(isProductPhotoResponse(new URL(front+"?filter=packshot"),page,new URL(front)),false);
});

test("Zalando category metadata and published packshot hint remain article scoped",()=>{
  const page=new URL("https://www.zalando.be/polo-ralph-lauren-pet-dark-blue-po254b03r-k11.html");
  const model="https://img01.ztat.net/article/spp-media-p1/703321e0047d49bdafe366823bbc4814/39b73834864b4a41a46a8c0cbb3373ab.jpg?imwidth=1800";
  const packshot="https://img01.ztat.net/article/spp-media-p1/6cd9bc992f844c51a0b074ad104c536b/ad01ba08191c429d995cf1af1946cb74.jpg?filter=packshot&imwidth=1800";
  const fixture={"@type":"Product",name:"Polo Ralph Lauren Pet - dark blue",url:page.href,brand:"Polo Ralph Lauren",category:"Pet",image:[model,packshot]};
  assert.equal(parseProduct(jsonld(fixture),page)?.category,"Accessories");
  assert.equal(parseProduct(jsonld({...fixture,category:undefined}),page)?.category,"Accessories");
  assert.deepEqual(parseProduct(jsonld(fixture),page)?.imageUrls,[packshot,model]);
  assert.deepEqual(parseProduct(jsonld({...fixture,image:[model,packshot.replace("1800","156")]}),page)?.imageUrls,[model]);
});

test("Zalando: a canonical slug redirect preserves exact article identity without borrowing another colour",async()=>{
  const page=retailerUrl("https://www.zalando.be/old-description-qs122d0j2-k11.html")!;
  const canonical="https://www.zalando.be/oxford-shirt-dark-blue-qs122d0j2-k11.html";
  const photo="https://img01.ztat.net/article/spp-media-p1/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.jpg?imwidth=1800";
  const wrong=canonical.replace("-k11","-a11");
  const html=jsonld(garment({url:canonical,sku:"QS122D0J2-K11",image:photo}));
  for(const destination of [canonical,wrong]){
    const calls:string[]=[];
    const run=fetchRetailerProduct(page,async(input)=>{
      const url=String(input);calls.push(url);
      if(url===page.url.href)return new Response(null,{status:302,headers:{location:destination}});
      if(url===canonical)return htmlResponse(html);
      if(url===photo)return new Response(jpegFixture(1200,1800),{headers:{"content-type":"image/jpeg"}});
      throw new Error("Unexpected request");
    });
    if(destination===canonical){
      const result=await run;
      assert.equal(result.sourceUrl,canonical);
      assert.equal(result.photoStatus,"imported");
      assert.deepEqual(calls,[page.url.href,canonical,photo]);
    }else{
      await assert.rejects(run,/not_a_product/);
      assert.deepEqual(calls,[page.url.href]);
    }
  }
});

test("Zalando: contradictory page declarations cannot enrich exact structured metadata or substitute photos",()=>{
  const page=new URL("https://www.zalando.be/oxford-shirt-dark-blue-qs122d0j2-k11.html");
  const own="https://img01.ztat.net/article/spp-media-p1/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.jpg?imwidth=1800";
  const other=own.replace(/b{32}/,"cccccccccccccccccccccccccccccccc");
  const base='<meta property="og:url" content="'+page.href+'"><meta property="og:type" content="product"><meta property="og:title" content="Red shirt"><meta property="og:image" content="'+other+'"><meta property="product:color" content="Red">';
  const ownMarkup=jsonld({"@type":"Product",name:"Oxford shirt",url:page.href,sku:"QS122D0J2-K11",image:own});
  for(const conflict of ['<meta property="og:url" content="'+page.href.replace("-k11","-a11")+'">','<link rel="canonical" href="'+page.href.replace("-k11","-a11")+'">']){
    assert.equal(parseProduct(base+conflict,page),null);
    const result=parseProduct(ownMarkup+base+conflict,page);
    assert.equal(result?.name,"Oxford shirt");
    assert.deepEqual(result?.colors,[]);
    assert.deepEqual(result?.imageUrls,[own]);
  }
  assert.deepEqual(parseProduct(base+'<link rel="canonical" href="'+page.href.replace("oxford-shirt-dark-blue","new-description")+'">',page)?.imageUrls,[other]);
});

test("Zalando: exact media redirects are validated before another request",async()=>{
  const page=retailerUrl("https://www.zalando.be/oxford-shirt-dark-blue-qs122d0j2-k11.html")!;
  const original="https://img01.ztat.net/article/spp-media-p1/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.jpg?imwidth=1800";
  const same=original.replace("1800","1600"),wrong=original.replace(/b{32}/,"cccccccccccccccccccccccccccccccc");
  const html=jsonld(garment({url:page.url.href,sku:"QS122D0J2-K11",image:original}));
  for(const location of [same,wrong,original+"&filter=packshot"]){
    const calls:string[]=[];
    const result=await fetchRetailerProduct(page,async(input)=>{
      const url=String(input);calls.push(url);
      if(url===page.url.href)return htmlResponse(html);
      if(url===original)return new Response(null,{status:302,headers:{location}});
      if(url===same)return new Response(jpegFixture(1200,1800),{headers:{"content-type":"image/jpeg"}});
      throw new Error("Unexpected request");
    });
    assert.equal(result.photoStatus,location===same?"imported":"quality_rejected");
    assert.deepEqual(calls,location===same?[page.url.href,original,same]:[page.url.href,original]);
  }
});

// Exercise the real authenticated Edge handler, quota reservation and fetcher
// for every allowlisted retailer. No production service or retailer is called.
for(const [id,shop] of Object.entries(retailers)){
  test(shop.name+": authenticated import handler with controlled upstream responses",async()=>{
    const project="https://swatchwell-test.example.org";
    const page="https://"+shop.pages[0]+(id==="zalando"?"/fixture-blue-shirt-qs122d0j2-k11.html":"/fixture-blue-shirt");
    const photo=new URL("/fixture-product-front.jpg",page).href;
    const userId="12345678-1234-1234-1234-123456789abc";
    const requests:string[]=[];
    const handler=createUserDirectedImportHandler({projectUrl:project,anonKey:"fixture-anon",serviceKey:"fixture-service"},async(input,init)=>{
      const url=String(input);requests.push(url);
      const headers=new Headers(init?.headers);
      if(url===project+"/auth/v1/user"){
        assert.equal(headers.get("authorization"),"Bearer fixture-user");
        assert.equal(headers.get("apikey"),"fixture-anon");
        return Response.json({id:userId,email_confirmed_at:"2026-01-01T00:00:00Z"});
      }
      if(url===project+"/rest/v1/rpc/reserve_wardrobe_import"){
        assert.equal(headers.get("authorization"),"Bearer fixture-service");
        assert.deepEqual(JSON.parse(String(init?.body)),{p_user_id:userId});
        return Response.json(true);
      }
      assert.equal(headers.has("authorization"),false);
      assert.equal(headers.has("apikey"),false);
      assert.equal(init?.credentials,"omit");
      if(url===page)return htmlResponse(jsonld(garment({url:page,image:photo})));
      if(url===photo)return new Response(jpegFixture(1200,1800),{headers:{"content-type":"image/jpeg"}});
      throw new Error("Unexpected request");
    });
    const response=await handler(new Request(project+"/functions/v1/import-wardrobe-product",{
      method:"POST",headers:{Authorization:"Bearer fixture-user",Origin:"https://swatchwell.app","Content-Type":"application/json"},
      body:JSON.stringify({url:page,purpose:"private-wardrobe-v1",privateUse:true,includePhoto:true}),
    }));
    assert.equal(response.status,200);
    assert.equal(response.headers.get("access-control-allow-origin"),"https://swatchwell.app");
    const result=await response.json();
    assert.equal(result.sourceUrl,page);
    assert.equal(matchesImportedProductRequest(page,result),true);
    assert.equal(result.name,"Blue striped Oxford shirt");
    assert.equal(result.category,"Shirts");
    assert.equal(result.photoStatus,"imported");
    assert.equal(result.image.contentType,"image/jpeg");
    assert.deepEqual(result.photoDimensions,{width:1200,height:1800});
    assert.deepEqual(requests,[project+"/auth/v1/user",project+"/rest/v1/rpc/reserve_wardrobe_import",page,photo]);
  });
}

test("Mango: the published colour-specific model-free asset wins over other views and colour tiles",async()=>{
  const page=retailerUrl("https://shop.mango.com/be/nl/p/heren/overhemden/effen/100-katoenen-overhemd/37017935/50/00")!;
  const media="https://media.mango.com/is/image/punto/37017935-50-";
  const main=media+"002?wid=2048",pack=media+"900?wid=2048",detail=media+"004?wid=2048",swatch=media+"020?wid=40";
  const other=pack.replace("-50-","-99-"),otherArticle=pack.replace("37017935","37017936");
  const title="Slim-fit overhemd 100% katoen";
  const meta='<meta property="og:url" content="'+page.url.href+'"><meta property="og:title" content="'+title+'"><meta property="og:image" content="'+main+'"><meta property="product:color" content="Hemelsblauw">';
  const gallery='<img src="'+detail+'" alt="Detail van het artikel 1"><img src="'+swatch+'"><img src="'+pack+'" alt="Artikel zonder model"><img src="'+other+'" alt="Artikel zonder model"><img src="'+otherArticle+'"><img src="'+pack.replace("2048","1200")+'">';
  const parsed=parseProduct(meta+gallery,page.url);
  assert.equal(parsed?.category,"Shirts");assert.deepEqual(parsed?.colors,["#A9C9E9"]);
  assert.deepEqual(parsed?.imageUrls,[pack,pack.replace("2048","1200"),main]);
  assert.equal(parseProduct(meta.replace(page.url.href,page.url.href.replace("/50/","/99/"))+gallery,page.url),null);
  assert.deepEqual(parseProduct(jsonld(garment({url:page.url.href,image:[other,otherArticle]})),page.url)?.imageUrls,[]);
  assert.equal(retailerUrl(pack),null);assert.equal(retailerUrl(pack,"mango",true)?.retailer,"mango");
  for(const invalid of [pack+"&wid=1200",pack+"&crop=center",pack.replace("punto","other"),pack.replace("2048","0"),pack.replace("2048","6000")])assert.equal(retailerUrl(invalid,"mango",true),null);
  assert.equal(isProductPhotoResponse(new URL(pack.replace("2048","1200")),page.url,new URL(pack)),true);
  for(const invalid of [other,otherArticle,main,swatch,pack.replace("2048","40")])assert.equal(isProductPhotoResponse(new URL(invalid),page.url,new URL(pack)),false);
  const calls:string[]=[];
  const result=await fetchRetailerProduct(page,async(input)=>{
    const url=String(input);calls.push(url);
    if(url===page.url.href)return htmlResponse(meta+gallery);
    if(url===pack)return new Response(jpegFixture(1200,1800),{headers:{"content-type":"image/jpeg"}});
    throw new Error("Unexpected request");
  });
  assert.equal(result.photoStatus,"imported");assert.deepEqual(calls,[page.url.href,pack]);
});

test("ARKET and Decathlon observed product paths require canonical evidence and recognise Dutch hiking trousers",()=>{
  for(const [url,name,category,colour,expected] of [
    ["https://www.arket.com/en-eu/product/regular-oxford-shirt-bluewhite-0989216055/","Regular Oxford Shirt","Shirts","Blue/White",["#416A9B","#FFFFFF"]],
    ["https://www.decathlon.be/nl/p/wandelbroek-voor-heren-nh500-regular-bruin/327102/c259m8974717","Wandelbroek voor heren NH500 regular bruin","Trousers","Kaneelbruin",["#79573E"]]
  ] as const){
    const page=new URL(url),photo=page.origin+"/fixture-product-front.jpg";
    const html='<meta property="og:url" content="'+url+'"><meta property="og:title" content="'+name+'"><meta property="og:image" content="'+photo+'"><meta property="product:color" content="'+colour+'">';
    const result=parseProduct(html,page);
    assert.equal(result?.category,category);assert.deepEqual(result?.colors,expected);assert.deepEqual(result?.imageUrls,[photo]);
    assert.equal(parseProduct(html.replace(url,page.origin+"/category"),page),null);
  }
});

test("Lacoste exact colour identity and published large gallery; never borrow default colour",async()=>{
  const base="https://www.lacoste.com/be/nl/lacoste/heren/kleding/polos/short-sleeves/L1212-00";
  const canonical=base+"-59X.html",selected=base+".html?color=59X";
  const page=retailerUrl(selected)!;
  const media="https://image1.lacoste.com/dw/image/v2/AAQM_PRD/on/demandware.static/Sites-BE-Site/Sites-master/nl_BE/dwc4521a78/L1212_59X_20.jpg?impolicy=pctp&imwidth=";
  const small=media+"320",large=media+"1600",medium=media+"1200",other=large.replace("59X","DPD");
  const fixture={"@type":"Product",url:canonical,name:"Classic Fit L.12.12 Original Polohemd",color:"Green",image:small};
  const gallery='<img srcset="'+medium+' 1200w, '+large+' 1600w" alt="Product only front view"><img src="'+other+'">';
  assert.deepEqual(parseProduct(jsonld(fixture)+gallery,page.url)?.imageUrls,[large,medium]);
  assert.equal(parseProduct(jsonld(fixture)+gallery,page.url)?.category,"Polo shirts");
  assert.equal(parseProduct(jsonld({...fixture,url:base+"-DPD.html"}),page.url),null);
  assert.equal(parseProduct(jsonld({...fixture,url:undefined}),page.url),null);
  assert.equal(parseProduct(jsonld(fixture),new URL(canonical+"?color=DPD")),null);
  assert.deepEqual(parseProduct(jsonld(fixture),page.url)?.imageUrls,[]);
  assert.equal(isProductPhotoResponse(new URL(large),page.url,new URL(medium)),true);
  assert.equal(isProductPhotoResponse(new URL(other),page.url,new URL(large)),false);
  assert.equal(retailerUrl(large),null);
  const calls:string[]=[];
  const result=await fetchRetailerProduct(page,async(input)=>{
    const url=String(input);calls.push(url);
    if(url===selected)return htmlResponse(jsonld(fixture)+gallery);
    if(url===large)return new Response(jpegFixture(1200,1600),{headers:{"content-type":"image/jpeg"}});
    throw new Error("Unexpected request");
  });
  assert.equal(result.photoStatus,"imported");assert.deepEqual(calls,[selected,large]);
});
test("adidas exact article accepts only published same-file larger gallery renditions",()=>{
  const page=new URL("https://www.adidas.be/fr/chaussure-samba-og/B75806.html");
  const small="https://assets.adidas.com/images/w_500%2Cf_auto%2Cq_auto/3bbecbdf584e40398446a8bf0117cf62_9366/Chaussure_Samba_OG_Blanc_B75806_01_00_standard.jpg";
  const large=small.replace("w_500","w_1600"),medium=small.replace("w_500","w_1200"),other=large.replace("B75806","B75807");
  const html='<meta property="og:url" content="'+page.href+'"><meta property="og:title" content="Chaussure Samba OG"><meta property="og:image" content="'+small+'">';
  const gallery='<img srcset="'+medium+' 1200w, '+large+' 1600w" alt="Product only side view"><img src="'+other+'">';
  assert.deepEqual(parseProduct(html+gallery,page)?.imageUrls,[large,medium]);
  assert.equal(parseProduct(html+gallery,page)?.category,"Shoes");
  assert.equal(parseProduct(html.replace(page.href,page.href.replace("B75806","B75807"))+gallery,page),null);
  assert.deepEqual(parseProduct(html,page)?.imageUrls,[]);
  assert.equal(isProductPhotoResponse(new URL(large),page,new URL(medium)),true);
  assert.equal(isProductPhotoResponse(new URL(other),page,new URL(large)),false);
});

test("ABOUT YOU: exact product anchors permit only published larger same-file renditions",()=>{
  const page=new URL("https://www.aboutyou.be/p/we-fashion/overhemd-31804808");
  const small="https://cdn.aboutstatic.com/file/images/d8f05c32a98bbeac6593c3df5eacbcb1.jpg?brightness=0.96&height=480&quality=75&trim=1&width=360";
  const large=small.replace("height=480","height=1600").replace("width=360","width=1200");
  const unrelated=large.replace("d8f05c32a98bbeac6593c3df5eacbcb1","570cf06ce6ee14a06368258170540e2a");
  const other=page.href.replace("31804808","31804809");
  const product=garment({url:page.href,image:small});
  const gallery='<img src="'+large+'"><img src="'+unrelated+'" data-image-type="packshot">';
  assert.deepEqual(parseProduct(jsonld(product)+gallery,page)?.imageUrls,[large]);
  assert.deepEqual(parseProduct(jsonld(product),page)?.imageUrls,[]);
  assert.equal(parseProduct(jsonld({...product,url:other})+gallery,page),null);
  assert.equal(retailerUrl(large,"aboutyou"),null);
  assert.equal(retailerUrl(large,"aboutyou",true)?.retailer,"aboutyou");
  assert.equal(retailerUrl(large+"&width=1200","aboutyou",true),null);
  assert.equal(isProductPhotoResponse( new URL(unrelated),page,new URL(large)),false);
  assert.equal(isProductPhotoResponse( new URL(large.replace("brightness=0.96&","")),page,new URL(large)),false);
});
test("Tommy: exact canonical menswear article may provide title and product photo; another colour may not",()=>{
  const page=new URL("https://be.tommy.com/regular-fit-lichtgewicht-oxford-overhemd-mw0mw42287ybr");
  const photo="https://be.tommy.com/fixture/product-front.jpg";
  const og='<meta property="og:url" content="'+page.href+'"><meta property="og:type" content="product"><meta property="og:title" content="Regular fit lichtgewicht Oxford overhemd"><meta property="og:image" content="'+photo+'">';
  assert.equal(parseProduct(og,page)?.category,"Shirts");
  assert.deepEqual(parseProduct(og,page)?.imageUrls,[photo]);
  assert.equal(parseProduct(og.replace("42287ybr","422870gy"),page),null);
});

test("Levi's: published Belgian denim gallery is exact-colour scoped, with thumbnails and unqualified media rejected",async()=>{
  const page=retailerUrl("https://www.levi.com/BE/nl_BE/kleding/heren/jeans/501-levis-original-jeans/p/005010165")!;
  const route="https://lscoglobal.scene7.com/is/image/lscoglobal/MB_00501-0165_LSE_CM_";
  const transform="?fit=crop%2C1&fmt=jpeg&hei=2500&op_usm=0.6%2C0.6%2C8&qlt=70&resMode=sharp2&wid=2000";
  const main=route+"DA"+transform,front=route+"D1"+transform,full=route+"FV"+transform,back=route+"BV"+transform;
  const smaller=front.replace("2500","1500").replace("2000","1200"),thumb=front.replace("2500","155").replace("2000","155"),square=front.replace("2500","880").replace("2000","880");
  const wrong=front.replace("0165","0114"),campaign=front.replace("00501-0165_LSE_CM_D1","00501_GLO_CM_VD"),swatch=route.replace("LSE_CM_","GLO_CL_")+"SW?$swatch$=";
  const og='<meta property="og:url" content="'+page.url.href+'"><meta property="og:title" content="501 Original Jeans"><meta property="og:type" content="product"><meta property="product:color" content="Zwart"><meta property="og:image" content="'+main+'">';
  const gallery=[full,back,front,thumb,smaller,square,wrong,campaign,swatch].map(image=>'<img src="'+image+'">').join("");
  const product=parseProduct(og+gallery,page.url);
  assert.equal(product?.category,"Trousers");assert.deepEqual(product?.colors,["#171717"]);
  assert.deepEqual(product?.imageUrls,[front,smaller,full,main,back]);
  assert.equal(retailerUrl(front),null);assert.equal(retailerUrl(front,"levis",true)?.retailer,"levis");
  for(const invalid of [campaign,swatch,front+"&wid=1800",front.replace("lscoglobal/MB_","other/MB_"),front.replace("fmt=jpeg","fmt=png"),front.replace("qlt=70","qlt=1"),front.replace("wid=2000","wid=6000")])assert.equal(retailerUrl(invalid,"levis",true),null,invalid);
  assert.equal(isProductPhotoResponse(new URL(smaller),page.url,new URL(front)),true);
  for(const invalid of [wrong,back,thumb,square,front.replace("2500","2000")])assert.equal(isProductPhotoResponse(new URL(invalid),page.url,new URL(front)),false,invalid);
  const html=og+gallery;
  const calls:string[]=[];
  const result=await fetchRetailerProduct(page,async(input)=>{
    const url=String(input);calls.push(url);
    if(url===page.url.href)return htmlResponse(html);
    if(url===front)return new Response(null,{status:302,headers:{location:wrong}});
    if(url===smaller)return new Response(jpegFixture(1200,1500),{headers:{"content-type":"image/jpeg"}});
    throw new Error("Unexpected request");
  });
  assert.equal(result.photoStatus,"imported");assert.deepEqual(calls,[page.url.href,front,smaller]);
  assert.equal(parseProduct(html.replace(page.url.href,page.url.href.replace("005010165","005013504")),page.url),null);
});

test("COS exact product metadata and same-article gallery survive category-slug changes",()=>{
  const page=new URL("https://www.cos.com/en-eu-e/men/menswear/shirts/cottonshirts/product/cotton-oxford-shirt-white-1307720014");
  const canonical=page.href.replace("cottonshirts/product/cotton-oxford-shirt-white","formalshirts/product/oxford-shirt-white");
  const main="https://media.cos.com/fixtures/1307720014_white_model_front.jpg",pack=main.replace("model_front","packshot_front");
  const other=pack.replace("1307720014_white","1307720012_blue");
  const product={"@type":"Product",url:canonical,name:"Cotton Oxford Shirt",color:"White",image:main};
  const gallery='<img src="'+pack+'" alt="Product only front view"><img src="'+other+'">';
  const result=parseProduct(jsonld(product)+gallery,page);
  assert.equal(result?.category,"Shirts");assert.deepEqual(result?.colors,["#FFFFFF"]);assert.deepEqual(result?.imageUrls,[pack,main]);
  assert.equal(parseProduct(jsonld({...product,url:canonical.replace("1307720014","1307720012")})+gallery,page),null);
  const og='<meta property="og:url" content="'+canonical+'"><meta property="og:title" content="Cotton Oxford Shirt"><meta property="og:type" content="product"><meta property="og:image" content="'+main+'">';
  assert.deepEqual(parseProduct(og,page)?.imageUrls,[main]);
  assert.equal(parseProduct(og+'<link rel="canonical" href="'+canonical.replace("1307720014","1307720012")+'">',page),null);
});

test("Diesel: exact Belgian article gallery keeps the full wash, colour and view",async()=>{
  const page=retailerUrl("https://be.diesel.com/en/slim/slim-jeans-2019-d-strukt-0adbl-blue/A035580ADBL01.html")!;
  const base="https://be.diesel.com",root="/on/demandware.static/-/Sites-diesel-master-catalog/default/",wrap="/dw/image/v2/BBLG_PRD";
  const primary=base+wrap+root+"dwd49cb299/images/large/A03558_0ADBL_01_C.jpg?q=80",direct=primary.replace(wrap,""),second=base+wrap+root+"dwf1a76e2c/images/large/A03558_0ADBL_01_R.jpg?q=80";
  const other=primary.replace("0ADBL","0HDBK"),wrongColour=primary.replace("_01_C","_02_C"),unknown=primary.replace("_C.jpg","_SW.jpg"),campaign=base+"/images/campaign.jpg";
  const data={"@type":"Product",url:page.url.href,name:"2019 D-Strukt Slim Jeans",color:"Blue",image:[primary,other,wrongColour,unknown,campaign]};
  const html=jsonld(data)+'<img src="'+direct+'"><img src="'+second+'">';
  const result=parseProduct(html,page.url);
  assert.equal(result?.category,"Trousers");assert.deepEqual(result?.imageUrls,[primary,second]);
  assert.equal(isProductPhotoResponse(new URL(direct),page.url,new URL(primary)),true);
  for(const invalid of [other,wrongColour,unknown,campaign,primary.replace("dwd49cb299","dwf1a76e2c"),primary+"&sw=1200",second])assert.equal(isProductPhotoResponse(new URL(invalid),page.url,new URL(primary)),false,invalid);
  assert.equal(parseProduct(jsonld({...data,url:page.url.href.replace("0ADBL","0HDBK")}),page.url),null);
  const calls:string[]=[];
  const fetched=await fetchRetailerProduct(page,async(input)=>{
    const url=String(input);calls.push(url);
    if(url===page.url.href)return htmlResponse(html);
    if(url===primary)return new Response(null,{status:302,headers:{location:other}});
    if(url===second)return new Response(jpegFixture(1200,1500),{headers:{"content-type":"image/jpeg"}});
    throw new Error("Unexpected request");
  });
  assert.equal(fetched.photoStatus,"imported");assert.deepEqual(calls,[page.url.href,primary,second]);
});
test("New Balance: explicit selected 574 style retains exact gallery identity and rejects the published thumbnail",()=>{
  const parent="https://www.newbalance.be/fr/pd/574/U574V2-51505.html",page=new URL(parent+"?dwvar_U574V2-51505_style=U574BGR");
  const small="https://nb.scene7.com/is/image/NB/u574bgr_nb_02_i?%24pdpflexf2%24=&hei=440&wid=440";
  const large=small.replaceAll("440","1200"),other=large.replace("u574bgr","u574spb"),back=large.replace("02_i","05_i");
  const product={"@type":"Product",url:page.href,name:"574 chaussures",color:"Green",image:[small,other]};
  const gallery='<img src="'+large+'" alt="Product only side view"><img src="'+back+'"><img src="'+other+'">';
  const parsed=parseProduct(jsonld(product)+gallery,page);
  assert.equal(parsed?.category,"Shoes");assert.deepEqual(parsed?.imageUrls,[large,back]);
  assert.deepEqual(parseProduct(jsonld(product),page)?.imageUrls,[]);
  assert.equal(parseProduct(jsonld({...product,url:parent})+gallery,page),null);
  assert.equal(parseProduct(jsonld({...product,url:parent}),new URL(parent)),null);
  assert.equal(isProductPhotoResponse(new URL(large.replaceAll("1200","1400")),page,new URL(large)),true);
  for(const invalid of [small,other,back,large.replace("hei=1200","hei=1100"),large+"&fmt=jpeg",large.replace("$pdpflexf2$","$unknown$")].slice(0,5))assert.equal(isProductPhotoResponse(new URL(invalid),page,new URL(large)),false,invalid);
  assert.equal(isProductPhotoResponse(new URL(large.replace("pdpflexf2","unknown")),page,new URL(large)),false);
});

test("Diesel and New Balance scoped gallery changes do not disable unrecognised product routes",()=>{
  const dieselPage=new URL("https://be.diesel.com/en/product"),dieselImage="https://be.diesel.com/on/demandware.static/-/Sites-diesel-master-catalog/default/dw01234567/images/large/other-shirt.jpg?q=80";
  const nbPage=new URL("https://www.newbalance.be/fr/pd/990/U990.html"),nbImage="https://nb.scene7.com/is/image/NB/u990gr6_nb_02_i?%24pdpflexf2%24=&hei=1200&wid=1200";
  for(const [page,image] of [[dieselPage,dieselImage],[nbPage,nbImage]] as const){
    const parsed=parseProduct(jsonld({"@type":"Product",url:page.href,name:"Product",image}),page);
    assert.deepEqual(parsed?.imageUrls,[image]);
    assert.equal(isProductPhotoResponse(new URL(image),page,new URL(image)),true);
  }
});

test("Zalando: exact canonical-only metadata is accepted, but conflicting and absent declarations are not",()=>{
  const page=new URL("https://www.zalando.be/oxford-shirt-dark-blue-qs122d0j2-k11.html");
  const photo="https://img01.ztat.net/article/spp-media-p1/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.jpg?imwidth=1800";
  const og='<meta property="og:type" content="product"><meta property="og:title" content="Oxford shirt"><meta property="product:color" content="Dark blue"><meta property="og:image" content="'+photo+'">';
  const canonical='<link rel="canonical" href="'+page.href+'">';
  assert.deepEqual(parseProduct(canonical+og,page)?.imageUrls,[photo]);
  assert.equal(parseProduct(og,page),null);
  assert.equal(parseProduct(canonical.replace("-k11","-a11")+og,page),null);
  assert.equal(parseProduct(canonical+og+'<meta property="og:url" content="'+page.href.replace("-k11","-a11")+'">',page),null);
  assert.equal(parseProduct(canonical+og+'<link rel="canonical" href="">',page),null);
});

test("Torfs: same documented colour article accepts exact canonical product, not another colour or a category",()=>{
  const page=new URL("https://www.torfs.be/nl/heren/schoenen/lage-schoenen/origin-beige-sneakers/36976809.html");
  const canonical="https://www.torfs.be/nl/merken/exclusief-bij-torfs/origin-beige-sneakers/369768.html?cgid=Exclusiefbijtorfs";
  const photo="https://www.torfs.be/fixture-origin-beige-front.jpg";
  const html='<link rel="canonical" href="'+canonical+'"><meta property="og:title" content="Origin Beige Sneakers"><meta property="product:brand" content="Origin"><meta property="product:color" content="Beige"><meta property="og:image" content="'+photo+'">';
  const parsed=parseProduct(html,page);
  assert.equal(parsed?.category,"Shoes");assert.equal(parsed?.brand,"Origin");assert.deepEqual(parsed?.colors,inferColors("Beige"));assert.deepEqual(parsed?.imageUrls,[photo]);
  assert.equal(parseProduct(html.replace("369768.html","369927.html"),page),null);
  assert.equal(parseProduct(html.replace(canonical,"https://www.torfs.be/nl/heren/"),page),null);
  assert.equal(parseProduct(html+ '<meta property="og:url" content="'+canonical.replace("369768.html","369927.html")+'">',page),null);
});

test("Carhartt: exact full SKU and size remain distinct in product metadata",()=>{
  const page=new URL("https://www.carhartt.com/en-eu/p/dearborn-relaxed-pocket-t-shirt/103296-DOVSREG");
  const canonical=page.href.replace("dearborn-relaxed-pocket-t-shirt/","");
  const photo="https://www.carhartt.com/fixtures/103296-DOV-front.jpg";
  const product={"@type":"Product",url:canonical,name:"Dearborn Relaxed Pocket T-Shirt",color:"Dusty Olive",image:photo};
  const parsed=parseProduct(jsonld(product),page);
  assert.equal(parsed?.category,"T-shirts");assert.deepEqual(parsed?.imageUrls,[photo]);
  for(const bad of [canonical.replace("DOVSREG","DOVMREG"),canonical.replace("DOVSREG","NVYSREG")])assert.equal(parseProduct(jsonld({...product,url:bad}),page),null);
  assert.equal(parseProduct(jsonld({...product,url:undefined}),page),null);
});

test("Birkenstock: exact Arizona metadata, only actual published same-file renditions, no thumbnail requests",async()=>{
  const page=retailerUrl("https://www.birkenstock.com/be-nl/arizona-eva/arizona-eva-eva-0-eva-u_3716.html")!;
  const source="https://www.birkenstock.com/dw/image/v2/BLFX_PRD/on/demandware.static/-/Sites-master-catalog-emea/default/dw2ab0c457/129421/129421.jpg";
  const small=source+"?q=65&sh=160&sm=fit&sw=160",zoom=small.replaceAll("160","656"),large=small.replaceAll("160","1600"),medium=small.replaceAll("160","1200");
  const wrong=large.replaceAll("129421","129423"),other=large.replace("dw2ab0c457","dw8292403a");
  const og='<link rel="canonical" href="'+page.url.href+'"><meta property="og:type" content="product"><meta property="og:title" content="Arizona EVA in Black"><meta property="product:color" content="Black"><meta property="og:image" content="'+small+'">';
  const gallery=[zoom,large,medium,wrong,other,large+"&sw=1800",large.replace("sm=fit","sm=crop")].map(src=>'<img src="'+src+'">').join("");
  assert.equal(parseProduct(og,page.url)?.category,"Shoes");assert.deepEqual(parseProduct(og,page.url)?.imageUrls,[]);
  assert.deepEqual(parseProduct(og+gallery,page.url)?.imageUrls,[large,medium]);
  assert.deepEqual(parseProduct(og+'<img src="'+zoom+'">',page.url)?.imageUrls,[]);
  assert.equal(parseProduct(og.replace("u_3716","u_1"),page.url),null);
  assert.equal(isProductPhotoResponse(new URL(medium),page.url,new URL(large)),true);
  for(const invalid of [zoom,wrong,other,large+"&sw=1800",large.replace("sm=fit","sm=crop")])assert.equal(isProductPhotoResponse(new URL(invalid),page.url,new URL(large)),false,invalid);
  const calls:string[]=[];
  const result=await fetchRetailerProduct(page,async(input)=>{
    const url=String(input);calls.push(url);
    if(url===page.url.href)return htmlResponse(og+'<img src="'+zoom+'">');
    throw Error("No image request expected for sub-quality thumbnails");
  });
  assert.equal(result.image,null);assert.deepEqual(calls,[page.url.href]);
});

test("Fred Perry: exact polo article, prefer published flat view over MOD image and reject swatches",()=>{
  const page=new URL("https://www.fredperry.com/eu/men/the-fred-perry-shirt/m3600-m3600-73c.html");
  const root="https://www.fredperry.com/media/catalog/product/cache/37469d246cf77364d3a3237fd26a3e0b/M/3/M3600_73C_";
  const model=root+"V2_Q326_MOD1_FRONT.JPG",flat=root+"FLAT_FRONT.JPG",wrong=flat.replace("73C","350"),swatch=root+"SWATCH.JPG";
  const product={"@type":"Product",url:page.href,name:"The Fred Perry Shirt M3600",color:"Navy",image:[model,swatch,wrong]};
  const gallery='<img src="'+flat+'"><img src="'+wrong+'">';
  const parsed=parseProduct(jsonld(product)+gallery,page);
  assert.equal(parsed?.category,"Polo shirts");assert.deepEqual(parsed?.imageUrls,[flat,model]);
  assert.deepEqual(parseProduct(jsonld(product),page)?.imageUrls,[model]);
  assert.equal(parseProduct(jsonld({...product,url:page.href.replace("73c","350")}),page),null);
  assert.equal(isProductPhotoResponse(new URL(flat),page,new URL(flat)),true);
  for(const bad of [model,wrong,swatch,flat.replace("37469d246cf77364d3a3237fd26a3e0b","89f8e7f36d8755de26df19e0361ed45c")])assert.equal(isProductPhotoResponse(new URL(bad),page,new URL(flat)),false,bad);
});

test("Replay observed full denim article: only exact page declarations can establish fallback metadata and photo identity",()=>{
  const page=new URL("https://www.replayjeans.com/be/en/anbass-slim-fit-jeans-m914-000-661-e01-098/");
  const front="https://www.replayjeans.com/media/catalog/product/synthetic-black-jeans-front.jpg";
  const wrong=page.href.replace("-098/","-009/");
  const markup=(canonical:string)=>'<link rel="canonical" href="'+canonical+'"><meta property="og:type" content="product"><meta property="og:title" content="Anbass slim-fit jeans"><meta property="product:color" content="Black"><meta property="og:image" content="'+front+'">';
  const result=parseProduct(markup(page.href),page);
  assert.equal(result?.category,"Trousers");
  assert.deepEqual(result?.colors,inferColors("Black"));
  assert.deepEqual(result?.imageUrls,[front]);
  assert.equal(parseProduct(markup(wrong),page),null);
  assert.equal(parseProduct(markup(page.href)+'<meta property="og:url" content="'+wrong+'">',page),null);
  assert.equal(parseProduct(jsonld(garment({url:wrong,name:"Anbass slim-fit jeans",image:front})),page),null);
});

test("Dickies EU: exact product gallery, uncropped published renditions, no colour or file-version substitution",()=>{
  const page=new URL("https://dickies.eu/en-be/products/hickory-long-sleeve-work-shirt-dk0a889sri21-blue");
  const asset="https://dickies.eu/cdn/shop/files/DK0A889SRI2-1.jpg?v=1780916525";
  const small=asset+"&width=160&height=160&crop=center",large=asset+"&width=800";
  const wrong=large.replace("RI2","BLK"),wrongVersion=large.replace("1780916525","1780916526");
  const html=jsonld(garment({url:page.href,image:small,name:"Hickory long sleeve work shirt"}))+
    '<img src="'+large+'" alt="Product front"><img src="'+wrong+'"><img src="'+small+'">';
  assert.equal(retailerUrl(page.href)?.retailer,"dickies");
  assert.equal(shopifyProductEndpoint(page,"dickies"),null);
  assert.equal(retailerUrl("https://dickies.eu/account","dickies",true),null);
  assert.deepEqual(parseProduct(html,page)?.imageUrls,[large]);
  assert.equal(isProductPhotoResponse(new URL(large),page,new URL(large)),true);
  for(const url of [small,wrong,wrongVersion])assert.equal(isProductPhotoResponse(new URL(url),page,new URL(large)),false);
  assert.equal(parseProduct(jsonld(garment({url:page.href.replace("ri2","blk")})),page),null);
});
test("Next: scoped published article gallery ranks a proven full-size packshot ahead of on-body media",()=>{
  const page=new URL("https://www.nextdirect.com/be/en/style/su620384/f30002");
  const asset="https://xcdn.next.co.uk/common/items/default/default/itemimages/3_4Ratio/product/lge/F30002s";
  const front=asset+"7.jpg?im=Resize%2Cwidth%3D750",model=asset+".jpg?im=Resize%2Cwidth%3D750",thumb=front.replace("750","180");
  const foreign=front.replace("F30002","F30003"),detail=front.replace("s7","s8"),swatch="https://xcdn.next.co.uk/Common/Items/Default/Default/ItemImages/AltItemSwatch/11x11/F30002.jpg";
  const html=jsonld(garment({url:page.href,image:[model,thumb],name:"White Regular Fit Oxford Long Sleeve Shirt"}))+
    '<img src="'+front+'"><img src="'+foreign+'"><img src="'+detail+'"><img src="'+swatch+'">';
  // The 750px packshot URL is a synthetic published-gallery fixture;
  // only its thumbnail was observed in the public evidence.
  const result=parseProduct(html,page);
  assert.equal(result?.imageUrls[0],front);
  assert.ok(result?.imageUrls.includes(model));
  for(const url of [thumb,foreign,swatch])assert.ok(!result?.imageUrls.includes(url));
  assert.equal(retailerUrl(front,"next",true)?.retailer,"next");
  assert.equal(retailerUrl(front,"next"),null);
  assert.equal(retailerUrl(swatch,"next",true),null);
  assert.equal(isProductPhotoResponse(new URL(front),page,new URL(front)),true);
  for(const url of [model,foreign,thumb,swatch])assert.equal(isProductPhotoResponse(new URL(url),page,new URL(front)),false);
  assert.equal(parseProduct(jsonld(garment({url:page.href.replace("f30002","f30003")})),page),null);
});

test("Lee exact article gallery accepts only published large views, not thumbnails or foreign colours",()=>{
  const page=new URL("https://eu.lee.com/be-nl/shop/heren/stijlen/daren-regular-straight/daren-regular-straight-medium-stretch-jean-in-rinse-112118455.html");
  const model="https://imageseu.lee.com/is/image/EULee/112118455_1?%24PDP24-XXLARGE%24=&fit=crop";
  const front=model.replace("_1?","_2?"),thumb=model.replace("XXLARGE","SMALL").replace("&fit=crop",""),wrong=model.replace("112118455","112118456");
  const html=jsonld(garment({url:page.href,image:thumb,name:"Daren Regular Straight Medium Stretch Jean"}))+
    '<img src="'+model+'"><img src="'+front+'"><img src="'+wrong+'">';
  const result=parseProduct(html,page);
  assert.equal(result?.category,"Trousers");
  assert.ok(result?.imageUrls.includes(model));
  assert.ok(result?.imageUrls.includes(front));
  assert.ok(!result?.imageUrls.includes(thumb));
  assert.ok(!result?.imageUrls.includes(wrong));
  assert.equal(retailerUrl(model,"lee",true)?.retailer,"lee");
  assert.equal(retailerUrl(model,"lee"),null);
  assert.equal(retailerUrl(model,"wrangler",true),null);
  assert.equal(isProductPhotoResponse(new URL(model),page,new URL(model)),true);
  for(const url of [front,thumb,wrong])assert.equal(isProductPhotoResponse(new URL(url),page,new URL(model)),false);
  assert.equal(parseProduct(jsonld(garment({url:page.href.replace("112118455","112118456")})),page),null);
});

test("Primark scoped gallery ranks the observed black Oxford packshot and keeps the Carhartt tenant separate",async()=>{
  const page=retailerUrl("https://www.primark.com/nl-be/p/oxford-overhemd-van-puur-katoen-met-regular-fit-zwart-991183046804")!;
  const front="https://cdn.media.amplience.net/i/primark/991183046804_05",other=front.replace("804_05","002_05");
  const first=front.replace("_05","_01"),foreign="https://cdn.media.amplience.net/i/carhartt_wip/I034525_01_35-ST-01?%24ST%24=&fmt=auto&qlt=default&w=3840";
  const html=jsonld(garment({url:page.url.href,name:"Oxford-overhemd van puur katoen met regular fit",color:"Black",image:first}))+
    '<img src="'+front+'"><img src="'+other+'"><img src="'+foreign+'">';
  assert.deepEqual(parseProduct(html,page.url)?.imageUrls,[front,first]);
  assert.equal(retailerUrl(front,"primark",true)?.retailer,"primark");
  assert.equal(retailerUrl(front,"carharttwip",true),null);
  assert.equal(retailerUrl(foreign,"primark",true),null);
  assert.equal(retailerUrl(foreign,"carharttwip",true)?.retailer,"carharttwip");
  assert.equal(retailerUrl(front,"primark"),null);
  for(const u of [other,first,foreign,front+"?w=400"])assert.equal(isProductPhotoResponse(new URL(u),page.url,new URL(front)),false);
  const calls:string[]=[];
  const result=await fetchRetailerProduct(page,async(input)=>{
    const u=String(input);calls.push(u);
    if(u===page.url.href)return htmlResponse(html);
    if(u===front)return new Response(jpegFixture(750,1000),{headers:{"content-type":"image/jpeg"}});
    throw Error("Unexpected request");
  });
  assert.equal(result.photoStatus,"imported");
  assert.deepEqual(calls,[page.url.href,front]);
});
test("Reserved, Calvin Klein and Stradivarius exact catalogue routes reject conflicting canonical or variant declarations",()=>{
  for(const [url,wrong] of [
    ["https://www.reserved.com/be/nl/slim-fit-katoenen-overhemd-2-568ht-00x","https://www.reserved.com/be/nl/slim-fit-katoenen-overhemd-2-568ht-99x"],
    ["https://www.calvinklein.be/oxford-katoenen-button-down-overhemd-lv140em1255ma","https://www.calvinklein.be/oxford-katoenen-button-down-overhemd-lv140em125pf0"],
    ["https://www.stradivarius.com/be/popeline-blouse-met-plooien-l02230536?colorId=003&pelement=513011626","https://www.stradivarius.com/be/popeline-blouse-met-plooien-l02230536?colorId=004&pelement=513011626"],
  ]){
    const page=new URL(url),image=new URL("/fixture-front.jpg",page).href;
    const markup=(canonical:string)=>'<link rel="canonical" href="'+canonical.replaceAll("&","&amp;")+'"><meta property="og:type" content="product"><meta property="og:title" content="Oxford shirt"><meta property="og:image" content="'+image+'">';
    assert.equal(parseProduct(markup(url),page)?.category,"Shirts");
    assert.equal(parseProduct(markup(wrong),page),null);
    assert.equal(parseProduct(jsonld(garment({url:wrong})),page),null);
  }
});

test("The North Face selects only published full-size media of the requested style and colour",()=>{
  const page=new URL("https://www.thenorthface.com/nl-be/p/heren-211701/1996-retro-nuptse-jas-voor-heren-NF0A3C8D?color=RH1"),front="https://assets.thenorthface.eu/images/t_img/c_fill%2Cf_auto%2Ch_2500%2Ce_sharpen%3A60%2Cw_2000/v1778683660/NF0A3C8DRH1-HERO/Mens-1996-Retro-Nuptse-Jacket-TNF-Burgundy-CrushTNF-Black-HERO.jpg";
  const wrong=front.replace("NF0A3C8DRH1","NF0A3C8D2EK");
  const thumb="https://assets.thenorthface.eu/images/t_img/c_fill%2Cf_auto%2Ch_625%2Ce_sharpen%3A60%2Cw_500/dpr_2.0/v1778683660/NF0A3C8DRH1-HERO/Mens-1996-Retro-Nuptse-Jacket-TNF-Burgundy-CrushTNF-Black-HERO.jpg";
  const html=jsonld(garment({url:page.href,name:"1996 Retro Nuptse-jas voor heren",color:"Burgundy Crush - TNF Black",image:thumb}))+'<img src="'+front+'"><img src="'+wrong+'">';
  assert.deepEqual(parseProduct(html,page)?.imageUrls,[front]);
  assert.equal(retailerUrl(front,"thenorthface",true)?.retailer,"thenorthface");
  assert.equal(retailerUrl(front,"thenorthface"),null);
  for(const u of [wrong,thumb,front.replace("1778683660","1778683649")])assert.equal(isProductPhotoResponse(new URL(u),page,new URL(front)),false);
  assert.equal(isProductPhotoResponse(new URL(front),page,new URL(front)),true);
  assert.equal(parseProduct(jsonld(garment({url:page.href.replace("RH1","2EK"),image:front})),page),null);
});
test("JD Sports opaque audited footwear titles use the shoe category only with exact page identity",()=>{
  const page=new URL("https://www.jdsports.be/product/brown-adidas-originals-samba-og/19731663_jdsportsbe/");
  const html=jsonld(garment({url:page.href,name:"adidas Originals Samba OG",color:"Brown",brand:"adidas",image:undefined}));
  assert.equal(parseProduct(html,page)?.category,"Shoes");
  assert.equal(parseProduct(html,new URL(page.href.replace("19731663","19706482"))),null);
});

test("Columbia exact selected style and colour rejects undersized, foreign and unselected gallery assets",()=>{
  const page=new URL("https://www.columbiasportswear.be/NLBE/p/inner-limits-iii-waterdichte-jas-voor-heren-2071215.html?dwvar_2071215_color=013"),small="https://media.columbia.com/i/columbia/2071215_013_f_om?fmt=auto&h=806&w=768",large=small.replace("h=806&w=768","h=1612&w=1536");
  const wrong=large.replace("_013_","_379_");
  const html=jsonld(garment({url:page.href,name:"Inner Limits III waterdichte jas voor heren",color:"Black",image:small}));
  assert.deepEqual(parseProduct(html,page)?.imageUrls,[]);
  assert.deepEqual(parseProduct(html+'<img src="'+large+'"><img src="'+wrong+'">',page)?.imageUrls,[large]);
  assert.equal(retailerUrl(small,"columbia",true)?.retailer,"columbia");
  assert.equal(retailerUrl(small,"columbia"),null);
  for(const value of [wrong,small,large.replace("_f_","_b_")])assert.equal(isProductPhotoResponse(new URL(value),page,new URL(large)),false);
  assert.equal(isProductPhotoResponse(new URL(large),page,new URL(large)),true);
  assert.equal(parseProduct(html,new URL(page.href.replace("2071215_color","2189971_color"))),null);
});
test("Kiabi exact P/C metadata permits only anchored same-file renditions, not unanchored gallery photos",()=>{
  const page=new URL("https://www.kiabi.be/nl/wit-recht-overhemd-wit_P622608C622609"),photo="https://static.kiabi.be/images/wit-recht-overhemd-wit-xe383_2_hd1.jpg?width=800",small=photo.replace("width=800","width=160");
  const other=photo.replace("_hd1","_hd2"),wrong=photo.replace("overhemd-wit","overhemd-zwart");
  const html=jsonld(garment({url:page.href,name:"Wit, recht overhemd",color:"White",image:small}));
  assert.deepEqual(parseProduct(html+'<img src="'+photo+'"><img src="'+other+'"><img src="'+wrong+'">',page)?.imageUrls,[photo]);
  assert.equal(parseProduct(html,new URL(page.href.replace("C622609","C622610"))),null);
  assert.equal(retailerUrl(photo,"kiabi",true)?.retailer,"kiabi");
  assert.equal(retailerUrl(photo,"kiabi"),null);
  for(const value of [other,wrong,small])assert.equal(isProductPhotoResponse(new URL(value),page,new URL(photo)),false);
});
test("Clarks published exact article packshot wins over sole detail and side views",()=>{
  const page=new URL("https://www.clarks.com/en-be/desert-boot/26188312-p"),front="https://cdn.media.amplience.net/i/clarks/26188312_GW_4?fmt=auto&img404=imageNotFound&qlt=75&w=2088",side=front.replace("GW_4","GW_1"),sole=front.replace("GW_4","GW_3");
  const wrong=front.replace("26188312","26188309"),placeholder=front.replace("26188312_GW_4","imageNotFound");
  const html=jsonld(garment({url:page.href,name:"Desert Boot Sand Suede",color:"Sand",image:side}))+'<img src="'+front+'"><img src="'+sole+'"><img src="'+wrong+'">';
  const result=parseProduct(html,page);
  assert.equal(result?.category,"Shoes");assert.equal(result?.imageUrls[0],front);
  assert.ok(result?.imageUrls.includes(side));assert.ok(!result?.imageUrls.includes(sole));assert.ok(!result?.imageUrls.includes(wrong));
  assert.equal(retailerUrl(front,"clarks",true)?.retailer,"clarks");
  assert.equal(retailerUrl(front,"primark",true),null);assert.equal(retailerUrl(front,"carharttwip",true),null);
  for(const value of [wrong,placeholder,sole,front.replace("w=2088","w=500")])assert.equal(isProductPhotoResponse(new URL(value),page,new URL(front)),false);
  assert.equal(parseProduct(html,new URL(page.href.replace("26188312","26188309"))),null);
});

test("Vans: published larger exact asset ranks above the display rendition; swatches and foreign articles do not enter",()=>{
  const page=new URL("https://www.vans.com/nl-be/p/old-skool-schoenen-VN000D3HY28"),hero="https://assets.vans.eu/images/t_img/c_fill%2Cg_center%2Cf_auto%2Ch_2500%2Cw_2000/v1751996223/VN000D3HY28-HERO/Old-Skool-Shoes-VANS-Black-HERO.jpg",display="https://assets.vans.eu/images/t_img/c_fill%2Cg_center%2Cf_auto%2Ch_815%2Ce_unsharp_mask%3A100%2Cw_652/dpr_2.0/v1751996223/VN000D3HY28-HERO/Old-Skool-Shoes-VANS-Black-HERO.jpg",tile="https://assets.vans.eu/images/t_img/c_fill%2Cg_center%2Cf_auto%2Ch_70%2Ce_unsharp_mask%3A100%2Cw_56/dpr_2.0/v1751996223/VN000D3HY28-HERO/Old-Skool-Shoes-VANS-Black-HERO.jpg";
  const wrong=hero.replace("VN000D3HY28","VN000D3HNVY");
  const html=jsonld(garment({url:page.href,name:"Old Skool Schoenen",color:"Black",image:display}))+'<img src="'+hero+'"><img src="'+tile+'"><img src="'+wrong+'">';
  const result=parseProduct(html,page);
  assert.equal(result?.category,"Shoes");assert.equal(result?.imageUrls[0],hero);
  assert.ok(!result?.imageUrls.includes(tile));assert.ok(!result?.imageUrls.includes(wrong));
  assert.equal(retailerUrl(hero,"vans",true)?.retailer,"vans");
  assert.equal(retailerUrl(hero,"vans"),null);
  assert.equal(isProductPhotoResponse(new URL(display),page,new URL(hero)),true);
  for(const value of [wrong,tile,hero.replace("v1751996223","v1751996224")])assert.equal(isProductPhotoResponse(new URL(value),page,new URL(hero)),false);
});
test("Timberland: prefer individually observed versioned angled product photo over top view and reject non-product media",()=>{
  const page=new URL("https://www.timberland.com/nl-be/p/heren-10029/timberland-premium-waterdichte-6-inch-boot-voor-heren-in-geel-TB110061713"),front="https://assets.timberland.eu/images/t_img/f_auto%2Ch_1300%2Ce_sharpen%3A60%2Cw_1300/dpr_2.0/v1712583859/TB110061713-ALT4/Timberland-Premium-6Inch-Waterproof-Boot-for-Men-in-Yellow-TBL-Yellow-ALT4.png",top="https://assets.timberland.eu/images/t_img/f_auto%2Ch_1300%2Ce_sharpen%3A60%2Cw_1300/dpr_2.0/v1712583807/TB110061713-ALT2/Timberland-Premium-6Inch-Waterproof-Boot-for-Men-in-Yellow-TBL-Yellow-ALT2.png";
  const tile=front.replaceAll("ALT4","SW"),marketing=front.replaceAll("ALT4","MKTG1"),wrong=front.replace("TB110061713","TB110073001");
  const html=jsonld(garment({url:page.href,name:"Premium Waterdichte 6-Inch Boot",color:"Yellow",image:top}))+'<img src="'+front+'"><img src="'+tile+'"><img src="'+marketing+'"><img src="'+wrong+'">';
  const result=parseProduct(html,page);
  assert.equal(result?.category,"Shoes");assert.equal(result?.imageUrls[0],front);assert.ok(result?.imageUrls.includes(top));
  for(const value of [tile,marketing,wrong])assert.ok(!result?.imageUrls.includes(value));
  assert.equal(retailerUrl(front,"timberland",true)?.retailer,"timberland");
  assert.equal(retailerUrl(front,"vans",true),null);
  assert.equal(isProductPhotoResponse(new URL(top),page,new URL(front)),false);
});
test("SNIPES: exact audited footwear product can supply metadata but unverified small fallback images stay outside the allowlist",()=>{
  const page=new URL("https://www.snipes.com/nl-be/p/adidas-originals-samba-og-bruin-103439"),small="https://asset.snipes.com/images/f_auto%2Cq_80%2Cd_fallback-sni.png/b_rgb%3Af8f8f8%2Cc_pad%2Cw_680%2Ch_680/if_md%3A%21is_ai_generated%21_eq_%21true%21/l_ai_icon/fl_layer_apply%2Cg_south_east%2Cw_24%2Cx_24%2Cy_24/if_end/dpr_1.0/02711873_1/adidas-originals-samba-og-bruin-103439-1";
  const html=jsonld(garment({url:page.href,name:"Samba OG",brand:"adidas Originals",color:"Brown",image:small}));
  assert.equal(parseProduct(html,page)?.category,"Shoes");
  assert.deepEqual(parseProduct(html,page)?.imageUrls,[]);
  assert.equal(retailerUrl(small,"snipes",true),null);
  assert.equal(parseProduct(html,new URL(page.href.replace("103439","93975"))),null);
});

test("All explicit structured Product and Offer declarations must agree before borrowing the photo",()=>{
  const page=new URL("https://www.brooklyn.be/products/shirt?color=blue"),right=page.href,wrong=right.replace("blue","red");
  const good=garment({url:right,offers:[{url:right},{url:right+"&utm_source=test"}],color:"Blue",image:"/blue.jpg"});
  assert.deepEqual(parseProduct(jsonld(good),page)?.imageUrls,["https://www.brooklyn.be/blue.jpg"]);
  for(const links of [[right,wrong],[wrong,right],[right,"/other-shirt"],[right,right+"#red"]]){
    const product=garment({url:links[0],offers:{url:links[1]},color:"Red",image:"/red.jpg"});
    assert.equal(parseProduct(jsonld(product),page),null);
  }
  const unresolved=parseProduct(jsonld(garment({url:wrong,color:"Red",image:"/red.jpg"})),page);
  assert.deepEqual(unresolved?.colors,[]);assert.deepEqual(unresolved?.imageUrls,[]);
});
test("Exact child does not inherit foreign ProductGroup metadata",()=>{
  const page=new URL("https://www.brooklyn.be/products/shirt?color=blue");
  const child=garment({url:page.href,brand:undefined,color:"Blue",image:"/blue.jpg"});
  const group=(url:string)=>({"@type":"ProductGroup",url,name:"Other brand shirt",brand:{name:"Parent brand"},hasVariant:[child]});
  assert.equal(parseProduct(jsonld(group("/products/shirt")),page)?.brand,"Parent brand");
  for(const url of ["/other-shirt","/products/shirt?color=red"]){
    const result=parseProduct(jsonld(group(url)),page);
    assert.equal(result?.name,"Blue striped Oxford shirt");
    assert.equal(result?.brand,"");
    assert.deepEqual(result?.colors,inferColors("Blue"));
    assert.deepEqual(result?.imageUrls,["https://www.brooklyn.be/blue.jpg"]);
  }
});


test("Cast Iron and Vanguard: official storefront identity is not PME Legend identity",()=>{
  const iron=new URL("https://castiron.pme-legend.com/nl/nl/overhemd-van-twill-jersey-black-zwart-csi00940-999");
  const vanguard=new URL("https://vanguard.pme-legend.com/be/nl/overhemd-met-korte-mouwen-en-ingeweven-streeppatroon-aqua-gray-grijs-vsis2605284-9089");
  assert.equal(retailerUrl(iron.href)?.retailer,"castiron");
  assert.equal(retailerUrl(vanguard.href)?.retailer,"vanguard");
  assert.equal(retailerUrl(iron.href,"pmelegend"),null);
  assert.equal(retailerUrl(vanguard.href,"castiron"),null);
  assert.equal(retailerUrl(iron.href.replace("castiron.pme-legend.com","castiron.pme-legend.com.example.org")),null);
  assert.equal(retailerUrl("https://webcdn.justbrands.nl/example.jpg","castiron",true),null);
  assert.equal(retailerUrl("https://webcdn.justbrands.nl/example.jpg","vanguard",true),null);
});

test("Hackett exact selected colour requires matching published view; reject conflicting selectors and image tenants",()=>{
  const page=new URL("https://www.hackett.com/eu/en_be/pd/tailored-fit-washed-oxford-shirt-HM309361513.html"),photo="https://images.hackett.com/dw/image/v2/BLRQ_PRD/on/demandware.static/-/Sites-hkt-master-catalog/default/dw5919a9b7/images/hi-res/HM309361_513_01_MO.jpg?q=60&sw=600",foreign=photo.replace("_513_","_800_");
  const html=jsonld(garment({url:page.href,name:"Tailored Fit Washed Oxford Shirt",color:"Sky blue",image:photo}))+'<img src="'+foreign+'">';
  assert.deepEqual(parseProduct(html,page)?.imageUrls,[photo]);
  assert.equal(parseProduct(html,new URL(page.href+"?color=800")),null);
  assert.equal(retailerUrl(photo,"hackett",true)?.retailer,"hackett");
  assert.equal(retailerUrl(photo,"hackett"),null);
  assert.equal(retailerUrl(photo,"brooksbrothers",true),null);
  assert.equal(isProductPhotoResponse(new URL(foreign),page,new URL(photo)),false);
});
test("Brooks Brothers EU accepts exact product metadata but not a small photo or an image route as a product URL",()=>{
  const page=new URL("https://www.brooksbrothers.eu/en-nl/men/clothing/casual-shirts/regular-fit-oxford-non-iron-button-down-shirt-light-blue-1000095299US100199963.html"),photo="https://www.brooksbrothers.eu/dw/image/v2/BGDG_PRD/on/demandware.static/-/Sites-42/default/dw29e6fc7a/images/zoom/1000095299US_100199963_5.jpg?sh=516&sm=fit&sw=375";
  const html=jsonld(garment({url:page.href,name:"Regular Fit Oxford Non-Iron Button Down Shirt",color:"Light Blue",image:photo}));
  assert.equal(retailerUrl(page.href)?.retailer,"brooksbrothers");
  assert.equal(parseProduct(html,page)?.category,"Shirts");
  assert.deepEqual(parseProduct(html,page)?.imageUrls,[]);
  assert.equal(retailerUrl(photo,"brooksbrothers",true)?.retailer,"brooksbrothers");
  assert.equal(retailerUrl(photo,"brooksbrothers"),null);
  // Synthetic larger fit rendition: do not generate or assume such a URL exists at runtime.
  const large=photo.replace("sh=516","sh=1032").replace("sw=375","sw=750");
  assert.deepEqual(parseProduct(html+'<img src="'+large+'">',page)?.imageUrls,[large]);
  assert.equal(isProductPhotoResponse(new URL(photo),page,new URL(large)),false);
});
test("Sarenza: exact PCID selects the published product-only photo, not other colour or directory",()=>{
  const page=new URL("https://www.sarenza.com/be/nl/lage-sneakers-mr530-wit/PCID_596890.html"),photo="https://cdn.sarenza.cloud/_img/productsv4/0000226179/0000226179_596890_09.jpg",wrong=photo.replace("_596890_","_596891_");
  const html=jsonld(garment({url:page.href,name:"Lage sneakers MR530 wit",brand:"New Balance",color:"White / Silver",image:photo}))+'<img src="'+wrong+'">';
  assert.equal(parseProduct(html,page)?.category,"Shoes");
  assert.deepEqual(parseProduct(html,page)?.imageUrls,[photo]);
  assert.equal(retailerUrl(photo,"sarenza",true)?.retailer,"sarenza");
  assert.equal(retailerUrl(photo,"sarenza"),null);
  assert.equal(isProductPhotoResponse(new URL(wrong),page,new URL(photo)),false);
  assert.equal(parseProduct(html,new URL(page.href.replace("596890","309957001"))),null);
});
test("Sinsay and Peek & Cloppenburg exact German catalogue routes require matching structured identity",()=>{
  for(const [url,name,category] of [["https://www.sinsay.com/de/de/skinny-jeans-in-washout-optik-263hr-59j","Skinny Jeans","Trousers"],["https://www.peek-cloppenburg.de/de/p/eterna-regular-fit-modern-fit-businesshemd-aus-oxford-bleu-4431358","Modern Fit Businesshemd","Shirts"]]){
    const page=new URL(url),html=jsonld(garment({url,name,image:undefined}));
    assert.equal(parseProduct(html,page)?.category,category);
    assert.equal(parseProduct(jsonld(garment({url:"/other",name})),page),null);
  }
});

test("INNO UUID product route requires exact identity and rejects public editorial library images",()=>{
  const page=new URL("https://www.inno.be/nl/print-stretch-overhemd/f4bd5dda-5333-4169-8a95-2e4d65d38f64.html"),editorial="https://www.inno.be/dw/image/v2/BFHR_PRD/on/demandware.static/-/Library-Sites-Shared-Library-Inno/default/dw9489ebd7/2026/October%202026/Men/brand%20box6%20(2).jpg";
  const html=jsonld(garment({url:page.href,name:"Print stretch overhemd",brand:"NO EXCESS",color:"Dark Grey",image:editorial}));
  assert.equal(parseProduct(html,page)?.category,"Shirts");
  assert.deepEqual(parseProduct(html,page)?.imageUrls,[]);
  assert.equal(retailerUrl(editorial,"inno",true),null);
  assert.equal(parseProduct(html,new URL(page.href.replace("f4bd5dda","476bde23"))),null);
});


test("Generic retailer: contradictory Open Graph or canonical links cannot replace exact structured fields",()=>{
  const page=new URL("https://www.brooklyn.be/products/shirt?color=blue"),right=page.href,wrong=right.replace("blue","red");
  const own=jsonld({"@type":"Product",url:right,name:"Oxford shirt",image:"/blue.jpg"});
  const metadata='<meta property="og:type" content="product"><meta property="og:title" content="Red Oxford shirt"><meta property="product:color" content="Red"><meta property="product:brand" content="Unrelated brand"><meta property="og:image" content="/red.jpg"><div itemscope itemtype="https://schema.org/Product"><meta itemprop="color" content="Red"><img itemprop="image" src="/red.jpg"></div>';
  for(const declarations of [
    '<meta property="og:url" content="'+wrong+'">',
    '<meta property="og:url" content="'+right+'"><meta property="og:url" content="'+wrong+'">',
    '<meta property="og:url" content="'+right+'"><link rel="canonical" href="'+wrong+'">',
    '<link rel="canonical" href=""><meta property="og:url" content="'+right+'">',
    '<meta property="og:url" content="'+right+'"><link rel="canonical" href="https://other.example/shirt">',
  ]){
    const html=declarations+metadata;
    assert.equal(parseProduct(html,page),null);
    assert.equal(parseProduct(jsonld({"@type":"Product",name:"Red shirt",image:"/red.jpg"})+html,page),null);
    const result=parseProduct(own+html,page);
    assert.equal(result?.name,"Oxford shirt");
    assert.equal(result?.brand,"");
    assert.deepEqual(result?.colors,[]);
    assert.deepEqual(result?.imageUrls,["https://www.brooklyn.be/blue.jpg"]);
  }
  const consistent='<meta property="og:url" content="'+right+'"><link rel="canonical" href="'+right+'">';
  assert.deepEqual(parseProduct(consistent+metadata,page)?.imageUrls,["https://www.brooklyn.be/red.jpg"]);
  assert.equal(parseProduct(consistent+metadata,page)?.brand,"Unrelated brand");
});


test("Generic photo renditions cannot use duplicate or conflicting sizes as same-file evidence",()=>{
  const page=new URL("https://www.brooklyn.be/products/shirt"),asset=page.origin+"/opaque.jpg",front=page.origin+"/product-front.jpg";
  const malformed=[asset+"?width=1200&width=1800",asset+"?sw=1200&width=1800",asset+"?width=13000",asset+"?width=800&height=800"];
  const html=jsonld(garment({url:page.href,image:[asset,front]}))+malformed.map(src=>'<img src="'+src+'" alt="Product only front view">').join("");
  const result=parseProduct(html,page);
  assert.ok(result?.imageUrls.includes(front));assert.ok(result?.imageUrls.includes(asset));
  for(const value of malformed){
    assert.ok(!result?.imageUrls.includes(value),value);
    assert.equal(isProductPhotoResponse(new URL(value),page,new URL(asset)),false,value);
  }
  assert.equal(isProductPhotoResponse(new URL(asset+"?width=1200&height=1800"),page,new URL(asset)),true);
  assert.equal(isProductPhotoResponse(new URL(asset+"?width=1200&view=red"),page,new URL(asset)),false);
});


test("failed upstream body cleanup cannot cause another photo request after a refusal",async()=>{
  const target=retailerUrl("https://www.brooklyn.be/products/shirt")!;
  for(const status of [401,403,429,451]){
    let calls=0;
    const result=await fetchRetailerProduct(target,async()=>{
      if(++calls===1)return htmlResponse(jsonld(garment({image:["/opaque-one.jpg","/opaque-two.jpg"]})));
      if(calls===2)return new Response(new ReadableStream<Uint8Array>({cancel(){return Promise.reject(Error("cleanup failed"));}}),{status});
      throw Error("Unexpected request after refusal");
    });
    assert.equal(result.name,"Blue striped Oxford shirt");
    assert.equal(result.photoStatus,"restricted");assert.equal(result.image,null);assert.equal(calls,2);
  }
});
test("failed upstream body cleanup cannot erase a Shopify endpoint refusal or absence",async()=>{
  const target=retailerUrl("https://www.amiparis.com/en-be/products/blue-shirt")!;
  const endpoint=shopifyProductEndpoint(target.url,target.retailer)!.href;
  const photo=new URL("/product-front.jpg",target.url).href;
  for(const status of [403,429,404]){
    const calls:string[]=[];
    const request=fetchRetailerProduct(target,async(input)=>{
      const url=String(input);calls.push(url);
      if(url===endpoint&&calls.length===1)return new Response(new ReadableStream<Uint8Array>({cancel(){return Promise.reject(Error("cleanup failed"));}}),{status});
      if(status!==404)throw Error("Unexpected HTML or photo fallback after refusal");
      if(url===target.url.href&&calls.length===2)return htmlResponse(jsonld(garment({url:target.url.href,image:photo})));
      if(url===photo&&calls.length===3)return new Response(jpegFixture(1200,1800),{headers:{"content-type":"image/jpeg"}});
      throw Error("Unexpected request");
    });
    if(status===404){
      const result=await request;
      assert.equal(result.name,"Blue striped Oxford shirt");
      assert.equal(result.photoStatus,"imported");
      assert.deepEqual(calls,[endpoint,target.url.href,photo]);
    }else{
      await assert.rejects(request,error=>error instanceof Error&&"status" in error&&error.status===status);
      assert.deepEqual(calls,[endpoint]);
    }
  }
});


test("observed retailer navigation cannot import even when it contains misleading product metadata",async()=>{
  for(const url of [
    "https://www.pullandbear.com/be/nl/heren/kleding/overhemden-n6313",
    "https://www.pullandbear.com/be/nl/heren/kleding/best-sellers-n6312?celement=1030765438",
    "https://www.pullandbear.com/null",
    "https://www.riverwoods.net/",
  ]){
    const target=retailerUrl(url)!;
    assert.ok(target,url);
    const markup=jsonld(garment({url,image:"/wrong-product.jpg"}));
    assert.equal(parseProduct(markup,target.url),null);
    let requests=0;
    await assert.rejects(fetchRetailerProduct(target,async()=>{requests++;return htmlResponse(markup);}),/not_a_product/);
    assert.equal(requests,0,url);
    const project="https://fixture.supabase.co",calls:string[]=[];
    const handler=createUserDirectedImportHandler({projectUrl:project,anonKey:"fixture-anon",serviceKey:"fixture-service"},async(input)=>{
      calls.push(String(input));
      if(String(input)===project+"/auth/v1/user")return Response.json({id:"11111111-2222-4333-8444-555555555555",email_confirmed_at:"2026-12-09T00:00:00Z"});
      throw Error("Unexpected quota or retailer request");
    });
    const result=await handler(new Request("https://fixture.example/import",{
      method:"POST",headers:{Authorization:"Bearer fixture","Content-Type":"application/json"},
      body:JSON.stringify({url,purpose:"private-wardrobe-v1",privateUse:true,includePhoto:true}),
    }));
    assert.equal(result.status,422,url);
    assert.deepEqual(await result.json(),{error:"not_a_product"});
    assert.deepEqual(calls,[project+"/auth/v1/user"]);
  }
});


test("Pull&Bear opaque colour and element selection survives client and Edge request and source normalization",()=>{
  // The documented non-Belgian URL is a reference for syntax only.
  const root="https://www.pullandbear.com/es/en/faux-fur-hooded-jacket-l07720332";
  const selected=root+"?cS=716&pelement=775847000";
  for(const normalize of [normalizeProductSourceUrl,productSourceUrl,clientPullbearRequest,edgePullbearRequest]){
    assert.equal(normalize(selected+"&utm_source=fixture"),selected);
    for(const bad of ["&cS=700","&cs=716","&color=red","&pelement=775847000"])assert.equal(normalize(selected+bad),null);
  }
  assert.equal(clientPullbearRequest(selected+"&token=private"),null);
  assert.equal(edgePullbearRequest(selected+"&token=private"),null);
  assert.equal(sameProductSourceUrl(selected,selected.replace("cS=716","cS=700")),false);
  assert.equal(sameProductSourceUrl(selected,root+"?pelement=775847000"),false);
  assert.equal(sameProductSourceUrl(selected,root+"?pelement=775847000&cS=716"),true);
  assert.equal(pullbearRelation([selected],new URL(selected)),"exact");
  assert.equal(pullbearRelation([selected.replace("cS=716","cS=700")],new URL(selected)),"path");
  assert.equal(pullbearRelation([selected+"&cs=716"],new URL(selected)),"unrelated");
  assert.equal(pullbearVariant(new URL(root+"?cS=716")),true);
  for(const request of [clientPullbearRequest,edgePullbearRequest])assert.equal(request("https://www.brooklyn.be/products/shirt?cS=716"),null);
  const hint=pullbearLinkHint(selected);
  assert.equal(hint?.sourceUrl,selected);assert.equal(hint?.category,"Outerwear");
  assert.equal(hint?.brand,"Pull&Bear");assert.equal(hint?.color,undefined);
  assert.equal(hint?.pattern,undefined);assert.equal("image" in (hint??{}),false);
});

test("Pull&Bear selected product needs exact evidence and never borrows a known wrong-colour photo",async()=>{
  const root="https://www.pullandbear.com/es/en/faux-fur-hooded-jacket-l07720332";
  const selected=root+"?cS=716&pelement=775847000",page=new URL(selected);
  const directory="https://static.pullandbear.net/assets/public/eb3f/1ab4/3fc94fc39125/bbb3c0f46bde/";
  const asset=(key:string)=>directory+key+"/"+key+".jpg?ts=1794557097166";
  const correct=asset("07720332716-M"),wrong=asset("07720332700-M"),other=asset("07720333716-M");
  const exact=jsonld({"@type":"Product",url:selected,name:"Faux fur hooded jacket",color:"Dark brown",image:[wrong,other,correct]});
  const metadata='<meta property="og:url" content="'+selected+'"><meta property="og:type" content="product"><meta property="og:title" content="Default red jacket"><meta property="product:color" content="Red"><meta property="og:image" content="'+wrong+'">';
  assert.deepEqual(parseProduct(exact+metadata,page)?.imageUrls,[correct]);
  assert.deepEqual(parseProduct(exact+metadata,page)?.colors,inferColors("Dark brown"));
  assert.equal(parseProduct(jsonld({"@type":"Product",url:root,name:"Default jacket",image:wrong}),page),null);
  assert.equal(parseProduct(jsonld({"@type":"Product",url:selected.replace("cS=716","cS=700"),name:"Other jacket",image:wrong}),page),null);
  assert.equal(parseProduct(exact,new URL(selected+"&cS=700")),null);
  assert.equal(isProductPhotoResponse(new URL(correct),page,new URL(correct)),true);
  assert.equal(isProductPhotoResponse(new URL(wrong),page,new URL(wrong)),false);
  assert.equal(isProductPhotoResponse(new URL(wrong),page,new URL(correct)),false);
  const calls:string[]=[];
  const result=await fetchRetailerProduct(retailerUrl(selected)!,async(input)=>{
    const value=String(input);calls.push(value);
    if(value===selected)return htmlResponse(exact+metadata);
    assert.equal(value,correct);
    return new Response(jpegFixture(1200,1800),{headers:{"content-type":"image/jpeg"}});
  });
  assert.equal(result.sourceUrl,selected);
  assert.equal(result.photoStatus,"imported");assert.deepEqual(calls,[selected,correct]);
});

test("Zalando: published Dutch styling and product categories remain exact-article scoped",()=>{
  // Actual public article routes, synthetic image IDs, captions and metadata.
  // These fixtures are not a live-import certification.
  const jacket=new URL("https://www.zalando.be/pullandbear-jas-brown-puc22t12z-o11.html");
  const shoe=new URL("https://www.zalando.be/river-woods-pantoffels-pantoffels-blauw-r4611d00r-k11.html");
  const image=(n:string)=>"https://img01.ztat.net/article/spp-media-p1/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/"+n.repeat(32)+".jpg?imwidth=1800";
  const model=image("b"),front=image("c"),unrelated=image("d");
  const data={"@type":"Product",sku:"PUC22T12Z-O11",name:"Jas - brown",brand:"Pull&Bear",color:"Brown",image:[model,front]};
  const html='<img src="'+model+'" alt="Bruine jas, gecombineerd met een blauwe jeans"><img src="'+front+'" alt="Vooraanzicht van de bruine jas"><img src="'+unrelated+'" alt="Product only front view">';
  const result=parseProduct(jsonld(data)+html,jacket);
  assert.equal(result?.category,"Outerwear");
  assert.deepEqual(result?.imageUrls,[front,model]);
  assert.equal(parseProduct(jsonld({...data,sku:"PUC22T12Z-O12"})+html,jacket),null);
  const footwear=parseProduct(jsonld({"@type":"Product",sku:"R4611D00R-K11",name:"Pantoffels - blauw",brand:"River Woods",color:"Blue",category:"Pantoffels",image:front}),shoe);
  assert.equal(footwear?.category,"Shoes");
  assert.equal(footwear?.brand,"River Woods");
});

test("Pull&Bear colorId-only and colorId/pelement metadata cannot borrow a different selected colour or page-level gallery",()=>{
  // Published URL syntax; synthetic image IDs and structured metadata.
  const root="https://www.pullandbear.com/gb/high-neck-jumper-l03558305";
  const directory="https://static.pullandbear.net/assets/public/aaaa/bbbb/cccc/dddd/";
  const asset=(key:string)=>directory+key+"/"+key+".jpg?ts=1731510422687";
  const exact=asset("03558305070-A8M"),wrong=asset("03558305418-M");
  const opaque="https://static.pullandbear.net/opaque.jpg";
  for(const suffix of ["?colorId=070","?pelement=677318356&colorId=070"]){
    const selected=root+suffix,page=new URL(selected);
    const data={"@type":"Product",url:selected,name:"High neck jumper",color:"Black",image:[wrong,exact]};
    const meta='<meta property="og:url" content="'+selected+'"><meta property="og:type" content="product"><meta property="og:title" content="Blue jumper"><meta property="product:color" content="Blue"><meta property="og:image" content="'+opaque+'">';
    const parsed=parseProduct(jsonld(data)+meta,page);
    assert.deepEqual(parsed?.imageUrls,[exact]);
    assert.deepEqual(parsed?.colors,inferColors("Black"));
    assert.equal(parseProduct(jsonld({...data,url:selected.replace("070","418")}),page),null);
    assert.equal(parseProduct(jsonld(data),new URL(selected+"&cS=418")),null);
    assert.equal(isProductPhotoResponse(new URL(wrong),page,new URL(wrong)),false);
    assert.equal(isProductPhotoResponse(new URL(exact),page,new URL(exact)),true);
  }
});

test("Pull&Bear: selected descriptive slug aliases retain exact article and photo identity through real fetcher redirects",async()=>{
  // The original URL syntax is documented. The renamed slug and responses
  // are synthetic fixtures, not a confirmed live redirect or product source.
  const original="https://www.pullandbear.com/gb/high-neck-jumper-l03558305?pelement=677318356&colorId=070";
  const canonical="https://www.pullandbear.com/gb/knitted-high-neck-jumper-l03558305?colorId=070&pelement=677318356";
  const target=retailerUrl(original)!;
  const directory="https://static.pullandbear.net/assets/public/aaaa/bbbb/cccc/dddd/";
  const correct=directory+"03558305070-A8M/03558305070-A8M.jpg";
  const wrong=directory+"03558305418-M/opaque.jpg";
  const data={"@type":"Product",url:original,name:"High neck jumper",color:"Black",image:[wrong,correct]};
  const calls:string[]=[];
  const result=await fetchRetailerProduct(target,async(input)=>{
    const value=String(input);calls.push(value);
    if(value===original)return new Response(null,{status:302,headers:{location:canonical}});
    if(value===canonical)return htmlResponse(jsonld(data));
    assert.equal(value,correct);
    return new Response(jpegFixture(1200,1800),{headers:{"content-type":"image/jpeg"}});
  });
  assert.equal(result.sourceUrl,canonical);
  assert.equal(result.photoStatus,"imported");
  assert.deepEqual(result.colors,inferColors("Black"));
  assert.deepEqual(calls,[original,canonical,correct]);
  for(const location of [
    canonical.replace("colorId=070","colorId=418"),
    canonical.replace("677318356","677318357"),
    canonical.replace("/gb/","/be/nl/"),
    canonical.replace("03558305","03558306"),
    canonical.replace("&pelement=677318356",""),
    canonical.replace("colorId=","cS="),
  ]){
    const denied:string[]=[];
    await assert.rejects(fetchRetailerProduct(target,async(input)=>{
      denied.push(String(input));
      if(denied.length!==1)throw Error("Unexpected request after identity mismatch");
      return new Response(null,{status:302,headers:{location}});
    }),/not_a_product/);
    assert.deepEqual(denied,[original]);
  }
});
