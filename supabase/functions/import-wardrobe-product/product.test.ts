import { describe, expect, it } from "vitest";
import { inferCategory, inferColors, inferTitleColors, inferPattern, parseProduct, retailerUrl } from "./product";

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
  it("uses the full garment from the same article instead of the retailer's collar-detail metadata", () => {
    const page = new URL("https://www.charlestyrwhitt.com/eu/en_IE/shirt/FOH0004LBU.html");
    const collar = "/on/demandware.static/-/Sites-ctshirts-master/default/dw81239d17/FOH/FOH0004LBU/FOH0004LBU_COLLAR_DETAIL_01.jpg";
    const front = "/dw/image/v2/AAWJ_PRD/on/demandware.static/-/Sites-ctshirts-master/default/dwd891b9bf/FOH/FOH0004LBU/FOH0004LBU_MODEL_FRONT_02.jpg?sh=1200&sw=960";
    const folded = "/FOH/FOH0004LBU/FOH0004LBU_FOLDED_04.jpg";
    const html = '<script type="application/ld+json">' + JSON.stringify({"@type":"Product",name:"Non-Iron Herringbone Stripe Shirt – Light Blue",image:collar}) + '</script><img src="'+collar+'"><img src="'+folded+'"><img data-src="'+front+'"><img src="/FOH/FOH0004RED/FOH0004RED_FRONT.jpg"><img src="/FOH/FOH0004LBU/FOH0004LBU_SWATCH.jpg"><meta property="og:image" content="/images/3-line-logo.png">';
    expect(parseProduct(html,page)?.imageUrls).toEqual([new URL(front,page).href,new URL(folded,page).href]);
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
