import type {ColorSeason} from '@swatchwell/color-engine';
import type {TravelPlan} from '@swatchwell/outfit-engine';
import {requireWebPremiumData,loadWebPremiumPhotos} from '../../lib/premium-data';
import {normalizeStoredWardrobe,readStoredColourAnalysis,type StoredWardrobeGarment} from '@swatchwell/outfit-engine';
import {TRAVEL_PAGE_SIZE,travelWritePlan,nextTravelStamp,projectTravelStorageRow,readTravelStoragePage,readTravelStorageRow,
  sameTravelStorageEntry,sortTravelStorageEntries,validateSavedTravel,type TravelStorageEntry,type TravelStorageRow} from '@swatchwell/outfit-engine';

const columns='id,user_id,plan,updated_at';
type Verified=Awaited<ReturnType<typeof requireWebPremiumData>>;
export interface WebTravelSnapshot {plans:TravelStorageEntry[];wardrobe:StoredWardrobeGarment[];season?:ColorSeason;photos:Record<string,string>}
function ensureCurrent(accountId:string,current:()=>boolean){
  if(!accountId||!current())throw new Error('Account changed.');
}
function requireOriginal(accountId:string,original:TravelStorageEntry){
  if(!original||original.userId!==accountId||!sameTravelStorageEntry(original,original))throw new Error('The saved travel plan has changed.');
}
function readStyle(value:unknown,accountId:string):{wardrobe:StoredWardrobeGarment[];season?:ColorSeason}{
  if(value===null)return {wardrobe:[]};
  if(!value||typeof value!=='object'||Array.isArray(value)||!('user_id' in value)||value.user_id!==accountId||
    !('wardrobe' in value)||!Array.isArray(value.wardrobe))throw new Error('Your wardrobe could not be read.');
  const analysis=readStoredColourAnalysis('color_profile' in value?value.color_profile:null);
  return {wardrobe:normalizeStoredWardrobe(value.wardrobe),...(analysis?{season:analysis.season}:{})};
}
async function loadRows(verified:Verified,accountId:string,current:()=>boolean):Promise<TravelStorageRow[]>{
  const rows:TravelStorageRow[]=[];
  let afterId:string|null=null,remaining:number|null=null;
  do{
    ensureCurrent(accountId,current);
    let query=verified.client.from('user_travel_plans').select(columns,{count:'exact'}).eq('user_id',accountId);
    if(afterId!==null)query=query.gt('id',afterId);
    const result=await query.order('id',{ascending:true}).limit(TRAVEL_PAGE_SIZE);
    ensureCurrent(accountId,current);
    if(result.error)throw result.error;
    const page=readTravelStoragePage(result.data,result.count,accountId,afterId,remaining);
    rows.push(...page.rows);remaining=page.remaining;afterId=page.nextAfterId;
  }while(afterId!==null);
  return rows;
}
export async function loadWebTravel(accountId:string,current:()=>boolean):Promise<WebTravelSnapshot>{
  ensureCurrent(accountId,current);
  const verified=await requireWebPremiumData(accountId,current);
  ensureCurrent(accountId,current);
  const [rows,style]=await Promise.all([
    loadRows(verified,accountId,current),
    verified.client.from('user_style_data').select('user_id,wardrobe,color_profile').eq('user_id',accountId).maybeSingle(),
  ]);
  ensureCurrent(accountId,current);
  if(style.error)throw style.error;
  const collection=readStyle(style.data,accountId);
  const owned=new Set(collection.wardrobe.map(garment=>garment.item.id));
  const plans=sortTravelStorageEntries(rows.map(row=>projectTravelStorageRow(row,owned)));
  const photos=await loadWebPremiumPhotos(verified.client,accountId,collection.wardrobe.map(garment=>({id:garment.item.id,imageKey:garment.imageKey})),current);
  ensureCurrent(accountId,current);
  await requireWebPremiumData(accountId,current);
  ensureCurrent(accountId,current);
  return {...collection,plans,photos};
}

/** Inserts retain the caller's generated primary key. Never upsert or retry:
 * after an uncertain response the user reviews the reloaded plan with that ID. */
export async function saveWebTravel(accountId:string,plan:TravelPlan,original:TravelStorageEntry|null,current:()=>boolean):Promise<void>{
  if(original)requireOriginal(accountId,original);
  const stamp=nextTravelStamp(original?.updatedAt??plan.updatedAt);
  const payload=travelWritePlan(plan,original,stamp);
  ensureCurrent(accountId,current);
  const {client}=await requireWebPremiumData(accountId,current);
  ensureCurrent(accountId,current);
  const table=client.from('user_travel_plans');
  const result=original
    ?await table.update({plan:payload,updated_at:stamp}).eq('user_id',accountId).eq('id',original.id).eq('updated_at',original.updatedAt).select(columns).single()
    :await table.insert({id:payload.id,user_id:accountId,plan:payload,updated_at:stamp}).select(columns).single();
  ensureCurrent(accountId,current);
  if(result.error)throw result.error;
  validateSavedTravel(result.data,accountId,payload,stamp);
  await requireWebPremiumData(accountId,current);
}
export async function deleteWebTravel(accountId:string,original:TravelStorageEntry,current:()=>boolean):Promise<void>{
  requireOriginal(accountId,original);
  ensureCurrent(accountId,current);
  const {client}=await requireWebPremiumData(accountId,current);
  ensureCurrent(accountId,current);
  const {data,error}=await client.from('user_travel_plans').delete().eq('user_id',accountId).eq('id',original.id)
    .eq('updated_at',original.updatedAt).select(columns).single();
  ensureCurrent(accountId,current);
  if(error)throw error;
  if(!sameTravelStorageEntry(readTravelStorageRow(data,accountId),original))throw new Error('The deleted travel plan could not be confirmed.');
  await requireWebPremiumData(accountId,current);
}
