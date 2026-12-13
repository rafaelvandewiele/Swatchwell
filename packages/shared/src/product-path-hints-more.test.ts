import {describe,it,expect} from "vitest";
import {suggestProductFromLink} from "./product-link-hints";
import {normalizeProductSourceUrl,normalizePrivateImportRequestUrl,sameProductSourceUrl,matchesImportedProductRequest} from "./product-source";
import {isActiveImportUrl} from "./retailer-release";
import {normalizePrivateImportRequestUrl as edgeNormalize,productLinkRelation} from "../../../supabase/functions/import-wardrobe-product/product-evidence";

const examples=[
  [
    "Mango",
    "https://shop.mango.com/be/nl/p/heren/overhemden/linnen/100-linnen-regular-fit-overhemd/27085939/99/00",
    "Shirts",
    "Mango",
    true
  ],
  [
    "adidas",
    "https://www.adidas.be/nl/samba-og-schoenen/JR8848.html",
    "Shoes",
    "adidas",
    true
  ],
  [
    "COS",
    "https://www.cos.com/en-eu-e/men/menswear/shirts/cottonshirts/product/cotton-oxford-shirt-white-1307720014",
    "Shirts",
    "COS",
    true
  ],
  [
    "ARKET",
    "https://www.arket.com/en-eu/product/regular-oxford-shirt-bluewhite-0989216055/",
    "Shirts",
    "ARKET",
    true
  ],
  [
    "Dickies",
    "https://dickies.eu/en-be/products/hickory-long-sleeve-work-shirt-dk0a889sri21-blue",
    "Shirts",
    "Dickies",
    true
  ],
  [
    "Carhartt",
    "https://www.carhartt.com/en-eu/p/dearborn-relaxed-pocket-t-shirt/103296-DOVSREG",
    "T-shirts",
    "Carhartt",
    true
  ],
  [
    "WE Fashion",
    "https://www.wefashion.com/nl_BE/we-fashion-heren-slim-fit-overhemd-met-structuur-44942793_0100.html",
    "Shirts",
    null,
    true
  ],
  [
    "INNO",
    "https://www.inno.be/nl/print-stretch-overhemd/f4bd5dda-5333-4169-8a95-2e4d65d38f64.html",
    "Shirts",
    null,
    true
  ],
  [
    "Torfs",
    "https://www.torfs.be/nl/heren/schoenen/lage-schoenen/origin-beige-sneakers/36976809.html",
    "Shoes",
    null,
    true
  ],
  [
    "Essentiel Antwerp",
    "https://www.essentiel-antwerp.com/be_nl/p/blue-shirt-hamadeus",
    "Shirts",
    "Essentiel Antwerp",
    true
  ],
  [
    "LolaLiza",
    "https://www.lolaliza.com/be-nl/blouse_met_kant-optical_white-1115585.html",
    "Shirts",
    "LolaLiza",
    true
  ],
  [
    "Xandres",
    "https://www.xandres.com/nl-be/products/hemd-van-organisch-katoen-wit-14621-01-0166",
    "Shirts",
    "Xandres",
    true
  ],
  [
    "Mayerline",
    "https://www.mayerline.be/nl-be/shop-ameline/onze-collectie/blouses/loose-fit-blouse-met-pofmouw/001736BLD.html",
    "Shirts",
    null,
    true
  ],
  [
    "Paprika",
    "https://www.paprika-shopping.be/nl/products/blouse-met-tuniekhals-en-zebraprint-h26t000232",
    "Shirts",
    "Paprika",
    true
  ],
  [
    "ONLY",
    "https://www.only.com/nl-be/product/15401078_127_1378573/regular-fit-overhemd-kraag-verlaagde-schoudernaden-overhemd",
    "Shirts",
    null,
    true
  ],
  [
    "Vero Moda",
    "https://www.veromoda.com/nl-be/product/10366078_2051_1372883/relaxed-fit-overhemd-kraag-overhemd",
    "Shirts",
    "Vero Moda",
    true
  ],
  [
    "NAME IT",
    "https://www.nameit.com/nl-be/ni-kids-all-tops/ni-kids-all-tops-shirts/hemden/oxford-overhemd-13218953_Campanula_1183899.html",
    "Shirts",
    "NAME IT",
    true
  ],
  [
    "Bershka",
    "https://www.bershka.com/be/nl/overhemd-met-lange-mouw-en-ruitenprint-c0p251466584.html",
    "Shirts",
    "Bershka",
    true
  ],
  [
    "Stradivarius",
    "https://www.stradivarius.com/be/popeline-blouse-met-plooien-l02230536?colorId=003&pelement=513011626",
    "Shirts",
    "Stradivarius",
    true
  ],
  [
    "Reserved",
    "https://www.reserved.com/be/nl/slim-fit-katoenen-overhemd-2-568ht-00x",
    "Shirts",
    "Reserved",
    true
  ],
  [
    "Sinsay",
    "https://www.sinsay.com/de/de/skinny-jeans-in-washout-optik-263hr-59j",
    "Trousers",
    "Sinsay",
    true
  ],
  [
    "Primark",
    "https://www.primark.com/nl-be/p/oxford-overhemd-van-puur-katoen-met-regular-fit-zwart-991183046804",
    "Shirts",
    null,
    false
  ],
  [
    "Kiabi",
    "https://www.kiabi.be/nl/wit-recht-overhemd-wit_P622608C622609",
    "Shirts",
    null,
    false
  ],
  [
    "HEMA",
    "https://www.hema.com/nl-be/baby/babykleding/baby-truien-gilets/babytrui-noors-33048681.html",
    "Sweaters",
    "HEMA",
    true
  ],
  [
    "Peek & Cloppenburg",
    "https://www.peek-cloppenburg.de/de/p/eterna-regular-fit-modern-fit-businesshemd-aus-oxford-bleu-4431358",
    "Shirts",
    null,
    true
  ],
  [
    "Tommy Hilfiger",
    "https://be.tommy.com/regular-fit-lichtgewicht-oxford-overhemd-mw0mw42287ybr",
    "Shirts",
    "Tommy Hilfiger",
    true
  ],
  [
    "Calvin Klein",
    "https://www.calvinklein.be/oxford-katoenen-button-down-overhemd-lv140em1255ma",
    "Shirts",
    null,
    true
  ],
  [
    "Marc O'Polo",
    "https://www.marc-o-polo.com/nl-be/p/oxford-overhemd-regular-gemaakt-van-gestreept-biologisch-katoen-5000009436_4440",
    "Shirts",
    "Marc O'Polo",
    true
  ],
  [
    "Cast Iron",
    "https://castiron.pme-legend.com/nl/nl/overhemd-van-twill-jersey-black-zwart-csi00940-999",
    "Shirts",
    "Cast Iron",
    false
  ],
  [
    "Vanguard",
    "https://vanguard.pme-legend.com/be/nl/overhemd-met-korte-mouwen-en-ingeweven-streeppatroon-aqua-gray-grijs-vsis2605284-9089",
    "Shirts",
    "Vanguard",
    false
  ],
  [
    "Hackett London",
    "https://www.hackett.com/eu/en_be/pd/tailored-fit-washed-oxford-shirt-HM309361513.html",
    "Shirts",
    "Hackett London",
    true
  ],
  [
    "Brooks Brothers",
    "https://www.brooksbrothers.eu/en-nl/men/clothing/casual-shirts/regular-fit-oxford-non-iron-button-down-shirt-light-blue-1000095299US100199963.html",
    "Shirts",
    "Brooks Brothers",
    false
  ],
  [
    "Levi's",
    "https://www.levi.com/BE/nl_BE/kleding/heren/jeans/501-levis-original-jeans/p/005010165",
    "Trousers",
    "Levi's",
    true
  ],
  [
    "Diesel",
    "https://be.diesel.com/en/slim/slim-jeans-2019-d-strukt-0adbl-blue/A035580ADBL01.html",
    "Trousers",
    "Diesel",
    true
  ],
  [
    "Replay",
    "https://www.replayjeans.com/be/en/anbass-slim-fit-jeans-m914-000-661-e01-098/",
    "Trousers",
    "Replay",
    true
  ],
  [
    "Lee",
    "https://eu.lee.com/be-nl/shop/heren/stijlen/daren-regular-straight/daren-regular-straight-medium-stretch-jean-in-rinse-112118455.html",
    "Trousers",
    "Lee",
    true
  ],
  [
    "Wrangler",
    "https://eu.wrangler.com/be-nl/shop/jeans/heren-jeans-per-stijl/texas-regular-straight/texas-straight-high-stretch-jean-in-rustic-navy-112370854.html",
    "Trousers",
    "Wrangler",
    true
  ],
  [
    "PUMA",
    "https://eu.puma.com/be/nl/pd/puma-sport-logo-play-tee-men/694317?swatch=02",
    "T-shirts",
    "PUMA",
    true
  ],
  [
    "Notre",
    "https://www.notre-shop.com/collections/asics-mens/products/gel-1130-sneaker-in-white-storm-cloud",
    "Shoes",
    null,
    true
  ],
  [
    "Converse",
    "https://www.converse.com/shop/p/chuck-taylor-all-star-canvas-unisex-low-top-shoe/M9166_070.html",
    "Shoes",
    "Converse",
    true
  ],
  [
    "Vans",
    "https://www.vans.com/nl-be/p/old-skool-schoenen-VN000D3HY28",
    "Shoes",
    "Vans",
    true
  ],
  [
    "Decathlon",
    "https://www.decathlon.be/nl/p/wandelbroek-voor-heren-nh500-regular-bruin/327102/c259m8974717",
    "Trousers",
    null,
    true
  ],
  [
    "Foot Locker",
    "https://www.footlocker.be/nl/product/nike-air-max-tuned-1-heren-schoenen/314206535404.html",
    "Shoes",
    null,
    true
  ],
  [
    "Sarenza",
    "https://www.sarenza.com/be/nl/lage-sneakers-mr530-wit/PCID_596890.html",
    "Shoes",
    null,
    true
  ],
  [
    "Clarks",
    "https://www.clarks.com/en-be/desert-boot/26188312-p",
    "Shoes",
    "Clarks",
    true
  ],
  [
    "Timberland",
    "https://www.timberland.com/nl-be/p/heren-10029/timberland-premium-waterdichte-6-inch-boot-voor-heren-in-geel-TB110061713",
    "Shoes",
    "Timberland",
    true
  ],
  [
    "The North Face",
    "https://www.thenorthface.com/nl-be/p/heren-211701/1996-retro-nuptse-jas-voor-heren-NF0A3C8D?color=RH1",
    "Outerwear",
    "The North Face",
    true
  ],
  [
    "Patagonia",
    "https://eu.patagonia.com/be/en/product/mens-p-6-logo-responsili-tee/38504.html?cgid=mens-t-shirts",
    "T-shirts",
    "Patagonia",
    true
  ],
  [
    "Columbia",
    "https://www.columbiasportswear.be/NLBE/p/inner-limits-iii-waterdichte-jas-voor-heren-2071215.html?dwvar_2071215_color=013",
    "Outerwear",
    "Columbia",
    true
  ]
] as const;
describe("49 additional documented retailer link routes",()=>{
  it.each(examples)("%s gives local reviewable metadata without adding network permissions",(_shop,link,category,brand,opaque)=>{
    const hint=suggestProductFromLink(link);
    expect(hint).not.toBeNull();
    expect(hint?.sourceUrl).toBe(normalizeProductSourceUrl(link));
    expect(hint?.category).toBe(category);
    expect(hint?.brand).toBe(brand??undefined);
    expect(hint?.name.length).toBeGreaterThan(3);
    expect(hint).not.toHaveProperty("image");
    if(opaque)expect(hint?.color).toBeUndefined();
    expect(isActiveImportUrl(link)).toBe(false);
    const u=new URL(link);u.hostname+=".example.org";
    expect(suggestProductFromLink(u.href)).toBeNull();
    expect(suggestProductFromLink(new URL("/account",link).href)).toBeNull();
    expect(suggestProductFromLink(new URL("/collections/blue-shirts",link).href)).toBeNull();
    expect(suggestProductFromLink(link.replace("https:","http:"))).toBeNull();
    const unknown=link+(link.includes("?")?"&":"?")+"variant=123&token=private";
    expect(suggestProductFromLink(unknown)?.color).toBeUndefined();
    expect(normalizePrivateImportRequestUrl(unknown)).toBeNull();
    expect(edgeNormalize(unknown)).toBeNull();
    // These individually scoped routes reject any unproved product
    // selector even for a stored-source hint. Other routes may retain a
    // sanitized manual reference without propagating a private token.
    if(["PUMA","ARKET","Torfs","The North Face","Columbia"].includes(_shop)){
      expect(normalizeProductSourceUrl(unknown)).toBeNull();
      expect(suggestProductFromLink(unknown)).toBeNull();
    }else{
      expect(suggestProductFromLink(unknown)?.sourceUrl).not.toContain("token=");
    }
    expect(edgeNormalize(link)).toBe(normalizePrivateImportRequestUrl(link));
  });
  it("keeps two real Mango colour paths distinct and the published adidas product ID intact",()=>{
    const dark="https://shop.mango.com/be/nl/p/heren/overhemden/linnen/100-linnen-regular-fit-overhemd/27085939/99/00";
    const sand="https://shop.mango.com/be/nl/p/heren/overhemden/regular-fit/100-linnen-regular-fit-overhemd/27085939/07/00";
    const samba="https://www.adidas.be/nl/samba-og-schoenen/JR8848.html",white="https://www.adidas.be/nl/samba-og-schoenen/LB0965.html";
    for(const link of [dark,sand,samba,white]){
      expect(suggestProductFromLink(link)?.sourceUrl).toBe(link);
      expect(suggestProductFromLink(link)?.color).toBeUndefined();
      expect(suggestProductFromLink(link+"?color=red")?.color).toBeUndefined();
    }
    expect(sameProductSourceUrl(dark,sand)).toBe(false);
    expect(sameProductSourceUrl(samba,white)).toBe(false);
    expect(suggestProductFromLink(dark.replace("shop.mango.com","www.shop.mango.com"))).toBeNull();
  });
  it("does not collapse a composite colour into a single last shade",()=>{
    for(const suffix of ["black-white","dark-blue-light-blue","yellow-white","orange-and-white","purple-white","white-black-zwart","multicolour-white"]){
      expect(suggestProductFromLink("https://no-excess.com/products/travel-shirt-"+suffix)?.color).toBeUndefined();
    }
    expect(suggestProductFromLink("https://no-excess.com/products/travel-shirt-off-white")?.color).toBe("#F2EBDD");
    expect(suggestProductFromLink("https://no-excess.com/products/travel-shirt-yellow")?.color).toBe("#E1BC53");
  });
});

describe("Zalando exact SKU and category suggestions",()=>{
  const examples=[
    ["https://www.zalando.be/qs-regular-fit-stehkragen-aus-oxford-overhemd-tiefblau-qs122d0j2-k11.html","42","Shirts","#172D50"],
    ["https://fr.zalando.be/pier-one-chemise-dark-blue-pi922da31-k12.html","S","Shirts","#172D50"],
    ["https://www.zalando.be/polo-ralph-lauren-pet-dark-blue-po254b03r-k11.html","S","Accessories","#172D50"],
    ["https://www.zalando.be/adidas-originals-samba-sneakers-laag-ad115o03m-a11.html","45.5","Shoes",undefined],
    ["https://www.zalando.be/adidas-originals-trainingsvest-black-white-ad122t0gj-q11.html","XL","Outerwear",undefined],
    ["https://www.zalando.be/adidas-originals-trainingsvest-off-white-ad121g0pb-a11.html","XL","Outerwear","#F2EBDD"],
  ] as const;
  it.each(examples)("recognises %s without guessing a marketplace brand",(link,size,category,color)=>{
    const pasted=link+"?size="+size+"&utm_source=fixture";
    expect(normalizePrivateImportRequestUrl(pasted)).toBe(link);
    expect(edgeNormalize(pasted)).toBe(link);
    const hint=suggestProductFromLink(pasted);
    expect(hint?.sourceUrl).toBe(link);
    expect(hint?.category).toBe(category);
    expect(hint?.brand).toBeUndefined();
    expect(hint?.color).toBe(color);
    expect(suggestProductFromLink(pasted+"&size=L")?.color).toBeUndefined();
    expect(normalizePrivateImportRequestUrl(pasted+"&size=L")).toBeNull();
    expect(isActiveImportUrl(link)).toBe(false);
  });
  it("compares exact Belgian article variants without allowing cross-market or colour changes",()=>{
    const nl="https://www.zalando.be/pier-one-overhemd-dark-blue-pi922da31-k12.html",fr=examples[1][0];
    expect(sameProductSourceUrl(nl,fr)).toBe(true);
    expect(matchesImportedProductRequest(nl+"?size=S",{sourceUrl:fr})).toBe(true);
    expect(productLinkRelation([fr],new URL(nl))).toBe("exact");
    for(const different of [fr.replace("k12.html","k11.html"),fr.replace("fr.zalando.be","zalando.fr"),fr+"?color=red"]){
      expect(sameProductSourceUrl(nl,different)).toBe(false);
      expect(productLinkRelation([different],new URL(nl))).not.toBe("exact");
    }
    expect(normalizePrivateImportRequestUrl("https://example.com/pier-one-overhemd-pi922da31-k12.html?size=S")).toBeNull();
    expect(suggestProductFromLink("https://www.zalando.be/polo-ralph-lauren-po254b03r-k11.html")).toBeNull();
  });
});
