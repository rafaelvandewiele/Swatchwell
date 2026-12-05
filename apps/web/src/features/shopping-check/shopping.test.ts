import { describe, expect, it } from "vitest";
import { checkShoppingItem, initialDraft, normalizeOwnedWardrobe, parsePrice, readShortlistRow, shortlistValues, validateDraft } from "./shopping";
const item=validateDraft({...initialDraft,name:"New shirt",color:"#20334a",price:"29,95"})!;
const wardrobe=normalizeOwnedWardrobe([
  {id:"old",name:"Navy shirt",category:"Shirts",color:"#20334a"},
  {id:"polo",name:"Navy polo",category:"Polo shirts",color:"#20334a"},
  {id:"shopping-preview",name:"Beige trousers",category:"Trousers",color:"#ccbbaa"},
  {id:"shoes",name:"Brown loafers",category:"Shoes",color:"#63472d"},
  {id:"striped",name:"Striped shirt",category:"Shirts",color:"#20334a",pattern:"striped",extraColors:["#fff"]},
  {id:"bad",name:"Invalid",category:"constructor",color:"#fff"},
  {id:"bad2",name:"Invalid",category:"Shirts",color:"red"},
  {id:"old",name:"Duplicate ID",category:"Shirts",color:"#333"},
]);
describe("smart shopping check",()=>{
  it("parses optional euro prices without floating-point rounding",()=>{
    expect(parsePrice("29,95")).toBe(2995);expect(parsePrice("0")).toBe(0);
    expect(parsePrice("")).toBeNull();expect(parsePrice("1e3")).toBeUndefined();
    expect(parsePrice("-2")).toBeUndefined();expect(parsePrice("3.141")).toBeUndefined();
    expect(validateDraft({...initialDraft,name:" ",price:"20"})).toBeNull();
    expect(validateDraft({...initialDraft,name:"Shirt",price:"bad"})).toBeNull();
    expect(validateDraft({...initialDraft,name:"Shirt",extraColors:["#fff","#ffffff"]})?.extraColors).toEqual(["#ffffff"]);
  });
  it("uses only valid unique owned garments and the exact proposed item",()=>{
    expect(wardrobe).toHaveLength(5);
    const result=checkShoppingItem(wardrobe,item);
    expect(result.candidate.id).not.toBe("shopping-preview");
    expect(result.outfits.length).toBeGreaterThan(0);
    for(const outfit of result.outfits){
      expect(outfit.items.filter(x=>x.id===result.candidate.id)).toHaveLength(1);
      expect(outfit.items.filter(x=>x.id!==result.candidate.id).every(x=>wardrobe.some(y=>y.id===x.id))).toBe(true);
    }
    expect(wardrobe).toHaveLength(5);
  });
  it("distinguishes similar colours from matching patterns, and excludes other categories",()=>{
    const result=checkShoppingItem(wardrobe,item);
    expect(result.categoryGap).toBe(false);
    expect(result.similar.map(x=>x.garment.id)).toEqual(["old","striped"]);
    expect(result.similar[0].samePattern&&result.similar[0].samePalette).toBe(true);
    expect(result.similar[1].samePattern).toBe(false);
    expect(result.similar[1].samePalette).toBe(false);
  });
  it("reports missing basics instead of inventing garments",()=>{
    const result=checkShoppingItem([],item);
    expect(result.outfits).toEqual([]);expect(result.missingBasics).toEqual(["pants"]);
    expect(result.categoryGap).toBe(true);
    expect(checkShoppingItem(wardrobe,{...item,category:"jacket"}).categoryGap).toBe(true);
  });
  it("round-trips saved metadata and rejects invalid or foreign account rows",()=>{
    const row={...shortlistValues(item),id:"saved",user_id:"account-a"};
    expect(readShortlistRow(row,"account-a")).toEqual({id:"saved",item});
    expect(readShortlistRow(row,"account-b")).toBeNull();
    expect(readShortlistRow({...row,price_cents:-1},"account-a")).toBeNull();
    expect(readShortlistRow({...row,extra_colors:["red"]},"account-a")).toBeNull();
  });
});
