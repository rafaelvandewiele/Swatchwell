import {readNativeStyleData,type NativeStyleData} from './native-style-data';
import {requireNativePremium} from './native-premium';
import {loadNativeGarmentWear,readNativeWearRevision} from './native-wear-history';
import {loadNativePremiumPhotos} from './native-premium-data';
import type {GarmentWearEvent} from '@swatchwell/outfit-engine';
export interface NativeInsightsSnapshot{
  style:NativeStyleData;
  events:GarmentWearEvent[];
  revision:number;
  photos:Record<string,string>;
}
export async function loadNativeInsights(accountId:string,current:()=>boolean):Promise<NativeInsightsSnapshot>{
  const verified=await requireNativePremium(accountId,current);
  if(!current())throw new Error('Account changed.');
  const [style,history]=await Promise.all([
    verified.client.from('user_style_data').select('user_id,wardrobe,saved_outfits,color_profile').eq('user_id',accountId).maybeSingle(),
    loadNativeGarmentWear(verified,accountId,current),
  ]);
  if(style.error)throw style.error;
  if(!current())throw new Error('Account changed.');
  if(style.data!==null&&style.data?.user_id!==accountId)throw new Error('Wardrobe unavailable.');
  const collection=readNativeStyleData(style.data);
  const photos=await loadNativePremiumPhotos(verified.client,accountId,collection.wardrobe.map(garment=>({id:garment.item.id,imageKey:garment.imageKey})),current);
  const latest=await requireNativePremium(accountId,current);
  if(await readNativeWearRevision(latest,accountId,current)!==history.revision)throw new Error('Wear history changed. Reload the complete history.');
  if(!current())throw new Error('Account changed.');
  return {style:collection,events:history.rows,revision:history.revision,photos};
}
