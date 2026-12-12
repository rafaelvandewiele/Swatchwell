import {describe,expect,it,vi} from "vitest";
import {DEVICE_PRIVACY_KEY,DEVICE_LANGUAGE_KEY,DEVICE_PRIVACY_LIFETIME,readPrivacyChoice,purgeOptionalPreferences,readDeviceLanguagePreference,writeDeviceLanguagePreference,savePrivacyChoice} from "./device-privacy";
const now=1000000000;
function storage(initial:Record<string,string>={}){
 const values=new Map(Object.entries(initial));
 return {getItem:vi.fn((key:string)=>values.get(key)??null),setItem:vi.fn((key:string,value:string)=>{values.set(key,value);}),removeItem:vi.fn((key:string)=>{values.delete(key);}),values};
}
describe("device privacy consent",()=>{
 it("does not read or persist an old optional language before consent",()=>{
   const local=storage({[DEVICE_LANGUAGE_KEY]:"nl"}),session=storage();
   expect(readDeviceLanguagePreference(local,session,now)).toBeNull();
   expect(local.getItem).not.toHaveBeenCalledWith(DEVICE_LANGUAGE_KEY);
   purgeOptionalPreferences(local,now);
   expect(local.values.has(DEVICE_LANGUAGE_KEY)).toBe(false);
   writeDeviceLanguagePreference(local,session,"fr",now);
   expect(session.values.get(DEVICE_LANGUAGE_KEY)).toBe("fr");
   expect(local.setItem).not.toHaveBeenCalledWith(DEVICE_LANGUAGE_KEY,"fr");
 });
 it("allows only explicitly selected language after affirmative permission",()=>{
   const local=storage(),session=storage();
   expect(savePrivacyChoice(local,"preferences",null,now)).toBe("preferences");
   expect(local.values.has(DEVICE_LANGUAGE_KEY)).toBe(false);
   writeDeviceLanguagePreference(local,session,"de",now);
   expect(local.values.get(DEVICE_LANGUAGE_KEY)).toBe("de");
   expect(readDeviceLanguagePreference(local,storage(),now)).toBe("de");
   expect(JSON.parse(local.values.get(DEVICE_PRIVACY_KEY)!).expiresAt).toBe(now+DEVICE_PRIVACY_LIFETIME);
 });
 it("revocation deletes the persistent preference and leaves required account data untouched",()=>{
   const local=storage({"sb-fixture-auth-token":"untouched","swatchwell-style-data-migrated-v1":"done"});
   savePrivacyChoice(local,"preferences","nl",now);
   expect(savePrivacyChoice(local,"essential","nl",now+1)).toBe("essential");
   expect(local.values.has(DEVICE_LANGUAGE_KEY)).toBe(false);
   writeDeviceLanguagePreference(local,storage(),"de",now+2);
   expect(local.values.has(DEVICE_LANGUAGE_KEY)).toBe(false);
   expect(local.values.get("sb-fixture-auth-token")).toBe("untouched");
   expect(local.values.get("swatchwell-style-data-migrated-v1")).toBe("done");
 });
 it("denies expired, malformed and future-invalid permissions",()=>{
   const local=storage();savePrivacyChoice(local,"preferences","nl",now);
   const expired=now+DEVICE_PRIVACY_LIFETIME;
   expect(readPrivacyChoice(local,expired)).toBeNull();
   expect(readDeviceLanguagePreference(local,null,expired)).toBeNull();
   purgeOptionalPreferences(local,expired);
   expect(local.values.has(DEVICE_LANGUAGE_KEY)).toBe(false);
   for(const choice of ["{}", "not JSON",JSON.stringify({version:2,choice:"preferences",expiresAt:now+1000}),JSON.stringify({version:1,choice:"preferences",expiresAt:now+DEVICE_PRIVACY_LIFETIME+1})]){
     local.setItem(DEVICE_PRIVACY_KEY,choice);
     expect(readPrivacyChoice(local,now)).toBeNull();
   }
 });
 it("fails closed when the browser denies storage",()=>{
   const local=storage();local.setItem.mockImplementation(()=>{throw Error("blocked");});
   expect(savePrivacyChoice(local,"preferences","nl",now)).toBe("essential");
   expect(readPrivacyChoice(local,now)).toBeNull();
   expect(readDeviceLanguagePreference(null,null,now)).toBeNull();
   expect(()=>writeDeviceLanguagePreference(null,null,"fr",now)).not.toThrow();
 });
});
