import type {GarmentWearEvent} from '@swatchwell/outfit-engine';
import {requireNativePremium} from './native-premium';
import type {PlanStamp} from './native-week-model';

export interface WearPage {revision:number;rows:GarmentWearEvent[];nextAfterId:string|null}
function isRecord(value:unknown):value is Record<string,unknown>{
  return value!==null&&typeof value==='object'&&!Array.isArray(value);
}
export function readWearRevision(data:unknown):number{
  if(!isRecord(data)||data.status!=='ok'||typeof data.revision!=='number'||!Number.isSafeInteger(data.revision)||data.revision<0)throw new Error('Wear history unavailable.');
  return data.revision;
}
export function parseGarmentWearPage(value:unknown,expectedRevision:number|null,afterId:string|null):WearPage{
  const revision=readWearRevision(value);
  if(!isRecord(value)||(expectedRevision!==null&&revision!==expectedRevision)||!Array.isArray(value.rows)||value.rows.length>250)throw new Error('Wear history changed.');
  const rows:GarmentWearEvent[]=[];
  let previous=afterId;
  for(const row of value.rows){
    if(!isRecord(row)||typeof row.id!=='string'||!row.id||(previous!==null&&row.id<=previous)||typeof row.item_id!=='string'||!row.item_id||typeof row.worn_on!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(row.worn_on))throw new Error('Invalid wear history.');
    const date=Date.parse(row.worn_on+'T00:00:00Z');
    if(!Number.isFinite(date)||new Date(date).toISOString().slice(0,10)!==row.worn_on)throw new Error('Invalid wear date.');
    rows.push({id:row.id,item_id:row.item_id,worn_on:row.worn_on});previous=row.id;
  }
  const cursor=value.nextAfterId;
  if(cursor!==null&&(typeof cursor!=='string'||rows.length!==250||cursor!==previous||cursor===afterId))throw new Error('Invalid history cursor.');
  return {revision,rows,nextAfterId:cursor};
}
type Verified=Awaited<ReturnType<typeof requireNativePremium>>;
async function invoke(verified:Verified,accountId:string,body:Record<string,unknown>){
  const {data,error}=await verified.client.functions.invoke('wear-history-mutate',{
    body:{...body,expectedUserId:accountId},headers:{Authorization:'Bearer '+verified.token},
  });
  if(error)throw error;
  return data as unknown;
}
export async function readNativeWearRevision(verified:Verified,accountId:string):Promise<number>{
  return readWearRevision(await invoke(verified,accountId,{action:'revision'}));
}
export async function loadNativeGarmentWear(verified:Verified,accountId:string,current:()=>boolean){
  let revision:number|null=null,afterId:string|null=null;
  const rows:GarmentWearEvent[]=[];
  for(let page=0;page<400;page++){
    if(!current())throw new Error('Account changed.');
    const {data:{session},error}=await verified.client.auth.getSession();
    if(error||session?.user.id!==accountId||!session.user.email_confirmed_at||!current())throw new Error('Account changed.');
    // Use the current access token for this exact owner, not a token belonging
    // to a different account after a refresh or sign-out.
    const next=parseGarmentWearPage(await invoke({...verified,token:session.access_token},accountId,{action:'page',kind:'garment',expectedRevision:revision,afterId}),revision,afterId);
    if(!current())throw new Error('Account changed.');
    rows.push(...next.rows);revision=next.revision;
    if(next.nextAfterId===null)return {revision,rows};
    afterId=next.nextAfterId;
  }
  throw new Error('Wear history is too large to load safely.');
}
export type NativePlannerWearCommand=
  |{action:'planner_mark';entryId:string;itemIds:string[];name:string|null;wornOn:string}
  |{action:'planner_undo';wornOn:string};
export function secureWearEntryId():string{
  // IDs are generated with the device's secure random source. If that source
  // is unavailable, do not fabricate one or submit a partial wear operation.
  if(typeof globalThis.crypto?.randomUUID==='function')return globalThis.crypto.randomUUID();
  if(typeof globalThis.crypto?.getRandomValues!=='function')throw new Error('Secure wear logging is unavailable on this device build.');
  const bytes=globalThis.crypto.getRandomValues(new Uint8Array(16));
  bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
  const hex=[...bytes].map(value=>value.toString(16).padStart(2,'0')).join('');
  return hex.slice(0,8)+'-'+hex.slice(8,12)+'-'+hex.slice(12,16)+'-'+hex.slice(16,20)+'-'+hex.slice(20);
}
export function validateWearMutation(value:unknown,expectedRevision:number,entryId:string|null){
  if(!isRecord(value)||value.status!=='applied'||value.revision!==expectedRevision+1||value.entryId!==entryId||typeof value.legacyPreserved!=='boolean')throw new Error('Wear change could not be confirmed.');
  return {legacyPreserved:value.legacyPreserved};
}
export async function mutateNativePlannerWear(verified:Verified,accountId:string,stamp:PlanStamp,revision:number,command:NativePlannerWearCommand){
  const data=await invoke(verified,accountId,{...command,expectedRevision:revision,planId:stamp.id,planRevision:stamp.revision});
  return validateWearMutation(data,revision,command.action==='planner_mark'?command.entryId:null);
}
