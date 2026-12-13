import { describe, expect, it } from "vitest";
import { stripeModeFromSecret, verifiedCheckoutCustomer, stableCustomerMapping } from "./checkout-customer.mjs";
const customer={object:"customer",id:"cus_example",metadata:{user_id:"account-a"},livemode:true};
describe("checkout customer identity",()=>{
  it("recognises both live and isolated test keys without exposing key material",()=>{
    expect(stripeModeFromSecret("sk_live_example")).toBe(true);
    expect(stripeModeFromSecret("rk_live_example")).toBe(true);
    expect(stripeModeFromSecret("sk_test_example")).toBe(false);
    expect(stripeModeFromSecret("rk_test_example")).toBe(false);
    expect(stripeModeFromSecret("invalid")).toBeNull();
  });
  it("requires the verified provider's exact account, customer ID and mode",()=>{
    expect(verifiedCheckoutCustomer(customer,"account-a",true)).toBe("cus_example");
    expect(verifiedCheckoutCustomer(customer,"account-a",true,"cus_example")).toBe("cus_example");
    expect(verifiedCheckoutCustomer(customer,"account-b",true)).toBeNull();
    expect(verifiedCheckoutCustomer(customer,"account-a",false)).toBeNull();
    expect(verifiedCheckoutCustomer(customer,"account-a",true,"cus_other")).toBeNull();
  });
  it("refuses deleted customers, missing metadata, wrong object types and malformed IDs",()=>{
    for(const value of [null,{},[],{...customer,deleted:true},{...customer,metadata:{}},{...customer,metadata:null},{...customer,id:"sub_wrong"},{...customer,object:"subscription"},{...customer,livemode:undefined}]){
      expect(verifiedCheckoutCustomer(value,"account-a",true)).toBeNull();
    }
  });
  it("allows a concurrent insert only if the stored mapping is identical",()=>{
    expect(stableCustomerMapping("cus_example","cus_example")).toBe(true);
    expect(stableCustomerMapping("cus_other","cus_example")).toBe(false);
    expect(stableCustomerMapping(null,"cus_example")).toBe(false);
  });
});
