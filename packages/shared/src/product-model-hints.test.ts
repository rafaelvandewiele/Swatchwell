import {describe,it,expect} from "vitest";
import {suggestProductFromLink} from "./product-link-hints";
import {normalizeProductSourceUrl,normalizePrivateImportRequestUrl,sameProductSourceUrl} from "./product-source";
import {normalizePrivateImportRequestUrl as edgeNormalize,productSourceUrl,productLinkRelation,hasMeaningfulProductVariant} from "../../../supabase/functions/import-wardrobe-product/product-evidence";
import {isActiveImportUrl} from "./retailer-release";

const examples=[
 ["ABOUT YOU","https://www.aboutyou.be/p/we-fashion/overhemd-31804808","Shirts",undefined],
 ["Birkenstock","https://www.birkenstock.com/be-nl/arizona-eva/arizona-eva-eva-0-eva-u_3716.html","Shoes","Birkenstock"],
 ["Lacoste","https://www.lacoste.com/be/nl/lacoste/heren/kleding/polos/short-sleeves/L1212-00-59X.html","Polo shirts","Lacoste"],
 ["New Balance","https://www.newbalance.be/fr/pd/574/U574V2-51505.html?dwvar_U574V2-51505_style=U574BGR","Shoes","New Balance"],
 ["Fred Perry","https://www.fredperry.com/eu/men/the-fred-perry-shirt/m3600-m3600-73c.html","Polo shirts","Fred Perry"],
 ["G-STAR","https://www.g-star.com/nl_be/shop/heren/overhemden/d25196-c436-h528","Shirts","G-STAR"],
 ["OLYMP","https://www.olymp.com/be_nl/Comfort-Fit/Lichtblauw/p/11802410","Shirts","OLYMP"],
 ["JD Sports","https://www.jdsports.be/product/brown-adidas-originals-samba-og/19731663_jdsportsbe/","Shoes",undefined],
 ["SNIPES","https://www.snipes.com/nl-be/p/adidas-originals-samba-og-bruin-103439","Shoes",undefined],
] as const;
describe("additional opaque model and marketplace product routes",()=>{
 it.each(examples)("%s gives reviewable local details without a fabricated photo or shade",(_name,url,category,brand)=>{
  const result=suggestProductFromLink(url);
  expect(result).not.toBeNull();
  expect(result?.category).toBe(category);
  expect(result?.brand).toBe(brand);
  expect(result?.sourceUrl).toBe(url);
  expect(result?.color).toBeUndefined();
  expect(result).not.toHaveProperty("image");
  expect(isActiveImportUrl(url)).toBe(false);
  const fake=new URL(url);fake.hostname+=".example.org";
  expect(suggestProductFromLink(fake.href)).toBeNull();
  expect(suggestProductFromLink(new URL("/account",url).href)).toBeNull();
  expect(suggestProductFromLink(url.replace("https:","http:"))).toBeNull();
 });
 it("does not mistake another opaque model or catalogue page for the audited example",()=>{
  for(const url of [
   examples[8][1].replace("103439","103440"),examples[7][1].replace("19731663","19731664"),
   examples[6][1].replace("11802410","11802411"),examples[4][1].replaceAll("m3600","m3601"),
   examples[2][1].replace("-59X.html",".html"),examples[2][1]+"?color=056",
   examples[2][1]+"?color=59X&color=59X",examples[2][1].replace("polos/short-sleeves","shirts/short-sleeves"),
   "https://www2.hm.com/nl_be/productpage.1269599002.html",
   "https://www.nextdirect.com/be/en/style/su620384/f30002",
   "https://www.uniqlo.com/eu/products/E486578-000/00"
  ])expect(suggestProductFromLink(url)).toBeNull();
 });
 it("retains distinct article IDs for marketplace and Arizona examples",()=>{
  expect(sameProductSourceUrl(examples[0][1],"https://www.aboutyou.be/p/we-fashion/overhemd-7701963")).toBe(false);
  expect(sameProductSourceUrl(examples[1][1],"https://www.birkenstock.com/be-nl/arizona-eva/arizona-eva-eva-0-eva-u_6774.html")).toBe(false);
  expect(suggestProductFromLink("https://www.birkenstock.com/be-nl/arizona-eva/arizona-eva-eva-0-eva-u_6774.html")?.name).toBe("Arizona EVA");
 });
});
describe("PUMA swatch and New Balance style identity",()=>{
 const puma="https://eu.puma.com/be/nl/pd/puma-sport-logo-play-tee-men/694317";
 const nb="https://www.newbalance.be/fr/pd/574/U574V2-51505.html";
 const key="dwvar_U574V2-51505_style";
 for(const [name,first,second] of [
  ["PUMA",puma+"?swatch=02",puma+"?swatch=01"],
  ["New Balance",nb+"?"+key+"=U574BGR",nb+"?"+key+"=U574BGB"]
 ] as const){
  it(name+" preserves selected opaque colour/style on client and Edge",()=>{
   for(const link of [first,second]){
    const tracked=link+"&utm_source=fixture&fbclid=fixture";
    expect(normalizeProductSourceUrl(tracked)).toBe(link);
    expect(normalizePrivateImportRequestUrl(tracked)).toBe(link);
    expect(edgeNormalize(tracked)).toBe(link);
    expect(productSourceUrl(tracked)).toBe(link);
    expect(suggestProductFromLink(link)?.sourceUrl).toBe(link);
    expect(suggestProductFromLink(link)?.color).toBeUndefined();
    expect(hasMeaningfulProductVariant(new URL(link))).toBe(true);
    expect(productLinkRelation([link],new URL(link))).toBe("exact");
   }
   expect(sameProductSourceUrl(first,second)).toBe(false);
   expect(productLinkRelation([second],new URL(first))).not.toBe("exact");
  });
 }
 it("rejects duplicated, conflicting or foreign selectors instead of silently switching variants",()=>{
  for(const url of [
   puma+"?swatch=02&swatch=01",puma+"?swatch=02&color=blue",puma+"?swatch=red",
   puma+"?SWATCH=02",puma+"?swatch=02&token=private",
   nb+"?"+key+"=U574BGR&"+key+"=U574BGR",nb+"?"+key+"=U574BGR&variant=2",
   nb+"?dwvar_U574V2-51506_style=U574BGR",nb+"?"+key+"=ML574BGR",
   "https://no-excess.com/products/travel-shirt?swatch=02",
   "https://example.com/fr/pd/574/U574V2-51505.html?"+key+"=U574BGR"
  ]){
   expect(normalizePrivateImportRequestUrl(url)).toBeNull();
   expect(edgeNormalize(url)).toBeNull();
  }
  // Invalid scoped selectors must also fail the stored-source normalizer.
  for(const url of [puma+"?swatch=02&color=blue",puma+"?swatch=002",nb+"?"+key+"=ML574BGR",nb+"?"+key+"=U574BGR&variant=2"]){
   expect(normalizeProductSourceUrl(url)).toBeNull();
   expect(productSourceUrl(url)).toBeNull();
  }
 });
});

// The two codes in Next's exact Belgian product path are both meaningful.
// Real public pages share a parent model but describe different articles.
it("preserves Next article identity without fabricating a category or photo from opaque IDs",()=>{
 const white="https://www.nextdirect.com/be/en/style/su354724/e88486";
 const blue="https://www.nextdirect.com/be/en/style/su354724/912494";
 for(const source of [white,blue]){
  expect(normalizeProductSourceUrl(source+"?utm_source=fixture")).toBe(source);
  expect(normalizePrivateImportRequestUrl(source)).toBe(source);
  expect(edgeNormalize(source)).toBe(source);
  expect(suggestProductFromLink(source)).toBeNull();
  expect(isActiveImportUrl(source)).toBe(false);
 }
 expect(sameProductSourceUrl(white,blue)).toBe(false);
 expect(productLinkRelation([blue],new URL(white))).not.toBe("exact");
});
