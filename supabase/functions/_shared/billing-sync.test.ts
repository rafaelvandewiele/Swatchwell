import { describe,it,expect,vi } from "vitest";
import { hostedBillingUrl } from "../../../packages/shared/src/billing-url";
import { applyBillingSnapshot,isStripePortalUrl,reminderDue,reminderKey,readBillingSnapshot,reconcileBilling } from "./billing-sync.mjs";

const now=1800000000000;
const projection={stripe_subscription_id:"sub_a",stripe_price_id:"price_a",status:"past_due",current_period_start:"2026-12-01T00:00:00Z",current_period_end:"2027-01-01T00:00:00Z",cancel_at_period_end:false,failed_at:new Date(now-86400000).toISOString(),last_dunning_email_at:null,entitled:true};
const snapshot={userId:"u_a",customerId:"cus_a",previous:{stripe_subscription_id:"sub_a",updated_at:"2026-12-05T00:00:00.123456Z"},projection};
describe("atomic billing boundary",()=>{
  it("uses the exact prior version and trusts only database-computed entitlement",async()=>{
    const rpc=vi.fn().mockResolvedValue({data:{status:"applied",updated_at:"2026-12-05T01:00:00.123456Z",failed_at:projection.failed_at,last_dunning_email_at:null,subscription_entitled:false},error:null});
    expect((await applyBillingSnapshot({rpc},snapshot)).entitled).toBe(false);
    const args=rpc.mock.calls[0][1];
    expect(args.p_expected_updated_at).toBe(snapshot.previous.updated_at);
    expect(args.p_expected_subscription_id).toBe("sub_a");
    expect(args.p_projection).not.toHaveProperty("entitled");
    expect(args.p_projection).not.toHaveProperty("failed_at");
  });
  it("refuses conflicts, missing accounts and provider/database errors",async()=>{
    for(const result of [{data:{status:"conflict"},error:null},{data:{status:"missing_account"},error:null},{data:null,error:{message:"failed"}},{data:{status:"applied"},error:null}]){
      await expect(applyBillingSnapshot({rpc:vi.fn().mockResolvedValue(result)},snapshot)).rejects.toThrow();
    }
  });
  it("verifies the customer and provider mode before projecting an approved subscription",async()=>{
    const admin={from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:null,error:null})})})})};
    const customer={object:"customer",id:"cus_a",livemode:false,metadata:{user_id:"u_a"}};
    const row={object:"subscription",id:"sub_a",customer:"cus_a",livemode:false,metadata:{user_id:"u_a"},created:100,status:"active",cancel_at_period_end:false,items:{object:"list",has_more:false,data:[{quantity:1,price:{object:"price",livemode:false,id:"price_a",currency:"eur",unit_amount:299,type:"recurring",billing_scheme:"per_unit",recurring:{interval:"month",interval_count:1,usage_type:"licensed"}},current_period_start:1799990000,current_period_end:1802590000}]}};
    const reply=(value:unknown)=>new Response(JSON.stringify(value),{status:200});
    const request=vi.fn<typeof fetch>().mockResolvedValueOnce(reply(customer)).mockResolvedValueOnce(reply({object:"list",data:[row],has_more:false}));
    expect((await readBillingSnapshot(admin,"sk_test_fixture","u_a","cus_a","sub_a","price_a",request)).projection.entitled).toBe(true);
    expect(request).toHaveBeenCalledTimes(2);
    const wrong=vi.fn<typeof fetch>().mockResolvedValueOnce(reply({...customer,livemode:true}));
    await expect(readBillingSnapshot(admin,"sk_test_fixture","u_a","cus_a","sub_a","price_a",wrong)).rejects.toThrow("customer_owner_or_mode");
    expect(wrong).toHaveBeenCalledTimes(1);
    const wrongPrice=vi.fn<typeof fetch>().mockResolvedValueOnce(reply(customer)).mockResolvedValueOnce(reply({object:"list",data:[row],has_more:false}));
    await expect(readBillingSnapshot(admin,"sk_test_fixture","u_a","cus_a","sub_a","price_other",wrongPrice)).rejects.toThrow("price");
  });
  it("projects the current paid subscription even when an older cancellation event arrives",async()=>{
    const previous={stripe_subscription_id:"sub_old",updated_at:"2026-12-05T00:00:00.123456Z"};
    const rpc=vi.fn().mockResolvedValue({data:{status:"applied",updated_at:"2026-12-05T01:00:00.123456Z",subscription_entitled:true},error:null});
    const admin={rpc,from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:previous,error:null})})})})};
    const customer={object:"customer",id:"cus_a",livemode:false,metadata:{user_id:"u_a"}};
    const active={object:"subscription",id:"sub_new",customer:"cus_a",livemode:false,latest_invoice:"in_new",metadata:{user_id:"u_a"},created:101,status:"active",cancel_at_period_end:false,items:{object:"list",has_more:false,data:[{quantity:1,price:{object:"price",livemode:false,id:"price_a",currency:"eur",unit_amount:299,type:"recurring",billing_scheme:"per_unit",recurring:{interval:"month",interval_count:1,usage_type:"licensed"}},current_period_start:1799990000,current_period_end:1802590000}]}};
    const old={...active,id:"sub_old",created:100,status:"canceled"};
    const invoice={object:"invoice",id:"in_new",livemode:false,customer:"cus_a",currency:"eur",collection_method:"charge_automatically",billing_reason:"subscription_create",parent:{type:"subscription_details",subscription_details:{subscription:"sub_new"}},status:"paid",amount_due:299,amount_paid:299,amount_remaining:0,status_transitions:{paid_at:1799990001}};
    const request=(bill:unknown=invoice)=>vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(JSON.stringify(customer))).mockResolvedValueOnce(new Response(JSON.stringify({object:"list",has_more:false,data:[old,active]}))).mockResolvedValueOnce(new Response(JSON.stringify(bill)));
    const read=request();
    expect((await reconcileBilling(admin,"sk_test_fixture","u_a","cus_a","sub_old","price_a",read)).stripe_subscription_id).toBe("sub_new");
    expect(rpc.mock.calls[0][1].p_projection.status).toBe("active");
    expect(rpc.mock.calls[0][1].p_expected_updated_at).toBe(previous.updated_at);
    expect(read.mock.calls[0][1]?.redirect).toBe("error");
    expect(read.mock.calls[2][0]).toBe("https://api.stripe.com/v1/invoices/in_new");
    // A provider invoice can remain open even though the subscription is active.
    rpc.mockResolvedValueOnce({data:{status:"applied",updated_at:"2026-12-05T01:00:00.123456Z",subscription_entitled:false},error:null});
    const pending=await reconcileBilling(admin,"sk_test_fixture","u_a","cus_a","sub_old","price_a",request({...invoice,status:"open",amount_paid:0,amount_remaining:299,status_transitions:{paid_at:null}}));
    expect(pending.status).toBe("incomplete");expect(pending.entitled).toBe(false);
    expect(rpc.mock.calls.at(-1)?.[1].p_projection.status).toBe("incomplete");
    const priorCalls=rpc.mock.calls.length;
    await expect(reconcileBilling(admin,"sk_test_fixture","u_a","cus_a","sub_old","price_a",request({...invoice,livemode:true}))).rejects.toThrow("initial_invoice_unverified");
    expect(rpc.mock.calls).toHaveLength(priorCalls);
    rpc.mockResolvedValueOnce({data:{status:"conflict"},error:null});
    await expect(reconcileBilling(admin,"sk_test_fixture","u_a","cus_a","sub_old","price_a",request())).rejects.toThrow("projection_conflict_retry");
  });
  it("accepts only real Stripe portal URL shapes",()=>{
    for(const url of ["https://billing.stripe.com/p/session/test_example","https://billing.stripe.com/p/session?secret=test_fixture","https://billing.stripe.com/p/session/flow?secret=test_fixture"]){
      expect(isStripePortalUrl(url)).toBe(true);
      expect(hostedBillingUrl(url,"portal")).toBe(url);
    }
    for(const url of ["https://billing.stripe.com/p/session","https://billing.stripe.com/p/session?secret=","https://billing.stripe.com/p/session/flow","https://billing.stripe.com/p/session?secret=test_fixture&secret=other","https://billing.stripe.com/p/session?secret=test_fixture&return_url=https%3A%2F%2Fexample.invalid","https://billing.stripe.com/p/session?secret=test%20fixture","https://billing.stripe.com/p/session?secret=test_fixture#unexpected"]){
      expect(isStripePortalUrl(url)).toBe(false);expect(hostedBillingUrl(url,"portal")).toBeNull();
    }
    for(const url of ["https://billing.stripe.com.evil.example/p/session/x","https://billing.stripe.com@evil.example/p/session/x","http://billing.stripe.com/p/session/x","https://billing.stripe.com:444/p/session/x","https://billing.stripe.com/p/session/","https://billing.stripe.com/other","javascript:alert(1)",null]){
      expect(isStripePortalUrl(url)).toBe(false);
    }
  });
  it("sends reminders only for fresh overdue states within the grace period",()=>{
    expect(reminderDue(projection,now)).toBe(true);
    expect(reminderDue({...projection,status:"active"},now)).toBe(false);
    expect(reminderDue({...projection,failed_at:new Date(now-5*86400000).toISOString()},now)).toBe(false);
    expect(reminderDue({...projection,last_dunning_email_at:new Date(now-1000).toISOString()},now)).toBe(false);
    expect(reminderDue({...projection,failed_at:"invalid"},now)).toBe(false);
  });
  it("creates stable provider idempotency keys per subscription, failure episode and day",()=>{
    expect(reminderKey("sub_a",projection.failed_at,now)).toBe(reminderKey("sub_a",projection.failed_at,now+1000));
    expect(reminderKey("sub_a",projection.failed_at,now)).not.toBe(reminderKey("sub_b",projection.failed_at,now));
    expect(reminderKey("sub_a",projection.failed_at,now)).not.toBe(reminderKey("sub_a",projection.failed_at,now+86400000));
  });
});
