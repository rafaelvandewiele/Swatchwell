import {describe,it,expect,vi} from "vitest";
import {buildContractPacket} from "./contract-packet.mjs";
import {contractAttemptDigest} from "./contract-outbox.mjs";
import {configuredContractProfile,prepareContractCheckout,verifyReusedContractCheckout,bindPreparedContract,confirmContractOrder} from "./contract-checkout.mjs";
const now=Date.parse("2026-12-12T12:00:00Z");
const localized={en:"Fixture English",nl:"Fixture Nederlands",fr:"Fixture Français",de:"Fixture Deutsch"};
const profile={name:"Synthetic test business",legalForm:"Fixture legal form",address:"Test street, Belgium",enterpriseNumber:"0000000196",
 vatStatus:"registered",vatNumber:"BE0000000196",email:"operator@example.invalid",phone:"+32 000 00 00 00",
 effectiveDate:"2026-12-12",approvalRevision:"2026-12-08",tax:localized,paymentMethods:localized,compatibility:localized,transfers:localized,retention:localized,deviceStorage:localized};
const owner={livemode:false,user_id:"d551e4e6-17e4-4cc7-9376-75546e17a731",customer_id:"cus_fixture",priceId:"price_fixture"};
const key="swatchwell-checkout-v2-cus_fixture-first",email="fixture@example.invalid",id="b".repeat(64),lease="d551e4e6-17e4-4cc7-9376-75546e17a732";
const selection=async()=>({data:{status:"selected",attempt:await contractAttemptDigest(key)},error:null});
async function fixture(){
 const p=await buildContractPacket(profile,"nl",now);
 const expected={...owner,attempt:await contractAttemptDigest(key),packet_sha256:p.sha256,text:p.text,revision:p.revision,language:p.language,recipient:email,delivery:"delivered"};
 const session={object:"checkout.session",id:"cs_test_fixture",livemode:false,mode:"subscription",customer:owner.customer_id,client_reference_id:owner.user_id,
   metadata:{user_id:owner.user_id,terms_revision:p.revision,contract_attempt:expected.attempt,contract_sha256:p.sha256,contract_price:owner.priceId},
   consent_collection:{terms_of_service:"required"},consent:{terms_of_service:"accepted"},status:"complete",payment_status:"paid",
   currency:"eur",amount_subtotal:299,amount_total:299,total_details:{amount_discount:0,amount_tax:0,amount_shipping:0},customer_details:{email},
   created:1797079851,invoice:"in_fixture",subscription:"sub_fixture"};
 const invoice={object:"invoice",id:session.invoice,livemode:false,customer:owner.customer_id,
   parent:{type:"subscription_details",subscription_details:{subscription:session.subscription}},status:"paid",currency:"eur",billing_reason:"subscription_create",
   subtotal:299,total:299,amount_due:299,amount_paid:299,amount_remaining:0,status_transitions:{paid_at:1797080044},
   lines:{object:"list",has_more:false,data:[{currency:"eur",quantity:1,amount:299,pricing:{type:"price_details",price_details:{price:owner.priceId}},
     parent:{type:"subscription_item_details",subscription_item_details:{subscription:session.subscription,proration:false}},period:{start:1797080043,end:1799758443}}]}};
 return {expected,session,invoice};
}
describe("contract checkout orchestration",()=>{
 it("requires the explicitly verified legal profile and matching authenticated/provider email before any outbox call",async()=>{
   expect(configuredContractProfile(JSON.stringify(profile),now)).toEqual(profile);
   for(const raw of [undefined,"{}", "not json",JSON.stringify({...profile,vatStatus:"unknown"})])expect(configuredContractProfile(raw,now)).toBeNull();
   const rpc=vi.fn(),request=vi.fn();
   expect(await prepareContractCheckout({rpc},owner,key,profile,"nl",email,"other@example.invalid","test-key",request,now,lease)).toEqual({status:"unverified"});
   expect(await prepareContractCheckout({rpc},owner,key,{},"nl",email,email,"test-key",request,now,lease)).toEqual({status:"unverified"});
   expect(rpc).not.toHaveBeenCalled();expect(request).not.toHaveBeenCalled();
 });
 it("does not allow checkout on provider acceptance alone",async()=>{
   const rpc=vi.fn().mockResolvedValueOnce(await selection()).mockResolvedValueOnce({data:{status:"staged",id,delivery:"unconfirmed"},error:null})
      .mockResolvedValueOnce({data:{status:"accepted",delivery:"unconfirmed"},error:null}).mockResolvedValueOnce({data:"pending",error:null});
   const request=vi.fn();
   const result=await prepareContractCheckout({rpc},owner,key,profile,"nl",email,email,"test-key",request,now,lease);
   expect(result).toEqual({status:"awaiting_delivery"});expect(request).not.toHaveBeenCalled();
   expect(()=>bindPreparedContract(new URLSearchParams(),result)).toThrow("contract_information_unverified");
 });
 it("binds exact frozen delivered bytes and refuses mismatched DB evidence",async()=>{
   const {expected}=await fixture();
   const stage={data:{status:"staged",id,delivery:"delivered"},error:null};
   const rpc=vi.fn().mockResolvedValueOnce(await selection()).mockResolvedValueOnce(stage).mockResolvedValueOnce({data:expected,error:null});
   const result=await prepareContractCheckout({rpc},owner,key,profile,"nl",email,email,"test-key",vi.fn(),now,lease);
   expect(result.status).toBe("ready");
   expect(rpc.mock.calls[1][1]).toMatchObject({p_packet_sha256:expected.packet_sha256,p_text:expected.text,p_recipient:email});
   const form=new URLSearchParams();bindPreparedContract(form,result);expect(form.get("metadata[contract_sha256]")).toBe(expected.packet_sha256);
   const bad=vi.fn().mockResolvedValueOnce(await selection()).mockResolvedValueOnce(stage).mockResolvedValueOnce({data:{...expected,text:"changed"},error:null});
   expect(await prepareContractCheckout({rpc:bad},owner,key,profile,"nl",email,email,"test-key",vi.fn(),now,lease)).toEqual({status:"unverified"});
 });
 it("stops changed or exhausted attempts without minting a new Stripe key or sending a second message",async()=>{
   const request=vi.fn();
   const changed=vi.fn().mockResolvedValueOnce(await selection()).mockResolvedValueOnce({data:{status:"conflict"},error:null});
   expect(await prepareContractCheckout({rpc:changed},owner,key,profile,"nl",email,email,"test-key",request,now,lease)).toEqual({status:"recovery_required"});
   const exhausted=vi.fn().mockResolvedValueOnce(await selection()).mockResolvedValueOnce({data:{status:"staged",id,delivery:"unconfirmed"},error:null})
     .mockResolvedValueOnce({data:{status:"pending"},error:null}).mockResolvedValueOnce({data:"exhausted",error:null});
   expect(await prepareContractCheckout({rpc:exhausted},owner,key,profile,"nl",email,email,"test-key",request,now,lease)).toEqual({status:"recovery_required"});
   const refused=vi.fn().mockResolvedValue({data:{status:"recovery_required"},error:null});
   expect(await prepareContractCheckout({rpc:refused},owner,key,profile,"nl",email,email,"test-key",request,now,lease)).toEqual({status:"recovery_required"});
   expect(refused.mock.calls.map(x=>x[0])).toEqual(["select_contract_checkout_attempt","request_contract_checkout_recovery"]);
   expect(changed.mock.calls.at(-1)?.[0]).toBe("request_contract_checkout_recovery");
   expect(exhausted.mock.calls.at(-1)?.[0]).toBe("request_contract_checkout_recovery");expect(request).not.toHaveBeenCalled();
 });
 it("requires the same delivered notice on reuse",async()=>{
   const {expected,session}=await fixture(),rpc=vi.fn().mockResolvedValue({data:expected,error:null});
   expect(await verifyReusedContractCheckout({rpc},owner,{...session,status:"open",payment_status:"unpaid"},email)).toBe(true);
   expect(await verifyReusedContractCheckout({rpc},owner,{...session,status:"open",payment_status:"unpaid"},"other@example.invalid")).toBe(false);
 });
 it("stages only an eligible verified paid invoice, skips historical sessions and never mutates entitlement",async()=>{
   const {expected,session,invoice}=await fixture(),request=vi.fn();
   const rpc=vi.fn().mockResolvedValueOnce({data:expected,error:null})
     .mockResolvedValueOnce({data:{status:"staged",id,delivery:"delivered"},error:null});
   expect(await confirmContractOrder({rpc},owner,session,invoice,"test-key",request)).toEqual({status:"delivered"});
   expect(rpc.mock.calls.map(x=>x[0])).toEqual(["read_contract_packet","stage_contract_notice"]);
   expect(rpc.mock.calls[1][1]).toMatchObject({p_kind:"confirmation",p_session:session.id,p_packet_sha256:expected.packet_sha256,p_recipient:email});
   const wrong=vi.fn().mockResolvedValue({data:expected,error:null});
   expect(await confirmContractOrder({rpc:wrong},owner,session,{...invoice,status:"open"},"test-key",request)).toEqual({status:"incident"});
   expect(wrong).toHaveBeenCalledTimes(1);expect(request).not.toHaveBeenCalled();
   expect(await confirmContractOrder({rpc:wrong},owner,{...session,metadata:{}},invoice,"test-key",request)).toEqual({status:"legacy"});
   const noKey=vi.fn().mockResolvedValueOnce({data:expected,error:null}).mockResolvedValueOnce({data:{status:"staged",id,delivery:"unconfirmed"},error:null});
   expect(await confirmContractOrder({rpc:noKey},owner,session,invoice,undefined,request)).toEqual({status:"pending"});
   expect(noKey.mock.calls.map(x=>x[0])).toEqual(["read_contract_packet","stage_contract_notice"]);
 });
});
