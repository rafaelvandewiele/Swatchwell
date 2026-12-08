import {normalizeProfileInput,normalizeProfileRow,type ProfileInput,type StyleProfile} from './style-profiles';

/** Treat preference arrays as sets without changing the saved/editor arrays. */
function comparableInput(value:unknown):string|null {
  const input=normalizeProfileInput(value);
  if(!input)return null;
  return JSON.stringify({...input,
    preferred_categories:[...input.preferred_categories].sort(),
    preferred_colours:[...input.preferred_colours].sort(),
    excluded_item_ids:[...input.excluded_item_ids].sort(),
  });
}
export function sameStyleProfileInput(left:ProfileInput,right:ProfileInput):boolean {
  const expected=comparableInput(left);
  return expected!==null&&expected===comparableInput(right);
}
/** Include the server revision when present; read-only legacy selectors may omit it. */
export function sameStyleProfile(left:StyleProfile|null|undefined,right:StyleProfile|null|undefined):boolean {
  if(!left||!right)return !left&&!right;
  return left.id===right.id&&left.user_id===right.user_id&&left.revision===right.revision&&sameStyleProfileInput(left,right);
}

export function readStyleProfiles(value:unknown,accountId:string):StyleProfile[] {
  if(!accountId||!Array.isArray(value))throw new Error('Saved style profiles could not be read.');
  const profiles:StyleProfile[]=[];
  const ids=new Set<string>();
  let defaults=0;
  for(const entry of value){
    const profile=normalizeProfileRow(entry,accountId);
    if(!profile||ids.has(profile.id)||(profile.is_default&&++defaults>1)){
      throw new Error('A saved style profile could not be read.');
    }
    ids.add(profile.id);profiles.push(profile);
  }
  return profiles;
}

export function validateSavedStyleProfile(value:unknown,accountId:string,input:ProfileInput,id:string|null):StyleProfile {
  const saved=normalizeProfileRow(value,accountId);
  if(!saved||(id!==null&&saved.id!==id)||!sameStyleProfileInput(input,saved)){
    throw new Error('The saved style profile could not be confirmed.');
  }
  return saved;
}

/** A partial PostgREST response is not a valid complete set of preferences. */
export function readCompleteStyleProfiles(value:unknown,count:unknown,accountId:string):StyleProfile[]{
  if(!Array.isArray(value)||typeof count!=='number'||!Number.isSafeInteger(count)||count!==value.length)throw new Error('Your complete style profiles could not be loaded.');
  return readStyleProfiles(value,accountId);
}

export function requireStyleProfileRevision(profile:StyleProfile):number{
  const revision=profile.revision;
  if(typeof revision!=='number'||!Number.isSafeInteger(revision)||revision<0||revision>2147483647)throw new Error('Style profile revision unavailable. Reload before editing.');
  return revision;
}
export function readVersionedStyleProfiles(value:unknown,count:unknown,accountId:string):StyleProfile[]{
  const profiles=readCompleteStyleProfiles(value,count,accountId);
  for(const profile of profiles)requireStyleProfileRevision(profile);
  return profiles;
}
export function validateVersionedStyleProfile(value:unknown,accountId:string,input:ProfileInput,original:StyleProfile|null):StyleProfile{
  const saved=validateSavedStyleProfile(value,accountId,input,original?.id??null);
  if(requireStyleProfileRevision(saved)!==(original?requireStyleProfileRevision(original)+1:0))throw new Error('The saved style profile revision could not be confirmed.');
  return saved;
}
