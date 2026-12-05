import { generateOutfits } from "@swatchwell/outfit-engine";
import { normalizeImportedProduct } from "@swatchwell/shared";
import { toGeneratorWardrobe } from "./wardrobe-adapter";
import { describe, expect, it } from "vitest";
import { toGeneratorItem } from "./wardrobe-adapter";
describe("wardrobe patterns", () => {
  it("retains a pattern when converting a wardrobe garment", () => {
    expect(toGeneratorItem({ id: "a", name: "Oxford", category: "Shirts", color: "#FFFFFF", pattern: "striped" }).pattern).toBe("striped");
  });
  it("does not label older wardrobe records as solid without evidence", () => {
    expect(toGeneratorItem({ id: "a", name: "Oxford", category: "Shirts", color: "#FFFFFF" }).pattern).toBeUndefined();
  });
});

it("includes a URL-imported shirt in a complete outfit using the real import response and wardrobe adapter", () => {
  const product = normalizeImportedProduct({name:"Striped Oxford shirt",brand:"Example",category:"Shirts",colors:["#A9C9E9","#FFFFFF"],pattern:"striped",sourceUrl:"https://example.com/shirt",image:null})!;
  const imported = {id:"imported",name:product.name,category:"Shirts" as const,color:product.colors[0],extraColors:product.colors.slice(1),pattern:product.pattern,sourceUrl:product.sourceUrl,brand:product.brand};
  const items = toGeneratorWardrobe([imported,{id:"sweater",name:"Sweater",category:"Sweaters",color:"#888888"},{id:"pants",name:"Trousers",category:"Trousers",color:"#26364A"},{id:"shoes",name:"Shoes",category:"Shoes",color:"#684B35"}]);
  const outfits = generateOutfits(items,{requireCompleteLayers:true});
  expect(outfits).toHaveLength(1);
  expect(outfits[0].items.find(item=>item.id==="imported")).toMatchObject({category:"shirt",pattern:"striped",extraColors:["#FFFFFF"]});
});
