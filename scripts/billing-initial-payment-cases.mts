import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {initialInvoicePaymentState} from '../supabase/functions/_shared/initial-payment.mjs';
import {reconcileBilling} from '../supabase/functions/_shared/billing-sync.mjs';
import {eventTarget} from '../supabase/functions/_shared/billing-reconcile.mjs';
import {verifyStripeSignature} from '../supabase/functions/_shared/stripe-signature.ts';

// Real billing modules, synthetic Stripe objects and controlled RPC responses.
// This does not contact Stripe, send email, mutate Supabase or prove live delivery.
export function registerInitialPaymentTests(test:(name:string,run:()=>void|Promise<void>)=>unknown){
 const user='11111111-2222-4333-8444-555555555555',customerId='cus_fixture',subscriptionId='sub_fixture',priceId='price_fixture';
 const customer={object:'customer',id:customerId,livemode:false,metadata:{user_id:user}};
 const subscription={object:'subscription',id:subscriptionId,customer:customerId,livemode:false,metadata:{user_id:user},created:1797000000,status:'active',latest_invoice:'in_fixture',cancel_at_period_end:false,items:{object:'list',has_more:false,data:[{quantity:1,price:{object:'price',livemode:false,id:priceId,currency:'eur',unit_amount:299,type:'recurring',billing_scheme:'per_unit',recurring:{interval:'month',interval_count:1,usage_type:'licensed'}},current_period_start:1797000000,current_period_end:1799678400}]}};
 const invoice={object:'invoice',id:'in_fixture',customer:customerId,livemode:false,currency:'eur',collection_method:'charge_automatically',billing_reason:'subscription_create',parent:{type:'subscription_details',subscription_details:{subscription:subscriptionId}},status:'paid',amount_due:299,amount_paid:299,amount_remaining:0,status_transitions:{paid_at:1797000001}};
 const previous={stripe_subscription_id:'sub_old',status:'canceled',updated_at:'2026-12-10T00:00:00.123456Z'};
 const old={...subscription,id:'sub_old',status:'canceled',created:1796999999};
 const provider='https://api.stripe.com/v1/';
 const expectedCalls=[provider+'customers/'+customerId,provider+'subscriptions?customer='+customerId+'&status=all&limit=100',provider+'invoices/in_fixture'];
 function harness(bill:unknown,options:{prior?:unknown;current?:typeof subscription;rpcStatus?:'applied'|'conflict';forceEntitlement?:boolean;owner?:unknown}={}){
  const calls:string[]=[],rpcCalls:{name:string;args:any}[]=[];
  const admin={from:(table:string)=>{assert.equal(table,'billing_subscriptions');return {select:()=>({eq:(key:string,value:string)=>{assert.equal(key,'user_id');assert.equal(value,user);return {maybeSingle:async()=>({data:options.prior===undefined?previous:options.prior,error:null})};}})};},rpc:async(name:string,args:any)=>{
   rpcCalls.push({name,args});assert.equal(name,'apply_billing_projection');
   assert.equal(args.p_user_id,user);assert.equal(args.p_customer_id,customerId);
   assert.ok(!Object.hasOwn(args.p_projection,'entitled'));assert.ok(!Object.hasOwn(args.p_projection,'failed_at'));
   if(options.rpcStatus==='conflict')return {data:{status:'conflict'},error:null};
   return {data:{status:'applied',updated_at:'2026-12-10T01:00:00.123456Z',subscription_entitled:options.forceEntitlement??['active','trialing','past_due','unpaid'].includes(args.p_projection.status)},error:null};
  }};
  const request:typeof fetch=async(input,init)=>{
   const url=String(input);calls.push(url);
   assert.equal(init?.redirect,'error');assert.equal(new Headers(init?.headers).get('authorization'),'Bearer sk_test_fixture');
   if(url===expectedCalls[0])return Response.json(options.owner??customer);
   if(url===expectedCalls[1])return Response.json({object:'list',has_more:false,data:[old,options.current??subscription]});
   if(url===expectedCalls[2])return Response.json(bill);
   throw Error('Unexpected request '+url);
  };
  return {calls,rpcCalls,run:()=>reconcileBilling(admin,'sk_test_fixture',user,customerId,'sub_old',priceId,request)};
 }
 test('a paid status cannot contradict the remaining balance and recorded amount paid',()=>{
  for(const amount_paid of [0,1,298])assert.equal(initialInvoicePaymentState({...invoice,amount_paid},subscription,false),'unverified');
 });
 test('the complete reconciliation chain makes no projection RPC for a contradictory paid invoice',async()=>{
  for(const amount_paid of [0,298]){
   const h=harness({...invoice,amount_paid});await assert.rejects(h.run(),/initial_invoice_unverified/);
   assert.deepEqual(h.calls,expectedCalls);assert.equal(h.rpcCalls.length,0);
  }
 });
 test('ordinary, zero-due, discounted and overpaid invoice balances remain eligible',async()=>{
  for(const [amount_due,amount_paid] of [[299,299],[0,0],[199,199],[299,350],[0,20]]){
   const bill={...invoice,amount_due,amount_paid};
   assert.equal(initialInvoicePaymentState(bill,subscription,false),'paid');
   const h=harness(bill),result=await h.run();assert.equal(result.entitled,true);assert.equal(result.stripe_subscription_id,subscriptionId);
   assert.deepEqual(h.calls,expectedCalls);assert.equal(h.rpcCalls.length,1);
   assert.equal(h.rpcCalls[0].args.p_expected_subscription_id,previous.stripe_subscription_id);
   assert.equal(h.rpcCalls[0].args.p_expected_updated_at,previous.updated_at);
  }
 });
 test('legacy subscription reference remains supported without accepting conflicting modern references',()=>{
  assert.equal(initialInvoicePaymentState({...invoice,parent:null,subscription:subscriptionId},subscription,false),'paid');
  assert.equal(initialInvoicePaymentState({...invoice,subscription:'sub_other'},subscription,false),'unverified');
 });
 test('first asynchronous payment remains incomplete until a verified settled invoice is retrieved',async()=>{
  const h=harness({...invoice,status:'open',amount_paid:0,amount_remaining:299,status_transitions:{paid_at:null}});
  const result=await h.run();assert.equal(result.status,'incomplete');assert.equal(result.entitled,false);
  assert.deepEqual(h.calls,expectedCalls);assert.equal(h.rpcCalls[0].args.p_projection.status,'incomplete');
 });
 test('foreign mode, customer, invoice or malformed amounts never reach the projection boundary',async()=>{
  for(const bill of [{...invoice,livemode:true},{...invoice,customer:'cus_other'},{...invoice,id:'in_other'},{...invoice,amount_paid:-1},{...invoice,amount_due:'299'},{...invoice,amount_remaining:1},{...invoice,status_transitions:{paid_at:null}}]){
   const h=harness(bill);await assert.rejects(h.run(),/initial_invoice_unverified/);assert.equal(h.rpcCalls.length,0);
  }
  const foreign=harness(invoice,{owner:{...customer,metadata:{user_id:'other'}}});await assert.rejects(foreign.run(),/customer_owner_or_mode_mismatch/);assert.deepEqual(foreign.calls,expectedCalls.slice(0,1));assert.equal(foreign.rpcCalls.length,0);
 });
 test('existing subscription renewal uses its established grace policy rather than another initial-payment gate',async()=>{
  const h=harness(invoice,{prior:{stripe_subscription_id:subscriptionId,status:'active',updated_at:previous.updated_at},current:{...subscription,status:'past_due'}});
  const result=await h.run();assert.equal(result.status,'past_due');assert.deepEqual(h.calls,expectedCalls.slice(0,2));assert.equal(h.rpcCalls.length,1);
 });
 test('the database remains authoritative for entitlement; a compare-and-swap conflict fails closed',async()=>{
  const denied=harness(invoice,{forceEntitlement:false});assert.equal((await denied.run()).entitled,false);
  const conflict=harness(invoice,{rpcStatus:'conflict'});await assert.rejects(conflict.run(),/projection_conflict_retry/);assert.equal(conflict.rpcCalls.length,1);
 });
 const now=1800000000000,timestamp=String(now/1000),secret='whsec_fixture_only';
 const event={id:'evt_fixture',type:'invoice.paid',livemode:false,data:{object:{...invoice,description:'Cotisation \u00e9t\u00e9'}}};
 const payload=JSON.stringify(event);
 const sign=(text:string)=>createHmac('sha256',secret).update(timestamp+'.'+text,'utf8').digest('hex');
 const header='t='+timestamp+',v1='+sign(payload);
 test('raw UTF-8 bytes verify with an independently generated HMAC; modified bytes do not',async()=>{
  assert.equal(await verifyStripeSignature(payload,header,secret,now),true);
  for(const tampered of [payload+' ',payload.replace('299','298'),payload.replace('Cotisation','Contribution')])assert.equal(await verifyStripeSignature(tampered,header,secret,now),false);
  assert.equal(await verifyStripeSignature(payload,header,'wrong-secret',now),false);
  assert.deepEqual(eventTarget(JSON.parse(payload)),{customerId,subscriptionId,checkoutAccount:null});
 });
 test('signature rotation is supported but stale, future, ambiguous and malformed timestamps are rejected',async()=>{
  const rotated='t='+timestamp+',v1='+'0'.repeat(64)+',v1='+sign(payload);
  assert.equal(await verifyStripeSignature(payload,rotated,secret,now),true);
  assert.equal(await verifyStripeSignature(payload,header,secret,now+300000),true);
  for(const clock of [now-301000,now+301000,NaN])assert.equal(await verifyStripeSignature(payload,header,secret,clock),false);
  for(const invalid of [header+',t='+timestamp,header.replace('t='+timestamp,'t='+timestamp+'.0'),header.replace('v1=','v0=')])assert.equal(await verifyStripeSignature(payload,invalid,secret,now),false);
 });
}
