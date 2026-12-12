import { SwatchSelect } from "../../components/SwatchSelect";
import { Icon } from "../../components/Icon";
import { useCallback,useEffect,useRef,useState } from "react";
import { useI18n,translateCategory } from "../../lib/i18n";
import { useWebPremiumResource } from "../../lib/use-web-premium-resource";
import { premiumSyncText,type PremiumSyncKey } from "../../lib/premium-sync-copy";
import { sortOutfitLayers,type WardrobeGarment,type WardrobeCategory } from "../wardrobe/wardrobe-adapter";
import { createTravelPlan,validateTrip,getTravelMissingCategories,addPackingGarment,removePackingGarment,refreshTravelDay,regenerateTravelPlan,type TripInput,type TravelPlan,type TripType } from "./travel";
import { sameTravelStorageEntry,removedTravelItemIds,isBaseTop } from "@swatchwell/outfit-engine";
import { loadWebTravel,saveWebTravel,deleteWebTravel,type WebTravelSnapshot } from "./travel-store";
import "./travel-capsule.css";

const initial:TripInput={destination:"",startDate:"",endDate:"",tripType:"city",activities:["Sightseeing"],dressCode:"Smart casual",weather:""};
const activityOptions=["Sightseeing","Dining","Business meetings","Beach","Hiking","Events","Travel days"];
const basicEssentials=["Underwear","Socks","Sleepwear","Toiletries","Phone charger","Travel documents"];
const tables=["user_travel_plans"];
type BuildChange=(plan:TravelPlan,snapshot:WebTravelSnapshot)=>TravelPlan|null;
export default function TravelCapsule({accountId}:{accountId:string}){
 const {t,language}=useI18n(),m=(key:PremiumSyncKey)=>premiumSyncText(language,key);
 const loader=useCallback((current:()=>boolean)=>loadWebTravel(accountId,current),[accountId]);
 const resource=useWebPremiumResource(accountId,loader,tables);
 const [input,setInput]=useState<TripInput>(initial),[activeId,setActiveId]=useState<string|null>(null);
 const [creationId,setCreationId]=useState<string|null>(null);
 const [error,setError]=useState(""),[newEssential,setNewEssential]=useState(""),[selectedWardrobeItem,setSelectedWardrobeItem]=useState("");
 const initialized=useRef(false);
 const plans=resource.data?.plans??[],activeEntry=plans.find(entry=>entry.id===activeId),activePlan=activeEntry?.plan??null;
 const created=creationId?plans.find(entry=>entry.id===creationId):undefined;
 const wardrobe:WardrobeGarment[]=(resource.data?.wardrobe??[]).map(({item,categoryLabel})=>({...item,category:categoryLabel as WardrobeCategory}));
 const generatorWardrobe=(resource.data?.wardrobe??[]).map(garment=>garment.item);
 const photos=resource.data?.photos??{},loading=resource.loading,busy=resource.busy,locked=!resource.data||loading||busy||resource.error;
 const missingCategories=getTravelMissingCategories(generatorWardrobe);
 const missingPieces=activeEntry?removedTravelItemIds(activeEntry):[];
 useEffect(()=>{
   if(!resource.data||initialized.current)return;
   initialized.current=true;
   const first=resource.data.plans[0];
   if(first){setActiveId(first.id);setInput(first.plan.input);}
 },[resource.data]);
 function select(id:string){
   const selected=plans.find(entry=>entry.id===id);
   if(locked||!selected)return;
   setActiveId(id);setInput(selected.plan.input);setSelectedWardrobeItem("");setNewEssential("");setError("");
   if(id===creationId)setCreationId(null);
 }
 const updateInput=(patch:Partial<TripInput>)=>setInput(v=>({...v,...patch}));
 async function generate(){
   if(locked||created)return;
   const invalid=validateTrip(input);
   if(invalid){setError(t(invalid));return;}
   if(!wardrobe.length){setError(t("Add clothes to your wardrobe before creating a packing list."));return;}
   setError("");
   await resource.mutate(async(snapshot,current)=>{
     const id=creationId??crypto.randomUUID();
     if(snapshot.plans.some(entry=>entry.id===id))throw new Error("Trip already exists");
     const plan=createTravelPlan({...input,destination:input.destination.trim(),activities:[...input.activities]},snapshot.wardrobe.map(garment=>garment.item),snapshot.season,()=>id);
     // Keep the ID before any uncertain network response; never upsert.
     if(current())setCreationId(id);
     await saveWebTravel(accountId,plan,null,current);
     if(current()){setActiveId(id);setCreationId(null);setSelectedWardrobeItem("");setNewEssential("");}
   });
 }
 async function changeActive(build:BuildChange){
   if(locked||!activeEntry)return false;
   setError("");
   return resource.mutate(async(snapshot,current)=>{
     const latest=snapshot.plans.find(entry=>entry.id===activeEntry.id);
     if(!latest||!sameTravelStorageEntry(latest,activeEntry))throw new Error("Trip changed");
     const next=build(latest.plan,snapshot);
     if(!next||next===latest.plan)return;
     await saveWebTravel(accountId,next,latest,current);
   });
 }
 const toggleItem=(id:string)=>changeActive(plan=>({...plan,entries:plan.entries.map(x=>x.itemId===id?{...x,packed:!x.packed}:x)}));
 const toggleEssential=(id:string)=>changeActive(plan=>({...plan,essentials:plan.essentials.map(x=>x.id===id?{...x,packed:!x.packed}:x)}));
 async function addEssential(name:string,clear=false){
   const normalized=name.trim();
   if(locked||!activePlan||!normalized||normalized.length>120)return;
   if(activePlan.essentials.some(item=>item.name.trim().toLowerCase()===normalized.toLowerCase())){setError(m("duplicateEssential"));return;}
   if(await changeActive(plan=>({...plan,essentials:[...plan.essentials,{id:crypto.randomUUID(),name:normalized,packed:false}]}))&&clear)setNewEssential("");
 }
 const removeGarment=(id:string)=>{if(!locked&&window.confirm(m("removePiece")))void changeActive(plan=>removePackingGarment(plan,id));};
 const removeEssential=(id:string)=>{if(!locked&&window.confirm(m("removeEssential")))void changeActive(plan=>({...plan,essentials:plan.essentials.filter(x=>x.id!==id)}));};
 async function addGarment(){
   if(!selectedWardrobeItem)return;
   if(await changeActive((plan,snapshot)=>addPackingGarment(plan,selectedWardrobeItem,new Set(snapshot.wardrobe.map(g=>g.item.id)))))setSelectedWardrobeItem("");
 }
 async function refreshDay(index:number){
   if(locked||!activePlan)return;
   const next=refreshTravelDay(activePlan,index,generatorWardrobe,resource.data?.season);
   if(!next){setError(t("No alternative outfit is available for this day."));return;}
   await changeActive(()=>next);
 }
 async function removePlan(){
   if(locked||!activeEntry||!window.confirm(m("deleteTrip")))return;
   setError("");
   await resource.mutate(async(snapshot,current)=>{
     const latest=snapshot.plans.find(entry=>entry.id===activeEntry.id);
     if(!latest||!sameTravelStorageEntry(latest,activeEntry))throw new Error("Trip changed");
     await deleteWebTravel(accountId,latest,current);
     if(current()){setActiveId(null);setInput(initial);setSelectedWardrobeItem("");setNewEssential("");}
   });
 }
 const regenerate=()=>{if(!locked&&window.confirm(m("regenerate")))void changeActive((plan,snapshot)=>regenerateTravelPlan(plan,snapshot.wardrobe.map(g=>g.item),snapshot.season));};
 const addActivity=(value:string)=>updateInput({activities:input.activities.includes(value)?input.activities.filter(x=>x!==value):[...input.activities,value]});
 const locale=language==="nl"?"nl-BE":language==="fr"?"fr-BE":language==="de"?"de-DE":"en-GB";
 const allPacked=(activePlan?.entries.filter(x=>x.packed).length??0)+(activePlan?.essentials.filter(x=>x.packed).length??0);
 const total=(activePlan?.entries.length??0)+(activePlan?.essentials.length??0);
 const incomplete=(ids:string[])=>{const pieces=generatorWardrobe.filter(item=>ids.includes(item.id));return !pieces.some(isBaseTop)||!pieces.some(item=>item.category==="pants")||(generatorWardrobe.some(item=>item.category==="shoes")&&!pieces.some(item=>item.category==="shoes"));};
 const existingEssentials=new Set((activePlan?.essentials??[]).map(x=>x.name.trim().toLowerCase()));
 return <main className="page-content travel-page"><header className="travel-intro"><span className="eyebrow">SWATCHWELL PREMIUM · TRAVEL</span><h1>{t("Travel,")} <em>{t("thoughtfully packed.")}</em></h1><p>{t("A compact travel wardrobe, built around the pieces you already own.")}</p></header>
 <div className="travel-summary-actions"><button type="button" disabled={busy||loading} onClick={()=>void resource.reload()}>{m("reload")}</button><button type="button" disabled={locked||!!creationId} onClick={()=>{setActiveId(null);setInput(initial);setError("");}}>{m("newTrip")}</button></div><section className="travel-form"><div className="travel-field"><label>{t("Destination")}</label><input aria-label={t("Destination")} disabled={locked} maxLength={160} value={input.destination} onChange={e=>updateInput({destination:e.target.value})} placeholder={t("e.g. Paris, France")}/></div><div className="travel-field"><label>{t("Departure")}</label><input aria-label={t("Departure")} disabled={locked} type="date" value={input.startDate} onChange={e=>updateInput({startDate:e.target.value})}/></div><div className="travel-field"><label>{t("Return")}</label><input aria-label={t("Return")} disabled={locked} type="date" min={input.startDate||undefined} value={input.endDate} onChange={e=>updateInput({endDate:e.target.value})}/></div><div className="travel-field"><label>{t("Trip type")}</label><SwatchSelect aria-label={t("Trip type")} disabled={locked} value={input.tripType} onValueChange={e=>updateInput({tripType:e as TripType})}><option value="city">{t("City break")}</option><option value="business">{t("Business")}</option><option value="relaxing">{t("Relaxing")}</option><option value="outdoor">{t("Outdoor")}</option></SwatchSelect></div><div className="travel-field"><label>{t("Dress code")}</label><SwatchSelect aria-label={t("Dress code")} disabled={locked} value={input.dressCode} onValueChange={e=>updateInput({dressCode:e})}><option value="Casual">{t("Casual")}</option><option value="Smart casual">{t("Smart casual")}</option><option value="Formal">{t("Formal")}</option></SwatchSelect></div><div className="travel-field"><label>{t("Weather (optional)")}</label><input disabled={locked} maxLength={160} value={input.weather} onChange={e=>updateInput({weather:e.target.value})} placeholder={t("e.g. 12–18°C, changeable")}/></div><fieldset className="travel-activities"><legend>{t("Expected activities")}</legend>{activityOptions.map(value=><label key={value}><input disabled={locked} type="checkbox" checked={input.activities.includes(value)} onChange={()=>addActivity(value)}/>{t(value)}</label>)}</fieldset><button className="primary-button" disabled={locked||!!created} onClick={()=>void generate()}>{busy?t("Creating your list..."):t("Generate packing list")} <Icon name="arrow-right"/></button></section>
 {resource.error&&<p role="alert" className="travel-error">{m("loadFailed")}</p>}{resource.mutationFailed&&<p role="alert" className="travel-error">{m("uncertain")}</p>}{creationId&&<div role="status" className="travel-empty"><p>{m("pendingTrip")}</p>{created&&<button type="button" disabled={locked} onClick={()=>select(created.id)}>{m("openCreated")}</button>}</div>}{activeId&&!activeEntry&&resource.data&&!loading&&!creationId&&<p role="status">{m("removedTrip")}</p>}
 {error&&<p className="travel-error" role="alert">{error}</p>}{loading&&<p>{t("Loading your wardrobe...")}</p>}{!wardrobe.length&&!loading&&<p>{t("Add clothes to your wardrobe before creating a packing list.")}</p>}{wardrobe.length>0&&missingCategories.length>0&&<p className="travel-error" role="status">{t("Your wardrobe is missing categories used for outfit suggestions:")} {missingCategories.map(x=>t(x)).join(", ")}. {t("You can still build a packing list from the available pieces.")}</p>}
 {plans.length>0&&<nav className="travel-saved-trips" aria-label={t("Saved trips")}>{plans.map(entry=><button key={entry.id} disabled={locked} className={entry.id===activeId?"active":""} onClick={()=>select(entry.id)}>{entry.plan.input.destination}</button>)}</nav>}
 {activePlan&&<><section className="travel-summary"><div><span className="eyebrow">{activePlan.input.destination.toUpperCase()}</span><h2>{new Intl.DateTimeFormat(locale,{day:"numeric",month:"long"}).format(new Date(activePlan.input.startDate+"T12:00:00"))} – {new Intl.DateTimeFormat(locale,{day:"numeric",month:"long",year:"numeric"}).format(new Date(activePlan.input.endDate+"T12:00:00"))}</h2><p>{activePlan.days.length} {t("days")} · {allPacked}/{total} {t("packed")}</p><progress aria-label={m("progress")} max={Math.max(total,1)} value={allPacked}/></div><div className="travel-summary-actions"><button onClick={()=>void regenerate()} disabled={locked}>{t("Regenerate outfits")}</button><button onClick={()=>void removePlan()} disabled={locked}>{t("Delete trip")}</button></div></section>
 {missingPieces.length>0&&<p className="travel-error" role="status">{m("removedPieces")}</p>}<section className="travel-days"><span className="eyebrow">{t("YOUR ITINERARY")}</span><h2>{t("Outfits by day")}</h2><div className="travel-day-grid">{activePlan.days.map((day,index)=><article className="travel-day" key={day.date}><small>{new Intl.DateTimeFormat(locale,{weekday:"long",day:"numeric",month:"short"}).format(new Date(day.date+"T12:00:00"))}</small><strong>{t(day.activity)}</strong><div className="travel-day-items">{day.itemIds.length===0?<small>{t("No compatible outfit is available for this day.")}</small>:incomplete(day.itemIds)&&<small className="travel-error">{m("incompleteDay")}</small>}{sortOutfitLayers(day.itemIds.map(id=>wardrobe.find(x=>x.id===id)).filter((item):item is WardrobeGarment=>Boolean(item))).map(item=><div className="travel-day-item" key={item.id}>{photos[item.id]?<img src={photos[item.id]} alt=""/>:<span className="travel-day-swatch" style={{backgroundColor:item.color}}/>}<span>{item.name}</span></div>)}</div><button type="button" onClick={()=>void refreshDay(index)} disabled={locked}>{t("Refresh day")}</button></article>)}</div></section>
 <section className="travel-list"><div><span className="eyebrow">{t("FROM YOUR WARDROBE")}</span><h2>{t("Packing list")}</h2><form className="travel-add-garment" onSubmit={e=>{e.preventDefault();void addGarment()}}><SwatchSelect aria-label={t("Add a wardrobe piece")} disabled={locked} value={selectedWardrobeItem} onValueChange={e=>setSelectedWardrobeItem(e)}><option value="">{t("Add a wardrobe piece")}</option>{wardrobe.filter(item=>!activePlan.entries.some(entry=>entry.itemId===item.id)).map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</SwatchSelect><button type="submit" disabled={locked||!selectedWardrobeItem}>+</button></form>{activePlan.entries.map(entry=>{const item=wardrobe.find(x=>x.id===entry.itemId);if(!item)return null;return <div className="travel-item" key={entry.itemId}><input aria-label={t("packed")+": "+item.name} type="checkbox" disabled={locked} checked={entry.packed} onChange={()=>void toggleItem(entry.itemId)}/>{photos[item.id]?<img src={photos[item.id]} alt=""/>:<span className="travel-swatch" style={{backgroundColor:item.color}}/>}<span><strong>{item.name}</strong><small>{translateCategory(item.category,t)}{activePlan.extraItemIds?.includes(item.id)?" · "+t("Extra packed piece"):""}</small></span><button type="button" disabled={locked} onClick={()=>void removeGarment(item.id)} aria-label={t("Remove from packing list")+": "+item.name}>×</button></div>})}</div>
 <div><span className="eyebrow">{t("TRAVEL ESSENTIALS")}</span><h2>{t("Essentials")}</h2>{activePlan.essentials.map(item=><div className="travel-essential" key={item.id}><label><input type="checkbox" disabled={locked} checked={item.packed} onChange={()=>void toggleEssential(item.id)}/>{t(item.name)}</label><button type="button" disabled={locked} onClick={()=>removeEssential(item.id)} aria-label={t("Remove")+" "+t(item.name)}>×</button></div>)}{basicEssentials.some(name=>!existingEssentials.has(name.toLowerCase()))&&<div className="travel-common-essentials"><strong>{m("commonEssentials")}</strong><p>{m("essentialsHint")}</p><div>{basicEssentials.filter(name=>!existingEssentials.has(name.toLowerCase())).map(name=><button key={name} type="button" disabled={locked} onClick={()=>void addEssential(name)}>{m("addEssential")}: {t(name)}</button>)}</div></div>}<form onSubmit={e=>{e.preventDefault();void addEssential(newEssential,true)}} className="travel-add-essential"><input aria-label={t("Add an essential")} disabled={locked} maxLength={120} value={newEssential} onChange={e=>setNewEssential(e.target.value)} placeholder={t("Add an essential")}/><button type="submit" disabled={locked||!newEssential.trim()}>+</button></form></div></section></>}
 {!activePlan&&plans.length===0&&!loading&&<section className="travel-empty"><h2>{t("Your next trip starts here.")}</h2><p>{t("Enter your destination and dates to build a packing list from your wardrobe.")}</p></section>}
 </main>;
}
