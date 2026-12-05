import { deltaE2000, hexToRgb, isValidHex, normalizeHex, rgbToLab, type ColorSeason } from "@swatchwell/color-engine";
import { generateOutfits, isBaseTop, type OutfitRecommendation } from "@swatchwell/outfit-engine";
import { normalizeGarmentPattern, type ClothingItem, type ClothingCategory, type GarmentPattern } from "@swatchwell/shared";
import { CATEGORY_MAP, type WardrobeCategory } from "../wardrobe/wardrobe-adapter";

export const SHOPPING_CATEGORIES: readonly ClothingCategory[]=["shirt","tshirt","polo","sweater","pants","jacket","shoes","accessory"];
export const CATEGORY_LABELS: Record<ClothingCategory,WardrobeCategory>={shirt:"Shirts",tshirt:"T-shirts",polo:"Polo shirts",sweater:"Sweaters",pants:"Trousers",jacket:"Outerwear",shoes:"Shoes",accessory:"Accessories"};
export const MAX_PRICE_CENTS=100000000;
export const MAX_EXTRA_COLORS=5;
export const SHORTLIST_LIMIT=100;
export interface ShoppingItem {
  name:string; category:ClothingCategory; color:string; extraColors:string[];
  pattern:GarmentPattern; brand:string; priceCents:number|null;
}
export interface ShoppingDraft extends Omit<ShoppingItem,"priceCents"> {price:string;}
export interface SavedShoppingItem {id:string; item:ShoppingItem;}
export const initialDraft:ShoppingDraft={name:"",category:"shirt",color:"#20334a",extraColors:[],pattern:"solid",brand:"",price:""};
const object=(value:unknown):Record<string,unknown>|null=>value!==null&&typeof value==="object"?value as Record<string,unknown>:null;
const color=(value:unknown):value is string=>typeof value==="string"&&isValidHex(value);
const category=(value:unknown):value is ClothingCategory=>typeof value==="string"&&SHOPPING_CATEGORIES.includes(value as ClothingCategory);
export function parsePrice(value:string):number|null|undefined{
  const trimmed=value.trim();
  if(!trimmed)return null;
  if(!/^\d{1,7}([.,]\d{1,2})?$/.test(trimmed))return undefined;
  const [whole,fraction=""]=trimmed.replace(",",".").split(".");
  const cents=Number(whole)*100+Number(fraction.padEnd(2,"0"));
  return cents<=MAX_PRICE_CENTS?cents:undefined;
}
export function normalizeShoppingItem(value:unknown):ShoppingItem|null{
  const x=object(value); if(!x)return null;
  const pattern=normalizeGarmentPattern(x.pattern);
  if(typeof x.name!=="string"||!x.name.trim()||x.name.trim().length>70||!category(x.category)||!color(x.color)||!pattern||typeof x.brand!=="string"||x.brand.trim().length>50)return null;
  if(!Array.isArray(x.extraColors)||x.extraColors.length>MAX_EXTRA_COLORS||!x.extraColors.every(color))return null;
  if(x.priceCents!==null&&(typeof x.priceCents!=="number"||!Number.isInteger(x.priceCents)||x.priceCents<0||x.priceCents>MAX_PRICE_CENTS))return null;
  const main=normalizeHex(x.color);
  return {name:x.name.trim(),category:x.category,color:main,extraColors:[...new Set(x.extraColors.map(normalizeHex))].filter(c=>c!==main),pattern,brand:x.brand.trim(),priceCents:x.priceCents as number|null};
}
export function validateDraft(draft:ShoppingDraft):ShoppingItem|null{
  return normalizeShoppingItem({...draft,priceCents:parsePrice(draft.price)});
}
export function toDraft(item:ShoppingItem):ShoppingDraft{
  const {priceCents,...rest}=item;
  return {...rest,price:priceCents===null?"":(priceCents/100).toFixed(2)};
}
export function normalizeOwnedWardrobe(values:unknown[]):ClothingItem[]{
  const result:ClothingItem[]=[];const seen=new Set<string>();
  for(const value of values){
    const x=object(value);
    if(!x||typeof x.id!=="string"||!x.id.trim()||seen.has(x.id)||typeof x.name!=="string"||!x.name.trim()||!color(x.color)||typeof x.category!=="string"||!Object.hasOwn(CATEGORY_MAP,x.category))continue;
    const main=normalizeHex(x.color);
    const extraColors=Array.isArray(x.extraColors)?[...new Set(x.extraColors.filter(color).map(normalizeHex))].filter(c=>c!==main).slice(0,MAX_EXTRA_COLORS):[];
    result.push({id:x.id,name:x.name,category:CATEGORY_MAP[x.category as WardrobeCategory],color:main,extraColors,pattern:normalizeGarmentPattern(x.pattern)});
    seen.add(x.id);
  }
  return result;
}
const distance=(a:string,b:string)=>deltaE2000(rgbToLab(hexToRgb(a)),rgbToLab(hexToRgb(b)));
/** Compare main colour and both directions of the secondary palette. */
function palettesSimilar(a:string[],b:string[]):boolean{
  return a.every(c=>b.some(d=>distance(c,d)<=8))&&b.every(c=>a.some(d=>distance(c,d)<=8));
}
export interface SimilarGarment {garment:ClothingItem; difference:number; samePattern:boolean; samePalette:boolean;}
export interface ShoppingResult {
  candidate:ClothingItem; outfits:OutfitRecommendation[]; similar:SimilarGarment[]; categoryGap:boolean;
  missingBasics:("top"|"pants")[]; ownedCount:number;
}
export function checkShoppingItem(owned:ClothingItem[],item:ShoppingItem,season?:ColorSeason):ShoppingResult{
  const validated=normalizeShoppingItem(item);
  if(!validated)throw new Error("Invalid shopping item");
  const ids=new Set(owned.map(x=>x.id));
  let id="shopping-preview";while(ids.has(id))id+="-new";
  const candidate:ClothingItem={id,name:validated.name,category:validated.category,color:validated.color,extraColors:validated.extraColors,pattern:validated.pattern};
  const sameCategory=owned.filter(x=>x.category===candidate.category);
  const similar=sameCategory.map(garment=>({
    garment,difference:distance(candidate.color,garment.color),
    samePattern:(normalizeGarmentPattern(garment.pattern)??"solid")===validated.pattern,
    samePalette:palettesSimilar([candidate.color,...validated.extraColors],[garment.color,...(garment.extraColors??[])]),
  })).filter(x=>x.difference<=8).sort((a,b)=>Number(b.samePattern&&b.samePalette)-Number(a.samePattern&&a.samePalette)||a.difference-b.difference);
  const combined=[...owned,candidate];
  const missingBasics:ShoppingResult["missingBasics"]=[];
  if(!combined.some(isBaseTop))missingBasics.push("top");
  if(!combined.some(x=>x.category==="pants"))missingBasics.push("pants");
  const results=generateOutfits(combined,{requiredItemId:id,limit:30,season});
  // Prioritise different base combinations, rather than six nearly identical looks.
  const outfits:OutfitRecommendation[]=[];const baseKeys=new Set<string>();
  for(const outfit of results){
    const key=JSON.stringify(outfit.items.filter(x=>isBaseTop(x)||x.category==="pants").map(x=>x.id).sort());
    if(!baseKeys.has(key)){outfits.push(outfit);baseKeys.add(key);}
    if(outfits.length===6)break;
  }
  for(const outfit of results){if(outfits.length===6)break;if(!outfits.includes(outfit))outfits.push(outfit);}
  return {candidate,outfits,similar,categoryGap:sameCategory.length===0,missingBasics,ownedCount:owned.length};
}
export function readShortlistRow(value:unknown,accountId:string):SavedShoppingItem|null{
  const x=object(value);
  if(!x||!accountId||x.user_id!==accountId||typeof x.id!=="string"||!x.id.trim())return null;
  const item=normalizeShoppingItem({name:x.name,category:x.category,color:x.color,extraColors:x.extra_colors,pattern:x.pattern,brand:x.brand,priceCents:x.price_cents});
  return item?{id:x.id,item}:null;
}
export function shortlistValues(item:ShoppingItem){
  const valid=normalizeShoppingItem(item);
  if(!valid)throw new Error("Invalid shopping item");
  return {name:valid.name,category:valid.category,color:valid.color,extra_colors:valid.extraColors,pattern:valid.pattern,brand:valid.brand,price_cents:valid.priceCents};
}
