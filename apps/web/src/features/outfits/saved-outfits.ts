import type { ColorSeason } from "@swatchwell/color-engine";
import { reconcileFavouriteOutfits, type StoredFavourite } from "@swatchwell/outfit-engine";
import { toGeneratorWardrobe, type WardrobeGarment } from "../wardrobe/wardrobe-adapter";

export type StoredOutfit = StoredFavourite;

export function reconcileSavedOutfits(saved:readonly unknown[],wardrobe:WardrobeGarment[],season?:ColorSeason):StoredOutfit[] {
  return reconcileFavouriteOutfits(saved,toGeneratorWardrobe(wardrobe),season);
}
