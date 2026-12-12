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
  it("accepts the genuine December sandbox URL formats without changing opaque tokens",()=>{
    for(const url of ["https://checkout.stripe.com/g/pay/cs_test_example#fidfixture","https://checkout.stripe.com/c/pay/cs_test_example#example","https://checkout.stripe.com/pay/cs_test_example"]){
      expect(hostedBillingUrl(url,"checkout")).toBe(url);
    }
    for(const url of ["https://billing.stripe.com/p/session?secret=test_fixture","https://billing.stripe.com/p/session/flow?secret=test_fixture","https://billing.stripe.com/p/session/test_fixture"]){
      expect(hostedBillingUrl(url,"portal")).toBe(url);
      expect(hostedBillingUrl(url,"checkout")).toBeNull();
    }
  });
  it("rejects tokenless, ambiguous, redirected and lookalike portal destinations",()=>{
    for(const url of ["https://billing.stripe.com/p/session","https://billing.stripe.com/p/session?secret=","https://billing.stripe.com/p/session/flow","https://billing.stripe.com/p/session?secret=test_fixture&secret=other","https://billing.stripe.com/p/session?secret=test_fixture&return_url=https%3A%2F%2Fexample.invalid","https://billing.stripe.com/p/session?secret=test%20fixture","https://billing.stripe.com/p/session?secret=test_fixture#unexpected","https://billing.stripe.com.evil.example/p/session?secret=test_fixture","https://billing.stripe.com@evil.example/p/session?secret=test_fixture","https://evil@billing.stripe.com/p/session?secret=test_fixture","http://billing.stripe.com/p/session?secret=test_fixture","https://billing.stripe.com:444/p/session?secret=test_fixture","https://billing.stripe.com/p/session/","https://billing.stripe.com/other?secret=test_fixture"]){
      expect(hostedBillingUrl(url,"portal")).toBeNull();
    }
  });
  it("rejects lookalike domains, credentials, non-HTTPS and unexpected paths",()=>{
    for(const value of ["https://checkout.stripe.com.evil.example/c/pay/x","https://checkout.stripe.com@evil.example/c/pay/x","https://evil@checkout.stripe.com/c/pay/x","http://checkout.stripe.com/c/pay/x","https://checkout.stripe.com:444/c/pay/x","https://checkout.stripe.com/other","https://checkout.stripe.com/c/pay/","https://checkout.stripe.com/c/pay/x\n","javascript:alert(1)",null]){
      expect(hostedBillingUrl(value,"checkout")).toBeNull();
    }
  });
});
