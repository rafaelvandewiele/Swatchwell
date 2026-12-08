import {createEmptyWeeklyPlan,getWeekDates,normalizeWeeklyPlan,parseLocalDate,toLocalDateKey,isPlannerOccasion,isPlannerWeather,type PlannedDay} from '@swatchwell/outfit-engine';
export type RepeatWeeks=0|2|4;
export interface PlanStamp {id:string;revision:number;week:string}
type DbDay=Record<string,unknown>;
export interface NativeWeek {
  week:string;
  stamp:PlanStamp|null;
  days:PlannedDay[];
  rawDays:DbDay[];
  repeatWeeks:RepeatWeeks;
}
function record(value:unknown):value is Record<string,unknown>{
  return value!==null&&typeof value==='object'&&!Array.isArray(value);
}
export function readNativeWeek(week:string,row:unknown):NativeWeek{
  if(row===null)return {week,stamp:null,days:createEmptyWeeklyPlan(week).days,rawDays:[],repeatWeeks:4};
  if(!record(row)||typeof row.id!=='string'||!row.id||typeof row.plan_revision!=='number'||!Number.isSafeInteger(row.plan_revision)||row.plan_revision<0||
     (row.repeat_avoidance_weeks!==0&&row.repeat_avoidance_weeks!==2&&row.repeat_avoidance_weeks!==4)||!Array.isArray(row.days)||row.days.length!==7)throw new Error('Invalid saved weekly plan.');
  const dates=getWeekDates(week);
  const byDate=new Map<string,DbDay>();
  for(const entry of row.days){
    if(!record(entry)||typeof entry.date!=='string'||!dates.includes(entry.date)||byDate.has(entry.date))throw new Error('Invalid weekly plan dates.');
    const ids=entry.item_ids??entry.itemIds??null;
    const worn=entry.worn_at??entry.wornAt??null;
    if(ids!==null&&(!Array.isArray(ids)||ids.some(id=>typeof id!=='string'||!id.trim())||new Set(ids).size!==ids.length))throw new Error('Invalid weekly plan items.');
    if(worn!==null&&(typeof worn!=='string'||!worn.trim()||!Array.isArray(ids)||ids.length===0))throw new Error('Invalid worn day.');
    byDate.set(entry.date,entry);
  }
  return {week,stamp:{id:row.id,revision:row.plan_revision,week},days:normalizeWeeklyPlan(week,row.days).days,rawDays:dates.map(date=>byDate.get(date)!),repeatWeeks:row.repeat_avoidance_weeks};
}
function sameDay(a:PlannedDay,b:PlannedDay):boolean{
  return a.date===b.date&&a.occasion===b.occasion&&a.weather===b.weather&&a.pinned===b.pinned&&a.wornAt===b.wornAt&&JSON.stringify(a.itemIds)===JSON.stringify(b.itemIds);
}
export function weeklyWritePayload(snapshot:NativeWeek,days:readonly PlannedDay[],repeatWeeks:RepeatWeeks){
  if(days.length!==7||(repeatWeeks!==0&&repeatWeeks!==2&&repeatWeeks!==4))throw new Error('Invalid weekly plan.');
  const rows=days.map((day,index)=>{
    const previous=snapshot.days[index],raw=snapshot.rawDays[index];
    if(!previous||day.date!==previous.date||!isPlannerOccasion(day.occasion)||!isPlannerWeather(day.weather)||typeof day.pinned!=='boolean')throw new Error('Invalid day.');
    if(previous.wornAt){
      // A regular planner edit may not alter a wear record in any way.
      if(!sameDay(previous,day)||!raw)throw new Error('Undo the wear record before changing this day.');
      return raw;
    }
    if(day.wornAt!==null)throw new Error('Use the atomic wear-history action.');
    if(day.itemIds!==null&&(!Array.isArray(day.itemIds)||day.itemIds.length===0||day.itemIds.some(id=>typeof id!=='string'||!id.trim())||new Set(day.itemIds).size!==day.itemIds.length))throw new Error('Invalid garment selection.');
    if(raw&&sameDay(previous,day))return raw;
    // Keep unrecognized metadata; only changed day fields are serialized.
    const extra={...raw};delete extra.itemIds;delete extra.wornAt;
    return {...extra,date:day.date,occasion:day.occasion,weather:day.weather,pinned:day.pinned,item_ids:day.itemIds,worn_at:null};
  });
  return {days:rows,repeat_avoidance_weeks:repeatWeeks};
}
export function preserveLockedDays(previous:readonly PlannedDay[],generated:readonly PlannedDay[]):PlannedDay[]{
  return generated.map((day,index)=>previous[index]?.wornAt||previous[index]?.pinned?previous[index]:day);
}
export function recentWeeklyHistory(week:string,repeatWeeks:RepeatWeeks,history:readonly PlannedDay[]):PlannedDay[]{
  if(repeatWeeks===0)return [];
  const cutoff=parseLocalDate(week);cutoff.setDate(cutoff.getDate()-repeatWeeks*7);
  const key=toLocalDateKey(cutoff);
  return history.filter(day=>day.date>=key&&day.date<week);
}
function canonicalJson(value:unknown):string{
  return JSON.stringify(value,(_key,item)=>record(item)?Object.fromEntries(Object.keys(item).sort().map(key=>[key,item[key]])):item);
}
export function validateCommittedWeek(previous:NativeWeek,row:unknown,expected?:ReturnType<typeof weeklyWritePayload>):NativeWeek{
  if(row===null)throw new Error('The saved plan has changed. Reload before editing.');
  const next=readNativeWeek(previous.week,row);
  const stamp=next.stamp!;
  if(stamp.revision!==(previous.stamp?previous.stamp.revision+1:0)||
    (previous.stamp&&stamp.id!==previous.stamp.id))throw new Error('The saved plan has changed. Reload before editing.');
  if(expected&&(next.repeatWeeks!==expected.repeat_avoidance_weeks||canonicalJson(next.rawDays)!==canonicalJson(expected.days)))throw new Error('The saved plan could not be confirmed.');
  return next;
}
