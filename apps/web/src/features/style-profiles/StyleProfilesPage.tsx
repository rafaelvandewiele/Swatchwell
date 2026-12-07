import { Icon } from "../../components/Icon";
import { useEffect,useRef,useState,type FormEvent } from "react";
import { useI18n,translateCategory } from "../../lib/i18n";
import { supabase } from "../../lib/supabase";
import { normalizeOwnedWardrobe, CATEGORY_LABELS } from "../shopping-check/shopping";
import { PROFILE_CATEGORIES,PROFILE_FORMALITIES,PRESETS,PROFILE_LIMIT,PROFILE_COLOUR_LIMIT,PROFILE_EXCLUSION_LIMIT,normalizeProfileInput,presetInput,type ProfileInput,type StyleProfile,type Preset } from "./profiles";
import { deleteStyleProfile,saveStyleProfile } from "./profile-store";
import { useStyleProfiles } from "./useStyleProfiles";
import { profileText,type ProfileKey } from "./profile-copy";
import type { ClothingItem } from "@swatchwell/shared";
import "./style-profiles.css";

export default function StyleProfilesPage({accountId}:{accountId:string}){
 const {language,t}=useI18n(),m=(key:ProfileKey)=>profileText(language,key);
 const state=useStyleProfiles(accountId,true);
 const [wardrobe,setWardrobe]=useState<ClothingItem[]>([]);
 const [wardrobeLoading,setWardrobeLoading]=useState(true);
 const [wardrobeError,setWardrobeError]=useState(false);
 const [draft,setDraft]=useState<ProfileInput|null>(null);
 const [editId,setEditId]=useState<string|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState(false);
 const mounted=useRef(false),writing=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 useEffect(()=>{
   let active=true;
   void(async()=>{
     try{
       const client=supabase;if(!client)throw new Error("Missing client");
       const {data:auth,error:authError}=await client.auth.getUser();
       if(authError||auth.user?.id!==accountId||!auth.user.email_confirmed_at||!active)throw new Error("Account changed");
       const {data,error:readError}=await client.from("user_style_data").select("wardrobe").eq("user_id",accountId).maybeSingle();
       if(readError)throw readError;
       if(active)setWardrobe(normalizeOwnedWardrobe(Array.isArray(data?.wardrobe)?data.wardrobe:[]));
     }catch{if(active)setWardrobeError(true)}
     finally{if(active)setWardrobeLoading(false)}
   })();
   return()=>{active=false};
 },[accountId]);
 const patch=(value:Partial<ProfileInput>)=>{setDraft(current=>current?{...current,...value}:null);setError(false)};
 const start=(preset:Preset="everyday")=>{
   setEditId(null);setDraft(presetInput(preset,m(preset),!state.profiles.some(p=>p.is_default)));setError(false);
 };
 const edit=(profile:StyleProfile)=>{
   const {id,user_id:owner,...input}=profile;
   if(owner!==accountId)return;
   setEditId(id);setDraft(input);setError(false);
 };
 const cancel=()=>{setDraft(null);setEditId(null);setError(false)};
 const save=async(event:FormEvent<HTMLFormElement>)=>{
   event.preventDefault();
   if(writing.current||!draft||state.loading||state.error)return;
   const input=normalizeProfileInput(draft);
   if(!input){setError(true);return;}
   writing.current=true;setBusy(true);setError(false);
   try{
     await saveStyleProfile(accountId,input,editId);
     if(!mounted.current)return;
     cancel();state.reload();
   }catch{if(mounted.current)setError(true)}
   finally{writing.current=false;if(mounted.current)setBusy(false)}
 };
 const remove=async(id:string)=>{
   if(writing.current||state.loading||state.error||!window.confirm(m("confirm")))return;
   writing.current=true;setBusy(true);setError(false);
   try{
     await deleteStyleProfile(accountId,id);if(!mounted.current)return;
     if(editId===id)cancel();state.reload();
   }catch{if(mounted.current)setError(true)}
   finally{writing.current=false;if(mounted.current)setBusy(false)}
 };
 const categoryLabel=(category:ClothingItem["category"])=>translateCategory(CATEGORY_LABELS[category],t);
 const disabled=busy||state.loading||state.error;
 return <main className="page-content style-page">
   <header className="style-intro"><span className="eyebrow">SWATCHWELL PREMIUM</span><h1>{m("title")}</h1><p>{m("intro")}</p></header>
   <div className="style-layout">
    <section className="style-panel">
      <div className="style-heading"><h2>{m("profiles")}</h2><button className="primary-button" type="button" disabled={disabled||state.profiles.length>=PROFILE_LIMIT} onClick={()=>start()}>{m("create")}</button></div>
      {state.loading&&<p role="status">{m("loading")}</p>}
      {state.error&&<p role="alert">{m("loadError")} <button type="button" onClick={state.reload}>{m("retry")}</button></p>}
      {!state.loading&&!state.error&&!state.profiles.length&&<p>{m("empty")}</p>}
      <p className="style-limit">{state.profiles.length}/{PROFILE_LIMIT} · {m("limit")}</p>
      {state.profiles.map(profile=><article key={profile.id} className="style-saved">
        <div><h3>{profile.name}</h3>{profile.is_default&&<span className="style-default">{m("default")}</span>}
          <small>{m("formality")}: {m(profile.formality)}</small>
          {profile.preferred_colours.length>0&&<div className="style-colours" aria-label={m("colours")}>{profile.preferred_colours.map(c=><span key={c} title={c} style={{backgroundColor:c}}/>)}</div>}
        </div><div className="style-actions"><button type="button" disabled={disabled} onClick={()=>edit(profile)}>{m("edit")}</button><button type="button" disabled={disabled} onClick={()=>void remove(profile.id)}>{m("remove")}</button></div>
      </article>)}
      <p><a href="/outfits">{t("Outfits")} <Icon name="arrow-up-right"/></a> · <a href="/weekly-planner">{t("Weekly planner")} <Icon name="arrow-up-right"/></a></p>
    </section>
    <section className="style-panel">
     {!draft?<><h2>{m("preset")}</h2><div className="style-presets">{PRESETS.map(preset=><button type="button" key={preset} disabled={disabled||state.profiles.length>=PROFILE_LIMIT} onClick={()=>start(preset)}>{m(preset)} <span aria-hidden="true"><Icon name="arrow-right"/></span></button>)}</div></>:<form className="style-editor" onSubmit={save}>
       <h2>{m(editId?"edit":"create")}</h2>
       <label>{m("name")}<input value={draft.name} required maxLength={48} disabled={disabled} onChange={event=>patch({name:event.target.value})}/></label>
       <label>{m("formality")}<select value={draft.formality} disabled={disabled} onChange={event=>patch({formality:event.target.value as ProfileInput["formality"]})}>{PROFILE_FORMALITIES.map(level=><option key={level} value={level}>{m(level)}</option>)}</select></label>
       <fieldset><legend>{m("categories")}</legend><p>{m("soft")}</p><div className="style-checks">{PROFILE_CATEGORIES.map(category=><label key={category}><input type="checkbox" disabled={disabled} checked={draft.preferred_categories.includes(category)} onChange={event=>patch({preferred_categories:event.target.checked?[...draft.preferred_categories,category]:draft.preferred_categories.filter(c=>c!==category)})}/>{categoryLabel(category)}</label>)}</div></fieldset>
       <fieldset><legend>{m("colours")}</legend><div className="style-colour-inputs">{draft.preferred_colours.map((c,i)=><div key={i}><input type="color" aria-label={m("colours")+" "+(i+1)} value={c} disabled={disabled} onChange={event=>patch({preferred_colours:draft.preferred_colours.map((value,j)=>i===j?event.target.value:value)})}/><button type="button" disabled={disabled} aria-label={m("removeColour")+" "+(i+1)} onClick={()=>patch({preferred_colours:draft.preferred_colours.filter((_,j)=>j!==i)})}>×</button></div>)}<button type="button" disabled={disabled||draft.preferred_colours.length>=PROFILE_COLOUR_LIMIT} onClick={()=>patch({preferred_colours:[...draft.preferred_colours,"#20334a"]})}>{m("addColour")}</button></div></fieldset>
       <fieldset><legend>{m("excluded")}</legend><p>{m("exclusionNote")}</p>
        {wardrobeLoading?<p role="status">{m("loading")}</p>:wardrobeError?<p role="alert">{m("wardrobeError")}</p>:wardrobe.length===0?<p>{m("noWardrobe")}</p>:<div className="style-checks style-items">{wardrobe.map(item=><label key={item.id}><input type="checkbox" checked={draft.excluded_item_ids.includes(item.id)} disabled={disabled||(!draft.excluded_item_ids.includes(item.id)&&draft.excluded_item_ids.length>=PROFILE_EXCLUSION_LIMIT)} onChange={event=>patch({excluded_item_ids:event.target.checked?[...draft.excluded_item_ids,item.id]:draft.excluded_item_ids.filter(id=>id!==item.id)})}/><span><strong>{item.name}</strong><small>{categoryLabel(item.category)}</small></span></label>)}</div>}
       </fieldset>
       <label className="style-default-checkbox"><input type="checkbox" checked={draft.is_default} disabled={disabled} onChange={event=>patch({is_default:event.target.checked})}/>{m("setDefault")}</label>
       <div className="style-actions"><button className="primary-button" type="submit" disabled={disabled||!normalizeProfileInput(draft)}>{m("save")}</button><button type="button" disabled={busy} onClick={cancel}>{m("cancel")}</button></div>
     </form>}
     {error&&<p className="style-error" role="alert">{m("saveError")}</p>}
    </section>
   </div><p className="style-note">{m("note")}</p>
 </main>
}
