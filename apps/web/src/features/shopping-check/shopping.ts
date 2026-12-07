import { isValidHex, normalizeHex } from "@swatchwell/color-engine";
import { MAX_EXTRA_COLORS } from "@swatchwell/outfit-engine";
import { normalizeGarmentPattern, type ClothingItem, type ClothingCategory } from "@swatchwell/shared";
import { CATEGORY_MAP, type WardrobeCategory } from "../wardrobe/wardrobe-adapter";

// Keep existing web imports stable while native and web use one shopping engine.
export { SHOPPING_CATEGORIES, MAX_PRICE_CENTS, MAX_EXTRA_COLORS, SHORTLIST_LIMIT, initialDraft, parsePrice, normalizeShoppingItem, validateDraft, toDraft, checkShoppingItem, readShortlistRow, shortlistValues,
  type ShoppingItem, type ShoppingDraft, type SavedShoppingItem, type SimilarGarment, type ShoppingResult } from "@swatchwell/outfit-engine";

export const CATEGORY_LABELS: Record<ClothingCategory,WardrobeCategory>={shirt:"Shirts",tshirt:"T-shirts",polo:"Polo shirts",sweater:"Sweaters",pants:"Trousers",jacket:"Outerwear",shoes:"Shoes",accessory:"Accessories"};
const object=(value:unknown):Record<string,unknown>|null=>value!==null&&typeof value==="object"?value as Record<string,unknown>:null;
const color=(value:unknown):value is string=>typeof value==="string"&&isValidHex(value);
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
