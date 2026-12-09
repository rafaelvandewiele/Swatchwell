import { describe, expect, it } from "vitest";
import { normalizeImportedProduct, normalizeProductSourceUrl, readProductImportError, productImportErrorCode, canSuggestProductFromImportError, sameProductSourceUrl, mergeImportedGarmentDetails, productPhotoMessage } from "./index";

const product = { name: "Blue shirt", brand: "Example", category: "Shirts", colors: ["#a9c9e9","#A9C9E9","#FFFFFF","invalid"], pattern: "striped", sourceUrl: "https://example.com/product#detail", image: { contentType:"image/jpeg",base64:"/9j/AQI=" } };
describe("shared product import response", () => {
  it("normalizes the same validated product for web and mobile", () => {
    expect(normalizeImportedProduct(product)).toEqual({ ...product, colors:["#A9C9E9","#FFFFFF"], sourceUrl:"https://example.com/product" });
  });
  it("rejects unsafe URLs and malformed products and ignores invalid optional data", () => {
    expect(normalizeImportedProduct({ ...product, sourceUrl:"javascript:alert(1)" })).toBeNull();
    expect(normalizeImportedProduct({ ...product, sourceUrl:"https://user:password@example.com" })).toBeNull();
    expect(normalizeImportedProduct({ ...product, name:"" })).toBeNull();
    expect(normalizeImportedProduct({ ...product, image:{contentType:"image/svg+xml",base64:"AAAA"}, pattern:"unknown", category:"unknown" })).toMatchObject({image:null, pattern:undefined,category:undefined});
  });
  it("keeps a safe manual product link without fetching or preserving tracking data", () => {
    expect(normalizeProductSourceUrl("  https://www.example.com/shirt?color=navy&variant=10&token=secret&utm_source=test#photo  ")).toBe("https://www.example.com/shirt?color=navy&variant=10");
    expect(normalizeProductSourceUrl("https://example.com/shirt?dwvar_A1_color=BLUE")).toBe("https://example.com/shirt?dwvar_A1_color=BLUE");
    expect(normalizeProductSourceUrl("https://user:secret@example.com/shirt")).toBeNull();
    expect(normalizeProductSourceUrl("https://example.com:444/shirt")).toBeNull();
    expect(normalizeProductSourceUrl("not a link")).toBeNull();
    expect(normalizeProductSourceUrl(null)).toBeNull();
    expect(normalizeImportedProduct({...product,sourceUrl:"https://example.com/item?variant=42&token=secret"})?.sourceUrl).toBe("https://example.com/item?variant=42");
  });
  it("preserves safe alternative source provenance without replacing the original link",()=>{
    const result=normalizeImportedProduct({...product,matchedSourceUrl:"https://www.notre-shop.com/products/shoe?utm_source=x"});
    expect(result?.sourceUrl).toBe("https://example.com/product");
    expect(result?.matchedSourceUrl).toBe("https://www.notre-shop.com/products/shoe");
    for(const matchedSourceUrl of ["javascript:alert(1)","https://user:pass@www.notre-shop.com/products/shoe","https://example.com/product"])expect(normalizeImportedProduct({...product,matchedSourceUrl})?.matchedSourceUrl).toBeUndefined();
  });
  it("maps HTTP errors without displaying arbitrary server messages", async () => {
    expect(await readProductImportError({context:new Response('{"error":"rights_not_verified"}',{status:403})})).toBe("rights_not_verified");
    expect(await readProductImportError({context:new Response('{"error":"daily_limit"}',{status:429})})).toBe("daily_limit");
    expect(await readProductImportError({context:new Response("bad gateway",{status:503})})).toBe("import_unavailable");
    expect(await readProductImportError({context:new Response('{"error":"unexpected private string"}',{status:422})})).toBe("import_failed");
    expect(productImportErrorCode("toString")).toBe("import_failed");
    const upstreamError=(body:unknown)=>({context:new Response(JSON.stringify(body),{status:422})});
    expect(await readProductImportError(upstreamError({error:"retailer_unavailable",reason:"access_denied"}))).toBe("retailer_blocked");
    expect(await readProductImportError(upstreamError({error:"retailer_unavailable",reason:"upstream_rate_limited"}))).toBe("retailer_busy");
    expect(await readProductImportError(upstreamError({error:"retailer_unavailable"}))).toBe("retailer_unavailable");
    expect(await readProductImportError(upstreamError({error:"retailer_unavailable",reason:"arbitrary private message"}))).toBe("retailer_unavailable");
    expect(await readProductImportError(upstreamError({error:"rights_not_verified",reason:"access_denied"}))).toBe("rights_not_verified");
    for(const code of ["retailer_blocked","retailer_busy","retailer_unavailable","rights_not_verified","not_a_product","daily_limit"] as const) expect(canSuggestProductFromImportError(code)).toBe(true);
    for(const code of ["authentication_required","private_use_required","invalid_url","import_failed"] as const) expect(canSuggestProductFromImportError(code)).toBe(false);
  });
});

describe("partial import and reimport",()=>{
  it("keeps only bounded photo statuses and validated image dimensions",()=>{
    expect(normalizeImportedProduct({...product,photoStatus:"imported",photoDimensions:{width:1200,height:1800}})).toMatchObject({photoStatus:"imported",photoDimensions:{width:1200,height:1800}});
    expect(normalizeImportedProduct({...product,image:null,photoStatus:"restricted",photoDimensions:{width:1200,height:1800}})).toMatchObject({photoStatus:"restricted",image:null});
    expect(normalizeImportedProduct({...product,image:null,photoStatus:"untrusted secret"})?.photoStatus).toBeUndefined();
    expect(normalizeImportedProduct({...product,image:null,photoStatus:"imported"})?.photoStatus).toBe("quality_rejected");
    expect(normalizeImportedProduct({...product,photoDimensions:{width:40,height:40}})?.photoDimensions).toBeUndefined();
    expect(productPhotoMessage("restricted")).toContain("restricted photo access");
  });
  it("treats a canonical URL as the same product, never a different variant",()=>{
    const url="https://www.example.com/shirt?color=blue&variant=1";
    expect(sameProductSourceUrl(url,"https://example.com/shirt/?variant=1&color=blue")).toBe(true);
    for(const other of ["https://example.com/shirt?color=red&variant=1","https://example.com/shirt?color=blue&variant=2","https://other.example.com/shirt?color=blue&variant=1","https://example.com/trousers?color=blue&variant=1",""])expect(sameProductSourceUrl(url,other)).toBe(false);
  });
  it("preserves missing fields and concurrent manual edits",()=>{
    const before={name:"My shirt",brand:"My brand",category:"Shirts",color:"#123456",extraColors:["#FFFFFF"],pattern:"striped" as const,sourceUrl:"",notes:"keep"};
    const partial={name:"Imported",brand:"",colors:[],sourceUrl:"https://example.com/shirt"};
    expect(mergeImportedGarmentDetails(before,before,partial)).toEqual({...before,name:"Imported",sourceUrl:partial.sourceUrl});
    const changed={...before,name:"My new name",color:"#654321",extraColors:["#000000"],notes:"new notes"};
    const imported={...partial,brand:"Imported brand",colors:["#AABBCC"],pattern:"checked" as const};
    expect(mergeImportedGarmentDetails(before,changed,imported,"Trousers")).toEqual({...changed,brand:"Imported brand",category:"Trousers",pattern:"checked",sourceUrl:partial.sourceUrl});
    expect(mergeImportedGarmentDetails(before,before,imported)).toMatchObject({color:"#AABBCC",extraColors:[],pattern:"checked"});
  });
});

it("rejects a photo whose base64 length fits the limit but whose decoded bytes exceed two megabytes",()=>{
  const oversized={...product,image:{contentType:"image/jpeg",base64:"A".repeat(2666668)},photoStatus:"imported",photoDimensions:{width:1200,height:1800}};
  expect(normalizeImportedProduct(oversized)).toMatchObject({name:"Blue shirt",image:null,photoStatus:"quality_rejected"});
  expect(normalizeImportedProduct(oversized)?.photoDimensions).toBeUndefined();
  expect(normalizeImportedProduct({...oversized,image:{...oversized.image,base64:"A".repeat(2666667)+"="}})?.image).not.toBeNull();
});
