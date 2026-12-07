import {useCallback,useEffect,useRef} from 'react';
import {AppState} from 'react-native';
import {useFocusEffect} from 'expo-router';
import {supabase} from './supabase';

let sequence=0;
export function useNativeStyleRefresh(accountId:string|null,reload:()=>void|Promise<void>,paused=false,tables:readonly string[]=['user_style_data']){
  const tableKey=[...new Set(tables)].sort().join(',');
  const latest=useRef(reload),busy=useRef(paused),focused=useRef(false);
  const flushRef=useRef<()=>void>(()=>{}),requestRef=useRef<()=>void>(()=>{});
  useFocusEffect(useCallback(()=>{
    focused.current=true;requestRef.current();
    return()=>{focused.current=false;};
  },[]));
  useEffect(()=>{latest.current=reload;busy.current=paused;if(!paused)flushRef.current();},[reload,paused]);
  useEffect(()=>{
    const client=supabase;
    if(!client||!accountId)return;
    let active=true,pending=false,running=false;
    let timer:ReturnType<typeof setTimeout>|undefined;
    const foreground=()=>AppState.currentState!=='background'&&AppState.currentState!=='inactive';
    function flush(){
      if(!active||!pending||running||busy.current||!focused.current||!foreground()||timer!==undefined)return;
      timer=setTimeout(()=>{
        timer=undefined;
        if(!active||busy.current||!focused.current||!foreground()||!pending)return;
        pending=false;running=true;
        void Promise.resolve().then(()=>{if(active)return latest.current();}).catch(()=>{}).finally(()=>{running=false;flush();});
      },160);
    }
    function request(){pending=true;flush();}
    flushRef.current=flush;requestRef.current=request;
    const channel=client.channel('mobile-style-refresh-'+accountId+'-'+(++sequence));
    for(const table of tableKey.split(',').filter(Boolean)){
      channel.on('postgres_changes',{event:'INSERT',schema:'public',table,filter:'user_id=eq.'+accountId},request);
      channel.on('postgres_changes',{event:'UPDATE',schema:'public',table,filter:'user_id=eq.'+accountId},request);
    }
    channel.subscribe(status=>{if(status==='SUBSCRIBED')request();});
    const appState=AppState.addEventListener('change',state=>{if(state==='active')request();});
    return()=>{active=false;flushRef.current=()=>{};requestRef.current=()=>{};if(timer!==undefined)clearTimeout(timer);appState.remove();void client.removeChannel(channel);};
  },[accountId,tableKey]);
}
