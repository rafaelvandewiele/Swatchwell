import {describe,it,expect} from "vitest";
import {suggestProductFromLink} from "./product-link-hints";
import {normalizeProductSourceUrl,sameProductSourceUrl,normalizePrivateImportRequestUrl} from "./product-source";
import {isActiveImportUrl} from "./retailer-release";
import {productLinkRelation,normalizePrivateImportRequestUrl as edgeNormalize} from "../../../supabase/functions/import-wardrobe-product/product-evidence";
const links=[
  [
    "ONLY short",
    "https://www.only.com/nl-be/product/15387748_5/regular-fit-overhemd-kraag-overhemd",
    "Shirts",
    null
  ],
  [
    "ONLY & SONS on ONLY",
    "https://www.only.com/nl-be/product/22023693_2161/regular-fit-overhemd-kraag-overhemd",
    "Shirts",
    null
  ],
  [
    "Jack & Jones short",
    "https://www.jackjones.com/en-be/product/12306308_2206/slim-fit-shirt-collar-shirt",
    "Shirts",
    "Jack & Jones"
  ],
  [
    "Jack & Jones full",
    "https://www.jackjones.com/en-be/product/12192150_1243_869632/slim-fit-button-down-collar-shirt",
    "Shirts",
    "Jack & Jones"
  ],
  [
    "Vero Moda full",
    "https://www.veromoda.com/nl-be/product/10324629_1986_1249499/regular-fit-overhemd-kraag-overhemd",
    "Shirts",
    "Vero Moda"
  ],
  [
    "VILA GTIN",
    "https://www.vila.com/nl-be/overhemd-5715801390063.html",
    "Shirts",
    "VILA"
  ],
  [
    "VILA compound",
    "https://www.vila.com/nl-be/overhemd-14118666_VistaBlue_1314394.html",
    "Shirts",
    "VILA"
  ]
] as const;
describe("individually published product links with short and full article codes",()=>{
 it.each(links)("%s gives local reviewable metadata without claiming an opaque colour",(_label,url,category,brand)=>{
  const result=suggestProductFromLink(url+"?utm_source=fixture");
  expect(result).toMatchObject({sourceUrl:url,category});
  expect(result?.brand).toBe(brand??undefined);
  expect(result?.color).toBeUndefined();
  expect(result).not.toHaveProperty("image");
  expect(normalizePrivateImportRequestUrl(url)).toBe(edgeNormalize(url));
  expect(isActiveImportUrl(url)).toBe(false);
  const spoof=new URL(url);spoof.hostname+=".example.org";
  expect(suggestProductFromLink(spoof.href)).toBeNull();
  expect(suggestProductFromLink(new URL("/account",url).href)).toBeNull();
 });
 it("keeps all opaque article and variant codes, including VILA GTINs",()=>{
  expect(sameProductSourceUrl(links[0][1],links[1][1])).toBe(false);
  expect(sameProductSourceUrl(links[2][1],links[2][1].replace("12306308","12298540"))).toBe(false);
  expect(sameProductSourceUrl(links[5][1],links[5][1].replace("5715801390063","5715801390100"))).toBe(false);
  expect(suggestProductFromLink("https://www.vila.com/nl-be/overhemd")).toBeNull();
  expect(suggestProductFromLink("https://www.only.com/nl-be/product/15387748/regular-fit-overhemd-kraag-overhemd")).toBeNull();
 });
});
describe("Foot Locker article alias",()=>{
 const page="https://www.footlocker.be/nl/product/nike-air-max-tuned-1-heren-schoenen/314206535404.html";
 const alias="https://www.footlocker.be/nl/product/~/314206535404.html";
 it("compares the exact full product identifier within a single storefront",()=>{
  expect(sameProductSourceUrl(page,alias)).toBe(true);
  expect(normalizeProductSourceUrl(alias)).toBe(alias);
  expect(productLinkRelation([alias],new URL(page))).toBe("exact");
  for(const other of [alias.replace("314206535404","314206535405"),alias.replace("/nl/","/fr/"),alias.replace("footlocker.be","footlocker.nl"),alias+"?color=red"]){
   expect(sameProductSourceUrl(page,other)).toBe(false);
   expect(productLinkRelation([other],new URL(page))).not.toBe("exact");
  }
  expect(isActiveImportUrl(page)).toBe(false);
 });
});
