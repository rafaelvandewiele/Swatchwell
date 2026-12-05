import { describe, expect, it } from "vitest";
import { generateOutfits } from "@swatchwell/outfit-engine";
import { toGeneratorWardrobe, type WardrobeGarment } from "../wardrobe/wardrobe-adapter";
import { reconcileSavedOutfits } from "./saved-outfits";

describe("saved layered outfits", () => {
  const wardrobe: WardrobeGarment[] = [
    {id:"shirt",name:"Imported Oxford",category:"Shirts",color:"#A9C9E9",extraColors:["#FFFFFF"],pattern:"striped"},
    {id:"polo",name:"Polo",category:"Polo shirts",color:"#A9C9E9"},
    {id:"tee",name:"T-shirt",category:"T-shirts",color:"#A9C9E9"},
    {id:"sweater",name:"Sweater",category:"Sweaters",color:"#888888"},
    {id:"pants",name:"Trousers",category:"Trousers",color:"#26364A"},
    {id:"shoes",name:"Shoes",category:"Shoes",color:"#684B35"},
  ];
  it("preserves favourites with every eligible base top and recalculates their harmony", () => {
    const saved = generateOutfits(toGeneratorWardrobe(wardrobe),{requireCompleteLayers:true,limit:10}).map(outfit=>({outfit}));
    expect(saved).toHaveLength(3);
    const reconciled = reconcileSavedOutfits(saved,wardrobe);
    expect(reconciled).toEqual(saved);
    expect(reconciled.some(entry=>entry.outfit.items.some(item=>item.id==="shirt"))).toBe(true);
    expect(reconciled.some(entry=>entry.outfit.items.some(item=>item.id==="polo"))).toBe(true);
  });
  it("removes a favourite whose required shirt has been deleted, but preserves the rest", () => {
    const saved = generateOutfits(toGeneratorWardrobe(wardrobe),{requireCompleteLayers:true,limit:10}).map(outfit=>({outfit}));
    expect(reconcileSavedOutfits(saved,wardrobe.filter(item=>item.id!=="shirt"))).toHaveLength(2);
  });
});
