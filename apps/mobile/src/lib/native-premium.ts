import {supabase} from './supabase';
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

/** Server-owned profile, confirmed user, then recheck the session owner.
 * The database's RLS and Edge Functions remain the security boundary. */
export async function verifyNativePremium(accountId:string){
  const client=supabase;
  if(!client)throw new Error('Account service unavailable.');
  const {data:{user},error:authError}=await client.auth.getUser();
  if(authError||user?.id!==accountId||!user.email_confirmed_at)throw new Error('Account changed.');
  const {data,error}=await client.from('profiles').select('role,is_premium').eq('id',accountId).maybeSingle();
  if(error)throw error;
  const plan=readNativePlan(data);
  if(!plan)throw new Error('Account plan unavailable.');
  const {data:{session},error:sessionError}=await client.auth.getSession();
  if(sessionError||session?.user.id!==accountId||!session.user.email_confirmed_at)throw new Error('Account changed.');
  return {client,plan,token:session.access_token};
}
export async function requireNativePremium(accountId:string){
  const result=await verifyNativePremium(accountId);
  if(!result.plan.premium)throw new Error('Premium access unavailable.');
  return result;
}
