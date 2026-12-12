import {describe,expect,it,vi} from "vitest";
import {DEVICE_PRIVACY_KEY,DEVICE_LANGUAGE_KEY,DEVICE_PRIVACY_LIFETIME,readPrivacyChoice,purgeOptionalPreferences,readDeviceLanguagePreference,writeDeviceLanguagePreference,savePrivacyChoice,nextPrivacyCheckDelay,MAX_PRIVACY_TIMER_DELAY,reconcileDevicePrivacy} from "./device-privacy";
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
 it("rechecks consent expiry without overflowing a browser timer",()=>{
   const local=storage();
   expect(nextPrivacyCheckDelay(local,now)).toBeNull();
   savePrivacyChoice(local,"preferences","nl",now);
   expect(nextPrivacyCheckDelay(local,now)).toBe(MAX_PRIVACY_TIMER_DELAY);
   expect(nextPrivacyCheckDelay(local,now+DEVICE_PRIVACY_LIFETIME-20)).toBe(20);
   expect(nextPrivacyCheckDelay(local,now+DEVICE_PRIVACY_LIFETIME)).toBeNull();
 });
 it("purges a language written during a concurrent cross-tab withdrawal",()=>{
   const local=storage(),session=storage();
   savePrivacyChoice(local,"preferences","nl",now);
   const original=local.setItem.getMockImplementation()!;
   local.setItem.mockImplementation((key,value)=>{
     original(key,value);
     if(key===DEVICE_LANGUAGE_KEY)original(DEVICE_PRIVACY_KEY,JSON.stringify({version:1,choice:"essential",expiresAt:now+DEVICE_PRIVACY_LIFETIME}));
   });
   writeDeviceLanguagePreference(local,session,"de",now);
   expect(local.values.has(DEVICE_LANGUAGE_KEY)).toBe(false);
   expect(session.values.get(DEVICE_LANGUAGE_KEY)).toBe("de");
   expect(readPrivacyChoice(local,now)).toBe("essential");
 });
 it("publishes refusal before deleting optional storage",()=>{
   const local=storage();savePrivacyChoice(local,"preferences","nl",now);
   local.setItem.mockClear();local.removeItem.mockClear();
   savePrivacyChoice(local,"essential","nl",now+1);
   expect(local.setItem.mock.invocationCallOrder[0]).toBeLessThan(local.removeItem.mock.invocationCallOrder[0]);
   expect(local.values.has(DEVICE_LANGUAGE_KEY)).toBe(false);
 });
 it("does not read a stored language when another tab revokes during the read",()=>{
   const local=storage();savePrivacyChoice(local,"preferences","nl",now);
   const get=local.getItem.getMockImplementation()!;
   local.getItem.mockImplementation(key=>{
     const value=get(key);
     if(key===DEVICE_LANGUAGE_KEY)local.values.set(DEVICE_PRIVACY_KEY,JSON.stringify({version:1,choice:"essential",expiresAt:now+DEVICE_PRIVACY_LIFETIME}));
     return value;
   });
   expect(readDeviceLanguagePreference(local,null,now)).toBeNull();
   expect(local.values.has(DEVICE_LANGUAGE_KEY)).toBe(false);
 });
 it("keeps an in-memory refusal if storage cannot persist it, and retries when storage is available",()=>{
   const local=storage();savePrivacyChoice(local,"preferences","nl",now);
   const put=local.setItem.getMockImplementation()!,remove=local.removeItem.getMockImplementation()!;
   local.setItem.mockImplementation(()=>{throw Error("blocked");});
   local.removeItem.mockImplementation(()=>{throw Error("blocked");});
   expect(savePrivacyChoice(local,"essential","nl",now)).toBe("essential");
   expect(reconcileDevicePrivacy(local,true,now)).toEqual({choice:"essential",localDenial:true,delay:null});
   expect(reconcileDevicePrivacy(null,true,now)).toEqual({choice:"essential",localDenial:true,delay:null});
   local.setItem.mockImplementation(put);local.removeItem.mockImplementation(remove);
   expect(reconcileDevicePrivacy(local,true,now)).toMatchObject({choice:"essential",localDenial:false});
   expect(local.values.has(DEVICE_LANGUAGE_KEY)).toBe(false);
 });
 it("fails closed when the browser denies storage",()=>{
   const local=storage();local.setItem.mockImplementation(()=>{throw Error("blocked");});
   expect(savePrivacyChoice(local,"preferences","nl",now)).toBe("essential");
   expect(readPrivacyChoice(local,now)).toBeNull();
   expect(readDeviceLanguagePreference(null,null,now)).toBeNull();
   expect(()=>writeDeviceLanguagePreference(null,null,"fr",now)).not.toThrow();
 });
});
