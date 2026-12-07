import type {GarmentWearEvent} from '@swatchwell/outfit-engine';
import type {NativeGarment} from './native-style-data';

export const NATIVE_WEAR_PAGE_SIZE=250;
export interface NativeOutfitWear {id:string;item_ids:string[];outfit_name:string|null;worn_on:string;created_at:string}
export interface NativeWearInput {wornOn:string;name:string;itemIds:string[]}
export interface NativeWearDraft {
  key:number;kind:'outfit'|'garment'|'move';input:NativeWearInput;initial:NativeWearInput;
  original:NativeOutfitWear|null;revision:number;entryId:string|null;submitted:NativeWearInput|null;
  open:boolean;reviewRequired:boolean;problem:'uncertain'|'changed'|'plannerLinked'|null;
}
export interface NativeWearSnapshot {
  accountId:string;revision:number;outfits:NativeOutfitWear[];garments:GarmentWearEvent[];
  wardrobe:NativeGarment[];photos:Record<string,string>;
}
export type NativeWearCommand=
  |{action:'outfit_add';entryId:string;itemIds:string[];name:string|null;wornOn:string}
  |{action:'outfit_move';entryId:string;wornOn:string}
  |{action:'outfit_remove'|'garment_remove';entryId:string}
  |{action:'manual_add';itemIds:string[];wornOn:string}
  |{action:'garment_reset'};
export type NativeWearResult=
  |{status:'applied';revision:number;legacyPreserved:boolean}
  |{status:'plannerLinked'|'changed';revision:number};
export type NativeWearKind='outfit'|'garment';
interface NativeWearRows {outfit:NativeOutfitWear;garment:GarmentWearEvent}
export interface NativeWearPage<K extends NativeWearKind> {revision:number;rows:NativeWearRows[K][];nextAfterId:string|null}

function record(value:unknown):value is Record<string,unknown>{
  return value!==null&&typeof value==='object'&&!Array.isArray(value);
}
export function isNativeWearId(value:unknown):value is string {
  return typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value);
}
function revision(value:unknown):value is number {
  return typeof value==='number'&&Number.isSafeInteger(value)&&value>=0;
}
function calendarDate(value:unknown):value is string {
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value.startsWith('0000-'))return false;
  const parsed=Date.parse(value+'T00:00:00Z');
  return Number.isFinite(parsed)&&new Date(parsed).toISOString().slice(0,10)===value;
}
function timestamp(value:unknown):value is string {
  if(typeof value!=='string')return false;
  const match=/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/.exec(value);
  if(!match||!calendarDate(value.slice(0,10)))return false;
  const wallTime=Date.parse(match[1]+'Z');
  return Number.isFinite(wallTime)&&new Date(wallTime).toISOString().slice(0,19)===match[1]&&Number.isFinite(Date.parse(value));
}
export function localNativeWearDate(now=new Date()):string {
  return String(now.getFullYear()).padStart(4,'0')+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');
}
/** Creation/edit controls share the web's local-today limit. Stored dates are
 * parsed separately, so a historical future date can still be viewed/removed. */
export function isNativeWearDate(value:string,today=localNativeWearDate()):boolean {
  return calendarDate(value)&&calendarDate(today)&&value<=today;
}
function newItemIds(value:unknown,wardrobe:readonly NativeGarment[]):value is string[] {
  if(!Array.isArray(value)||value.length<1||value.length>64)return false;
  const owned=new Set(wardrobe.map(garment=>garment.item.id));
  return value.every(id=>typeof id==='string'&&id.length>=1&&id.length<=200&&Boolean(id.trim())&&
    !/[\u0000-\u001f\u007f]/.test(id)&&owned.has(id))&&new Set(value).size===value.length;
}
function newName(value:unknown):value is string|null {
  return value===null||(typeof value==='string'&&value.length<=2000&&!/[\u0000-\u001f\u007f]/.test(value));
}
export function validateNativeWearInput(input:NativeWearInput,wardrobe:readonly NativeGarment[],today=localNativeWearDate()):NativeWearInput|null {
  if(!record(input)||typeof input.name!=='string'||!newName(input.name)||typeof input.wornOn!=='string'||
    !isNativeWearDate(input.wornOn,today)||!newItemIds(input.itemIds,wardrobe))return null;
  return {wornOn:input.wornOn,name:input.name.trim(),itemIds:[...input.itemIds]};
}

function readGarment(value:unknown):GarmentWearEvent {
  if(!record(value)||!isNativeWearId(value.id)||typeof value.item_id!=='string'||!calendarDate(value.worn_on)){
    throw new Error('A garment wear record could not be read.');
  }
  return {id:value.id,item_id:value.item_id,worn_on:value.worn_on};
}
function readOutfit(value:unknown):NativeOutfitWear {
  if(!record(value)||!isNativeWearId(value.id)||!calendarDate(value.worn_on)||!timestamp(value.created_at)||
    !Array.isArray(value.item_ids)||value.item_ids.length===0||!value.item_ids.every(id=>typeof id==='string')||
    !(value.outfit_name===null||typeof value.outfit_name==='string'))throw new Error('An outfit wear record could not be read.');
  // Legacy records predate today's write bounds. Preserve their complete
  // strings and repeated/missing item references instead of changing history.
  return {id:value.id,item_ids:[...value.item_ids],outfit_name:value.outfit_name,worn_on:value.worn_on,created_at:value.created_at};
}
export function sameNativeGarmentWear(left:GarmentWearEvent|null|undefined,right:GarmentWearEvent|null|undefined):boolean {
  if(!left||!right)return !left&&!right;
  try{
    const a=readGarment(left),b=readGarment(right);
    return a.id===b.id&&a.item_id===b.item_id&&a.worn_on===b.worn_on;
  }catch{return false;}
}
export function sameNativeOutfitWear(left:NativeOutfitWear|null|undefined,right:NativeOutfitWear|null|undefined):boolean {
  if(!left||!right)return !left&&!right;
  try{
    const a=readOutfit(left),b=readOutfit(right);
    return a.id===b.id&&a.outfit_name===b.outfit_name&&a.worn_on===b.worn_on&&a.created_at===b.created_at&&
      a.item_ids.length===b.item_ids.length&&a.item_ids.every((id,index)=>id===b.item_ids[index]);
  }catch{return false;}
}
export function completedNativeWearDraft(draft:NativeWearDraft|null,snapshot:NativeWearSnapshot|null):string|null {
  if(!draft?.submitted||!snapshot)return null;
  if(draft.kind==='outfit'){
    const saved=snapshot.outfits.find(entry=>entry.id===draft.entryId);
    return saved?'An outfit for this draft is already recorded on '+saved.worn_on+'. Open the history to review the saved pieces.':null;
  }
  // An aggregate garment/day can predate this manual save. Its presence does
  // not expose manual_support or confirm this action; only an applied ack can.
  if(draft.kind==='garment')return null;
  const saved=snapshot.outfits.find(entry=>entry.id===draft.original?.id);
  return saved?.worn_on===draft.submitted.wornOn?'This outfit is now recorded for '+saved.worn_on+'. Review its saved record before making further changes.':null;
}
export function readNativeWearRevisionResult(value:unknown):number {
  if(!record(value)||value.status!=='ok'||!revision(value.revision))throw new Error('Wear history unavailable.');
  return value.revision;
}
export function readNativeWearPage<K extends NativeWearKind>(kind:K,value:unknown,expectedRevision:number|null,afterId:string|null):NativeWearPage<K> {
  const version=readNativeWearRevisionResult(value);
  if(!record(value)||(kind!=='outfit'&&kind!=='garment')||
    (expectedRevision===null)!==(afterId===null)||(expectedRevision!==null&&(!revision(expectedRevision)||version!==expectedRevision))||
    (afterId!==null&&!isNativeWearId(afterId))||!Array.isArray(value.rows)||value.rows.length>NATIVE_WEAR_PAGE_SIZE||
    (afterId!==null&&value.rows.length===0)){
    throw new Error('Wear history changed. Reload the complete history.');
  }
  const rows:NativeWearRows[K][]=[];
  let previous=afterId;
  for(const raw of value.rows){
    const row=(kind==='outfit'?readOutfit(raw):readGarment(raw)) as NativeWearRows[K];
    if(previous!==null&&row.id<=previous)throw new Error('Wear history was duplicated or out of order.');
    rows.push(row);previous=row.id;
  }
  const cursor=value.nextAfterId;
  if(cursor!==null&&(!isNativeWearId(cursor)||rows.length!==NATIVE_WEAR_PAGE_SIZE||cursor!==previous||cursor===afterId)){
    throw new Error('The complete wear history could not be loaded.');
  }
  return {revision:version,rows,nextAfterId:cursor};
}
export function sortNativeWearRows<T extends {id:string;worn_on:string}>(rows:readonly T[]):T[] {
  return [...rows].sort((a,b)=>a.worn_on===b.worn_on?(a.id<b.id?1:a.id>b.id?-1:0):(a.worn_on<b.worn_on?1:-1));
}
function shape(value:Record<string,unknown>,keys:readonly string[]):boolean {
  const actual=Object.keys(value);
  return actual.length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
}
/** Bind the action to the complete account snapshot, including the selected
 * target. Revisions protect it again at the server; never refresh and replay. */
export function validateNativeWearCommand(snapshot:NativeWearSnapshot,value:NativeWearCommand,today=localNativeWearDate()):NativeWearCommand {
  if(!record(snapshot)||!isNativeWearId(snapshot.accountId)||!revision(snapshot.revision)||snapshot.revision===Number.MAX_SAFE_INTEGER||
    !Array.isArray(snapshot.outfits)||!Array.isArray(snapshot.garments)||!Array.isArray(snapshot.wardrobe)||!record(value)){
    throw new Error('Reload wear history before making a change.');
  }
  const entryId='entryId' in value?value.entryId:null;
  if(value.action==='outfit_add'&&shape(value,['action','entryId','itemIds','name','wornOn'])&&isNativeWearId(entryId)&&
    !snapshot.outfits.some(row=>row.id===entryId)&&newItemIds(value.itemIds,snapshot.wardrobe)&&newName(value.name)&&
    typeof value.wornOn==='string'&&isNativeWearDate(value.wornOn,today)){
    return {action:'outfit_add',entryId,itemIds:[...value.itemIds],name:value.name,wornOn:value.wornOn};
  }
  if(value.action==='manual_add'&&shape(value,['action','itemIds','wornOn'])&&newItemIds(value.itemIds,snapshot.wardrobe)&&
    value.itemIds.length===1&&typeof value.wornOn==='string'&&isNativeWearDate(value.wornOn,today)){
    return {action:'manual_add',itemIds:[...value.itemIds],wornOn:value.wornOn};
  }
  if(value.action==='outfit_move'&&shape(value,['action','entryId','wornOn'])&&isNativeWearId(entryId)&&
    typeof value.wornOn==='string'&&isNativeWearDate(value.wornOn,today)&&snapshot.outfits.some(row=>row.id===entryId&&sameNativeOutfitWear(row,row))){
    return {action:'outfit_move',entryId,wornOn:value.wornOn};
  }
  if(value.action==='outfit_remove'&&shape(value,['action','entryId'])&&isNativeWearId(entryId)&&
    snapshot.outfits.some(row=>row.id===entryId&&sameNativeOutfitWear(row,row)))return {action:'outfit_remove',entryId};
  if(value.action==='garment_remove'&&shape(value,['action','entryId'])&&isNativeWearId(entryId)&&
    snapshot.garments.some(row=>row.id===entryId&&sameNativeGarmentWear(row,row)))return {action:'garment_remove',entryId};
  if(value.action==='garment_reset'&&shape(value,['action']))return {action:'garment_reset'};
  throw new Error('The wear change is invalid or its history record has changed.');
}
export function readNativeWearMutationResult(value:unknown,expectedRevision:number,entryId:string|null):NativeWearResult {
  if(!record(value)||!revision(expectedRevision)||!revision(value.revision))throw new Error('The wear change could not be confirmed.');
  if(value.status==='applied'&&value.revision===expectedRevision+1&&value.entryId===entryId&&typeof value.legacyPreserved==='boolean'){
    return {status:'applied',revision:value.revision,legacyPreserved:value.legacyPreserved};
  }
  if(value.status==='conflict'&&value.revision!==expectedRevision)return {status:'changed',revision:value.revision};
  if(value.status==='not_found'&&value.revision===expectedRevision)return {status:'changed',revision:value.revision};
  if(value.status==='planner_linked'&&value.revision===expectedRevision)return {status:'plannerLinked',revision:value.revision};
  throw new Error('The wear change could not be confirmed.');
}
