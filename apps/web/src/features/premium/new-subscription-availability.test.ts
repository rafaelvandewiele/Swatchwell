import {describe,it,expect} from "vitest";
import {NEW_SUBSCRIPTIONS_AVAILABLE,newSubscriptionCopy,subscriptionActions} from "./new-subscription-availability";
describe("free-first presentation boundaries",()=>{
  it("never offers a new checkout to any account while paused, including ordinary free accounts",()=>{
    expect(NEW_SUBSCRIPTIONS_AVAILABLE).toBe(false);
    for(const role of ["user","admin"])for(const premium of [true,false])for(const existing of [true,false]){
      expect(subscriptionActions(role,premium,existing).subscribe).toBe(false);
    }
  });
  it("retains management for Premium and nonterminal subscription accounts while paused",()=>{
    expect(subscriptionActions("user",true,false)).toEqual({subscribe:false,manage:true});
    expect(subscriptionActions("user",false,true)).toEqual({subscribe:false,manage:true});
    expect(subscriptionActions("user",false,false)).toEqual({subscribe:false,manage:false});
    expect(subscriptionActions("admin",true,true)).toEqual({subscribe:false,manage:false});
  });
  it("preserves the existing presentation rule if the coordinated release later opens new subscriptions",()=>{
    expect(subscriptionActions("user",false,false,true)).toEqual({subscribe:true,manage:false});
    for(const [role,premium,existing] of [["user",true,false],["user",false,true],["admin",false,false]] as const)expect(subscriptionActions(role,premium,existing,true).subscribe).toBe(false);
  });
  it("has explicit free-first and existing-member text in all supported languages",()=>{
    for(const language of ["en","nl","fr","de"] as const){
      const copy=newSubscriptionCopy[language];
      expect(copy.paused.length).toBeGreaterThan(40);expect(copy.existing.length).toBeGreaterThan(30);expect(copy.short.length).toBeGreaterThan(8);
      expect(Object.values(copy).join(" ")).not.toMatch(/2[,.]99/);
    }
  });
});
