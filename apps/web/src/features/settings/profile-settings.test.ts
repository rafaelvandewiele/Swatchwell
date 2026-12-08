import {describe,expect,it} from "vitest";
import {profileInitialFrom,profilePatch,profileSettings} from "./profile-settings";

describe("explicit profile settings",()=>{
  const saved=profileSettings({first_name:"Rafael",last_name:"Example",language:"en"});
  it("only sends edited names and never changes the preferred language on a name-only save",()=>{
    expect(profilePatch(saved,{...saved,firstName:" TEST "})).toEqual({p_first_name:"TEST",p_last_name:null,p_language:null});
    expect(profilePatch(saved,{...saved,lastName:"Account"})).toEqual({p_first_name:null,p_last_name:"Account",p_language:null});
  });
  it("saves the language only if the settings selection changes",()=>{
    expect(profilePatch(saved,{...saved,preferredLanguage:"nl"})).toEqual({p_first_name:null,p_last_name:null,p_language:"nl"});
    expect(profilePatch(saved,{...saved})).toEqual({p_first_name:null,p_last_name:null,p_language:null});
  });
  it("uses the saved first name rather than a stale email or registration initial",()=>{
    expect(profileInitialFrom("TEST","rafael@example.invalid")).toBe("T");
    expect(profileInitialFrom(" Élodie ","other@example.invalid")).toBe("É");
    expect(profileInitialFrom(" ","rafael@example.invalid")).toBe("R");
    expect(profileInitialFrom(null,null)).toBe("S");
  });
});
