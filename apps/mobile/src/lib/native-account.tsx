import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { supabase } from './supabase';
import { readNativePlan, type NativePlan } from './native-auth';

export interface NativeAccount { id: string; email: string; firstName: string }
type Status = 'loading' | 'signedOut' | 'ready' | 'error' | 'unconfigured';
interface Snapshot {
  status: Status;
  account: NativeAccount | null;
  plan: NativePlan | null;
}
interface AccountContextValue extends Snapshot {
  refreshAccount: () => Promise<void>;
  isCurrentAccount: (id: string) => boolean;
}
const initial = (status: Status): Snapshot => ({status,account:null,plan:null});
const AccountContext = createContext<AccountContextValue>({
  ...initial('loading'), refreshAccount:async()=>{}, isCurrentAccount:()=>false,
});

export function NativeAccountProvider({children}:{children:ReactNode}) {
  const [snapshot,setSnapshot] = useState<Snapshot>(()=>initial(supabase?'loading':'unconfigured'));
  const owner=useRef<string|null>(null);
  const generation=useRef(0);
  const mounted=useRef(false);

  const refreshAccount=useCallback(async()=>{
    const client=supabase;
    if(!client||!mounted.current)return;
    const version=++generation.current;
    const current=()=>mounted.current&&generation.current===version;
    try {
      const {data:sessionData,error:sessionError}=await client.auth.getSession();
      if(!current())return;
      if(sessionError)throw sessionError;
      const id=sessionData.session?.user.id??null;
      if(owner.current!==id){
        owner.current=id;
        setSnapshot(initial(id?'loading':'signedOut'));
      }
      if(!id){setSnapshot(initial('signedOut'));return;}
      const {data:{user},error:authError}=await client.auth.getUser();
      if(!current()||owner.current!==id)return;
      if(authError||!user||user.id!==id)throw authError??new Error('Account changed.');
      if(!user.email_confirmed_at){
        setSnapshot(initial('signedOut'));
        return;
      }
      const {data:profile,error:profileError}=await client.from('profiles').select('role,is_premium,first_name').eq('id',id).maybeSingle();
      if(!current()||owner.current!==id)return;
      const account:NativeAccount={id:user.id,email:user.email??'',firstName:!profileError&&typeof profile?.first_name==='string'?profile.first_name:typeof user.user_metadata?.first_name==='string'?user.user_metadata.first_name:''};
      setSnapshot({status:'ready',account,plan:profileError?null:readNativePlan(profile)});
    }catch{
      if(current())setSnapshot(previous=>({status:'error',account:previous.account?.id===owner.current?previous.account:null,plan:null}));
    }
  },[]);

  const isCurrentAccount=useCallback((id:string)=>mounted.current&&owner.current===id,[]);

  useEffect(()=>{
    const client=supabase;
    if(!client)return;
    mounted.current=true;
    let timer:ReturnType<typeof setTimeout>|undefined;
    function schedule(){
      if(timer!==undefined)clearTimeout(timer);
      timer=setTimeout(()=>{if(mounted.current)void refreshAccount();},0);
    }
    const {data:auth}=client.auth.onAuthStateChange((event,session)=>{
      if(!mounted.current)return;
      const next=session?.user.id??null;
      if(next!==owner.current){
        owner.current=next;generation.current++;
        setSnapshot(initial(next?'loading':'signedOut'));
        schedule();
      }else if(event==='INITIAL_SESSION'||event==='USER_UPDATED'){
        schedule();
      }
    });
    const foreground=AppState.addEventListener('change',state=>{if(state==='active')schedule();});
    void refreshAccount();
    return()=>{
      mounted.current=false;owner.current=null;generation.current++;
      if(timer!==undefined)clearTimeout(timer);
      auth.subscription.unsubscribe();foreground.remove();
    };
  },[refreshAccount]);

  return <AccountContext.Provider value={{...snapshot,refreshAccount,isCurrentAccount}}>{children}</AccountContext.Provider>;
}

export function useNativeAccount(){return useContext(AccountContext);}
