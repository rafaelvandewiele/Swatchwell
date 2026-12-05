import { describe, expect, it } from "vitest";
import { normalizeImportedProduct, readProductImportError, productImportErrorCode } from "./index";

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
  it("maps HTTP errors without displaying arbitrary server messages", async () => {
    expect(await readProductImportError({context:new Response('{"error":"daily_limit"}',{status:429})})).toBe("daily_limit");
    expect(await readProductImportError({context:new Response("bad gateway",{status:503})})).toBe("import_unavailable");
    expect(await readProductImportError({context:new Response('{"error":"unexpected private string"}',{status:422})})).toBe("import_failed");
    expect(productImportErrorCode("toString")).toBe("import_failed");
  });
});
