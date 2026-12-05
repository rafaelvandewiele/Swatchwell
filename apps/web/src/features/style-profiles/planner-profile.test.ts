import { describe,expect,it } from "vitest";
import { createEmptyWeeklyPlan,generateWeeklyOutfits,regenerateDayOutfit } from "../weekly-planner/planner";
import { presetInput } from "./profiles";
import type { ClothingItem } from "@swatchwell/shared";
const wardrobe:ClothingItem[]=[
 {id:"shirt",name:"Oxford",category:"shirt",color:"#20334a"},
 {id:"tee",name:"Tee",category:"tshirt",color:"#20334a"},
 {id:"knit",name:"Knit",category:"sweater",color:"#aaa"},
 {id:"pants",name:"Trousers",category:"pants",color:"#ccc"},
 {id:"pants2",name:"Other trousers",category:"pants",color:"#ccc"},
 {id:"shoe",name:"Shoes",category:"shoes",color:"#654321"},
];
const days=createEmptyWeeklyPlan("2026-12-07").days;
describe("profiles in weekly planning",()=>{
 it("uses the same exclusions before generation and preserves complete owned outfits",()=>{
  const profile={...presetInput("sport","Sport"),excluded_item_ids:["shirt"]};
  const result=generateWeeklyOutfits(wardrobe,undefined,days,[],profile);
  expect(result.days.some(d=>d.itemIds?.length)).toBe(true);
  expect(result.days.filter(d=>d.itemIds).every(d=>d.itemIds!.length===4&&d.itemIds!.includes("tee")&&!d.itemIds!.includes("shirt"))).toBe(true);
 });
 it("preserves pinned outfits even when a new profile excludes an item in them",()=>{
  const pinned=days.map((d,i)=>i===0?{...d,pinned:true,itemIds:["shirt","knit","pants","shoe"]}:d);
  const profile={...presetInput("sport","Sport"),excluded_item_ids:["shirt"]};
  const result=generateWeeklyOutfits(wardrobe,undefined,pinned,[],profile);
  expect(result.days[0]).toEqual(pinned[0]);
  expect(result.days.slice(1).every(d=>!d.itemIds?.includes("shirt"))).toBe(true);
 });
 it("accepts a one-day override without mutating saved preferences or other days",()=>{
  const profile={...presetInput("sport","Sport"),excluded_item_ids:["shirt"]};
  const result=regenerateDayOutfit(wardrobe,undefined,days,2,[],profile);
  expect(result.days[2].itemIds).toContain("tee");
  expect(result.days.filter((_,i)=>i!==2)).toEqual(days.filter((_,i)=>i!==2));
  expect(profile.excluded_item_ids).toEqual(["shirt"]);
 });
});
