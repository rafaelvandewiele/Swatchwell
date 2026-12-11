import { useEffect, useRef } from 'react';
import {supabase} from './supabase';
import {retainStyleDataConnection,observeStyleData,styleRefreshTables} from './style-data-connection';
import {createForegroundRefreshGate} from './realtime-read-gate';

/** Keep the socket across feature navigation instead of rejoining for
 * each view. Leaving the verified workspace releases the owner scope. */
export function useStyleDataConnection(accountId:string|null){
  useEffect(()=>accountId?retainStyleDataConnection(accountId):undefined,[accountId]);
}

/** Re-read account-owned cloud data only for an actual change, a resumed
 * connection, foreground return, or manual refresh. Coalesce bursts and
 * never interrupt drafts. The first join is coordinated with the initial read. */
export function useStyleDataRefresh(accountId:string|null,refresh:()=>void|Promise<void>,paused=false,extraTables:readonly string[]=[]) {
  const tableKey=styleRefreshTables(extraTables).join(',');
  const latest=useRef(refresh);
  const pauseRef=useRef(paused);
  const flushRef=useRef<()=>void>(()=>{});
  useEffect(()=>{
    latest.current=refresh;
    pauseRef.current=paused;
    if(!paused)flushRef.current();
  },[refresh,paused]);
  useEffect(()=>{
    if(!supabase||!accountId)return;
    let active=true,pending=false,running=false;
    let timer:number|undefined;
    const foreground=createForegroundRefreshGate(document.visibilityState==='hidden');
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
    function request(){if(active){pending=true;flush();}}
    flushRef.current=flush;
    const release=observeStyleData(accountId,tableKey.split(','),request);
    function onReturn(){if(document.visibilityState!=='hidden'&&foreground.enter())request();else flush();}
    function onVisibility(){if(document.visibilityState==='hidden')foreground.leave();else onReturn();}
    function onPageShow(event:PageTransitionEvent){if(event.persisted){foreground.enter();request();}}
    const onBlur=()=>foreground.leave();
    window.addEventListener('blur',onBlur);
    window.addEventListener('focus',onReturn);
    window.addEventListener('pageshow',onPageShow);
    window.addEventListener('online',request);
    document.addEventListener('visibilitychange',onVisibility);
    return ()=>{
      active=false;
      if(timer!==undefined)window.clearTimeout(timer);
      flushRef.current=()=>{};
      window.removeEventListener('blur',onBlur);
      window.removeEventListener('focus',onReturn);
      window.removeEventListener('pageshow',onPageShow);
      window.removeEventListener('online',request);
      document.removeEventListener('visibilitychange',onVisibility);
      release();
    };
  },[accountId,tableKey]);
}
