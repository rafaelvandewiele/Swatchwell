import type { ClothingItem } from "@swatchwell/shared";
import { generateOutfits, generateOutfitPools, getOutfitRankingScore, isBaseTop } from "./generator";
import type { ColorSeason } from "@swatchwell/color-engine";

export type TripType = "city" | "business" | "relaxing" | "outdoor";
export interface TripInput { destination:string; startDate:string; endDate:string; tripType:TripType; activities:string[]; dressCode:string; weather:string; }
export interface PackingEntry { itemId:string; packed:boolean; }
export interface TripDay { date:string; activity:string; itemIds:string[]; }
export interface ManualEssential { id:string; name:string; packed:boolean; }
export interface TravelPlan { id:string; input:TripInput; entries:PackingEntry[]; days:TripDay[]; essentials:ManualEssential[]; extraItemIds?:string[]; createdAt:string; updatedAt:string; }

export function inclusiveTripDays(start:string,end:string):string[] {
 if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||!/^\d{4}-\d{2}-\d{2}$/.test(end))return [];
 const [sy,sm,sd]=start.split("-").map(Number);const [ey,em,ed]=end.split("-").map(Number);
 const a=new Date(sy,sm-1,sd,12),b=new Date(ey,em-1,ed,12);
 if(a.getFullYear()!==sy||a.getMonth()!==sm-1||a.getDate()!==sd||b.getFullYear()!==ey||b.getMonth()!==em-1||b.getDate()!==ed||!Number.isFinite(a.getTime())||!Number.isFinite(b.getTime())||b<a)return [];
 const result:string[]=[];const d=new Date(a);
 while(d<=b&&result.length<=31){result.push(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`);d.setDate(d.getDate()+1);}
 return result;
}
export function validateTrip(input:TripInput):string|null {
 if(!input.destination.trim())return "Enter a destination.";
 const days=inclusiveTripDays(input.startDate,input.endDate);
 if(!days.length)return "Choose a valid departure and return date.";
 if(days.length>31)return "Trips can be planned for up to 31 days.";
 return null;
}

export function getTravelMissingCategories(wardrobe: readonly ClothingItem[]): string[] {
  return [
    ...(!wardrobe.some(isBaseTop) ? ["Shirts, T-shirts or polo shirts"] : []),
    ...([["pants","Trousers"],["shoes","Shoes"],["sweater","Sweaters"],["jacket","Outerwear"]] as const)
      .filter(([category]) => !wardrobe.some(item => item.category === category))
      .map(([,label]) => label),
  ];
}

export type TravelWeather = "cold" | "mild" | "warm" | "unknown";
export function classifyTravelWeather(value: string): TravelWeather {
  const text = value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/ß/g, "ss").replace(/−/g, "-");
  // Read an explicit range first, including units on either or both endpoints.
  // The numeric boundary prevents a fragment of a malformed reading from
  // becoming a plausible temperature. Keep the existing Celsius thresholds.
  const range = text.match(/(?:^|[^\d.,+\-])([+-]?\d{1,3}(?:[.,]\d+)?)\s*(?:°\s*([cf])?\s*)?(?:[–—-]|\b(?:to|tot|a|bis)\b)\s*([+-]?\d{1,3}(?:[.,]\d+)?)\s*°\s*([cf])?(?![a-z0-9])/);
  const single = range ? null : text.match(/(?:^|[^\d.,+\-])([+-]?\d{1,3}(?:[.,]\d+)?)\s*°\s*([cf])?(?![a-z0-9])/);
  if (range || single) {
    if (range?.[2] && range[4] && range[2] !== range[4]) return "unknown";
    const unit = range ? range[4] ?? range[2] : single?.[2];
    const readings = range ? [range[1], range[3]] : [single![1]];
    const celsius = readings.map(reading => {
      const number = Number(reading.replace(",", "."));
      return unit === "f" ? (number - 32) * 5 / 9 : number;
    });
    if (!celsius.every(number => number >= -60 && number <= 65)) return "unknown";
    const average = celsius.reduce((sum, number) => sum + number, 0) / celsius.length;
    return average <= 10 ? "cold" : average >= 25 ? "warm" : "mild";
  }
  const conditions: TravelWeather[] = [];
  if (/\b(cold|snow|winter|freezing|koud|sneeuw|ijzig|froid|neige|hiver|gele|kalt|schnee|frostig)\b/.test(text)) conditions.push("cold");
  if (/\b(warm|hot|summer|zomer|heet|hitte|chaud|ete|canicule|heiss|sommer|hitze)\b/.test(text)) conditions.push("warm");
  if (/\b(mild|moderate|gematigd|zacht|doux|tempere|gemassigt)\b/.test(text)) conditions.push("mild");
  return conditions.length === 1 ? conditions[0] : "unknown";
}

type TravelCandidate = { id: string; items: ClothingItem[]; score: number };
const signature = (ids: readonly string[]) => JSON.stringify([...new Set(ids)].sort());
function contextFit(outfit: TravelCandidate, input: TripInput, activity: string, weather: TravelWeather): number {
  const names = outfit.items.map(item => item.name.toLowerCase()).join(" ");
  const categories = new Set(outfit.items.map(item => item.category));
  let context = 0;
  if (activity === "Business meetings" || input.tripType === "business") {
    context += categories.has("shirt") || categories.has("polo") ? 3 : 0;
    context += /suit|blazer|formal|tailored|loafer|derby|oxford/.test(names) ? 4 : 0;
  }
  if (activity === "Hiking" || input.tripType === "outdoor") {
    context += /hiking|trail|outdoor|walking|boot|sneaker/.test(names) ? 4 : 0;
    context -= /formal|loafer|derby/.test(names) ? 3 : 0;
  }
  if (activity === "Beach" || input.tripType === "relaxing") {
    context += /linen|short|light|cotton|sandal/.test(names) ? 2 : 0;
    context -= /wool|heavy|coat/.test(names) ? 3 : 0;
  }
  if (input.dressCode === "Formal") context += /shirt|blazer|trouser|loafer|derby|oxford/.test(names) ? 4 : -2;
  const layers = Number(categories.has("sweater")) + Number(categories.has("jacket"));
  if (weather === "cold") context += layers * 5;
  if (weather === "warm") context -= layers * 5;
  return context;
}

/** Prefer a compact packing list rather than introducing a new item every day.
 * A distinct compatible look is preferred, but sensible reuse is allowed.
 * The same context, seasonal and shirt-ranking rules apply to refreshing a day.
 */
export function selectTravelOutfit(candidates: readonly TravelCandidate[], input: TripInput, activity: string, otherDays: readonly TripDay[], excluded?: readonly string[]): TravelCandidate | undefined {
  const weather = classifyTravelWeather(input.weather);
  const packed = new Set(otherDays.flatMap(day => day.itemIds));
  const signatures = otherDays.filter(day => day.itemIds.length).map(day => signature(day.itemIds));
  const excludedSignature = excluded ? signature(excluded) : null;
  const ranked = candidates
    .filter(outfit => signature(outfit.items.map(item => item.id)) !== excludedSignature)
    .map(outfit => {
      const key = signature(outfit.items.map(item => item.id));
      const repeats = signatures.filter(value => value === key).length;
      const newPieces = packed.size ? outfit.items.filter(item => !packed.has(item.id)).length : 0;
      return {outfit, repeats, score: getOutfitRankingScore(outfit) + contextFit(outfit,input,activity,weather) - newPieces * 5 - repeats * 9};
    })
    .sort((a,b) => b.score - a.score || a.repeats - b.repeats || a.outfit.id.localeCompare(b.outfit.id));
  const best = ranked[0];
  const distinct = ranked.find(entry => entry.repeats === 0);
  return distinct && best && distinct.score >= best.score - 5 ? distinct.outfit : best?.outfit;
}

export function buildTripOutfits(wardrobe: ClothingItem[], input: TripInput, season?: ColorSeason): TripDay[] {
  if (validateTrip(input)) return [];
  const dates = inclusiveTripDays(input.startDate,input.endDate);
  const activities = dates.map((_, index) => input.activities[index % Math.max(1,input.activities.length)] ?? input.tripType);
  // Only these three activities currently add special ranking rules. All
  // others share a neutral activity context (trip type and weather still apply).
  const contextKey = (activity: string) => ["Business meetings", "Hiking", "Beach"].includes(activity) ? activity : "";
  const contexts = [...new Set(activities.map(contextKey))];
  const weather = classifyTravelWeather(input.weather);
  const pools = generateOutfitPools(wardrobe, {limit:50,coverLayerCombinations:true,...(season ? {season} : {})},
    contexts.map(activity => outfit => contextFit(outfit,input,activity,weather)));
  const days: TripDay[] = [];
  for (const [index,date] of dates.entries()) {
    const activity = activities[index];
    const pool = pools[contexts.indexOf(contextKey(activity))];
    const selected = selectTravelOutfit(pool,input,activity,days);
    days.push({date,activity,itemIds:selected?.items.map(item => item.id) ?? []});
  }
  return days;
}

/** Native callers inject their platform's secure UUID factory; existing web
 * callers keep the browser Crypto implementation without an API change. */
export function createTravelPlan(input: TripInput, wardrobe: ClothingItem[], season?: ColorSeason, createId: () => string = () => crypto.randomUUID()): TravelPlan {
  const invalid = validateTrip(input);
  if (invalid) throw new Error(invalid);
  const days = buildTripOutfits(wardrobe,input,season);
  const now = new Date().toISOString();
  return {id:createId(),input,days,entries:[...new Set(days.flatMap(day=>day.itemIds))].map(itemId=>({itemId,packed:false})),essentials:[],extraItemIds:[],createdAt:now,updatedAt:now};
}

export function reconcilePacking(plan: TravelPlan, days: TripDay[]): TravelPlan {
  const extraItemIds = [...new Set(plan.extraItemIds ?? [])];
  const ids = [...new Set([...days.flatMap(day => day.itemIds), ...extraItemIds])];
  const previous = new Map(plan.entries.map(entry => [entry.itemId,entry.packed]));
  return {...plan,days,extraItemIds,entries:ids.map(itemId=>({itemId,packed:previous.get(itemId)??false})),updatedAt:new Date().toISOString()};
}

export function addPackingGarment(plan: TravelPlan, itemId: string, ownedIds: ReadonlySet<string>): TravelPlan {
  if (!ownedIds.has(itemId) || plan.entries.some(entry => entry.itemId === itemId)) return plan;
  // A manually packed extra is not a second base top in the first day's outfit.
  return reconcilePacking({...plan,extraItemIds:[...(plan.extraItemIds ?? []),itemId]},plan.days);
}

export function removePackingGarment(plan: TravelPlan, itemId: string): TravelPlan {
  const days = plan.days.map(day => ({...day,itemIds:day.itemIds.filter(id=>id!==itemId)}));
  return reconcilePacking({...plan,extraItemIds:(plan.extraItemIds??[]).filter(id=>id!==itemId)},days);
}

export function sanitizeTravelPlanForWardrobe(plan: TravelPlan, ownedIds: ReadonlySet<string>): TravelPlan {
  const days = plan.days.map(day=>({...day,itemIds:[...new Set(day.itemIds.filter(id=>ownedIds.has(id)))]}));
  const extras = (plan.extraItemIds??[]).filter(id=>ownedIds.has(id));
  // Do not change timestamps or write back automatically on read.
  return {...reconcilePacking({...plan,extraItemIds:extras},days),updatedAt:plan.updatedAt};
}

export function regenerateTravelPlan(plan: TravelPlan, wardrobe: ClothingItem[], season?: ColorSeason): TravelPlan {
  const owned = new Set(wardrobe.map(item=>item.id));
  const clean = sanitizeTravelPlanForWardrobe(plan,owned);
  return reconcilePacking(clean,buildTripOutfits(wardrobe,plan.input,season));
}

export function refreshTravelDay(plan: TravelPlan, index: number, wardrobe: ClothingItem[], season?: ColorSeason): TravelPlan | null {
  const current = plan.days[index];
  if (!current) return null;
  const weather = classifyTravelWeather(plan.input.weather);
  const owned = new Set(wardrobe.map(item=>item.id));
  const clean = sanitizeTravelPlanForWardrobe(plan,owned);
  const pool = generateOutfits(wardrobe,{limit:50,coverLayerCombinations:true,...(season ? {season} : {}),
    rankingBonus: outfit => contextFit(outfit,plan.input,current.activity,weather)});
  const candidate = selectTravelOutfit(pool,plan.input,current.activity,clean.days.filter((_,i)=>i!==index),clean.days[index].itemIds);
  if (!candidate) return null;
  return reconcilePacking(clean,clean.days.map((day,i)=>i===index?{...day,itemIds:candidate.items.map(item=>item.id)}:day));
}

const object = (value: unknown): value is Record<string,unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const strings = (value: unknown): value is string[] => Array.isArray(value) && value.every(item=>typeof item === "string");
export function isStoredTravelPlan(value: unknown): value is TravelPlan {
  if (!object(value) || typeof value.id !== "string" || !value.id || !object(value.input) || typeof value.createdAt !== "string" || typeof value.updatedAt !== "string") return false;
  const input = value.input;
  if (typeof input.destination !== "string" || typeof input.startDate !== "string" || typeof input.endDate !== "string" ||
      !["city","business","relaxing","outdoor"].includes(String(input.tripType)) || !strings(input.activities) ||
      typeof input.dressCode !== "string" || typeof input.weather !== "string") return false;
  if (validateTrip(input as unknown as TripInput)) return false;
  const dates = inclusiveTripDays(input.startDate,input.endDate);
  if (!Array.isArray(value.days) || value.days.length !== dates.length ||
      !value.days.every((day,i)=>object(day) && day.date === dates[i] && typeof day.activity === "string" && strings(day.itemIds))) return false;
  if (!Array.isArray(value.entries) || !value.entries.every(entry=>object(entry)&&typeof entry.itemId==="string"&&typeof entry.packed==="boolean")) return false;
  if (!Array.isArray(value.essentials) || !value.essentials.every(entry=>object(entry)&&typeof entry.id==="string"&&typeof entry.name==="string"&&typeof entry.packed==="boolean")) return false;
  return value.extraItemIds === undefined || strings(value.extraItemIds);
}
