import { commitFavouriteChange, type FavouriteChange } from '@swatchwell/shared';
import { supabase } from './supabase';

export async function saveFavouriteChange(userId:string,change:FavouriteChange):Promise<unknown[]> {
  const client=supabase;
  if(!client)throw new Error('Supabase is not configured.');
  const {data:{user},error}=await client.auth.getUser();
  if(error||user?.id!==userId||!user.email_confirmed_at)throw new Error('The active account changed.');
  return commitFavouriteChange({
    async read(){
      const {data,error:readError}=await client.from('user_style_data')
        .select('wardrobe,saved_outfits,updated_at').eq('user_id',userId).maybeSingle();
      if(readError)throw readError;
      if(!data)return null;
      if(!Array.isArray(data.wardrobe)||!Array.isArray(data.saved_outfits)||typeof data.updated_at!=='string')throw new Error('Invalid cloud style data.');
      return {wardrobe:data.wardrobe,savedOutfits:data.saved_outfits,updatedAt:data.updated_at};
    },
    async compareAndSwap(expectedRevision,savedOutfits,newRevision){
      const {data,error:writeError}=await client.from('user_style_data')
        .update({saved_outfits:savedOutfits,updated_at:newRevision})
        .eq('user_id',userId).eq('updated_at',expectedRevision)
        .select('user_id').maybeSingle();
      if(writeError)throw writeError;
      return Boolean(data);
    }
  },change);
}
