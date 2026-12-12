import { SwatchSelect } from "../../components/SwatchSelect";
import { Icon } from "../../components/Icon";
import { useCallback,useState,type FormEvent } from "react";
import { useI18n,translateCategory } from "../../lib/i18n";
import { useWebPremiumResource } from "../../lib/use-web-premium-resource";
import { premiumSyncText,type PremiumSyncKey } from "../../lib/premium-sync-copy";
import { CATEGORY_LABELS } from "../shopping-check/shopping";
import { PROFILE_CATEGORIES,PROFILE_FORMALITIES,PRESETS,PROFILE_LIMIT,PROFILE_COLOUR_LIMIT,PROFILE_EXCLUSION_LIMIT,normalizeProfileInput,presetInput,type ProfileInput,type StyleProfile,type Preset } from "./profiles";
import { sameStyleProfile } from "@swatchwell/outfit-engine";
import { deleteStyleProfile,saveStyleProfile,loadWebProfiles,assertProfileBaseline,defaultStyleProfileId } from "./profile-store";
import { profileText,type ProfileKey } from "./profile-copy";
import type { ClothingItem } from "@swatchwell/shared";
import "./style-profiles.css";

const tables=["user_style_profiles"];
export default function StyleProfilesPage({accountId}:{accountId:string}){
 return <ProfilesContent key={accountId} accountId={accountId}/>;
}
function ProfilesContent({accountId}:{accountId:string}){
 const {language,t}=useI18n(),m=(key:ProfileKey)=>profileText(language,key);
 const sync=(key:PremiumSyncKey)=>premiumSyncText(language,key);
 const loader=useCallback((current:()=>boolean)=>loadWebProfiles(accountId,current),[accountId]);
 const state=useWebPremiumResource(accountId,loader,tables);
 const profiles=state.data?.profiles??[],wardrobe=state.data?.wardrobe??[];
 const [draft,setDraft]=useState<ProfileInput|null>(null);
 const [original,setOriginal]=useState<StyleProfile|null>(null);
 const [defaultId,setDefaultId]=useState<string|null>(null);
 const [reviewRequired,setReviewRequired]=useState(false);
 const [error,setError]=useState(false),[notice,setNotice]=useState(false);
 const {busy,loading}=state;
 const disabled=!state.data||loading||busy||state.error;
 const editId=original?.id??null;
 const changed=Boolean(original&&state.data&&!sameStyleProfile(original,profiles.find(profile=>profile.id===original.id)));
 const defaultChanged=Boolean(draft?.is_default&&state.data&&defaultStyleProfileId(profiles)!==defaultId);
 const missingExclusions=draft?.excluded_item_ids.filter(id=>!wardrobe.some(item=>item.id===id))??[];
 const patch=(value:Partial<ProfileInput>)=>{setDraft(current=>current?{...current,...value}:null);setError(false);setNotice(false)};
 const mayReplace=()=>!draft||window.confirm(m("replaceDraft"));
 const start=(preset:Preset="everyday")=>{
   if(disabled||profiles.length>=PROFILE_LIMIT||!mayReplace())return;
   const currentDefault=defaultStyleProfileId(profiles);
   setOriginal(null);setDefaultId(currentDefault);setDraft(presetInput(preset,m(preset),!currentDefault));setError(false);setNotice(false);setReviewRequired(false);
 };
 const edit=(profile:StyleProfile)=>{
   if(disabled||profile.user_id!==accountId||!mayReplace())return;
   const input=normalizeProfileInput(profile);
   if(!input)return;
   setOriginal(profile);setDefaultId(defaultStyleProfileId(profiles));setDraft(input);setError(false);setNotice(false);setReviewRequired(false);
 };
 const cancel=()=>{setDraft(null);setOriginal(null);setError(false);setReviewRequired(false)};
 const save=async(event:FormEvent<HTMLFormElement>)=>{
   event.preventDefault();
   if(disabled||!draft||changed||defaultChanged||reviewRequired)return;
   const input=normalizeProfileInput(draft);
   if(!input){setError(true);return;}
   setError(false);setNotice(false);
   await state.mutate(async(snapshot,current)=>{
     if(current())setReviewRequired(true);
     assertProfileBaseline(snapshot.profiles,original,defaultId,input.is_default);
     await saveStyleProfile(accountId,input,original,defaultId,current);
     if(current()){cancel();setNotice(true);}
   });
 };
 const remove=async(profile:StyleProfile)=>{
   if(disabled||!window.confirm(m("confirm")))return;
   setError(false);setNotice(false);
   await state.mutate(async(snapshot,current)=>{
     if(!sameStyleProfile(profile,snapshot.profiles.find(row=>row.id===profile.id)))throw new Error("Profile changed.");
     await deleteStyleProfile(accountId,profile,current);
     if(current()){if(editId===profile.id)cancel();setNotice(true);}
   });
 };
 const categoryLabel=(category:ClothingItem["category"])=>translateCategory(CATEGORY_LABELS[category],t);
 return <main className="page-content style-page">
   <header className="style-intro"><span className="eyebrow">SWATCHWELL PREMIUM</span><h1>{m("title")}</h1><p>{m("intro")}</p></header>
   <div className="style-actions style-refresh"><button type="button" disabled={busy||loading} onClick={()=>void state.reload()}>{sync("reload")}</button></div>
   {state.mutationFailed&&<p role="alert" className="style-error">{sync("uncertain")}</p>}
   {notice&&<p role="status">{m("changeConfirmed")}</p>}
   <div className="style-layout">
    <section className="style-panel">
      <div className="style-heading"><h2>{m("profiles")}</h2><button className="primary-button" type="button" disabled={disabled||profiles.length>=PROFILE_LIMIT} onClick={()=>start()}>{m("create")}</button></div>
      {loading&&<p role="status">{m("loading")}</p>}
      {state.error&&<p className="style-error" role="alert">{sync("loadFailed")}</p>}
      {!loading&&!state.error&&!profiles.length&&<p>{m("empty")}</p>}
      <p className="style-limit">{profiles.length}/{PROFILE_LIMIT} · {m("limit")}</p>
      {profiles.map(profile=><article key={profile.id} className="style-saved">
        <div><h3>{profile.name}</h3>{profile.is_default&&<span className="style-default">{m("default")}</span>}
          <small>{m("formality")}: {m(profile.formality)}</small>
          {profile.preferred_colours.length>0&&<div className="style-colours" aria-label={m("colours")}>{profile.preferred_colours.map(c=><span key={c} title={c} style={{backgroundColor:c}}/>)}</div>}
        </div><div className="style-actions"><button type="button" disabled={disabled} onClick={()=>edit(profile)}>{m("edit")}</button><button type="button" disabled={disabled} onClick={()=>void remove(profile)}>{m("remove")}</button></div>
      </article>)}
      <p><a href="/outfits">{t("Outfits")} <Icon name="arrow-up-right"/></a> · <a href="/weekly-planner">{t("Weekly planner")} <Icon name="arrow-up-right"/></a></p>
    </section>
    <section className="style-panel">
     {!draft?<><h2>{m("preset")}</h2><div className="style-presets">{PRESETS.map(preset=><button type="button" key={preset} disabled={disabled||profiles.length>=PROFILE_LIMIT} onClick={()=>start(preset)}>{m(preset)} <span aria-hidden="true"><Icon name="arrow-right"/></span></button>)}</div></>:<form className="style-editor" onSubmit={save}>
       <h2>{m(editId?"edit":"create")}</h2>{changed&&<p role="alert" className="style-error">{sync("changed")}</p>}{defaultChanged&&<div className="style-error" role="alert"><p>{m("defaultChanged")}</p><button type="button" disabled={disabled||changed} onClick={()=>setDefaultId(defaultStyleProfileId(profiles))}>{m("confirmDefault")}</button></div>}{reviewRequired&&<div className="style-error"><p>{sync("uncertain")}</p><button type="button" disabled={disabled||changed||defaultChanged} onClick={()=>setReviewRequired(false)}>{sync("reviewed")}</button></div>}
       <label>{m("name")}<input value={draft.name} required maxLength={48} disabled={disabled} onChange={event=>patch({name:event.target.value})}/></label>
       <label>{m("formality")}<SwatchSelect value={draft.formality} disabled={disabled} onValueChange={event=>patch({formality:event as ProfileInput["formality"]})}>{PROFILE_FORMALITIES.map(level=><option key={level} value={level}>{m(level)}</option>)}</SwatchSelect></label>
       <fieldset><legend>{m("categories")}</legend><p>{m("soft")}</p><div className="style-checks">{PROFILE_CATEGORIES.map(category=><label key={category}><input type="checkbox" disabled={disabled} checked={draft.preferred_categories.includes(category)} onChange={event=>patch({preferred_categories:event.target.checked?[...draft.preferred_categories,category]:draft.preferred_categories.filter(c=>c!==category)})}/>{categoryLabel(category)}</label>)}</div></fieldset>
       <fieldset><legend>{m("colours")}</legend><div className="style-colour-inputs">{draft.preferred_colours.map((c,i)=><div key={i}><input type="color" aria-label={m("colours")+" "+(i+1)} value={c} disabled={disabled} onChange={event=>patch({preferred_colours:draft.preferred_colours.map((value,j)=>i===j?event.target.value:value)})}/><button type="button" disabled={disabled} aria-label={m("removeColour")+" "+(i+1)} onClick={()=>patch({preferred_colours:draft.preferred_colours.filter((_,j)=>j!==i)})}>×</button></div>)}<button type="button" disabled={disabled||draft.preferred_colours.length>=PROFILE_COLOUR_LIMIT} onClick={()=>patch({preferred_colours:[...draft.preferred_colours,"#20334a"]})}>{m("addColour")}</button></div></fieldset>
       <fieldset><legend>{m("excluded")}</legend><p>{m("exclusionNote")}</p>
        {loading?<p role="status">{m("loading")}</p>:state.error?<p role="alert">{m("wardrobeError")}</p>:wardrobe.length===0?<p>{m("noWardrobe")}</p>:<div className="style-checks style-items">{wardrobe.map(item=><label key={item.id}><input type="checkbox" checked={draft.excluded_item_ids.includes(item.id)} disabled={disabled||(!draft.excluded_item_ids.includes(item.id)&&draft.excluded_item_ids.length>=PROFILE_EXCLUSION_LIMIT)} onChange={event=>patch({excluded_item_ids:event.target.checked?[...draft.excluded_item_ids,item.id]:draft.excluded_item_ids.filter(id=>id!==item.id)})}/><span><strong>{item.name}</strong><small>{categoryLabel(item.category)}</small></span></label>)}</div>}
       {state.data&&missingExclusions.length>0&&<div className="style-missing-exclusions"><p>{m("missingExclusions")} ({missingExclusions.length})</p><button type="button" disabled={disabled} onClick={()=>patch({excluded_item_ids:draft.excluded_item_ids.filter(id=>!missingExclusions.includes(id))})}>{m("clearMissingExclusions")}</button></div>}
       </fieldset>
       <label className="style-default-checkbox"><input type="checkbox" checked={draft.is_default} disabled={disabled} onChange={event=>patch({is_default:event.target.checked})}/>{m("setDefault")}</label>
       <div className="style-actions"><button className="primary-button" type="submit" disabled={disabled||changed||defaultChanged||reviewRequired||(!original&&profiles.length>=PROFILE_LIMIT)||!normalizeProfileInput(draft)}>{m("save")}</button><button type="button" disabled={busy} onClick={()=>{if(mayReplace())cancel()}}>{m("cancel")}</button></div>
     </form>}
     {error&&<p className="style-error" role="alert">{m("saveError")}</p>}
    </section>
   </div><p className="style-note">{m("note")}</p>
 </main>
}
