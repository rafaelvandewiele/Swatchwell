import type {ColorSeason} from '@swatchwell/color-engine';
import type {ClothingItem} from '@swatchwell/shared';
import {filterRecentOutfits,generateOutfits,isBaseTop,outfitSignature,prepareStyleGeneration,resolveProfile,type OutfitRecommendation,type StyleProfile} from '@swatchwell/outfit-engine';
import {verifyNativePremium} from './native-premium';
import {readNativeProfiles} from './native-profile-model';
import {loadNativeRotationData} from './native-rotation-store';
import type {NativeRepeatDays} from './native-rotation-model';
import {loadNativeOutfitWear} from './native-wear-store';
import {isNativeWearDate,localNativeWearDate,type NativeOutfitWear} from './native-wear-model';

export type NativeOutfitPreferences=
  |{status:'free'}
  |{status:'ready';profiles:StyleProfile[];unavailable:Set<string>;repeatDays:NativeRepeatDays;history:NativeOutfitWear[];historyRevision:number}
  |{status:'unavailable'};
export interface NativeOutfitSuggestions {
  outfits:OutfitRecommendation[];
  profile:StyleProfile|null;
  state:'ready'|'preferences-unavailable'|'missing-profile'|'incomplete'|'no-matches'|'recent-repeats';
  availableCount:number;
  recentExcluded:number;
}
export interface NativeOutfitGenerationOptions {candidateDate?:string;includeUnavailable?:boolean}
const profileColumns='id,user_id,name,is_default,preferred_categories,preferred_colours,formality,excluded_item_ids';
function ensureCurrent(accountId:string,current:()=>boolean){
  if(!accountId||!current())throw new Error('Account changed.');
}
function completeRows(value:unknown,count:number|null):unknown[]{
  // A row limit must not silently turn an omitted status into "available" or
  // make an omitted saved profile look deleted.
  if(!Array.isArray(value)||count!==value.length)throw new Error('Outfit preferences could not be completely loaded.');
  return value;
}
/** Ordinary outfits remain available to verified Free accounts. Premium
 * preferences are accepted only while the same account still has access. */
export async function loadNativeOutfitPreferences(accountId:string,current:()=>boolean):Promise<NativeOutfitPreferences>{
  ensureCurrent(accountId,current);
  const verified=await verifyNativePremium(accountId,current);
  ensureCurrent(accountId,current);
  if(!verified.plan.premium)return {status:'free'};
  const {client}=verified;
  const [profilesRead,rotationRead,wearRead]=await Promise.allSettled([
    client.from('user_style_profiles').select(profileColumns,{count:'exact'}).eq('user_id',accountId).order('created_at',{ascending:true}),
    loadNativeRotationData(verified,accountId,current),
    loadNativeOutfitWear(verified,accountId,current),
  ]);
  ensureCurrent(accountId,current);
  const latest=await verifyNativePremium(accountId,current);
  ensureCurrent(accountId,current);
  if(!latest.plan.premium)return {status:'free'};
  if(profilesRead.status==='rejected')throw profilesRead.reason;
  if(rotationRead.status==='rejected')throw rotationRead.reason;
  if(wearRead.status==='rejected')throw wearRead.reason;
  const profiles=profilesRead.value,rotation=rotationRead.value,wear=wearRead.value;
  if(profiles.error)throw profiles.error;
  return {
    status:'ready',
    profiles:readNativeProfiles(completeRows(profiles.data,profiles.count),accountId),
    unavailable:new Set(rotation.statuses.filter(row=>row.status!=='available').map(row=>row.itemId)),
    repeatDays:rotation.repeatDays,history:wear.rows,historyRevision:wear.revision,
  };
}

function hasRequiredLayers(wardrobe:readonly ClothingItem[]):boolean {
  return wardrobe.some(isBaseTop)&&['sweater','pants','shoes'].every(category=>wardrobe.some(item=>item.category===category));
}

/** This changes new recommendations only. Reconcile favourites against the
 * full wardrobe separately, never against these filtered candidates. */
function generateForSelection(
  wardrobe:readonly ClothingItem[],season:ColorSeason|undefined,preferences:NativeOutfitPreferences,selection:string|null,
  options:NativeOutfitGenerationOptions,preview:boolean,
):NativeOutfitSuggestions {
  if(preferences.status==='unavailable'||(preview&&preferences.status!=='ready')){
    return {outfits:[],profile:null,state:'preferences-unavailable',availableCount:0,recentExcluded:0};
  }
  const candidateDate=options.candidateDate??localNativeWearDate();
  if(!isNativeWearDate(candidateDate,candidateDate))throw new Error('A valid outfit generation date is required.');
  const profile=preferences.status==='ready'?resolveProfile(preferences.profiles,selection):null;
  const includeUnavailable=!preview&&options.includeUnavailable===true&&!profile;
  const available=preferences.status==='ready'&&!includeUnavailable?wardrobe.filter(item=>!preferences.unavailable.has(item.id)):[...wardrobe];
  if(preferences.status==='ready'&&selection!==null&&selection!==''&&!profile){
    return {outfits:[],profile:null,state:'missing-profile',availableCount:available.length,recentExcluded:0};
  }
  const prepared=prepareStyleGeneration(available,profile);
  const generated=generateOutfits(prepared.wardrobe,{limit:preferences.status==='ready'?50:10,requireCompleteLayers:true,...prepared.options,...(season?{season}:{})});
  const signatures=preferences.status==='ready'?new Set(filterRecentOutfits(preferences.history,candidateDate,preferences.repeatDays)
    .map(entry=>outfitSignature(entry.item_ids))):new Set<string>();
  const rotated=generated.filter(outfit=>!signatures.has(outfitSignature(outfit.items.map(item=>item.id))));
  const recentExcluded=generated.length-rotated.length;
  const outfits=rotated.slice(0,preview?1:10);
  return {outfits,profile,availableCount:prepared.wardrobe.length,recentExcluded,
    state:outfits.length?'ready':recentExcluded?'recent-repeats':hasRequiredLayers(wardrobe)?'no-matches':'incomplete'};
}

export function buildNativeOutfitSuggestions(
  wardrobe:readonly ClothingItem[],season:ColorSeason|undefined,preferences:NativeOutfitPreferences,selection:string|null,
  options:NativeOutfitGenerationOptions={},
):NativeOutfitSuggestions {
  return generateForSelection(wardrobe,season,preferences,selection,options,false);
}

/** A one-off preview has its own explicit profile choice, always uses available
 * pieces and the same rotation window, and never changes saved/default state. */
export function buildNativeOutfitPreview(
  wardrobe:readonly ClothingItem[],season:ColorSeason|undefined,preferences:NativeOutfitPreferences,selection:string,
  candidateDate=localNativeWearDate(),
):NativeOutfitSuggestions {
  return generateForSelection(wardrobe,season,preferences,selection,{candidateDate},true);
}
