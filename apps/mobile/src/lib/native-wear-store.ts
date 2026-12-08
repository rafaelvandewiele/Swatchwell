import {requireNativePremium} from './native-premium';
import {normalizeNativeWardrobe,type NativeGarment} from './native-style-data';
import {loadNativePremiumPhotos} from './native-premium-data';
import {isNativeWearId,readNativeWearMutationResult,readNativeWearPage,readNativeWearRevisionResult,sortNativeWearRows,validateNativeWearCommand,
  type NativeWearCommand,type NativeWearKind,type NativeWearPage,type NativeWearResult,type NativeWearSnapshot} from './native-wear-model';
export type {NativeWearCommand,NativeWearResult,NativeWearSnapshot} from './native-wear-model';

type Verified=Awaited<ReturnType<typeof requireNativePremium>>;
function ensureCurrent(accountId:string,current:()=>boolean){
  if(!isNativeWearId(accountId)||!current())throw new Error('Account changed.');
}
function readWardrobe(value:unknown,accountId:string):NativeGarment[]{
  if(value===null)return [];
  if(!value||typeof value!=='object'||Array.isArray(value)||!('user_id' in value)||value.user_id!==accountId||
    !('wardrobe' in value)||!Array.isArray(value.wardrobe))throw new Error('Your wardrobe could not be read.');
  return normalizeNativeWardrobe(value.wardrobe);
}
async function invoke(verified:Verified,accountId:string,body:Record<string,unknown>,current:()=>boolean){
  ensureCurrent(accountId,current);
  if(verified.accountId!==accountId||!verified.plan.premium)throw new Error('Account changed.');
  const {data:{session},error}=await verified.auth.getSession();
  ensureCurrent(accountId,current);
  if(error||session?.user.id!==accountId||!session.user.email_confirmed_at||!session.access_token)throw new Error('Account changed.');
  const payload={...body,expectedUserId:accountId};
  let bytes=0;
  for(const character of JSON.stringify(payload)){
    const code=character.codePointAt(0)!;
    bytes+=code<=0x7f?1:code<=0x7ff?2:code<=0xffff?3:4;
  }
  if(bytes>24576)throw new Error('The wear change is too large to send.');
  const result=await verified.client.functions.invoke('wear-history-mutate',{
    body:payload,headers:{Authorization:'Bearer '+verified.token},
  });
  ensureCurrent(accountId,current);
  return result;
}
async function loadPages<K extends NativeWearKind>(verified:Verified,accountId:string,kind:K,current:()=>boolean){
  let revision:number|null=null,afterId:string|null=null;
  const rows:NativeWearPage<K>['rows']=[];
  const garmentDays=new Set<string>();
  for(let page=0;page<400;page++){
    const result=await invoke(verified,accountId,{action:'page',kind,expectedRevision:revision,afterId},current);
    if(result.error)throw result.error;
    const next:NativeWearPage<K>=readNativeWearPage(kind,result.data,revision,afterId);
    for(const row of next.rows){
      if('item_id' in row){
        const key=JSON.stringify([row.item_id,row.worn_on]);
        if(garmentDays.has(key))throw new Error('A garment wear day was duplicated.');
        garmentDays.add(key);
      }
    }
    rows.push(...next.rows);revision=next.revision;
    if(next.nextAfterId===null)return {revision,rows:sortNativeWearRows(rows)};
    afterId=next.nextAfterId;
  }
  throw new Error('Wear history is too large to load safely.');
}
/** Narrow outfit-only read for recommendations. The caller verifies Premium
 * before/after joining preferences; each Edge request still checks its owner. */
export async function loadNativeOutfitWear(verified:Verified,accountId:string,current:()=>boolean){
  ensureCurrent(accountId,current);
  if(!verified.plan.premium)throw new Error('Premium access unavailable.');
  const history=await loadPages(verified,accountId,'outfit',current);
  const final=await invoke(verified,accountId,{action:'revision'},current);
  if(final.error)throw final.error;
  if(readNativeWearRevisionResult(final.data)!==history.revision)throw new Error('Wear history changed. Reload the complete history.');
  return history;
}
export async function loadNativeWear(accountId:string,current:()=>boolean):Promise<NativeWearSnapshot>{
  ensureCurrent(accountId,current);
  const verified=await requireNativePremium(accountId,current);
  ensureCurrent(accountId,current);
  let active=true;
  const reading=()=>active&&current();
  try{
    const [outfits,garments,style]=await Promise.all([
      loadPages(verified,accountId,'outfit',reading),
      loadPages(verified,accountId,'garment',reading),
      verified.client.from('user_style_data').select('user_id,wardrobe').eq('user_id',accountId).maybeSingle(),
    ]);
    ensureCurrent(accountId,reading);
    if(style.error)throw style.error;
    if(outfits.revision!==garments.revision)throw new Error('Wear history changed. Reload the complete history.');
    const wardrobe=readWardrobe(style.data,accountId);
    const photos=await loadNativePremiumPhotos(verified.client,accountId,wardrobe.map(garment=>({id:garment.item.id,imageKey:garment.imageKey})),reading);
    ensureCurrent(accountId,reading);
    const finalVerified=await requireNativePremium(accountId,reading);
    ensureCurrent(accountId,reading);
    const final=await invoke(finalVerified,accountId,{action:'revision'},reading);
    if(final.error)throw final.error;
    if(readNativeWearRevisionResult(final.data)!==outfits.revision)throw new Error('Wear history changed. Reload the complete history.');
    return {accountId,revision:outfits.revision,outfits:outfits.rows,garments:garments.rows,wardrobe,photos};
  }finally{active=false;}
}

async function knownRefusal(error:unknown,expectedRevision:number,entryId:string|null):Promise<NativeWearResult|null>{
  const context=(error as {context?:Response}|null)?.context;
  if(!context||(context.status!==409&&context.status!==404)||typeof context.clone!=='function')return null;
  try{
    const value:unknown=await context.clone().json();
    if(!value||typeof value!=='object'||!('status' in value)||
      (context.status===404?value.status!=='not_found':value.status!=='conflict'&&value.status!=='planner_linked'))return null;
    const result=readNativeWearMutationResult(value,expectedRevision,entryId);
    return result.status==='applied'?null:result;
  }catch{return null;}
}
/** One command, one captured revision. Any failed/ambiguous response requires
 * a fresh review; this function never retries or switches mutation actions. */
export async function mutateNativeWear(accountId:string,snapshot:NativeWearSnapshot,command:NativeWearCommand,current:()=>boolean):Promise<NativeWearResult>{
  ensureCurrent(accountId,current);
  if(snapshot.accountId!==accountId)throw new Error('Account changed.');
  const accepted=validateNativeWearCommand(snapshot,command);
  const verified=await requireNativePremium(accountId,current);
  ensureCurrent(accountId,current);
  if(accepted.action==='outfit_add'||accepted.action==='manual_add'){
    // The Edge protocol owns history atomically, but does not check wardrobe
    // membership. Re-read the same owner's collection before a new record.
    const style=await verified.client.from('user_style_data').select('user_id,wardrobe').eq('user_id',accountId).maybeSingle();
    ensureCurrent(accountId,current);
    if(style.error)throw style.error;
    validateNativeWearCommand({...snapshot,wardrobe:readWardrobe(style.data,accountId)},accepted);
  }
  const result=await invoke(verified,accountId,{...accepted,expectedRevision:snapshot.revision},current);
  const entryId='entryId' in accepted?accepted.entryId:null;
  let confirmed:NativeWearResult;
  if(result.error){
    const refusal=await knownRefusal(result.error,snapshot.revision,entryId);
    ensureCurrent(accountId,current);
    if(!refusal)throw result.error;
    confirmed=refusal;
  }else confirmed=readNativeWearMutationResult(result.data,snapshot.revision,entryId);
  await requireNativePremium(accountId,current);
  ensureCurrent(accountId,current);
  return confirmed;
}
