import {supabase} from './supabase';
import {createRealtimeReadGate} from './realtime-read-gate';

const tables=['user_style_data','user_travel_plans','user_shopping_shortlist','user_style_profiles'] as const;
type StyleTable=typeof tables[number];
type Listener=(table?:StyleTable)=>void;
type Connection={
  references:number;
  gate:ReturnType<typeof createRealtimeReadGate>;
  listeners:Set<Listener>;
  disconnect:()=>void;
};
const connections=new Map<string,Connection>();
let sequence=0;

export function styleRefreshTables(extraTables:readonly string[]=[]):StyleTable[]{
  return tables.filter(table=>table==='user_style_data'||extraTables.includes(table));
}

/**
 * A single owner-filtered channel stays joined while the authenticated
 * workspace is open. Navigation only attaches/detaches consumers.
 * No cloud data, access tokens, or realtime payloads are cached here.
 */
function retain(accountId:string):{connection:Connection;release:()=>void}|null{
  const client=supabase;
  if(!client||!accountId)return null;
  let connection=connections.get(accountId);
  if(!connection){
    const channel=client.channel('style-data-'+accountId+'-'+(++sequence));
    const gate=createRealtimeReadGate();
    const listeners=new Set<Listener>();
    let active=true;
    function notify(table?:StyleTable){if(active)for(const listener of [...listeners])listener(table);}
    connection={references:0,gate,listeners,disconnect:()=>{
      active=false;gate.dispose();listeners.clear();void client.removeChannel(channel);
    }};
    connections.set(accountId,connection);
    for(const table of tables){
      // Never subscribe to unfiltered deletion payloads from other users.
      // Explicit refresh and feature entry cover missed changes/removals.
      channel.on('postgres_changes',{event:'INSERT',schema:'public',table,filter:'user_id=eq.'+accountId},()=>notify(table))
        .on('postgres_changes',{event:'UPDATE',schema:'public',table,filter:'user_id=eq.'+accountId},()=>notify(table));
    }
    // Safari can rejoin when its tab becomes active. This does not mean a
    // row changed and must never trigger a full workspace reload.
    channel.subscribe(status=>{if(active&&status==='SUBSCRIBED')gate.subscribed();});
  }
  const retained=connection;
  retained.references++;
  let released=false;
  return {connection:retained,release:()=>{
    if(released)return;
    released=true;
    if(--retained.references===0){
      if(connections.get(accountId)===retained)connections.delete(accountId);
      retained.disconnect();
    }
  }};
}

export function retainStyleDataConnection(accountId:string):()=>void{
  return retain(accountId)?.release??(()=>{});
}

export function observeStyleData(accountId:string,extraTables:readonly string[],refresh:()=>void):()=>void{
  const handle=retain(accountId);
  if(!handle)return ()=>{};
  const selected=new Set(styleRefreshTables(extraTables));
  const listener:Listener=table=>{if(!table||selected.has(table))refresh();};
  handle.connection.listeners.add(listener);
  return ()=>{handle.connection.listeners.delete(listener);handle.release();};
}

/** Wait only for an existing workspace connection, at most its short
 * initial deadline. The caller still performs its verified cloud read.
 * Yield once so child and parent mount effects can retain the channel. */
export async function waitForStyleDataConnection(accountId:string){
  await Promise.resolve();
  await connections.get(accountId)?.gate.wait();
}
