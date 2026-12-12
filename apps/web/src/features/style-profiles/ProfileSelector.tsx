import { SwatchSelect } from "../../components/SwatchSelect";
import { Icon } from "../../components/Icon";
import { useI18n } from "../../lib/i18n";
import { profileText } from "./profile-copy";
import type { useStyleProfiles } from "./useStyleProfiles";
import type { StyleProfile } from "./profiles";
import { profileMatch } from "./profiles";
import type { ClothingItem } from "@swatchwell/shared";
import "./style-profiles.css";

export default function ProfileSelector({state,disabled=false}:{state:ReturnType<typeof useStyleProfiles>;disabled?:boolean}){
 const {language}=useI18n(),m=(key:Parameters<typeof profileText>[1])=>profileText(language,key);
 if(state.loading)return <p className="style-selector" role="status">{m("loading")}</p>;
 return <section className="style-selector">
  {state.error?<p role="alert">{m("loadError")} <button type="button" onClick={state.reload}>{m("retry")} ↻</button></p>:<label>{m("active")}<SwatchSelect disabled={disabled} value={state.selection===null?"default":state.selection} onValueChange={event=>state.select(event==="default"?null:event)}>
    <option value="default">{m("savedDefault")}{state.profiles.find(p=>p.is_default)?" · "+state.profiles.find(p=>p.is_default)?.name:""}</option>
    <option value="">{m("noProfile")}</option>
    {state.profiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
    {state.selection&& !state.profiles.some(p=>p.id===state.selection)&&<option value={state.selection}>{m("missing")}</option>}
  </SwatchSelect></label>}
  {!state.error&&state.selection&&!state.profile&&<p role="alert">{m("missing")}</p>}
  <p>{m("temporary")} {state.error?m("fallback"):m("note")}</p><a href="/style-profiles">{m("manage")} <Icon name="arrow-up-right"/></a>
 </section>;
}
export function ProfileMatch({items,profile}:{items:readonly ClothingItem[];profile:StyleProfile}){
 const {language}=useI18n(),m=(key:Parameters<typeof profileText>[1])=>profileText(language,key);
 const match=profileMatch(items,profile);
 return <div className="style-match"><strong>{profile.name}</strong>
  {profile.preferred_categories.length>0&&<small>{m("matchedCategories")}: {match.categories}/{match.total}</small>}
  {profile.preferred_colours.length>0&&<small>{m("matchedColours")}: {match.colours}/{match.total}</small>}
  <small>{m("formalityFit")}: {m(match.formality>0?"formalityGood":match.formality<0?"formalityWeak":"formalityMixed")}</small>
 </div>;
}
