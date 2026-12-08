import type { ClothingItem, ClothingCategory } from "@swatchwell/shared";
import { deltaE2000, hexToRgb, isValidHex, normalizeHex, rgbToLab } from "@swatchwell/color-engine";
import type { OutfitGeneratorOptions, OutfitRecommendation } from "./generator";

export const PROFILE_CATEGORIES = ["shirt","tshirt","polo","sweater","pants","jacket","shoes","accessory"] as const satisfies readonly ClothingCategory[];
export const PROFILE_FORMALITIES = ["relaxed","casual","smart","formal","sport"] as const;
export type Formality = typeof PROFILE_FORMALITIES[number];
export const PRESETS = ["everyday","school","smart","formal","sport"] as const;
export type Preset = typeof PRESETS[number];
export const PROFILE_LIMIT = 30;
export const PROFILE_COLOUR_LIMIT = 8;
export const PROFILE_EXCLUSION_LIMIT = 250;

export interface ProfileInput {
  name: string;
  is_default: boolean;
  preferred_categories: ClothingCategory[];
  preferred_colours: string[];
  formality: Formality;
  excluded_item_ids: string[];
}
export interface StyleProfile extends ProfileInput {
  id: string;
  user_id: string;
  /** Optional on read-only legacy selectors; required by mutation stores. */
  revision?: number;
}
const FORMALITY: Record<Formality,Record<ClothingCategory,number>> = {
  relaxed:{shirt:-1,tshirt:2,polo:1,sweater:1,pants:0,jacket:0,shoes:0,accessory:0},
  casual:{shirt:0,tshirt:1,polo:1,sweater:1,pants:0,jacket:0,shoes:0,accessory:0},
  smart:{shirt:2,tshirt:-2,polo:1,sweater:1,pants:1,jacket:1,shoes:0,accessory:0},
  formal:{shirt:3,tshirt:-3,polo:-1,sweater:0,pants:1,jacket:2,shoes:0,accessory:0},
  sport:{shirt:-3,tshirt:3,polo:0,sweater:0,pants:0,jacket:0,shoes:0,accessory:0},
};
const PRESET_VALUES:Record<Preset,Pick<ProfileInput,"formality"|"preferred_categories">>={
  everyday:{formality:"casual",preferred_categories:[]},
  school:{formality:"smart",preferred_categories:["shirt","polo","sweater","pants"]},
  smart:{formality:"smart",preferred_categories:["shirt","polo","sweater","pants","jacket"]},
  formal:{formality:"formal",preferred_categories:["shirt","pants","jacket"]},
  sport:{formality:"sport",preferred_categories:["tshirt","shoes"]},
};
export function presetInput(preset:Preset,name:string,isDefault=false):ProfileInput {
  const values=PRESET_VALUES[preset];
  return {name,is_default:isDefault,formality:values.formality,preferred_categories:[...values.preferred_categories],preferred_colours:[],excluded_item_ids:[]};
}
function record(value:unknown):Record<string,unknown>|null{
  return value!==null&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:null;
}
export function normalizeProfileInput(value:unknown):ProfileInput|null{
  const x=record(value);
  if(!x||typeof x.name!=="string"||!x.name.trim()||x.name.trim().length>48||typeof x.is_default!=="boolean")return null;
  if(typeof x.formality!=="string"||!(PROFILE_FORMALITIES as readonly string[]).includes(x.formality))return null;
  if(!Array.isArray(x.preferred_categories)||x.preferred_categories.length>PROFILE_CATEGORIES.length||!x.preferred_categories.every(v=>typeof v==="string"&&(PROFILE_CATEGORIES as readonly string[]).includes(v)))return null;
  if(!Array.isArray(x.preferred_colours)||x.preferred_colours.length>PROFILE_COLOUR_LIMIT||!x.preferred_colours.every(v=>typeof v==="string"&&isValidHex(v)))return null;
  if(!Array.isArray(x.excluded_item_ids)||x.excluded_item_ids.length>PROFILE_EXCLUSION_LIMIT||!x.excluded_item_ids.every(v=>typeof v==="string"&&v.trim().length>0&&v.length<=120))return null;
  return {name:x.name.trim(),is_default:x.is_default,formality:x.formality as Formality,
    preferred_categories:[...new Set(x.preferred_categories)] as ClothingCategory[],
    preferred_colours:[...new Set(x.preferred_colours.map(normalizeHex))],
    excluded_item_ids:[...new Set(x.excluded_item_ids)] as string[]};
}
export function normalizeProfileRow(value:unknown,accountId:string):StyleProfile|null{
  const x=record(value),input=normalizeProfileInput(x);
  if(!x||!input||!accountId||x.user_id!==accountId||typeof x.id!=="string"||!x.id.trim())return null;
  if(x.revision!==undefined&&(typeof x.revision!=="number"||!Number.isSafeInteger(x.revision)||x.revision<0||x.revision>2147483647))return null;
  return {id:x.id,user_id:accountId,...input,...(typeof x.revision==="number"?{revision:x.revision}:{})};
}
/** null follows the saved default; "" explicitly turns preferences off.
 * Missing/deleted selections never silently select a different profile. */
export function resolveProfile(profiles:readonly StyleProfile[],selection:string|null):StyleProfile|null{
  return selection===null?profiles.find(p=>p.is_default)??null:profiles.find(p=>p.id===selection)??null;
}
function makeMatcher(profile:ProfileInput){
  const preferred=profile.preferred_colours.map(c=>rgbToLab(hexToRgb(c)));
  return (item:ClothingItem)=>{
    const categoryMatch=profile.preferred_categories.includes(item.category);
    const colours=[item.color,...(item.extraColors??[])].filter(isValidHex).map(c=>rgbToLab(hexToRgb(c)));
    const colourMatch=preferred.some(p=>colours.some(c=>deltaE2000(p,c)<=12));
    const formality=FORMALITY[profile.formality][item.category]??0;
    return {categoryMatch,colourMatch,formality,
      fit:(categoryMatch?2:0)+(colourMatch?4:0)+formality};
  };
}
export function profileMatch(items:readonly ClothingItem[],profile:ProfileInput){
  const match=makeMatcher(profile);
  const values=items.map(match);
  return {categories:values.filter(v=>v.categoryMatch).length,colours:values.filter(v=>v.colourMatch).length,
    formality:values.reduce((sum,v)=>sum+v.formality,0),total:items.length};
}
/** Exclude first. Order the bounded candidate search by the user's item
 * preferences, then rank every scored candidate before taking the top 50.
 * No preference is a hard category restriction, and scores stay unchanged. */
export function prepareStyleGeneration(wardrobe:ClothingItem[],profile:ProfileInput|null|undefined):{
  wardrobe:ClothingItem[];
  options:Pick<OutfitGeneratorOptions,"rankingBonus">;
  bonus:(outfit:OutfitRecommendation)=>number;
}{
  if(!profile)return {wardrobe,options:{},bonus:()=>0};
  const excluded=new Set(profile.excluded_item_ids);
  const match=makeMatcher(profile);
  const allowed=wardrobe.filter(item=>!excluded.has(item.id));
  const fits=new Map(allowed.map(item=>[item.id,match(item).fit]));
  const ordered=[...allowed].sort((a,b)=>(fits.get(b.id)??0)-(fits.get(a.id)??0)||a.id.localeCompare(b.id));
  const bonus=(outfit:OutfitRecommendation)=>outfit.items.length?2*outfit.items.reduce((sum,item)=>sum+(fits.get(item.id)??0),0)/outfit.items.length:0;
  return {wardrobe:ordered,options:{rankingBonus:bonus},bonus};
}
