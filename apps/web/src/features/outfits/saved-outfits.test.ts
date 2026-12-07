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
  it("hides a favourite whose required shirt has been deleted, but preserves the rest", () => {
    const saved = generateOutfits(toGeneratorWardrobe(wardrobe),{requireCompleteLayers:true,limit:10}).map(outfit=>({outfit}));
    expect(reconcileSavedOutfits(saved,wardrobe.filter(item=>item.id!=="shirt"))).toHaveLength(2);
    expect(saved).toHaveLength(3);
  });
  it("does not transform a saved outfit when an optional garment disappears",()=>{
    const withJacket:WardrobeGarment[]=[...wardrobe,{id:"jacket",name:"Jacket",category:"Outerwear",color:"#222222"}];
    const saved=generateOutfits(toGeneratorWardrobe(withJacket),{limit:50}).filter(outfit=>outfit.items.some(item=>item.id==="jacket")&&outfit.items.some(item=>item.id==="sweater")).map(outfit=>({outfit}));
    expect(saved.length).toBeGreaterThan(0);
    expect(reconcileSavedOutfits(saved,wardrobe)).toEqual([]);
  });
  it("deduplicates a favourite and tolerates corrupt entries without changing the source",()=>{
    const saved=generateOutfits(toGeneratorWardrobe(wardrobe),{requireCompleteLayers:true,limit:10}).map(outfit=>({outfit}));
    expect(reconcileSavedOutfits([null,saved[0],saved[0],...saved.slice(1)],wardrobe)).toEqual(saved);
  });
});
