import {describe,it,expect,vi} from "vitest";
import {contractAttemptDigest,dispatchContractNotice} from "./contract-outbox.mjs";
const id="a".repeat(64),recipient="fixture@example.invalid",claim="2026-12-12T12:00:00.123456Z",provider="ep2W4y-7pn8o21-YPpLY9PR5Jy9-x7GYQ";
const body=JSON.stringify({from:{email:"no-reply@swatchwell.app",name:"Swatchwell"},to:{email:recipient},subject:"Fixture",text:"Exact immutable text\n"});
const lease={data:{status:"claimed",recipient,claim,body},error:null};
describe("contract outbox dispatch",()=>{
 it("binds a deterministic checkout attempt without accepting arbitrary keys",async()=>{
   const a=await contractAttemptDigest("swatchwell-checkout-v2-cus_fixture-first");
   expect(a).toMatch(/^[a-f0-9]{64}$/);
   expect(a).toBe(await contractAttemptDigest("swatchwell-checkout-v2-cus_fixture-first"));
   expect(a).not.toBe(await contractAttemptDigest("swatchwell-checkout-v2-cus_fixture-cs_test_previous"));
   await expect(contractAttemptDigest("arbitrary")).rejects.toThrow("invalid_checkout_attempt");
 });
 it("sends the exact frozen bytes once with a deterministic idempotency key and lease",async()=>{
   const rpc=vi.fn().mockResolvedValueOnce(lease).mockResolvedValueOnce({data:true,error:null});
   const request=vi.fn(async()=>Response.json({success:true,message:"Email sent",emailId:provider}));
   expect(await dispatchContractNotice({rpc},id,"fixture-sender-token",request)).toBe("accepted");
   expect(request).toHaveBeenCalledWith("https://api.sender.net/v2/message/send",expect.objectContaining({body,method:"POST",redirect:"error",headers:expect.objectContaining({"Idempotency-Key":"swatchwell-contract-"+id})}));
   expect(rpc.mock.calls[1]).toEqual(["finish_contract_notice",{p_id:id,p_claim:claim,p_provider_id:provider}]);
 });
 it("does not resend an accepted, delivered, failed, malformed or busy message",async()=>{
   for(const [data,expected] of [
     [{status:"accepted",delivery:"delivered"},"delivered"],[{status:"accepted",delivery:"failed"},"failed"],
     [{status:"accepted",delivery:"unconfirmed"},"accepted"],[{status:"pending"},"pending"],
     [{...lease.data,body:JSON.stringify({...JSON.parse(body),to:{email:"other@example.invalid"}})},"pending"],
     [{...lease.data,body:JSON.stringify({...JSON.parse(body),bcc:["other@example.invalid"]})},"pending"],
     [{...lease.data,body:JSON.stringify({...JSON.parse(body),from:{email:"other@example.invalid",name:"Other"}})},"pending"]
   ] as const){
     const rpc=vi.fn().mockResolvedValue({data,error:null}),request=vi.fn();
     expect(await dispatchContractNotice({rpc},id,"fixture-sender-token",request)).toBe(expected);expect(request).not.toHaveBeenCalled();
   }
 });
 it("leaves uncertain outcomes pending, rather than fabricating proof of delivery",async()=>{
   for(const [response,finish] of [
     [()=>new Response(null,{status:429}),{data:true,error:null}],
     [()=>Response.json({id:"not-a-provider-id"}),{data:true,error:null}],
     [()=>Response.json({success:true,message:"Email sent",emailId:provider}),{data:false,error:null}]
   ] as const){
     const rpc=vi.fn().mockResolvedValueOnce(lease).mockResolvedValueOnce(finish);
     expect(await dispatchContractNotice({rpc},id,"fixture-sender-token",vi.fn(async()=>response()))).toBe("pending");
   }
   const rpc=vi.fn().mockResolvedValue(lease);
   expect(await dispatchContractNotice({rpc},id,"fixture-sender-token",vi.fn(async()=>{throw Error("offline")}))).toBe("pending");
 });
});
