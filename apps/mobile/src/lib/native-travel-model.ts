import {isStoredTravelPlan,sanitizeTravelPlanForWardrobe,type TravelPlan} from '@swatchwell/outfit-engine';

export const NATIVE_TRAVEL_PAGE_SIZE=100;
export interface NativeTravelRow {id:string;userId:string;updatedAt:string;rawPlan:TravelPlan}
export interface NativeTravelEntry extends NativeTravelRow {plan:TravelPlan}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function timestampMicros(value:unknown):bigint|null {
  if(typeof value!=='string')return null;
  const match=/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?(Z|[+-]\d{2}:\d{2})$/.exec(value);
  if(!match)return null;
  const wallTime=Date.parse(match[1]+'Z'),seconds=Date.parse(match[1]+match[3]);
  if(!Number.isFinite(wallTime)||new Date(wallTime).toISOString().slice(0,19)!==match[1]||!Number.isFinite(seconds))return null;
  return BigInt(seconds)*1000n+BigInt((match[2]??'').padEnd(6,'0'));
}
function sameStamp(left:unknown,right:unknown):boolean {
  const stamp=timestampMicros(left);
  return stamp!==null&&stamp===timestampMicros(right);
}
function record(value:unknown):value is Record<string,unknown>{
  return Boolean(value)&&typeof value==='object'&&!Array.isArray(value);
}
function uniqueIds(values:readonly string[]):boolean {
  return values.every(value=>typeof value==='string'&&Boolean(value.trim()))&&new Set(values).size===values.length;
}

/** JSONB may reorder object keys. Preserve array order and unknown JSON fields
 * while comparing acknowledgements without depending on property order. */
function canonicalJson(value:unknown,ancestors=new Set<object>()):string|null {
  if(value===null||typeof value==='string'||typeof value==='boolean')return JSON.stringify(value);
  if(typeof value==='number')return Number.isFinite(value)?JSON.stringify(value):null;
  if(typeof value!=='object'||ancestors.has(value))return null;
  ancestors.add(value);
  let serialized:string|null=null;
  if(Array.isArray(value)){
    const items=value.map(item=>canonicalJson(item,ancestors));
    if(items.every(item=>item!==null))serialized='['+items.join(',')+']';
  }else if(record(value)){
    const entries=Object.keys(value).filter(key=>value[key]!==undefined).sort().map(key=>{
      const item=canonicalJson(value[key],ancestors);
      return item===null?null:JSON.stringify(key)+':'+item;
    });
    if(entries.every(entry=>entry!==null))serialized='{'+entries.join(',')+'}';
  }
  ancestors.delete(value);
  return serialized;
}
function validPlan(value:unknown):value is TravelPlan {
  if(!isStoredTravelPlan(value)||!uuid.test(value.id)||timestampMicros(value.createdAt)===null||timestampMicros(value.updatedAt)===null)return false;
  if(!value.input.activities.every(activity=>Boolean(activity.trim()))||
    !value.days.every(day=>uniqueIds(day.itemIds))||!uniqueIds(value.entries.map(entry=>entry.itemId))||
    !uniqueIds(value.essentials.map(essential=>essential.id))||!value.essentials.every(essential=>Boolean(essential.name.trim()))||
    (value.extraItemIds!==undefined&&!uniqueIds(value.extraItemIds)))return false;
  return true;
}
function clonePlan(value:unknown):TravelPlan {
  if(!validPlan(value))throw new Error('The saved travel plan could not be read.');
  const json=canonicalJson(value);
  if(json===null)throw new Error('The travel plan contains invalid data.');
  return JSON.parse(json) as TravelPlan;
}
export function sameNativeTravelPlan(left:TravelPlan,right:TravelPlan):boolean {
  if(!validPlan(left)||!validPlan(right))return false;
  const json=canonicalJson(left);
  return json!==null&&json===canonicalJson(right);
}
/** Only stored state determines an observed conflict. A changed wardrobe may
 * change the projection without changing the saved plan or its write version. */
export function sameNativeTravelEntry(left:NativeTravelRow|null|undefined,right:NativeTravelRow|null|undefined):boolean {
  if(!left||!right)return !left&&!right;
  return typeof left.id==='string'&&uuid.test(left.id)&&left.id===right.id&&Boolean(left.userId)&&left.userId===right.userId&&
    left.rawPlan?.id===left.id&&right.rawPlan?.id===right.id&&sameStamp(left.updatedAt,right.updatedAt)&&sameNativeTravelPlan(left.rawPlan,right.rawPlan);
}

export function readNativeTravelRow(value:unknown,accountId:string):NativeTravelRow {
  if(!record(value)||!accountId||value.user_id!==accountId||typeof value.id!=='string'||!uuid.test(value.id)||
    typeof value.updated_at!=='string'||timestampMicros(value.updated_at)===null)throw new Error('The saved travel plan could not be read.');
  const rawPlan=clonePlan(value.plan);
  if(rawPlan.id!==value.id)throw new Error('The saved travel plan identity does not match.');
  return {id:value.id,userId:accountId,updatedAt:value.updated_at,rawPlan};
}
export function projectNativeTravelRow(row:NativeTravelRow,ownedIds:ReadonlySet<string>):NativeTravelEntry {
  // sanitizeTravelPlanForWardrobe returns shared nested objects for some
  // unchanged fields. Clone first so display actions cannot mutate the raw CAS copy.
  return {...row,plan:sanitizeTravelPlanForWardrobe(clonePlan(row.rawPlan),ownedIds)};
}
export function removedNativeTravelItemIds(entry:NativeTravelEntry):string[] {
  const referenced=(plan:TravelPlan)=>[...plan.days.flatMap(day=>day.itemIds),...plan.entries.map(value=>value.itemId),...(plan.extraItemIds??[])];
  const visible=new Set(referenced(entry.plan));
  return [...new Set(referenced(entry.rawPlan))].filter(id=>!visible.has(id));
}

export function readNativeTravelPage(value:unknown,count:unknown,accountId:string,afterId:string|null,expectedRemaining:number|null){
  if(!accountId||!Array.isArray(value)||typeof count!=='number'||!Number.isSafeInteger(count)||count<0||
    (expectedRemaining!==null&&count!==expectedRemaining)||value.length!==Math.min(count,NATIVE_TRAVEL_PAGE_SIZE)){
    throw new Error('Your complete travel plans could not be loaded.');
  }
  const rows=value.map(row=>readNativeTravelRow(row,accountId));
  let previous=afterId;
  for(const row of rows){
    if(previous!==null&&row.id<=previous)throw new Error('Travel plan pagination did not advance.');
    previous=row.id;
  }
  return {rows,remaining:count-rows.length,nextAfterId:count>rows.length?previous:null};
}
export function sortNativeTravelEntries(entries:readonly NativeTravelEntry[]):NativeTravelEntry[] {
  return [...entries].sort((a,b)=>{
    const first=timestampMicros(a.updatedAt),second=timestampMicros(b.updatedAt);
    if(first===null||second===null)throw new Error('A travel plan has no valid version.');
    return first===second?a.id.localeCompare(b.id):first>second?-1:1;
  });
}
export function nextNativeTravelStamp(previous:string,now=Date.now()):string {
  const micros=timestampMicros(previous);
  if(micros===null||!Number.isSafeInteger(now))throw new Error('The travel plan has no valid version.');
  const next=new Date(Math.max(now,Number(micros/1000n)+1)).toISOString();
  if(timestampMicros(next)===null)throw new Error('The travel plan has no valid version.');
  return next;
}

/** An explicit edit may persist the wardrobe cleanup, but a read never does.
 * Preserve unknown metadata at every editable record boundary for newer clients. */
export function nativeTravelWritePlan(value:TravelPlan,original:NativeTravelRow|null,stamp:string):TravelPlan {
  const next=clonePlan(value);
  if(timestampMicros(stamp)===null)throw new Error('The travel plan has no valid version.');
  if(!original)return clonePlan({...next,updatedAt:stamp});
  if(!sameNativeTravelEntry(original,original)||next.id!==original.id||!sameStamp(next.createdAt,original.rawPlan.createdAt)){
    throw new Error('The saved travel plan has changed.');
  }
  const raw=original.rawPlan;
  const days=new Map(raw.days.map(day=>[day.date,day]));
  const entries=new Map(raw.entries.map(entry=>[entry.itemId,entry]));
  const essentials=new Map(raw.essentials.map(entry=>[entry.id,entry]));
  return clonePlan({...raw,...next,input:{...raw.input,...next.input},createdAt:raw.createdAt,updatedAt:stamp,
    days:next.days.map(day=>({...days.get(day.date),...day})),
    entries:next.entries.map(entry=>({...entries.get(entry.itemId),...entry})),
    essentials:next.essentials.map(entry=>({...essentials.get(entry.id),...entry})),
  });
}
export function validateSavedNativeTravel(value:unknown,accountId:string,expected:TravelPlan,stamp:string):void {
  const saved=readNativeTravelRow(value,accountId);
  if(saved.id!==expected.id||!sameStamp(saved.updatedAt,stamp)||!sameNativeTravelPlan(saved.rawPlan,expected)){
    throw new Error('The saved travel plan could not be confirmed.');
  }
}
