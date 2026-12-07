import {parsePrice} from '@swatchwell/outfit-engine';
import type {WardrobeMutation} from '@swatchwell/shared';

export interface NativeWardrobeDraft {
  readonly ownerId:string;
  readonly id:string;
  readonly previous:Readonly<Record<string,unknown>>|null;
  readonly priceText:string;
  readonly notesText:string;
  readonly priceNeedsReview:boolean;
  readonly notesNeedReview:boolean;
}

export interface NativeWardrobeDetailsInput {
  readonly purchasePrice:string;
  readonly notes:string;
  readonly priceChanged:boolean;
  readonly notesChanged:boolean;
}

function record(value:unknown):value is Record<string,unknown> {
  return value!==null&&typeof value==='object'&&!Array.isArray(value);
}

// Cloud wardrobe values are JSON. Clone without changing historical field
// values; unsupported values must fail instead of being silently serialized away.
function detached(value:unknown,ancestors=new Set<object>()):unknown {
  if(value===null||value===undefined||typeof value==='string'||typeof value==='boolean')return value;
  if(typeof value==='number'&&Number.isFinite(value))return value;
  if(typeof value!=='object'||ancestors.has(value))throw new Error('This saved garment contains unsupported data. Refresh your wardrobe before editing it.');
  const prototype=Object.getPrototypeOf(value);
  if(!Array.isArray(value)&&prototype!==Object.prototype&&prototype!==null)throw new Error('This saved garment contains unsupported data. Refresh your wardrobe before editing it.');
  ancestors.add(value);
  const copied=Array.isArray(value)
    ?value.map(entry=>detached(entry,ancestors))
    :Object.fromEntries(Object.entries(value).map(([key,entry])=>[key,detached(entry,ancestors)]));
  ancestors.delete(value);
  return copied;
}

function garmentCopy(value:unknown,id:string):Record<string,unknown> {
  if(!record(value)||!Object.hasOwn(value,'id')||value.id!==id)throw new Error('The garment no longer matches this draft. Close the editor and refresh your wardrobe.');
  return detached(value) as Record<string,unknown>;
}

function requireIdentity(ownerId:string,id:string):void {
  if(typeof ownerId!=='string'||!ownerId.trim())throw new Error('Sign in before editing your wardrobe.');
  if(typeof id!=='string'||!id.trim())throw new Error('This garment has no valid identifier. Refresh your wardrobe.');
}

export function captureNativeWardrobeDraft(ownerId:string,id:string,previous:unknown|null):NativeWardrobeDraft {
  requireIdentity(ownerId,id);
  const captured=previous===null?null:garmentCopy(previous,id);
  const price=captured?.purchasePrice,notes=captured?.notes;
  const priceText=typeof price==='number'||typeof price==='string'?String(price):'';
  const cents=typeof price==='number'?parsePrice(priceText):undefined;
  return {
    ownerId,id,previous:captured,priceText,notesText:typeof notes==='string'?notes:'',
    priceNeedsReview:price!==undefined&&(typeof price!=='number'||typeof cents!=='number'||cents/100!==price),
    notesNeedReview:notes!==undefined&&(typeof notes!=='string'||notes.length>300),
  };
}

function preserveField(next:Record<string,unknown>,previous:Readonly<Record<string,unknown>>,field:'purchasePrice'|'notes'):void {
  if(Object.hasOwn(previous,field))next[field]=detached(previous[field]);
  else delete next[field];
}

/** Use the original editor snapshot as the conflict baseline. Only an explicit
 * detail change replaces legacy values; a new garment validates both fields. */
export function buildNativeWardrobeMutation(
  draft:NativeWardrobeDraft,
  serializedKnownFields:Readonly<Record<string,unknown>>,
  details:NativeWardrobeDetailsInput,
  touch=false,
):WardrobeMutation {
  requireIdentity(draft.ownerId,draft.id);
  const previous=draft.previous===null?null:garmentCopy(draft.previous,draft.id);
  const known=garmentCopy(serializedKnownFields,draft.id);
  const next={...(previous?detached(previous) as Record<string,unknown>:{}),...known};
  // The existing form represents removal of these optional fields by omission.
  for(const field of ['pattern','sourceUrl'] as const){
    if(!Object.hasOwn(known,field)||known[field]===undefined)delete next[field];
  }
  if(typeof details.purchasePrice!=='string'||typeof details.notes!=='string'||
    typeof details.priceChanged!=='boolean'||typeof details.notesChanged!=='boolean')throw new Error('The wardrobe details could not be read. Review the price and notes before saving.');

  if(previous===null||details.priceChanged){
    const cents=parsePrice(details.purchasePrice);
    if(cents===undefined)throw new Error('Enter a purchase price from 0 to 1,000,000 euros, using at most two decimal places.');
    if(cents===null)delete next.purchasePrice;
    else next.purchasePrice=cents/100;
  }else preserveField(next,previous,'purchasePrice');

  if(previous===null||details.notesChanged){
    const notes=details.notes.trim();
    if(notes.length>300)throw new Error('Keep notes to 300 characters or fewer.');
    next.notes=notes;
  }else preserveField(next,previous,'notes');

  return {id:draft.id,previous,next,touch};
}
