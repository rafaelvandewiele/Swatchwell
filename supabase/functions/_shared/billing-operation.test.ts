import {describe,it,expect,vi} from "vitest";
import {acquireBillingOperation,type BillingRpc} from "./billing-operation";
const id="00000000-0000-4000-8000-000000000001",token="00000000-0000-4000-8000-000000000002";
const claimed=(value:unknown="acquired")=>({data:value,error:null});
describe("billing operation lease adapter",()=>{
  it("uses the exact account, confirmation hash and lease token for claim/release",async()=>{
    const rpc=vi.fn<BillingRpc>().mockResolvedValueOnce(claimed()).mockResolvedValueOnce(claimed(true));
    const lease=await acquireBillingOperation(rpc,id,"deletion","a".repeat(64),token);
    if(!lease.ok)throw Error("claim failed");
    expect(await lease.finish()).toBe(true);
    expect(await lease.finish()).toBe(false);
    expect(rpc.mock.calls).toEqual([
      ["claim_billing_operation",{p_user_id:id,p_kind:"deletion",p_lease_id:token,p_confirmation_hash:"a".repeat(64)}],
      ["release_billing_operation",{p_user_id:id,p_lease_id:token}]
    ]);
  });
  it("retains a lease when a provider mutation has an unknown outcome",async()=>{
    const rpc=vi.fn<BillingRpc>().mockResolvedValueOnce(claimed()).mockResolvedValueOnce(claimed(true));
    const lease=await acquireBillingOperation(rpc,id,"checkout",null,token);
    if(!lease.ok)throw Error("claim failed");
    lease.hold();expect(await lease.finish()).toBe(false);expect(rpc).toHaveBeenCalledTimes(1);
    lease.settled();expect(await lease.finish()).toBe(true);expect(rpc).toHaveBeenCalledTimes(2);
  });
  it("fails closed on every unexpected RPC response or transport error",async()=>{
    for(const result of ["busy","deletion_pending","missing_account","invalid_confirmation","unexpected",null,{acquired:true}]){
      const rpc=vi.fn<BillingRpc>().mockResolvedValue(claimed(result));
      expect(await acquireBillingOperation(rpc,id,"checkout",null,token)).toEqual({ok:false,reason:typeof result==="string"&&["busy","deletion_pending","missing_account","invalid_confirmation"].includes(result)?result:"unavailable"});
      expect(rpc).toHaveBeenCalledTimes(1);
    }
    const error=vi.fn<BillingRpc>().mockRejectedValue(new Error("network"));
    expect(await acquireBillingOperation(error,id,"checkout")).toEqual({ok:false,reason:"unavailable"});
  });
  it("does not claim a release succeeded after a transport failure",async()=>{
    const rpc=vi.fn<BillingRpc>().mockResolvedValueOnce(claimed()).mockRejectedValueOnce(new Error("network"));
    const lease=await acquireBillingOperation(rpc,id,"checkout");
    if(!lease.ok)throw Error("claim failed");
    expect(await lease.finish()).toBe(false);
  });
});
