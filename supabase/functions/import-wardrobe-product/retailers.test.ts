import { describe, expect, it } from "vitest";
import { retailers } from "./retailers";
import { parseProduct, retailerUrl, shopifyProductEndpoint } from "./product";

const requested = ["zalando","ralph","massimo","boggi","suitsupply","jackjones","ami","dickies","carharttwip","brooklyn","danjohn","pmelegend","zara","hm"];
describe("Belgian retailer catalog", () => {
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
    const page = new URL("https://"+shop.pages[0]+"/shirt");
    const html = '<script type="application/ld+json">'+JSON.stringify({"@type":"Product",name:"Blue striped Oxford shirt",brand:{name:"Sample brand"},color:"Light blue / white",image:"/product-front.jpg"})+'</script>';
    expect(parseProduct(html,page)).toMatchObject({name:"Blue striped Oxford shirt",brand:"Sample brand",category:"Shirts",colors:["#A9C9E9","#FFFFFF"],pattern:"striped",imageUrls:[new URL("/product-front.jpg",page).href]});
    for (const cdn of shop.images) {
      if (!shop.pages.includes(cdn)) expect(retailerUrl("https://"+cdn+"/item",key)).toBeNull();
      expect(retailerUrl("https://"+cdn+"/item",key,true)?.retailer).toBe(key);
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
