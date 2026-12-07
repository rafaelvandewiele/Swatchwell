import {useEffect,useRef} from 'react';
import {AppState} from 'react-native';
import {supabase} from './supabase';

let sequence=0;
export function useNativeStyleRefresh(accountId:string|null,reload:()=>void|Promise<void>,paused=false){
  const latest=useRef(reload),busy=useRef(paused),flushRef=useRef<()=>void>(()=>{});
  useEffect(()=>{latest.current=reload;busy.current=paused;if(!paused)flushRef.current();},[reload,paused]);
  useEffect(()=>{
    const client=supabase;
    if(!client||!accountId)return;
    let active=true,pending=false,running=false;
    let timer:ReturnType<typeof setTimeout>|undefined;
    function flush(){
      if(!active||!pending||running||busy.current||timer!==undefined)return;
      timer=setTimeout(()=>{
        timer=undefined;
        if(!active||busy.current||!pending)return;
        pending=false;running=true;
        void Promise.resolve().then(()=>{if(active)return latest.current();}).catch(()=>{}).finally(()=>{running=false;flush();});
      },160);
    }
    function request(){pending=true;flush();}
    flushRef.current=flush;
    const channel=client.channel('mobile-style-refresh-'+accountId+'-'+(++sequence))
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'user_style_data',filter:'user_id=eq.'+accountId},request)
      .on('postgres_changes',{event:'UPDATE',schema:'public',table:'user_style_data',filter:'user_id=eq.'+accountId},request)
      .subscribe(status=>{if(status==='SUBSCRIBED')request();});
    const foreground=AppState.addEventListener('change',state=>{if(state==='active')request();});
    return()=>{active=false;flushRef.current=()=>{};if(timer!==undefined)clearTimeout(timer);foreground.remove();void client.removeChannel(channel);};
  },[accountId]);
}
