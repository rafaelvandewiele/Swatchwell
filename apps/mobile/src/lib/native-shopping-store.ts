import {isValidHex,normalizeHex,type ColorSeason} from '@swatchwell/color-engine';
import {MAX_EXTRA_COLORS,SHORTLIST_LIMIT,normalizeShoppingItem,shortlistValues,type ShoppingItem} from '@swatchwell/outfit-engine';
import {requireNativePremiumData,loadNativePremiumPhotos} from './native-premium-data';
import {normalizeNativeWardrobe,readNativeColourAnalysis,type NativeGarment} from './native-style-data';
import {nextNativeShoppingStamp,readNativeShoppingEntry,readNativeShoppingList,sameNativeShoppingEntry,validateSavedNativeShopping,type NativeShoppingEntry} from './native-shopping-model';

const columns='id,user_id,name,category,color,extra_colors,pattern,brand,price_cents,updated_at';
export interface NativeShoppingSnapshot {
  shortlist:NativeShoppingEntry[];
  shortlistCount:number;
  wardrobe:NativeGarment[];
  season?:ColorSeason;
  photos:Record<string,string>;
}
function ensureCurrent(accountId:string,current:()=>boolean){
  if(!accountId||!current())throw new Error('Account changed.');
}
function requireOriginal(original:NativeShoppingEntry){
  if(!original||!sameNativeShoppingEntry(original,original))throw new Error('The saved shopping item has changed.');
}
function readStyle(value:unknown,accountId:string):{wardrobe:NativeGarment[];season?:ColorSeason}{
  if(value===null)return {wardrobe:[]};
  if(!value||typeof value!=='object'||Array.isArray(value)||!('user_id' in value)||value.user_id!==accountId||
    !('wardrobe' in value)||!Array.isArray(value.wardrobe))throw new Error('Your wardrobe could not be read.');
  const analysis=readNativeColourAnalysis('color_profile' in value?value.color_profile:null);
  // Match the web shopping adapter before its five-colour cap. Repeated or
  // main-equal colours must not gain extra weight in the shared harmony score.
  const wardrobe=value.wardrobe.map((entry:unknown)=>{
    if(!entry||typeof entry!=='object'||Array.isArray(entry)||!('color' in entry)||
      typeof entry.color!=='string'||!isValidHex(entry.color))return entry;
    const main=normalizeHex(entry.color);
    const raw='extraColors' in entry&&Array.isArray(entry.extraColors)?entry.extraColors:[];
    const extraColors=[...new Set(raw.filter((colour):colour is string=>typeof colour==='string'&&isValidHex(colour)).map(normalizeHex))]
      .filter(colour=>colour!==main).slice(0,MAX_EXTRA_COLORS);
    return {...entry,extraColors};
  });
  return {wardrobe:normalizeNativeWardrobe(wardrobe),...(analysis?{season:analysis.season}:{})};
}

export async function loadNativeShopping(accountId:string,current:()=>boolean):Promise<NativeShoppingSnapshot>{
  ensureCurrent(accountId,current);
  const {client}=await requireNativePremiumData(accountId,current);
  ensureCurrent(accountId,current);
  const [shortlist,style]=await Promise.all([
    client.from('user_shopping_shortlist').select(columns,{count:'exact'}).eq('user_id',accountId)
      .order('updated_at',{ascending:false}).order('id',{ascending:true}).limit(SHORTLIST_LIMIT),
    client.from('user_style_data').select('user_id,wardrobe,color_profile').eq('user_id',accountId).maybeSingle(),
  ]);
  ensureCurrent(accountId,current);
  if(shortlist.error)throw shortlist.error;
  if(style.error)throw style.error;
  const saved=readNativeShoppingList(shortlist.data,shortlist.count,accountId);
  const collection=readStyle(style.data,accountId);
  const photos=await loadNativePremiumPhotos(client,accountId,collection.wardrobe.map(garment=>({id:garment.item.id,imageKey:garment.imageKey})),current);
  ensureCurrent(accountId,current);
  await requireNativePremiumData(accountId,current);
  ensureCurrent(accountId,current);
  return {...saved,...collection,photos};
}

/** No mutation is retried. After an uncertain response, reload before deciding
 * what to do next; inserts have no server idempotency key or enforced quota. */
export async function saveNativeShopping(accountId:string,item:ShoppingItem,original:NativeShoppingEntry|null,current:()=>boolean):Promise<NativeShoppingEntry>{
  const input=normalizeShoppingItem(item);
  if(!input)throw new Error('Invalid shopping item.');
  if(original)requireOriginal(original);
  ensureCurrent(accountId,current);
  const {client}=await requireNativePremiumData(accountId,current);
  ensureCurrent(accountId,current);
  const values=shortlistValues(input),stamp=original?nextNativeShoppingStamp(original.updatedAt):null;
  const table=client.from('user_shopping_shortlist');
  const result=original
    ?await table.update({...values,updated_at:stamp}).eq('user_id',accountId).eq('id',original.id).eq('updated_at',original.updatedAt).select(columns).single()
    :await table.insert({...values,user_id:accountId}).select(columns).single();
  ensureCurrent(accountId,current);
  if(result.error)throw result.error;
  const saved=validateSavedNativeShopping(result.data,accountId,input,original,stamp);
  await requireNativePremiumData(accountId,current);
  return saved;
}

export async function deleteNativeShopping(accountId:string,original:NativeShoppingEntry,current:()=>boolean):Promise<void>{
  requireOriginal(original);
  ensureCurrent(accountId,current);
  const {client}=await requireNativePremiumData(accountId,current);
  ensureCurrent(accountId,current);
  const {data,error}=await client.from('user_shopping_shortlist').delete().eq('user_id',accountId)
    .eq('id',original.id).eq('updated_at',original.updatedAt).select(columns).single();
  ensureCurrent(accountId,current);
  if(error)throw error;
  if(!sameNativeShoppingEntry(readNativeShoppingEntry(data,accountId),original))throw new Error('The deleted shopping item could not be confirmed.');
  await requireNativePremiumData(accountId,current);
}
