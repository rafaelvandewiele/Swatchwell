import { commitWardrobeMutation, mergeWardrobeMutation, type WardrobeMutation, type WardrobeStore } from '@swatchwell/shared';
import { supabase } from './supabase';

/** Keep the account verified and use the database revision as the write guard. */
async function wardrobeStore(userId: string): Promise<WardrobeStore> {
  const client = supabase;
  if (!client) throw new Error('Supabase is not configured.');
  const { data: { user }, error } = await client.auth.getUser();
  if (error || user?.id !== userId || !user.email_confirmed_at) throw new Error('The active account changed.');
  return {
    async read() {
      const { data, error: readError } = await client.from('user_style_data')
        .select('wardrobe,updated_at').eq('user_id',userId).maybeSingle();
      if (readError) throw readError;
      if (!data) return null;
      if (!Array.isArray(data.wardrobe) || typeof data.updated_at !== 'string') throw new Error('Invalid cloud wardrobe.');
      return {wardrobe:data.wardrobe as unknown[],updatedAt:data.updated_at};
    },
    async compareAndSwap(expectedRevision, wardrobe, newRevision) {
      const {data,error:writeError}=await client.from('user_style_data')
        .update({wardrobe,updated_at:newRevision})
        .eq('user_id',userId).eq('updated_at',expectedRevision)
        .select('user_id').maybeSingle();
      if (writeError) throw writeError;
      return Boolean(data);
    },
    async insert(wardrobe,revision) {
      const {error:insertError}=await client.from('user_style_data')
        .insert({user_id:userId,wardrobe,updated_at:revision});
      if (insertError?.code === '23505') return false;
      if (insertError) throw insertError;
      return true;
    },
  };
}

export async function assertWardrobeItemCurrent(userId:string, id:string, previous:unknown): Promise<void> {
  const store=await wardrobeStore(userId);
  const snapshot=await store.read();
  mergeWardrobeMutation(snapshot?.wardrobe ?? [],{id,previous,next:previous});
}

export async function saveWardrobeMutation(userId:string,change:WardrobeMutation): Promise<unknown[]> {
  return commitWardrobeMutation(await wardrobeStore(userId),change);
}

