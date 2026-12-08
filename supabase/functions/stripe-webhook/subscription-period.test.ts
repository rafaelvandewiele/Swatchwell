import { describe,expect,it } from "vitest";
import { readStripeSubscriptionPeriod } from "./subscription-period";
const start=1796500000,end=start+30*86400;
const legacy={current_period_start:start,current_period_end:end};
const expected={start:new Date(start*1000).toISOString(),end:new Date(end*1000).toISOString()};
const modern=(item:unknown)=>({has_more:false,data:[item]});
describe("Stripe subscription billing period compatibility",()=>{
  it("uses the current item-level API shape without top-level fields",()=>{
    expect(readStripeSubscriptionPeriod({status:"active",items:modern(legacy)})).toEqual(expected);
  });
  it("accepts legacy and consistent transitional event shapes",()=>{
    expect(readStripeSubscriptionPeriod({status:"active",...legacy})).toEqual(expected);
    expect(readStripeSubscriptionPeriod({status:"active",...legacy,items:modern({})})).toEqual(expected);
    expect(readStripeSubscriptionPeriod({status:"active",...legacy,items:modern(legacy)})).toEqual(expected);
  });
  it("rejects partial, reversed, non-numeric and conflicting periods",()=>{
    for(const period of [{current_period_start:start},{current_period_end:end},{current_period_start:end,current_period_end:start},{current_period_start:String(start),current_period_end:end},{current_period_start:NaN,current_period_end:end},{current_period_start:0,current_period_end:end}]){
      expect(()=>readStripeSubscriptionPeriod({status:"active",items:modern(period)})).toThrow("invalid_billing_period");
    }
    expect(()=>readStripeSubscriptionPeriod({status:"active",...legacy,items:modern({current_period_start:start+1,current_period_end:end})})).toThrow("conflicting_billing_period");
  });
  it("rejects a partial list or multiple subscription items instead of guessing",()=>{
    for(const items of [{has_more:true,data:[legacy]},{has_more:false,data:[legacy,legacy]},{data:[legacy]},{has_more:false,data:[]},{has_more:false,data:[null]}]){
      expect(()=>readStripeSubscriptionPeriod({status:"active",items})).toThrow();
    }
  });
  it("never clears the period of a payable subscription and accepts terminal missing periods",()=>{
    for(const status of ["active","trialing","past_due","unpaid"])expect(()=>readStripeSubscriptionPeriod({status})).toThrow("missing_billing_period");
    for(const status of ["incomplete","paused","canceled","incomplete_expired"])expect(readStripeSubscriptionPeriod({status})).toEqual({start:null,end:null});
    expect(()=>readStripeSubscriptionPeriod({status:"unknown",...legacy})).toThrow("invalid_subscription_status");
  });
});
