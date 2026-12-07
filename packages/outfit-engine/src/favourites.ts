import {favouriteId,favouriteItemIds,type ClothingItem} from '@swatchwell/shared';
import type {ColorSeason} from '@swatchwell/color-engine';
import {createOutfitRecommendation,isCompleteLayeredOutfit,type OutfitRecommendation} from './generator';

export interface StoredFavourite {outfit:OutfitRecommendation}

/** Read-only reconciliation. Keep the saved combination's identity and never
 * silently replace a missing garment or write a partial cloud snapshot. */
export function reconcileFavouriteOutfits(saved:readonly unknown[],wardrobe:readonly ClothingItem[],season?:ColorSeason):StoredFavourite[] {
  const available=new Map(wardrobe.map(item=>[item.id,item]));
  const seen=new Set<string>();
  const result:StoredFavourite[]=[];
  for(const entry of saved){
    const id=favouriteId(entry),ids=favouriteItemIds(entry);
    if(!id||!ids||seen.has(id))continue;
    const items=ids.map(itemId=>available.get(itemId));
    if(!items.every((item):item is ClothingItem=>item!==undefined)||!isCompleteLayeredOutfit(items))continue;
    try{
      const outfit=createOutfitRecommendation(items,season);
      if(outfit.id!==id)continue;
      result.push({outfit});
      seen.add(id);
    }catch{ /* Corrupt or incomplete entries stay in cloud for recovery. */ }
  }
  return result;
}
