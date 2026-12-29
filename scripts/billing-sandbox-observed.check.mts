import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initialInvoicePaymentState} from '../supabase/functions/_shared/initial-payment.mjs';
import {subscriptionProjection,chooseCurrentSubscription,eventTarget} from '../supabase/functions/_shared/billing-reconcile.mjs';

// Selected fields from a genuine Swatchwell sandbox Checkout and its linked
// invoice/subscription events on 12 December 2026, retrieved 13 December.
// Customer, subscription, invoice and session IDs are consistently replaced.
// No raw events, personal data, credentials, or payment tokens are retained.
const customer='cus_sandbox_fixture',subscriptionId='sub_sandbox_fixture',invoiceId='in_sandbox_fixture';
const priceId='price_1UlnuQRP10imEa2zyObrBErn';
const invoice={object:'invoice',livemode:false,currency:'eur',collection_method:'charge_automatically',billing_reason:'subscription_create',status:'paid',amount_due:299,amount_paid:299,amount_remaining:0,subtotal:299,total:299,status_transitions:{finalized_at:1797080043,marked_uncollectible_at:null,paid_at:1797080044,voided_at:null},id:invoiceId,customer,parent:{type:'subscription_details',subscription_details:{subscription:subscriptionId}}};
const active={object:'subscription',livemode:false,created:1797080043,status:'active',cancel_at_period_end:false,cancel_at:null,id:subscriptionId,customer,latest_invoice:invoiceId,metadata:{},items:{object:'list',has_more:false,data:[{quantity:1,current_period_start:1797080043,current_period_end:1799758443,price:{object:'price',id:priceId,livemode:false,currency:'eur',unit_amount:299,type:'recurring',billing_scheme:'per_unit',recurring:{interval:'month',interval_count:1,meter:null,trial_period_days:null,usage_type:'licensed'},custom_unit_amount:null,transform_quantity:null}}]}};
const flexible={...active,cancel_at:1799758443};
const scheduled={...flexible,cancel_at_period_end:true};
const canceled={...active,status:'canceled'};
const checkout={object:'checkout.session',livemode:false,mode:'subscription',currency:'eur',status:'complete',payment_status:'paid',amount_subtotal:299,amount_total:299,consent:{promotions:null,terms_of_service:'accepted'},consent_collection:{payment_method_reuse_agreement:null,promotions:'none',terms_of_service:'required'},id:'cs_test_fixture',customer,subscription:subscriptionId,invoice:invoiceId,client_reference_id:null,metadata:{purpose:'historical sandbox fixture only'}};
const user='11111111-2222-4333-8444-555555555555';
const prior={stripe_subscription_id:subscriptionId,status:'active',failed_at:null,last_dunning_email_at:null};
const project=(row:typeof active,at:number)=>subscriptionProjection(row,prior,at*1000,[priceId]);

test('genuine settled invoice fields satisfy the current initial-payment guard',()=>{
 assert.equal(initialInvoicePaymentState(invoice,active,false),'paid');
 assert.equal(initialInvoicePaymentState({...invoice,amount_paid:298},active,false),'unverified');
 assert.equal(initialInvoicePaymentState(invoice,active,true),'unverified');
});
test('genuine modern item period maps to active paid access',()=>{
 const p=project(active,1797080046);
 assert.equal(p.status,'active');assert.equal(p.entitled,true);assert.equal(p.cancel_at_period_end,false);
 assert.equal(p.current_period_start,new Date(1797080043*1000).toISOString());
 assert.equal(p.current_period_end,new Date(1799758443*1000).toISOString());
});
test('both genuine period-end cancellation representations retain the paid period',()=>{
 for(const row of [flexible,scheduled]){
  const p=project(row,1797080290);assert.equal(p.cancel_at_period_end,true);assert.equal(p.entitled,true);assert.equal(p.status,'active');
 }
});
test('genuine canceled subscription no longer projects Premium',()=>{
 const p=project(canceled,1797084432);assert.equal(p.status,'canceled');assert.equal(p.entitled,false);
});
test('historical subscription without account metadata cannot establish a new owner',()=>{
 const list={object:'list',has_more:false,data:[active]};
 assert.throws(()=>chooseCurrentSubscription(list,user,customer,subscriptionId,null,false),/subscription_owner_mismatch/);
 assert.equal(chooseCurrentSubscription(list,user,customer,subscriptionId,subscriptionId,false).id,subscriptionId);
 assert.throws(()=>chooseCurrentSubscription(list,user,customer,subscriptionId,subscriptionId,true),/subscription_mode_mismatch/);
});
test('genuine Checkout and invoice references agree, but historical Checkout lacks new contract ownership tags',()=>{
 const expected={customerId:customer,subscriptionId,checkoutAccount:null};
 assert.deepEqual(eventTarget({type:'checkout.session.completed',data:{object:checkout}}),expected);
 assert.deepEqual(eventTarget({type:'invoice.paid',data:{object:invoice}}),expected);
 assert.equal(checkout.invoice,invoice.id);assert.equal(checkout.consent.terms_of_service,'accepted');
 assert.equal(Object.hasOwn(checkout.metadata,'contract_attempt'),false);assert.equal(Object.hasOwn(checkout.metadata,'user_id'),false);
});
