import { describe, expect, it, vi } from "vitest";
import { cleanupStripeAccount } from "./account-billing-cleanup";

const input = { accountId:"account-a",customerId:"cus_a",subscriptionId:"sub_a",stripeKey:"sk_test_fixture" };
const sub = { object:"subscription",livemode:false,id:"sub_a",customer:"cus_a",metadata:{user_id:"account-a"},status:"active" };
const customer = { object:"customer",livemode:false,id:"cus_a",metadata:{user_id:"account-a"} };
const deleted = { object:"customer",id:"cus_a",deleted:true };
const session={object:"checkout.session",id:"cs_test_a",customer:"cus_a",livemode:false,metadata:{user_id:"account-a"},client_reference_id:"account-a",mode:"subscription",status:"open",created:1790000000};
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status});
const list=(data:unknown[],has_more=false)=>reply({object:"list",data,has_more});
const history=()=>list([{...session,status:"complete",subscription:"sub_a"}]);
const subs=()=>list([sub]);
const fake=(...responses:Response[])=>{
  const request=vi.fn<typeof fetch>();
  for(const response of responses)request.mockResolvedValueOnce(response);
  return request;
};
const mutations=(request:ReturnType<typeof fake>)=>request.mock.calls.filter(([,init])=>init?.method!=="GET").map(([url,init])=>[url,init?.method]);
describe("account billing cleanup",()=>{
  it("verifies the customer and complete billing history before deleting only the owned customer",async()=>{
    const request=fake(reply(sub),reply(customer),history(),subs(),reply(deleted));
    await expect(cleanupStripeAccount(input,request)).resolves.toBeUndefined();
    expect(mutations(request)).toEqual([["https://api.stripe.com/v1/customers/cus_a","DELETE"]]);
    expect(request.mock.calls.map(([url])=>url)).toEqual([
      "https://api.stripe.com/v1/subscriptions/sub_a","https://api.stripe.com/v1/customers/cus_a",
      "https://api.stripe.com/v1/checkout/sessions?customer=cus_a&limit=100",
      "https://api.stripe.com/v1/subscriptions?customer=cus_a&status=all&limit=100",
      "https://api.stripe.com/v1/customers/cus_a"
    ]);
  });
  it("expires all verified open checkout links before customer deletion",async()=>{
    const legacy={...session,id:"cs_test_b",client_reference_id:null,metadata:{}};
    const request=fake(reply(sub),reply(customer),list([session,legacy]),subs(),
      reply({...session,status:"expired"}),reply({...legacy,status:"expired"}),
      list([{...session,status:"expired"},{...legacy,status:"expired"}]),subs(),reply(deleted));
    await expect(cleanupStripeAccount(input,request)).resolves.toBeUndefined();
    expect(mutations(request)).toEqual([
      ["https://api.stripe.com/v1/checkout/sessions/cs_test_a/expire","POST"],
      ["https://api.stripe.com/v1/checkout/sessions/cs_test_b/expire","POST"],
      ["https://api.stripe.com/v1/customers/cus_a","DELETE"]
    ]);
  });
  it("never deletes the customer when expiration races with completion or remains unverified",async()=>{
    for(const result of [reply({error:{}},400),reply({...session,status:"complete",subscription:"sub_a"}),reply({...session,id:"cs_test_foreign",status:"expired"})]){
      const request=fake(reply(sub),reply(customer),list([session]),subs(),result);
      await expect(cleanupStripeAccount(input,request)).rejects.toThrow("Could not expire checkout");
      expect(mutations(request)).toEqual([["https://api.stripe.com/v1/checkout/sessions/cs_test_a/expire","POST"]]);
    }
    const stillOpen=fake(reply(sub),reply(customer),list([session]),subs(),reply({...session,status:"expired"}),list([session]),subs());
    await expect(cleanupStripeAccount(input,stillOpen)).rejects.toThrow("Checkout remains open");
    expect(mutations(stillOpen)).toHaveLength(1);
    const completed=fake(reply(sub),reply(customer),list([session]),subs(),reply({...session,status:"expired"}),list([{...session,status:"complete",subscription:"sub_new"}]),subs());
    await expect(cleanupStripeAccount(input,completed)).rejects.toThrow("Checkout remains open or unverified");
    expect(mutations(completed)).toHaveLength(1);
  });
  it("refuses mismatched, partial or ambiguous provider histories before a mutation",async()=>{
    for(const result of [list([],true),list([{...session,customer:"cus_b"}]),list([{...session,metadata:{user_id:"account-b"}}]),list([session,session])]){
      const request=fake(reply(sub),reply(customer),result);
      await expect(cleanupStripeAccount(input,request)).rejects.toThrow("Could not verify checkout history");
      expect(mutations(request)).toEqual([]);
    }
    for(const result of [list([],true),list([{...sub,metadata:{user_id:"other"}}]),list([{...sub,livemode:true}])]){
      const request=fake(reply(sub),reply(customer),history(),result);
      await expect(cleanupStripeAccount(input,request)).rejects.toThrow("Could not verify subscriptions");
      expect(mutations(request)).toEqual([]);
    }
    const missing=fake(reply(sub),reply(customer),history(),list([]));
    await expect(cleanupStripeAccount(input,missing)).rejects.toThrow("Could not verify completed subscriptions");
    expect(mutations(missing)).toEqual([]);
  });
  it("refuses a mismatched subscription or customer",async()=>{
    const a=fake(reply({...sub,customer:"cus_b"}));
    await expect(cleanupStripeAccount(input,a)).rejects.toThrow("mismatch");
    expect(a).toHaveBeenCalledTimes(1);
    const b=fake(reply(sub),reply({...customer,metadata:{user_id:"account-b"}}));
    await expect(cleanupStripeAccount(input,b)).rejects.toThrow("mismatch");
    expect(b).toHaveBeenCalledTimes(2);
  });
  it("rejects provider mode or account mismatches before any destructive call",async()=>{
    for(const invalid of [{...sub,livemode:true},{...sub,metadata:{user_id:"other"}},{...sub,object:"customer"}]){
      const request=fake(reply(invalid));
      await expect(cleanupStripeAccount(input,request)).rejects.toThrow("verify subscription");
      expect(request).toHaveBeenCalledTimes(1);
    }
    const request=fake(reply(sub),reply({...customer,livemode:true}));
    await expect(cleanupStripeAccount(input,request)).rejects.toThrow("mode mismatch");
    expect(request).toHaveBeenCalledTimes(2);
  });
  it("supports customer-only accounts and already deleted customer tombstones",async()=>{
    const request=fake(reply(deleted));
    await expect(cleanupStripeAccount({...input,subscriptionId:null},request)).resolves.toBeUndefined();
    expect(request).toHaveBeenCalledTimes(1);
    const unused=fake(reply(customer),list([]),list([]),reply(deleted));
    await expect(cleanupStripeAccount({...input,subscriptionId:null},unused)).resolves.toBeUndefined();
    expect(mutations(unused)).toHaveLength(1);
  });
  it("fails closed when the provider cannot establish identity or deletion",async()=>{
    const missing=fake(reply({error:{code:"resource_missing"}},404));
    await expect(cleanupStripeAccount({...input,customerId:null},missing)).rejects.toThrow("Cannot verify");
    const failed=fake(reply(sub),reply(customer),history(),subs(),reply({error:{}},500));
    await expect(cleanupStripeAccount(input,failed)).rejects.toThrow("Could not delete");
    const malformed=fake(reply(sub),reply(customer),history(),subs(),reply({id:"cus_b",deleted:true}));
    await expect(cleanupStripeAccount(input,malformed)).rejects.toThrow("Could not delete");
  });
  it("recovers a concurrent deletion only after retrieving a matching tombstone",async()=>{
    const request=fake(reply(sub),reply(customer),history(),subs(),reply({error:{code:"resource_missing"}},404),reply(deleted));
    await expect(cleanupStripeAccount(input,request)).resolves.toBeUndefined();
  });
});
