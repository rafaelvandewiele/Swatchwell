import type {GarmentStatus} from '@swatchwell/outfit-engine';
import {requireNativePremium} from './native-premium';
import {normalizeNativeWardrobe,type NativeGarment} from './native-style-data';
import {loadNativePremiumPhotos} from './native-premium-data';
import {NATIVE_ROTATION_PAGE_SIZE,isNativeGarmentStatus,isNativeRepeatDays,isNativeRotationId,nextNativeRotationStamp,
  readNativeGarmentStatus,readNativeGarmentStatusPage,readNativeRotationSetting,sameNativeGarmentStatus,sameNativeRotationSetting,
  validateNativeRotationSnapshot,type NativeGarmentStatusRow,type NativeRepeatDays,type NativeRotationData,type NativeRotationSnapshot} from './native-rotation-model';
export type {NativeGarmentStatusRow,NativeRepeatDays,NativeRotationData,NativeRotationSetting,NativeRotationSnapshot} from './native-rotation-model';

type Verified=Awaited<ReturnType<typeof requireNativePremium>>;
const statusColumns='id,user_id,item_id,status,updated_at';
const settingColumns='user_id,repeat_days,updated_at';
function ensureCurrent(accountId:string,current:()=>boolean){if(!isNativeRotationId(accountId)||!current())throw new Error('Account changed.');}
async function sameSession(verified:Verified,accountId:string,current:()=>boolean){
  ensureCurrent(accountId,current);
  if(!verified.plan.premium)throw new Error('Premium access unavailable.');
  if(verified.accountId!==accountId)throw new Error('Account changed.');
  const {data:{session},error}=await verified.auth.getSession();
  ensureCurrent(accountId,current);
  if(error||session?.user.id!==accountId||!session.user.email_confirmed_at||!session.access_token)throw new Error('Account changed.');
}
function readWardrobe(value:unknown,accountId:string):NativeGarment[]{
  if(value===null)return [];
  if(!value||typeof value!=='object'||Array.isArray(value)||!('user_id' in value)||value.user_id!==accountId||
    !('wardrobe' in value)||!Array.isArray(value.wardrobe))throw new Error('Your wardrobe could not be read.');
  return normalizeNativeWardrobe(value.wardrobe);
}
export async function loadNativeGarmentStatuses(verified:Verified,accountId:string,current:()=>boolean){
  const rows:NativeGarmentStatusRow[]=[],seenItems=new Set<string>();
  let afterId:string|null=null,remaining:number|null=null;
  for(let page=0;page<400;page++){
    await sameSession(verified,accountId,current);
    let query=verified.client.from('user_garment_statuses').select(statusColumns,{count:'exact'}).eq('user_id',accountId);
    if(afterId!==null)query=query.gt('id',afterId);
    const result=await query.order('id',{ascending:true}).limit(NATIVE_ROTATION_PAGE_SIZE);
    ensureCurrent(accountId,current);
    if(result.error)throw result.error;
    const next=readNativeGarmentStatusPage(result.data,result.count,accountId,afterId,remaining);
    for(const row of next.rows){
      if(seenItems.has(row.itemId))throw new Error('A garment availability record was duplicated.');
      seenItems.add(row.itemId);
    }
    rows.push(...next.rows);afterId=next.nextAfterId;remaining=next.remaining;
    if(afterId===null)return rows;
  }
  throw new Error('Garment availability is too large to load safely.');
}
/** The caller verifies Premium before and after the joined operation. Status
 * pages and settings are separate reads, not a transaction/revision snapshot. */
export async function loadNativeRotationData(verified:Verified,accountId:string,current:()=>boolean):Promise<NativeRotationData>{
  await sameSession(verified,accountId,current);
  let active=true;
  const reading=()=>active&&current();
  try{
    const [statuses,setting]=await Promise.all([
      loadNativeGarmentStatuses(verified,accountId,reading),
      verified.client.from('user_outfit_rotation_settings').select(settingColumns).eq('user_id',accountId).maybeSingle(),
    ]);
    ensureCurrent(accountId,reading);
    if(setting.error)throw setting.error;
    const parsed=readNativeRotationSetting(setting.data,accountId);
    await sameSession(verified,accountId,reading);
    return {accountId,statuses,setting:parsed,repeatDays:parsed?.repeatDays??7};
  }finally{active=false;}
}
export async function loadNativeRotation(accountId:string,current:()=>boolean):Promise<NativeRotationSnapshot>{
  ensureCurrent(accountId,current);
  const verified=await requireNativePremium(accountId,current);
  ensureCurrent(accountId,current);
  let active=true;
  const reading=()=>active&&current();
  try{
    const [rotation,style]=await Promise.all([
      loadNativeRotationData(verified,accountId,reading),
      verified.client.from('user_style_data').select('user_id,wardrobe').eq('user_id',accountId).maybeSingle(),
    ]);
    ensureCurrent(accountId,reading);
    if(style.error)throw style.error;
    const wardrobe=readWardrobe(style.data,accountId);
    const photos=await loadNativePremiumPhotos(verified.client,accountId,wardrobe.map(garment=>({id:garment.item.id,imageKey:garment.imageKey})),reading);
    ensureCurrent(accountId,reading);
    await requireNativePremium(accountId,reading);
    ensureCurrent(accountId,reading);
    return {...rotation,wardrobe,photos};
  }finally{active=false;}
}
async function finish(verified:Verified,accountId:string,current:()=>boolean){
  await sameSession(verified,accountId,current);
  await requireNativePremium(accountId,current);
  ensureCurrent(accountId,current);
}

/** One intent against the captured full row. Other clients still use last-
 * writer-wins operations; no automatic upsert, conflict retry or replay. */
export async function saveNativeGarmentStatus(accountId:string,snapshot:NativeRotationSnapshot,itemId:string,value:GarmentStatus,current:()=>boolean):Promise<void>{
  ensureCurrent(accountId,current);validateNativeRotationSnapshot(snapshot,accountId);
  if(typeof itemId!=='string'||!itemId.trim()||!isNativeGarmentStatus(value)||!snapshot.wardrobe.some(garment=>garment.item.id===itemId)){
    throw new Error('Choose a current wardrobe piece and valid availability.');
  }
  const original=snapshot.statuses.find(row=>row.itemId===itemId)??null;
  const verified=await requireNativePremium(accountId,current);
  await sameSession(verified,accountId,current);
  const style=await verified.client.from('user_style_data').select('user_id,wardrobe').eq('user_id',accountId).maybeSingle();
  ensureCurrent(accountId,current);
  if(style.error)throw style.error;
  if(!readWardrobe(style.data,accountId).some(garment=>garment.item.id===itemId))throw new Error('This piece is no longer in your wardrobe.');
  await sameSession(verified,accountId,current);
  const table=verified.client.from('user_garment_statuses');
  if(value==='available'&&!original){
    // Absence is the default. Never delete a row we did not show/confirm.
    const result=await table.select(statusColumns).eq('user_id',accountId).eq('item_id',itemId).maybeSingle();
    ensureCurrent(accountId,current);
    if(result.error)throw result.error;
    if(result.data!==null)throw new Error('Garment availability changed. Reload before trying again.');
  }else if(value==='available'&&original){
    const result=await table.delete().eq('user_id',accountId).eq('id',original.id).eq('item_id',itemId)
      .eq('status',original.status).eq('updated_at',original.updatedAt).select(statusColumns).single();
    ensureCurrent(accountId,current);
    if(result.error)throw result.error;
    if(!sameNativeGarmentStatus(readNativeGarmentStatus(result.data,accountId),original))throw new Error('The availability change could not be confirmed.');
  }else{
    const updatedAt=nextNativeRotationStamp(original?.updatedAt??null);
    const result=original
      ?await table.update({status:value,updated_at:updatedAt}).eq('user_id',accountId).eq('id',original.id).eq('item_id',itemId)
        .eq('status',original.status).eq('updated_at',original.updatedAt).select(statusColumns).single()
      :await table.insert({user_id:accountId,item_id:itemId,status:value,updated_at:updatedAt}).select(statusColumns).single();
    ensureCurrent(accountId,current);
    if(result.error)throw result.error;
    const saved=readNativeGarmentStatus(result.data,accountId);
    if(!sameNativeGarmentStatus(saved,{id:original?.id??saved.id,userId:accountId,itemId,status:value,updatedAt})){
      throw new Error('The availability change could not be confirmed.');
    }
  }
  await finish(verified,accountId,current);
}
export async function saveNativeRepeatDays(accountId:string,snapshot:NativeRotationSnapshot,value:NativeRepeatDays,current:()=>boolean):Promise<void>{
  ensureCurrent(accountId,current);validateNativeRotationSnapshot(snapshot,accountId);
  if(!isNativeRepeatDays(value))throw new Error('Choose a valid repeat window.');
  const original=snapshot.setting;
  const updatedAt=nextNativeRotationStamp(original?.updatedAt??null);
  const verified=await requireNativePremium(accountId,current);
  await sameSession(verified,accountId,current);
  const table=verified.client.from('user_outfit_rotation_settings');
  const result=original
    ?await table.update({repeat_days:value,updated_at:updatedAt}).eq('user_id',accountId).eq('repeat_days',original.repeatDays)
      .eq('updated_at',original.updatedAt).select(settingColumns).single()
    :await table.insert({user_id:accountId,repeat_days:value,updated_at:updatedAt}).select(settingColumns).single();
  ensureCurrent(accountId,current);
  if(result.error)throw result.error;
  if(!sameNativeRotationSetting(readNativeRotationSetting(result.data,accountId),{userId:accountId,repeatDays:value,updatedAt})){
    throw new Error('The rotation preference could not be confirmed.');
  }
  await finish(verified,accountId,current);
}
