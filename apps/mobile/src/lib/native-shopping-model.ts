import {isValidHex,normalizeHex} from '@swatchwell/color-engine';
import {MAX_EXTRA_COLORS,SHORTLIST_LIMIT,normalizeShoppingItem,readShortlistRow,validateDraft,type ShoppingDraft,type ShoppingItem} from '@swatchwell/outfit-engine';

export interface NativeShoppingEntry {id:string;item:ShoppingItem;updatedAt:string}

/** Preserve Postgres microseconds in version comparisons and request filters. */
function timestampMicros(value:unknown):bigint|null {
  if(typeof value!=='string')return null;
  const match=/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?(Z|[+-]\d{2}:\d{2})$/.exec(value);
  if(!match)return null;
  const wallTime=Date.parse(match[1]+'Z');
  if(!Number.isFinite(wallTime)||new Date(wallTime).toISOString().slice(0,19)!==match[1])return null;
  const seconds=Date.parse(match[1]+match[3]);
  if(!Number.isFinite(seconds))return null;
  return BigInt(seconds)*1000n+BigInt((match[2]??'').padEnd(6,'0'));
}
function sameStamp(left:unknown,right:unknown):boolean {
  const stamp=timestampMicros(left);
  return stamp!==null&&stamp===timestampMicros(right);
}

export function resolveNativeShoppingDraft(draft:ShoppingDraft,pendingColour:string):ShoppingItem|null {
  const item=validateDraft(draft),pending=pendingColour.trim();
  if(!item||!pending)return item;
  if(!isValidHex(pending))return null;
  const colour=normalizeHex(pending);
  if(colour===item.color||item.extraColors.includes(colour))return item;
  if(item.extraColors.length>=MAX_EXTRA_COLORS)return null;
  return normalizeShoppingItem({...item,extraColors:[...item.extraColors,colour]});
}

export function sameNativeShoppingItem(left:ShoppingItem,right:ShoppingItem):boolean {
  const a=normalizeShoppingItem(left),b=normalizeShoppingItem(right);
  return Boolean(a&&b&&JSON.stringify({...a,extraColors:[...a.extraColors].sort()})===
    JSON.stringify({...b,extraColors:[...b.extraColors].sort()}));
}
export function sameNativeShoppingEntry(left:NativeShoppingEntry|null|undefined,right:NativeShoppingEntry|null|undefined):boolean {
  if(!left||!right)return !left&&!right;
  return typeof left.id==='string'&&Boolean(left.id.trim())&&left.id===right.id&&
    sameStamp(left.updatedAt,right.updatedAt)&&sameNativeShoppingItem(left.item,right.item);
}

export function readNativeShoppingEntry(value:unknown,accountId:string):NativeShoppingEntry {
  const saved=readShortlistRow(value,accountId);
  if(!saved||!value||typeof value!=='object'||Array.isArray(value)||!('updated_at' in value)||
    timestampMicros(value.updated_at)===null)throw new Error('A saved shopping item could not be read.');
  return {...saved,updatedAt:value.updated_at as string};
}

export function readNativeShoppingList(value:unknown,count:unknown,accountId:string):{shortlist:NativeShoppingEntry[];shortlistCount:number} {
  if(!accountId||!Array.isArray(value)||typeof count!=='number'||!Number.isSafeInteger(count)||count<0||
    value.length!==Math.min(count,SHORTLIST_LIMIT))throw new Error('Your complete shopping shortlist could not be loaded.');
  const shortlist=value.map(row=>readNativeShoppingEntry(row,accountId));
  if(new Set(shortlist.map(entry=>entry.id)).size!==shortlist.length)throw new Error('A saved shopping item was duplicated.');
  return {shortlist,shortlistCount:count};
}

/** A native edit always advances its timestamp, even with a slow device clock
 * or two edits in the same millisecond. The original raw value stays the filter. */
export function nextNativeShoppingStamp(previous:string,now=Date.now()):string {
  const previousMicros=timestampMicros(previous);
  if(previousMicros===null||!Number.isSafeInteger(now))throw new Error('The saved shopping item has no valid version.');
  const next=new Date(Math.max(now,Number(previousMicros/1000n)+1)).toISOString();
  if(timestampMicros(next)===null)throw new Error('The saved shopping item has no valid version.');
  return next;
}

export function validateSavedNativeShopping(value:unknown,accountId:string,item:ShoppingItem,original:NativeShoppingEntry|null,stamp:string|null):NativeShoppingEntry {
  const saved=readNativeShoppingEntry(value,accountId);
  if(!sameNativeShoppingItem(item,saved.item)||(original&&saved.id!==original.id)||
    (original&&(!stamp||!sameStamp(stamp,saved.updatedAt)||sameStamp(original.updatedAt,saved.updatedAt)))){
    throw new Error('The saved shopping item could not be confirmed.');
  }
  return saved;
}
