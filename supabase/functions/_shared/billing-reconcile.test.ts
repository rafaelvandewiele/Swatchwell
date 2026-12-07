import { describe,it,expect } from "vitest";
import { chooseCurrentSubscription,eventTarget,stripeKeyMode,subscriptionProjection,reviewedPremiumPrices,verifiedBillingCustomer } from "./billing-reconcile.mjs";
const now=1800000000000;
const canceled={id:"sub_old",customer:"cus_a",metadata:{user_id:"u_a"},created:100,status:"canceled",cancel_at_period_end:false,items:{has_more:false,data:[{quantity:1,price:{id:"price_a",currency:"eur",unit_amount:299,recurring:{interval:"month",interval_count:1}},current_period_start:1799990000,current_period_end:1802590000}]}};
const active={...canceled,id:"sub_new",created:101,status:"active"};
const list=(...rows:unknown[])=>({data:rows,has_more:false});
const choose=(value:unknown,event="sub_old",previous:string|null=null)=>chooseCurrentSubscription(value,"u_a","cus_a",event,previous);
describe("current Stripe subscription reconciliation",()=>{
  it("uses the current live subscription instead of an old event",()=>{
    expect(choose(list(canceled,active)).id).toBe("sub_new");
    expect(choose(list(active,canceled)).status).toBe("active");
    expect(choose(list(canceled))).toEqual(canceled);
  });
  it("fails closed on missing events, partial lists, duplicates, foreign ownership and multiple live subscriptions",()=>{
    expect(()=>choose({data:[canceled],has_more:true})).toThrow("incomplete");
    expect(()=>choose(list(active))).toThrow("not_visible");
    expect(()=>choose(list(canceled,canceled))).toThrow("invalid");
    expect(()=>choose(list({...canceled,metadata:{user_id:"other"}}))).toThrow("owner");
    expect(()=>choose(list({...canceled,status:"past_due"},active))).toThrow("ambiguous");
  });
  it("allows missing legacy metadata only for the already stored subscription",()=>{
    expect(choose(list({...canceled,metadata:{}}),"sub_old","sub_old").id).toBe("sub_old");
    expect(()=>choose(list({...canceled,metadata:{}}))).toThrow("owner");
  });
  it("refuses ambiguous same-second terminal replacements unless the current ID is known",()=>{
    const same={...canceled,id:"sub_other"};
    expect(()=>choose(list(canceled,same))).toThrow("ambiguous");
    expect(choose(list(canceled,same),"sub_old","sub_other").id).toBe("sub_other");
  });
  it("supports both item-level and legacy billing periods",()=>{
    expect(subscriptionProjection(active,null,now).current_period_end).toBe(new Date(1802590000*1000).toISOString());
    const item={quantity:1,price:active.items.data[0].price};
    const legacy={...active,current_period_start:1799990000,current_period_end:1802590000,items:{data:[item],has_more:false}};
    expect(subscriptionProjection(legacy,null,now).current_period_start).toBe(new Date(1799990000*1000).toISOString());
    expect(()=>subscriptionProjection({...legacy,current_period_end:undefined},null,now)).toThrow("missing_billing_period");
  });
  it("rejects foreign prices, quantities and intervals and an incorrect configured price",()=>{
    const item=active.items.data[0];
    for(const price of [{...item.price,currency:"usd"},{...item.price,unit_amount:1},{...item.price,recurring:{interval:"year",interval_count:1}}]){
      expect(()=>subscriptionProjection({...active,items:{has_more:false,data:[{...item,price}]}},null,now)).toThrow("price");
    }
    expect(()=>subscriptionProjection({...active,items:{has_more:false,data:[{...item,quantity:2}]}},null,now)).toThrow("price");
    expect(()=>subscriptionProjection(active,null,now,"price_other")).toThrow("price");
  });
  it("preserves the grace period for the same subscription and clears it after recovery",()=>{
    const previous={stripe_subscription_id:"sub_new",status:"past_due",failed_at:new Date(now-5*86400000).toISOString(),last_dunning_email_at:null};
    const overdue=subscriptionProjection({...active,status:"past_due"},previous,now);
    expect(overdue.failed_at).toBe(previous.failed_at);expect(overdue.entitled).toBe(false);
    expect(subscriptionProjection(active,previous,now).failed_at).toBeNull();
    expect(subscriptionProjection({...active,status:"unpaid"},{...previous,stripe_subscription_id:"sub_old"},now).entitled).toBe(true);
    expect(subscriptionProjection({...active,status:"paused"},null,now).entitled).toBe(false);
  });
  it("extracts legacy and new invoice subscription IDs, ignoring one-time invoices",()=>{
    const invoice=(object:unknown)=>eventTarget({type:"invoice.paid",data:{object}});
    expect(invoice({customer:"cus_a",subscription:"sub_old"})?.subscriptionId).toBe("sub_old");
    expect(invoice({customer:"cus_a",parent:{subscription_details:{subscription:{id:"sub_new"}}}})?.subscriptionId).toBe("sub_new");
    expect(invoice({customer:"cus_a"})).toBeNull();
    expect(()=>invoice({customer:"cus_a",subscription:"sub_old",parent:{subscription_details:{subscription:"sub_new"}}})).toThrow("conflicting");
  });
  it("retains both reviewed live prices but rejects unrelated and sandbox prices",()=>{
    const legacy="price_1UeLwSET0AdWrKcTRIkVKjz7",current="price_1UagPwET0AdWrKcT9xk02H4R";
    expect(reviewedPremiumPrices(true)).toEqual([legacy,current]);
    expect(reviewedPremiumPrices(true,current)).toEqual([legacy,current]);
    expect(reviewedPremiumPrices(false,"price_sandbox")).toEqual(["price_sandbox"]);
    for(const value of [null,legacy,current])expect(()=>reviewedPremiumPrices(false,value)).toThrow();
    expect(()=>reviewedPremiumPrices(true,"price_unrelated")).toThrow();
    const item=active.items.data[0];
    for(const id of [legacy,current])expect(subscriptionProjection({...active,items:{has_more:false,data:[{...item,price:{...item.price,id}}]}},null,now,reviewedPremiumPrices(true)).entitled).toBe(true);
    expect(()=>subscriptionProjection(active,null,now,reviewedPremiumPrices(true))).toThrow("price");
  });
  it("rejects cross-mode provider objects and conflicting checkout owner fields",()=>{
    const customer={object:"customer",id:"cus_a",livemode:false,metadata:{user_id:"u_a"}};
    expect(verifiedBillingCustomer(customer,"cus_a","u_a",false)).toBe(true);
    expect(verifiedBillingCustomer(customer,"cus_a","u_a",true)).toBe(false);
    expect(verifiedBillingCustomer({...customer,metadata:{user_id:"other"}},"cus_a","u_a",false)).toBe(false);
    const row={...active,object:"subscription",livemode:false};
    expect(chooseCurrentSubscription(list(row),"u_a","cus_a","sub_new",null,false).id).toBe("sub_new");
    expect(()=>chooseCurrentSubscription(list(row),"u_a","cus_a","sub_new",null,true)).toThrow("mode");
    expect(()=>eventTarget({type:"checkout.session.completed",data:{object:{mode:"subscription",subscription:"sub_a",customer:"cus_a",client_reference_id:"u_a",metadata:{user_id:"u_b"}}}})).toThrow("owner");
  });
  it("distinguishes live and sandbox secret keys",()=>{
    expect(stripeKeyMode("sk_test_example")).toBe(false);expect(stripeKeyMode("rk_live_example")).toBe(true);expect(stripeKeyMode("other")).toBeNull();
  });
});
