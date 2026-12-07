import type {GarmentStatus} from '@swatchwell/outfit-engine';
import type {NativeGarment} from './native-style-data';

export type NativeRepeatDays=0|7|14|30;
export interface NativeGarmentStatusRow {id:string;userId:string;itemId:string;status:GarmentStatus;updatedAt:string}
export interface NativeRotationSetting {userId:string;repeatDays:NativeRepeatDays;updatedAt:string}
export interface NativeRotationData {accountId:string;statuses:NativeGarmentStatusRow[];setting:NativeRotationSetting|null;repeatDays:NativeRepeatDays}
export interface NativeRotationSnapshot extends NativeRotationData {wardrobe:NativeGarment[];photos:Record<string,string>}
export const NATIVE_ROTATION_PAGE_SIZE=100;

function record(value:unknown):value is Record<string,unknown>{return value!==null&&typeof value==='object'&&!Array.isArray(value);}
export function isNativeRotationId(value:unknown):value is string {
  return typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value);
}
export function isNativeGarmentStatus(value:unknown):value is GarmentStatus {
  return value==='available'||value==='laundry'||value==='unavailable'||value==='repair';
}
export function isNativeRepeatDays(value:unknown):value is NativeRepeatDays {return value===0||value===7||value===14||value===30;}
function stampMicros(value:unknown):bigint|null {
  if(typeof value!=='string'||value.startsWith('0000-'))return null;
  const match=/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?(Z|[+-]\d{2}:\d{2})$/.exec(value);
  if(!match)return null;
  const wall=Date.parse(match[1]+'Z'),instant=Date.parse(match[1]+match[3]);
  if(!Number.isFinite(wall)||new Date(wall).toISOString().slice(0,19)!==match[1]||!Number.isFinite(instant))return null;
  return BigInt(instant)*1000n+BigInt((match[2]??'').padEnd(6,'0'));
}
function sameStamp(left:unknown,right:unknown):boolean {
  const stamp=stampMicros(left);return stamp!==null&&stamp===stampMicros(right);
}
function validStatus(value:unknown):value is NativeGarmentStatusRow {
  return record(value)&&isNativeRotationId(value.id)&&isNativeRotationId(value.userId)&&typeof value.itemId==='string'&&
    isNativeGarmentStatus(value.status)&&stampMicros(value.updatedAt)!==null;
}
function validSetting(value:unknown):value is NativeRotationSetting {
  return record(value)&&isNativeRotationId(value.userId)&&isNativeRepeatDays(value.repeatDays)&&stampMicros(value.updatedAt)!==null;
}
export function sameNativeGarmentStatus(left:NativeGarmentStatusRow|null|undefined,right:NativeGarmentStatusRow|null|undefined):boolean {
  if(!left||!right)return !left&&!right;
  return validStatus(left)&&validStatus(right)&&left.id===right.id&&left.userId===right.userId&&left.itemId===right.itemId&&
    left.status===right.status&&sameStamp(left.updatedAt,right.updatedAt);
}
export function sameNativeRotationSetting(left:NativeRotationSetting|null|undefined,right:NativeRotationSetting|null|undefined):boolean {
  if(!left||!right)return !left&&!right;
  return validSetting(left)&&validSetting(right)&&left.userId===right.userId&&left.repeatDays===right.repeatDays&&sameStamp(left.updatedAt,right.updatedAt);
}
export function readNativeGarmentStatus(value:unknown,accountId:string):NativeGarmentStatusRow {
  if(!record(value)||!isNativeRotationId(accountId)||value.user_id!==accountId||!isNativeRotationId(value.id)||
    typeof value.item_id!=='string'||!isNativeGarmentStatus(value.status)||typeof value.updated_at!=='string'||stampMicros(value.updated_at)===null){
    throw new Error('Garment availability could not be read.');
  }
  // Old/orphan item references remain part of the complete snapshot. The UI
  // shows current owned garments; reading never silently cleans up old rows.
  return {id:value.id,userId:accountId,itemId:value.item_id,status:value.status,updatedAt:value.updated_at};
}
export function readNativeRotationSetting(value:unknown,accountId:string):NativeRotationSetting|null {
  if(!isNativeRotationId(accountId))throw new Error('Account changed.');
  if(value===null)return null;
  if(!record(value)||value.user_id!==accountId||!isNativeRepeatDays(value.repeat_days)||typeof value.updated_at!=='string'||stampMicros(value.updated_at)===null){
    throw new Error('Your outfit rotation preference could not be read.');
  }
  return {userId:accountId,repeatDays:value.repeat_days,updatedAt:value.updated_at};
}
export function readNativeGarmentStatusPage(value:unknown,count:unknown,accountId:string,afterId:string|null,expectedRemaining:number|null){
  if(!isNativeRotationId(accountId)||!Array.isArray(value)||typeof count!=='number'||!Number.isSafeInteger(count)||count<0||
    (afterId===null)!==(expectedRemaining===null)||(afterId!==null&&!isNativeRotationId(afterId))||
    (expectedRemaining!==null&&(!Number.isSafeInteger(expectedRemaining)||expectedRemaining<1||count!==expectedRemaining))||
    value.length!==Math.min(count,NATIVE_ROTATION_PAGE_SIZE))throw new Error('Your complete garment availability could not be loaded.');
  const rows=value.map(row=>readNativeGarmentStatus(row,accountId));
  let previous=afterId;
  for(const row of rows){
    if(previous!==null&&row.id<=previous)throw new Error('Garment availability pagination did not advance.');
    previous=row.id;
  }
  return {rows,remaining:count-rows.length,nextAfterId:count>rows.length?previous:null};
}
export function validateNativeRotationSnapshot(value:NativeRotationSnapshot,accountId:string):void {
  if(!record(value)||!isNativeRotationId(accountId)||value.accountId!==accountId||!Array.isArray(value.statuses)||!Array.isArray(value.wardrobe)||
    !(value.setting===null||(validSetting(value.setting)&&value.setting.userId===accountId))||
    value.repeatDays!==(value.setting?.repeatDays??7))throw new Error('Reload your rotation before making a change.');
  const ids=new Set<string>(),items=new Set<string>();
  for(const row of value.statuses){
    if(!validStatus(row)||row.userId!==accountId||ids.has(row.id)||items.has(row.itemId))throw new Error('Reload your garment availability before making a change.');
    ids.add(row.id);items.add(row.itemId);
  }
}
/** These tables have no server revision or timestamp trigger. Advance our
 * timestamp and compare the old full row, without claiming a global version. */
export function nextNativeRotationStamp(previous:string|null,now=Date.now()):string {
  const micros=previous===null?null:stampMicros(previous);
  if((previous!==null&&micros===null)||!Number.isSafeInteger(now))throw new Error('The saved preference has no valid timestamp.');
  const next=new Date(micros===null?now:Math.max(now,Number(micros/1000n)+1)).toISOString();
  if(stampMicros(next)===null)throw new Error('The saved preference has no valid timestamp.');
  return next;
}
