import { SwatchSelect } from "../../components/SwatchSelect";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "../../lib/supabase";
import type { RealtimeChannel } from "@supabase/supabase-js";
import {useStyleDataRefresh} from "../../lib/use-style-data-refresh";
import { loadUserStyleData } from "../../lib/user-style-data";
import { useI18n } from "../../lib/i18n";
import type { GarmentStatus, GarmentStatusRecord, OutfitWearRecord } from "./rotation";
import { sortWearHistory } from "./rotation";
import {useWearHistory,localWearDate,wearMessage} from "./useWearHistory";
import "./outfit-history.css";

type Garment = { id: string; name: string; category: string };
const translations: Record<string, Record<string,string>> = {
 en: {title:"Wear history",subtitle:"A considered record of the outfits you have worn and the pieces currently in rotation.",history:"OUTFIT HISTORY",garments:"GARMENT AVAILABILITY",empty:"Your outfit history will appear here when you record an outfit as worn.",date:"Worn on",save:"Save date",delete:"Delete",available:"In wardrobe",laundry:"In the laundry",unavailable:"Unavailable",repair:"Being repaired",status:"Status",repeat:"Avoid repeating a complete outfit for",off:"Off",seven:"7 days",fourteen:"14 days",thirty:"30 days",saveSettings:"Save rotation preference",premium:"SWATCHWELL PREMIUM",signin:"Sign in to manage your outfit rotation.",loading:"Loading your rotation...",error:"Your outfit rotation could not be loaded.",saved:"Your changes have been saved.",confirm:"Delete this wear record?",include:"History and status are private to your account."},
 nl: {title:"Draaggeschiedenis",subtitle:"Een overzicht van gedragen outfits en de kledingstukken die momenteel beschikbaar zijn.",history:"OUTFITHISTORIE",garments:"BESCHIKBAARHEID KLEDING",empty:"Je outfithistorie verschijnt hier zodra je een outfit als gedragen registreert.",date:"Gedragen op",save:"Datum opslaan",delete:"Verwijderen",available:"In de kledingkast",laundry:"In de was",unavailable:"Niet beschikbaar",repair:"In herstelling",status:"Status",repeat:"Vermijd herhaling van een volledige outfit gedurende",off:"Uit",seven:"7 dagen",fourteen:"14 dagen",thirty:"30 dagen",saveSettings:"Rotatievoorkeur opslaan",premium:"SWATCHWELL PREMIUM",signin:"Meld je aan om je outfitrotatie te beheren.",loading:"Je rotatie laden...",error:"Je outfitrotatie kon niet worden geladen.",saved:"Je wijzigingen zijn opgeslagen.",confirm:"Deze draagregistratie verwijderen?",include:"Je geschiedenis en statussen zijn privé voor je account."},
 fr: {title:"Historique des tenues",subtitle:"Un historique des tenues portées et des pièces actuellement disponibles.",history:"HISTORIQUE DES TENUES",garments:"DISPONIBILITÉ DES VÊTEMENTS",empty:"Votre historique apparaîtra lorsque vous enregistrerez une tenue portée.",date:"Portée le",save:"Enregistrer la date",delete:"Supprimer",available:"Dans la garde-robe",laundry:"À laver",unavailable:"Indisponible",repair:"En réparation",status:"Statut",repeat:"Éviter de répéter une tenue complète pendant",off:"Désactivé",seven:"7 jours",fourteen:"14 jours",thirty:"30 jours",saveSettings:"Enregistrer la préférence",premium:"SWATCHWELL PREMIUM",signin:"Connectez-vous pour gérer votre rotation.",loading:"Chargement de votre rotation...",error:"Impossible de charger votre rotation.",saved:"Modifications enregistrées.",confirm:"Supprimer cet historique ?",include:"Votre historique et vos statuts restent privés."},
 de: {title:"Outfit-Verlauf",subtitle:"Eine Übersicht getragener Outfits und aktuell verfügbarer Kleidungsstücke.",history:"OUTFIT-VERLAUF",garments:"VERFÜGBARKEIT DER KLEIDUNG",empty:"Dein Outfit-Verlauf erscheint hier, sobald du ein Outfit als getragen markierst.",date:"Getragen am",save:"Datum speichern",delete:"Löschen",available:"Im Kleiderschrank",laundry:"In der Wäsche",unavailable:"Nicht verfügbar",repair:"In Reparatur",status:"Status",repeat:"Ein vollständiges Outfit nicht erneut tragen innerhalb von",off:"Aus",seven:"7 Tagen",fourteen:"14 Tagen",thirty:"30 Tagen",saveSettings:"Einstellung speichern",premium:"SWATCHWELL PREMIUM",signin:"Melde dich an, um deine Outfit-Rotation zu verwalten.",loading:"Rotation wird geladen...",error:"Outfit-Rotation konnte nicht geladen werden.",saved:"Änderungen gespeichert.",confirm:"Diesen Eintrag löschen?",include:"Verlauf und Status sind nur für dich sichtbar."}
};
export default function OutfitHistory({isPremium,onSignIn,accountId}:{isPremium:boolean;onSignIn:()=>void;accountId:string|null}) {
 const {language}=useI18n(); const tr=(key:string)=>translations[language]?.[key]??translations.en[key]??key;
 const [userId,setUserId]=useState<string|null>(null),[wardrobe,setWardrobe]=useState<Garment[]>([]),[statuses,setStatuses]=useState<GarmentStatusRecord[]>([]),[repeatDays,setRepeatDays]=useState("7"),[loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const wear=useWearHistory<OutfitWearRecord>(accountId,isPremium,"outfit"),history=wear.rows;
 // The workspace already has a verified owner. INITIAL_SESSION, SIGNED_IN
 // and TOKEN_REFRESHED for that same owner must not restart this view.
 const ownerRef=useRef<string|null>(null);
 const reloadRef=useRef<()=>Promise<void>>(async()=>{});
 const languageRef=useRef(language);
 useEffect(()=>{languageRef.current=language;},[language]);
 const refresh=useCallback(async(id:string,current:()=>boolean=()=>ownerRef.current===id)=>{
   const client=supabase;
   if(!client||!current())return;
   const [s,p]=await Promise.all([
     client.from("user_garment_statuses").select("item_id,status,updated_at").eq("user_id",id),
     client.from("user_outfit_rotation_settings").select("repeat_days").eq("user_id",id).maybeSingle(),
   ]);
   if(!current())return;
   if(s.error)throw s.error;if(p.error)throw p.error;
   setStatuses((s.data??[]) as GarmentStatusRecord[]);
   if([0,7,14,30].includes(Number(p.data?.repeat_days)))setRepeatDays(String(p.data?.repeat_days));
 },[]);
 useEffect(()=>{
   const client=supabase;
   ownerRef.current=isPremium&&client?accountId:null;
   setUserId(null);setWardrobe([]);setStatuses([]);setRepeatDays("7");setError("");setNotice("");
   if(!isPremium||!client||!accountId){setLoading(false);return;}
   let active=true,reading=false,pending=false;
   let channel:RealtimeChannel|null=null;
   const id=accountId;
   const current=()=>active&&ownerRef.current===id;
   const report=(e:unknown)=>{if(current())setError(e instanceof Error?e.message:translations[languageRef.current]?.error??translations.en.error);};
   async function load(){
     if(!current())return;
     if(reading){pending=true;return;}
     reading=true;pending=false;setLoading(true);setError("");
     try{
       const style=await loadUserStyleData();
       if(!current())return;
       if(style?.userId!==id)throw new Error(translations[languageRef.current]?.error??translations.en.error);
       setWardrobe(style.wardrobe.filter((x):x is Garment=>!!x&&typeof x==="object"&&"id" in x&&typeof x.id==="string"&&"name" in x&&typeof x.name==="string"&&"category" in x&&typeof x.category==="string"));
       await refresh(id,current);
       if(!current())return;
       setUserId(id);
       if(!channel){
         const rotationChanged=()=>{if(current())void refresh(id,current).catch(report);};
         channel=client!.channel("outfit-rotation-"+id)
           .on("postgres_changes",{event:"*",schema:"public",table:"user_garment_statuses",filter:"user_id=eq."+id},rotationChanged)
           .on("postgres_changes",{event:"*",schema:"public",table:"user_outfit_rotation_settings",filter:"user_id=eq."+id},rotationChanged)
           .subscribe();
       }
     }catch(e){report(e);}
     finally{
       reading=false;
       if(current()){
         if(pending){pending=false;void load();}
         else setLoading(false);
       }
     }
   }
   reloadRef.current=load;
   const {data:listener}=client.auth.onAuthStateChange((_event,session)=>{
     if(!current())return;
     if(session?.user.id===id&&session.user.email_confirmed_at)return;
     // Clear the previous account before a new owner can render.
     ownerRef.current=null;setUserId(null);setWardrobe([]);setStatuses([]);setLoading(false);
   });
   void load();
   return()=>{
     active=false;ownerRef.current=null;reloadRef.current=async()=>{};
     listener.subscription.unsubscribe();if(channel)void client.removeChannel(channel);
   };
 },[isPremium,accountId,refresh]);
 useStyleDataRefresh(isPremium?accountId:null,()=>reloadRef.current(),loading||wear.busy);
 const names=useMemo(()=>new Map(wardrobe.map(g=>[g.id,g.name])),[wardrobe]);
 const ordered=useMemo(()=>sortWearHistory(history),[history]);
 const setStatus=async(itemId:string,status:GarmentStatus)=>{if(!supabase||!userId||userId!==accountId||ownerRef.current!==userId)return;setError("");try{if(status==="available"){const {error}=await supabase.from("user_garment_statuses").delete().eq("user_id",userId).eq("item_id",itemId);if(error)throw error;}else{const {error}=await supabase.from("user_garment_statuses").upsert({user_id:userId,item_id:itemId,status,updated_at:new Date().toISOString()},{onConflict:"user_id,item_id"});if(error)throw error;}await refresh(userId);setNotice(tr("saved"));}catch(e){setError(e instanceof Error?e.message:tr("error"));}};
 const changeDate=async(entry:OutfitWearRecord,date:string)=>{if(!wear.ready||!date||userId!==accountId)return;setNotice("");if(await wear.mutate({action:"outfit_move",entryId:entry.id,wornOn:date}))setNotice(tr("saved"));};
 const remove=async(entry:OutfitWearRecord)=>{if(!wear.ready||userId!==accountId||!window.confirm(tr("confirm")))return;setNotice("");if(await wear.mutate({action:"outfit_remove",entryId:entry.id}))setNotice(tr("saved"));};
 const saveRepeat=async()=>{if(!supabase||!userId||userId!==accountId||ownerRef.current!==userId)return;const {error}=await supabase.from("user_outfit_rotation_settings").upsert({user_id:userId,repeat_days:Number(repeatDays),updated_at:new Date().toISOString()},{onConflict:"user_id"});if(error)setError(error.message);else setNotice(tr("saved"));};
 if(!userId&&!loading)return <main className="page-content outfit-history-page"><section className="outfit-history-gate"><h1>{tr("title")}</h1><p>{tr("signin")}</p><button className="primary-button" onClick={onSignIn}>{tr("Sign in")}</button></section></main>;
 return <main className="page-content subpage outfit-history-page"><header className="outfit-history-intro"><span className="eyebrow">SWATCHWELL PREMIUM · YOUR ROTATION</span><h1>{tr("title")}</h1><p>{tr("subtitle")}</p></header>{error&&<p className="outfit-history-message is-error" role="alert">{error}</p>}{notice&&<p className="outfit-history-message" role="status">{notice}</p>}{wear.problem&&<p role="alert">{wearMessage(language,wear.problem)} <button type="button" disabled={wear.busy} onClick={wear.reload}>{wearMessage(language,"reload")}</button></p>}{wear.legacy&&<p role="status">{wearMessage(language,"legacy")}</p>}{(loading||wear.loading||wear.busy)?<p>{tr("loading")}</p>:!wear.hasSnapshot?null:<><section className="outfit-history-panel"><div className="outfit-history-heading"><span className="eyebrow">{tr("history")}</span><strong>{history.length}</strong></div>{ordered.length===0?<p>{tr("empty")}</p>:<div className="outfit-history-list">{ordered.map(entry=><article key={entry.id}><div><strong>{entry.outfit_name||tr("title")}</strong><small>{entry.item_ids.map(id=>names.get(id)||id).join(" · ")}</small></div><label>{tr("date")}<input type="date" value={entry.worn_on} max={localWearDate()} disabled={!wear.ready} onChange={e=>void changeDate(entry,e.target.value)}/></label><button type="button" disabled={!wear.ready} onClick={()=>void remove(entry)}>{tr("delete")}</button></article>)}</div>}</section><section className="outfit-history-panel"><div className="outfit-history-heading"><span className="eyebrow">{tr("garments")}</span><strong>{wardrobe.length}</strong></div><div className="outfit-status-list">{wardrobe.map(item=>{const status=statuses.find(s=>s.item_id===item.id)?.status??"available";return <label key={item.id}><span><strong>{item.name}</strong><small>{tr("status")}</small></span><SwatchSelect aria-label={item.name+" — "+tr("status")} value={status} onValueChange={e=>void setStatus(item.id,e as GarmentStatus)}>{(["available","laundry","unavailable","repair"] as GarmentStatus[]).map(value=><option key={value} value={value}>{tr(value)}</option>)}</SwatchSelect></label>;})}</div></section><section className="outfit-history-panel"><span className="eyebrow">SMART ROTATION</span><h2>{tr("repeat")}</h2><div className="outfit-repeat-control"><SwatchSelect aria-label={tr("repeat")} value={repeatDays} onValueChange={e=>setRepeatDays(e)}><option value="0">{tr("off")}</option><option value="7">{tr("seven")}</option><option value="14">{tr("fourteen")}</option><option value="30">{tr("thirty")}</option></SwatchSelect><button className="primary-button" onClick={()=>void saveRepeat()}>{tr("saveSettings")}</button></div><p>{tr("include")}</p></section></>}</main>;
}
