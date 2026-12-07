import { Icon } from "../../components/Icon";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { GARMENT_PATTERNS, PATTERN_LABELS, type ClothingItem, type ClothingCategory, type GarmentPattern } from "@swatchwell/shared";
import type { ColorSeason } from "@swatchwell/color-engine";
import { supabase } from "../../lib/supabase";
import { useI18n, translateCategory } from "../../lib/i18n";
import { sortOutfitLayers } from "../wardrobe/wardrobe-adapter";
import { CATEGORY_LABELS, SHOPPING_CATEGORIES, SHORTLIST_LIMIT, checkShoppingItem, initialDraft, normalizeOwnedWardrobe, toDraft, validateDraft, type ShoppingDraft, type ShoppingResult, type SavedShoppingItem } from "./shopping";
import { deleteShortlistItem, listShortlist, saveShortlistItem } from "./shopping-store";
import { shoppingText, type ShoppingKey } from "./shopping-copy";
import "./shopping-check.css";

export default function ShoppingCheck({accountId}:{accountId:string}){
 const {language,t}=useI18n();
 const m=(key:ShoppingKey)=>shoppingText(language,key);
 const label=(category:ClothingCategory)=>translateCategory(CATEGORY_LABELS[category],t);
 const [wardrobe,setWardrobe]=useState<ClothingItem[]>([]);
 const [season,setSeason]=useState<ColorSeason|undefined>();
 const [loading,setLoading]=useState(true);
 const [loadError,setLoadError]=useState(false);
 const [listError,setListError]=useState(false);
 const [retry,setRetry]=useState(0);
 const [saved,setSaved]=useState<SavedShoppingItem[]>([]);
 const [draft,setDraft]=useState<ShoppingDraft>(initialDraft);
 const [result,setResult]=useState<ShoppingResult|null>(null);
 const [editing,setEditing]=useState<string|undefined>();
 const [photo,setPhoto]=useState<string|null>(null);
 const [photoError,setPhotoError]=useState(false);
 const [error,setError]=useState<ShoppingKey|null>(null);
 const [notice,setNotice]=useState(false);
 const [busy,setBusy]=useState(false);
 const mounted=useRef(false),writing=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 useEffect(()=>()=>{if(photo)URL.revokeObjectURL(photo)},[photo]);
 useEffect(()=>{
   let active=true;setLoading(true);setLoadError(false);setListError(false);setResult(null);
   void(async()=>{
     try{
       const client=supabase;if(!client)throw new Error("No client");
       const {data:auth,error:authError}=await client.auth.getUser();
       if(authError||auth.user?.id!==accountId||!auth.user.email_confirmed_at||!active)throw new Error("Account changed");
       const [style,shortlist]=await Promise.allSettled([
         client.from("user_style_data").select("wardrobe,color_profile").eq("user_id",accountId).maybeSingle(),
         listShortlist(accountId),
       ]);
       if(!active)return;
       if(style.status==="rejected"||style.value.error)throw new Error("Wardrobe unavailable");
       const data=style.value.data;
       setWardrobe(normalizeOwnedWardrobe(Array.isArray(data?.wardrobe)?data.wardrobe:[]));
       const s=data?.color_profile?.analysis?.season;
       setSeason(["spring","summer","autumn","winter"].includes(s)?s:undefined);
       if(shortlist.status==="fulfilled")setSaved(shortlist.value);
       else{setSaved([]);setListError(true)}
     }catch{if(active){setWardrobe([]);setSaved([]);setLoadError(true)}}
     finally{if(active)setLoading(false)}
   })();
   return()=>{active=false};
 },[accountId,retry]);
 const update=(patch:Partial<ShoppingDraft>)=>{setDraft(current=>({...current,...patch}));setResult(null);setError(null);setNotice(false)};
 const reset=()=>{setDraft(initialDraft);setEditing(undefined);setResult(null);setPhoto(null);setPhotoError(false);setError(null);setNotice(false)};
 const analyse=(event:FormEvent<HTMLFormElement>)=>{
   event.preventDefault();setError(null);setNotice(false);
   const item=validateDraft(draft);
   if(!item){setError("invalid");return;}
   if(loading||loadError)return;
   setResult(checkShoppingItem(wardrobe,item,season));
 };
 const save=async()=>{
   if(writing.current||listError||loading||loadError)return;
   const item=validateDraft(draft);if(!item){setError("invalid");return;}
   if(!editing&&saved.length>=SHORTLIST_LIMIT){setError("limit");return;}
   writing.current=true;setBusy(true);setError(null);setNotice(false);
   try{
     const row=await saveShortlistItem(accountId,item,editing);
     if(!mounted.current)return;
     setSaved(current=>[row,...current.filter(x=>x.id!==row.id)]);setEditing(row.id);setNotice(true);
   }catch{if(mounted.current)setError("saveError")}
   finally{writing.current=false;if(mounted.current)setBusy(false)}
 };
 const remove=async(id:string)=>{
   if(writing.current||loading||listError)return;
   writing.current=true;setBusy(true);setError(null);setNotice(false);
   try{
     await deleteShortlistItem(accountId,id);if(!mounted.current)return;
     setSaved(current=>current.filter(x=>x.id!==id));if(editing===id)reset();setNotice(true);
   }catch{if(mounted.current)setError("saveError")}
   finally{writing.current=false;if(mounted.current)setBusy(false)}
 };
 const edit=(row:SavedShoppingItem)=>{setDraft(toDraft(row.item));setEditing(row.id);setResult(null);setPhoto(null);setPhotoError(false);setError(null);setNotice(false)};
 const price=(cents:number)=>new Intl.NumberFormat(language,{style:"currency",currency:"EUR"}).format(cents/100);
 const disabled=busy||loading||loadError;
 const swatches=(item:{color:string;extraColors?:string[]})=><span className="shopping-swatches" aria-label={[item.color,...(item.extraColors??[])].join(", ")}>{[item.color,...(item.extraColors??[])].map((c,i)=><span key={c+i} style={{backgroundColor:c}}/>)}</span>;
 return <main className="page-content shopping-page">
   <header className="shopping-intro"><span className="eyebrow">SWATCHWELL PREMIUM</span><h1>{m("title")}</h1><p>{m("intro")}</p></header>
   {loading&&<p role="status">{m("loading")}</p>}
   {loadError&&<p role="alert" className="shopping-error">{m("loadError")} <button type="button" onClick={()=>setRetry(x=>x+1)}>{m("retry")}</button></p>}
   <div className="shopping-layout">
     <section className="shopping-panel"><div className="shopping-heading"><h2>{m("newItem")}</h2><button type="button" disabled={busy} onClick={reset}>{m("reset")}</button></div>
       <form onSubmit={analyse} className="shopping-form">
         <label>{m("name")}<input value={draft.name} maxLength={70} required disabled={disabled} onChange={e=>update({name:e.target.value})}/></label>
         <label>{m("category")}<select value={draft.category} disabled={disabled} onChange={e=>update({category:e.target.value as ClothingCategory})}>{SHOPPING_CATEGORIES.map(c=><option key={c} value={c}>{label(c)}</option>)}</select></label>
         <label>{m("brand")}<input value={draft.brand} maxLength={50} disabled={disabled} onChange={e=>update({brand:e.target.value})}/></label>
         <label>{m("price")}<input inputMode="decimal" value={draft.price} maxLength={10} placeholder="29.95" disabled={disabled} onChange={e=>update({price:e.target.value})}/></label>
         <label>{m("mainColor")}<input type="color" value={draft.color} disabled={disabled} onChange={e=>update({color:e.target.value})}/></label>
         <label>{m("pattern")}<select value={draft.pattern} disabled={disabled} onChange={e=>update({pattern:e.target.value as GarmentPattern})}>{GARMENT_PATTERNS.map(pattern=><option key={pattern} value={pattern}>{t(PATTERN_LABELS[pattern])}</option>)}</select></label>
         <fieldset className="shopping-wide"><legend>{m("extra")}</legend><div className="shopping-extra">{draft.extraColors.map((c,i)=><div key={i}><input aria-label={m("extra")+" "+(i+1)} type="color" value={c} disabled={disabled} onChange={e=>update({extraColors:draft.extraColors.map((x,j)=>i===j?e.target.value:x)})}/><button type="button" disabled={disabled} aria-label={m("removeColor")+" "+(i+1)} onClick={()=>update({extraColors:draft.extraColors.filter((_,j)=>i!==j)})}>×</button></div>)}<button type="button" disabled={disabled||draft.extraColors.length>=5} onClick={()=>update({extraColors:[...draft.extraColors,"#e4d8c6"]})}>{m("addColor")}</button></div></fieldset>
         <div className="shopping-wide shopping-photo"><label>{m("photo")}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={disabled} onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(!file)return;if(file.size>2*1024*1024||!["image/jpeg","image/png","image/webp"].includes(file.type)){setPhotoError(true);return;}setPhoto(URL.createObjectURL(file));setPhotoError(false)}}/></label><small>{m("photoNote")}</small>{photoError&&<p role="alert">{m("photoError")}</p>}{photo&&<div><img src={photo} alt={m("newItem")}/><button type="button" disabled={disabled} onClick={()=>setPhoto(null)}>{m("removePhoto")}</button></div>}</div>
         <div className="shopping-wide shopping-actions"><button className="primary-button" disabled={disabled} type="submit">{m("analyse")} <Icon name="arrow-right"/></button><button type="button" disabled={disabled||listError||(!editing&&saved.length>=SHORTLIST_LIMIT)} onClick={()=>void save()}>{m(editing?"update":"save")}</button></div>
       </form>
       {error&&<p role="alert" className="shopping-error">{m(error)}</p>}{notice&&<p role="status">{m("saved")}</p>}
     </section>
     <section className="shopping-panel"><h2>{m("shortlist")}</h2>
       {listError?<p role="alert">{m("listError")} <button type="button" disabled={busy} onClick={()=>setRetry(x=>x+1)}>{m("retry")}</button></p>:!loading&&!saved.length?<p>{m("empty")}</p>:null}
       {saved.length>=SHORTLIST_LIMIT&&<p>{m("limit")}</p>}
       <div className="shopping-saved">{saved.map(row=><article key={row.id}><div>{swatches(row.item)}<strong>{row.item.name}</strong><small>{label(row.item.category)}{row.item.brand?" · "+row.item.brand:""}{row.item.priceCents!==null?" · "+price(row.item.priceCents):""}</small></div><div className="shopping-actions"><button type="button" disabled={busy||loading} onClick={()=>edit(row)}>{m("edit")}</button><button type="button" disabled={busy||loading} onClick={()=>void remove(row.id)}>{m("delete")}</button></div></article>)}</div>
     </section>
   </div>
   {result&&<section className="shopping-result" aria-live="polite">
     <span className="eyebrow">{m("result")}</span><h2>{result.candidate.name}</h2><p>{m(result.categoryGap?"gap":"noGap")}</p>
     <div className="shopping-panel"><h3>{m("similar")}</h3>{result.similar.length===0?<p>{m("noSimilar")}</p>:<div className="shopping-similar">{result.similar.slice(0,8).map(match=><article key={match.garment.id}>{swatches(match.garment)}<div><strong>{match.garment.name}</strong><p>{m(match.samePattern&&match.samePalette?"same":"different")}</p></div></article>)}</div>}</div>
     <h3>{m("examples")}</h3><p>{m("sample")}</p>
     {result.outfits.length===0?<div className="shopping-panel"><p>{m("noOutfits")}</p>{result.missingBasics.map(x=><p key={x}>{m(x==="top"?"needTop":"needPants")}</p>)}</div>:<div className="shopping-outfits">{result.outfits.map((outfit,index)=><article key={outfit.id} className="shopping-panel"><div className="shopping-heading"><h3>{m("examples")} {index+1}</h3><strong>{outfit.score}/100</strong></div><p>{m(outfit.score>=75?"good":outfit.score>=60?"moderate":"low")}</p>{sortOutfitLayers(outfit.items).map(item=><div key={item.id} className={"shopping-outfit-item"+(item.id===result.candidate.id?" proposed":"")}>{swatches(item)}<div><strong>{item.name}</strong><small>{label(item.category)} · {m(item.id===result.candidate.id?"newLabel":"ownedLabel")}</small></div></div>)}</article>)}</div>}
   </section>}
   <p className="shopping-note">{m("note")}</p>
 </main>
}
