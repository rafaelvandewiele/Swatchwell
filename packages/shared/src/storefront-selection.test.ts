import {describe,it,expect} from "vitest";
import {suggestProductFromLink} from "./product-link-hints";
import {sameProductSourceUrl} from "./product-source";
import {isActiveImportUrl} from "./retailer-release";
const links=[
 ["https://www.massimodutti.com/be/-l00773172?pelement=63150453","T-shirts","Massimo Dutti"],
 ["https://www.massimodutti.com/be/-l00773172?pelement=63150454","T-shirts","Massimo Dutti"],
 ["https://www.massimodutti.com/be/-l01902299?pelement=61729332","Shirts","Massimo Dutti"],
 ["https://www.massimodutti.com/be/-l01965276","Shirts","Massimo Dutti"],
 ["https://www.weekday.com/en-eu/p/men/t-shirts-and-tops/long-sleeve/great-boxy-long-sleeve-t-shirt-white-navy-stripes-1256964016/","T-shirts",undefined],
 ["https://www.weekday.com/en-eu/p/men/basics/t-shirts/great-boxy-long-sleeve-t-shirt-black-1256964002/","T-shirts",undefined],
 ["https://www.weekday.com/en-eu/p/men/shirts/short-sleeve/charlie-short-sleeve-shirt-white-003/","Shirts",undefined],
 ["https://www.weekday.com/en-eu/p/women/shirts-and-blouses/shirts/fitted-buttoned-shirt-white-1334411001/","Shirts",undefined],
 ["https://be.ecco.com/product/ecco-soft-7/430003/61623","Shoes","ECCO"],
 ["https://be.ecco.com/product/ecco-soft-7/430003/12038","Shoes","ECCO"]
] as const;
describe("Additional individually documented local storefront links",()=>{
 it.each(links)("gives a reviewable suggestion for %s without inventing a colour",(page,category,brand)=>{
  const raw=page+(page.includes("?")?"&":"?")+"utm_source=fixture";
  const result=suggestProductFromLink(raw);
  expect(result).toMatchObject({sourceUrl:page,category});
  expect(result?.brand).toBe(brand);
  expect(result?.color).toBeUndefined();
  expect(result).not.toHaveProperty("image");
  expect(isActiveImportUrl(page)).toBe(false);
 });
 it("does not confuse seller and brand, default colour or opaque identity",()=>{
  expect(sameProductSourceUrl(links[0][0],links[1][0])).toBe(false);
  expect(sameProductSourceUrl(links[8][0],links[9][0])).toBe(false);
  expect(suggestProductFromLink("https://www.massimodutti.com/be/-l99999999")).toBeNull();
  expect(suggestProductFromLink(links[0][0]+"&color=red")).toBeNull();
  expect(suggestProductFromLink(links[4][0]+"?variant=42")).toBeNull();
  expect(suggestProductFromLink("https://be.ecco.com/collecties/soft-7")).toBeNull();
 });
});
