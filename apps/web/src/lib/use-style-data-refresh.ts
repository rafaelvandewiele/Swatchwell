import { useEffect, useRef } from 'react';
import {supabase} from './supabase';
import {retainStyleDataConnection,observeStyleData,styleRefreshTables} from './style-data-connection';

/** Keep the socket across feature navigation instead of rejoining for
 * each view. Leaving the verified workspace releases the owner scope. */
export function useStyleDataConnection(accountId:string|null){
  useEffect(()=>accountId?retainStyleDataConnection(accountId):undefined,[accountId]);
}

/** Only actual account row changes request a refresh here. Browser focus,
 * visibility, pageshow and socket reconnect are not reload commands.
 * Manual reload and normal feature navigation still read from the server.
 * Coalesce change bursts and never interrupt drafts. */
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
    function flush(){
      if(!active||!pending||running||pauseRef.current||timer!==undefined)return;
      timer=window.setTimeout(()=>{
        timer=undefined;
        if(!active||!pending||pauseRef.current)return;
        pending=false;running=true;
        void Promise.resolve().then(()=>{if(active)return latest.current();})
          .catch(()=>{/* The consumer retains its last confirmed snapshot and exposes retry. */})
          .finally(()=>{running=false;flush();});
      },160);
    }
    function request(){if(active){pending=true;flush();}}
    flushRef.current=flush;
    const release=observeStyleData(accountId,tableKey.split(','),request);
    return ()=>{
      active=false;
      if(timer!==undefined)window.clearTimeout(timer);
      flushRef.current=()=>{};
      release();
    };
  },[accountId,tableKey]);
}
