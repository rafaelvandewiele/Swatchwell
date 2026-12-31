import { describe, expect, it } from "vitest";
import { inferCategory, inferColors, inferTitleColors, inferPattern, parseProduct, parseShopifyProduct, retailerUrl, shopifyProductEndpoint } from "./product";

const url = new URL("https://www.charlestyrwhitt.com/eu/shirt.html");
describe("retailer import policy", () => {
  it("allows explicit HTTPS retailer domains only", () => {
    expect(retailerUrl(url.href)?.retailer).toBe("tyrwhitt");
    for (const value of ["http://www.charlestyrwhitt.com/a", "https://www.charlestyrwhitt.com.evil.example/a", "https://user@www.charlestyrwhitt.com/a", "https://www.charlestyrwhitt.com:444/a", "https://127.0.0.1/a", "https://[::1]/a", "file:///etc/passwd"]) expect(retailerUrl(value)).toBeNull();
    expect(retailerUrl("https://static.zara.net/image.jpg", "tyrwhitt", true)).toBeNull();
    expect(retailerUrl("https://static.zara.net/image.jpg", "zara", true)).not.toBeNull();
  });
});
describe("product metadata", () => {
  it("extracts structured product name, brand, colors, pattern, category and photos", () => {
    const html = '<script type="application/ld+json">' + JSON.stringify({ "@graph": [{ "@type": "Product", name: "Blue striped Oxford shirt", brand: {name: "Example"}, color: "Light blue / white", image: [{contentUrl: "/image.jpg"}] }] }) + "</script>";
    expect(parseProduct(html, url)).toEqual({ name: "Blue striped Oxford shirt", brand: "Example", colors: ["#A9C9E9", "#FFFFFF"], pattern: "striped", category: "Shirts", imageUrls: [new URL("/image.jpg", url).href] });
  });
  it("does not mistake a general website or related product for a garment", () => {
    expect(parseProduct('<meta property="og:title" content="Home"><meta property="og:image" content="/logo.png">', url)).toBeNull();
    expect(parseProduct('<script type="application/ld+json">{"@type":"WebPage","relatedLink":{"@type":"Product","name":"Unrelated"}}</script>', url)).toBeNull();
  });
  it("prefers an explicitly matching product variant, without mixing colours", () => {
    const group = { "@type": "ProductGroup", name: "Oxford shirt", hasVariant: [{ "@type": "Product", name: "Red shirt", color: "red", url: "/eu/shirt.html?color=red" }, { "@type": "Product", name: "Blue shirt", color: "blue", url: "/eu/shirt.html?color=blue" }] };
    const html = '<script type="application/ld+json">' + JSON.stringify(group) + "</script>";
    expect(parseProduct(html, new URL(url.href + "?color=blue"))?.colors).toEqual(["#416A9B"]);
    expect(parseProduct(html, url)?.colors).toEqual([]);
    expect(parseProduct(html, new URL(url.href + "?utm_source=example&color=blue"))?.colors).toEqual(["#416A9B"]);
    expect(parseProduct(html, new URL(url.href + "?color=green"))?.colors).toEqual([]);
  });
  it("rejects ambiguous unrelated products on a listing page", () => {
    const html = '<script type="application/ld+json">' + JSON.stringify([
      { "@type": "Product", name: "Red shirt", url: "/eu/red.html" },
      { "@type": "Product", name: "Blue shirt", url: "/eu/blue.html" },
    ]) + "</script>";
    expect(parseProduct(html, url)).toBeNull();
  });
  it("uses explicit product colour metadata before title and recognises solid patterns", () => {
    const html = '<meta property="og:type" content="product"><meta property="og:title" content="Solid white shirt"><meta property="product:color" content="navy">';
    expect(parseProduct(html, url)).toMatchObject({ colors: ["#172D50"], pattern: "solid" });
  });
  it("supports single-product microdata and strict retailer detail paths", () => {
    const micro = '<div itemscope itemtype="https://schema.org/Product"><meta itemprop="name" content="Blue striped shirt"><meta itemprop="color" content="Light blue"><img itemprop="image" src="/shirt.jpg"></div>';
    expect(parseProduct(micro, url)).toMatchObject({ name: "Blue striped shirt", colors: ["#A9C9E9"], pattern: "striped", imageUrls: [new URL("/shirt.jpg", url).href] });
    const og = '<meta property="og:type" content="website"><meta property="og:title" content="Gestreept overhemd"><meta property="og:image" content="https://static.massimodutti.net/shirt.jpg"><meta property="product:color" content="Hemelsblauw">';
    expect(parseProduct(og, new URL("https://www.massimodutti.com/nl/overhemd-l02107263"))).toMatchObject({ category: "Shirts", colors: ["#A9C9E9"], pattern: "striped" });
    expect(parseProduct(og, new URL("https://www.massimodutti.com/nl/overhemden"))).toBeNull();
  });
  it("uses a product title and SKU-specific retailer photo when structured metadata is missing", () => {
    const page = new URL("https://www.charlestyrwhitt.com/eu/en_IE/shirt/FOH0004LBU.html");
    const html = '<title>Non-Iron Herringbone Stripe Shirt – Light Blue | Charles Tyrwhitt EU</title><img src="/images/FOH0004LBU/FOH0004LBU_COLLAR_DETAIL.jpg"><img data-src="/images/FOH0004LBU/FOH0004LBU_FRONT.jpg"><img src="/images/FOH0001RED_FRONT.jpg">';
    const product = parseProduct(html, page);
    expect(product).toMatchObject({ name: "Non-Iron Herringbone Stripe Shirt – Light Blue", brand: "Charles Tyrwhitt", category: "Shirts", colors: ["#A9C9E9"], pattern: "herringbone" });
    expect(product?.imageUrls).toEqual(["https://www.charlestyrwhitt.com/images/FOH0004LBU/FOH0004LBU_FRONT.jpg"]);
    expect(parseProduct('<title>Blue shirt</title><img src="/images/FOH0001RED_FRONT.jpg">', page)).toBeNull();
  });
  it("prefers an isolated folded garment over a model-front photo of the same article, excluding details", () => {
    const page = new URL("https://www.charlestyrwhitt.com/eu/en_IE/shirt/FOH0004LBU.html");
    const collar = "/on/demandware.static/-/Sites-ctshirts-master/default/dw81239d17/FOH/FOH0004LBU/FOH0004LBU_COLLAR_DETAIL_01.jpg";
    const front = "/dw/image/v2/AAWJ_PRD/on/demandware.static/-/Sites-ctshirts-master/default/dwd891b9bf/FOH/FOH0004LBU/FOH0004LBU_MODEL_FRONT_02.jpg?sh=1200&sw=960";
    const folded = "/FOH/FOH0004LBU/FOH0004LBU_FOLDED_04.jpg";
    const html = '<script type="application/ld+json">' + JSON.stringify({"@type":"Product",name:"Non-Iron Herringbone Stripe Shirt – Light Blue",image:collar}) + '</script><img src="'+collar+'"><img src="'+folded+'"><img data-src="'+front+'"><img src="/FOH/FOH0004RED/FOH0004RED_FRONT.jpg"><img src="/FOH/FOH0004LBU/FOH0004LBU_SWATCH.jpg"><meta property="og:image" content="/images/3-line-logo.png">';
    expect(parseProduct(html,page)?.imageUrls).toEqual([new URL(folded,page).href,new URL(front.replace(/^\/dw\/image\/v2\/[^/]+/,"").split("?")[0],page).href]);
    expect(parseProduct('<script type="application/ld+json">{"@type":"Product","name":"Blue shirt","image":"'+collar+'"}</script>',page)?.imageUrls).toEqual([]);
  });
  it("prefers an explicitly matching UNIQLO colour asset to a default variant photo", () => {
    const page = new URL("https://www.uniqlo.com/be/en/products/E486578-000/00?colorDisplayCode=65");
    const imageRoot = "https://image.uniqlo.com/UQ/ST3/eu/imagesgoods/486578/item/";
    const html = '<meta property="og:type" content="product"><meta property="og:title" content="Oxford Shirt (Striped)"><meta property="og:image" content="'+imageRoot+'eugoods_01_486578.jpg"><img src="'+imageRoot+'goods_65_486578_chip.jpg"><img src="'+imageRoot+'eugoods_65_486578.jpg"><img src="'+imageRoot+'eugoods_65_486578_detail.jpg">';
    expect(parseProduct(html,page)?.imageUrls).toEqual([imageRoot+"eugoods_65_486578.jpg"]);
    page.searchParams.set("colorDisplayCode", "[");
    expect(() => parseProduct(html,page)).not.toThrow();
  });
  it("does not use a parent page's default image for a specifically selected structured variant", () => {
    const group = {"@type":"ProductGroup",name:"Oxford shirt",hasVariant:[
      {"@type":"Product",name:"Red shirt",url:"/eu/shirt.html?color=red",image:"/red.jpg"},
      {"@type":"Product",name:"Blue shirt",url:"/eu/shirt.html?color=blue",image:"/blue.jpg"},
    ]};
    const html = '<meta property="og:image" content="/red.jpg"><script type="application/ld+json">' + JSON.stringify(group) + '</script>';
    expect(parseProduct(html,new URL(url.href+"?color=blue"))?.imageUrls).toEqual([new URL("/blue.jpg",url).href]);
    expect(parseProduct(html,url)?.imageUrls).toEqual([]);
  });
  it("parses linked data with optional charset and JSON entity encoding without evaluating scripts", () => {
    const html = '<script type="application/ld+json; charset=UTF-8"><!--{&quot;@type&quot;:&quot;schema:Product&quot;,&quot;name&quot;:&quot;White shirt&quot;}--></script>';
    expect(parseProduct(html, url)).toMatchObject({ name: "White shirt", colors: ["#FFFFFF"] });
  });
  it("retains the selected UNIQLO colour family and cleans retailer branding", () => {
    const page = new URL("https://www.uniqlo.com/be/en/products/E486578-000/00?colorDisplayCode=65");
    const html = '<meta property="og:type" content="website"><meta property="og:title" content="Oxford Shirt (Striped) | UNIQLO BE"><meta property="og:image" content="https://image.uniqlo.com/example.jpg">';
    expect(parseProduct(html, page)).toMatchObject({name: "Oxford Shirt (Striped)", brand: "UNIQLO", category: "Shirts", colors: ["#416A9B"], pattern: "striped"});
    const unknownVariant = new URL(page.href);
    unknownVariant.searchParams.set("colorDisplayCode", "99");
    expect(parseProduct(html, unknownVariant)?.colors).toEqual([]);
  });
  it("supports product Open Graph metadata and decodes entities", () => {
    expect(parseProduct('<meta content="product" property="og:type"><meta property="og:title" content="White &amp; navy striped shirt"><meta property="og:image" content="/a.jpg">', url)).toMatchObject({name: "White & navy striped shirt", colors: ["#FFFFFF", "#172D50"], pattern: "striped"});
  });
  it("extracts Italian garments and product attributes used on multilingual shops", () => {
    const product = {"@type":"Product",name:"Camicia in cotone",additionalProperty:[{name:"Colore",value:"celeste"},{name:"Fantasia",value:"a righe"}],image:"/shirt-front.jpg"};
    const html = '<script type="application/ld+json">'+JSON.stringify(product)+'</script>';
    expect(parseProduct(html,new URL("https://www.boggi.com/it_IT/camicia-BO25A0416.html"))).toMatchObject({name:"Camicia in cotone",category:"Shirts",brand:"Boggi Milano",colors:["#A9C9E9"],pattern:"striped"});
    expect(inferCategory("overshirt in cotone")).toBe("Outerwear");
    expect(inferCategory("blauwe broeken")).toBe("Trousers");
    expect(inferCategory("maglione blu")).toBe("Sweaters");
    expect(inferColors("blu navy / bianco")).toEqual(["#172D50","#FFFFFF"]);
  });
  it("recognises newly verified retailer photo hosts only as images", () => {
    for (const [shop, host] of [["jackjones","images.jackjones.com"],["brooklyn","brooklyn.cdn.amplifydigital.be"],["pmelegend","webcdn.justbrands.nl"],["hema","static.hema.com"],["replay","replayjeans.kleecks-cdn.com"]]) {
      const photo = "https://" + host + "/shirt.jpg";
      expect(retailerUrl(photo,shop,true)?.retailer).toBe(shop);
      expect(retailerUrl(photo,shop)).toBeNull();
      expect(retailerUrl(photo,"tyrwhitt",true)).toBeNull();
    }
  });
  it("refines Brooklyn's broad colour and imports the verified garment CDN", () => {
    const page = new URL("https://www.brooklyn.be/nl/twelve-ounce-lichtblauw-the-oxford-hemd-blauw-201887186-1264");
    const html = '<script type="application/ld+json">' + JSON.stringify({"@type":"Product",name:"Twelve Ounce - Lichtblauw The Oxford hemd",color:"Blauw",image:"https://brooklyn.cdn.amplifydigital.be/product.jpg"}) + '</script>';
    expect(parseProduct(html,page)).toMatchObject({colors:["#A9C9E9"],category:"Shirts",imageUrls:["https://brooklyn.cdn.amplifydigital.be/product.jpg"]});
  });
  it("uses colour in a PME Legend product slug if structured colour is absent", () => {
    const html = '<script type="application/ld+json">{"@type":"Product","name":"Overhemd met garment-dye wassing","image":"https://webcdn.justbrands.nl/shirt.jpg"}</script>';
    expect(parseProduct(html,new URL("https://www.pme-legend.com/be/nl/overhemd-obsidian-bruin-psi2606204-9140"))).toMatchObject({colors:["#79573E"],category:"Shirts",imageUrls:["https://webcdn.justbrands.nl/shirt.jpg"]});
  });
  it("recognises compound Dutch garment names and excludes obvious non-clothing products", () => {
    expect(inferCategory("Bruin jeanshemd met strik en studs")).toBe("Shirts");
    expect(inferCategory("babytrui Noors")).toBe("Sweaters");
    expect(parseProduct('<script type="application/ld+json">{"@type":"Product","name":"Gift card"}</script>',url)).toBeNull();
    expect(parseProduct('<script type="application/ld+json">{"@type":"Product","name":"Chocolate brown shirt"}</script>',url)?.category).toBe("Shirts");
  });
  it("uses a colour suffix instead of a colour in a collection name", () => {
    expect(inferTitleColors("Pink Serial T-shirt - White")).toEqual(["#FFFFFF"]);
    expect(inferTitleColors("Oxford shirt – Light blue / white | Store")).toEqual(["#A9C9E9","#FFFFFF"]);
    expect(inferTitleColors("Blue shirt | Charles Tyrwhitt")).toEqual(["#416A9B"]);
    expect(inferColors("witte en blauwe strepen")).toEqual(["#FFFFFF","#416A9B"]);
  });
  it("rejects unrelated structured data instead of importing the wrong garment", () => {
    const markup = '<script type="application/ld+json">{"@type":"Product","url":"/different-shirt","name":"Red shirt","image":"/red.jpg"}</script>';
    expect(parseProduct(markup,url)).toBeNull();
  });
  it("can match the selected variant through a canonical alias or an offer URL", () => {
    const group = {"@type":"ProductGroup",name:"Oxford shirt",brand:{name:"Example"},url:"/shirt",hasVariant:[
      {"@type":"Product",name:"Red shirt",url:"/shirt?color=red",color:"red",image:"/red.jpg"},
      {"@type":"Product",name:"Oxford shirt",offers:{url:"https://charlestyrwhitt.com/shirt?color=blue"},image:"/blue.jpg"}
    ]};
    const markup = '<script type="application/ld+json">'+JSON.stringify(group)+'</script><meta property="product:color" content="red"><meta property="og:image" content="/red.jpg">';
    const chosen = parseProduct(markup,new URL("https://www.charlestyrwhitt.com/shirt?color=blue"));
    expect(chosen).toMatchObject({name:"Oxford shirt",brand:"Example",colors:[],imageUrls:["https://www.charlestyrwhitt.com/blue.jpg"]});
  });
  it("does not copy default colour or image when a requested variant is unresolved", () => {
    const markup = '<script type="application/ld+json">{"@type":"Product","url":"/shirt","name":"Red shirt","color":"red","image":"/red.jpg"}</script>';
    expect(parseProduct(markup,new URL("https://www.charlestyrwhitt.com/shirt?color=blue"))).toMatchObject({colors:[],imageUrls:[]});
    const group = {"@type":"ProductGroup",url:"/shirt",name:"Red Oxford shirt",color:"red",image:"/red.jpg",hasVariant:[
      {"@type":"Product",name:"Red shirt",url:"/shirt?color=red"},
      {"@type":"Product",name:"Blue shirt",url:"/shirt?color=blue"}
    ]};
    expect(parseProduct('<script type="application/ld+json">'+JSON.stringify(group)+'</script>',new URL("https://www.charlestyrwhitt.com/shirt"))).toMatchObject({colors:[],imageUrls:[]});
  });
  it("recovers a colour from a proven product slug without treating a listing as a product", () => {
    const page = new URL("https://www.armedangels.com/en-us/products/rib-knit-sweater-frosted-rose");
    const markup = '<script type="application/ld+json">{"@type":"Product","name":"RIBBED KNIT SWEATER"}</script>';
    expect(parseProduct(markup,page)?.colors).toEqual(["#F1C5D1"]);
    expect(parseProduct('<meta property="og:title" content="Pink sweaters">',page)).toBeNull();
  });
  it("requires explicit identity for a truncated oversized product page", () => {
    const markup = '<script type="application/ld+json">{"@type":"Product","name":"Blue shirt"}</script>';
    expect(parseProduct(markup,url,{requireExplicitIdentity:true})).toBeNull();
    const exact = '<script type="application/ld+json">{"@type":"Product","name":"Blue shirt","url":"/eu/shirt.html"}</script>';
    expect(parseProduct(exact,url,{requireExplicitIdentity:true})?.name).toBe("Blue shirt");
  });
  it("recognises several languages without counting colour-name substrings", () => {
    expect(inferColors("marineblauw / gebroken wit")).toEqual(["#172D50", "#F2EBDD"]);
    expect(inferPattern("geruit overhemd")).toBe("checked");
    expect(inferPattern("overhemd met fijne strepenprint")).toBe("striped");
    expect(inferColors("Hemelsblauw")).toEqual(["#A9C9E9"]);
    expect(inferColors("Petroleumblauw")).toEqual(["#285E6B"]);
    expect(inferPattern("chemise rayée")).toBe("striped");
    expect(inferCategory("navy polo shirt")).toBe("Polo shirts");
    expect(inferCategory("white T-shirt")).toBe("T-shirts");
    expect(inferColors("blackberry")).toEqual([]);
    expect(inferPattern("Oxford shirt")).toBeUndefined();
  });
});

describe("model-free product photo preference", () => {
  const page = new URL("https://www.charlestyrwhitt.com/eu/FOH0004LBU.html");
  const prefix = "/FOH0004LBU_";
  const ld = (image: unknown) => '<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Blue shirt",image})+'</script>';
  const absolute = (value:string) => new URL(value,page).href;
  it("chooses a model-free front first, then other standalone views, then on-body front", () => {
    const files = ["MODEL_FRONT.jpg","MANNEQUIN_FRONT.jpg","PACKSHOT_BACK.jpg","FOLDED.jpg","GHOST_MANNEQUIN_FRONT.jpg","FRONT.jpg","DETAIL.jpg"];
    const result = parseProduct(ld(files.map(file=>prefix+file)),page);
    expect(result?.imageUrls).toEqual(["GHOST_MANNEQUIN_FRONT.jpg","FOLDED.jpg","PACKSHOT_BACK.jpg","FRONT.jpg","MODEL_FRONT.jpg","MANNEQUIN_FRONT.jpg"].map(file=>absolute(prefix+file)));
  });
  it("does not mistake explicit absence phrases or ghost mannequins for visible models", () => {
    const files = ["MODEL_FRONT.jpg","NO_MODEL_FRONT.jpg","WITHOUT_MANNEQUIN_FRONT.jpg","GHOST_MANNEQUIN_FRONT.jpg","MODEL_FREE_FRONT.jpg"];
    expect(parseProduct(ld(files.map(file=>prefix+file)),page)?.imageUrls).toEqual(files.slice(1).concat(files[0]).map(file=>absolute(prefix+file)));
  });
  it("uses JSON-LD captions and image-object descriptions with opaque filenames", () => {
    const data = [
      {contentUrl:prefix+"1.jpg",caption:"Front view worn by a model"},
      {contentUrl:prefix+"2.jpg",description:"Folded product only"},
      {contentUrl:prefix+"3.jpg",name:"Flat lay, front view"},
      {contentUrl:prefix+"4.jpg",caption:"Close-up of the collar"},
    ];
    expect(parseProduct(ld(data),page)?.imageUrls).toEqual(["3.jpg","2.jpg","1.jpg"].map(file=>absolute(prefix+file)));
  });
  it("uses alt text, lazy attributes, srcset and multilingual image roles for the same asset", () => {
    const html = ld([prefix+"1.jpg",prefix+"2.jpg",prefix+"3.jpg"])+
      '<img src="'+prefix+'1.jpg" alt="Gedragen door model, voorkant">'+
      '<img data-src="'+prefix+'2.jpg" data-image-type="packshot" alt="Achterkant">'+
      '<img srcset="'+prefix+'3.jpg?width=900 900w, '+prefix+'3.jpg?width=1200 1200w" alt="Sans mannequin, vue de face">';
    expect(parseProduct(html,page)?.imageUrls).toEqual([absolute(prefix+"3.jpg?width=1200"),absolute(prefix+"2.jpg"),absolute(prefix+"1.jpg")]);
  });
  it("supports Open Graph image alt and never adds arbitrary recommendation images", () => {
    const shop = new URL("https://www.brooklyn.be/products/shirt");
    const html = '<meta property="og:type" content="product"><meta property="og:title" content="Blue shirt">'+
      '<meta property="og:image" content="/model.jpg"><meta property="og:image:alt" content="Front view on model">'+
      '<meta property="og:image" content="/opaque.jpg"><meta property="og:image:alt" content="Product only, front view">'+
      '<img src="/unrelated-packshot-front.jpg" alt="Packshot front">';
    expect(parseProduct(html,shop)?.imageUrls).toEqual([new URL("/opaque.jpg",shop).href,new URL("/model.jpg",shop).href]);
  });
  it("keeps image-selecting query parameters distinct and does not transfer photo labels across them", () => {
    const shop = new URL("https://www.brooklyn.be/products/shirt");
    const html = ld(["/asset.jpg?view=1&width=800","/asset.jpg?view=2&width=800"])+
      '<img src="/asset.jpg?view=1&width=400" alt="Model front view"><img src="/asset.jpg?view=2&width=400" alt="Packshot front view">';
    expect(parseProduct(html,shop)?.imageUrls).toEqual([new URL("/asset.jpg?view=2&width=800",shop).href,new URL("/asset.jpg?view=1&width=800",shop).href]);
  });
  it("does not replace the proven selected colour with a better-looking different article", () => {
    const html = ld([prefix+"MODEL_FRONT.jpg","/FOH0004RED_PACKSHOT_FRONT.jpg"]);
    expect(parseProduct(html,page)?.imageUrls).toEqual([absolute(prefix+"MODEL_FRONT.jpg")]);
  });
  it("retains a model-only fallback and ranks a front model above a back model", () => {
    expect(parseProduct(ld([prefix+"MODEL_BACK.jpg",prefix+"MANNEQUIN_FRONT.jpg"]),page)?.imageUrls).toEqual([absolute(prefix+"MANNEQUIN_FRONT.jpg"),absolute(prefix+"MODEL_BACK.jpg")]);
  });
  it("does not interpret garment construction words as close-ups", () => {
    const shop=new URL("https://www.brooklyn.be/products/shirt");
    expect(parseProduct(ld([{url:"/open-collar-shirt.jpg",caption:"Blue shirt, front pocket and embroidered detail"}]),shop)?.imageUrls).toEqual([new URL("/open-collar-shirt.jpg",shop).href]);
  });
  it("treats a contradictory model label conservatively", () => {
    expect(parseProduct(ld([{url:prefix+"MODEL_FRONT.jpg",caption:"Packshot"},{url:prefix+"FOLDED.jpg"}]),page)?.imageUrls[0]).toBe(absolute(prefix+"FOLDED.jpg"));
  });
  it("rejects unproved UNIQLO colour fallback even if the opaque packshot ranks higher", () => {
    const u=new URL("https://www.uniqlo.com/be/en/products/E486578-000/00?colorDisplayCode=65");
    const root="https://image.uniqlo.com/UQ/ST3/eu/imagesgoods/486578/item/";
    const html=ld([root+"goods_01_486578.jpg",root+"packshot_front.jpg",root+"goods_65_model_front.jpg"]);
    expect(parseProduct(html,u)?.imageUrls).toEqual([root+"goods_65_model_front.jpg"]);
  });
});

describe("full-size Charles Tyrwhitt product photos",()=>{
  const page=new URL("https://www.charlestyrwhitt.com/eu/en_IE/pure-merino-zip-neck-jumper---olive-green/KNJ0432OLV.html");
  const asset="/on/demandware.static/-/Sites-ctshirts-master/default/dwda047807/KNJ/KNJ0432OLV/KNJ0432OLV";
  const wrapped="/dw/image/v2/AAWJ_PRD"+asset;
  const ld=(image:unknown)=>'<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Pure Merino Zip Neck Jumper - Olive Green",url:page.href,image})+'</script>';
  it("excludes same-SKU colour tiles and opaque previews, preferring the actual original front photo",()=>{
    const html=ld(asset+"_MODEL_FRONT_01.jpg")+
      '<img src="'+asset+'.jpg" alt="Olive colour selected">'+
      '<img src="'+asset+'_SW_01.jpg"><img src="'+asset+'_01.jpg">'+
      '<img src="'+wrapped+'_FOLDED_02.jpg?sw=80&sh=100">'+
      '<img src="'+wrapped+'_PACKSHOT_FRONT_03.jpg?sw=120&sh=150">'+
      '<img src="'+asset+'_FABRIC_DETAIL_04.jpg">';
    expect(parseProduct(html,page)?.imageUrls).toEqual(["_PACKSHOT_FRONT_03.jpg","_FOLDED_02.jpg","_MODEL_FRONT_01.jpg"].map(s=>new URL(asset+s,page).href));
  });
  it("never converts a source with unknown content-selecting parameters into a guessed original",()=>{
    const url=wrapped+"_FRONT_03.jpg?sw=80&view=colour-tile";
    expect(parseProduct(ld(url),page)?.imageUrls).toEqual([]);
  });
  it("rejects alternate colour, colour option and unknown view even at large dimensions",()=>{
    const html=ld([asset+"_SWATCH.jpg?width=1800",{url:asset+"_02.jpg",caption:"Olive colour selected"},asset+"_01.jpg",asset.replaceAll("KNJ0432OLV","KNJ0432NAV")+"_FRONT.jpg"]);
    expect(parseProduct(html,page)?.imageUrls).toEqual([]);
  });
  it("uses the highest published size of the same product photo, without inventing a larger URL",()=>{
    const shop=new URL("https://www.brooklyn.be/products/shirt");
    const html=ld("/photo-front.jpg?width=320")+'<img srcset="/photo-front.jpg?width=800 800w, /photo-front.jpg?width=2400 2400w"><img src="/other-product-front.jpg?width=2400">';
    const productHtml=html.replaceAll(page.href,shop.href);
    expect(parseProduct(productHtml,shop)?.imageUrls).toEqual([new URL("/photo-front.jpg?width=2400",shop).href,new URL("/photo-front.jpg?width=800",shop).href]);
  });
});


describe("exact-SKU embedded gallery and distinct photo attempts",()=>{
  const page=new URL("https://www.charlestyrwhitt.com/eu/KNJ0432OLV.html");
  const prefix="/KNJ0432OLV_";
  const ld=(image:unknown)=>'<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Olive merino jumper",url:page.href,image})+'</script>';
  const absolute=(value:string)=>new URL(value,page).href;
  it("finds a model-free front published in inert gallery JSON and ignores other colours, hosts and swatches",()=>{
    const html=ld(prefix+"MODEL_FRONT.jpg")+'<script type="application/json">'+JSON.stringify({gallery:[
      {url:prefix+"01.jpg",caption:"Product only, front view"},
      {url:"/KNJ0432NAV_PACKSHOT_FRONT.jpg"},
      {url:"https://evil.example/KNJ0432OLV_PACKSHOT_FRONT.jpg"},
      {url:prefix+"SWATCH.jpg",caption:"Front view"}
    ]})+'</script>';
    expect(parseProduct(html,page)?.imageUrls).toEqual([absolute(prefix+"01.jpg"),absolute(prefix+"MODEL_FRONT.jpg")]);
  });
  it("reads JSON data attributes and direct image data on gallery elements",()=>{
    const data=JSON.stringify([{src:prefix+"FOLDED.jpg"}]).replaceAll('"',"&quot;");
    const html=ld(prefix+"MODEL_FRONT.jpg")+'<div data-gallery="'+data+'"></div><button data-image="'+prefix+'02.jpg" data-image-type="packshot" data-view="front"></button>';
    expect(parseProduct(html,page)?.imageUrls).toEqual([absolute(prefix+"02.jpg"),absolute(prefix+"FOLDED.jpg"),absolute(prefix+"MODEL_FRONT.jpg")]);
  });
  it("keeps a second distinct view ahead of alternate model renditions without deleting unknown selectors",()=>{
    const images=[prefix+"MODEL_FRONT.jpg?view=1",prefix+"MODEL_FRONT.jpg?view=2",prefix+"MODEL_BACK.jpg"];
    expect(parseProduct(ld(images),page)?.imageUrls).toEqual([images[0],images[2],images[1]].map(absolute));
  });
  it("never tries explicitly blurred or tiny-quality direct assets, even at full declared dimensions",()=>{
    const images=[prefix+"FRONT.jpg?width=1800&blur=8",prefix+"FRONT.jpg?width=1800&quality=1",prefix+"PACKSHOT.jpg?width=1800",prefix+"MODEL_FRONT.jpg"];
    expect(parseProduct(ld(images),page)?.imageUrls).toEqual(images.slice(2).map(absolute));
  });
});


describe("Charles Tyrwhitt literal gallery URLs and studio labels",()=>{
  const page=new URL("https://www.charlestyrwhitt.com/eu/KNJ0432OLV.html");
  const path="/on/demandware.static/-/Sites-ctshirts-master/default/dw123/KNJ/KNJ0432OLV/KNJ0432OLV";
  const model=path+"_MODEL_FRONT_01.jpg";
  const front=path+"_STILL_LIFE_FRONT_02.jpg";
  const ld='<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Olive merino jumper",url:page.href,image:model})+'</script>';
  it("finds literal image URLs even in CSS and escaped gallery configuration, not other hosts or variants",()=>{
    const markup=ld+'<div style="background-image:url(\''+front+'\')"></div>'+
      '<script>const gallery = ["'+(path+"_FOLDED_03.jpg").replaceAll("/","\\/")+'","https://evil.example'+path+'_PACKSHOT_FRONT.jpg","'+path.replaceAll("KNJ0432OLV","KNJ0432NAV")+'_FRONT.jpg"];</script>';
    expect(parseProduct(markup,page)?.imageUrls).toEqual([front,path+"_FOLDED_03.jpg",model].map(value=>new URL(value,page).href));
  });
  it("ranks a full studio garment photo ahead of an unlabelled front or a model",()=>{
    const markup=ld+'<img src="'+path+'_FRONT.jpg"><img src="'+path+'_STILL_LIFE.jpg">';
    expect(parseProduct(markup,page)?.imageUrls).toEqual([path+"_STILL_LIFE.jpg",path+"_FRONT.jpg",model].map(value=>new URL(value,page).href));
  });
});


describe("Charles Tyrwhitt FULL_04 naming regression from KNJ0432OLV",()=>{
  const page=new URL("https://www.charlestyrwhitt.com/eu/KNJ0432OLV.html");
  const prefix="/on/demandware.static/-/Sites-ctshirts-master/default/dw123/KNJ/KNJ0432OLV/KNJ0432OLV_";
  const model=prefix+"MODEL_FRONT_01.jpg";
  const full=prefix+"FULL_04.jpg";
  const ld='<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Olive merino jumper",url:page.href,image:model})+'</script>';
  it("chooses the exact retailer's FULL_04 studio shot ahead of model images, never a swatch or a detail",()=>{
    const markup=ld+[model,prefix+"COLLAR_DETAIL_02.jpg",prefix+"MODEL_DETAIL_03.jpg",full,prefix+"FABRIC_DETAIL_05.jpg",prefix+"MODEL_SEATED_06.jpg",prefix+"SWATCH.jpg"].map(src=>'<img data-src="'+src+'" alt="Olive merino jumper">').join("");
    expect(parseProduct(markup,page)?.imageUrls).toEqual([full,model,prefix+"MODEL_SEATED_06.jpg"].map(value=>new URL(value,page).href));
  });
  it("uses the published original rather than a crop of the same FULL_04 view",()=>{
    const crop="/dw/image/v2/AAWJ_PRD"+full+"?cx=10&cy=10&cw=900&ch=1200&sm=cut&sw=1200";
    const markup=ld+'<img src="'+crop+'"><img data-src="'+full+'">';
    expect(parseProduct(markup,page)?.imageUrls[0]).toBe(new URL(full,page).href);
  });
  it("does not label MODEL_FULL or a conflicting caption as a studio view",()=>{
    const markup=ld+'<img src="'+prefix+'MODEL_FULL_02.jpg"><img src="'+full+'" alt="Worn by a model"><img src="'+prefix+'PACKSHOT.jpg">';
    expect(parseProduct(markup,page)?.imageUrls[0]).toBe(new URL(prefix+"PACKSHOT.jpg",page).href);
  });
});


describe("cross-retailer same-article gallery evidence",()=>{
  const page=new URL("https://www.brooklyn.be/products/shirt");
  const model="/gallery/ART123456_blue_model_front_01.jpg";
  const front="/gallery/ART123456_blue_packshot_front_02.jpg";
  const ld=(image:unknown)=>'<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Blue shirt",url:page.href,image})+'</script>';
  const absolute=(value:string)=>new URL(value,page).href;
  it("finds related model-free views in inert JSON, retains content selectors, rejects other directories and colours",()=>{
    const markup=ld(model+"?view=blue")+'<script type="application/json">'+JSON.stringify({gallery:[
      {imageUrl:front+"?view=blue",viewType:"front",imageType:"product only"},
      {url:front+"?view=red",alt:"Packshot front"},
      {url:front.replace("/gallery/","/other/")+"?view=blue"},
      {url:front.replace("_blue_","_red_")+"?view=blue"}
    ]})+'</script>';
    expect(parseProduct(markup,page)?.imageUrls).toEqual([absolute(front+"?view=blue"),absolute(model+"?view=blue")]);
  });
  it("does not expand a selected variant using an ambiguous parent SKU",()=>{
    const data={"@type":"ProductGroup",name:"Shirt",sku:"ART123456",hasVariant:[
      {"@type":"Product",name:"Red shirt",url:page.href+"?color=red",sku:"ART123456",image:model.replace("_blue_","_red_")},
      {"@type":"Product",name:"Blue shirt",url:page.href+"?color=blue",sku:"ART123456",image:model}
    ]};
    const html='<script type="application/ld+json">'+JSON.stringify(data)+'</script><img src="'+front+'">';
    expect(parseProduct(html,new URL(page.href+"?color=blue"))?.imageUrls).toEqual([absolute(model)]);
  });
  it("expands an exact variant whose explicit unique SKU belongs to the image family",()=>{
    const data={"@type":"ProductGroup",name:"Shirt",sku:"ART123456",hasVariant:[
      {"@type":"Product",name:"Red shirt",url:page.href+"?color=red",sku:"ART123456_red",image:model.replace("_blue_","_red_")},
      {"@type":"Product",name:"Blue shirt",url:page.href+"?color=blue",sku:"ART123456_blue",image:model}
    ]};
    const html='<script type="application/ld+json">'+JSON.stringify(data)+'</script><img src="'+front+'"><img src="'+front.replace("_blue_","_red_")+'">';
    expect(parseProduct(html,new URL(page.href+"?color=blue"))?.imageUrls).toEqual([absolute(front),absolute(model)]);
  });
  it("does not introduce generic or opaque numbered assets based on gallery proximity",()=>{
    const html=ld("/shirt_model_front.jpg")+'<img src="/shirt_packshot_front.jpg"><img src="/ART123456_01.jpg">';
    expect(parseProduct(html,page)?.imageUrls).toEqual([absolute("/shirt_model_front.jpg")]);
  });
  it("prefers an unfolded front over a folded front and recognizes off-body and multilingual labels",()=>{
    const images=[
      {url:"/a.jpg",caption:"Folded front view"},
      {url:"/b.jpg",altText:"Off-body front view"},
      {url:"/c.jpg",caption:"Vista frontal con modelo"},
      {url:"/d.jpg",caption:"Sin modelo, vista de frente"}
    ];
    expect(parseProduct(ld(images),page)?.imageUrls).toEqual(["/b.jpg","/d.jpg","/a.jpg","/c.jpg"].map(absolute));
  });
});


describe("standalone evidence outranks ambiguous front views",()=>{
  const page=new URL("https://www.dstrezzed.com/products/ben-polo");
  const prefix="/406815_107_";
  const ld=(images:unknown)=>'<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Ben Polo",url:page.href,image:images})+'</script>';
  const absolute=(name:string)=>new URL(prefix+name,page).href;
  it("recognises half-body and upper-body labels observed in retailer galleries",()=>{
    const names=["halfbody_front_1.jpg","fullbody_front_2.jpg","upper_body_front_3.jpg","packshot_back_4.jpg","front_5.jpg","packshot_front_6.jpg"];
    expect(parseProduct(ld(names.map(absolute)),page)?.imageUrls).toEqual([
      "packshot_front_6.jpg","packshot_back_4.jpg","front_5.jpg","halfbody_front_1.jpg","fullbody_front_2.jpg","upper_body_front_3.jpg"
    ].map(absolute));
  });
  it("uses a proven folded garment ahead of an ambiguous front and preserves a model-only fallback",()=>{
    expect(parseProduct(ld([absolute("front_1.jpg"),absolute("folded_2.jpg"),absolute("halfbody_front_3.jpg")]),page)?.imageUrls)
      .toEqual(["folded_2.jpg","front_1.jpg","halfbody_front_3.jpg"].map(absolute));
    expect(parseProduct(ld([absolute("halfbody_front_3.jpg")]),page)?.imageUrls).toEqual([absolute("halfbody_front_3.jpg")]);
  });
});


describe("UNIQLO exact article original resolution",()=>{
  const page=new URL("https://www.uniqlo.com/be/en/products/E486578-000/00?colorDisplayCode=65");
  const root="https://image.uniqlo.com/UQ/ST3/eu/imagesgoods/486578/item/";
  const source=root+"eugoods_65_486578_3x4.jpg";
  const ld=(images:unknown)=>'<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Oxford shirt",url:page.href,image:images})+'</script>';
  it("prefers the original published file over its 600px rendition",()=>{
    expect(parseProduct(ld([source+"?width=600",root+"eugoods_01_486578_3x4.jpg?width=600"]),page)?.imageUrls).toEqual([source]);
  });
  it("rejects unknown content selectors rather than guessing the selected article or colour",()=>{
    expect(parseProduct(ld([source+"?width=600&view=1"]),page)?.imageUrls).toEqual([]);
  });
  it("keeps product metadata but omits an image if every candidate lacks the exact selected colour and article",()=>{
    expect(parseProduct(ld([root+"packshot_front.jpg",source.replace("_65_","_01_"),source.replace("_486578_","_486579_")]),page)?.imageUrls).toEqual([]);
  });
});


describe("Bel&Bo Magento source recovery",()=>{
  const page=new URL("https://www.bel-bo.be/nl/bruin-jeanshemd-met-strik-en-studs-1203133.html");
  const original="/media/catalog/product/1/2/1203133-a-1795129921.jpg";
  const cache=original.replace("/product/","/product/cache/6b78ac9ed927a3c2db42a3c84dab4ce5/");
  const ld=(image:string)=>'<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Bruin jeanshemd",url:page.href,image})+'</script>';
  const abs=(value:string)=>new URL(value,page).href;
  it("tries the same full-resolution source before its observed generated thumbnail",()=>{
    expect(parseProduct(ld(cache),page)?.imageUrls).toEqual([abs(original),abs(cache)]);
  });
  it("does not rewrite an unknown path or a content-selecting query",()=>{
    expect(parseProduct(ld(cache+"?view=1"),page)?.imageUrls).toEqual([abs(cache+"?view=1")]);
    expect(parseProduct(ld("https://other.example"+cache),page)?.imageUrls).toEqual([]);
  });
});


describe("Brooklyn's published encoded Magento source",()=>{
  const page=new URL("https://www.brooklyn.be/nl/twelve-ounce-lichtblauw-the-oxford-hemd-blauw-201887186-1264");
  const source=(file:string)=>"https://www.brooklyn.be/media/catalog/product/1/2/"+file;
  const original=source("1264_0001_720a.jpg");
  const second=source("1264_0002_ad71.jpg");
  const proxy=(value:string,size:number,signature="e87ed4522b685549f52c1b1481975b57")=>"https://brooklyn.cdn.amplifydigital.be/"+encodeURIComponent(value)+"?auto=compress%2Cformat&fit=clip&h="+size+"&ixlib=php-3.3.1&s="+signature+"&w="+size;
  const small=proxy(original,265),large=proxy(original,1400,"36e9588d18cbb3483721b52cedb1c521");
  const ld=(image:string)=>'<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Lichtblauw The Oxford hemd",url:page.href,image})+'</script>';
  it("recovers the exact original and largest published signed rendition, not a thumbnail",()=>{
    const markup=ld(small)+'<img src="'+large+'"><img src="'+proxy(second,1400)+'">';
    expect(parseProduct(markup,page)?.imageUrls).toEqual([original,large,second,proxy(second,1400)]);
  });
  it("shares photo-specific evidence across different signed resolutions",()=>{
    const markup=ld(small)+'<img src="'+large+'" alt="Front view on model"><img src="'+proxy(second,1400)+'" alt="Product only, front view">';
    expect(parseProduct(markup,page)?.imageUrls[0]).toBe(second);
  });
  it("does not fetch nested external sources, another article ID or unknown crop selectors",()=>{
    const markup=ld(proxy("https://example.com/media/catalog/product/1/2/1264_0001_720a.jpg",1400))+
      '<img src="'+proxy(source("1265_0001_720a.jpg"),1400)+'">'+
      '<img src="'+proxy(second,1400)+'&view=another">';
    expect(parseProduct(markup,page)?.imageUrls).toEqual([]);
  });
  it("keeps an unresolved variant from inheriting the default gallery",()=>{
    expect(parseProduct(ld(small)+'<img src="'+large+'">',new URL(page.href+"?color=red"))?.imageUrls).toEqual([]);
  });
});

describe("PME Legend published high-resolution renditions",()=>{
  const page=new URL("https://www.pme-legend.com/be/nl/overhemd-obsidian-bruin-psi2606204-9140");
  const root=page.origin;
  const source=root+"/media/1772554684/catalog/product/upload/PSI2606204-9140_1.jpg";
  const second=root+"/media/1772554684/catalog/product/upload/PSI2606204-9140_2.jpg";
  const large=root+"/thumbnail/1772554684/catalog/product/upload/PSI2606204-9140_1_1920x1920.webp";
  const small=large.replace("1920x1920","400x400");
  const ld=(image:unknown)=>'<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Overhemd obsidian bruin",url:page.href,image})+'</script>';
  it("retains the original and the published large same-view alternative before the next view",()=>{
    const html=ld([source,second])+'<img src="'+source+'" srcset="'+small+' 400w, '+large+' 1920w"><img src="'+large.replace("9140","9999")+'">';
    expect(parseProduct(html,page)?.imageUrls).toEqual([source,large,second]);
  });
  it("does not invent a rendition or accept a different colour, host or unknown query selector",()=>{
    const html=ld(source)+'<img src="'+large.replace("9140","9999")+'"><img src="'+large+"?view=red"+'"><img src="'+large.replace(root,"https://other.example")+'">';
    expect(parseProduct(html,page)?.imageUrls).toEqual([source]);
  });
});


describe("PME Legend observed imgproxy public renditions",()=>{
  const page=new URL("https://www.pme-legend.com/be/nl/overhemd-obsidian-bruin-psi2606204-9140");
  const source=page.origin+"/media/1772554684/catalog/product/upload/PSI2606204-9140_1.jpg";
  const second=source.replace("_1.jpg","_2.jpg");
  const proxy=(value:string,width:number)=>"https://webcdn.justbrands.nl/imgproxy/_/w:"+width+"/plain/"+value;
  const ld=(image:unknown)=>'<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Overhemd obsidian bruin",url:page.href,image})+'</script>';
  it("tries the published original and the two largest available same-view files before the next view",()=>{
    const html=ld([source,second])+'<img srcset="'+proxy(source,600)+' 600w, '+proxy(source,1900)+' 1900w">'+
      '<script type="application/json">'+JSON.stringify({zoom:proxy(source,1400),another:proxy(second,1900)})+'</script>';
    expect(parseProduct(html,page)?.imageUrls.slice(0,4)).toEqual([source,proxy(source,1900),proxy(source,1400),proxy(source,600)]);
  });
  it("shares photo-specific evidence with the rendition, never guesses another source or crop",()=>{
    const html=ld([{url:source,caption:"Model front view"},{url:second,caption:"Product only, front view"}])+
      '<img src="'+proxy(source,1900)+'"><img src="'+proxy(second,1900)+'">'+
      '<img src="'+proxy(source.replace("9140","9999"),1900)+'"><img src="'+proxy(source.replace(page.origin,"https://other.example"),1900)+'">'+
      '<img src="'+proxy(source,1900).replace("/plain/","/h:1900/plain/")+'">';
    expect(parseProduct(html,page)?.imageUrls).toEqual([second,proxy(second,1900),source,proxy(source,1900)]);
  });
});


describe("opaque retailer gallery photo evidence",()=>{
  const page=new URL("https://www.brooklyn.be/products/oxford-shirt");
  const url=(name:string)=>new URL("/gallery/"+name,page).href;
  const ld=(value:unknown)=>'<script type="application/ld+json">'+JSON.stringify(value)+'</script>';
  const json=(value:unknown)=>'<script type="application/json">'+JSON.stringify(value)+'</script>';
  const garment=(images:unknown)=>({"@type":"Product",name:"Blue Oxford shirt",url:page.href,image:images});
  it("uses explicit image metadata in inert JSON even for opaque filenames",()=>{
    const first=url("img-aaa.jpg"),second=url("img-bbb.jpg"),third=url("img-ccc.jpg");
    const html=ld(garment([first,second,third]))+json({gallery:[
      {src:first,shot_type:"model front"},
      {image_url:second,view_type:"front",image_type:"packshot"},
      {original_src:third,alt_text:"close-up of the fabric"},
      {src:url("unrelated-packshot.jpg"),alt:"Product only, front view"},
    ]});
    expect(parseProduct(html,page)?.imageUrls).toEqual([second,first]);
  });
  it("shares labels across sizing only, not a different content selector, and reads gallery data attributes",()=>{
    const first=url("opaque-a.jpg?view=blue"),second=url("opaque-b.jpg?view=blue");
    const attr=JSON.stringify([{src:first+"&width=1200",alt_text:"On model"},
      {src:second+"&width=1200",shot_type:"flatshot",view:"front"},
      {src:second.replace("blue","red"),alt:"Model front"}]).replaceAll('"',"&quot;");
    const html=ld(garment([first,second]))+'<section data-product-gallery="'+attr+'"></section>';
    expect(parseProduct(html,page)?.imageUrls).toEqual([second,first]);
  });
  it("does not apply one ambiguous record's caption to multiple assets or a video preview",()=>{
    const first=url("opaque-1.jpg"),second=url("opaque-2.jpg");
    const html=ld(garment([first,second]))+json({gallery:[
      {src:second,original:first,shot_type:"packshot front"},
      {media_type:"video",preview_image:{src:second,alt_text:"packshot front"}},
      {"@type":"Product",url:second,name:"Product only",description:"Packshot front",image_type:"packshot"},
    ]});
    expect(parseProduct(html,page)?.imageUrls).toEqual([first,second]);
  });
  it("finds another explicit view of the same colour-specific asset family",()=>{
    const model=url("ART123456_blue_halfbody_front_01.jpg");
    const studio=url("ART123456_blue_flatshot_front_02.jpg");
    const html=ld(garment(model))+json({gallery:[
      {src:studio},{src:studio.replace("_blue_","_red_")},{src:studio.replace("123456","123457")}
    ]});
    expect(parseProduct(html,page)?.imageUrls).toEqual([studio,model]);
  });
});

describe("local JSON-LD ImageObject references",()=>{
  const page=new URL("https://www.brooklyn.be/products/oxford-shirt");
  const url=(name:string)=>new URL("/gallery/"+name,page).href;
  const ld=(graph:unknown[])=>'<script type="application/ld+json">'+JSON.stringify({"@graph":graph})+'</script>';
  it("resolves only the selected product's explicitly linked image nodes and uses their captions",()=>{
    const model=url("opaque-01.jpg"),studio=url("opaque-02.jpg");
    const html=ld([
      {"@type":"Product",name:"Blue Oxford shirt",url:page.href,image:[{"@id":"#model"},{"@id":page.href+"#studio"}]},
      {"@type":"ImageObject","@id":"#model",contentUrl:model,caption:"Model front view"},
      {"@type":"ImageObject","@id":"#studio",contentUrl:studio,caption:"Product only, front view"},
      {"@type":"ImageObject","@id":"#unrelated",contentUrl:url("red-packshot.jpg"),caption:"Packshot front"},
    ]);
    expect(parseProduct(html,page)?.imageUrls).toEqual([studio,model]);
  });
  it("never resolves a different variant's graph node, a remote reference or conflicting definitions",()=>{
    const chosen=new URL(page.href+"?color=blue");
    const blue=url("opaque-blue.jpg");
    const html=ld([
      {"@type":"ProductGroup",name:"Oxford shirt",url:page.href,hasVariant:[
        {"@type":"Product",name:"Blue Oxford shirt",url:chosen.href,image:[{"@id":"#blue"},{"@id":"#conflict"},{"@id":"https://other.example/#remote"}]},
        {"@type":"Product",name:"Red Oxford shirt",url:page.href+"?color=red",image:{"@id":"#red"}},
      ]},
      {"@type":"ImageObject","@id":"#blue",contentUrl:blue},
      {"@type":"ImageObject","@id":"#red",contentUrl:url("red-packshot.jpg")},
      {"@type":"ImageObject","@id":"#conflict",contentUrl:url("wrong.jpg")},
      {"@type":"ImageObject","@id":"#conflict",contentUrl:url("other.jpg")},
      {"@type":"ImageObject","@id":"https://other.example/#remote",contentUrl:url("remote.jpg")},
    ]);
    expect(parseProduct(html,chosen)?.imageUrls).toEqual([blue]);
  });
});


describe("explicit photo direction fields",()=>{
  const page=new URL("https://www.brooklyn.be/products/oxford-shirt");
  const url=(name:string)=>new URL("/gallery/"+name,page).href;
  const ld=(images:unknown)=>'<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Blue Oxford shirt",url:page.href,image:images})+'</script>';
  it("chooses a model-free front over back and side views with opaque filenames",()=>{
    const back=url("opaque-a.jpg"),side=url("opaque-b.jpg"),front=url("opaque-c.jpg");
    const gallery='<script type="application/json">'+JSON.stringify([
      {src:back,image_type:"packshot",view_type:"back"},
      {src:side,image_type:"packshot",view_type:"side"},
      {src:front,image_type:"packshot",view_type:"front"}
    ])+'</script>';
    expect(parseProduct(ld([back,side,front])+gallery,page)?.imageUrls).toEqual([front,back,side]);
  });
  it("uses explicit HTML gallery view labels without treating ordinary garment names as views",()=>{
    const back=url("opaque-a.jpg"),front=url("opaque-b.jpg");
    const html=ld([back,front])+'<img src="'+back+'" alt="Product only" data-view="back"><img src="'+front+'" alt="Product only" data-view="front">';
    expect(parseProduct(html,page)?.imageUrls).toEqual([front,back]);
  });
  it("does not label multiple different same-article assets as packshots from one gallery record",()=>{
    const known=url("ART123456_blue_model_front_01.jpg");
    const front=url("ART123456_blue_front_02.jpg");
    const back=url("ART123456_blue_back_03.jpg");
    const data='<script type="application/json">'+JSON.stringify([{src:front,original:back,shot_type:"packshot",view:"front"}])+'</script>';
    expect(parseProduct(ld(known)+data,page)?.imageUrls).toEqual([front,back,known]);
  });
});


describe("explicit presentation flags, graph arrays and responsive URL tokens",()=>{
  const page=new URL("https://www.brooklyn.be/products/oxford-shirt");
  const abs=(name:string)=>new URL(name,page).href;
  const ld=(value:unknown)=>'<script type="application/ld+json">'+JSON.stringify(value)+'</script>';
  const garment=(images:unknown)=>({"@type":"Product",name:"Blue Oxford shirt",url:page.href,image:images});
  it("uses explicit model and packshot booleans, with visible-model evidence winning over a conflicting packshot flag",()=>{
    const html=ld(garment([
      {src:"/opaque-model.jpg",isPackshot:true,isMannequinVisible:true,viewAngle:"front"},
      {src:"/opaque-rear.jpg",is_flat_lay:true,view_angle:"back"},
      {src:"/opaque-front.jpg",is_packshot:true,photoType:"product only",imageView:"face avant"},
      {src:"/opaque-unknown.jpg",isOnModel:false}
    ]));
    expect(parseProduct(html,page)?.imageUrls).toEqual(["/opaque-front.jpg","/opaque-rear.jpg","/opaque-unknown.jpg","/opaque-model.jpg"].map(abs));
  });
  it("reads the same explicit flags on HTML gallery tags, without promoting an unassociated image",()=>{
    const html=ld(garment(["/opaque-a.jpg","/opaque-b.jpg"]))+
      '<img src="/opaque-a.jpg" data-is-on-model="true" data-view-angle="front">'+
      '<img src="/opaque-b.jpg" data-is-packshot="true" data-view-angle="front">'+
      '<img src="/wrong-product.jpg" data-is-packshot="true">';
    expect(parseProduct(html,page)?.imageUrls).toEqual(["/opaque-b.jpg","/opaque-a.jpg"].map(abs));
  });
  it("resolves string and object ImageObject references from a top-level JSON-LD array without consuming it during product selection",()=>{
    const data=[garment(["#model",{"@id":"#studio"},"#unknown","#duplicate"]),
      {"@type":"ImageObject","@id":"#model",contentUrl:"/opaque-model.jpg",isOnModel:true},
      {"@type":"ImageObject","@id":"#studio",contentUrl:"/opaque-front.jpg",isPackshot:true,viewAngle:"front"},
      {"@type":"ImageObject","@id":"#duplicate",contentUrl:"/wrong.jpg"},
      {"@type":"ImageObject","@id":"#duplicate",contentUrl:"/other.jpg"}
    ];
    expect(parseProduct(ld(data),page)?.imageUrls).toEqual(["/opaque-front.jpg","/opaque-model.jpg"].map(abs));
  });
  it("preserves literal commas in srcset URLs and uses the largest published same-image rendition",()=>{
    const small="/ART123456_blue_front.jpg?auto=compress,format&width=800";
    const large=small.replace("800","1800");
    const html=ld(garment(small))+'<img srcset="'+small+' 800w, '+large+' 1800w" alt="Product only, front view">';
    expect(parseProduct(html,page)?.imageUrls).toEqual([abs(large),abs(small)]);
  });
});


describe("visually verified Scotch & Soda studio codes",()=>{
  const page=new URL("https://www.scotchandsoda.com/fr-fr/products/cotton-seersucker-check-relaxed-shirt-185088-270-eggnog-check");
  const model="/cdn/shop/files/185088_270_R_10_FNT_C_6b7cae20-6b6f-403d-9317-3b12171867dc.png";
  const front="/cdn/shop/files/185088_270_S_10_FNT_61816e11-9e3a-4bf7-a71d-860c28f1825d.png";
  const back="/cdn/shop/files/185088_270_S_10_BCK_d325d6a7-21e6-4ec5-82a8-f625a224764d.png";
  const detail="/cdn/shop/files/185088_270_S_10_DTL_7d366c5e-e0e9-4d45-adc5-e594a89109da.png";
  const ld=(image:unknown)=>'<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Eggnog Check Shirt",url:page.href,image})+'</script>';
  const abs=(name:string)=>new URL(name,page).href;
  it("finds the observed exact-article studio front and back before a model, not another colour or a detail",()=>{
    const html=ld(model)+'<img src="'+front+'"><img src="'+back+'"><img src="'+detail+'"><img src="'+front.replace("_270_","_999_")+'"><img src="'+front.replace("185088","185089")+'">';
    expect(parseProduct(html,page)?.imageUrls).toEqual([front,back,model].map(abs));
  });
  it("recognizes the same explicit studio codes for another exact article without assuming arbitrary numeric image suffixes",()=>{
    const other=new URL(page.href.replace("185088","195123"));
    const names=[model,front,back].map(name=>name.replace("185088","195123"));
    const html=ld(names[0]).replace(page.href,other.href)+names.slice(1).map(name=>'<img src="'+name+'">').join("");
    expect(parseProduct(html,other)?.imageUrls).toEqual([names[1],names[2],names[0]].map(abs));
  });
  it("does not use the exact-colour gallery rule on an unresolved variant URL",()=>{
    expect(parseProduct(ld(model)+'<img src="'+front+'">',new URL(page.href+"?color=red"))?.imageUrls).toEqual([]);
  });
  it("does not promote a conflicting visible-model label",()=>{
    const html=ld([front,back])+'<img src="'+front+'" alt="On model front view">';
    expect(parseProduct(html,page)?.imageUrls).toEqual([back,front].map(abs));
  });
});


describe("Shopify selection boundaries", () => {
  const page = new URL("https://colorfulstandard.com/products/oxford-shirt");
  const red = "https://cdn.shopify.com/s/files/1/0123/4567/8910/files/red-packshot-front.jpg?v=1796560000";
  const blue = "https://cdn.shopify.com/s/files/1/0123/4567/8910/files/blue-packshot-front.jpg?v=1796560000";
  const product = (variants = [
    { id: 101, sku: "RED-S", options: ["Red", "S"], featured_image: { src: red } },
    { id: 102, sku: "BLUE-M", options: ["Blue", "M"], featured_image: { src: blue } },
  ], images = [red, blue]) => ({
    id: 123, handle: "oxford-shirt", title: "Oxford Shirt", type: "Shirt", vendor: "Example",
    options: [{ name: "Colour", position: 1, values: ["Red", "Blue"] }, { name: "Size", position: 2, values: ["S", "M"] }],
    variants, featured_image: red, images,
  });

  it("does not treat option_values IDs as colour names or fall back to a gallery", () => {
    for (const query of ["?option_values=501,702", "?variant=102&option_values=501,702", "?option_values=501&option_values=702", "?%6Fption_values=501,702"]) {
      const result = parseShopifyProduct(product(), new URL(page.href + query));
      expect(result?.colors).toEqual([]);
      expect(result?.imageUrls).toEqual([]);
    }
  });

  it("requires a SKU selector to identify exactly one variant", () => {
    const duplicateSku = product([
      { id: 101, sku: "SHARED", options: ["Blue", "S"], featured_image: { src: blue } },
      { id: 102, sku: "SHARED", options: ["Blue", "M"], featured_image: { src: blue } },
    ], [blue]);
    const result = parseShopifyProduct(duplicateSku, new URL(page.href + "?sku=shared"));
    expect(result?.colors).toEqual([]);
    expect(result?.imageUrls).toEqual([]);
  });

  it("does not infer a default colour or photo from a response at the 250-variant cap", () => {
    const capped = Array.from({ length: 250 }, (_, index) => ({
      id: index + 1, sku: "SKU-" + (index + 1), options: ["Blue", "M"], featured_image: { src: blue },
    }));
    const result = parseShopifyProduct(product(capped, [red, blue]), page);
    expect(result?.colors).toEqual([]);
    expect(result?.imageUrls).toEqual([]);
    const selectedSku = parseShopifyProduct(product(capped, [red, blue]), new URL(page.href + "?sku=SKU-1"));
    expect(selectedSku?.colors).toEqual([]);
    expect(selectedSku?.imageUrls).toEqual([]);
  });

  it("keeps a selected variant beyond the Ajax cap unresolved", () => {
    const truncated = Array.from({ length: 251 }, (_, index) => ({
      id: index + 1, sku: "SKU-" + (index + 1), options: ["Blue", "M"], featured_image: { src: blue },
    }));
    const result = parseShopifyProduct(product(truncated, [red, blue]), new URL(page.href + "?variant=251"));
    expect(result?.colors).toEqual([]);
    expect(result?.imageUrls).toEqual([]);
  });

  it("rejects explicit image associations to another or unknown variant in an unambiguous gallery", () => {
    const navy = "https://cdn.shopify.com/s/files/1/0123/4567/8910/files/navy-packshot-front.jpg?v=1796560000";
    const unrelated = "https://cdn.shopify.com/s/files/1/0123/4567/8910/files/other-colour-model.jpg?v=1796560000";
    const singleColour = product([
      { id: 101, sku: "NAVY-M", options: ["Navy", "M"], featured_image: { src: navy } },
    ], [{ src: navy, variant_ids: [101] }, { src: unrelated, variant_ids: [999] }]);
    singleColour.options[0].values = ["Navy"];
    singleColour.featured_image = navy;
    expect(parseShopifyProduct(singleColour, page)?.imageUrls).toEqual([navy]);
    const sameColourOtherSize = product([
      { id: 101, sku: "NAVY-S", options: ["Navy", "S"], featured_image: { src: unrelated } },
      { id: 102, sku: "NAVY-M", options: ["Navy", "M"], featured_image: { src: navy } },
    ], [{ src: unrelated, variant_ids: [101] }, { src: navy, variant_ids: [102] }]);
    sameColourOtherSize.options[0].values = ["Navy"];
    sameColourOtherSize.featured_image = navy;
    expect(parseShopifyProduct(sameColourOtherSize, new URL(page.href + "?variant=102"))?.imageUrls).toEqual([navy]);
  });

  it("allows an exact variant at the cap but not an inferred default palette or gallery", () => {
    const rows = Array.from({ length: 249 }, (_, index) => ({
      id: index + 1, sku: "NAVY-" + (index + 1), options: ["Navy", "M"], featured_image: null,
    }));
    const belowCap = product(rows, [blue]);
    belowCap.options[0].values = ["Navy"];
    expect(parseShopifyProduct(belowCap, page)?.colors).toEqual(["#172D50"]);
    const atCap = product([...rows, { id: 250, sku: "NAVY-250", options: ["Navy", "M"], featured_image: { src: blue } }], [red, blue]);
    atCap.options[0].values = ["Navy"];
    expect(parseShopifyProduct(atCap, page)?.colors).toEqual([]);
    expect(parseShopifyProduct(atCap, page)?.imageUrls).toEqual([]);
    const explicit = parseShopifyProduct(atCap, new URL(page.href + "?variant=250&sku=NAVY-250"));
    expect(explicit?.colors).toEqual(["#172D50"]);
    expect(explicit?.imageUrls).toEqual([blue]);
    const overCap = { ...atCap, variants: [...atCap.variants, { id: 251, sku: "NAVY-251", options: ["Navy", "M"], featured_image: null }] };
    const stillExact = parseShopifyProduct(overCap, new URL(page.href + "?variant=250&sku=NAVY-250"));
    expect(stillExact?.colors).toEqual(["#172D50"]);
    expect(stillExact?.imageUrls).toEqual([blue]);
    const beyondResponse = parseShopifyProduct(overCap, new URL(page.href + "?variant=251"));
    expect(beyondResponse?.colors).toEqual([]);
    expect(beyondResponse?.imageUrls).toEqual([]);
  });

  it("does not use Dstrezzed family inference at the 250-row cap", () => {
    const dstrezzed = new URL("https://www.dstrezzed.com/products/flannel-shirt-123456");
    const photo = "https://cdn.shopify.com/s/files/1/0123/4567/8910/files/123456_143_1_flatshot.jpg?v=1796560000";
    const capped = {
      id: 456, handle: "flannel-shirt-123456", title: "Flannel Shirt", type: "Shirt", vendor: "Dstrezzed",
      options: [{ name: "Colour", position: 1, values: ["Navy"] }, { name: "Size", position: 2, values: ["M"] }],
      variants: Array.from({ length: 250 }, (_, index) => ({
        id: index + 1, sku: "123456-" + (index + 1), options: ["Navy", "M"], featured_image: index === 249 ? { src: photo } : null,
      })),
      featured_image: photo, images: [photo],
    };
    expect(parseShopifyProduct(capped, dstrezzed)?.imageUrls).toEqual([]);
    expect(parseShopifyProduct(capped, new URL(dstrezzed.href + "?variant=250"))?.imageUrls).toEqual([photo]);
  });

  it("rejects duplicate IDs, selector conflicts, missing colour proof and unsafe numeric IDs", () => {
    expect(parseShopifyProduct(product(), new URL(page.href + "?variant=102&sku=RED-S"))?.imageUrls).toEqual([]);
    const duplicateId = product([
      { id: 101, sku: "RED-S", options: ["Red", "S"], featured_image: { src: red } },
      { id: 101, sku: "BLUE-M", options: ["Blue", "M"], featured_image: { src: blue } },
    ]);
    expect(parseShopifyProduct(duplicateId, new URL(page.href + "?variant=101"))?.imageUrls).toEqual([]);
    expect(parseShopifyProduct(product([
      { id: 101, sku: "NAVY-S", options: ["Navy", "S"], featured_image: { src: blue } },
      { id: 101, sku: "NAVY-M", options: ["Navy", "M"], featured_image: { src: blue } },
    ], [blue]), page)?.colors).toEqual([]);
    const missingColour = product([{ id: 201, sku: "UNKNOWN", options: ["", "M"], featured_image: { src: blue } }], [blue]);
    expect(parseShopifyProduct(missingColour, page)?.colors).toEqual([]);
    expect(parseShopifyProduct(missingColour, page)?.imageUrls).toEqual([]);
    const unsafe = product([{ id: 9007199254740993, sku: "UNSAFE", options: ["Blue", "M"], featured_image: { src: blue } }], [blue]);
    expect(parseShopifyProduct(unsafe, new URL(page.href + "?variant=9007199254740993"))?.imageUrls).toEqual([]);
  });

  it("preserves locale, collection, product handle and ordered option_values through the Shopify route", () => {
    const source = new URL("https://colorfulstandard.com/en-be/collections/ss26/products/oxford-shirt?option_values=702%2C501");
    expect(shopifyProductEndpoint(source, "colorfulstandard")?.href).toBe("https://colorfulstandard.com/en-be/products/oxford-shirt.js");
    expect(parseShopifyProduct(product(), source)?.colors).toEqual([]);
    expect(parseShopifyProduct(product(), source)?.imageUrls).toEqual([]);
    const reversed = new URL(source.href.replace("702%2C501", "501%2C702"));
    expect(parseShopifyProduct(product(), reversed)?.imageUrls).toEqual([]);
  });

  it("uses the shared Shopify route only for configured Shopify-hosted themes", () => {
    const pageFor = (host: string) => new URL(`https://${host}/products/fixture-shirt`);
    for (const [retailer, host] of [
      ["ami", "www.amiparis.com"], ["arte", "arte-antwerp.com"], ["bellerose", "bellerose.com"],
      ["colorfulstandard", "colorfulstandard.com"], ["danjohn", "danjohn.com"], ["noexcess", "no-excess.com"],
    ]) expect(shopifyProductEndpoint(pageFor(host), retailer)?.pathname).toBe("/products/fixture-shirt.js");
    expect(shopifyProductEndpoint(pageFor("lesdeux.com"), "lesdeux")).toBeNull();
    expect(shopifyProductEndpoint(pageFor("scotch-soda.com"), "scotchsoda")).toBeNull();
  });

  it("keeps garment import independent of optional price data", () => {
    const result = parseShopifyProduct(product(), page);
    expect(result?.name).toBe("Oxford Shirt");
    expect(result).not.toHaveProperty("price");
  });
});

