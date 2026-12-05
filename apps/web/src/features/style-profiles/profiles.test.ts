import { describe,expect,it } from "vitest";
import { generateOutfits, isCompleteLayeredOutfit } from "@swatchwell/outfit-engine";
import type { ClothingItem } from "@swatchwell/shared";
import { normalizeProfileInput,normalizeProfileRow,presetInput,prepareStyleGeneration,profileMatch,resolveProfile } from "./profiles";
const shirt:ClothingItem={id:"shirt",name:"Shirt",category:"shirt",color:"#20334a"};
const tee:ClothingItem={...shirt,id:"tee",name:"Tee",category:"tshirt"};
const knit:ClothingItem={id:"knit",name:"Knit",category:"sweater",color:"#aaa"};
const pants:ClothingItem={id:"pants",name:"Pants",category:"pants",color:"#ccc"};
const shoes:ClothingItem={id:"shoes",name:"Shoes",category:"shoes",color:"#654321"};
const wardrobe=[shirt,tee,knit,pants,shoes];
const formal=presetInput("formal","Formal",true);
describe("style profile preferences",()=>{
 it("validates fields and rejects invalid or foreign rows",()=>{
  expect(normalizeProfileInput({...formal,name:"  Formal  "})?.name).toBe("Formal");
  expect(normalizeProfileInput({...formal,preferred_colours:["#fff","#ffffff"]})?.preferred_colours).toEqual(["#ffffff"]);
  for(const patch of [{name:" "},{formality:"unknown"},{preferred_categories:["constructor"]},{preferred_colours:["red"]},{excluded_item_ids:[null]}])
   expect(normalizeProfileInput({...formal,...patch})).toBeNull();
  const row={...formal,id:"p",user_id:"a"};
  expect(normalizeProfileRow(row,"a")).toEqual(row);
  expect(normalizeProfileRow(row,"b")).toBeNull();
 });
 it("keeps default and temporary selection independent",()=>{
  const a={...formal,id:"a",user_id:"owner"},b={...presetInput("sport","Sport"),id:"b",user_id:"owner"};
  expect(resolveProfile([a,b],null)).toBe(a);
  expect(resolveProfile([a,b],"b")).toBe(b);
  expect(resolveProfile([a,b],"")).toBeNull();
  expect(resolveProfile([a,b],"deleted")).toBeNull();
  expect(a.is_default).toBe(true);
 });
 it("preserves the unprofiled generator exactly",()=>{
  const prepared=prepareStyleGeneration(wardrobe,null);
  expect(prepared.wardrobe).toBe(wardrobe);
  expect(generateOutfits(prepared.wardrobe,prepared.options)).toEqual(generateOutfits(wardrobe));
 });
 it("reorders equal-harmony outfits by formal or sport preferences, without changing their scores",()=>{
  const opts={requireCompleteLayers:true};
  const baseline=generateOutfits(wardrobe,opts);
  for(const [preset,expected] of [["formal","shirt"],["sport","tee"]] as const){
   const prepared=prepareStyleGeneration(wardrobe,presetInput(preset,preset));
   const outfits=generateOutfits(prepared.wardrobe,{...opts,...prepared.options});
   expect(outfits[0].items.some(x=>x.id===expected)).toBe(true);
   for(const outfit of outfits)expect(outfit.score).toBe(baseline.find(x=>x.id===outfit.id)?.score);
  }
 });
 it("matches extra colours perceptually and excludes items before the cap",()=>{
  const profile={...formal,preferred_colours:["#ffffff"],excluded_item_ids:["shirt"]};
  expect(profileMatch([{...tee,extraColors:["#fdfdfd"]}],profile).colours).toBe(1);
  const prepared=prepareStyleGeneration(wardrobe,profile);
  const outfits=generateOutfits(prepared.wardrobe,{requireCompleteLayers:true,...prepared.options});
  expect(outfits.length).toBeGreaterThan(0);
  expect(outfits.every(x=>isCompleteLayeredOutfit(x.items)&&!x.items.some(y=>y.id==="shirt"))).toBe(true);
  expect(generateOutfits(prepareStyleGeneration(wardrobe,{...profile,excluded_item_ids:["knit"]}).wardrobe,{requireCompleteLayers:true})).toEqual([]);
 });
 it("considers a preferred late trouser even when the candidate search is bounded",()=>{
  const many=Array.from({length:5100},(_,i)=>({...pants,id:"p-"+i,color:"#ccc"}));
  const preferred={...pants,id:"last",color:"#20334a"};
  const prepared=prepareStyleGeneration([shirt,knit,shoes,...many,preferred],{...formal,preferred_colours:["#20334a"]});
  expect(prepared.wardrobe.filter(x=>x.category==="pants")[0].id).toBe("last");
 });
});
