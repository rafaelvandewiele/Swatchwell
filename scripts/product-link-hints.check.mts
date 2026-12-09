import {test} from "node:test";
import assert from "node:assert/strict";
import {suggestProductFromLink} from "../packages/shared/src/product-link-hints.ts";
import {catalogLinkHint} from "../packages/shared/src/product-link-catalog.ts";
import {catalogProductRoute} from "../supabase/functions/import-wardrobe-product/catalog-retailer.ts";
import {finalCatalogRoute} from "../supabase/functions/import-wardrobe-product/final-retailer.ts";
import {northFaceStyle,jdSportsArticle} from "../supabase/functions/import-wardrobe-product/outdoor-retailer.ts";
import {columbiaStyle} from "../supabase/functions/import-wardrobe-product/columbia-selection.ts";
import {kiabiProduct,clarksArticle} from "../supabase/functions/import-wardrobe-product/remaining-retailer-media.ts";
import {vansArticle,timberlandArticle,snipesArticle} from "../supabase/functions/import-wardrobe-product/footwear-retailer.ts";
import {productLinkSuffixColour} from "../packages/shared/src/product-link-colour.ts";
import {normalizePrivateImportRequestUrl as clientNormalize} from "../packages/shared/src/product-source.ts";
import {normalizePrivateImportRequestUrl as edgeNormalize} from "../supabase/functions/import-wardrobe-product/product-evidence.ts";
// Exact product references already documented in the QA ledger. URL-only
// suggestions remain unverified and do not initiate any retailer request.
const references=[
  ["https://www.primark.com/nl-be/p/oxford-overhemd-van-puur-katoen-met-regular-fit-zwart-991183046804","Shirts",undefined,"#171717"],
  ["https://www.reserved.com/be/nl/slim-fit-katoenen-overhemd-2-568ht-00x","Shirts","Reserved",undefined],
  ["https://www.calvinklein.be/oxford-katoenen-button-down-overhemd-lv140em1255ma","Shirts",undefined,undefined],
  ["https://www.stradivarius.com/be/popeline-blouse-met-plooien-l02230536?colorId=003&pelement=513011626","Shirts","Stradivarius",undefined],
  ["https://castiron.pme-legend.com/nl/nl/overhemd-van-twill-jersey-black-zwart-csi00940-999","Shirts","Cast Iron","#171717"],
  ["https://vanguard.pme-legend.com/be/nl/overhemd-met-korte-mouwen-en-ingeweven-streeppatroon-aqua-gray-grijs-vsis2605284-9089","Shirts","Vanguard","#8B8D91"],
  ["https://www.thenorthface.com/nl-be/p/heren-211701/1996-retro-nuptse-jas-voor-heren-NF0A3C8D?color=RH1","Outerwear","The North Face",undefined],
  ["https://www.columbiasportswear.be/NLBE/p/inner-limits-iii-waterdichte-jas-voor-heren-2071215.html?dwvar_2071215_color=013","Outerwear","Columbia",undefined],
  ["https://www.kiabi.be/nl/wit-recht-overhemd-wit_P622608C622609","Shirts",undefined,"#FFFFFF"],
  ["https://www.clarks.com/en-be/desert-boot/26188312-p","Shoes","Clarks",undefined],
  ["https://www.vans.com/nl-be/p/old-skool-schoenen-VN000D3HY28","Shoes","Vans",undefined],
  ["https://www.timberland.com/nl-be/p/heren-10029/timberland-premium-waterdichte-6-inch-boot-voor-heren-in-geel-TB110061713","Shoes","Timberland","#E1BC53"],
  ["https://www.hackett.com/eu/en_be/pd/tailored-fit-washed-oxford-shirt-HM309361513.html","Shirts","Hackett London",undefined],
  ["https://www.brooksbrothers.eu/en-nl/men/clothing/casual-shirts/regular-fit-oxford-non-iron-button-down-shirt-light-blue-1000095299US100199963.html","Shirts","Brooks Brothers","#A9C9E9"],
  ["https://www.sarenza.com/be/nl/lage-sneakers-mr530-wit/PCID_596890.html","Shoes",undefined,"#FFFFFF"],
  ["https://www.sinsay.com/de/de/skinny-jeans-in-washout-optik-263hr-59j","Trousers","Sinsay",undefined],
  ["https://www.peek-cloppenburg.de/de/p/eterna-regular-fit-modern-fit-businesshemd-aus-oxford-bleu-4431358","Shirts",undefined,"#416A9B"],
  ["https://www.inno.be/nl/print-stretch-overhemd/f4bd5dda-5333-4169-8a95-2e4d65d38f64.html","Shirts",undefined,undefined],
  ["https://www.jdsports.be/product/brown-adidas-originals-samba-og/19731663_jdsportsbe/","Shoes",undefined,undefined],
  ["https://www.snipes.com/nl-be/p/adidas-originals-samba-og-bruin-103439","Shoes",undefined,"#79573E"],
] as const;
const serverRoute=(u:URL)=>!!(catalogProductRoute(u)||finalCatalogRoute(u)||northFaceStyle(u)||jdSportsArticle(u)||columbiaStyle(u)||kiabiProduct(u)||clarksArticle(u)||vansArticle(u)||timberlandArticle(u)||snipesArticle(u));
test("twenty documented catalogue links provide reviewable local details without a fabricated image or marketplace brand",()=>{
  for(const [url,category,brand,color] of references){
    const page=new URL(url),hint=suggestProductFromLink(url);
    assert.equal(serverRoute(page),true,url);assert.ok(catalogLinkHint(page),url);
    assert.ok(hint,url);assert.equal(hint.category,category,url);assert.equal(hint.brand,brand,url);assert.equal(hint.color,color,url);
    assert.equal(hint.sourceUrl,page.href,url);assert.ok(!("image" in hint));assert.ok(hint.name.length<=70);
    assert.deepEqual(suggestProductFromLink(url+(page.search?"&":"?")+"utm_source=fixture"),hint,url);
  }
});
test("catalogue hints reject lookalike domains, foreign store routes and non-product pages",()=>{
  for(const [url] of references){
    const u=new URL(url);u.hostname+=".example.org";
    assert.equal(suggestProductFromLink(u.href),null,u.href);
    const foreign=new URL(url);foreign.pathname+="/related";
    assert.equal(suggestProductFromLink(foreign.href),null,foreign.href);
    assert.equal(suggestProductFromLink(url.replace("https://","http://")),null,url);
  }
  for(const url of [
    "https://www.primark.com/nl-be/c/mannen/kleding/overhemden",
    "https://www.peek-cloppenburg.be/nl/myaccount/login",
    "https://www.inno.be/nl/merken/noexcess/search",
    "https://www.sarenza.com/be/nl/dames/schoenen/sneakers-136/",
    references[4][0].replace("castiron.pme-legend.com","vanguard.pme-legend.com"),
    references[5][0].replace("vanguard.pme-legend.com","www.vanguard.pme-legend.com"),
    references[18][0].replace("19731663","19731664"),
    references[19][0].replace("103439","103440"),
  ])assert.equal(suggestProductFromLink(url),null,url);
});
test("opaque or contradictory selectors never lend their colour or pattern to a new catalogue suggestion",()=>{
  const primark=references[0][0];
  for(const suffix of ["?color=red","?variant=42","?colorId=003","?token=private","?color=red&color=red","#variant-red"]){
    const result=suggestProductFromLink(primark+suffix);assert.equal(result?.category,"Shirts");assert.equal(result?.color,undefined,suffix);assert.equal(result?.pattern,undefined,suffix);
  }
  assert.equal(suggestProductFromLink(references[12][0]+"?color=800"),null);
  assert.equal(suggestProductFromLink(references[7][0]+"&dwvar_2071215_color=379"),null);
});
test("single-colour hints do not collapse composite colour names at any retailer",()=>{
  for(const slug of ["black-white","dark-blue-light-blue","yellow-white","orange-and-white","purple-white","white-black-zwart","multicolour-white"]){
    const result=suggestProductFromLink("https://no-excess.com/products/travel-shirt-"+slug);
    assert.equal(result?.category,"Shirts");assert.equal(result?.color,undefined,slug);
  }
  assert.equal(productLinkSuffixColour("shirt black zwart",true),"#171717");
  assert.equal(productLinkSuffixColour("shirt white black zwart",true),undefined);
  assert.equal(suggestProductFromLink("https://no-excess.com/products/travel-shirt-yellow")?.color,"#E1BC53");
});
test("existing supported links retain their category, pattern and unambiguous colours",()=>{
  const ct=suggestProductFromLink("https://www.charlestyrwhitt.com/eu/en_IE/pure-merino-zip-neck-jumper---olive-green/KNJ0432OLV.html?utm_source=x");
  assert.equal(ct?.name,"Pure merino zip neck jumper olive green");assert.equal(ct?.brand,"Charles Tyrwhitt");assert.equal(ct?.category,"Sweaters");assert.equal(ct?.color,"#687348");
  const page="https://no-excess.com/products/sedoc-travel-shirt-dark-brown";
  assert.equal(suggestProductFromLink(page)?.color,"#4D372A");
  assert.equal(suggestProductFromLink(page+"?color=navy")?.color,"#172D50");
  for(const suffix of ["?variant=123","?color=999","?color=blue&color=red","?variant=123&color=navy"])assert.equal(suggestProductFromLink(page+suffix)?.color,undefined);
  const scotch=suggestProductFromLink("https://www.scotchandsoda.com/fr-fr/products/cotton-seersucker-check-relaxed-shirt-185088-270-eggnog-check");assert.equal(scotch?.category,"Shirts");assert.equal(scotch?.pattern,"checked");
  assert.equal(suggestProductFromLink("https://www.brooklyn.be/nl/twelve-ounce-lichtblauw-the-oxford-hemd-blauw-201887186-1264")?.brand,undefined);
  const asics="https://www.asics.com/be/nl-be/gel-1130/p/1203A609-115.html";
  assert.deepEqual(suggestProductFromLink(asics),{sourceUrl:asics,name:"GEL-1130",brand:"ASICS",category:"Shoes"});
  for(const url of ["https://no-excess.com/products/shirts","https://no-excess.com/products/gift-card-shirt","https://no-excess.com/products/blue%2Fshirt",asics+"?color=999"])assert.equal(suggestProductFromLink(url),null,url);
});
test("Zalando fallback still recognizes audited clothing, shoes and accessories without fabricating a brand",()=>{
  const cases=[
    ["https://www.zalando.be/qs-regular-fit-stehkragen-aus-oxford-overhemd-tiefblau-qs122d0j2-k11.html","42","Shirts","#172D50"],
    ["https://fr.zalando.be/pier-one-chemise-dark-blue-pi922da31-k12.html","S","Shirts","#172D50"],
    ["https://www.zalando.be/polo-ralph-lauren-pet-dark-blue-po254b03r-k11.html","S","Accessories","#172D50"],
    ["https://www.zalando.be/adidas-originals-samba-sneakers-laag-ad115o03m-a11.html","45.5","Shoes",undefined],
    ["https://www.zalando.be/adidas-originals-trainingsvest-black-white-ad122t0gj-q11.html","XL","Outerwear",undefined],
    ["https://www.zalando.be/adidas-originals-trainingsvest-off-white-ad121g0pb-a11.html","XL","Outerwear","#F2EBDD"],
  ] as const;
  for(const [url,size,category,color] of cases){
    const result=suggestProductFromLink(url+"?size="+size);assert.ok(result,url);assert.equal(result.sourceUrl,url);assert.equal(result.category,category);assert.equal(result.brand,undefined);assert.equal(result.color,color);
    assert.equal(suggestProductFromLink(url+"?size="+size+"&size=L")?.color,undefined);
  }
});
test("shared and Edge request normalization remains in parity",()=>{
  for(const [url] of references){
    for(const suffix of ["","token=private","variant=1&variant=2","utm_source=fixture","color=blue"]){
      const input=url+(suffix?(url.includes("?")?"&":"?")+suffix:"");assert.equal(clientNormalize(input),edgeNormalize(input),input);
    }
  }
});

test("Lacoste URL-only suggestions require a selected article and retain opaque colour codes without guessing a shade",()=>{
  const prefix="https://www.lacoste.com/be/nl/lacoste/heren/kleding/polos/short-sleeves/";
  for(const [suffix,source] of [
    ["L1212-00-59X.html","L1212-00-59X.html"],
    ["L1212-00-59X.html?size=7&utm_source=fixture","L1212-00-59X.html"],
    ["L1212-00.html?color=59X&size=7","L1212-00.html?color=59X"],
    ["L1212-00-056.html","L1212-00-056.html"],
  ]){
    assert.deepEqual(suggestProductFromLink(prefix+suffix),{sourceUrl:prefix+source,name:"L1212 polo shirt",brand:"Lacoste",category:"Polo shirts"});
    assert.equal(clientNormalize(prefix+suffix),edgeNormalize(prefix+suffix));
  }
});
test("Lacoste URL-only suggestions reject missing, conflicting or unknown variant selectors and unobserved categories",()=>{
  const prefix="https://www.lacoste.com/be/nl/lacoste/heren/kleding/polos/short-sleeves/";
  for(const suffix of ["L1212-00.html","L1212-00.html?size=7","L1212-00-59X.html?color=056","L1212-00-59X.html?color=59X&color=59X","L1212-00-59X.html?size=S","L1212-00-59X.html?size=7&size=8","L1212-00-59X.html?variant=42","L1212-00-59X.html?token=private","L1212-00-59X.html#variant-red",""]){
    assert.equal(suggestProductFromLink(prefix+suffix),null,suffix);
  }
  for(const url of [prefix.replace("www.lacoste.com","lacoste.com.example.org"),prefix.replace("polos/short-sleeves","shirts/short-sleeves"),prefix.replace("heren","account"),prefix.replace("polos/","polos%2F")])assert.equal(suggestProductFromLink(url+"L1212-00-59X.html"),null,url);
});
