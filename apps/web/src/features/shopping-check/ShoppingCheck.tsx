import { SwatchSelect } from "../../components/SwatchSelect";
import { Icon } from "../../components/Icon";
import { useCallback,useEffect,useMemo,useState,type FormEvent } from "react";
import { GARMENT_PATTERNS,PATTERN_LABELS,type ClothingCategory,type GarmentPattern } from "@swatchwell/shared";
import { sameShoppingStorageEntry,type ShoppingStorageEntry,type ShoppingItem } from "@swatchwell/outfit-engine";
import { useI18n,translateCategory } from "../../lib/i18n";
import { useWebPremiumResource } from "../../lib/use-web-premium-resource";
import { premiumSyncText,type PremiumSyncKey } from "../../lib/premium-sync-copy";
import { sortOutfitLayers } from "../wardrobe/wardrobe-adapter";
import { CATEGORY_LABELS,SHOPPING_CATEGORIES,SHORTLIST_LIMIT,checkShoppingItem,initialDraft,toDraft,validateDraft,type ShoppingDraft } from "./shopping";
import { loadWebShopping,saveWebShopping,deleteWebShopping } from "./shopping-store";
import { shoppingText,type ShoppingKey } from "./shopping-copy";
import "./shopping-check.css";

const tables=["user_shopping_shortlist"];
export default function ShoppingCheck({accountId}:{accountId:string}){
 const {language,t}=useI18n();
 const m=(key:ShoppingKey)=>shoppingText(language,key);
 const sync=(key:PremiumSyncKey)=>premiumSyncText(language,key);
 const label=(category:ClothingCategory)=>translateCategory(CATEGORY_LABELS[category],t);
 const loader=useCallback((current:()=>boolean)=>loadWebShopping(accountId,current),[accountId]);
 const resource=useWebPremiumResource(accountId,loader,tables);
 const [draft,setDraft]=useState<ShoppingDraft>(initialDraft);
 const [analysed,setAnalysed]=useState<ShoppingItem|null>(null);
 const [editing,setEditing]=useState<ShoppingStorageEntry|null>(null);
 const [requiresReview,setRequiresReview]=useState(false);
 const [photo,setPhoto]=useState<string|null>(null);
 const [photoError,setPhotoError]=useState(false);
 const [error,setError]=useState<ShoppingKey|null>(null);
 const [notice,setNotice]=useState(false);
 const saved=resource.data?.shortlist??[],count=resource.data?.shortlistCount??0;
 const {loading,busy}=resource;
 const disabled=!resource.data||loading||busy||resource.error;
 const changed=Boolean(editing&&resource.data&&!sameShoppingStorageEntry(editing,saved.find(x=>x.id===editing.id)));
 const result=useMemo(()=>analysed&&resource.data?checkShoppingItem(resource.data.wardrobe.map(g=>g.item),analysed,resource.data.season):null,[analysed,resource.data]);
 useEffect(()=>()=>{if(photo)URL.revokeObjectURL(photo)},[photo]);
 const update=(patch:Partial<ShoppingDraft>)=>{setDraft(current=>({...current,...patch}));setAnalysed(null);setError(null);setNotice(false)};
 const reset=()=>{setDraft(initialDraft);setEditing(null);setAnalysed(null);setPhoto(null);setPhotoError(false);setError(null);setNotice(false);setRequiresReview(false)};
 function analyse(event:FormEvent<HTMLFormElement>){
   event.preventDefault();setError(null);setNotice(false);
   if(disabled)return;
   const item=validateDraft(draft);
   if(!item){setError("invalid");return;}
   setAnalysed(item);
 }
 async function save(){
   if(disabled||changed||requiresReview)return;
   const item=validateDraft(draft);
   if(!item){setError("invalid");return;}
   if(!editing&&count>=SHORTLIST_LIMIT){setError("limit");return;}
   setError(null);setNotice(false);
   await resource.mutate(async(snapshot,current)=>{
     const original=editing?snapshot.shortlist.find(row=>row.id===editing.id)??null:null;
     if(editing&&!sameShoppingStorageEntry(editing,original))throw new Error("Saved item changed");
     if(!original&&snapshot.shortlistCount>=SHORTLIST_LIMIT)throw new Error("Shortlist full");
     // The existing insert API allocates an ID on the server. An ambiguous
     // response must be reviewed, not silently repeated or treated as failure.
     if(current())setRequiresReview(true);
     const row=await saveWebShopping(accountId,item,original,current);
     if(current()){setEditing(row);setNotice(true);setRequiresReview(false);}
   });
 }
 async function remove(row:ShoppingStorageEntry){
   if(disabled||!window.confirm(sync("deleteShopping")))return;
   setError(null);setNotice(false);
   await resource.mutate(async(snapshot,current)=>{
     const latest=snapshot.shortlist.find(x=>x.id===row.id);
     if(!latest||!sameShoppingStorageEntry(latest,row))throw new Error("Saved item changed");
     await deleteWebShopping(accountId,latest,current);
     if(current()){if(editing?.id===row.id)reset();setNotice(true);}
   });
 }
 const edit=(row:ShoppingStorageEntry)=>{if(disabled)return;setDraft(toDraft(row.item));setEditing(row);setAnalysed(null);setPhoto(null);setPhotoError(false);setError(null);setNotice(false);setRequiresReview(false)};
 const price=(cents:number)=>new Intl.NumberFormat(language,{style:"currency",currency:"EUR"}).format(cents/100);
 const swatches=(item:{color:string;extraColors?:string[]})=><span className="shopping-swatches" aria-label={[item.color,...(item.extraColors??[])].join(", ")}>{[item.color,...(item.extraColors??[])].map((c,i)=><span key={c+i} style={{backgroundColor:c}}/>)}</span>;
 const ownedPhoto=(id:string)=>resource.data?.photos[id];
 return <main className="page-content shopping-page">
   <header className="shopping-intro"><span className="eyebrow">SWATCHWELL PREMIUM</span><h1>{m("title")}</h1><p>{m("intro")}</p></header>
   {loading&&<p role="status">{m("loading")}</p>}
   <div className="shopping-actions"><button type="button" disabled={busy||loading} onClick={()=>void resource.reload()}>{sync("reload")}</button></div>
   {resource.error&&<p role="alert" className="shopping-error">{sync("loadFailed")}</p>}
   {resource.mutationFailed&&<p role="alert" className="shopping-error">{sync("uncertain")}</p>}
   <div className="shopping-layout">
     <section className="shopping-panel"><div className="shopping-heading"><h2>{m("newItem")}</h2><button type="button" disabled={busy||loading} onClick={reset}>{m("reset")}</button></div>
       <form onSubmit={analyse} className="shopping-form">
         <label>{m("name")}<input value={draft.name} maxLength={70} required disabled={disabled} onChange={e=>update({name:e.target.value})}/></label>
         <label>{m("category")}<SwatchSelect value={draft.category} disabled={disabled} onValueChange={e=>update({category:e as ClothingCategory})}>{SHOPPING_CATEGORIES.map(c=><option key={c} value={c}>{label(c)}</option>)}</SwatchSelect></label>
         <label>{m("brand")}<input value={draft.brand} maxLength={50} disabled={disabled} onChange={e=>update({brand:e.target.value})}/></label>
         <label>{m("price")}<input inputMode="decimal" value={draft.price} maxLength={10} placeholder="29.95" disabled={disabled} onChange={e=>update({price:e.target.value})}/></label>
         <label>{m("mainColor")}<input type="color" value={draft.color} disabled={disabled} onChange={e=>update({color:e.target.value})}/></label>
         <label>{m("pattern")}<SwatchSelect value={draft.pattern} disabled={disabled} onValueChange={e=>update({pattern:e as GarmentPattern})}>{GARMENT_PATTERNS.map(pattern=><option key={pattern} value={pattern}>{t(PATTERN_LABELS[pattern])}</option>)}</SwatchSelect></label>
         <fieldset className="shopping-wide"><legend>{m("extra")}</legend><div className="shopping-extra">{draft.extraColors.map((c,i)=><div key={i}><input aria-label={m("extra")+" "+(i+1)} type="color" value={c} disabled={disabled} onChange={e=>update({extraColors:draft.extraColors.map((x,j)=>i===j?e.target.value:x)})}/><button type="button" disabled={disabled} aria-label={m("removeColor")+" "+(i+1)} onClick={()=>update({extraColors:draft.extraColors.filter((_,j)=>i!==j)})}>×</button></div>)}<button type="button" disabled={disabled||draft.extraColors.length>=5} onClick={()=>update({extraColors:[...draft.extraColors,"#e4d8c6"]})}>{m("addColor")}</button></div></fieldset>
         <div className="shopping-wide shopping-photo"><label>{m("photo")}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={disabled} onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(!file)return;if(file.size>2*1024*1024||!["image/jpeg","image/png","image/webp"].includes(file.type)){setPhotoError(true);return;}setPhoto(URL.createObjectURL(file));setPhotoError(false)}}/></label><small>{m("photoNote")}</small>{photoError&&<p role="alert">{m("photoError")}</p>}{photo&&<div><img src={photo} alt={m("newItem")}/><button type="button" disabled={disabled} onClick={()=>setPhoto(null)}>{m("removePhoto")}</button></div>}</div>
         <div className="shopping-wide shopping-actions"><button className="primary-button" disabled={disabled} type="submit">{m("analyse")} <Icon name="arrow-right"/></button><button type="button" disabled={disabled||changed||requiresReview||(!editing&&count>=SHORTLIST_LIMIT)} onClick={()=>void save()}>{m(editing?"update":"save")}</button></div>
       </form>
       {changed&&<p role="alert" className="shopping-error">{sync("changed")}</p>}{requiresReview&&<div className="shopping-review"><p>{sync("uncertain")}</p><button type="button" disabled={disabled||changed} onClick={()=>setRequiresReview(false)}>{sync("reviewed")}</button></div>}{error&&<p role="alert" className="shopping-error">{m(error)}</p>}{notice&&<p role="status">{m("saved")}</p>}
     </section>
     <section className="shopping-panel"><h2>{m("shortlist")}</h2>
       {!resource.error&&!loading&&!saved.length?<p>{m("empty")}</p>:null}
       {count>=SHORTLIST_LIMIT&&<p>{m("limit")} ({count})</p>}
       <div className="shopping-saved">{saved.map(row=><article key={row.id}><div>{swatches(row.item)}<strong>{row.item.name}</strong><small>{label(row.item.category)}{row.item.brand?" · "+row.item.brand:""}{row.item.priceCents!==null?" · "+price(row.item.priceCents):""}</small></div><div className="shopping-actions"><button type="button" disabled={disabled} onClick={()=>edit(row)}>{m("edit")}</button><button type="button" disabled={disabled} onClick={()=>void remove(row)}>{m("delete")}</button></div></article>)}</div>
     </section>
   </div>
   {result&&<section className="shopping-result" aria-live="polite">
     <span className="eyebrow">{m("result")}</span><h2>{result.candidate.name}</h2><p>{m(result.categoryGap?"gap":"noGap")}</p>
     <div className="shopping-panel"><h3>{m("similar")}</h3>{result.similar.length===0?<p>{m("noSimilar")}</p>:<div className="shopping-similar">{result.similar.slice(0,8).map(match=><article key={match.garment.id}>{ownedPhoto(match.garment.id)&&<img className="shopping-owned-photo" src={ownedPhoto(match.garment.id)} alt=""/>}{swatches(match.garment)}<div><strong>{match.garment.name}</strong><p>{m(match.samePattern&&match.samePalette?"same":"different")}</p></div></article>)}</div>}</div>
     <h3>{m("examples")}</h3><p>{m("sample")}</p>
     {result.outfits.length===0?<div className="shopping-panel"><p>{m("noOutfits")}</p>{result.missingBasics.map(x=><p key={x}>{m(x==="top"?"needTop":"needPants")}</p>)}</div>:<div className="shopping-outfits">{result.outfits.map((outfit,index)=><article key={outfit.id} className="shopping-panel"><div className="shopping-heading"><h3>{m("examples")} {index+1}</h3><strong>{outfit.score}/100</strong></div><p>{m(outfit.score>=75?"good":outfit.score>=60?"moderate":"low")}</p>{sortOutfitLayers(outfit.items).map(item=><div key={item.id} className={"shopping-outfit-item"+(item.id===result.candidate.id?" proposed":"")}>{(item.id===result.candidate.id?photo:ownedPhoto(item.id))&&<img className="shopping-owned-photo" src={(item.id===result.candidate.id?photo:ownedPhoto(item.id))??undefined} alt=""/>}{swatches(item)}<div><strong>{item.name}</strong><small>{label(item.category)} · {m(item.id===result.candidate.id?"newLabel":"ownedLabel")}</small></div></div>)}</article>)}</div>}
   </section>}
   <p className="shopping-note">{m("note")}</p>
 </main>
}
