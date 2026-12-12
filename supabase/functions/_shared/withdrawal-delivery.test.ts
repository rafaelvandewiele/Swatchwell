import {describe,it,expect,vi} from "vitest";
import {createHmac} from "node:crypto";
import {createWithdrawalDeliveryHandler,verifyWithdrawalDelivery,withdrawalDeliveryArgs} from "./withdrawal-delivery.mjs";
const now=1797081600000,stamp=String(now/1000),id="msg_fixture",key=Buffer.alloc(32,7),secret="whsec_"+key.toString("base64");
const payload={type:"email.delivered",data:{email_id:"01a26a63-a087-7b92-a894-9385e4a775ba",to:["fixture@example.invalid"],from:"Swatchwell <swatchwell@veyca.dev>",subject:"Swatchwell — withdrawal acknowledgement",html:"must not be retained"}};
const raw=JSON.stringify(payload);
function signed(body=raw,timestamp=stamp,signature?:string){
  const sig=signature??"v1,"+createHmac("sha256",key).update(id+"."+timestamp+"."+body).digest("base64");
  return new Request("https://fixture.invalid/webhook",{method:"POST",headers:{"svix-id":id,"svix-timestamp":timestamp,"svix-signature":sig},body});
}
describe("withdrawal delivery signature and minimisation",()=>{
 it("verifies the raw body and accepts a valid rotating signature",async()=>{
   const sig=createHmac("sha256",key).update(id+"."+stamp+"."+raw).digest("base64");
   expect(await verifyWithdrawalDelivery(signed(raw,stamp,"v1,"+Buffer.alloc(32).toString("base64")+" v1,"+sig),secret,now)).toEqual({payload});
 });
 it("rejects tampering, wrong key, expired and future attempts, oversized body",async()=>{
   const sig="v1,"+createHmac("sha256",key).update(id+"."+stamp+"."+raw).digest("base64");
   expect(await verifyWithdrawalDelivery(signed(raw+" ",stamp,sig),secret,now)).toBeNull();
   expect(await verifyWithdrawalDelivery(signed(),"whsec_"+Buffer.alloc(32,8).toString("base64"),now)).toBeNull();
   for(const shift of [-301,301])expect(await verifyWithdrawalDelivery(signed(raw,String(Number(stamp)+shift)),secret,now)).toBeNull();
   expect(await verifyWithdrawalDelivery(signed("x".repeat(65537)),secret,now)).toBeNull();
 });
 it("uses only the receipt correlation fields and excludes unrelated events and senders",()=>{
   expect(withdrawalDeliveryArgs(payload)).toEqual({p_provider_id:payload.data.email_id,p_email:"fixture@example.invalid",p_sender:"swatchwell@veyca.dev",p_subject:payload.data.subject,p_event:"email.delivered"});
   for(const p of [{...payload,type:"email.received"},{...payload,data:{...payload.data,from:"Another <other@example.invalid>"}},{...payload,data:{...payload.data,to:["a@example.invalid","b@example.invalid"]}},{...payload,data:{...payload.data,email_id:"bad"}}])expect(withdrawalDeliveryArgs(p)).toBeNull();
 });
 it("never invokes a privileged client for invalid signatures or unrelated email",async()=>{
   const rpc=vi.fn(),create=vi.fn(()=>({rpc})),handler=createWithdrawalDeliveryHandler(create,()=>secret,()=>now);
   expect((await handler(signed(raw,stamp,"v1,invalid"))).status).toBe(401);
   expect((await handler(signed(JSON.stringify({...payload,type:"email.received"})))).status).toBe(200);
   expect(create).not.toHaveBeenCalled();expect(rpc).not.toHaveBeenCalled();
 });
 it("routes only valid signed contract delivery events to the separate contract ledger",async()=>{
   const rpc=vi.fn().mockResolvedValueOnce({data:"retry",error:null}).mockResolvedValueOnce({data:"recorded",error:null});
   const handler=createWithdrawalDeliveryHandler(()=>({rpc}),()=>secret,()=>now);
   const contract={...payload,data:{...payload.data,subject:"Swatchwell Premium — contractbevestiging"}};
   expect((await handler(signed(JSON.stringify(contract),stamp,"v1,invalid"))).status).toBe(401);
   expect(rpc).not.toHaveBeenCalled();
   expect((await handler(signed(JSON.stringify(contract)))).status).toBe(503);
   expect((await handler(signed(JSON.stringify(contract)))).status).toBe(200);
   expect(rpc.mock.calls[0]).toEqual(["record_contract_delivery",withdrawalDeliveryArgs(contract)]);
 });
 it("fails closed on missing configuration, retry races and database failures",async()=>{
   const rpc=vi.fn().mockResolvedValueOnce({data:"retry",error:null}).mockResolvedValueOnce({data:"recorded",error:null}).mockResolvedValueOnce({data:"ignored",error:null}).mockResolvedValueOnce({data:"recorded",error:{}}).mockRejectedValueOnce(Error("offline"));
   const handler=createWithdrawalDeliveryHandler(()=>({rpc}),()=>secret,()=>now);
   expect((await createWithdrawalDeliveryHandler(()=>({rpc}),()=>undefined,()=>now)(signed())).status).toBe(503);
   for(const status of [503,200,200,503,503])expect((await handler(signed())).status).toBe(status);
   expect(rpc.mock.calls[0]).toEqual(["record_withdrawal_delivery",withdrawalDeliveryArgs(payload)]);
 });
});
