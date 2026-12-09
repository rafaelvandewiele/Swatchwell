import { describe, expect, it } from "vitest";
import { retailers } from "./retailers";
import { CATALOG_RETAILER_NAMES, normalizeProductSourceUrl } from "@swatchwell/shared";
import { productSourceUrl } from "./product-evidence";
import { parseProduct, retailerUrl, shopifyProductEndpoint } from "./product";

const requested = ["zalando","ralph","massimo","boggi","suitsupply","jackjones","ami","dickies","carharttwip","brooklyn","danjohn","pmelegend","zara","hm"];
describe("Belgian retailer catalog", () => {
  it("keeps the web and mobile retailer directory in sync with the authoritative server catalog", () => {
    expect([...CATALOG_RETAILER_NAMES].sort()).toEqual(Object.values(retailers).map(shop => shop.name).sort());
    expect(new Set(CATALOG_RETAILER_NAMES).size).toBe(CATALOG_RETAILER_NAMES.length);
  });
  it("uses the same source-link privacy policy in the clients and importer", () => {
    for (const link of [
      "https://example.com/product?color=blue&variant=3&token=secret&utm_source=test#detail",
      "https://example.com/product?dwvar_BO25A0416_color=LTBL",
      "https://user:password@example.com/product",
      "http://example.com/product",
    ]) expect(normalizeProductSourceUrl(link)).toBe(productSourceUrl(link));
  });
  it("contains every requested store plus at least 50 others", () => {
    expect(Object.keys(retailers).length).toBeGreaterThanOrEqual(64);
    expect(Object.keys(retailers)).toEqual(expect.arrayContaining(requested));
    const pageHosts = Object.values(retailers).flatMap(shop => shop.pages);
    expect(new Set(pageHosts).size).toBe(pageHosts.length);
  });
  it.each(Object.entries(retailers))("recognises exact hosts and parses structured product metadata for %s", (key, shop) => {
    for (const host of shop.pages) {
      expect(retailerUrl("https://"+host+"/item")?.retailer).toBe(key);
      expect(retailerUrl("https://"+host+".evil.example/item")).toBeNull();
      expect(retailerUrl("https://"+host+":444/item")).toBeNull();
    }
    const page = new URL("https://"+shop.pages[0]+(key==="zalando"?"/fixture-blue-striped-shirt-qs122d0j2-k11.html":"/shirt"));
    const html = '<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Blue striped Oxford shirt",brand:{name:"Sample brand"},color:"Light blue / white",image:"/product-front.jpg",...(key==="zalando"?{url:page.href}: {})})+'</script>';
    expect(parseProduct(html,page)).toMatchObject({name:"Blue striped Oxford shirt",brand:"Sample brand",category:"Shirts",colors:["#A9C9E9","#FFFFFF"],pattern:"striped",imageUrls:[new URL("/product-front.jpg",page).href]});
    for (const cdn of shop.images) {
      if (!shop.pages.includes(cdn)) expect(retailerUrl("https://"+cdn+"/item",key)).toBeNull();
      expect(retailerUrl(cdn==="images.hackett.com"?"https://images.hackett.com/dw/image/v2/BLRQ_PRD/on/demandware.static/-/Sites-hkt-master-catalog/default/dw5919a9b7/images/hi-res/HM309361_513_01_MO.jpg?q=60&sw=600":cdn==="cdn.sarenza.cloud"?"https://cdn.sarenza.cloud/_img/productsv4/0000226179/0000226179_596890_09.jpg":cdn==="assets.vans.eu"?"https://assets.vans.eu/images/t_img/c_fill%2Cg_center%2Cf_auto%2Ch_2500%2Cw_2000/v1751996223/VN000D3HY28-HERO/Old-Skool-Shoes-VANS-Black-HERO.jpg":cdn==="assets.timberland.eu"?"https://assets.timberland.eu/images/t_img/f_auto%2Ch_1300%2Ce_sharpen%3A60%2Cw_1300/dpr_2.0/v1712583859/TB110061713-ALT4/Timberland-Premium-6Inch-Waterproof-Boot-for-Men-in-Yellow-TBL-Yellow-ALT4.png":cdn==="media.columbia.com"?"https://media.columbia.com/i/columbia/2071215_013_f_om?fmt=auto&h=806&w=768":cdn==="static.kiabi.be"?"https://static.kiabi.be/images/wit-recht-overhemd-wit-xe383_2_hd1.jpg?width=800":cdn==="cdn.media.amplience.net"&&key==="clarks"?"https://cdn.media.amplience.net/i/clarks/26188312_GW_4?fmt=auto&img404=imageNotFound&qlt=75&w=2088":cdn==="assets.thenorthface.eu"?"https://assets.thenorthface.eu/images/t_img/c_fill%2Cf_auto%2Ch_2500%2Ce_sharpen%3A60%2Cw_2000/v1778683660/NF0A3C8DRH1-HERO/Mens-1996-Retro-Nuptse-Jacket-TNF-Burgundy-CrushTNF-Black-HERO.jpg":cdn==="imageseu.lee.com"?"https://imageseu.lee.com/is/image/EULee/112118455_1?%24PDP24-XXLARGE%24=&fit=crop":cdn==="imageseu.wrangler.com"?"https://imageseu.wrangler.com/is/image/EUWrangler/112386860_1?%24PDP24-XXLARGE%24=&fit=crop":cdn==="xcdn.next.co.uk"?"https://xcdn.next.co.uk/common/items/default/default/itemimages/3_4Ratio/product/lge/F30002s7.jpg?im=Resize%2Cwidth%3D750":cdn==="lscoglobal.scene7.com"?"https://lscoglobal.scene7.com/is/image/lscoglobal/MB_00501-0165_LSE_CM_D1?fit=crop%2C1&fmt=jpeg&hei=2500&op_usm=0.6%2C0.6%2C8&qlt=70&resMode=sharp2&wid=2000":cdn==="cdn.aboutstatic.com"?"https://cdn.aboutstatic.com/file/images/d8f05c32a98bbeac6593c3df5eacbcb1.jpg?brightness=0.96&height=480&quality=75&trim=1&width=360":cdn==="image1.lacoste.com"?"https://image1.lacoste.com/dw/image/v2/AAQM_PRD/on/demandware.static/Sites-BE-Site/Sites-master/nl_BE/dwc4521a78/L1212_59X_20.jpg?impolicy=pctp&imwidth=320":cdn==="media.mango.com"?"https://media.mango.com/is/image/punto/37017935-50-900?wid=2048":cdn==="images.only.com"?"https://images.only.com/15401078/5310018/002/only-onllaxyl-sstringdetailshirtwvnex-grijs.jpg?bg-color=%23f5f5f5&format=auto&key=productTile_mainImage-DESKTOP&metadata=c2p&quality=90&v=7e9b4073497c3d59a59d5c95a63422b8&width=700":cdn==="media.mayerline.be"?"https://media.mayerline.be/may/products/images/001736BLD_70_l.jpg":cdn==="assets.footlocker.com"?"https://assets.footlocker.com/is/image/FLDM/314206535404_01?bfc=on&fmt=webp-alpha&scl=1":cdn==="checkout.selected.com"?"https://checkout.selected.com/dw/image/v2/BDTC_PRD/on/demandware.static/-/Sites-pim-catalog/default/dw42e93f21/pim-static/SL/16101696/16101696_ChocolateChip_1310601_003.jpg?sm=fit&strip=false&sw=1730":cdn==="cdn.media.amplience.net"&&key==="primark"?"https://cdn.media.amplience.net/i/primark/991183046804_05":cdn==="cdn.media.amplience.net"?"https://cdn.media.amplience.net/i/carhartt_wip/I034525_01_35-ST-01?%24ST%24=&fmt=auto&qlt=default&w=3840":cdn==="assets.digitalcontent.marksandspencer.app"?"https://assets.digitalcontent.marksandspencer.app/images/w_2560%2Cq_auto%2Cf_auto/SD_01_T38_5324_FS_X_EC_0/Embellished-Funnel-Neck-Knitted-Top":"https://"+cdn+"/item",key,true)?.retailer).toBe(key);
    }
    expect(retailerUrl("https://127.0.0.1/image.jpg",key,true)).toBeNull();
    expect(retailerUrl("https://unknown.example/image.jpg",key,true)).toBeNull();
  });
  it("does not mistake a multibrand shop for the product brand", () => {
    const html='<script type="application/ld+json">{"@type":"Product","name":"Blue shirt"}</script>';
    expect(parseProduct(html,new URL("https://www.brooklyn.be/nl/shirt"))?.brand).toBe("");
    expect(parseProduct(html,new URL("https://www.boggi.com/shirt"))?.brand).toBe("Boggi Milano");
  });
  it("uses public Shopify endpoints only for configured storefront product paths", () => {
    expect(shopifyProductEndpoint(new URL("https://danjohn.com/it-it/products/camicia"),"danjohn")?.href).toBe("https://danjohn.com/it-it/products/camicia.js");
    expect(shopifyProductEndpoint(new URL("https://www.amiparis.com/collections/men/products/shirt"),"ami")?.href).toBe("https://www.amiparis.com/products/shirt.js");
    expect(shopifyProductEndpoint(new URL("https://www.zalando.be/products/shirt"),"zalando")).toBeNull();
  });
});


describe("model-free product gallery preference for the entire supported catalog",()=>{
  it.each(Object.entries(retailers))("discovers an explicitly related studio image for %s without importing another colour",(id,shop)=>{
    const page=new URL("https://"+shop.pages[0]+(id==="zalando"?"/fixture-blue-shirt-qs122d0j2-k11.html":"/shirt"));
    const host=shop.images.find(host=>!["cdn.media.amplience.net","assets.digitalcontent.marksandspencer.app","assets.footlocker.com","media.mayerline.be","media.mango.com","image1.lacoste.com","cdn.aboutstatic.com","xcdn.next.co.uk","imageseu.lee.com","imageseu.wrangler.com","assets.thenorthface.eu","media.columbia.com","static.kiabi.be","assets.vans.eu","assets.timberland.eu","images.hackett.com","cdn.sarenza.cloud"].includes(host))??shop.pages[0];
    const root="https://"+host+"/gallery/";
    const model=root+"ART123456_blue_model_front_01.jpg";
    const front=root+"ART123456_blue_packshot_front_02.jpg";
    const html='<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Blue shirt",url:page.href,image:id==="zalando"?[model,front]:model,color:"Blue"})+'</script>'+
      '<button data-image-url="'+front+'" data-image-type="packshot" data-view="front"></button>'+
      '<img src="'+root+'ART123456_red_packshot_front_02.jpg"><img src="'+root+'ART123457_blue_packshot_front_02.jpg">'+
      '<img src="'+root+'ART123456_blue_swatch.jpg"><img src="https://evil.example/gallery/ART123456_blue_packshot_front_02.jpg">';
    expect(parseProduct(html,page)?.imageUrls).toEqual([front,model]);
  });
});


it.each([
  ["zeb","https://www.zeb.be/products/premium-by-jack-jones-hemden-korte-mouwen-blauw-12289361-navy-blazer-aop"],
  ["noexcess","https://no-excess.com/products/sedoc-travel-shirt-dark-brown"],
  ["dstrezzed","https://www.dstrezzed.com/products/ben-polo"],
])("enables the verified public product gallery for %s", (id,source)=>{
  expect(shopifyProductEndpoint(new URL(source),id)?.href).toBe(source+".js");
  expect(retailerUrl("https://cdn.shopify.com/s/files/1/0123/4567/8910/files/test.jpg",id,true)?.retailer).toBe(id);
  expect(retailerUrl("https://cdn.shopify.com/s/files/1/0123/4567/8910/files/test.jpg",id)).toBeNull();
});


it("preserves the working HTML routes until the alternative gallery is proven non-regressive",()=>{
  expect(shopifyProductEndpoint(new URL("https://www.armedangels.com/fr-fr/products/rib-knit-sweater-frosted-rose"),"armedangels")).toBeNull();
  expect(shopifyProductEndpoint(new URL("https://www.scotchandsoda.com/fr-fr/products/cotton-seersucker-check-relaxed-shirt-185088-270-eggnog-check"),"scotchsoda")).toBeNull();
});

describe("Observed Carhartt WIP and Marks & Spencer gallery routes",()=>{
  const front="https://cdn.media.amplience.net/i/carhartt_wip/I034525_01_35-ST-01?%24ST%24=&fmt=auto&qlt=default&w=3840";
  const model=front.replace("-ST-01","-OF-01").replace("%24ST%24","%24OF%24");
  const back=front.replace("-ST-01","-ST-02");
  const other=front.replace("_01_35","_02_XX");
  const page=new URL("https://www.carhartt-wip.com/en-be/p/l-s-lucas-shirt-blue-bleached-1085");
  it("uses only the retailer tenant and known photo views, preferring the exact article's studio front",()=>{
    const html='<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Blue shirt",color:"Blue",url:page.href,image:model})+'</script>'+
      '<img src="'+front+'"><img src="'+back+'"><img src="'+other+'">';
    expect(parseProduct(html,page)?.imageUrls).toEqual([front,back,model]);
    expect(retailerUrl(front,"carharttwip")).toBeNull();
    expect(retailerUrl(front,"carharttwip",true)?.retailer).toBe("carharttwip");
    for(const url of [front.replace("carhartt_wip","another_tenant"),front+"&src=https://example.com/image.jpg",front.replace("%24ST%24","%24OF%24"),front+"&w=100"])expect(retailerUrl(url,"carharttwip",true)).toBeNull();
  });
  it("accepts a published M&S image and classifies knitted tops without enabling arbitrary CDN paths",()=>{
    const photo="https://assets.digitalcontent.marksandspencer.app/images/w_2560%2Cq_auto%2Cf_auto/SD_01_T38_5324_FS_X_EC_0/Embellished-Funnel-Neck-Knitted-Top";
    const page=new URL("https://www.marksandspencer.com/embellished-funnel-neck-knitted-top-with-wool/p/clp61248223");
    const html='<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Embellished Funnel Neck Knitted Top with Wool",url:page.href,image:photo})+'</script>';
    expect(parseProduct(html,page)).toMatchObject({category:"Sweaters",imageUrls:[photo]});
    expect(retailerUrl(photo,"marksandspencer")).toBeNull();
    expect(retailerUrl(photo,"marksandspencer",true)?.retailer).toBe("marksandspencer");
    expect(retailerUrl(photo.replace("/SD_01_","/other_01_"),"marksandspencer",true)).toBeNull();
  });
});
