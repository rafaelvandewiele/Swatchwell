import {supabase} from './supabase';
import {nativePhotoPaths,type PhotoItem} from './native-style-data';

/** Sign existing private objects in bounded batches. Missing objects never
 * prevent the rest of the account wardrobe from being displayed. */
export async function loadNativeWardrobePhotos(userId:string,items:readonly PhotoItem[]):Promise<Record<string,string>>{
  const result:Record<string,string>=Object.create(null);
  const client=supabase;
  if(!client)return result;
  const paths=nativePhotoPaths(userId,items);
  const keys=[...paths.keys()];
  for(let offset=0;offset<keys.length;offset+=40){
    try{
      const {data,error}=await client.storage.from('wardrobe-photos').createSignedUrls(keys.slice(offset,offset+40),3600);
      if(error||!data)continue;
      for(const row of data){
        if(!row.path||!row.signedUrl)continue;
        const id=paths.get(row.path);
        if(id)result[id]=row.signedUrl;
      }
    }catch{ /* A temporarily missing photo is not an empty wardrobe. */ }
  }
  return result;
}
