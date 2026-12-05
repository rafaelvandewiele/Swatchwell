import { describe, expect, it } from "vitest";
import { accessFromProfile, isPremiumFeature, PREMIUM_FEATURES, premiumCheckoutUrl, resolvePremiumAccess } from "./premium-access";
describe("shared Premium entitlement", () => {
  it("uses the same seven paid features for navigation and gating, not free pages", () => {
    expect(Object.keys(PREMIUM_FEATURES).sort()).toEqual(["Colour combinations","Outfit history","Shopping check","Style profiles","Travel capsule","Wardrobe insights","Weekly planner"]);
    for (const page of ["Overview","My wardrobe","Color analysis","Outfits","Settings","toString","constructor"]) expect(isPremiumFeature(page)).toBe(false);
  });
  it("allows administrators and verified paid access without treating a missing profile as free", () => {
    expect(accessFromProfile({role:"admin",is_premium:false})).toBe("allowed");
    expect(accessFromProfile({role:"user",is_premium:true})).toBe("allowed");
    expect(accessFromProfile({role:"user",is_premium:false})).toBe("locked");
    expect(accessFromProfile(null)).toBe("error");
    expect(accessFromProfile({role:"user"})).toBe("error");
    expect(accessFromProfile({role:"user",is_premium:"false"})).toBe("error");
    expect(accessFromProfile({role:"admin"},new Error("network"))).toBe("error");
  });
  it("never applies a different account or an earlier login's entitlement", () => {
    const snapshot = {accountId:"a",accountVersion:1,access:"allowed" as const};
    expect(resolvePremiumAccess(false,"a",1,snapshot)).toBe("checking");
    expect(resolvePremiumAccess(true,null,2,snapshot)).toBe("signedout");
    expect(resolvePremiumAccess(true,"b",2,snapshot)).toBe("checking");
    expect(resolvePremiumAccess(true,"a",2,snapshot)).toBe("checking");
    expect(resolvePremiumAccess(true,"a",1,snapshot)).toBe("allowed");
    expect(resolvePremiumAccess(true,"a",1,{...snapshot,access:"error"})).toBe("error");
  });
  it("accepts only HTTPS Stripe checkout destinations", () => {
    expect(premiumCheckoutUrl("https://checkout.stripe.com/c/pay/cs_test_example")).toBe("https://checkout.stripe.com/c/pay/cs_test_example");
    for (const url of ["https://checkout.stripe.com.evil.example/pay","https://evil.example","http://checkout.stripe.com/pay","javascript:alert(1)","https://name:pass@checkout.stripe.com/pay","https://checkout.stripe.com:444/pay",null]) expect(premiumCheckoutUrl(url)).toBeNull();
  });
});
