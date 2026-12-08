import type {ColorSeason} from '@swatchwell/color-engine';
import type {TravelPlan} from '@swatchwell/outfit-engine';
import {requireNativePremiumData,loadNativePremiumPhotos} from './native-premium-data';
import {normalizeNativeWardrobe,readNativeColourAnalysis,type NativeGarment} from './native-style-data';
import {NATIVE_TRAVEL_PAGE_SIZE,nativeTravelWritePlan,nextNativeTravelStamp,projectNativeTravelRow,readNativeTravelPage,readNativeTravelRow,
  sameNativeTravelEntry,sortNativeTravelEntries,validateSavedNativeTravel,type NativeTravelEntry,type NativeTravelRow} from './native-travel-model';

const columns='id,user_id,plan,updated_at';
type Verified=Awaited<ReturnType<typeof requireNativePremiumData>>;
export interface NativeTravelSnapshot {plans:NativeTravelEntry[];wardrobe:NativeGarment[];season?:ColorSeason;photos:Record<string,string>}
function ensureCurrent(accountId:string,current:()=>boolean){
  if(!accountId||!current())throw new Error('Account changed.');
}
function requireOriginal(accountId:string,original:NativeTravelEntry){
  if(!original||original.userId!==accountId||!sameNativeTravelEntry(original,original))throw new Error('The saved travel plan has changed.');
}
function readStyle(value:unknown,accountId:string):{wardrobe:NativeGarment[];season?:ColorSeason}{
  if(value===null)return {wardrobe:[]};
  if(!value||typeof value!=='object'||Array.isArray(value)||!('user_id' in value)||value.user_id!==accountId||
    !('wardrobe' in value)||!Array.isArray(value.wardrobe))throw new Error('Your wardrobe could not be read.');
  const analysis=readNativeColourAnalysis('color_profile' in value?value.color_profile:null);
  return {wardrobe:normalizeNativeWardrobe(value.wardrobe),...(analysis?{season:analysis.season}:{})};
}
async function loadRows(verified:Verified,accountId:string,current:()=>boolean):Promise<NativeTravelRow[]>{
  const rows:NativeTravelRow[]=[];
  let afterId:string|null=null,remaining:number|null=null;
  do{
    ensureCurrent(accountId,current);
    let query=verified.client.from('user_travel_plans').select(columns,{count:'exact'}).eq('user_id',accountId);
    if(afterId!==null)query=query.gt('id',afterId);
    const result=await query.order('id',{ascending:true}).limit(NATIVE_TRAVEL_PAGE_SIZE);
    ensureCurrent(accountId,current);
    if(result.error)throw result.error;
    const page=readNativeTravelPage(result.data,result.count,accountId,afterId,remaining);
    rows.push(...page.rows);remaining=page.remaining;afterId=page.nextAfterId;
  }while(afterId!==null);
  return rows;
}
export async function loadNativeTravel(accountId:string,current:()=>boolean):Promise<NativeTravelSnapshot>{
  ensureCurrent(accountId,current);
  const verified=await requireNativePremiumData(accountId,current);
  ensureCurrent(accountId,current);
  const [rows,style]=await Promise.all([
    loadRows(verified,accountId,current),
    verified.client.from('user_style_data').select('user_id,wardrobe,color_profile').eq('user_id',accountId).maybeSingle(),
  ]);
  ensureCurrent(accountId,current);
  if(style.error)throw style.error;
  const collection=readStyle(style.data,accountId);
  const owned=new Set(collection.wardrobe.map(garment=>garment.item.id));
  const plans=sortNativeTravelEntries(rows.map(row=>projectNativeTravelRow(row,owned)));
  const photos=await loadNativePremiumPhotos(verified.client,accountId,collection.wardrobe.map(garment=>({id:garment.item.id,imageKey:garment.imageKey})),current);
  ensureCurrent(accountId,current);
  await requireNativePremiumData(accountId,current);
  ensureCurrent(accountId,current);
  return {...collection,plans,photos};
}

/** Inserts retain the caller's generated primary key. Never upsert or retry:
 * after an uncertain response the user reviews the reloaded plan with that ID. */
export async function saveNativeTravel(accountId:string,plan:TravelPlan,original:NativeTravelEntry|null,current:()=>boolean):Promise<void>{
  if(original)requireOriginal(accountId,original);
  const stamp=nextNativeTravelStamp(original?.updatedAt??plan.updatedAt);
  const payload=nativeTravelWritePlan(plan,original,stamp);
  ensureCurrent(accountId,current);
  const {client}=await requireNativePremiumData(accountId,current);
  ensureCurrent(accountId,current);
  const table=client.from('user_travel_plans');
  const result=original
    ?await table.update({plan:payload,updated_at:stamp}).eq('user_id',accountId).eq('id',original.id).eq('updated_at',original.updatedAt).select(columns).single()
    :await table.insert({id:payload.id,user_id:accountId,plan:payload,updated_at:stamp}).select(columns).single();
  ensureCurrent(accountId,current);
  if(result.error)throw result.error;
  validateSavedNativeTravel(result.data,accountId,payload,stamp);
  await requireNativePremiumData(accountId,current);
}
export async function deleteNativeTravel(accountId:string,original:NativeTravelEntry,current:()=>boolean):Promise<void>{
  requireOriginal(accountId,original);
  ensureCurrent(accountId,current);
  const {client}=await requireNativePremiumData(accountId,current);
  ensureCurrent(accountId,current);
  const {data,error}=await client.from('user_travel_plans').delete().eq('user_id',accountId).eq('id',original.id)
    .eq('updated_at',original.updatedAt).select(columns).single();
  ensureCurrent(accountId,current);
  if(error)throw error;
  if(!sameNativeTravelEntry(readNativeTravelRow(data,accountId),original))throw new Error('The deleted travel plan could not be confirmed.');
  await requireNativePremiumData(accountId,current);
}
