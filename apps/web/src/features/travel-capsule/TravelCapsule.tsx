import { Icon } from "../../components/Icon";
import { useCallback,useEffect,useMemo,useRef,useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { useI18n,translateCategory } from "../../lib/i18n";
import type { ColorSeason } from "@swatchwell/color-engine";
import { supabase } from "../../lib/supabase";
import { loadUserStyleData } from "../../lib/user-style-data";
import { getWardrobePhotoUrl } from "../../lib/wardrobe-photos";
import { toGeneratorWardrobe,sortOutfitLayers,type WardrobeGarment } from "../wardrobe/wardrobe-adapter";
import { createTravelPlan,validateTrip,getTravelMissingCategories,addPackingGarment,removePackingGarment,refreshTravelDay,regenerateTravelPlan,isStoredTravelPlan,sanitizeTravelPlanForWardrobe,type ManualEssential,type PackingEntry,type TripInput,type TravelPlan,type TripType } from "./travel";
import "./travel-capsule.css";

interface Props {isPremium:boolean;}
const initial:TripInput={destination:"",startDate:"",endDate:"",tripType:"city",activities:["Sightseeing"],dressCode:"Smart casual",weather:""};
const activityOptions=["Sightseeing","Dining","Business meetings","Beach","Hiking","Events","Travel days"];
const basicEssentials=["Underwear","Socks","Sleepwear","Toiletries","Phone charger","Travel documents"];
export default function TravelCapsule({isPremium}:Props){
 const {t,language}=useI18n();const [userId,setUserId]=useState<string|null>(null);const [wardrobe,setWardrobe]=useState<WardrobeGarment[]>([]);const [season,setSeason]=useState<ColorSeason|undefined>(undefined);const [photos,setPhotos]=useState<Record<string,string>>({});
 const [input,setInput]=useState<TripInput>(initial);const [plans,setPlans]=useState<TravelPlan[]>([]);const [activeId,setActiveId]=useState<string|null>(null);const [loading,setLoading]=useState(true);const [busy,setBusy]=useState(false);const [error,setError]=useState("");const [newEssential,setNewEssential]=useState("");const [selectedWardrobeItem,setSelectedWardrobeItem]=useState("");
 const activePlan=plans.find(plan=>plan.id===activeId)??null;
 const generatorWardrobe=useMemo(()=>toGeneratorWardrobe(wardrobe),[wardrobe]);
 const ownedIds=useMemo(()=>new Set(wardrobe.map(item=>item.id)),[wardrobe]);
 const mounted=useRef(false);
 const writePending=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 const savePlan=useCallback(async(plan:TravelPlan)=>{
   const client=supabase;
   if(!client||!userId)throw new Error(t("Sign in to save your travel plans."));
   if(writePending.current)return false;
   writePending.current=true;
   setBusy(true);
   try {
     const {data:auth,error:authError}=await client.auth.getUser();
     if(authError||auth.user?.id!==userId||!auth.user.email_confirmed_at||!mounted.current)throw new Error(t("Sign in to save your travel plans."));
     const {error:e}=await client.from("user_travel_plans").upsert({id:plan.id,user_id:userId,plan,updated_at:new Date().toISOString()},{onConflict:"id"});
     if(e)throw e;
     if(!mounted.current)return false;
     setPlans(current=>[plan,...current.filter(x=>x.id!==plan.id)]);
     return true;
   } finally {writePending.current=false;if(mounted.current)setBusy(false)}
 },[userId,t]);
 useEffect(()=>{if(!isPremium||!supabase){setLoading(false);return;}let active=true;let channel:RealtimeChannel|undefined;void(async()=>{setLoading(true);try{const {data:auth}=await supabase!.auth.getUser();if(!active||!auth.user?.email_confirmed_at)return;const id=auth.user.id;setUserId(id);const [style,stored]=await Promise.all([loadUserStyleData(),supabase!.from("user_travel_plans").select("plan").eq("user_id",id).order("updated_at",{ascending:false})]);if(stored.error)throw stored.error;if(!active||style?.userId!==id)return;const items=style.wardrobe.filter((x):x is WardrobeGarment=>Boolean(x&&typeof x==="object"&&"id"in x&&"category"in x&&"name"in x&&"color"in x));setWardrobe(items);setSeason(style.colorProfile?.analysis?.season);const owned=new Set(items.map(item=>item.id));const loaded=(stored.data??[]).map(row=>row.plan).filter(isStoredTravelPlan).map(plan=>sanitizeTravelPlanForWardrobe(plan,owned));setPlans(loaded);setActiveId(loaded[0]?.id??null);if(loaded[0])setInput(loaded[0].input);const photoEntries=await Promise.all(items.map(async item=>{const key=(item as WardrobeGarment&{imageKey?:string}).imageKey;if(!key)return null;try{const url=await getWardrobePhotoUrl(id,item.id,key);return url?[item.id,url] as const:null}catch{return null}}));if(!active)return;setPhotos(Object.fromEntries(photoEntries.filter((x):x is NonNullable<typeof x>=>Boolean(x))));channel=supabase!.channel("travel-plans-"+id).on("postgres_changes",{event:"*",schema:"public",table:"user_travel_plans",filter:"user_id=eq."+id},()=>{void supabase!.from("user_travel_plans").select("plan").eq("user_id",id).order("updated_at",{ascending:false}).then(({data})=>{if(active&&data){const rows=data.map(r=>r.plan).filter(isStoredTravelPlan).map(plan=>sanitizeTravelPlanForWardrobe(plan,owned));setPlans(rows);setActiveId(current=>rows.some(plan=>plan.id===current)?current:rows[0]?.id??null);}})}).subscribe();}catch(e){if(active)setError(e instanceof Error?e.message:t("Could not load your travel plans."));}finally{if(active)setLoading(false)}})();return()=>{active=false;if(channel&&supabase)supabase.removeChannel(channel)}},[isPremium,t]);
 const updateInput=(patch:Partial<TripInput>)=>setInput(v=>({...v,...patch}));
 const missingCategories=getTravelMissingCategories(generatorWardrobe);
 const generate=async()=>{
   if(writePending.current||loading)return;
   const invalid=validateTrip(input);if(invalid){setError(t(invalid));return;}
   if(!wardrobe.length){setError(t("Add clothes to your wardrobe before creating a packing list."));return;}
   setError("");
   try{const generated=createTravelPlan(input,generatorWardrobe,season);if(await savePlan(generated))setActiveId(generated.id)}
   catch(e){if(mounted.current)setError(e instanceof Error?e.message:t("The packing list could not be generated."))}
 };
 const updateActive=async(next:TravelPlan)=>{
   if(!activePlan||writePending.current)return false;
   setError("");
   try{return await savePlan(next)}
   catch(e){if(mounted.current)setError(e instanceof Error?e.message:t("Could not save your changes."));return false}
 };
 const toggleItem=async(entry:PackingEntry)=>{if(!activePlan)return;await updateActive({...activePlan,entries:activePlan.entries.map(x=>x.itemId===entry.itemId?{...x,packed:!x.packed}:x),updatedAt:new Date().toISOString()})};
 const toggleEssential=async(id:string)=>{if(!activePlan)return;await updateActive({...activePlan,essentials:activePlan.essentials.map(x=>x.id===id?{...x,packed:!x.packed}:x),updatedAt:new Date().toISOString()})};
 const addEssential=async()=>{if(!activePlan||!newEssential.trim())return;const item:ManualEssential={id:crypto.randomUUID(),name:newEssential.trim(),packed:false};if(await updateActive({...activePlan,essentials:[...activePlan.essentials,item],updatedAt:new Date().toISOString()}))setNewEssential("")};
 const removeGarment=async(itemId:string)=>{if(activePlan)await updateActive(removePackingGarment(activePlan,itemId))};
 const addGarment=async()=>{
   if(!activePlan||!selectedWardrobeItem)return;
   const next=addPackingGarment(activePlan,selectedWardrobeItem,ownedIds);
   if(next!==activePlan&&await updateActive(next))setSelectedWardrobeItem("");
 };
 const refreshDay=async(index:number)=>{
   if(!activePlan||writePending.current)return;
   try{const next=refreshTravelDay(activePlan,index,generatorWardrobe,season);if(!next){setError(t("No alternative outfit is available for this day."));return;}await updateActive(next)}
   catch(e){if(mounted.current)setError(e instanceof Error?e.message:t("No alternative outfit is available for this day."))}
 };
 const removeEssential=async(id:string)=>{if(!activePlan)return;await updateActive({...activePlan,essentials:activePlan.essentials.filter(x=>x.id!==id),updatedAt:new Date().toISOString()})};
 const removePlan=async(id:string)=>{
   const client=supabase;
   if(!client||!userId||writePending.current)return;
   writePending.current=true;setBusy(true);setError("");
   try{
     const {data:auth,error:authError}=await client.auth.getUser();
     if(authError||auth.user?.id!==userId||!auth.user.email_confirmed_at||!mounted.current)throw new Error(t("Sign in to save your travel plans."));
     const {error:e}=await client.from("user_travel_plans").delete().eq("id",id).eq("user_id",userId);if(e)throw e;
     if(!mounted.current)return;
     const remaining=plans.filter(plan=>plan.id!==id);setPlans(current=>current.filter(plan=>plan.id!==id));
     if(activeId===id){setActiveId(remaining[0]?.id??null);if(remaining[0])setInput(remaining[0].input)}
   }catch(e){if(mounted.current)setError(e instanceof Error?e.message:t("Could not save your changes."))}
   finally{writePending.current=false;if(mounted.current)setBusy(false)}
 };
 const regenerate=async()=>{
   if(!activePlan||writePending.current)return;
   try{await updateActive(regenerateTravelPlan(activePlan,generatorWardrobe,season))}
   catch(e){if(mounted.current)setError(e instanceof Error?e.message:t("The packing list could not be regenerated."))}
 };
 const addActivity=(value:string)=>updateInput({activities:input.activities.includes(value)?input.activities.filter(x=>x!==value):[...input.activities,value]});
 const locale=language==="nl"?"nl-BE":language==="fr"?"fr-BE":language==="de"?"de-DE":"en-GB";
 const allPacked=(activePlan?.entries.filter(x=>x.packed).length??0)+(activePlan?.essentials.filter(x=>x.packed).length??0);const total=(activePlan?.entries.length??0)+(activePlan?.essentials.length??0);
 return <main className="page-content travel-page"><header className="travel-intro"><span className="eyebrow">SWATCHWELL PREMIUM · TRAVEL</span><h1>{t("Travel,")} <em>{t("thoughtfully packed.")}</em></h1><p>{t("A compact travel wardrobe, built around the pieces you already own.")}</p></header>
 <section className="travel-form"><div className="travel-field"><label>{t("Destination")}</label><input value={input.destination} onChange={e=>updateInput({destination:e.target.value})} placeholder={t("e.g. Paris, France")}/></div><div className="travel-field"><label>{t("Departure")}</label><input type="date" value={input.startDate} onChange={e=>updateInput({startDate:e.target.value})}/></div><div className="travel-field"><label>{t("Return")}</label><input type="date" min={input.startDate||undefined} value={input.endDate} onChange={e=>updateInput({endDate:e.target.value})}/></div><div className="travel-field"><label>{t("Trip type")}</label><select value={input.tripType} onChange={e=>updateInput({tripType:e.target.value as TripType})}><option value="city">{t("City break")}</option><option value="business">{t("Business")}</option><option value="relaxing">{t("Relaxing")}</option><option value="outdoor">{t("Outdoor")}</option></select></div><div className="travel-field"><label>{t("Dress code")}</label><select value={input.dressCode} onChange={e=>updateInput({dressCode:e.target.value})}><option value="Casual">{t("Casual")}</option><option value="Smart casual">{t("Smart casual")}</option><option value="Formal">{t("Formal")}</option></select></div><div className="travel-field"><label>{t("Weather (optional)")}</label><input value={input.weather} onChange={e=>updateInput({weather:e.target.value})} placeholder={t("e.g. 12–18°C, changeable")}/></div><fieldset className="travel-activities"><legend>{t("Expected activities")}</legend>{activityOptions.map(value=><label key={value}><input type="checkbox" checked={input.activities.includes(value)} onChange={()=>addActivity(value)}/>{t(value)}</label>)}</fieldset><button className="primary-button" disabled={busy||loading} onClick={()=>void generate()}>{busy?t("Creating your list..."):t("Generate packing list")} <Icon name="arrow-right"/></button></section>
 {error&&<p className="travel-error" role="alert">{error}</p>}{loading&&<p>{t("Loading your wardrobe...")}</p>}{!wardrobe.length&&!loading&&<p>{t("Add clothes to your wardrobe before creating a packing list.")}</p>}{wardrobe.length>0&&missingCategories.length>0&&<p className="travel-error" role="status">{t("Your wardrobe is missing categories used for outfit suggestions:")} {missingCategories.map(x=>t(x)).join(", ")}. {t("You can still build a packing list from the available pieces.")}</p>}
 {plans.length>0&&<nav className="travel-saved-trips" aria-label={t("Saved trips")}>{plans.map(plan=><button key={plan.id} disabled={busy} className={plan.id===activeId?"active":""} onClick={()=>{setActiveId(plan.id);setInput(plan.input)}}>{plan.input.destination}</button>)}</nav>}
 {activePlan&&<><section className="travel-summary"><div><span className="eyebrow">{activePlan.input.destination.toUpperCase()}</span><h2>{new Intl.DateTimeFormat(locale,{day:"numeric",month:"long"}).format(new Date(activePlan.input.startDate+"T12:00:00"))} – {new Intl.DateTimeFormat(locale,{day:"numeric",month:"long",year:"numeric"}).format(new Date(activePlan.input.endDate+"T12:00:00"))}</h2><p>{activePlan.days.length} {t("days")} · {allPacked}/{total} {t("packed")}</p></div><div className="travel-summary-actions"><button onClick={()=>void regenerate()} disabled={busy}>{t("Regenerate outfits")}</button><button onClick={()=>void removePlan(activePlan.id)} disabled={busy}>{t("Delete trip")}</button></div></section>
 <section className="travel-days"><span className="eyebrow">{t("YOUR ITINERARY")}</span><h2>{t("Outfits by day")}</h2><div className="travel-day-grid">{activePlan.days.map((day,index)=><article className="travel-day" key={day.date}><small>{new Intl.DateTimeFormat(locale,{weekday:"long",day:"numeric",month:"short"}).format(new Date(day.date+"T12:00:00"))}</small><strong>{t(day.activity)}</strong><div className="travel-day-items">{day.itemIds.length===0&&<small>{t("No compatible outfit is available for this day.")}</small>}{sortOutfitLayers(day.itemIds.map(id=>wardrobe.find(x=>x.id===id)).filter((item):item is WardrobeGarment=>Boolean(item))).map(item=><div className="travel-day-item" key={item.id}>{photos[item.id]?<img src={photos[item.id]} alt=""/>:<span className="travel-day-swatch" style={{backgroundColor:item.color}}/>}<span>{item.name}</span></div>)}</div><button type="button" onClick={()=>void refreshDay(index)} disabled={busy}>{t("Refresh day")}</button></article>)}</div></section>
 <section className="travel-list"><div><span className="eyebrow">{t("FROM YOUR WARDROBE")}</span><h2>{t("Packing list")}</h2><form className="travel-add-garment" onSubmit={e=>{e.preventDefault();void addGarment()}}><select disabled={busy} value={selectedWardrobeItem} onChange={e=>setSelectedWardrobeItem(e.target.value)}><option value="">{t("Add a wardrobe piece")}</option>{wardrobe.filter(item=>!activePlan.entries.some(entry=>entry.itemId===item.id)).map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select><button type="submit" disabled={busy||!selectedWardrobeItem}>+</button></form>{activePlan.entries.map(entry=>{const item=wardrobe.find(x=>x.id===entry.itemId);if(!item)return null;return <label className="travel-item" key={entry.itemId}><input type="checkbox" disabled={busy} checked={entry.packed} onChange={()=>void toggleItem(entry)}/>{photos[item.id]?<img src={photos[item.id]} alt=""/>:<span className="travel-swatch" style={{backgroundColor:item.color}}/>}<span><strong>{item.name}</strong><small>{translateCategory(item.category,t)}{activePlan.extraItemIds?.includes(item.id)?" · "+t("Extra packed piece"):""}</small></span><button type="button" disabled={busy} onClick={()=>void removeGarment(item.id)} aria-label={t("Remove from packing list")}>×</button></label>})}</div>
 <div><span className="eyebrow">{t("TRAVEL ESSENTIALS")}</span><h2>{t("Essentials")}</h2>{basicEssentials.map(name=>{const item=activePlan.essentials.find(x=>x.name===name);return <label className="travel-essential" key={name}><input type="checkbox" disabled={busy} checked={Boolean(item?.packed)} onChange={()=>item?void toggleEssential(item.id):void updateActive({...activePlan,essentials:[...activePlan.essentials,{id:crypto.randomUUID(),name,packed:true}]})}/>{t(name)}</label>})}{activePlan.essentials.filter(x=>!basicEssentials.includes(x.name)).map(item=><label className="travel-essential" key={item.id}><input type="checkbox" disabled={busy} checked={item.packed} onChange={()=>void toggleEssential(item.id)}/>{item.name}<button type="button" disabled={busy} onClick={()=>void removeEssential(item.id)} aria-label={t("Remove")}>×</button></label>)}<form onSubmit={e=>{e.preventDefault();void addEssential()}} className="travel-add-essential"><input value={newEssential} onChange={e=>setNewEssential(e.target.value)} placeholder={t("Add an essential")}/><button type="submit" disabled={busy||!newEssential.trim()}>+</button></form></div></section></>}
 {!activePlan&&plans.length===0&&!loading&&<section className="travel-empty"><h2>{t("Your next trip starts here.")}</h2><p>{t("Enter your destination and dates to build a packing list from your wardrobe.")}</p></section>}
 </main>;
}
