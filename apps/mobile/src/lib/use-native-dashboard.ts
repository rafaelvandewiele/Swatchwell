import {useCallback,useEffect,useRef,useState} from 'react';
import {useNativeAccount} from './native-account';
import {supabase} from './supabase';
import {readNativeStyleData,type NativeStyleData} from './native-style-data';
import {loadNativeWardrobePhotos} from './wardrobe-photos';
import {useNativeStyleRefresh} from './use-native-style-refresh';

interface DashboardSnapshot {owner:string;data:NativeStyleData;photos:Record<string,string>}
export function useNativeDashboard(){
  const {account,status,isCurrentAccount}=useNativeAccount();
  const id=status==='ready'?account?.id??null:null;
  const [snapshot,setSnapshot]=useState<DashboardSnapshot|null>(null);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState(false);
  const generation=useRef(0);
  const activeOwner=useRef<string|null>(null);
  const reload=useCallback(async()=>{
    const client=supabase;
    if(!client||!id||activeOwner.current!==id||!isCurrentAccount(id))return;
    const version=++generation.current;
    const current=()=>version===generation.current&&activeOwner.current===id&&isCurrentAccount(id);
    setLoading(true);setError(false);
    try{
      const {data,error:readError}=await client.from('user_style_data').select('wardrobe,saved_outfits,color_profile').eq('user_id',id).maybeSingle();
      if(readError)throw readError;
      if(!current())return;
      const parsed=readNativeStyleData(data);
      // The collection and its counts are useful even before private photos finish signing.
      setSnapshot({owner:id,data:parsed,photos:{}});
      const photos=await loadNativeWardrobePhotos(id,parsed.wardrobe.slice(0,3).map(garment=>({id:garment.item.id,imageKey:garment.imageKey})));
      if(current())setSnapshot({owner:id,data:parsed,photos});
    }catch{if(current())setError(true);}
    finally{if(current())setLoading(false);}
  },[id,isCurrentAccount]);
  useEffect(()=>{
    activeOwner.current=id;generation.current++;
    setSnapshot(null);setError(false);setLoading(Boolean(id));
    void reload();
    return()=>{activeOwner.current=null;generation.current++;};
  },[id,reload]);
  useNativeStyleRefresh(id,reload,loading);
  return {snapshot:snapshot?.owner===id?snapshot:null,loading,error,reload};
}
