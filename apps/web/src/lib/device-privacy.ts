/** Deny optional persistence by default. The decision itself is necessary
 * to honour the visitor's choice and contains no identifier. */
export type DevicePrivacyChoice="essential"|"preferences";
type StorageAccess=Pick<Storage,"getItem"|"setItem"|"removeItem">;
export const DEVICE_PRIVACY_KEY="swatchwell-device-privacy-v1";
export const DEVICE_LANGUAGE_KEY="swatchwell-language-preference";
export const DEVICE_PRIVACY_LIFETIME=180*24*60*60*1000;
const language=(value:unknown):value is "en"|"nl"|"fr"|"de"=>value==="en"||value==="nl"||value==="fr"||value==="de";
type PrivacyDecision={choice:DevicePrivacyChoice;expiresAt:number};
function readPrivacyDecision(storage:StorageAccess|null,now:number):PrivacyDecision|null{
  try{
    const value=JSON.parse(storage?.getItem(DEVICE_PRIVACY_KEY)??"null");
    if(!value||value.version!==1||!Number.isFinite(value.expiresAt)||value.expiresAt<=now||value.expiresAt>now+DEVICE_PRIVACY_LIFETIME)return null;
    return value.choice==="essential"||value.choice==="preferences"?{choice:value.choice,expiresAt:value.expiresAt}:null;
  }catch{return null;}
}
export function readPrivacyChoice(storage:StorageAccess|null,now=Date.now()):DevicePrivacyChoice|null{
  return readPrivacyDecision(storage,now)?.choice??null;
}
// Browser timers cannot safely represent the entire 180-day interval.
// Recheck in bounded steps and again on focus/visibility/storage changes.
export const MAX_PRIVACY_TIMER_DELAY=2_147_000_000;
export function nextPrivacyCheckDelay(storage:StorageAccess|null,now=Date.now()):number|null{
  const decision=readPrivacyDecision(storage,now);
  return decision?Math.max(1,Math.min(MAX_PRIVACY_TIMER_DELAY,Math.ceil(decision.expiresAt-now))):null;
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
  try{
    const value=local?.getItem(DEVICE_LANGUAGE_KEY);
    if(readPrivacyChoice(local,now)!=="preferences"){purgeOptionalPreferences(local,now);return null;}
    return language(value)?value:null;
  }catch{return null;}
}
export function writeDeviceLanguagePreference(local:StorageAccess|null,session:StorageAccess|null,value:unknown,now=Date.now()){
  if(!language(value))return;
  try{session?.setItem(DEVICE_LANGUAGE_KEY,value);}catch{/* Keep current in-memory locale. */}
  if(readPrivacyChoice(local,now)==="preferences"){
    try{local?.setItem(DEVICE_LANGUAGE_KEY,value);}catch{/* No persistence. */}
  }
  // Another tab can withdraw consent while this one changes language.
  // Never rely solely on the earlier read to permit persistence.
  purgeOptionalPreferences(local,now);
}
export function savePrivacyChoice(local:StorageAccess|null,choice:DevicePrivacyChoice,selectedLanguage:unknown,now=Date.now()):DevicePrivacyChoice{
  if(choice!=="preferences"&&choice!=="essential")return "essential";
  // A failure to persist the decision must never authorise optional storage.
  try{
    if(!local)return "essential";
    // Publish the decision before touching optional data so other tabs
    // immediately see a denial and cannot use a stale affirmative choice.
    local.setItem(DEVICE_PRIVACY_KEY,JSON.stringify({version:1,choice,expiresAt:now+DEVICE_PRIVACY_LIFETIME}));
    if(choice==="preferences"&&language(selectedLanguage)&&readPrivacyChoice(local,now)==="preferences")local.setItem(DEVICE_LANGUAGE_KEY,selectedLanguage);
    purgeOptionalPreferences(local,now);
    return readPrivacyChoice(local,now)??"essential";
  }catch{
    try{local?.removeItem(DEVICE_LANGUAGE_KEY);}catch{/* Storage is blocked. */}
    try{local?.removeItem(DEVICE_PRIVACY_KEY);}catch{/* Storage is blocked. */}
    return "essential";
  }
}
// If saving a refusal fails, retain an in-memory denial in the current
// tab. A stale stored affirmative choice must not override that refusal.
export function reconcileDevicePrivacy(local:StorageAccess|null,localDenial:boolean,now=Date.now()){
  if(localDenial)savePrivacyChoice(local,"essential",null,now);
  purgeOptionalPreferences(local,now);
  const choice=readPrivacyChoice(local,now);
  if(localDenial&&choice!=="essential")return {choice:"essential" as const,localDenial:true,delay:null};
  return {choice,localDenial:false,delay:nextPrivacyCheckDelay(local,now)};
}
export function browserStorage(kind:"localStorage"|"sessionStorage"):Storage|null{
  try{return typeof window==="undefined"?null:window[kind];}catch{return null;}
}
