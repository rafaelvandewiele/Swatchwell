import {supabase,nativeAccountDataClient} from './supabase';
import {verifiedAccountToken} from '@swatchwell/shared';
import {readNativePlan,type NativePlan} from './native-auth';

export type PremiumAccess = 'checking'|'signedout'|'locked'|'allowed'|'error';
export interface PremiumVerification {accountId:string;access:'allowed'|'locked'|'error'}

export function nativePremiumAccess(status:string,accountId:string|null,plan:NativePlan|null,verified:PremiumVerification|null):PremiumAccess{
  if(status==='loading')return 'checking';
  if(status==='signedOut')return 'signedout';
  if(status!=='ready'||!accountId)return 'error';
  if(!verified||verified.accountId!==accountId)return 'checking';
  if(verified.access==='error'||!plan)return 'error';
  // A stale local Premium plan must not override a server revocation, and
  // a result belonging to another account is never sufficient.
  return verified.access==='allowed'&&plan.premium?'allowed':'locked';
}

/** Data/Functions/Storage requests use the immutable verified bearer. The
 * separate auth reference is only for checking the active session; never use
 * the scoped client's auth getter (disabled by accessToken configuration). */
export async function verifyNativePremium(accountId:string,current:()=>boolean=()=>true){
  const auth=supabase?.auth;
  if(!auth)throw new Error('Account service unavailable.');
  const token=await verifiedAccountToken(auth,accountId,current);
  const client=nativeAccountDataClient(token);
  const {data,error}=await client.from('profiles').select('role,is_premium').eq('id',accountId).maybeSingle();
  if(error)throw error;
  const plan=readNativePlan(data);
  if(!plan)throw new Error('Account plan unavailable.');
  await verifiedAccountToken(auth,accountId,current);
  return {client,auth,accountId,plan,token};
}
export async function requireNativePremium(accountId:string,current:()=>boolean=()=>true){
  const result=await verifyNativePremium(accountId,current);
  if(!result.plan.premium)throw new Error('Premium access unavailable.');
  return result;
}
