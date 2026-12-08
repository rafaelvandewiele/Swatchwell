import {verifiedAccountToken} from '@swatchwell/shared';
import {storedPhotoPaths,type StoredPhotoItem} from '@swatchwell/outfit-engine';
import {supabase,accountDataClient} from './supabase';
import {accessFromProfile} from '../features/premium/premium-access';

export function ensurePremiumAccount(accountId:string,current:()=>boolean){
  if(!accountId||!current())throw new Error('Account changed.');
}

/** Every read or mutation uses an immutable bearer for the rendered account.
 * Recheck server-owned Premium and the active session before returning.
 * RLS remains authoritative even if access changes during the request. */
export async function requireWebPremiumData(accountId:string,current:()=>boolean){
  const auth=supabase?.auth;
  if(!auth)throw new Error('Account unavailable.');
  const token=await verifiedAccountToken(auth,accountId,current);
  const client=accountDataClient(token);
  const {data,error}=await client.from('profiles').select('role,is_premium').eq('id',accountId).maybeSingle();
  if(accessFromProfile(data,error)!=='allowed')throw new Error('Premium access unavailable.');
  await verifiedAccountToken(auth,accountId,current);
  return {client};
}

/** Sign only the owner's existing private objects, in bounded batches.
 * No legacy migration/upload or arbitrary image URL is performed by a read. */
export async function loadWebPremiumPhotos(client:ReturnType<typeof accountDataClient>,accountId:string,items:readonly StoredPhotoItem[],current:()=>boolean):Promise<Record<string,string>>{
  const result:Record<string,string>=Object.create(null);
  const paths=storedPhotoPaths(accountId,items),keys=[...paths.keys()];
  for(let offset=0;offset<keys.length;offset+=40){
    ensurePremiumAccount(accountId,current);
    const batch=keys.slice(offset,offset+40),allowed=new Set(batch);
    try{
      const {data,error}=await client.storage.from('wardrobe-photos').createSignedUrls(batch,3600);
      if(error||!data)continue;
      for(const row of data){
        if(!row.path||!allowed.has(row.path)||!row.signedUrl)continue;
        const id=paths.get(row.path);
        if(id)result[id]=row.signedUrl;
      }
    }catch{ /* Missing photos must not hide an otherwise valid wardrobe. */ }
  }
  ensurePremiumAccount(accountId,current);
  return result;
}
