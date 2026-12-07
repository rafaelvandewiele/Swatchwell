import { describe, expect, it, vi } from "vitest";
import { cleanupStripeAccount } from "./account-billing-cleanup";

const input = { accountId: "account-a", customerId: "cus_a", subscriptionId: "sub_a", stripeKey: "sk_test_fixture" };
const sub = { object:"subscription",livemode:false,id:"sub_a",customer:"cus_a",metadata:{user_id:"account-a"} };
const customer = { object:"customer",livemode:false,id:"cus_a",metadata:{user_id:"account-a"} };
const deleted = { object:"customer",id:"cus_a",deleted:true };
const reply = (data: unknown, status=200) => new Response(JSON.stringify(data), {status});
const fake = (...responses: Response[]) => {
  const request = vi.fn<typeof fetch>();
  for (const response of responses) request.mockResolvedValueOnce(response);
  return request;
};

describe("account billing cleanup", () => {
  it("verifies the subscription and customer, then deletes only the owned customer", async () => {
    const request = fake(reply(sub), reply(customer), reply(deleted));
    await expect(cleanupStripeAccount(input,request)).resolves.toBeUndefined();
    expect(request.mock.calls.map(([url,options])=>[url,options?.method])).toEqual([
      ["https://api.stripe.com/v1/subscriptions/sub_a","GET"],
      ["https://api.stripe.com/v1/customers/cus_a","GET"],
      ["https://api.stripe.com/v1/customers/cus_a","DELETE"],
    ]);
  });
  it("refuses a mismatched subscription or customer", async () => {
    const a=fake(reply({...sub,customer:"cus_b"}));
    await expect(cleanupStripeAccount(input,a)).rejects.toThrow("mismatch");
    expect(a).toHaveBeenCalledTimes(1);
    const b=fake(reply(sub),reply({...customer,metadata:{user_id:"account-b"}}));
    await expect(cleanupStripeAccount(input,b)).rejects.toThrow("mismatch");
    expect(b).toHaveBeenCalledTimes(2);
  });
  it("rejects a provider mode or account mismatch before any destructive call",async()=>{
    for(const invalid of [{...sub,livemode:true},{...sub,metadata:{user_id:"other"}},{...sub,object:"customer"}]){
      const request=fake(reply(invalid));
      await expect(cleanupStripeAccount(input,request)).rejects.toThrow("verify subscription");
      expect(request).toHaveBeenCalledTimes(1);
    }
    const request=fake(reply(sub),reply({...customer,livemode:true}));
    await expect(cleanupStripeAccount(input,request)).rejects.toThrow("mode mismatch");
    expect(request).toHaveBeenCalledTimes(2);
  });
  it("supports customer-only accounts and already deleted customer tombstones", async () => {
    const request=fake(reply(deleted));
    await expect(cleanupStripeAccount({...input,subscriptionId:null},request)).resolves.toBeUndefined();
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("fails closed when the provider cannot establish identity or deletion", async () => {
    const missing=fake(reply({error:{code:"resource_missing"}},404));
    await expect(cleanupStripeAccount({...input,customerId:null},missing)).rejects.toThrow("Cannot verify");
    const failed=fake(reply(sub),reply(customer),reply({error:{}},500));
    await expect(cleanupStripeAccount(input,failed)).rejects.toThrow("Could not delete");
    const malformed=fake(reply(sub),reply(customer),reply({id:"cus_b",deleted:true}));
    await expect(cleanupStripeAccount(input,malformed)).rejects.toThrow("Could not delete");
  });
  it("recovers a concurrent deletion only after retrieving a matching tombstone", async () => {
    const request=fake(reply(sub),reply(customer),reply({error:{code:"resource_missing"}},404),reply(deleted));
    await expect(cleanupStripeAccount(input,request)).resolves.toBeUndefined();
  });
});
