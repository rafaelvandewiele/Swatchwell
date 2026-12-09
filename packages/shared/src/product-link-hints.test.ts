import {describe,it,expect} from "vitest";
import {suggestProductFromLink} from "./product-link-hints";
import {normalizePrivateImportRequestUrl} from "./product-source";
import {normalizePrivateImportRequestUrl as edgeRequestUrl} from "../../../supabase/functions/import-wardrobe-product/product-evidence.ts";
describe("local product URL hints (no network)",()=>{
  it("uses readable exact retailer product routes and strips tracking",()=>{
    expect(suggestProductFromLink("https://www.charlestyrwhitt.com/eu/en_IE/pure-merino-zip-neck-jumper---olive-green/KNJ0432OLV.html?utm_source=x")).toMatchObject({
      name:"Pure merino zip neck jumper olive green",brand:"Charles Tyrwhitt",category:"Sweaters",color:"#687348",
      sourceUrl:"https://www.charlestyrwhitt.com/eu/en_IE/pure-merino-zip-neck-jumper---olive-green/KNJ0432OLV.html"
    });
    expect(suggestProductFromLink("https://no-excess.com/products/sedoc-travel-shirt-dark-brown")).toMatchObject({name:"Sedoc travel shirt dark brown",brand:"No Excess",category:"Shirts",color:"#4D372A"});
    expect(suggestProductFromLink("https://www.scotchandsoda.com/fr-fr/products/cotton-seersucker-check-relaxed-shirt-185088-270-eggnog-check")).toMatchObject({category:"Shirts",pattern:"checked"});
    expect(suggestProductFromLink("https://www.brooklyn.be/nl/twelve-ounce-lichtblauw-the-oxford-hemd-blauw-201887186-1264")).toMatchObject({category:"Shirts",brand:undefined});
  });
  it("uses only unambiguous colour text, not an opaque variant or conflicting colours",()=>{
    const page="https://no-excess.com/products/sedoc-travel-shirt-dark-brown";
    expect(suggestProductFromLink(page+"?color=navy")?.color).toBe("#172D50");
    for(const query of ["?variant=123","?color=999","?color=blue&color=red","?variant=123&color=navy"])
      expect(suggestProductFromLink(page+query)?.color).toBeUndefined();
  });
  it("does not mistake collections, fake hosts, redirects or opaque routes for garment facts",()=>{
    for(const url of [
      "https://no-excess.com/collections/blue-shirts","https://no-excess.com/products/shirts",
      "https://no-excess.com/products/gift-card-shirt","https://no-excess.com.evil.example/products/blue-shirt",
      "https://example.com/products/blue-shirt","https://www.uniqlo.com/eu/products/E486578-000/00",
      "https://no-excess.com/products/blue%2Fshirt","https://user:secret@no-excess.com/products/blue-shirt",
      "http://no-excess.com/products/blue-shirt","javascript:alert(1)"
    ])expect(suggestProductFromLink(url)).toBeNull();
  });
});


describe("native import request sanitisation",()=>{
  const page="https://no-excess.com/products/sedoc-travel-shirt-dark-brown";
  it("preserves explicit variant selectors, strips known trackers only",()=>{
    expect(normalizePrivateImportRequestUrl(page+"?utm_source=secret&variant=123&fbclid=tracking")).toBe(page+"?variant=123");
    expect(normalizePrivateImportRequestUrl(page+"?color=dark-blue")).toBe(page+"?color=dark-blue");
  });
  it("does not silently remove unknown variant selectors or credentials",()=>{
    for(const suffix of ["?token=secret","?colour_code=42","?variant=1&variant=2","?variant=1&VARIANT=2","?variant="+ "x".repeat(101),"#variant-red","?color=../other"]){
      expect(normalizePrivateImportRequestUrl(page+suffix)).toBeNull();
      expect(suggestProductFromLink(page+suffix)?.color).toBeUndefined();
    }
  });
});


it("keeps the web/mobile and Edge request-normalisation contracts in sync",()=>{
  for(const link of [
    "https://no-excess.com/products/blue-shirt?utm_medium=email&variant=42",
    "https://no-excess.com/products/blue-shirt?color=light%20blue",
    "https://no-excess.com/products/blue-shirt?token=secret",
    "https://no-excess.com/products/blue-shirt?variant=1&variant=2",
    "https://no-excess.com/products/blue-shirt#red",
    "https://no-excess.com/products/blue%2fshirt",
    "https://user:password@no-excess.com/products/blue-shirt"
  ])expect(normalizePrivateImportRequestUrl(link)).toBe(edgeRequestUrl(link));
});

it("recognises exact ASICS model links without inventing their colour",()=>{
 const page="https://www.asics.com/be/nl-be/gel-1130/p/1203A609-115.html";
 expect(suggestProductFromLink(page)).toEqual({sourceUrl:page,name:"GEL-1130",brand:"ASICS",category:"Shoes"});
 expect(suggestProductFromLink(page+"?utm_source=x")?.name).toBe("GEL-1130");
 for(const value of [page+"?color=999",page+"?token=secret",page.replace("www.asics.com","www.asics.com.evil.example"),page.replace("1203A609-115","unknown"),"https://www.asics.com/be/nl-be/gel-1130"])
  expect(suggestProductFromLink(value)).toBeNull();
});

it("accepts documented Google Shopping and Ads tracking tags without losing the exact variant",()=>{
  const base="https://no-excess.com/products/blue-shirt";
  const input=base+"?srsltid=abc&gad_source=1&gad_campaignid=42&gbraid=xyz&variant=123";
  expect(normalizePrivateImportRequestUrl(input)).toBe(base+"?variant=123");
  expect(edgeRequestUrl(input)).toBe(base+"?variant=123");
  for(const suffix of ["&gad_colour=red","&variant=124","&token=secret"]){
    expect(normalizePrivateImportRequestUrl(input+suffix)).toBeNull();
    expect(edgeRequestUrl(input+suffix)).toBeNull();
  }
});

it("Zalando local suggestions accept confirmed Belgian size-only links without guessing a brand",()=>{
  const nl="https://www.zalando.be/qs-regular-fit-stehkragen-aus-oxford-overhemd-tiefblau-qs122d0j2-k11.html";
  const fr="https://fr.zalando.be/pier-one-chemise-dark-blue-pi922da31-k12.html";
  for(const [url,selector] of [[nl,"42"],[fr,"S"],[fr,"L"]]){
    expect(suggestProductFromLink(url+"?size="+selector)).toMatchObject({sourceUrl:url,brand:undefined,category:"Shirts",color:"#172D50"});
  }
  expect(suggestProductFromLink(fr+"?size=S&color=red")?.color).toBe("#A63D40");
  expect(suggestProductFromLink(fr+"?size=S&size=L")?.color).toBeUndefined();
  expect(suggestProductFromLink(fr.replace("fr.zalando.be","fr.zalando.be.example.org"))).toBeNull();
  expect(suggestProductFromLink("https://fr.zalando.be/femme/chemises/")).toBeNull();
  expect(suggestProductFromLink("https://fr.zalando.be/nike-sportswear-baskets-basses-white-ni112n022-a11.html")?.category).toBe("Shoes");
});

it("Zalando product-link suggestions use the actual category, not brand words",()=>{
  const cap="https://www.zalando.be/polo-ralph-lauren-pet-dark-blue-po254b03r-k11.html";
  const polo="https://www.zalando.be/polo-ralph-lauren-poloshirt-dark-blue-po222o0sx-k11.html";
  const shoe="https://www.zalando.be/adidas-originals-samba-sneakers-laag-ad115o03m-a11.html";
  expect(suggestProductFromLink(cap)).toMatchObject({category:"Accessories",color:"#172D50",brand:undefined});
  expect(suggestProductFromLink(polo)).toMatchObject({category:"Polo shirts"});
  expect(suggestProductFromLink(shoe+"?size=45.5")).toMatchObject({category:"Shoes",sourceUrl:shoe});
  expect(suggestProductFromLink(cap.replace("pet-dark-blue","dark-blue"))).toBeNull();
});

it("Zalando uses sportswear categories and does not invent a single colour for composite labels",()=>{
  const black="https://www.zalando.be/adidas-originals-trainingsvest-black-ad122t0j1-q11.html";
  const two="https://www.zalando.be/adidas-originals-trainingsvest-black-white-ad122t0gj-q11.html";
  const cream="https://www.zalando.be/adidas-originals-trainingsvest-off-white-ad121g0pb-a11.html";
  expect(suggestProductFromLink(black+"?size=XL")).toMatchObject({sourceUrl:black,category:"Outerwear",color:"#171717"});
  expect(suggestProductFromLink(two)).toMatchObject({category:"Outerwear",color:undefined});
  expect(suggestProductFromLink(two+"?size=XL")).toMatchObject({sourceUrl:two,category:"Outerwear",color:undefined});
  expect(suggestProductFromLink(cream)).toMatchObject({category:"Outerwear",color:"#F2EBDD"});
  expect(suggestProductFromLink(cream+"?size=XL&variant=opaque")?.color).toBeUndefined();
  expect(suggestProductFromLink(black+"?size=XL&size=L")?.color).toBeUndefined();
});
