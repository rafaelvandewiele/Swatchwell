import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SANDBOX_ACCOUNT,SANDBOX_PRICE,SANDBOX_PRODUCT,sandboxSettings,verifySandboxProvider,isSandboxStripeRequest,matchesCompletedSandboxCheckout,sandboxInvoicePaymentIntent,matchesSandboxRefund} from './billing-sandbox-guard.mjs';
const key='sk_test_fixture_abcdefghijklmnop';
const env={SWATCHWELL_SANDBOX_ACK:'test-only',SWATCHWELL_SANDBOX_STRIPE_KEY:key,SWATCHWELL_SANDBOX_WEBHOOK_SECRET:'whsec_fixture_abcdefghijklmnop',SWATCHWELL_LOCAL_URL:'http://127.0.0.1:54321',SWATCHWELL_LOCAL_ANON_KEY:'fixture-anon',SWATCHWELL_LOCAL_SERVICE_KEY:'fixture-service'};
const account={object:'account',id:SANDBOX_ACCOUNT};
const price={object:'price',id:SANDBOX_PRICE,livemode:false,active:true,currency:'eur',unit_amount:299,type:'recurring',billing_scheme:'per_unit',custom_unit_amount:null,transform_quantity:null,recurring:{interval:'month',interval_count:1,usage_type:'licensed',meter:null},product:{object:'product',id:SANDBOX_PRODUCT,name:'Swatchwell Premium',active:true,livemode:false}};
const response=x=>new Response(JSON.stringify(x));
const fixture=(a=account,p=price)=>async u=>response(u.endsWith('/account')?a:p);
const init={headers:{Authorization:'Bearer '+key},redirect:'error'};
test('requires explicit opt-in, test credentials and exact loopback database',()=>{
  assert.equal(sandboxSettings(env).key,key);
  for(const bad of [{SWATCHWELL_SANDBOX_ACK:''},{SWATCHWELL_SANDBOX_STRIPE_KEY:'sk_live_abcdefghijklmnop'},{SWATCHWELL_SANDBOX_WEBHOOK_SECRET:'bad'},{SWATCHWELL_LOCAL_URL:'https://uafuoobiouxscsqkkcep.supabase.co'},{SWATCHWELL_LOCAL_URL:'http://localhost:54321@evil.test'},{SWATCHWELL_LOCAL_URL:'http://localhost:54321/'},{SWATCHWELL_LOCAL_SERVICE_KEY:'fixture-anon'}]) assert.throws(()=>sandboxSettings({...env,...bad}));
});
test('accepts only the independently verified account and exact product price',async()=>{
  const seen=[];
  assert.equal(await verifySandboxProvider(key,async(u,opts)=>{seen.push(u);assert.equal(opts.redirect,'error');assert.equal(new Headers(opts.headers).get('authorization'),'Bearer '+key);return fixture()(u);}),true);
  assert.deepEqual(seen,['https://api.stripe.com/v1/account','https://api.stripe.com/v1/prices/'+SANDBOX_PRICE+'?expand%5B%5D=product']);
});
test('a different test account, live object or unavailable provider fails before use',async()=>{
  for(const a of [{...account,id:'acct_other'},{...account,livemode:true},null]) await assert.rejects(verifySandboxProvider(key,fixture(a)),/sandbox_account_mismatch/);
  await assert.rejects(verifySandboxProvider('sk_live_abcdefghijklmnop',()=>{throw Error('must not call');}),/sandbox_key_required/);
  await assert.rejects(verifySandboxProvider(key,async()=>new Response('private error',{status:403})),/sandbox_provider_read_failed/);
});
test('refuses changed amount, mode, interval, product or metered catalogue',async()=>{
  for(const p of [{...price,unit_amount:300},{...price,livemode:true},{...price,active:false},{...price,recurring:{...price.recurring,interval:'year'}},{...price,recurring:{...price.recurring,meter:'mtr_other'}},{...price,product:{...price.product,id:'prod_other'}},{...price,product:{...price.product,livemode:true}}]) await assert.rejects(verifySandboxProvider(key,fixture(account,p)),/sandbox_catalogue_mismatch/);
});
test('permits only required test billing routes with exact credential and no redirects',()=>{
  for(const p of ['/v1/customers/cus_test','/v1/checkout/sessions?customer=cus_test','/v1/checkout/sessions/cs_test_fixture','/v1/subscriptions/sub_test','/v1/invoices/in_test','/v1/prices/'+SANDBOX_PRICE]) assert.equal(isSandboxStripeRequest('https://api.stripe.com'+p,init,key),true,p);
  for(const p of ['/v1/customers','/v1/checkout/sessions','/v1/checkout/sessions/cs_test_fixture/expire','/v1/billing_portal/sessions']) assert.equal(isSandboxStripeRequest('https://api.stripe.com'+p,{...init,method:'POST'},key),true,p);
  assert.equal(isSandboxStripeRequest('https://api.stripe.com/v1/customers/cus_fixture',{...init,method:'DELETE'},key),true);
});
test('rejects live checkout IDs, unexpected operations, unrelated hosts, and wrong credentials',()=>{
  for(const u of ['https://api.stripe.com/v1/checkout/sessions/cs_live_fixture','https://api.stripe.com/v1/prices/price_other','https://api.stripe.com/v1/refunds','https://api.stripe.com.evil.test/v1/customers/cus_fixture','https://evil.test/v1/customers/cus_fixture','https://x@api.stripe.com/v1/customers/cus_fixture','https://api.stripe.com/v1/customers/cus_fixture#fragment']) assert.equal(isSandboxStripeRequest(u,init,key),false,u);
  const u='https://api.stripe.com/v1/customers/cus_fixture';
  assert.equal(isSandboxStripeRequest(u,{...init,redirect:'follow'},key),false);
  assert.equal(isSandboxStripeRequest(u,{...init,headers:{Authorization:'Bearer other'}},key),false);
  assert.equal(isSandboxStripeRequest(u,init,'sk_live_abcdefghijklmnop'),false);
  assert.equal(isSandboxStripeRequest('https://api.stripe.com/v1/customers/cus_fixture?x=1',{...init,method:'DELETE'},key),false);
});

test('confirms that the exact hosted sandbox checkout paid and records terms acceptance',()=>{
  const expected={sessionId:'cs_test_fixture',customerId:'cus_fixture',subscriptionId:'sub_fixture',userId:'fixture-user'};
  const session={
    object:'checkout.session',id:expected.sessionId,customer:expected.customerId,subscription:expected.subscriptionId,
    client_reference_id:expected.userId,livemode:false,mode:'subscription',status:'complete',
    payment_status:'paid',currency:'eur',amount_total:299,
    consent_collection:{terms_of_service:'required'},consent:{terms_of_service:'accepted'},
  };
  assert.equal(matchesCompletedSandboxCheckout(session,expected),true);
  const variants=[
    {livemode:true}, {id:'cs_live_fixture'}, {id:'cs_test_other'}, {customer:'cus_other'},
    {subscription:'sub_other'}, {client_reference_id:'other'}, {mode:'payment'},
    {status:'open'}, {payment_status:'unpaid'}, {currency:'usd'}, {amount_total:399},
    {consent_collection:{terms_of_service:'none'}}, {consent:{terms_of_service:'declined'}}, {consent:null},
  ];
  for(const variant of variants)assert.equal(matchesCompletedSandboxCheckout({...session,...variant},expected),false);
  assert.equal(matchesCompletedSandboxCheckout(null,expected),false);
});

test('resolves a single paid PaymentIntent from the exact first sandbox invoice',()=>{
  const expected={invoiceId:'in_fixture',customerId:'cus_fixture',subscriptionId:'sub_fixture'};
  const payment={object:'invoice_payment',invoice:expected.invoiceId,livemode:false,status:'paid',
    currency:'eur',amount_paid:299,payment:{type:'payment_intent',payment_intent:'pi_fixture'}};
  const payments={object:'list',has_more:false,data:[payment]};
  const invoice={object:'invoice',id:expected.invoiceId,livemode:false,customer:expected.customerId,
    parent:{subscription_details:{subscription:expected.subscriptionId}},
    billing_reason:'subscription_create',status:'paid',currency:'eur',amount_paid:299,payments};
  assert.equal(sandboxInvoicePaymentIntent(invoice,expected),'pi_fixture');
  for(const variant of [
    {id:'in_other'}, {customer:'cus_other'}, {livemode:true}, {amount_paid:300},
    {billing_reason:'subscription_cycle'}, {subscription:'sub_other'}, {parent:null},
    {payments:{...payments,has_more:true}}, {payments:{...payments,data:[payment,payment]}},
    {payments:{...payments,data:[{...payment,status:'open'}]}},
    {payments:{...payments,data:[{...payment,invoice:'in_other'}]}},
    {payments:{...payments,data:[{...payment,payment:{type:'charge',charge:'ch_other'}}]}},
  ])assert.equal(sandboxInvoicePaymentIntent({...invoice,...variant},expected),null);
});

test('requires a completed full refund linked to the exact sandbox invoice payment',()=>{
  const paymentIntent='pi_fixture';
  const refund={object:'refund',payment_intent:paymentIntent,charge:'ch_fixture',status:'succeeded',currency:'eur',amount:299};
  const list={object:'list',has_more:false,data:[refund]};
  assert.equal(matchesSandboxRefund(list,paymentIntent),true);
  assert.equal(matchesSandboxRefund({...list,has_more:true},paymentIntent),false);
  assert.equal(matchesSandboxRefund({...list,data:[refund,refund]},paymentIntent),false);
  for(const variant of [{amount:200},{currency:'usd'},{payment_intent:'pi_other'},{status:'pending'},{charge:null},{livemode:true}]){
    assert.equal(matchesSandboxRefund({...list,data:[{...refund,...variant}]},paymentIntent),false);
  }
});
