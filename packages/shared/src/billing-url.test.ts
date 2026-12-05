import { describe, expect, it } from "vitest";
import { hostedBillingUrl } from "./billing-url";
describe("hosted Stripe redirects",()=>{
  it("preserves Stripe checkout and portal URLs including their fragments",()=>{
    const checkout="https://checkout.stripe.com/c/pay/cs_test_example#example";
    const portal="https://billing.stripe.com/p/session/test_example";
    expect(hostedBillingUrl(checkout,"checkout")).toBe(checkout);
    expect(hostedBillingUrl("https://checkout.stripe.com/pay/cs_test_old","checkout")).not.toBeNull();
    expect(hostedBillingUrl(portal,"portal")).toBe(portal);
    expect(hostedBillingUrl(portal,"checkout")).toBeNull();
    expect(hostedBillingUrl(checkout,"portal")).toBeNull();
  });
  it("rejects lookalike domains, credentials, non-HTTPS and unexpected paths",()=>{
    for(const value of ["https://checkout.stripe.com.evil.example/c/pay/x","https://checkout.stripe.com@evil.example/c/pay/x","https://evil@checkout.stripe.com/c/pay/x","http://checkout.stripe.com/c/pay/x","https://checkout.stripe.com:444/c/pay/x","https://checkout.stripe.com/other","https://checkout.stripe.com/c/pay/","https://checkout.stripe.com/c/pay/x\n","javascript:alert(1)",null]){
      expect(hostedBillingUrl(value,"checkout")).toBeNull();
    }
  });
});
