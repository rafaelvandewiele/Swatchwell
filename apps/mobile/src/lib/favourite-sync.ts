import { commitFavouriteChange, type FavouriteChange } from '@swatchwell/shared';
import { supabase } from './supabase';

function record(value:unknown):value is Record<string,unknown>{
  return value!==null&&typeof value==='object'&&!Array.isArray(value);
}
function timestampMicros(value:unknown):bigint|null {
  if(typeof value!=='string'||value.startsWith('0000-'))return null;
  const match=/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?(Z|[+-]\d{2}:\d{2})$/.exec(value);
  if(!match)return null;
  const wall=Date.parse(match[1]+'Z'),instant=Date.parse(match[1]+match[3]);
  if(!Number.isFinite(wall)||new Date(wall).toISOString().slice(0,19)!==match[1]||!Number.isFinite(instant))return null;
  return BigInt(instant)*1000n+BigInt((match[2]??'').padEnd(6,'0'));
}

export async function saveFavouriteChange(userId:string,change:FavouriteChange,current:()=>boolean=()=>true):Promise<unknown[]> {
  const client=supabase;
  if(!client)throw new Error('Supabase is not configured.');
  function ensureCurrent(){if(!userId||!current())throw new Error('The active account changed.');}
  async function sameSession(){
    ensureCurrent();
    const {data:{session},error}=await client!.auth.getSession();
    ensureCurrent();
    if(error||session?.user.id!==userId||!session.user.email_confirmed_at||!session.access_token)throw new Error('The active account changed.');
  }
  await sameSession();
  const {data:{user},error}=await client.auth.getUser();
  ensureCurrent();
  if(error||user?.id!==userId||!user.email_confirmed_at)throw new Error('The active account changed.');
  await sameSession();
  const saved=await commitFavouriteChange({
    async read(){
      await sameSession();
      const {data,error:readError}=await client.from('user_style_data')
        .select('user_id,wardrobe,saved_outfits,updated_at').eq('user_id',userId).maybeSingle();
      await sameSession();
      if(readError)throw readError;
      if(data===null)return null;
      if(!record(data)||data.user_id!==userId||!Array.isArray(data.wardrobe)||!Array.isArray(data.saved_outfits)||
        typeof data.updated_at!=='string'||timestampMicros(data.updated_at)===null)throw new Error('Invalid cloud style data.');
      return {wardrobe:data.wardrobe,savedOutfits:data.saved_outfits,updatedAt:data.updated_at};
    },
    async compareAndSwap(expectedRevision,savedOutfits,newRevision){
      await sameSession();
      const {data,error:writeError}=await client.from('user_style_data')
        .update({saved_outfits:savedOutfits,updated_at:newRevision})
        .eq('user_id',userId).eq('updated_at',expectedRevision)
        .select('user_id,updated_at').maybeSingle();
      await sameSession();
      if(writeError)throw writeError;
      if(data===null)return false;
      const stamp=record(data)?timestampMicros(data.updated_at):null;
      if(!record(data)||data.user_id!==userId||stamp===null||stamp!==timestampMicros(newRevision)){
        throw new Error('The favourite change could not be confirmed.');
      }
      return true;
    }
  },change);
  ensureCurrent();
  return saved;
}
