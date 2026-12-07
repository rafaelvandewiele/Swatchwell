import {readNativeStyleData,type NativeStyleData} from './native-style-data';
import {requireNativePremium} from './native-premium';
import {loadNativeGarmentWear} from './native-wear-history';
import {loadNativeWardrobePhotos} from './wardrobe-photos';
import type {GarmentWearEvent} from '@swatchwell/outfit-engine';
export interface NativeInsightsSnapshot{
  style:NativeStyleData;
  events:GarmentWearEvent[];
  revision:number;
  photos:Record<string,string>;
}
export async function loadNativeInsights(accountId:string,current:()=>boolean):Promise<NativeInsightsSnapshot>{
  const verified=await requireNativePremium(accountId);
  if(!current())throw new Error('Account changed.');
  const [style,history]=await Promise.all([
    verified.client.from('user_style_data').select('wardrobe,saved_outfits,color_profile').eq('user_id',accountId).maybeSingle(),
    loadNativeGarmentWear(verified,accountId,current),
  ]);
  if(style.error)throw style.error;
  if(!current())throw new Error('Account changed.');
  const collection=readNativeStyleData(style.data);
  const photos=await loadNativeWardrobePhotos(accountId,collection.wardrobe.map(garment=>({id:garment.item.id,imageKey:garment.imageKey})));
  await requireNativePremium(accountId);
  if(!current())throw new Error('Account changed.');
  return {style:collection,events:history.rows,revision:history.revision,photos};
}
