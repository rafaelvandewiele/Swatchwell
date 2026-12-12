/** Deny optional persistence by default. The decision itself is necessary
 * to honour the visitor's choice and contains no identifier. */
export type DevicePrivacyChoice="essential"|"preferences";
type StorageAccess=Pick<Storage,"getItem"|"setItem"|"removeItem">;
export const DEVICE_PRIVACY_KEY="swatchwell-device-privacy-v1";
export const DEVICE_LANGUAGE_KEY="swatchwell-language-preference";
export const DEVICE_PRIVACY_LIFETIME=180*24*60*60*1000;
const language=(value:unknown):value is "en"|"nl"|"fr"|"de"=>value==="en"||value==="nl"||value==="fr"||value==="de";
export function readPrivacyChoice(storage:StorageAccess|null,now=Date.now()):DevicePrivacyChoice|null{
  try{
    const value=JSON.parse(storage?.getItem(DEVICE_PRIVACY_KEY)??"null");
    if(!value||value.version!==1||!Number.isFinite(value.expiresAt)||value.expiresAt<=now||value.expiresAt>now+DEVICE_PRIVACY_LIFETIME)return null;
    return value.choice==="essential"||value.choice==="preferences"?value.choice:null;
  }catch{return null;}
}
export function purgeOptionalPreferences(storage:StorageAccess|null,now=Date.now()):void{
  if(readPrivacyChoice(storage,now)!=="preferences"){
    try{storage?.removeItem(DEVICE_LANGUAGE_KEY);}catch{/* Browser storage may be disabled. */}
  }
}
export function readDeviceLanguagePreference(local:StorageAccess|null,session:StorageAccess|null,now=Date.now()){
  // Retain the requested interface language for the current tab.
  try{const value=session?.getItem(DEVICE_LANGUAGE_KEY);if(language(value))return value;}catch{/* fallback */}
  if(readPrivacyChoice(local,now)!=="preferences")return null;
  try{const value=local?.getItem(DEVICE_LANGUAGE_KEY);return language(value)?value:null;}catch{return null;}
}
export function writeDeviceLanguagePreference(local:StorageAccess|null,session:StorageAccess|null,value:unknown,now=Date.now()){
  if(!language(value))return;
  try{session?.setItem(DEVICE_LANGUAGE_KEY,value);}catch{/* Keep current in-memory locale. */}
  if(readPrivacyChoice(local,now)==="preferences"){
    try{local?.setItem(DEVICE_LANGUAGE_KEY,value);}catch{/* No persistence. */}
  }else purgeOptionalPreferences(local,now);
}
export function savePrivacyChoice(local:StorageAccess|null,choice:DevicePrivacyChoice,selectedLanguage:unknown,now=Date.now()):DevicePrivacyChoice{
  if(choice!=="preferences"&&choice!=="essential")return "essential";
  // A failure to persist the decision must never authorise optional storage.
  try{
    if(!local)return "essential";
    if(choice==="essential")local.removeItem(DEVICE_LANGUAGE_KEY);
    local.setItem(DEVICE_PRIVACY_KEY,JSON.stringify({version:1,choice,expiresAt:now+DEVICE_PRIVACY_LIFETIME}));
    if(choice==="preferences"&&language(selectedLanguage)&&readPrivacyChoice(local,now)==="preferences")local.setItem(DEVICE_LANGUAGE_KEY,selectedLanguage);
    return choice;
  }catch{
    try{local?.removeItem(DEVICE_LANGUAGE_KEY);local?.removeItem(DEVICE_PRIVACY_KEY);}catch{/* Storage is blocked. */}
    return "essential";
  }
}
export function browserStorage(kind:"localStorage"|"sessionStorage"):Storage|null{
  try{return typeof window==="undefined"?null:window[kind];}catch{return null;}
}
