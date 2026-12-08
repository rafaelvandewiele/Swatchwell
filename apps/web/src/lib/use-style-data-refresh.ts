import { useEffect, useRef } from 'react';
import { supabase } from './supabase';

let watchSequence=0;

/** Re-read account-owned cloud data rather than treating Realtime payloads as state.
 * Coalesce bursts, catch up on foreground/reconnect, and never interrupt a draft. */
export function useStyleDataRefresh(accountId:string|null,refresh:()=>void|Promise<void>,paused=false,extraTables:readonly string[]=[]) {
  const tableKey=[...new Set(extraTables.filter(table=>table==='user_travel_plans'||table==='user_shopping_shortlist'||table==='user_style_profiles'))].sort().join(',');
  const latest=useRef(refresh);
  const pauseRef=useRef(paused);
  const flushRef=useRef<()=>void>(()=>{});
  useEffect(()=>{
    latest.current=refresh;
    pauseRef.current=paused;
    if(!paused)flushRef.current();
  },[refresh,paused]);
  useEffect(()=>{
    const client=supabase;
    if(!client||!accountId)return;
    let active=true,pending=false,running=false;
    let timer:number|undefined;
    function flush(){
      if(!active||!pending||running||pauseRef.current||document.visibilityState==='hidden'||timer!==undefined)return;
      timer=window.setTimeout(()=>{
        timer=undefined;
        if(!active||!pending||pauseRef.current||document.visibilityState==='hidden')return;
        pending=false;running=true;
        void Promise.resolve().then(()=>{if(active)return latest.current();})
          .catch(()=>{/* The consumer retains its last confirmed snapshot and exposes retry. */})
          .finally(()=>{running=false;flush();});
      },160);
    }
    function request(){pending=true;flush();}
    flushRef.current=flush;
    const channel=client.channel('style-data-'+accountId+'-'+(++watchSequence));
    for(const table of ['user_style_data',...tableKey.split(',').filter(Boolean)]){
      // Postgres Changes cannot reliably filter DELETE events by owner. Do
      // not subscribe to unfiltered deletion payloads from other accounts.
      // Foreground, reconnect and explicit refresh cover removals.
      channel.on('postgres_changes',{event:'INSERT',schema:'public',table,filter:'user_id=eq.'+accountId},request)
        .on('postgres_changes',{event:'UPDATE',schema:'public',table,filter:'user_id=eq.'+accountId},request);
    }
    channel.subscribe(status=>{if(status==='SUBSCRIBED')request();});
    function onVisibility(){if(document.visibilityState==='visible')request();}
    window.addEventListener('focus',request);
    window.addEventListener('pageshow',request);
    window.addEventListener('online',request);
    document.addEventListener('visibilitychange',onVisibility);
    return ()=>{
      active=false;
      if(timer!==undefined)window.clearTimeout(timer);
      flushRef.current=()=>{};
      window.removeEventListener('focus',request);
      window.removeEventListener('pageshow',request);
      window.removeEventListener('online',request);
      document.removeEventListener('visibilitychange',onVisibility);
      void client.removeChannel(channel);
    };
  },[accountId,tableKey]);
}
