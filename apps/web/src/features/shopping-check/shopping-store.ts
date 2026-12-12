import {isValidHex,normalizeHex,type ColorSeason} from '@swatchwell/color-engine';
import {MAX_EXTRA_COLORS,SHORTLIST_LIMIT,normalizeShoppingItem,shortlistValues,type ShoppingItem} from '@swatchwell/outfit-engine';
import {requireWebPremiumData,loadWebPremiumPhotos} from '../../lib/premium-data';
import {normalizeStoredWardrobe,readStoredColourAnalysis,type StoredWardrobeGarment} from '@swatchwell/outfit-engine';
import {nextShoppingStamp,readShoppingStorageEntry,readShoppingStorageList,sameShoppingStorageEntry,validateSavedShopping,type ShoppingStorageEntry} from '@swatchwell/outfit-engine';

const columns='id,user_id,name,category,color,extra_colors,pattern,brand,price_cents,updated_at';
export interface WebShoppingSnapshot {
  shortlist:ShoppingStorageEntry[];
  shortlistCount:number;
  wardrobe:StoredWardrobeGarment[];
  season?:ColorSeason;
  photos:Record<string,string>;
}
function ensureCurrent(accountId:string,current:()=>boolean){
  if(!accountId||!current())throw new Error('Account changed.');
}
function requireOriginal(original:ShoppingStorageEntry){
  if(!original||!sameShoppingStorageEntry(original,original))throw new Error('The saved shopping item has changed.');
}
function readStyle(value:unknown,accountId:string):{wardrobe:StoredWardrobeGarment[];season?:ColorSeason}{
  if(value===null)return {wardrobe:[]};
  if(!value||typeof value!=='object'||Array.isArray(value)||!('user_id' in value)||value.user_id!==accountId||
    !('wardrobe' in value)||!Array.isArray(value.wardrobe))throw new Error('Your wardrobe could not be read.');
  const analysis=readStoredColourAnalysis('color_profile' in value?value.color_profile:null);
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
  return {wardrobe:normalizeStoredWardrobe(wardrobe),...(analysis?{season:analysis.season}:{})};
}

export async function loadWebShopping(accountId:string,current:()=>boolean):Promise<WebShoppingSnapshot>{
  ensureCurrent(accountId,current);
  const {client}=await requireWebPremiumData(accountId,current);
  ensureCurrent(accountId,current);
  const [shortlist,style]=await Promise.all([
    client.from('user_shopping_shortlist').select(columns,{count:'exact'}).eq('user_id',accountId)
      .order('updated_at',{ascending:false}).order('id',{ascending:true}).limit(SHORTLIST_LIMIT),
    client.from('user_style_data').select('user_id,wardrobe,color_profile').eq('user_id',accountId).maybeSingle(),
  ]);
  ensureCurrent(accountId,current);
  if(shortlist.error)throw shortlist.error;
  if(style.error)throw style.error;
  const saved=readShoppingStorageList(shortlist.data,shortlist.count,accountId);
  const collection=readStyle(style.data,accountId);
  const photos=await loadWebPremiumPhotos(client,accountId,collection.wardrobe.map(garment=>({id:garment.item.id,imageKey:garment.imageKey})),current);
  ensureCurrent(accountId,current);
  await requireWebPremiumData(accountId,current);
  ensureCurrent(accountId,current);
  return {...saved,...collection,photos};
}

/** No mutation is retried. After an uncertain response, reload before deciding
 * what to do next; inserts have no server idempotency key or enforced quota. */
export async function saveWebShopping(accountId:string,item:ShoppingItem,original:ShoppingStorageEntry|null,current:()=>boolean):Promise<ShoppingStorageEntry>{
  const input=normalizeShoppingItem(item);
  if(!input)throw new Error('Invalid shopping item.');
  if(original)requireOriginal(original);
  ensureCurrent(accountId,current);
  const {client}=await requireWebPremiumData(accountId,current);
  ensureCurrent(accountId,current);
  const values=shortlistValues(input),stamp=original?nextShoppingStamp(original.updatedAt):null;
  const table=client.from('user_shopping_shortlist');
  const result=original
    ?await table.update({...values,updated_at:stamp}).eq('user_id',accountId).eq('id',original.id).eq('updated_at',original.updatedAt).select(columns).single()
    :await table.insert({...values,user_id:accountId}).select(columns).single();
  ensureCurrent(accountId,current);
  if(result.error)throw result.error;
  const saved=validateSavedShopping(result.data,accountId,input,original,stamp);
  await requireWebPremiumData(accountId,current);
  return saved;
}

export async function deleteWebShopping(accountId:string,original:ShoppingStorageEntry,current:()=>boolean):Promise<void>{
  requireOriginal(original);
  ensureCurrent(accountId,current);
  const {client}=await requireWebPremiumData(accountId,current);
  ensureCurrent(accountId,current);
  const {data,error}=await client.from('user_shopping_shortlist').delete().eq('user_id',accountId)
    .eq('id',original.id).eq('updated_at',original.updatedAt).select(columns).single();
  ensureCurrent(accountId,current);
  if(error)throw error;
  if(!sameShoppingStorageEntry(readShoppingStorageEntry(data,accountId),original))throw new Error('The deleted shopping item could not be confirmed.');
  await requireWebPremiumData(accountId,current);
}
