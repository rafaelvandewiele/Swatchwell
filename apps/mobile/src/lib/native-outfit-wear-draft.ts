import type {ClothingItem} from '@swatchwell/shared';
import {validPhotoSegment} from './native-style-data';
import {isNativeWearDate,localNativeWearDate,type NativeWearInput} from './native-wear-model';

/** Create a detached, bounded input from a currently owned recommendation. */
export function seedNativeOutfitWearInput(items:readonly Pick<ClothingItem,'id'|'name'>[],owned:readonly Pick<ClothingItem,'id'>[],wornOn=localNativeWearDate()):NativeWearInput|null{
  if(!Array.isArray(items)||!Array.isArray(owned)||!isNativeWearDate(wornOn))return null;
  const ownedIds=new Set(owned.filter(item=>item&&validPhotoSegment(item.id)).map(item=>item.id));
  const itemIds:string[]=[],names:string[]=[];
  for(const item of items){
    if(!item||!validPhotoSegment(item.id)||!ownedIds.has(item.id)||typeof item.name!=='string')return null;
    if(itemIds.includes(item.id))continue;
    itemIds.push(item.id);
    if(itemIds.length>64)return null;
    names.push(item.name.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,2000));
  }
  if(itemIds.length===0)return null;
  let name=names.filter(Boolean).join(' + ').slice(0,2000);
  const last=name.charCodeAt(name.length-1);
  if(last>=0xd800&&last<=0xdbff)name=name.slice(0,-1);
  return {wornOn,name:name.trim(),itemIds};
}
