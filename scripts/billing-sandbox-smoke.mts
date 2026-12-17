// Manual local smoke test: REAL Stripe sandbox, LOCAL Supabase, synthetic mail.
// This is not a production endpoint, a public frontend, or a Resend E2E test.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHmac,randomBytes,randomUUID} from 'node:crypto';
import {createInterface} from 'node:readline/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {createClient} from '@supabase/supabase-js';
import {createCheckoutHandler} from '../supabase/functions/create-checkout-session/handler.ts';
import {createPortalHandler} from '../supabase/functions/create-billing-portal/handler.ts';
import {createWebhookHandler} from '../supabase/functions/stripe-webhook/handler.ts';
import {createAccountDeletionHandler} from '../supabase/functions/account-deletion/handler.ts';
import {createWithdrawalDeliveryHandler} from '../supabase/functions/_shared/withdrawal-delivery.mjs';
import {verifyStripeSignature} from '../supabase/functions/_shared/stripe-signature.ts';
import {eventTarget} from '../supabase/functions/_shared/billing-reconcile.mjs';
import {SANDBOX_PRICE,SANDBOX_ORIGIN,sandboxSettings,verifySandboxProvider,isSandboxStripeRequest,matchesCompletedSandboxCheckout,sandboxInvoicePaymentIntent,matchesSandboxRefund} from './billing-sandbox-guard.mjs';

const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const ok=(value,message)=>{if(!value)throw Error(message);};
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
const rl=createInterface({input:process.stdin,output:process.stdout});
let server,admin,fixtureCustomer,fixtureUser,fixtureSubscription,token,cleanupSucceeded=false;
let verifyCleanup;
const interrupted=new AbortController();
process.once('SIGINT',()=>interrupted.abort());
process.once('SIGTERM',()=>interrupted.abort());
const email='swatchwell-sandbox-'+randomUUID()+'@example.com';
const mailKey='re_local_synthetic_only';
const mailSecret=randomBytes(32);
const mail=new Map();
const delivered=new Set();
const sessions=new Set();
const successfulEvents=new Set();
let checkoutPosts=0;
let deletion;

async function run(){
  ok(process.stdin.isTTY,'interactive_terminal_required');
  const c=sandboxSettings(process.env);
  await verifySandboxProvider(c.key);
  admin=createClient(c.localUrl,c.service,options);
  const initial=await admin.auth.admin.listUsers({page:1,perPage:1});
  ok(!initial.error&&initial.data.users.length===0,'fresh_disposable_auth_required');
  for(const name of ['profiles','billing_customers','billing_subscriptions']){
    const r=await admin.from(name).select('*',{head:true,count:'exact'});
    ok(!r.error&&r.count===0,'fresh_disposable_database_required');
  }
  const ready=await admin.rpc('contract_notice_health');
  ok(!ready.error&&ready.data===true,'contract_schema_unavailable');
  const words={en:'Synthetic local fixture only',nl:'Uitsluitend lokale test',fr:'Test local uniquement',de:'Nur lokaler Test'};
  const profile={name:'Synthetic test business',legalForm:'Fixture legal form',address:'Test street, Belgium',enterpriseNumber:'0000000196',vatStatus:'registered',vatNumber:'BE0000000196',email:'operator@example.invalid',phone:'+32 000 00 00 00',effectiveDate:'2026-12-08',approvalRevision:'2026-12-08',tax:words,paymentMethods:words,compatibility:words,transfers:words,retention:words,deviceStorage:words};
  const envs={SUPABASE_URL:c.localUrl,SUPABASE_ANON_KEY:c.anon,SUPABASE_SERVICE_ROLE_KEY:c.service,STRIPE_SECRET_KEY:c.key,STRIPE_WEBHOOK_SECRET:c.signingSecret,STRIPE_PREMIUM_PRICE_ID:SANDBOX_PRICE,STRIPE_CHECKOUT_PRICE_ID:SANDBOX_PRICE,STRIPE_SANDBOX_RETURN_ORIGIN:SANDBOX_ORIGIN,STRIPE_CHECKOUT_TERMS_REVISION:'2026-12-08',STRIPE_CONTRACT_PROFILE:JSON.stringify(profile),RESEND_API_KEY:mailKey,WITHDRAWAL_RESEND_WEBHOOK_SECRET:'whsec_'+mailSecret.toString('base64')};
  const env=name=>envs[name];
  const checkoutPostStarted=Promise.withResolvers();
  const allowCheckoutPost=Promise.withResolvers();
  const provider=async(input,init)=>{
    const u=new URL(String(input)),h=new Headers(init?.headers),method=init?.method??'GET';
    if(u.href==='https://api.resend.com/emails'){
      ok(method==='POST'&&init?.redirect==='error'&&h.get('authorization')==='Bearer '+mailKey,'unapproved_mail_request');
      const key=h.get('idempotency-key'),body=JSON.parse(String(init?.body));
      ok(typeof key==='string'&&/^swatchwell-(contract|deletion)-[a-f0-9]{64}$/.test(key)&&Array.isArray(body.to)&&body.to.length===1&&body.to[0]===email,'unapproved_mail_fixture');
      if(mail.has(key)){ok(mail.get(key).raw===String(init?.body),'fixture_idempotency_mismatch');return json({id:mail.get(key).id});}
      const id=randomUUID();mail.set(key,{...body,id,raw:String(init?.body)});return json({id});
    }
    ok(isSandboxStripeRequest(input,init,c.key),'unapproved_stripe_route');
    const form=new URLSearchParams(String(init?.body??''));
    if(method==='POST'&&u.pathname==='/v1/customers'){
      ok(!fixtureCustomer&&form.get('email')===email&&form.get('metadata[user_id]')===fixtureUser,'foreign_customer_creation');
    }else if(method==='POST'&&['/v1/checkout/sessions','/v1/billing_portal/sessions'].includes(u.pathname)){
      ok(fixtureCustomer&&form.get('customer')===fixtureCustomer,'foreign_customer_mutation');
      if(u.pathname==='/v1/checkout/sessions'){
        ok(form.get('client_reference_id')===fixtureUser&&form.get('line_items[0][price]')===SANDBOX_PRICE&&form.get('success_url')===SANDBOX_ORIGIN+'/settings?billing=success'&&form.get('cancel_url')===SANDBOX_ORIGIN+'/settings?billing=cancelled','invalid_checkout_binding');
        ok(checkoutPosts===0,'duplicate_checkout_provider_post');
        checkoutPosts++;
        checkoutPostStarted.resolve();
        await allowCheckoutPost.promise;
      }else ok(form.get('return_url')===SANDBOX_ORIGIN+'/settings','invalid_portal_return');
    }else if(method==='DELETE')ok(fixtureCustomer&&u.pathname==='/v1/customers/'+fixtureCustomer,'foreign_customer_deletion');
    else if(method==='POST')ok(sessions.has(u.pathname.split('/')[4]),'foreign_checkout_expiry');
    if(u.searchParams.has('customer'))ok(u.searchParams.get('customer')===fixtureCustomer,'foreign_customer_history');
    if(method==='GET'&&u.pathname.startsWith('/v1/customers/'))ok(u.pathname==='/v1/customers/'+fixtureCustomer,'foreign_customer_read');
    if(method==='GET'&&u.pathname.startsWith('/v1/checkout/sessions/'))ok(sessions.has(u.pathname.split('/')[4]),'foreign_checkout_read');
    const r=await fetch(input,init);
    if(r.ok&&method==='POST'&&u.pathname==='/v1/customers'){
      const x=await r.clone().json();ok(x?.object==='customer'&&x.livemode===false&&x.metadata?.user_id===fixtureUser&&x.email===email&&/^cus_[A-Za-z0-9_]+$/.test(x.id),'customer_identity_mismatch');fixtureCustomer=x.id;
    }
    if(r.ok&&method==='POST'&&u.pathname==='/v1/checkout/sessions'){
      const x=await r.clone().json();ok(x.livemode===false&&x.customer===fixtureCustomer&&/^cs_test_[A-Za-z0-9_]+$/.test(x.id),'checkout_identity_mismatch');sessions.add(x.id);
    }
    return r;
  };
  verifyCleanup=async()=>{
    const init={headers:{Authorization:'Bearer '+c.key},redirect:'error',signal:AbortSignal.timeout(12000)};
    if(fixtureCustomer){
      const r=await provider('https://api.stripe.com/v1/customers/'+fixtureCustomer,init),x=await r.json();
      ok(r.ok&&x.id===fixtureCustomer&&x.object==='customer'&&x.deleted===true,'sandbox_customer_not_deleted');
    }
    if(fixtureSubscription){
      const r=await provider('https://api.stripe.com/v1/subscriptions/'+fixtureSubscription,init),x=await r.json();
      ok(r.ok&&x.id===fixtureSubscription&&x.livemode===false&&x.customer===fixtureCustomer&&x.status==='canceled','sandbox_subscription_not_canceled');
    }
  };
  const checkout=createCheckoutHandler(createClient,env,provider),portal=createPortalHandler(createClient,env,provider),webhook=createWebhookHandler(createClient,env,provider);
  deletion=createAccountDeletionHandler(createClient,env,provider);
  const delivery=createWithdrawalDeliveryHandler(()=>admin,env);
  const deliverMail=async()=>{
    for(const [key,m] of mail){
      if(!key.startsWith('swatchwell-contract-')||delivered.has(key))continue;
      const payload=JSON.stringify({type:'email.delivered',data:{email_id:m.id,from:m.from,to:m.to,subject:m.subject}});
      const id='msg_'+randomUUID(),stamp=String(Math.floor(Date.now()/1000));
      const signature=createHmac('sha256',mailSecret).update(id+'.'+stamp+'.'+payload).digest('base64');
      const r=await delivery(new Request(SANDBOX_ORIGIN+'/fixture',{method:'POST',headers:{'svix-id':id,'svix-timestamp':stamp,'svix-signature':'v1,'+signature},body:payload}));
      ok(r.status===200,'synthetic_delivery_callback_failed');delivered.add(key);
    }
  };
  let queue=Promise.resolve();
  server=createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    if(req.method==='GET'&&(req.url==='/settings'||req.url?.startsWith('/settings?billing='))){res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8'});res.end('Swatchwell LOCAL TEST ONLY. Return to the test terminal.');return;}
    if(req.method!=='POST'||req.url!=='/stripe-webhook'){res.writeHead(404);res.end();return;}
    try{
      const chunks=[];let size=0;
      for await(const chunk of req){size+=chunk.length;if(size>2000000){res.writeHead(413);res.end();return;}chunks.push(chunk);}
      const body=Buffer.concat(chunks).toString('utf8'),sig=req.headers['stripe-signature'];
      if(typeof sig!=='string'||!await verifyStripeSignature(body,sig,c.signingSecret)){res.writeHead(400);res.end();return;}
      const event=JSON.parse(body),target=eventTarget(event);
      if(event.livemode!==false){res.writeHead(400);res.end();return;}
      if(!target||!fixtureCustomer||target.customerId!==fixtureCustomer){res.writeHead(200);res.end('Ignored unrelated sandbox event');return;}
      const task=queue.then(async()=>{
        const r=await webhook(new Request(SANDBOX_ORIGIN+'/stripe-webhook',{method:'POST',headers:{'Stripe-Signature':sig},body}));
        await deliverMail();if(r.ok)successfulEvents.add(event.type);return r.status;
      });
      queue=task.then(()=>{},()=>{});res.writeHead(await task);res.end();
    }catch{res.writeHead(503);res.end();}
  });
  await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(5174,'127.0.0.1',resolve);});
  const password=randomBytes(30).toString('base64url')+'A1!';
  const created=await admin.auth.admin.createUser({email,password,email_confirm:true});
  ok(!created.error&&created.data.user,'local_auth_creation_failed');fixtureUser=created.data.user.id;
  const client=createClient(c.localUrl,c.anon,options),signed=await client.auth.signInWithPassword({email,password});
  ok(!signed.error&&signed.data.session,'local_auth_login_failed');token=signed.data.session.access_token;
  const send=(handler,body)=>handler(new Request(SANDBOX_ORIGIN+'/fixture',{
    method:'POST',
    headers:{Authorization:'Bearer '+token,Origin:SANDBOX_ORIGIN,'Content-Type':'application/json'},
    body:JSON.stringify(body),
  }));
  const call=async(handler,body)=>{
    const response=await send(handler,body);
    ok(response.status===200,'handler_status_'+response.status);
    return response.json();
  };
  const expected={expectedUserId:fixtureUser};
  assert.deepEqual(await call(checkout,expected),{status:'awaiting_contract_delivery'});
  ok(checkoutPosts===0&&mail.size===1,'precontract_gate_failed');await deliverMail();
  // Hold the first provider POST so the second request arrives while its account lease is held.
  const opening=call(checkout,expected);
  try{
    const deadline=AbortSignal.timeout(15000);
    await Promise.race([
      checkoutPostStarted.promise,
      opening.then(()=>{throw Error('checkout_completed_before_overlap_probe');}),
      new Promise((_,reject)=>deadline.addEventListener(
        'abort',()=>reject(Error('checkout_provider_post_missing')),{once:true},
      )),
    ]);
    const overlapping=await send(checkout,expected);
    ok(overlapping.status===409,'parallel_checkout_not_rejected');
    ok((await overlapping.json()).error==='Another billing operation is in progress. Please retry.','parallel_checkout_not_blocked_by_lease');
  }finally{
    allowCheckoutPost.resolve();
    await opening.catch(()=>{});
  }
  const first=await opening;
  ok(typeof first.url==='string'&&sessions.size===1&&checkoutPosts===1,'real_checkout_failed');
  assert.deepEqual(await call(checkout,expected),first);
  ok(checkoutPosts===1,'duplicate_checkout');
  console.log('PASS: overlapping checkout blocked and the open session reused on retry.');
  console.log('REAL STRIPE TEST CHECKOUT — use Stripe test-card details only. Do not use a real card.');
  console.log(first.url);
  await rl.question('Complete the hosted sandbox checkout, then press Enter. ',{signal:AbortSignal.any([AbortSignal.timeout(600000),interrupted.signal])});
  const waitFor=async(fn,label)=>{const until=Date.now()+90000;while(Date.now()<until){if(interrupted.signal.aborted)throw Error('test_interrupted');if(await fn())return;await delay(1000);}throw Error(label);};
  const snapshot=async()=>{
    const [p,s,h]=await Promise.all([admin.from('profiles').select('is_premium,premium_source').eq('id',fixtureUser).maybeSingle(),admin.from('billing_subscriptions').select('status,cancel_at_period_end,stripe_subscription_id').eq('user_id',fixtureUser).maybeSingle(),admin.rpc('contract_notice_health')]);
    ok(!p.error&&!s.error&&!h.error,'local_projection_unavailable');return {p:p.data,s:s.data,healthy:h.data};
  };
  await waitFor(async()=>{const {p,s,healthy}=await snapshot();return p?.is_premium===true&&p.premium_source==='subscription'&&s?.status==='active'&&healthy===true&&delivered.size===2&&(successfulEvents.has('checkout.session.completed')||successfulEvents.has('invoice.paid')||successfulEvents.has('invoice.payment_succeeded'));},'real_payment_projection_or_confirmation_missing');
  fixtureSubscription=(await snapshot()).s?.stripe_subscription_id;ok(/^sub_[A-Za-z0-9_]+$/.test(fixtureSubscription??''),'subscription_identity_missing');
  const [sessionId]=sessions;
  const paidSession=await provider('https://api.stripe.com/v1/checkout/sessions/'+sessionId,{
    headers:{Authorization:'Bearer '+c.key},redirect:'error',signal:AbortSignal.timeout(12000),
  });
  const expectedPayment={sessionId,customerId:fixtureCustomer,subscriptionId:fixtureSubscription,userId:fixtureUser};
  const completedSession=await paidSession.json();
  ok(paidSession.ok&&matchesCompletedSandboxCheckout(completedSession,expectedPayment),'sandbox_payment_or_consent_unverified');
  const paidRetry=await send(checkout,expected);
  ok(paidRetry.status===409&&checkoutPosts===1,'checkout_allowed_after_payment');
  console.log('PASS: real signed Stripe payment event, accepted Checkout terms, Premium projection and synthetic contract confirmation.');

  if(process.env.SWATCHWELL_SANDBOX_REFUND_TEST==='1'){
    const invoiceId=completedSession.invoice;
    ok(typeof invoiceId==='string'&&/^in_[A-Za-z0-9_]+$/.test(invoiceId),'refund_invoice_identity_missing');
    const readOptions=()=>({headers:{Authorization:'Bearer '+c.key},redirect:'error' as const,signal:AbortSignal.timeout(12000)});
    const invoiceResponse=await provider('https://api.stripe.com/v1/invoices/'+invoiceId+'?expand%5B%5D=payments',readOptions());
    ok(invoiceResponse.ok,'sandbox_invoice_read_failed');
    const paymentIntent=sandboxInvoicePaymentIntent(await invoiceResponse.json(),{...expectedPayment,invoiceId});
    ok(paymentIntent,'sandbox_invoice_payment_mismatch');

    const refundUrl=new URL('https://api.stripe.com/v1/refunds');
    refundUrl.searchParams.set('payment_intent',paymentIntent);
    refundUrl.searchParams.set('limit','2');
    const readRefunds=async()=>{
      const response=await fetch(refundUrl,readOptions());
      ok(response.ok,'sandbox_refund_read_failed');
      return response.json();
    };
    const beforeRefund=await readRefunds();
    ok(beforeRefund?.object==='list'&&beforeRefund.has_more===false&&Array.isArray(beforeRefund.data)&&beforeRefund.data.length===0,'sandbox_payment_already_refunded');
    console.log('SWATCHWELL SANDBOX ONLY: refund all EUR 2.99 of payment '+paymentIntent+' and cancel subscription '+fixtureSubscription+' immediately.');
    await rl.question('Confirm the sandbox refund and immediate cancellation, then press Enter. ',{
      signal:AbortSignal.any([AbortSignal.timeout(600000),interrupted.signal]),
    });
    await waitFor(async()=>{
      const {p,s}=await snapshot();
      if(p?.is_premium!==false||s?.stripe_subscription_id!==fixtureSubscription||s?.status!=='canceled'||
         !successfulEvents.has('customer.subscription.deleted'))return false;
      return matchesSandboxRefund(await readRefunds(),paymentIntent);
    },'real_refund_or_revoked_premium_unverified');
    console.log('PASS: full Stripe sandbox refund, real signed cancellation event and Premium removed from the local account.');
    return;
  }

  const p=await call(portal,expected);ok(typeof p.url==='string','real_portal_unavailable');
  console.log('Open the sandbox portal and cancel at the end of the billing period.');console.log(p.url);
  await rl.question('After scheduling cancellation, press Enter. ',{signal:AbortSignal.any([AbortSignal.timeout(600000),interrupted.signal])});
  await waitFor(async()=>{const {p,s}=await snapshot();return p?.is_premium===true&&s?.status==='active'&&s.cancel_at_period_end===true&&successfulEvents.has('customer.subscription.updated');},'real_cancellation_projection_missing');
  console.log('PASS: actual portal cancellation retained paid-period Premium.');
}

try{await run();}catch(e){process.exitCode=1;console.error('Sandbox smoke test did not pass:',e instanceof Error&&/^[a-z0-9_]+$/.test(e.message)?e.message:'unexpected_or_incomplete_test');}
finally{
  // Cleanup only our synthetic local account using the real deletion handler.
  // The confirmation URL may contain a production hostname in the current
  // candidate; never navigate it. Read the token from the local mail fixture.
  if(fixtureUser&&token&&deletion){
    try{
      const r=await deletion(new Request(SANDBOX_ORIGIN+'/fixture',{method:'POST',headers:{Origin:SANDBOX_ORIGIN,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action:'request',expectedUserId:fixtureUser})}));
      ok(r.status===200,'cleanup_request_failed');
      const m=[...mail.entries()].find(([k])=>k.startsWith('swatchwell-deletion-'))?.[1];
      const confirmation=typeof m?.html==='string'?m.html.match(/token=([a-f0-9]{64})/)?.[1]:null;
      ok(confirmation,'cleanup_token_missing');
      const d=await deletion(new Request(SANDBOX_ORIGIN+'/fixture',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'confirm',token:confirmation})}));
      const result=await d.json();ok(d.ok&&result.success===true&&result.userId===fixtureUser,'cleanup_confirmation_failed');
      const local=await admin.from('profiles').select('id').eq('id',fixtureUser).maybeSingle();ok(!local.error&&!local.data,'local_account_not_deleted');
      await verifyCleanup();cleanupSucceeded=true;console.log('PASS: real sandbox billing cleanup and local account deletion.');
    }catch{process.exitCode=1;console.error('Cleanup not verified; inspect ONLY this sandbox fixture customer:',fixtureCustomer??'not recorded');}
  }else if(fixtureUser||fixtureCustomer){process.exitCode=1;console.error('Cleanup not verified; inspect ONLY this sandbox fixture customer:',fixtureCustomer??'not recorded');}
  rl.close();if(server)await new Promise<void>(resolve=>{server.close(()=>resolve());server.closeAllConnections();});
  if(!process.exitCode&&cleanupSucceeded)console.log('PASS: real Stripe backend smoke. Resend delivery was synthetic, not a live-provider validation.');
}
