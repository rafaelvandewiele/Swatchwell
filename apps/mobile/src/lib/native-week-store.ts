import {normalizeProfileRow,normalizeWeeklyPlan,parseLocalDate,toLocalDateKey,type PlannedDay,type StyleProfile} from '@swatchwell/outfit-engine';
import {readNativeStyleData,type NativeStyleData} from './native-style-data';
import {requireNativePremium} from './native-premium';
import {loadNativeWardrobePhotos} from './wardrobe-photos';
import {readNativeWeek,weeklyWritePayload,validateCommittedWeek,type NativeWeek,type RepeatWeeks} from './native-week-model';
import {readNativeWearRevision,mutateNativePlannerWear,type NativePlannerWearCommand} from './native-wear-history';

const planColumns='id,plan_revision,days,repeat_avoidance_weeks';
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
export async function loadNativeWeek(accountId:string,week:string,current:()=>boolean):Promise<NativePlannerSnapshot>{
  const verified=await requireNativePremium(accountId);
  ensureCurrent(current);
  const client=verified.client;
  const cutoff=parseLocalDate(week);cutoff.setDate(cutoff.getDate()-28);
  const [style,plan,history,statuses,profiles,wearRevision]=await Promise.all([
    client.from('user_style_data').select('wardrobe,saved_outfits,color_profile').eq('user_id',accountId).maybeSingle(),
    client.from('user_weekly_plans').select(planColumns).eq('user_id',accountId).eq('week_start',week).maybeSingle(),
    client.from('user_weekly_plans').select('week_start,days').eq('user_id',accountId).gte('week_start',toLocalDateKey(cutoff)).lt('week_start',week),
    client.from('user_garment_statuses').select('item_id,status').eq('user_id',accountId),
    client.from('user_style_profiles').select(profileColumns).eq('user_id',accountId).order('created_at',{ascending:true}),
    readNativeWearRevision(verified,accountId).catch(()=>null),
  ]);
  ensureCurrent(current);
  for(const result of [style,plan,history,statuses,profiles])if(result.error)throw result.error;
  const collection=readNativeStyleData(style.data);
  const saved=readNativeWeek(week,plan.data);
  const previous=(history.data??[]).flatMap(row=>normalizeWeeklyPlan(row.week_start,row.days).days);
  const unavailable=new Set((statuses.data??[]).filter(row=>row.status!=='available').map(row=>String(row.item_id)));
  const styleProfiles=(profiles.data??[]).map(row=>normalizeProfileRow(row,accountId));
  if(styleProfiles.some(profile=>profile===null))throw new Error('A saved style profile could not be read.');
  const photos=await loadNativeWardrobePhotos(accountId,collection.wardrobe.map(garment=>({id:garment.item.id,imageKey:garment.imageKey})));
  await requireNativePremium(accountId);
  ensureCurrent(current);
  return {week:saved,style:collection,history:previous,unavailable,profiles:styleProfiles.filter((profile):profile is StyleProfile=>profile!==null),photos,wearRevision};
}
export async function saveNativeWeek(accountId:string,snapshot:NativeWeek,days:readonly PlannedDay[],repeatWeeks:RepeatWeeks,current:()=>boolean){
  const payload=weeklyWritePayload(snapshot,days,repeatWeeks);
  const {client}=await requireNativePremium(accountId);
  ensureCurrent(current);
  const stamp=snapshot.stamp;
  const result=stamp
    ?await client.from('user_weekly_plans').update(payload).eq('user_id',accountId).eq('id',stamp.id).eq('week_start',stamp.week).eq('plan_revision',stamp.revision).select(planColumns).maybeSingle()
    :await client.from('user_weekly_plans').insert({user_id:accountId,week_start:snapshot.week,...payload}).select(planColumns).single();
  ensureCurrent(current);
  if(result.error)throw result.error;
  return validateCommittedWeek(snapshot,result.data);
}
export async function saveNativeWear(accountId:string,snapshot:NativePlannerSnapshot,command:NativePlannerWearCommand,current:()=>boolean){
  if(!snapshot.week.stamp||snapshot.wearRevision===null)throw new Error('Reload the weekly plan before recording wear.');
  const verified=await requireNativePremium(accountId);
  ensureCurrent(current);
  const result=await mutateNativePlannerWear(verified,accountId,snapshot.week.stamp,snapshot.wearRevision,command);
  ensureCurrent(current);
  return result;
}
