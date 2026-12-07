import {supabase} from './supabase';
import {readColourSnapshot,commitColourChange, type ColourSnapshot} from '@swatchwell/shared';
export {readColourSnapshot,commitColourChange,ColourSyncConflict,type ColourSnapshot,type ColourStore} from '@swatchwell/shared';

/** Capture the actual cloud profile, including unknown legacy JSON values.
 * The caller has already verified the user and completed legacy migration. */
export async function readWebColourSnapshot(owner:string,current:()=>boolean):Promise<ColourSnapshot>{
  const client=supabase;
  if(!client||!owner)throw new Error('Account unavailable.');
  async function sameSession(){
    if(!current())throw new Error('The active account changed.');
    const {data:{session},error}=await client!.auth.getSession();
    if(!current()||error||session?.user.id!==owner||!session.user.email_confirmed_at||!session.access_token)throw new Error('The active account changed.');
  }
  await sameSession();
  const {data,error}=await client.from('user_style_data')
    .select('user_id,color_profile,updated_at').eq('user_id',owner).maybeSingle();
  await sameSession();
  if(error)throw error;
  return readColourSnapshot(owner,data);
}

export async function saveWebColourChange(
  owner:string,expected:ColourSnapshot,next:unknown,current:()=>boolean,
):Promise<ColourSnapshot>{
  const client=supabase;
  if(!client||!owner||expected.owner!==owner)throw new Error('Account unavailable.');
  function ensureCurrent(){if(!current())throw new Error('The active account changed.');}
  async function sameSession(){
    ensureCurrent();
    const {data:{session},error}=await client!.auth.getSession();
    ensureCurrent();
    if(error||session?.user.id!==owner||!session.user.email_confirmed_at||!session.access_token)throw new Error('The active account changed.');
  }
  await sameSession();
  const {data:{user},error}=await client.auth.getUser();
  ensureCurrent();
  if(error||user?.id!==owner||!user.email_confirmed_at)throw new Error('The active account changed.');
  return commitColourChange({
    async read(){
      await sameSession();
      const {data,error:readError}=await client.from('user_style_data')
        .select('user_id,color_profile,updated_at').eq('user_id',owner).maybeSingle();
      await sameSession();
      if(readError)throw readError;
      return readColourSnapshot(owner,data);
    },
    async write(snapshot,value,revision){
      await sameSession();
      const changes={color_profile:value,updated_at:revision};
      if(snapshot.revision===null){
        const {data,error:insertError}=await client.from('user_style_data')
          .insert({user_id:owner,wardrobe:[],saved_outfits:[],...changes})
          .select('user_id,color_profile,updated_at').maybeSingle();
        await sameSession();
        if(insertError?.code==='23505')return null;
        if(insertError||data===null)throw insertError??new Error('Missing insert confirmation.');
        return readColourSnapshot(owner,data);
      }
      const query=client.from('user_style_data').update(changes)
        .eq('user_id',owner).eq('updated_at',snapshot.revision);
      // The exact JSONB value is a second guard even if another writer reuses
      // the same millisecond revision. SQL NULL uses IS, not EQ.
      const guarded=snapshot.value===null?query.is('color_profile',null):query.eq('color_profile',JSON.stringify(snapshot.value));
      const {data,error:writeError}=await guarded.select('user_id,color_profile,updated_at').maybeSingle();
      await sameSession();
      if(writeError)throw writeError;
      return data===null?null:readColourSnapshot(owner,data);
    },
  },expected,next);
}
