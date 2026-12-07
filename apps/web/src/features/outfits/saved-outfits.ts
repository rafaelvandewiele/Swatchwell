import type { ColorSeason } from "@swatchwell/color-engine";
import { reconcileFavouriteOutfits, type StoredFavourite } from "@swatchwell/outfit-engine";
import { CATEGORY_MAP, toGeneratorWardrobe, type WardrobeGarment } from "../wardrobe/wardrobe-adapter";

export type StoredOutfit = StoredFavourite;

export function reconcileSavedOutfits(saved:readonly unknown[],wardrobe:WardrobeGarment[],season?:ColorSeason):StoredOutfit[] {
  const valid=wardrobe.filter(item=>item&&typeof item.id==="string"&&typeof item.name==="string"&&typeof item.color==="string"&&Object.hasOwn(CATEGORY_MAP,item.category));
  return reconcileFavouriteOutfits(saved,toGeneratorWardrobe(valid),season);
}
