import { describe,expect,it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nProvider } from "../../lib/i18n";
import ProfileSelector,{ProfileMatch} from "./ProfileSelector";
import StyleProfilesPage from "./StyleProfilesPage";
import { presetInput,type StyleProfile } from "./profiles";
import { profileText } from "./profile-copy";
import type { ClothingItem } from "@swatchwell/shared";
const profile:StyleProfile={...presetInput("formal","Office",true),id:"profile-a",user_id:"account"};
const state={profiles:[profile],selection:null,select:()=>{},profile,loading:false,error:false,reload:async()=>{}};
describe("style profile interface",()=>{
 it("shows a separate Premium profile management interface with reusable presets",()=>{
  const html=renderToStaticMarkup(createElement(I18nProvider,{children:createElement(StyleProfilesPage,{accountId:"account"})}));
  expect(html).toContain("Dress for the occasion.");
  expect(html).toContain("New profile");
  expect(html).toContain("Smart casual");
  expect(html).toContain("School / work");
  expect(html).toContain('href="/outfits"');
 });
 it("shows the saved default, explicit no-profile and temporary selection",()=>{
  const html=renderToStaticMarkup(createElement(I18nProvider,{children:createElement(ProfileSelector,{state})}));
  expect(html).toContain("Use saved default");
  expect(html).toContain("Office");
  const explicitNone=renderToStaticMarkup(createElement(I18nProvider,{children:createElement(ProfileSelector,{state:{...state,selection:""}})}));
  expect(explicitNone).toContain("No style profile");
  expect(explicitNone).toContain('role="combobox"');
  expect(explicitNone).not.toContain("<select");
  expect(html).toContain('href="/style-profiles"');
  expect(html).toContain("saved default is unchanged");
 });
 it("shows transparent matching counts rather than inventing a style score",()=>{
  const items:ClothingItem[]=[{id:"s",name:"Shirt",category:"shirt",color:"#20334a"}];
  const html=renderToStaticMarkup(createElement(I18nProvider,{children:createElement(ProfileMatch,{items,profile})}));
  expect(html).toContain("Preferred categories matched");
  expect(html).toContain("Formality preference");
  expect(html).toContain("Supports your chosen level");
 });
 it("localises default selection and one-off overrides in all four languages",()=>{
  expect(profileText("nl","default")).toBe("Standaardprofiel");
  expect(profileText("fr","noProfile")).toBe("Aucun profil de style");
  expect(profileText("de","oneOff")).toBe("Einmaliges Outfit");
  expect(profileText("en","preview")).toBe("Preview one outfit");
 });
});
