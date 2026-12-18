import {describe,it,expect} from "vitest";
import {needsInitialPaymentCheck,initialInvoicePaymentState,pendingInitialProjection} from "./initial-payment.mjs";
const subscription={id:"sub_fixture",customer:"cus_fixture",latest_invoice:"in_fixture",livemode:false,status:"active"};
const invoice={object:"invoice",id:"in_fixture",customer:"cus_fixture",livemode:false,currency:"eur",collection_method:"charge_automatically",billing_reason:"subscription_create",parent:{type:"subscription_details",subscription_details:{subscription:"sub_fixture"}},status:"paid",amount_due:299,amount_paid:299,amount_remaining:0,status_transitions:{paid_at:1797080044}};
describe("first subscription payment settlement",()=>{
  it("verifies the observed modern Stripe invoice shape and legitimate zero-due invoices",()=>{
    expect(initialInvoicePaymentState(invoice,subscription,false)).toBe("paid");
    expect(initialInvoicePaymentState({...invoice,amount_due:0,amount_paid:0},subscription,false)).toBe("paid");
    expect(initialInvoicePaymentState({...invoice,parent:null,subscription:subscription.id},subscription,false)).toBe("paid");
    expect(initialInvoicePaymentState({...invoice,billing_reason:"subscription_cycle"},subscription,false)).toBe("paid");
  });
  it("never treats an open, draft, void or uncollectible invoice as paid",()=>{
    for(const status of ["open","draft","void","uncollectible"]){
      expect(initialInvoicePaymentState({...invoice,status,amount_paid:0,amount_remaining:299,status_transitions:{paid_at:null}},subscription,false)).toBe("pending");
    }
    const p=pendingInitialProjection({status:"active",stripe_subscription_id:subscription.id,current_period_end:"2027-01-01T00:00:00Z",cancel_at_period_end:true,entitled:true,failed_at:"prior",last_dunning_email_at:"prior"});
    expect(p).toEqual({status:"incomplete",stripe_subscription_id:subscription.id,current_period_end:"2027-01-01T00:00:00Z",cancel_at_period_end:true,entitled:false,failed_at:null,last_dunning_email_at:null});
  });
  it("rejects foreign, contradictory, malformed or falsely paid evidence",()=>{
    for(const bad of [{...invoice,livemode:true},{...invoice,id:"in_other"},{...invoice,customer:"cus_other"},
      {...invoice,parent:{type:"subscription_details",subscription_details:{subscription:"sub_other"}}},
      {...invoice,subscription:"sub_other"},{...invoice,currency:"usd"},{...invoice,billing_reason:"manual"},
      {...invoice,collection_method:"send_invoice"},{...invoice,amount_paid:-1},{...invoice,amount_due:"299"},
      {...invoice,amount_remaining:1},{...invoice,status_transitions:{paid_at:null}},
      {...invoice,status:"open"},{...invoice,status:"unknown"}]){
      expect(initialInvoicePaymentState(bad,subscription,false)).toBe("unverified");
    }
    expect(initialInvoicePaymentState(invoice,{...subscription,latest_invoice:null},false)).toBe("unverified");
    expect(initialInvoicePaymentState(invoice,subscription,true)).toBe("unverified");
  });
  it("requires payment for first access, but preserves an established subscription's renewal grace",()=>{
    for(const status of ["active","trialing","past_due","unpaid"]){
      const current={...subscription,status};
      expect(needsInitialPaymentCheck(current,null)).toBe(true);
      expect(needsInitialPaymentCheck(current,{stripe_subscription_id:subscription.id,status:"incomplete"})).toBe(true);
      expect(needsInitialPaymentCheck(current,{stripe_subscription_id:"sub_old",status:"active"})).toBe(true);
      expect(needsInitialPaymentCheck(current,{stripe_subscription_id:subscription.id,status:"active"})).toBe(false);
      expect(needsInitialPaymentCheck(current,{stripe_subscription_id:subscription.id,status:"past_due"})).toBe(false);
    }
    for(const status of ["incomplete","incomplete_expired","canceled","paused"])expect(needsInitialPaymentCheck({...subscription,status},null)).toBe(false);
  });
});
