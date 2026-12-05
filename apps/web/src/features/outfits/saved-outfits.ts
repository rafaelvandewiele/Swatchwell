import type { ColorSeason } from "@swatchwell/color-engine";
import { createOutfitRecommendation, isCompleteLayeredOutfit, type OutfitRecommendation } from "@swatchwell/outfit-engine";
import { toGeneratorWardrobe, type WardrobeGarment } from "../wardrobe/wardrobe-adapter";

export interface StoredOutfit {
  outfit: OutfitRecommendation;
}

// Reconcile against owned garments, not the current availability filter.
// A shirt/polo is a valid base top, and laundry does not delete a favourite.
export function reconcileSavedOutfits(
  saved: StoredOutfit[],
  wardrobe: WardrobeGarment[],
  season?: ColorSeason,
): StoredOutfit[] {
  const availableItems = new Map(toGeneratorWardrobe(wardrobe).map(item => [item.id,item]));
  return saved.flatMap(({outfit}) => {
    const items = outfit.items.map(item => availableItems.get(item.id))
      .filter((item): item is NonNullable<typeof item> => item !== undefined);
    if (!isCompleteLayeredOutfit(items)) return [];
    return [{outfit: createOutfitRecommendation(items, season)}];
  });
}
