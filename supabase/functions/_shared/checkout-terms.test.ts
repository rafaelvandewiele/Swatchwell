import {describe,expect,it} from "vitest";
import {CHECKOUT_TERMS_REVISION,checkoutTermsReady,applyCheckoutTerms,hasCurrentCheckoutTerms,checkoutTermsIncident} from "./checkout-terms";
describe("checkout policy evidence",()=>{
  it("fails closed unless the exact release revision is configured",()=>{
    for(const value of [undefined,"","true","2026-12-07"," 2026-12-08 "])expect(checkoutTermsReady(value)).toBe(false);
    expect(checkoutTermsReady(CHECKOUT_TERMS_REVISION)).toBe(true);
  });
  it.each(["en","nl","fr","de"])("localises checkout in %s and records server-side terms revision",(locale)=>{
    const form=new URLSearchParams({mode:"subscription"});
    applyCheckoutTerms(form,locale);
    expect(form.get("locale")).toBe(locale);
    expect(form.get("consent_collection[terms_of_service]")).toBe("required");
    expect(form.get("metadata[terms_revision]")).toBe(CHECKOUT_TERMS_REVISION);
    expect(form.get("subscription_data[metadata][terms_revision]")).toBe(CHECKOUT_TERMS_REVISION);
    expect(form.get("custom_text[submit][message]")?.length).toBeGreaterThan(30);
  });
  it("falls back to English without allowing arbitrary configuration",()=>{
    const form=new URLSearchParams();
    applyCheckoutTerms(form,"__proto__");
    expect(form.get("locale")).toBe("en");
    expect(form.get("custom_text[submit][message]")).toContain("withdrawal");
  });
  it("rejects reuse of legacy or unverified open sessions",()=>{
    const session={metadata:{terms_revision:CHECKOUT_TERMS_REVISION},consent_collection:{terms_of_service:"required"}};
    expect(hasCurrentCheckoutTerms(session)).toBe(true);
    expect(hasCurrentCheckoutTerms({metadata:{},consent_collection:session.consent_collection})).toBe(false);
    expect(hasCurrentCheckoutTerms({metadata:session.metadata,consent_collection:null})).toBe(false);
    expect(hasCurrentCheckoutTerms({...session,metadata:{terms_revision:"previous"}})).toBe(false);
    expect(hasCurrentCheckoutTerms(null)).toBe(false);
  });
  it("does not apply the new revision retroactively but detects a missing new consent record",()=>{
    expect(checkoutTermsIncident({metadata:{}})).toBe(false);
    const session={metadata:{terms_revision:CHECKOUT_TERMS_REVISION},consent_collection:{terms_of_service:"required"}};
    expect(checkoutTermsIncident({...session,consent:{terms_of_service:"accepted"}})).toBe(false);
    expect(checkoutTermsIncident({...session,consent:null})).toBe(true);
    expect(checkoutTermsIncident({...session,consent:{terms_of_service:"accepted"},consent_collection:null})).toBe(true);
  });
});
