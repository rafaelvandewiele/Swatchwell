import {readCompleteStyleProfiles,getWeekStartKey,parseLocalDate,toLocalDateKey,type PlannedDay,type StyleProfile} from '@swatchwell/outfit-engine';
import {readNativeStyleData,type NativeStyleData} from './native-style-data';
import {requireNativePremium} from './native-premium';
import {loadNativePremiumPhotos} from './native-premium-data';
import {loadNativeGarmentStatuses} from './native-rotation-store';
import {readNativeWeek,weeklyWritePayload,validateCommittedWeek,type NativeWeek,type RepeatWeeks} from './native-week-model';
import {readNativeWearRevision,mutateNativePlannerWear,type NativePlannerWearCommand} from './native-wear-history';

const planColumns='id,user_id,week_start,plan_revision,days,repeat_avoidance_weeks';
const profileColumns='id,user_id,name,is_default,preferred_categories,preferred_colours,formality,excluded_item_ids';
export interface NativePlannerSnapshot {
  week:NativeWeek;
  style:NativeStyleData;
  history:PlannedDay[];
  unavailable:Set<string>;
  profiles:StyleProfile[];
  photos:Record<string,string>;
  wearRevision:number|null;
}
function ensureCurrent(current:()=>boolean){if(!current())throw new Error('Account or week changed.');}
function validWeek(week:string){
  return /^\d{4}-\d{2}-\d{2}$/.test(week)&&toLocalDateKey(parseLocalDate(week))===week&&getWeekStartKey(parseLocalDate(week))===week;
}
function ownedRow(value:unknown,accountId:string,week:string){
  if(value===null)return null;
  if(!value||typeof value!=='object'||Array.isArray(value)||!('user_id' in value)||value.user_id!==accountId||
    !('week_start' in value)||value.week_start!==week)throw new Error('Invalid saved weekly plan owner or week.');
  return value;
}
export async function loadNativeWeek(accountId:string,week:string,current:()=>boolean):Promise<NativePlannerSnapshot>{
  ensureCurrent(current);
  if(!validWeek(week))throw new Error('Invalid week.');
  const verified=await requireNativePremium(accountId,current);
  ensureCurrent(current);
  const client=verified.client;
  const cutoff=parseLocalDate(week);cutoff.setDate(cutoff.getDate()-28);
  const [style,plan,history,statuses,profiles,wearRevision]=await Promise.all([
    client.from('user_style_data').select('user_id,wardrobe,saved_outfits,color_profile').eq('user_id',accountId).maybeSingle(),
    client.from('user_weekly_plans').select(planColumns).eq('user_id',accountId).eq('week_start',week).maybeSingle(),
    client.from('user_weekly_plans').select(planColumns,{count:'exact'}).eq('user_id',accountId).gte('week_start',toLocalDateKey(cutoff)).lt('week_start',week).order('week_start',{ascending:true}),
    loadNativeGarmentStatuses(verified,accountId,current),
    client.from('user_style_profiles').select(profileColumns,{count:'exact'}).eq('user_id',accountId).order('created_at',{ascending:true}),
    readNativeWearRevision(verified,accountId,current).catch(()=>null),
  ]);
  ensureCurrent(current);
  for(const result of [style,plan,history,profiles])if(result.error)throw result.error;
  if(style.data!==null&&style.data?.user_id!==accountId)throw new Error('Wardrobe unavailable.');
  const collection=readNativeStyleData(style.data);
  const saved=readNativeWeek(week,ownedRow(plan.data,accountId,week));
  if(!Array.isArray(history.data)||history.count!==history.data.length||history.data.length>4)throw new Error('Your complete weekly history could not be loaded.');
  const seen=new Set<string>();
  const previous=history.data.flatMap(row=>{
    if(typeof row.week_start!=='string'||!validWeek(row.week_start)||row.week_start<toLocalDateKey(cutoff)||row.week_start>=week||seen.has(row.week_start))throw new Error('Invalid weekly history.');
    seen.add(row.week_start);
    return readNativeWeek(row.week_start,ownedRow(row,accountId,row.week_start)).days;
  });
  const unavailable=new Set(statuses.filter(row=>row.status!=='available').map(row=>row.itemId));
  const styleProfiles=readCompleteStyleProfiles(profiles.data,profiles.count,accountId);
  const photos=await loadNativePremiumPhotos(verified.client,accountId,collection.wardrobe.map(garment=>({id:garment.item.id,imageKey:garment.imageKey})),current);
  await requireNativePremium(accountId,current);
  ensureCurrent(current);
  return {week:saved,style:collection,history:previous,unavailable,profiles:styleProfiles,photos,wearRevision};
}
export async function saveNativeWeek(accountId:string,snapshot:NativeWeek,days:readonly PlannedDay[],repeatWeeks:RepeatWeeks,current:()=>boolean){
  ensureCurrent(current);
  if(!validWeek(snapshot.week))throw new Error('Invalid week.');
  const payload=weeklyWritePayload(snapshot,days,repeatWeeks);
  const {client}=await requireNativePremium(accountId,current);
  ensureCurrent(current);
  const stamp=snapshot.stamp;
  const result=stamp
    ?await client.from('user_weekly_plans').update(payload).eq('user_id',accountId).eq('id',stamp.id).eq('week_start',stamp.week).eq('plan_revision',stamp.revision).select(planColumns).maybeSingle()
    :await client.from('user_weekly_plans').insert({user_id:accountId,week_start:snapshot.week,...payload}).select(planColumns).single();
  ensureCurrent(current);
  if(result.error)throw result.error;
  const saved=validateCommittedWeek(snapshot,ownedRow(result.data,accountId,snapshot.week),payload);
  await requireNativePremium(accountId,current);
  ensureCurrent(current);
  return saved;
}
export async function saveNativeWear(accountId:string,snapshot:NativePlannerSnapshot,command:NativePlannerWearCommand,current:()=>boolean){
  if(!snapshot.week.stamp||snapshot.wearRevision===null)throw new Error('Reload the weekly plan before recording wear.');
  const verified=await requireNativePremium(accountId,current);
  ensureCurrent(current);
  const result=await mutateNativePlannerWear(verified,accountId,snapshot.week.stamp,snapshot.wearRevision,command,current);
  await requireNativePremium(accountId,current);
  ensureCurrent(current);
  return result;
}
