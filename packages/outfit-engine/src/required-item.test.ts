import { describe, expect, it } from "vitest";
import { generateOutfits, isBaseTop } from "./generator";
import type { ClothingItem, ClothingCategory } from "@swatchwell/shared";
const item=(id:string,category:ClothingCategory,color="#123456"):ClothingItem=>({id,name:id,category,color});
const wardrobe=[item("shirt","shirt"),item("polo","polo"),item("tshirt","tshirt"),item("pants","pants","#aabbcc"),item("shoe","shoes"),item("knit","sweater"),item("coat","jacket"),item("belt","accessory")];
describe("required garment outfit generation",()=>{
  for(const candidate of wardrobe) it("includes the exact required "+candidate.category+" in every outfit",()=>{
    const result=generateOutfits(wardrobe,{requiredItemId:candidate.id});
    expect(result.length).toBeGreaterThan(0);
    for(const outfit of result){
      expect(outfit.items.filter(x=>x.id===candidate.id)).toHaveLength(1);
      expect(outfit.items.filter(isBaseTop)).toHaveLength(1);
      expect(outfit.items.filter(x=>x.category==="pants")).toHaveLength(1);
      expect(outfit.items.filter(x=>x.category==="shoes")).toHaveLength(1);
    }
  });
  it("respects excluded layers, missing IDs and complete-layer constraints",()=>{
    expect(generateOutfits(wardrobe,{requiredItemId:"missing"})).toEqual([]);
    expect(generateOutfits(wardrobe,{requiredItemId:"coat",includeJackets:false})).toEqual([]);
    expect(generateOutfits(wardrobe,{requiredItemId:"belt",requireCompleteLayers:true})).toEqual([]);
    expect(generateOutfits(wardrobe,{requiredItemId:"knit",requireCompleteLayers:true})[0].items).toHaveLength(4);
  });
  it("does not lose a late candidate to unrelated combinations",()=>{
    const trousers=Array.from({length:5100},(_,i)=>item("pants-"+i,"pants"));
    const candidate=item("candidate","pants","#fff");
    const outfits=generateOutfits([wardrobe[0],...trousers,candidate],{requiredItemId:candidate.id});
    expect(outfits).toHaveLength(1);
    expect(outfits[0].items.some(x=>x.id===candidate.id)).toBe(true);
  });
});
