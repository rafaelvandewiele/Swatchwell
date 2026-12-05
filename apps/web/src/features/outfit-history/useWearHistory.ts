import { useEffect, useRef, useState } from "react";
import { supabase } from "../../lib/supabase";
import {beginWearRead,invalidateWear,beginWearMutation,finishWearMutation,acceptWearRead,type WearScopeState} from "./wear-snapshot.mjs";
import type { OutfitWearRecord } from "./rotation";
import type { GarmentWearEvent } from "../wardrobe-insights/insights";

export type WearCommand =
 | { action:"outfit_add";entryId:string;itemIds:string[];name:string|null;wornOn:string }
 | { action:"outfit_move";entryId:string;wornOn:string }
 | { action:"outfit_remove"|"garment_remove";entryId:string }
 | { action:"manual_add";itemIds:string[];wornOn:string }
 | { action:"garment_reset" };
type Kind="outfit"|"garment";
type Entry=OutfitWearRecord|GarmentWearEvent;
type Snapshot<T>={account:string;revision:number;rows:T[]};
type Scope<T>=WearScopeState<Snapshot<T>>&{refresh:()=>Promise<void>;schedule:()=>void};
type Problem="unavailable"|"uncertain"|"changed";
const EMPTY:never[]=[];

export function localWearDate(date=new Date()){
 return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
}
function revisionValue(data:unknown):number{
 const d=data as {status?:unknown;revision?:unknown}|null;
 if(d?.status!=="ok"||typeof d.revision!=="number"||!Number.isSafeInteger(d.revision)||d.revision<0)throw new Error("revision_unavailable");
 return d.revision;
}
async function accountToken(account:string){
 if(!supabase)throw new Error("unavailable");
 const {data:{session},error}=await supabase.auth.getSession();
 if(error||session?.user.id!==account||!session.user.email_confirmed_at)throw new Error("account_changed");
 return session.access_token;
}
async function invoke(account:string,body:Record<string,unknown>){
 if(!supabase)throw new Error("unavailable");
 const token=await accountToken(account);
 return supabase.functions.invoke("wear-history-mutate",{body:{...body,expectedUserId:account},headers:{Authorization:"Bearer "+token}});
}
async function readRevision(account:string){
 const {data,error}=await invoke(account,{action:"revision"});
 if(error)throw error;
 return revisionValue(data);
}
async function readRows<T extends Entry>(account:string,kind:Kind):Promise<T[]>{
 if(!supabase)throw new Error("unavailable");
 const table=kind==="outfit"?"user_outfit_wear_events":"user_garment_wear_events";
 const fields=kind==="outfit"?"id,item_ids,outfit_name,worn_on,created_at":"id,item_id,worn_on";
 const rows:T[]=[];
 // Stable ID ordering across pages; a concurrent mutation changes the revision.
 for(let offset=0;offset<100000;){
  const {data,error}=await supabase.from(table).select(fields).eq("user_id",account).order("id").range(offset,offset+499);
  if(error||!data)throw error??new Error("unavailable");
  rows.push(...(data as unknown as T[]));
  if(data.length===0)return rows.sort((a,b)=>b.worn_on.localeCompare(a.worn_on)||b.id.localeCompare(a.id));
  // The API may cap rows below the requested page size; only an empty page ends the read.
  offset+=data.length;
 }
 throw new Error("history_limit");
}
export function useWearHistory<T extends Entry>(account:string|null,enabled:boolean,kind:Kind){
 const scopeRef=useRef<Scope<T>|null>(null);
 const [snapshot,setSnapshot]=useState<Snapshot<T>|null>(null);
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(false);
 const [problem,setProblem]=useState<Problem|null>(null),[legacy,setLegacy]=useState(false);
 useEffect(()=>{
  setSnapshot(null);setBusy(false);setProblem(null);setLegacy(false);setLoading(Boolean(account&&enabled));
  if(!account||!enabled||!supabase)return;
  const client=supabase;
  let active=true,timer:ReturnType<typeof setTimeout>|undefined;
  const scope:Scope<T>={snapshot:null,busy:false,pending:false,generation:0,refresh:async()=>{},schedule:()=>{}};
  scopeRef.current=scope;
  scope.refresh=async()=>{
   if(!active||scopeRef.current!==scope)return;
   const version=beginWearRead(scope);setSnapshot(null);setLoading(true);
   const current=()=>active&&version===scope.generation&&scopeRef.current===scope;
   try{
    const before=await readRevision(account);
    if(!current())return;
    const rows=await readRows<T>(account,kind);
    if(!current())return;
    const after=await readRevision(account);
    if(!current())return;
    const next={account,revision:after,rows};
    if(!acceptWearRead(scope,version,before,after,next)){setProblem("changed");return;}
    setSnapshot(next);
   }catch{if(current())setProblem("unavailable");}
   finally{if(current())setLoading(false);}
  };
  const schedule=()=>{
   if(!active||scopeRef.current!==scope)return;
   if(!invalidateWear(scope))return; // preserve the notification until the write finishes
   setSnapshot(null);setLoading(true);
   if(timer!==undefined)clearTimeout(timer);
   timer=setTimeout(()=>{if(active&&!scope.busy)void scope.refresh();},100);
  };
  scope.schedule=schedule;
  const {data:auth}=client.auth.onAuthStateChange((_event,session)=>{
   if(session?.user.id!==account||!session.user.email_confirmed_at){
    scope.generation++;scope.snapshot=null;
    if(scopeRef.current===scope)scopeRef.current=null;
    setSnapshot(null);setLoading(false);setBusy(false);
    if(timer!==undefined)clearTimeout(timer);
   }
  });
  const table=kind==="outfit"?"user_outfit_wear_events":"user_garment_wear_events";
  const channel=client.channel("atomic-wear-"+kind+"-"+account+"-"+crypto.randomUUID())
   .on("postgres_changes",{event:"*",schema:"public",table,filter:"user_id=eq."+account},schedule)
   .subscribe(status=>{if(status==="SUBSCRIBED")schedule();});
  const focus=()=>schedule();
  window.addEventListener("focus",focus);
  void scope.refresh();
  return()=>{
   active=false;scope.generation++;scope.snapshot=null;
   if(scopeRef.current===scope)scopeRef.current=null;
   if(timer!==undefined)clearTimeout(timer);
   window.removeEventListener("focus",focus);
   auth.subscription.unsubscribe();void client.removeChannel(channel);
  };
 },[account,enabled,kind]);

 const visible=enabled&&snapshot?.account===account?snapshot:null;
 async function mutate(command:WearCommand){
  const scope=scopeRef.current;
  // Compare to the exact snapshot rendered by this handler, not a newer ref.
  if(!account||!enabled||!visible||!scope||!beginWearMutation(scope,visible))return false;
  setSnapshot(null);setBusy(true);setProblem(null);setLegacy(false);
  let applied=false,legacyPreserved=false,failed:Problem|null=null;
  try{
   const {data,error}=await invoke(account,{...command,expectedRevision:visible.revision});
   if(error){
    const status=(error as {context?:{status?:number}}).context?.status;
    failed=status===409||status===404?"changed":"uncertain";
   }else if(data?.status==="applied"&&data.revision===visible.revision+1&&data.entryId===("entryId" in command?command.entryId:null)&&typeof data.legacyPreserved==="boolean"){
    applied=true;legacyPreserved=data.legacyPreserved;
   }else failed="uncertain";
  }catch{failed="uncertain";}
  finally{
   if(scopeRef.current===scope){
    await scope.refresh();
    if(scopeRef.current===scope){
     const deferred=finishWearMutation(scope);setBusy(false);
     if(failed)setProblem(failed);
     if(legacyPreserved)setLegacy(true);
     if(deferred)scope.schedule();
    }
   }
  }
  return applied&&scopeRef.current===scope;
 }
 function reload(){
  const scope=scopeRef.current;
  if(scope&&!scope.busy){setProblem(null);void scope.refresh();}
 }
 return {rows:visible?.rows??(EMPTY as T[]),ready:Boolean(visible)&&!busy,hasSnapshot:Boolean(visible),loading,busy,problem,legacy,mutate,reload};
}

const messages={
 en:{unavailable:"Wear history could not be loaded. Reload before editing.",changed:"Wear history changed. Review the refreshed records before trying again.",uncertain:"The change could not be confirmed. Check your history before repeating it.",legacy:"Older garment wear dates were preserved because their origin is unknown. Correct them separately in Wardrobe Insights if needed.",reload:"Reload wear history"},
 nl:{unavailable:"De draaggeschiedenis kon niet worden geladen. Laad opnieuw voordat je iets wijzigt.",changed:"De draaggeschiedenis is gewijzigd. Controleer de vernieuwde gegevens voordat je opnieuw probeert.",uncertain:"De wijziging kon niet worden bevestigd. Controleer je geschiedenis voordat je ze herhaalt.",legacy:"Oudere draagdatums zijn behouden omdat hun herkomst onbekend is. Pas ze zo nodig apart aan bij Kledingkastinzichten.",reload:"Draaggeschiedenis opnieuw laden"},
 fr:{unavailable:"Impossible de charger l’historique. Rechargez-le avant toute modification.",changed:"L’historique a changé. Vérifiez les données actualisées avant de réessayer.",uncertain:"La modification n’a pas pu être confirmée. Vérifiez votre historique avant de la répéter.",legacy:"Les anciennes dates ont été conservées car leur origine est inconnue. Corrigez-les séparément dans les statistiques de garde-robe si nécessaire.",reload:"Recharger l’historique"},
 de:{unavailable:"Der Verlauf konnte nicht geladen werden. Lade ihn vor Änderungen erneut.",changed:"Der Verlauf wurde geändert. Prüfe die aktualisierten Einträge vor einem erneuten Versuch.",uncertain:"Die Änderung konnte nicht bestätigt werden. Prüfe den Verlauf, bevor du sie wiederholst.",legacy:"Ältere Tragedaten wurden erhalten, da ihre Herkunft unbekannt ist. Korrigiere sie bei Bedarf separat in der Kleiderschrankanalyse.",reload:"Verlauf neu laden"}
};
export function wearMessage(language:string,key: keyof typeof messages.en){
 return messages[language as keyof typeof messages]?.[key]??messages.en[key];
}
