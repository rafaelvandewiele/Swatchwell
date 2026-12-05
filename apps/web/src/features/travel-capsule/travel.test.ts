import {describe,it,expect} from "vitest";
import {inclusiveTripDays,validateTrip,buildTripOutfits,createTravelPlan,reconcilePacking,classifyTravelWeather,getTravelMissingCategories,selectTravelOutfit,addPackingGarment,removePackingGarment,regenerateTravelPlan,refreshTravelDay,sanitizeTravelPlanForWardrobe,isStoredTravelPlan} from "./travel";
import type {ClothingItem} from "@swatchwell/shared";
const wardrobe:ClothingItem[]=[{id:"tee",name:"White T-shirt",category:"tshirt",color:"#fff"},{id:"pants",name:"Navy trousers",category:"pants",color:"#112244"},{id:"shoes",name:"Brown shoes",category:"shoes",color:"#654321"},{id:"knit",name:"Grey sweater",category:"sweater",color:"#777"},{id:"shirt",name:"Blue shirt",category:"shirt",color:"#aaccee"}];
const input={destination:"Paris",startDate:"2026-12-01",endDate:"2026-12-03",tripType:"city" as const,activities:["Sightseeing","Dining"],dressCode:"Smart casual",weather:""};
describe("travel capsule domain",()=>{it("includes both departure and return days",()=>expect(inclusiveTripDays(input.startDate,input.endDate)).toHaveLength(3));it("rejects reversed and malformed dates",()=>expect(validateTrip({...input,endDate:"2026-11-30"})).toBeTruthy());it("rejects impossible calendar dates",()=>expect(inclusiveTripDays("2026-02-31","2026-03-02")).toEqual([]));it("rejects a missing destination",()=>expect(validateTrip({...input,destination:"  "})).toContain("destination"));it("limits trip duration to 31 days",()=>expect(validateTrip({...input,endDate:"2027-02-01"})).toContain("31"));it("creates one itinerary entry per trip day",()=>expect(buildTripOutfits(wardrobe,input)).toHaveLength(3));it("only packs wardrobe item identifiers",()=>{const plan=createTravelPlan(input,wardrobe);expect(plan.entries.every(x=>wardrobe.some(w=>w.id===x.itemId))).toBe(true)});it("keeps packed state for items still in regenerated plan",()=>{const plan=createTravelPlan(input,wardrobe);plan.entries[0].packed=true;const next=reconcilePacking(plan,plan.days);expect(next.entries.find(x=>x.itemId===plan.entries[0].itemId)?.packed).toBe(true)});});

it("favours the shirt for equally harmonious travel looks",()=>{const items:ClothingItem[]=[{id:"a-tee",name:"T-shirt",category:"tshirt",color:"#A9C9E9"},{id:"b-polo",name:"Polo",category:"polo",color:"#A9C9E9"},{id:"z-shirt",name:"Shirt",category:"shirt",color:"#A9C9E9"},{id:"pants",name:"Trousers",category:"pants",color:"#26364A"}];expect(buildTripOutfits(items,{...input,endDate:input.startDate})[0].itemIds).toContain("z-shirt")});

describe("compact travel capsules and manual packing",()=>{
  it("recognises shirts and polos as base tops and classifies explicit temperatures correctly",()=>{
    expect(getTravelMissingCategories(wardrobe.filter(item=>item.category!=="tshirt"))).not.toContain("Shirts, T-shirts or polo shirts");
    expect(getTravelMissingCategories(wardrobe.filter(item=>!["shirt","tshirt","polo"].includes(item.category)))).toContain("Shirts, T-shirts or polo shirts");
    expect(classifyTravelWeather("28°C, sunny")).toBe("warm");
    expect(classifyTravelWeather("12–18°C")).toBe("mild");
    expect(classifyTravelWeather("-3°C")).toBe("cold");
    expect(classifyTravelWeather("86°F")).toBe("warm");
    expect(classifyTravelWeather("koud")).toBe("cold");
    expect(classifyTravelWeather("")).toBe("unknown");
  });
  it("prefers an equally harmonious distinct outfit that reuses packed trousers",()=>{
    const [tee,pants,shoes,,shirt]=wardrobe;
    const alternate={...pants,id:"other-pants"};
    const used={date:input.startDate,activity:"Sightseeing",itemIds:[tee.id,pants.id,shoes.id]};
    const reuse={id:"reuse",items:[shirt,pants,shoes],score:85};
    const morePacking={id:"more",items:[shirt,alternate,shoes],score:85};
    expect(selectTravelOutfit([morePacking,reuse],input,"Sightseeing",[used])?.id).toBe("reuse");
    expect(selectTravelOutfit([morePacking,reuse],input,"Sightseeing",[used],reuse.items.map(item=>item.id))?.id).toBe("more");
  });
  it("prefers warm-weather outfits without unnecessary layers",()=>{
    const [tee,pants,shoes,knit]=wardrobe;
    const layered={id:"layered",items:[tee,pants,shoes,knit],score:85};
    const simple={id:"simple",items:[tee,pants,shoes],score:85};
    expect(selectTravelOutfit([layered,simple],{...input,weather:"28°C"},"Sightseeing",[])?.id).toBe("simple");
    expect(selectTravelOutfit([layered,simple],{...input,weather:"-2°C"},"Sightseeing",[])?.id).toBe("layered");
  });
  it("keeps owned extra pieces separate from day outfits and preserves their packed status",()=>{
    const basic=wardrobe.filter(item=>item.id!=="shirt");
    const plan=createTravelPlan(input,basic);
    const owned=new Set(wardrobe.map(item=>item.id));
    expect(addPackingGarment(plan,"not-owned",owned)).toBe(plan);
    const extra=addPackingGarment(plan,"shirt",owned);
    expect(extra.days).toEqual(plan.days);
    expect(extra.extraItemIds).toEqual(["shirt"]);
    expect(extra.entries.find(entry=>entry.itemId==="shirt")?.packed).toBe(false);
    extra.entries.find(entry=>entry.itemId==="shirt")!.packed=true;
    const refreshed=regenerateTravelPlan(extra,wardrobe);
    expect(refreshed.extraItemIds).toEqual(["shirt"]);
    expect(refreshed.entries.find(entry=>entry.itemId==="shirt")?.packed).toBe(true);
    expect(removePackingGarment(refreshed,"shirt").entries.some(entry=>entry.itemId==="shirt")).toBe(false);
  });
  it("removes stale deleted references when loading, without changing stored timestamps",()=>{
    const plan=createTravelPlan(input,wardrobe);
    const clean=sanitizeTravelPlanForWardrobe(plan,new Set(wardrobe.filter(item=>item.id!=="pants").map(item=>item.id)));
    expect(clean.entries.some(entry=>entry.itemId==="pants")).toBe(false);
    expect(clean.days.every(day=>!day.itemIds.includes("pants"))).toBe(true);
    expect(clean.updatedAt).toBe(plan.updatedAt);
    expect(isStoredTravelPlan(plan)).toBe(true);
    expect(isStoredTravelPlan({...plan,extraItemIds:undefined})).toBe(true);
    expect(isStoredTravelPlan({...plan,days:[{date:"invalid",activity:"Dining",itemIds:[]}]})).toBe(false);
  });
  it("refreshes one day with owned items, keeping the other dates and packing extras",()=>{
    const plan=createTravelPlan(input,wardrobe);
    const extra={...wardrobe[0],id:"manual-extra"};
    const items=[...wardrobe,extra];
    const packed=addPackingGarment(plan,extra.id,new Set(items.map(item=>item.id)));
    const next=refreshTravelDay(packed,0,items);
    expect(next).not.toBeNull();
    expect(next!.days.slice(1)).toEqual(packed.days.slice(1));
    expect(next!.days[0].itemIds.slice().sort()).not.toEqual(packed.days[0].itemIds.slice().sort());
    expect(next!.extraItemIds).toContain(extra.id);
    expect(next!.entries.every(entry=>items.some(item=>item.id===entry.itemId))).toBe(true);
  });
});
