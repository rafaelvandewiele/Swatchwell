import {describe,it,expect} from "vitest";
import {verifiedCheckoutRows,verifiedSubscriptionRows,completedCheckoutSubscriptionsExist} from "./stripe-owned-history";
const owner={userId:"user-a",customerId:"cus_a",livemode:false};
const session={object:"checkout.session",id:"cs_test_a",customer:"cus_a",livemode:false,metadata:{user_id:"user-a"},client_reference_id:"user-a",mode:"subscription",status:"open",created:1790000000};
const subscription={object:"subscription",id:"sub_a",customer:"cus_a",livemode:false,metadata:{user_id:"user-a"},status:"active"};
const list=(data:unknown[],has_more=false)=>({object:"list",data,has_more});
describe("verified Stripe-owned history",()=>{
  it("accepts only complete lists with exact customer and mode",()=>{
    expect(verifiedCheckoutRows(list([session]),owner)).toEqual([session]);
    expect(verifiedSubscriptionRows(list([subscription]),owner)).toEqual([subscription]);
    expect(verifiedCheckoutRows(list([{...session,metadata:{},client_reference_id:null}]),owner)).toHaveLength(1);
    for(const invalid of [{...session,livemode:true},{...session,customer:"cus_b"},{...session,metadata:{user_id:"user-b"}},{...session,client_reference_id:"user-b"},{...session,mode:"payment"},{...session,object:"subscription"},{...session,created:NaN}]){
      expect(verifiedCheckoutRows(list([invalid]),owner)).toBeNull();
    }
    for(const invalid of [{...subscription,livemode:true},{...subscription,customer:"cus_b"},{...subscription,metadata:{}},{...subscription,metadata:{user_id:"user-b"}},{...subscription,status:"unknown"}]){
      expect(verifiedSubscriptionRows(list([invalid]),owner)).toBeNull();
    }
  });
  it("rejects partial, duplicate or structurally unverified results",()=>{
    for(const bad of [null,{data:[],has_more:false},list([],true),list([session,session]),list([null])])expect(verifiedCheckoutRows(bad,owner)).toBeNull();
    expect(verifiedSubscriptionRows(list([subscription,subscription]),owner)).toBeNull();
  });
  it("verifies every completed checkout's subscription, not just the newest",()=>{
    const first={...session,status:"complete",subscription:"sub_a"};
    const second={...first,id:"cs_test_b",subscription:"sub_b"};
    expect(completedCheckoutSubscriptionsExist([first,second],[subscription])).toBe(false);
    expect(completedCheckoutSubscriptionsExist([first,second],[subscription,{...subscription,id:"sub_b",status:"canceled"}])).toBe(true);
    expect(completedCheckoutSubscriptionsExist([{...first,subscription:null}],[subscription])).toBe(false);
    expect(completedCheckoutSubscriptionsExist([session],[subscription])).toBe(true);
  });
});
