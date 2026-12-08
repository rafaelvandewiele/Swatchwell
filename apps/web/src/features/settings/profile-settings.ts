import type { Language } from "../../lib/i18n";

export type ProfileSettings = {firstName:string;lastName:string;preferredLanguage:Language};
export type ProfilePatch = {p_first_name:string|null;p_last_name:string|null;p_language:Language|null};

export function profileSettings(profile:{first_name?:unknown;last_name?:unknown;language?:unknown}):ProfileSettings {
  const language=profile.language;
  return {firstName:typeof profile.first_name==="string"?profile.first_name:"",
    lastName:typeof profile.last_name==="string"?profile.last_name:"",
    preferredLanguage:language==="en"||language==="nl"||language==="fr"||language==="de"?language:"en"};
}

// Only explicitly edited fields go to the server. An ordinary display
// language switch or an unchanged name must not overwrite an account setting.
export function profilePatch(before:ProfileSettings,after:ProfileSettings):ProfilePatch {
  return {
    p_first_name:after.firstName.trim()!==before.firstName.trim()?after.firstName.trim():null,
    p_last_name:after.lastName.trim()!==before.lastName.trim()?after.lastName.trim():null,
    p_language:after.preferredLanguage!==before.preferredLanguage?after.preferredLanguage:null,
  };
}

export function profileInitialFrom(firstName:unknown,email:unknown):string {
  const name=typeof firstName==="string"?firstName.trim():"";
  const address=typeof email==="string"?email.trim():"";
  return (Array.from(name||address)[0]??"S").toUpperCase();
}
