import {normalizeProfileInput,readVersionedStyleProfiles,requireStyleProfileRevision,validateVersionedStyleProfile,type ProfileInput,type StyleProfile} from '@swatchwell/outfit-engine';
import {requireNativePremium} from './native-premium';
import {normalizeNativeWardrobe,type NativeGarment} from './native-style-data';

const profileColumns='id,user_id,name,is_default,preferred_categories,preferred_colours,formality,excluded_item_ids,revision';
export interface NativeProfilesSnapshot {profiles:StyleProfile[];wardrobe:NativeGarment[]}
function ensureCurrent(accountId:string,current:()=>boolean){
  if(!accountId||!current())throw new Error('Account changed.');
}
function requireProfileId(id:string){
  if(typeof id!=='string'||!id.trim())throw new Error('Style profile unavailable.');
}
function readWardrobe(value:unknown,accountId:string):NativeGarment[]{
  if(value===null)return [];
  if(typeof value!=='object'||Array.isArray(value)||!('user_id' in value)||value.user_id!==accountId||
    !('wardrobe' in value)||!Array.isArray(value.wardrobe))throw new Error('Your wardrobe could not be read.');
  return normalizeNativeWardrobe(value.wardrobe);
}

export async function loadNativeProfiles(accountId:string,current:()=>boolean):Promise<NativeProfilesSnapshot>{
  ensureCurrent(accountId,current);
  const {client}=await requireNativePremium(accountId,current);
  ensureCurrent(accountId,current);
  const [profiles,style]=await Promise.all([
    client.from('user_style_profiles').select(profileColumns,{count:'exact'}).eq('user_id',accountId).order('created_at',{ascending:true}),
    client.from('user_style_data').select('user_id,wardrobe').eq('user_id',accountId).maybeSingle(),
  ]);
  ensureCurrent(accountId,current);
  if(profiles.error)throw profiles.error;
  if(style.error)throw style.error;
  const snapshot={profiles:readVersionedStyleProfiles(profiles.data,profiles.count,accountId),wardrobe:readWardrobe(style.data,accountId)};
  await requireNativePremium(accountId,current);
  ensureCurrent(accountId,current);
  return snapshot;
}

/** The account-bound checked transaction validates the captured revision and default identity. */
export async function saveNativeProfile(accountId:string,draft:ProfileInput,original:StyleProfile|null,defaultId:string|null,current:()=>boolean):Promise<StyleProfile>{
  const input=normalizeProfileInput(draft);
  if(!input)throw new Error('Invalid style profile.');
  if(original){requireProfileId(original.id);if(original.user_id!==accountId)throw new Error('Account changed.');}
  const expectedRevision=original?requireStyleProfileRevision(original):null;
  ensureCurrent(accountId,current);
  const {client}=await requireNativePremium(accountId,current);
  ensureCurrent(accountId,current);
  const {data,error}=await client.rpc('save_my_style_profile_checked',{
    p_account_id:accountId,p_id:original?.id??null,p_expected_revision:expectedRevision,p_expected_default_id:defaultId,p_name:input.name,p_is_default:input.is_default,
    p_preferred_categories:input.preferred_categories,p_preferred_colours:input.preferred_colours,
    p_formality:input.formality,p_excluded_item_ids:input.excluded_item_ids,
  }).single();
  ensureCurrent(accountId,current);
  if(error)throw error;
  const saved=validateVersionedStyleProfile(data,accountId,input,original);
  await requireNativePremium(accountId,current);
  ensureCurrent(accountId,current);
  return saved;
}

export async function deleteNativeProfile(accountId:string,original:StyleProfile,current:()=>boolean):Promise<void>{
  requireProfileId(original.id);
  if(original.user_id!==accountId)throw new Error('Account changed.');
  const revision=requireStyleProfileRevision(original);
  ensureCurrent(accountId,current);
  const {client}=await requireNativePremium(accountId,current);
  ensureCurrent(accountId,current);
  const {data,error}=await client.from('user_style_profiles').delete()
    .eq('user_id',accountId).eq('id',original.id).eq('revision',revision).select('id,user_id,revision').single();
  ensureCurrent(accountId,current);
  if(error)throw error;
  if(data?.id!==original.id||data.user_id!==accountId||data.revision!==revision)throw new Error('The deleted style profile could not be confirmed.');
  await requireNativePremium(accountId,current);
  ensureCurrent(accountId,current);
}
