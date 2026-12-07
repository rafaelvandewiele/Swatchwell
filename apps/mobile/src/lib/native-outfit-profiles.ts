import type {ColorSeason} from '@swatchwell/color-engine';
import type {ClothingItem} from '@swatchwell/shared';
import {generateOutfits,isBaseTop,prepareStyleGeneration,resolveProfile,type OutfitRecommendation,type StyleProfile} from '@swatchwell/outfit-engine';
import {verifyNativePremium} from './native-premium';
import {readNativeProfiles} from './native-profile-model';

export type NativeOutfitPreferences=
  |{status:'free'}
  |{status:'ready';profiles:StyleProfile[];unavailable:Set<string>}
  |{status:'unavailable'};
export interface NativeOutfitSuggestions {
  outfits:OutfitRecommendation[];
  profile:StyleProfile|null;
  state:'ready'|'preferences-unavailable'|'missing-profile'|'incomplete'|'no-matches';
  availableCount:number;
}
const profileColumns='id,user_id,name,is_default,preferred_categories,preferred_colours,formality,excluded_item_ids';
const statuses=['available','laundry','unavailable','repair'];
function ensureCurrent(accountId:string,current:()=>boolean){
  if(!accountId||!current())throw new Error('Account changed.');
}
function completeRows(value:unknown,count:number|null):unknown[]{
  // A row limit must not silently turn an omitted status into "available" or
  // make an omitted saved profile look deleted.
  if(!Array.isArray(value)||count!==value.length)throw new Error('Outfit preferences could not be completely loaded.');
  return value;
}
function readUnavailable(value:readonly unknown[],accountId:string):Set<string>{
  const unavailable=new Set<string>(),seen=new Set<string>();
  for(const entry of value){
    if(!entry||typeof entry!=='object'||Array.isArray(entry)||!('user_id' in entry)||entry.user_id!==accountId||
      !('item_id' in entry)||typeof entry.item_id!=='string'||!entry.item_id.trim()||seen.has(entry.item_id)||
      !('status' in entry)||typeof entry.status!=='string'||!statuses.includes(entry.status)){
      throw new Error('Garment availability could not be read.');
    }
    seen.add(entry.item_id);
    if(entry.status!=='available')unavailable.add(entry.item_id);
  }
  return unavailable;
}

/** Ordinary outfits remain available to verified Free accounts. Premium
 * preferences are accepted only while the same account still has access. */
export async function loadNativeOutfitPreferences(accountId:string,current:()=>boolean):Promise<NativeOutfitPreferences>{
  ensureCurrent(accountId,current);
  const verified=await verifyNativePremium(accountId);
  ensureCurrent(accountId,current);
  if(!verified.plan.premium)return {status:'free'};
  const {client}=verified;
  const [profiles,availability]=await Promise.all([
    client.from('user_style_profiles').select(profileColumns,{count:'exact'}).eq('user_id',accountId).order('created_at',{ascending:true}),
    client.from('user_garment_statuses').select('user_id,item_id,status',{count:'exact'}).eq('user_id',accountId),
  ]);
  ensureCurrent(accountId,current);
  const latest=await verifyNativePremium(accountId);
  ensureCurrent(accountId,current);
  if(!latest.plan.premium)return {status:'free'};
  if(profiles.error)throw profiles.error;
  if(availability.error)throw availability.error;
  return {
    status:'ready',
    profiles:readNativeProfiles(completeRows(profiles.data,profiles.count),accountId),
    unavailable:readUnavailable(completeRows(availability.data,availability.count),accountId),
  };
}

function hasRequiredLayers(wardrobe:readonly ClothingItem[]):boolean {
  return wardrobe.some(isBaseTop)&&['sweater','pants','shoes'].every(category=>wardrobe.some(item=>item.category===category));
}

/** This changes new recommendations only. Reconcile favourites against the
 * full wardrobe separately, never against these filtered candidates. */
export function buildNativeOutfitSuggestions(
  wardrobe:readonly ClothingItem[],season:ColorSeason|undefined,preferences:NativeOutfitPreferences,selection:string|null,
):NativeOutfitSuggestions {
  if(preferences.status==='unavailable')return {outfits:[],profile:null,state:'preferences-unavailable',availableCount:0};
  const available=preferences.status==='ready'?wardrobe.filter(item=>!preferences.unavailable.has(item.id)):[...wardrobe];
  const profile=preferences.status==='ready'?resolveProfile(preferences.profiles,selection):null;
  if(preferences.status==='ready'&&selection!==null&&selection!==''&&!profile){
    return {outfits:[],profile:null,state:'missing-profile',availableCount:available.length};
  }
  const prepared=prepareStyleGeneration(available,profile);
  const outfits=generateOutfits(prepared.wardrobe,{limit:10,requireCompleteLayers:true,...prepared.options,...(season?{season}:{})});
  return {outfits,profile,availableCount:prepared.wardrobe.length,
    state:outfits.length?'ready':hasRequiredLayers(wardrobe)?'no-matches':'incomplete'};
}
