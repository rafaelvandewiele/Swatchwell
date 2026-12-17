import {describe,it,expect} from "vitest";
import {createHash} from "node:crypto";
import {attachContractBinding,reusableContractCheckout,buildPaidContractNotice} from "./contract-order.mjs";
const text="Frozen pre-contract information.\n";
const expected={livemode:false,user_id:"d551e4e6-17e4-4cc7-9376-75546e17a731",customer_id:"cus_fixture",recipient:"fixture@example.invalid",
  attempt:"a".repeat(64),packet_sha256:createHash("sha256").update(text).digest("hex"),revision:"2026-12-08",language:"nl",
  text,priceId:"price_fixture",delivery:"delivered"};
const session={object:"checkout.session",id:"cs_test_fixture",livemode:false,mode:"subscription",customer:expected.customer_id,
  client_reference_id:expected.user_id,metadata:{user_id:expected.user_id,terms_revision:expected.revision,contract_attempt:expected.attempt,contract_sha256:expected.packet_sha256,contract_price:expected.priceId},
  consent_collection:{terms_of_service:"required"},consent:{terms_of_service:"accepted"},status:"complete",payment_status:"paid",
  currency:"eur",amount_subtotal:299,amount_total:299,total_details:{amount_discount:0,amount_tax:0,amount_shipping:0},
  customer_details:{email:expected.recipient},created:1797079851,invoice:"in_fixture",subscription:"sub_fixture"};
const line={currency:"eur",quantity:1,amount:299,pricing:{type:"price_details",price_details:{price:expected.priceId}},
 parent:{type:"subscription_item_details",subscription_item_details:{subscription:session.subscription,proration:false}},
 period:{start:1797080043,end:1799758443}};
const invoice={object:"invoice",id:session.invoice,livemode:false,customer:expected.customer_id,
 parent:{type:"subscription_details",subscription_details:{subscription:session.subscription}},status:"paid",currency:"eur",billing_reason:"subscription_create",
 subtotal:299,total:299,amount_due:299,amount_paid:299,amount_remaining:0,status_transitions:{paid_at:1797080044},
 lines:{object:"list",has_more:false,data:[line]}};
describe("contract evidence from genuine modern Stripe object shapes",()=>{
 it("binds only a delivered frozen packet to new and reused checkout",()=>{
   const form=new URLSearchParams();
   attachContractBinding(form,expected);
   expect(form.get("metadata[contract_sha256]")).toBe(expected.packet_sha256);
   expect(form.get("subscription_data[metadata][contract_attempt]")).toBe(expected.attempt);
   const open={...session,status:"open",payment_status:"unpaid"};
   expect(reusableContractCheckout(open,expected)).toBe(true);
   expect(reusableContractCheckout(open,{...expected,delivery:"unconfirmed"})).toBe(false);
   expect(reusableContractCheckout({...open,metadata:{...open.metadata,contract_sha256:"b".repeat(64)}},expected)).toBe(false);
   expect(()=>attachContractBinding(form,{...expected,delivery:"failed"})).toThrow("contract_information_unverified");
 });
 it("renders a confirmation with original amount, actual invoice paid time, references and unchanged full packet",async()=>{
   const r=await buildPaidContractNotice(expected,session,invoice);
   expect(r?.p_kind).toBe("confirmation");expect(r?.p_session).toBe(session.id);
   expect(r?.p_recipient).toBe(expected.recipient);expect(r?.p_text).toContain("EUR 2,99");
   expect(r?.p_text).toContain(new Date(invoice.status_transitions.paid_at*1000).toISOString());
   expect(r?.p_text).toContain("in_fixture");expect(r?.p_text.endsWith(text)).toBe(true);
 });
 it("handles discounts and zero-due initial invoices without describing them as card charges",async()=>{
   for(const [discount,total,status] of [[100,199,"paid"],[299,0,"no_payment_required"]] as const){
     const s={...session,amount_total:total,payment_status:status,total_details:{...session.total_details,amount_discount:discount}};
     const i={...invoice,total,amount_due:total,amount_paid:total};
     const r=await buildPaidContractNotice(expected,s,i);
     expect(r?.p_text).toContain("EUR "+(total/100).toFixed(2).replace(".",","));
     expect(r?.p_text).toContain("EUR 2,99");
   }
 });
 it("rejects unsettled, wrong-owner, mismatched mode, changed packet, extra invoice lines and unreviewed total",async()=>{
   for(const s of [{...session,status:"open"},{...session,payment_status:"unpaid"},{...session,customer_details:{email:"other@example.invalid"}},
     {...session,livemode:true},{...session,customer:"cus_other"},{...session,consent:{terms_of_service:null}},
     {...session,metadata:{...session.metadata,contract_attempt:"b".repeat(64)}},{...session,amount_total:362},
     {...session,total_details:{...session.total_details,amount_shipping:50}}])expect(await buildPaidContractNotice(expected,s,invoice)).toBeNull();
   for(const i of [{...invoice,status:"open"},{...invoice,amount_paid:0},{...invoice,billing_reason:"subscription_cycle"},
     {...invoice,customer:"cus_other"},{...invoice,subscription:"sub_other"},{...invoice,lines:{...invoice.lines,has_more:true}},
     {...invoice,lines:{...invoice.lines,data:[line,line]}},{...invoice,lines:{...invoice.lines,data:[{...line,quantity:2}]}},
     {...invoice,status_transitions:{paid_at:session.created-1}}])expect(await buildPaidContractNotice(expected,session,i)).toBeNull();
   expect(await buildPaidContractNotice({...expected,text:"changed"},session,invoice)).toBeNull();
 });
});
