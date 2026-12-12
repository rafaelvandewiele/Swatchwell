import {analyzeSeasonalProfile,isValidHex,normalizeHex,type SeasonalAnalysisResult,type SeasonalProfile} from '@swatchwell/color-engine';
import {normalizeGarmentPattern,isRemovedWardrobePhoto,type ClothingCategory,type ClothingItem} from '@swatchwell/shared';

const CATEGORY_MAP:Record<string,ClothingCategory>={
  Shirts:'shirt','T-shirts':'tshirt','Polo shirts':'polo',Sweaters:'sweater',Knitwear:'sweater',
  Trousers:'pants',Outerwear:'jacket',Shoes:'shoes',Accessories:'accessory',
};
export const STORED_CATEGORY_LABELS:Record<ClothingCategory,string>={
  jacket:'Outerwear',sweater:'Knitwear',shirt:'Shirt',tshirt:'T-shirt',polo:'Polo',
  pants:'Trousers',shoes:'Shoes',accessory:'Accessory',
};
const LAYERS:Record<ClothingCategory,number>={jacket:0,sweater:1,shirt:2,tshirt:2,polo:2,pants:3,shoes:4,accessory:5};
export function sortStoredOutfitLayers<T extends Pick<ClothingItem,'category'>>(items:readonly T[]):T[]{
  return [...items].sort((a,b)=>LAYERS[a.category]-LAYERS[b.category]);
}
function record(value:unknown):value is Record<string,unknown>{
  return value!==null&&typeof value==='object'&&!Array.isArray(value);
}
export function validStoredPhotoSegment(value:unknown):value is string {
  return typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(value);
}
export interface StoredWardrobeGarment {
  item:ClothingItem;
  categoryLabel:string;
  brand:string;
  imageKey:string;
  purchasePrice?:number;
}
export function normalizeStoredWardrobe(raw:readonly unknown[]):StoredWardrobeGarment[]{
  const result:StoredWardrobeGarment[]=[];
  const seen=new Set<string>();
  for(const entry of raw){
    if(!record(entry)||!validStoredPhotoSegment(entry.id)||seen.has(entry.id)||
        typeof entry.name!=='string'||!entry.name.trim()||typeof entry.category!=='string'||
        !Object.hasOwn(CATEGORY_MAP,entry.category)||typeof entry.color!=='string'||!isValidHex(entry.color))continue;
    const pattern=normalizeGarmentPattern(entry.pattern);
    const extraColors=Array.isArray(entry.extraColors)?entry.extraColors
      .filter((color):color is string=>typeof color==='string'&&isValidHex(color)).map(normalizeHex).slice(0,5):[];
    result.push({
      item:{id:entry.id,name:entry.name,category:CATEGORY_MAP[entry.category],color:normalizeHex(entry.color),
        ...(pattern?{pattern}:{}),...(extraColors.length?{extraColors}:{})},
      categoryLabel:entry.category,brand:typeof entry.brand==='string'?entry.brand:'',
      imageKey:typeof entry.imageKey==='string'?entry.imageKey:'',
      ...(typeof entry.purchasePrice==='number'&&Number.isFinite(entry.purchasePrice)&&entry.purchasePrice>=0?{purchasePrice:entry.purchasePrice}:{}),
    });
    seen.add(entry.id);
  }
  return result;
}
export interface StoredPhotoItem {id:string;imageKey?:string}
export function storedPhotoPaths(userId:string,items:readonly StoredPhotoItem[]):Map<string,string>{
  const paths=new Map<string,string>();
  if(!validStoredPhotoSegment(userId))return paths;
  for(const item of items){
    // Use the authenticated owner's folder, never a path supplied by another user.
    if(validStoredPhotoSegment(item.id)&&!isRemovedWardrobePhoto(item.imageKey))paths.set(userId+'/'+item.id,item.id);
  }
  return paths;
}
const allowedAnswers={
  undertone:['warm','cool','neutral','uncertain'],
  value:['light','deep','balanced','uncertain'],
  chroma:['soft','clear','balanced','uncertain'],
  contrast:['low','medium','high','uncertain'],
} as const;
export function readStoredColourAnalysis(value:unknown):SeasonalAnalysisResult|null{
  if(!record(value)||!record(value.profile))return null;
  const profile=value.profile;
  for(const key of Object.keys(allowedAnswers) as (keyof typeof allowedAnswers)[]){
    if(typeof profile[key]!=='string'||!(allowedAnswers[key] as readonly string[]).includes(profile[key] as string))return null;
  }
  try{return analyzeSeasonalProfile(profile as unknown as SeasonalProfile);}catch{return null;}
}
export interface StoredStyleData {
  wardrobe:StoredWardrobeGarment[];
  savedOutfits:unknown[];
  analysis:SeasonalAnalysisResult|null;
}
export function readStoredStyleData(row:unknown):StoredStyleData {
  if(row===null)return {wardrobe:[],savedOutfits:[],analysis:null};
  if(!record(row)||!Array.isArray(row.wardrobe)||!Array.isArray(row.saved_outfits))throw new Error('Invalid cloud style data.');
  return {wardrobe:normalizeStoredWardrobe(row.wardrobe),savedOutfits:row.saved_outfits,analysis:readStoredColourAnalysis(row.color_profile)};
}
