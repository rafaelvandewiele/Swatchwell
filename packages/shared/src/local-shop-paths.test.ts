import {describe,it,expect} from "vitest";
import {suggestProductFromLink} from "./product-link-hints";
import {sameProductSourceUrl} from "./product-source";
import {isActiveImportUrl} from "./retailer-release";

const examples=[
 ["https://www.sezane.com/eu-en/product/erine-shirt/ecru","Shirts","Sezane","#F2EBDD"],
 ["https://www.sezane.com/eu-en/product/max-shirt/blue-stripes","Shirts","Sezane",undefined],
 ["https://www.sezane.com/eu-en/product/octobre-editions/linen-charlie-shirt/navy","Shirts","Octobre Editions","#172D50"],
 ["https://www.otrium.be/product/regular-fit-cotton-shirt-blue","Shirts",undefined,"#416A9B"],
 ["https://www.otrium.be/product/custom-fit-wallstreet-shirt-in-2","Shirts",undefined,undefined],
 ["https://shop.clubbrugge.be/products/river-woods-hemd-refined-wit","Shirts","River Woods","#FFFFFF"],
 ["https://shop.clubbrugge.be/products/river-woods-hemd-wit","Shirts","River Woods","#FFFFFF"],
 ["https://be.weekendmaxmara.com/p-we5946036206006-wkdmultie-dark-grey","T-shirts","Weekend Max Mara",undefined],
 ["https://be.weekendmaxmara.com/p-we5116026306001-wkilegume-optical-white","Shirts","Weekend Max Mara",undefined],
 ["https://be.weekendmaxmara.com/p-we5116056106025-wkdonore-green","Shirts","Weekend Max Mara","#477653"]
] as const;
describe("Additional local product-link routes, no automatic import access",()=>{
 it.each(examples)("recognises %s without inventing retailer data",(url,category,brand,colour)=>{
  const result=suggestProductFromLink(url+"?utm_source=fixture");
  expect(result).toMatchObject({sourceUrl:url,category});
  expect(result?.brand).toBe(brand);
  expect(result?.color).toBe(colour);
  expect(result).not.toHaveProperty("image");
  expect(isActiveImportUrl(url)).toBe(false);
  const spoof=new URL(url);spoof.hostname+=".example.org";
  expect(suggestProductFromLink(spoof.href)).toBeNull();
 });
 it("keeps the selected colour component, never resolves conflicting or unknown queries",()=>{
  const url=examples[0][0];
  expect(sameProductSourceUrl(url,url.replace("/ecru","/blue"))).toBe(false);
  for(const query of ["?variant=42","?color=red","?token=secret","?color=blue&color=red"])expect(suggestProductFromLink(url+query)?.color).toBeUndefined();
  expect(suggestProductFromLink(examples[1][0])?.color).toBeUndefined();
  expect(suggestProductFromLink("https://www.sezane.com/eu-en/octobre-editions/collection/shirts")).toBeNull();
  expect(suggestProductFromLink("https://www.otrium.be/products/shirts")).toBeNull();
  expect(suggestProductFromLink("https://be.weekendmaxmara.com/system/product")).toBeNull();
 });
});
