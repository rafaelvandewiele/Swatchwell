import {requireWebPremiumData} from "../../lib/premium-data";
import {normalizeStoredWardrobe,readCompleteStyleProfiles,sameStyleProfile,validateSavedStyleProfile,normalizeProfileInput,PROFILE_LIMIT,type ProfileInput,type StyleProfile} from "@swatchwell/outfit-engine";
import type {ClothingItem} from "@swatchwell/shared";

const columns="id,user_id,name,is_default,preferred_categories,preferred_colours,formality,excluded_item_ids";
type Client=Awaited<ReturnType<typeof requireWebPremiumData>>["client"];
const always=()=>true;
function ensureCurrent(current:()=>boolean){if(!current())throw new Error("Account changed.");}

async function readProfiles(client:Client,accountId:string,current:()=>boolean){
 ensureCurrent(current);
 const {data,count,error}=await client.from("user_style_profiles").select(columns,{count:"exact"}).eq("user_id",accountId).order("created_at",{ascending:true});
 ensureCurrent(current);
 if(error)throw error;
 return readCompleteStyleProfiles(data,count,accountId);
}
export function defaultStyleProfileId(profiles:readonly StyleProfile[]){return profiles.find(profile=>profile.is_default)?.id??null;}
/** Detect stale drafts observed by a read. The existing database RPC has no
 * compare-and-swap revision, so this is not an atomic concurrent-write lock. */
export function assertProfileBaseline(profiles:readonly StyleProfile[],original:StyleProfile|null,defaultId:string|null,makeDefault:boolean){
 if(original&&!sameStyleProfile(original,profiles.find(row=>row.id===original.id)))throw new Error("Profile changed.");
 if(makeDefault&&defaultStyleProfileId(profiles)!==defaultId)throw new Error("Default profile changed.");
 if(!original&&profiles.length>=PROFILE_LIMIT)throw new Error("Profile limit reached.");
}
export interface WebProfilesSnapshot {profiles:StyleProfile[];wardrobe:ClothingItem[]}
export async function listStyleProfiles(accountId:string,current:()=>boolean=always):Promise<StyleProfile[]>{
 const {client}=await requireWebPremiumData(accountId,current);
 const profiles=await readProfiles(client,accountId,current);
 await requireWebPremiumData(accountId,current);
 ensureCurrent(current);
 return profiles;
}
export async function loadWebProfiles(accountId:string,current:()=>boolean):Promise<WebProfilesSnapshot>{
 const {client}=await requireWebPremiumData(accountId,current);
 ensureCurrent(current);
 const [profiles,style]=await Promise.all([
   readProfiles(client,accountId,current),
   client.from("user_style_data").select("user_id,wardrobe").eq("user_id",accountId).maybeSingle(),
 ]);
 ensureCurrent(current);
 if(style.error)throw style.error;
 const row=style.data;
 if(row!==null&&(!row||row.user_id!==accountId||!Array.isArray(row.wardrobe)))throw new Error("Wardrobe unavailable.");
 const wardrobe=normalizeStoredWardrobe(row?.wardrobe??[]).map(garment=>garment.item);
 await requireWebPremiumData(accountId,current);
 ensureCurrent(current);
 return {profiles,wardrobe};
}
export async function saveStyleProfile(accountId:string,draft:ProfileInput,original:StyleProfile|null,defaultId:string|null,current:()=>boolean):Promise<StyleProfile>{
 const value=normalizeProfileInput(draft);
 if(!value)throw new Error("Invalid profile.");
 if(original&&(original.user_id!==accountId||!sameStyleProfile(original,original)))throw new Error("Account changed.");
 const {client}=await requireWebPremiumData(accountId,current);
 const profiles=await readProfiles(client,accountId,current);
 assertProfileBaseline(profiles,original,defaultId,value.is_default);
 ensureCurrent(current);
 const {data,error}=await client.rpc("save_my_style_profile",{
   p_account_id:accountId,p_id:original?.id??null,p_name:value.name,p_is_default:value.is_default,p_preferred_categories:value.preferred_categories,
   p_preferred_colours:value.preferred_colours,p_formality:value.formality,p_excluded_item_ids:value.excluded_item_ids,
 }).single();
 ensureCurrent(current);
 if(error)throw error;
 const saved=validateSavedStyleProfile(data,accountId,value,original?.id??null);
 await requireWebPremiumData(accountId,current);
 ensureCurrent(current);
 return saved;
}
export async function deleteStyleProfile(accountId:string,original:StyleProfile,current:()=>boolean):Promise<void>{
 if(!original||original.user_id!==accountId||!sameStyleProfile(original,original))throw new Error("Account changed.");
 const {client}=await requireWebPremiumData(accountId,current);
 const profiles=await readProfiles(client,accountId,current);
 if(!sameStyleProfile(original,profiles.find(row=>row.id===original.id)))throw new Error("Profile changed.");
 ensureCurrent(current);
 const {data,error}=await client.from("user_style_profiles").delete().eq("user_id",accountId).eq("id",original.id).select("id,user_id").single();
 ensureCurrent(current);
 if(error||data?.id!==original.id||data.user_id!==accountId)throw error??new Error("Profile was not deleted.");
 await requireWebPremiumData(accountId,current);
 ensureCurrent(current);
}
