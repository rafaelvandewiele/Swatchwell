import {describe,it,expect} from "vitest";
import {createClient} from "@supabase/supabase-js";
import {createHmac} from "node:crypto";
import {createCheckoutHandler} from "../functions/create-checkout-session/handler";
import {createPortalHandler} from "../functions/create-billing-portal/handler";
import {createWebhookHandler} from "../functions/stripe-webhook/handler";
import {createAdminSubscriptionHandler} from "../functions/admin-update-subscription/handler";
import {createAccountDeletionHandler} from "../functions/account-deletion/handler";
import {createDunningHandler} from "../functions/billing-dunning/handler";
import {createWithdrawalDeliveryHandler} from "../functions/_shared/withdrawal-delivery.mjs";
import {retryContractNotices} from "../functions/_shared/contract-retry.mjs";
import {contractAttemptDigest} from "../functions/_shared/contract-outbox.mjs";

const sandboxOrigin="http://localhost:5174";
const testPrice="price_test_swatchwell",testStripe="sk_test_swatchwell_local_fixture",testResend="re_test_swatchwell_local_fixture",webhookSecret="whsec_swatchwell_local_fixture",cronSecret="local-only-cron-fixture-not-a-production-secret";
type Row=Record<string,any>;
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json"}});
const list=(data:unknown[])=>reply({object:"list",has_more:false,data});
const missing=()=>reply({error:{code:"resource_missing"}},404);
const epoch=()=>Math.floor(Date.now()/1000);
const bytes=new Uint8Array([137,80,78,71,13,10,26,10]);
const image=()=>new Blob([bytes],{type:"image/png"});

// Deliberately no network fallback: this stateful provider fixture accepts
// only its synthetic credentials and exact Stripe/Resend API routes.
function providerFixture(){
  const customers=new Map<string,Row>(),sessions=new Map<string,Row>(),subscriptions=new Map<string,Row>(),idem=new Map<string,Row>();
  const emails:Row[]=[],mutations:string[]=[],checkoutKeys:string[]=[],invoices=new Map<string,Row>();
  let next=0,lostCheckout=false,failExpire=false,subscriptionReads=0;
  let entered:(()=>void)|null=null,release:Promise<void>|null=null;
  const price={object:"price",id:testPrice,livemode:false,active:true,currency:"eur",unit_amount:299,type:"recurring",billing_scheme:"per_unit",custom_unit_amount:null,transform_quantity:null,recurring:{interval:"month",interval_count:1,usage_type:"licensed",meter:null},product:{object:"product",id:"prod_test_swatchwell",name:"Swatchwell Premium",active:true,livemode:false}};
  const open=(customerId:string,owner:string)=>{
    const id="cs_test_"+(++next);
    const row={object:"checkout.session",id,customer:customerId,livemode:false,metadata:{user_id:owner,terms_revision:"2026-12-08"},consent_collection:{terms_of_service:"required"},consent:null,client_reference_id:owner,mode:"subscription",status:"open",created:epoch()+next,expires_at:epoch()+3600,url:"https://checkout.stripe.com/g/pay/"+id+"#fidfixture",subscription:null,payment_status:"unpaid",currency:"eur",amount_subtotal:299,amount_total:299,total_details:{amount_discount:0,amount_shipping:0,amount_tax:0}};
    sessions.set(id,row);return row;
  };
  const complete=(sessionId:string)=>{
    const session=sessions.get(sessionId)!;
    if(session.status!=="open")throw Error("fixture checkout not open");
    const id="sub_test_"+(++next),start=epoch()-60;
    const sub={object:"subscription",id,customer:session.customer,livemode:false,metadata:{...session.metadata},created:epoch()+next,status:"active",cancel_at_period_end:false,cancel_at:null,items:{object:"list",has_more:false,data:[{quantity:1,price:{...price,product:price.product.id},current_period_start:start,current_period_end:start+30*86400}]}};
    subscriptions.set(id,sub);session.status="complete";session.subscription=id;session.url=null;session.consent={terms_of_service:"accepted"};
    session.payment_status="paid";session.customer_details={email:customers.get(session.customer)?.email};
    const paidAt=Math.max(epoch(),session.created);
    session.invoice="in_fixture_"+next;
    Object.assign(sub,{latest_invoice:session.invoice});
    invoices.set(session.invoice,{object:"invoice",id:session.invoice,livemode:false,customer:session.customer,
      parent:{type:"subscription_details",subscription_details:{subscription:id,metadata:{...sub.metadata}}},status:"paid",currency:"eur",collection_method:"charge_automatically",billing_reason:"subscription_create",subtotal:299,total:299,amount_due:299,amount_paid:299,amount_remaining:0,
      status_transitions:{paid_at:paidAt},lines:{object:"list",has_more:false,data:[{currency:"eur",quantity:1,amount:299,pricing:{type:"price_details",price_details:{price:testPrice}},parent:{type:"subscription_item_details",subscription_item_details:{subscription:id,proration:false}},period:{start,end:start+30*86400}}]}});

    return sub;
  };
  const request:typeof fetch=async(input,init)=>{
    const url=new URL(String(input)),method=init?.method??"GET",headers=new Headers(init?.headers);
    if(url.origin==="https://api.resend.com"&&url.pathname==="/emails"&&method==="POST"){
      if(headers.get("authorization")!=="Bearer "+testResend||init?.redirect!=="error")throw Error("invalid mail fixture request");
      const key=headers.get("idempotency-key");
      if(key&&idem.has(key))return reply(idem.get(key));
      const body=JSON.parse(String(init?.body)),id=crypto.randomUUID();
      emails.push({...body,provider_id:id,contract_notice:key?.startsWith("swatchwell-contract-")===true});
      const result={id};if(key)idem.set(key,result);return reply(result);
    }
    if(url.origin!=="https://api.stripe.com"||!url.pathname.startsWith("/v1/")||headers.get("authorization")!=="Bearer "+testStripe||init?.redirect!=="error")throw Error("unapproved provider request");
    const path=url.pathname.slice(4),form=new URLSearchParams(String(init?.body??""));
    const key=headers.get("idempotency-key");
    if(path==="customers"&&method==="POST"){
      if(key&&idem.has(key))return reply(idem.get(key));
      const owner=form.get("metadata[user_id]");
      if(!owner)throw Error("fixture customer missing owner");
      const id="cus_test_"+(++next),row={object:"customer",id,livemode:false,metadata:{user_id:owner},email:form.get("email")};
      customers.set(id,row);mutations.push("create_customer");if(key)idem.set(key,row);return reply(row);
    }
    if(path.startsWith("customers/")){
      const id=path.slice(10),row=customers.get(id);
      if(!row)return missing();
      if(method==="GET")return reply(row);
      if(method==="DELETE"&&!row.deleted){
        if([...sessions.values()].some(s=>s.customer===id&&s.status==="open"))return reply({error:{code:"open_checkout"}},409);
        for(const sub of subscriptions.values())if(sub.customer===id)sub.status="canceled";
        const deleted={object:"customer",id,deleted:true};customers.set(id,deleted);mutations.push("delete_customer");return reply(deleted);
      }
    }
    if(path==="prices/"+testPrice&&method==="GET")return reply(price);
    if(path==="checkout/sessions"&&method==="GET")return list([...sessions.values()].filter(s=>url.searchParams.has("subscription")?s.subscription===url.searchParams.get("subscription"):s.customer===url.searchParams.get("customer")));
    if(method==="GET"&&/^checkout\/sessions\/[^/]+$/.test(path)){const row=sessions.get(path.split("/").at(-1)!);return row?reply(row):missing();}
    if(method==="GET"&&/^invoices\/[^/]+$/.test(path)){const row=invoices.get(path.split("/").at(-1)!);return row?reply(row):missing();}
    if(path==="checkout/sessions"&&method==="POST"){
      if(!key)throw Error("missing stable Checkout key");checkoutKeys.push(key);
      if(form.get("success_url")!==sandboxOrigin+"/settings?billing=success"||form.get("cancel_url")!==sandboxOrigin+"/settings?billing=cancelled")throw Error("Checkout returned outside sandbox");
      if(key&&idem.has(key))return reply(idem.get(key));
      const customer=form.get("customer")??"",owner=form.get("metadata[user_id]")??"";
      if(customers.get(customer)?.metadata?.user_id!==owner||form.get("client_reference_id")!==owner||form.get("subscription_data[metadata][user_id]")!==owner||form.get("line_items[0][price]")!==testPrice||form.get("line_items[0][quantity]")!=="1")throw Error("invalid checkout parameters");
      if(form.get("consent_collection[terms_of_service]")!=="required"||form.get("metadata[terms_revision]")!=="2026-12-08"||form.get("subscription_data[metadata][terms_revision]")!=="2026-12-08"||!["en","nl","fr","de"].includes(form.get("locale")??""))throw Error("checkout terms configuration missing");
      const attempt=form.get("metadata[contract_attempt]"),digest=form.get("metadata[contract_sha256]"),contractPrice=form.get("metadata[contract_price]");
      if(!/^[a-f0-9]{64}$/.test(attempt??"")||!/^[a-f0-9]{64}$/.test(digest??"")||contractPrice!==testPrice||
        form.get("subscription_data[metadata][contract_attempt]")!==attempt||form.get("subscription_data[metadata][contract_sha256]")!==digest||
        form.get("subscription_data[metadata][contract_price]")!==contractPrice)throw Error("contract binding missing");
      const row=open(customer,owner);Object.assign(row.metadata,{contract_attempt:attempt,contract_sha256:digest,contract_price:contractPrice});
      mutations.push("create_checkout");if(key)idem.set(key,row);
      if(entered&&release){entered();await release;entered=null;release=null;}
      if(lostCheckout){lostCheckout=false;throw Error("simulated lost provider response");}
      return reply(row);
    }
    const expire=path.match(/^checkout\/sessions\/([^/]+)\/expire$/);
    if(expire&&method==="POST"){
      const row=sessions.get(expire[1]);if(!row)return missing();
      if(failExpire){failExpire=false;return reply({error:{code:"temporary_failure"}},503);}
      if(row.status!=="open")return reply({error:{code:"not_open"}},400);
      row.status="expired";row.url=null;mutations.push("expire_checkout");return reply(row);
    }
    if(path==="subscriptions"&&method==="GET"){
      subscriptionReads++;
      return list([...subscriptions.values()].filter(s=>s.customer===url.searchParams.get("customer")));
    }
    if(path.startsWith("subscriptions/")){
      const row=subscriptions.get(path.slice(14));if(!row)return missing();
      if(method==="GET")return reply(row);
      if(method==="POST"){
        if(form.get("proration_behavior")!=="none")throw Error("unexpected cancellation proration");
        row.cancel_at_period_end=form.get("cancel_at_period_end")==="true";
        row.cancel_at=row.cancel_at_period_end?row.items.data[0].current_period_end:null;
        mutations.push("update_subscription");return reply(row);
      }
      if(method==="DELETE"){row.status="canceled";row.cancel_at_period_end=false;row.cancel_at=null;mutations.push("cancel_subscription");return reply(row);}
    }
    if(path==="billing_portal/sessions"&&method==="POST"){
      if(form.get("return_url")!==sandboxOrigin+"/settings")throw Error("Portal returned outside sandbox");
      const customer=form.get("customer");
      if(!customer||!customers.has(customer))return missing();
      return reply({object:"billing_portal.session",id:"bps_test_fixture",customer,livemode:false,url:"https://billing.stripe.com/p/session?secret=test_fixture"});
    }
    throw Error("unexpected local provider route");
  };
  return {request,customers,sessions,subscriptions,invoices,emails,mutations,checkoutKeys,open,complete,
    get subscriptionReads(){return subscriptionReads;},
    loseNextCheckout:()=>{lostCheckout=true;},failNextExpiry:()=>{failExpire=true;},
    holdNextCheckout:()=>{let resume!:()=>void;const reached=new Promise<void>(resolve=>{entered=resolve;});release=new Promise<void>(resolve=>{resume=resolve;});return {reached,resume};}};
}

describe.skipIf(process.env.SWATCHWELL_LOCAL_INTEGRATION!=="1")("authenticated billing handler integration (real local Supabase, synthetic provider)",()=>{
  it("serializes checkout, reconciles signed events, handles retries, preserves entitlements and safely deletes only the intended account",async()=>{
    const url=process.env.SWATCHWELL_LOCAL_URL!,anon=process.env.SWATCHWELL_LOCAL_ANON_KEY!,service=process.env.SWATCHWELL_LOCAL_SERVICE_KEY!;
    expect(["localhost","127.0.0.1","[::1]"]).toContain(new URL(url).hostname);
    expect(anon).toBeTruthy();expect(service).toBeTruthy();
    const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
    const admin=createClient(url,service,options),ids:string[]=[];
    const provider=providerFixture();
    const translated={en:"Synthetic fixture",nl:"Synthetische test",fr:"Test synthétique",de:"Synthetischer Test"};
    const fixtureProfile={name:"Synthetic test business",legalForm:"Fixture legal form",address:"Test street, Belgium",enterpriseNumber:"0000000196",vatStatus:"registered",vatNumber:"BE0000000196",email:"operator@example.invalid",phone:"+32 000 00 00 00",
      effectiveDate:"2026-12-08",approvalRevision:"2026-12-08",tax:translated,paymentMethods:translated,compatibility:translated,transfers:translated,retention:translated,deviceStorage:translated};
    const signingKey=Buffer.alloc(32,7),resendWebhookSecret="whsec_"+signingKey.toString("base64");
    const values:Record<string,string>={STRIPE_CONTRACT_PROFILE:JSON.stringify(fixtureProfile),STRIPE_SANDBOX_RETURN_ORIGIN:sandboxOrigin,SUPABASE_URL:url,SUPABASE_ANON_KEY:anon,SUPABASE_SERVICE_ROLE_KEY:service,STRIPE_SECRET_KEY:testStripe,STRIPE_CHECKOUT_PRICE_ID:testPrice,STRIPE_PREMIUM_PRICE_ID:testPrice,STRIPE_CHECKOUT_TERMS_REVISION:"2026-12-08",STRIPE_WEBHOOK_SECRET:webhookSecret,RESEND_API_KEY:testResend,BILLING_CRON_SECRET:cronSecret};
    const env=(name:string)=>values[name];
    const checkout=createCheckoutHandler(createClient,env,provider.request),portal=createPortalHandler(createClient,env,provider.request),webhook=createWebhookHandler(createClient,env,provider.request),manage=createAdminSubscriptionHandler(createClient,env,provider.request),remove=createAccountDeletionHandler(createClient,env,provider.request),dunning=createDunningHandler(createClient,env,provider.request);
    const post=(body:unknown,token?:string,origin=sandboxOrigin)=>new Request(origin+"/fixture",{method:"POST",headers:{"Content-Type":"application/json",Origin:origin,...(token?{Authorization:"Bearer "+token}:{})},body:JSON.stringify(body)});
    const user=async(email:string)=>{
      const password="OnlyLocal-"+crypto.randomUUID()+"!";
      const result=await admin.auth.admin.createUser({email,password,email_confirm:true});
      expect(result.error).toBeNull();const id=result.data.user!.id;ids.push(id);
      const client=createClient(url,anon,options);
      const signed=await client.auth.signInWithPassword({email,password});
      expect(signed.error).toBeNull();return {id,email,client,token:signed.data.session!.access_token};
    };
    const paid=async(id:string)=>{
      const r=await admin.from("profiles").select("premium_source,is_premium").eq("id",id).maybeSingle();
      expect(r.error).toBeNull();return r.data;
    };
    const billing=async(id:string)=>{
      const r=await admin.from("billing_subscriptions").select("*").eq("user_id",id).maybeSingle();
      expect(r.error).toBeNull();return r.data;
    };
    const sendEvent=async(type:string,object:Row,valid=true,eventId="evt_fixture_"+crypto.randomUUID().replaceAll("-",""))=>{
      const payload=JSON.stringify({id:eventId,type,livemode:false,data:{object}});
      const timestamp=epoch(),signature=createHmac("sha256",valid?webhookSecret:"incorrect-local-secret").update(timestamp+"."+payload).digest("hex");
      return webhook(new Request("https://fixture.test/webhook",{method:"POST",body:payload,headers:{"Stripe-Signature":"t="+timestamp+",v1="+signature}}));
    };
    const expireLease=async(id:string)=>{
      const r=await admin.from("billing_operation_leases").update({lease_until:new Date(Date.now()-1000).toISOString()}).eq("user_id",id);
      expect(r.error).toBeNull();
    };
    const requestCheckout=(u:{id:string,token:string})=>checkout(post({expectedUserId:u.id},u.token));
    const delivery=createWithdrawalDeliveryHandler(()=>admin,()=>resendWebhookSecret);
    async function deliver(email:Row,eventType:"email.delivered"|"email.bounced"="email.delivered"){
      expect(email.contract_notice).toBe(true);
      const payload=JSON.stringify({type:eventType,data:{email_id:email.provider_id,from:email.from,to:email.to,subject:email.subject}});
      const id="msg_"+crypto.randomUUID(),stamp=String(epoch());
      const sig="v1,"+createHmac("sha256",signingKey).update(id+"."+stamp+"."+payload).digest("base64");
      expect((await delivery(new Request("https://fixture.test/delivery",{method:"POST",body:payload,headers:{"svix-id":id,"svix-timestamp":stamp,"svix-signature":sig}}))).status).toBe(200);
    }
    const contractEmails=()=>provider.emails.filter(e=>e.contract_notice);
    const ordinaryEmails=()=>provider.emails.filter(e=>!e.contract_notice);
    async function prepareCheckout(u:{id:string,token:string,email:string}){
      const before=provider.mutations.filter(x=>x==="create_checkout").length,count=contractEmails().length;
      expect(await status(await requestCheckout(u),200)).toEqual({status:"awaiting_contract_delivery"});
      expect(provider.mutations.filter(x=>x==="create_checkout")).toHaveLength(before);
      expect(contractEmails()).toHaveLength(count+1);
      expect(await status(await requestCheckout(u),200)).toEqual({status:"awaiting_contract_delivery"});
      expect(contractEmails()).toHaveLength(count+1);
      const email=contractEmails().at(-1)!;
      expect(email.to).toEqual([u.email]);expect(email.text).toContain("https://swatchwell.app/withdraw");
      await deliver(email);
    }
    const status=async(response:Response,expected:number)=>{
      const body=await response.json();expect(response.status,JSON.stringify(body)).toBe(expected);return body;
    };
    try{
      const a=await user("billing-a-"+crypto.randomUUID()+"@example.test"),b=await user("billing-b-"+crypto.randomUUID()+"@example.test");
      // This allowlisted identity exists only in the disposable local stack;
      // createUser does not send an email, and every provider request is mocked.
      const operator=await user("hello@veyca.dev");
      expect((await operator.client.rpc("is_admin")).data).toBe(true);
      expect((await a.client.rpc("is_admin")).data).toBe(false);
      expect((await checkout(post({expectedUserId:a.id}))).status).toBe(401);
      expect((await checkout(post({expectedUserId:b.id},a.token))).status).toBe(409);
      expect(provider.mutations).toEqual([]);
      expect((await checkout(post({expectedUserId:a.id},a.token,"https://swatchwell.app"))).status).toBe(403);
      expect((await portal(post({expectedUserId:a.id},a.token,"https://swatchwell.veyca.dev"))).status).toBe(403);
      delete values.STRIPE_SANDBOX_RETURN_ORIGIN;
      expect((await requestCheckout(a)).status).toBe(403);
      values.STRIPE_SANDBOX_RETURN_ORIGIN=sandboxOrigin;
      expect(provider.mutations).toEqual([]);

      const savedProfile=values.STRIPE_CONTRACT_PROFILE;delete values.STRIPE_CONTRACT_PROFILE;
      expect((await requestCheckout(a)).status).toBe(503);expect(provider.mutations).toEqual([]);
      values.STRIPE_CONTRACT_PROFILE=savedProfile;
      await prepareCheckout(a);
      const pause=provider.holdNextCheckout(),first=requestCheckout(a);
      let gate:ReturnType<typeof setTimeout>|undefined;
      try{
        await Promise.race([pause.reached,new Promise<never>((_,reject)=>{gate=setTimeout(()=>reject(Error("checkout never reached provider")),10000);})]);
        expect((await requestCheckout(a)).status).toBe(409);
      }finally{if(gate)clearTimeout(gate);pause.resume();}
      const initial=await status(await first,200);
      const reused=await status(await requestCheckout(a),200);
      expect(reused.url).toBe(initial.url);
      expect(provider.mutations.filter(x=>x==="create_checkout")).toHaveLength(1);
      const sessionA=[...provider.sessions.values()][0];
      const customerA=sessionA.customer;
      expect((await paid(a.id))?.is_premium).toBe(false);
      const subA=provider.complete(sessionA.id);
      expect((await sendEvent("customer.subscription.created",subA,false)).status).toBe(400);
      expect(await billing(a.id)).toBeNull();
      // Real Stripe delayed-payment methods can report an active subscription
      // before the initial invoice is paid. Persist a local incomplete state
      // so the customer can still manage/cancel it, but never grant Premium.
      const firstInvoice=provider.invoices.get(sessionA.invoice)!;
      const settled={...firstInvoice};
      sessionA.payment_status="unpaid";
      Object.assign(firstInvoice,{status:"open",amount_paid:0,amount_remaining:299,status_transitions:{paid_at:null}});
      const beforePendingMail=contractEmails().length;
      expect((await sendEvent("customer.subscription.created",subA)).status).toBe(200);
      expect((await billing(a.id))?.status).toBe("incomplete");
      expect((await paid(a.id))?.is_premium).toBe(false);
      expect((await sendEvent("checkout.session.completed",sessionA)).status).toBe(200);
      expect(contractEmails()).toHaveLength(beforePendingMail);
      subA.status="past_due";
      const beforeFailedCheckout=provider.subscriptionReads;
      expect((await sendEvent("checkout.session.async_payment_failed",{...sessionA,subscription:null})).status).toBe(200);
      expect(provider.subscriptionReads).toBe(beforeFailedCheckout);
      expect((await sendEvent("checkout.session.async_payment_failed",sessionA)).status).toBe(200);
      expect(provider.subscriptionReads).toBe(beforeFailedCheckout+1);
      expect(contractEmails()).toHaveLength(beforePendingMail);
      expect((await paid(a.id))?.is_premium).toBe(false);
      expect((await sendEvent("invoice.payment_failed",firstInvoice)).status).toBe(200);
      expect((await billing(a.id))?.status).toBe("incomplete");
      expect((await paid(a.id))?.is_premium).toBe(false);
      expect((await requestCheckout(a)).status).toBe(409);
      expect((await status(await portal(post({expectedUserId:a.id},a.token)),200)).url).toBe("https://billing.stripe.com/p/session?secret=test_fixture");
      subA.status="active";
      sessionA.payment_status="paid";
      Object.assign(firstInvoice,settled);
      const pre=contractEmails().length,eventId="evt_fixture_missing_resend";
      const paidCheckoutEvent="checkout.session.async_payment_succeeded";
      // Persist the confirmation even when mail configuration is unavailable.
      // Paid entitlement must not be held hostage by a mail outage.
      delete values.RESEND_API_KEY;
      expect((await sendEvent(paidCheckoutEvent,sessionA,true,eventId)).status).toBe(503);
      expect(contractEmails()).toHaveLength(pre);
      expect((await paid(a.id))?.premium_source).toBe("subscription");
      expect((await admin.rpc("contract_notice_health")).data).toBe(false);
      values.RESEND_API_KEY=testResend;
      const beforeBlocked=provider.mutations.length;
      expect((await requestCheckout(b)).status).toBe(503);
      expect(provider.mutations).toHaveLength(beforeBlocked);
      const review=await operator.client.rpc("admin_contract_cases",{p_actor:operator.id});
      expect(review.error).toBeNull();expect(review.data).toEqual([expect.objectContaining({kind:"incident",state:"unverified_payment",id:"false:"+eventId,reference:subA.id})]);
      expect((await b.client.rpc("admin_contract_cases",{p_actor:b.id})).error).not.toBeNull();
      // Independent retry claims the already staged exact confirmation.
      expect(await retryContractNotices(admin,testResend,provider.request,Date.now()+30000)).toEqual({ok:true,attempted:1});
      expect(contractEmails()).toHaveLength(pre+1);
      const confirmation=contractEmails().at(-1)!;expect(confirmation.text).toContain("in_fixture_");
      expect(confirmation.text).toContain(sessionA.id);expect(confirmation.to).toEqual([a.email]);
      await deliver(confirmation);
      expect((await sendEvent(paidCheckoutEvent,sessionA,true,eventId)).status).toBe(200);
      expect((await admin.rpc("contract_notice_health")).data).toBe(true);
      expect((await operator.client.rpc("admin_contract_cases",{p_actor:operator.id})).data).toEqual([]);
      // An older Checkout snapshot can arrive after the signed settlement event.
      expect((await sendEvent("checkout.session.completed",{...sessionA,payment_status:"unpaid"})).status).toBe(200);
      expect((await sendEvent("checkout.session.async_payment_failed",{...sessionA,payment_status:"unpaid"})).status).toBe(200);
      expect(contractEmails()).toHaveLength(pre+1);
      expect((await paid(a.id))?.premium_source).toBe("subscription");
      expect((await billing(a.id))?.stripe_subscription_id).toBe(subA.id);
      expect(Date.parse((await billing(a.id))?.current_period_end)).toBe(subA.items.data[0].current_period_end*1000);
      expect((await requestCheckout(a)).status).toBe(409);
      expect((await status(await portal(post({expectedUserId:a.id},a.token)),200)).url).toBe("https://billing.stripe.com/p/session?secret=test_fixture");
      expect((await portal(post({expectedUserId:a.id},b.token))).status).toBe(409);
      // Real sandbox portal uses the flexible shape: cancel_at is populated,
      // but cancel_at_period_end remains false. The application projection
      // must still show pending cancellation and retain paid entitlement.
      subA.cancel_at=subA.items.data[0].current_period_end;
      expect(subA.cancel_at_period_end).toBe(false);
      expect((await sendEvent("customer.subscription.updated",subA)).status).toBe(200);
      expect((await billing(a.id))?.cancel_at_period_end).toBe(true);
      expect((await paid(a.id))?.is_premium).toBe(true);
      const mutation={userId:a.id,expectedActorId:operator.id,expectedSubscriptionId:subA.id,action:"cancel_at_period_end"};
      expect((await manage(post({...mutation,expectedActorId:a.id},a.token))).status).toBe(403);
      // The exact API resume operation was also exercised on the genuine
      // sandbox subscription and cleared the explicit cancellation timestamp.
      await status(await manage(post({...mutation,action:"resume"},operator.token)),200);
      expect(subA.cancel_at).toBeNull();
      expect((await billing(a.id))?.cancel_at_period_end).toBe(false);
      await status(await manage(post(mutation,operator.token)),200);
      expect((await billing(a.id))?.cancel_at_period_end).toBe(true);
      expect((await paid(a.id))?.is_premium).toBe(true);
      await status(await manage(post({...mutation,action:"resume"},operator.token)),200);
      expect((await billing(a.id))?.cancel_at_period_end).toBe(false);

      subA.status="past_due";
      expect((await sendEvent("invoice.payment_failed",{object:"invoice",customer:customerA,parent:{subscription_details:{subscription:subA.id}}})).status).toBe(200);
      expect((await paid(a.id))?.is_premium).toBe(true);
      expect((await billing(a.id))?.failed_at).toBeTruthy();
      const reminder=await status(await dunning(post({},cronSecret)),200);
      expect(reminder.reminders).toBe(1);
      expect(ordinaryEmails()).toHaveLength(1);
      expect(ordinaryEmails()[0].to).toEqual([a.email]);
      expect((await billing(a.id))?.last_dunning_email_at).toBeTruthy();
      await status(await dunning(post({},cronSecret)),200);
      expect(ordinaryEmails()).toHaveLength(1);
      // Payment recovered at Stripe, but the recovery webhook has not arrived.
      // The persisted six-day failure would have triggered the old cancellation logic.
      const staleAt = new Date(Date.now() - 6 * 86400000).toISOString();
      const staleRow = await admin.from("billing_subscriptions").update({failed_at: staleAt})
        .eq("user_id", a.id).eq("stripe_subscription_id", subA.id).select("status").single();
      expect(staleRow.error).toBeNull();
      expect(staleRow.data?.status).toBe("past_due");
      subA.status = "active";
      const mutationsBeforeRecovery = [...provider.mutations];
      const recovered = await status(await dunning(post({},cronSecret)),200);
      expect(recovered).toMatchObject({reconciled:1, reminders:0, failures:0});
      expect(provider.mutations).toEqual(mutationsBeforeRecovery);
      expect(ordinaryEmails()).toHaveLength(1);
      expect(await billing(a.id)).toMatchObject({stripe_subscription_id:subA.id, status:"active", failed_at:null});
      expect((await paid(a.id))?.is_premium).toBe(true);
      expect((await sendEvent("customer.subscription.updated",subA)).status).toBe(200);
      expect((await billing(a.id))?.failed_at).toBeNull();
      await status(await manage(post({...mutation,action:"cancel_now"},operator.token)),200);
      expect((await paid(a.id))?.is_premium).toBe(false);
      await prepareCheckout(a);
      const newCheckout=await status(await requestCheckout(a),200);
      expect(newCheckout.url).not.toBe(initial.url);
      const nextSession=[...provider.sessions.values()].find(s=>s.customer===customerA&&s.status==="open")!;
      const subNew=provider.complete(nextSession.id);
      // Initial invoice event can arrive before the checkout completion event.
      const beforeInvoice=contractEmails().length;
      expect((await sendEvent("invoice.paid",provider.invoices.get(nextSession.invoice)!)).status).toBe(200);
      expect(contractEmails()).toHaveLength(beforeInvoice+1);await deliver(contractEmails().at(-1)!);
      expect((await sendEvent("checkout.session.completed",nextSession)).status).toBe(200);
      expect(contractEmails()).toHaveLength(beforeInvoice+1);
      expect((await sendEvent("customer.subscription.created",subNew)).status).toBe(200);
      expect((await sendEvent("customer.subscription.deleted",subA)).status).toBe(200);
      expect((await billing(a.id))?.stripe_subscription_id).toBe(subNew.id);
      expect((await paid(a.id))?.is_premium).toBe(true);
      expect((await manage(post({...mutation,action:"cancel_now"},operator.token))).status).toBe(409);
      expect(subNew.status).toBe("active");

      await prepareCheckout(b);
      provider.loseNextCheckout();
      expect((await requestCheckout(b)).status).toBe(502);
      expect((await requestCheckout(b)).status).toBe(409);
      await expireLease(b.id);
      const count=provider.mutations.filter(x=>x==="create_checkout").length;
      await status(await requestCheckout(b),200);
      expect(provider.mutations.filter(x=>x==="create_checkout")).toHaveLength(count);
      const customerB=[...provider.customers.values()].find(c=>c.metadata?.user_id===b.id)!;
      expect(customerB.id).not.toBe(customerA);

      const photoA=a.id+"/fixture.png",photoB=b.id+"/fixture.png";
      expect((await a.client.storage.from("wardrobe-photos").upload(photoA,image())).error).toBeNull();
      expect((await b.client.storage.from("wardrobe-photos").upload(photoB,image())).error).toBeNull();
      // A previously issued checkout URL can still be open even when there
      // is a paid subscription (e.g. historical race). It must be expired.
      const abandoned=provider.open(customerA,a.id);
      await status(await remove(post({action:"request",expectedUserId:a.id},a.token)),200);
      expect((await remove(post({action:"request",expectedUserId:a.id},a.token))).status).toBe(429);
      const email=provider.emails.at(-1)!;
      expect(email.to).toEqual([a.email]);
      const token=email.html.match(/token=([a-f0-9]{64})/)[1];
      provider.failNextExpiry();
      expect((await remove(post({action:"confirm",token}))).status).toBe(502);
      expect((await paid(a.id))?.is_premium).toBe(true);
      expect(provider.customers.get(customerA)?.deleted).not.toBe(true);
      expect((await a.client.storage.from("wardrobe-photos").download(photoA)).error).toBeNull();
      expect((await requestCheckout(a)).status).toBe(409);
      expect((await a.client.storage.from("wardrobe-photos").upload(a.id+"/blocked.png",image())).error).not.toBeNull();
      await expireLease(a.id);
      const result=await status(await remove(post({action:"confirm",token})),200);
      expect(result).toEqual({success:true,userId:a.id});
      expect(abandoned.status).toBe("expired");
      expect(provider.customers.get(customerA)?.deleted).toBe(true);
      expect(subNew.status).toBe("canceled");
      expect(provider.mutations.indexOf("expire_checkout")).toBeLessThan(provider.mutations.indexOf("delete_customer"));
      expect(await paid(a.id)).toBeNull();expect(await billing(a.id)).toBeNull();
      expect((await admin.from("billing_customers").select("user_id").eq("user_id",a.id)).data).toEqual([]);
      expect((await admin.storage.from("wardrobe-photos").list(a.id)).data).toEqual([]);
      expect((await a.client.storage.from("wardrobe-photos").upload(a.id+"/after-delete.png",image())).error).not.toBeNull();
      expect((await sendEvent("customer.subscription.deleted",subNew)).status).toBe(200);
      expect(await paid(a.id)).toBeNull();
      expect((await paid(b.id))?.is_premium).toBe(false);
      expect(provider.customers.get(customerB.id)?.deleted).not.toBe(true);
      expect((await b.client.storage.from("wardrobe-photos").download(photoB)).error).toBeNull();
      expect((await paid(operator.id))?.premium_source).toBe("admin");

      {
        // Recovery is a separate immutable mail generation, not a new Stripe
        // request identity. Exercise the actual HTTP/RPC/signed-delivery path.
        const recover=await user("billing-recovery-"+crypto.randomUUID()+"@example.test");
        const mailCount=contractEmails().length,checkoutCount=provider.mutations.filter(x=>x==="create_checkout").length,keyCount=provider.checkoutKeys.length;
        expect(await status(await requestCheckout(recover),200)).toEqual({status:"awaiting_contract_delivery"});
        const original=contractEmails().at(-1)!;
        expect(original.to).toEqual([recover.email]);await deliver(original,"email.bounced");
        expect(await status(await requestCheckout(recover),200)).toEqual({status:"contract_delivery_failed"});
        expect(contractEmails()).toHaveLength(mailCount+1);
        const oldQueue=await operator.client.rpc("admin_checkout_recovery_requests",{p_actor:operator.id});
        expect(oldQueue.error).toBeNull();const oldProposal=oldQueue.data.find((x:Row)=>x.recipient===recover.email)!;
        expect(oldProposal.reason).toBe("delivery_repaired");
        expect((await recover.client.rpc("admin_checkout_recovery_requests",{p_actor:recover.id})).error).not.toBeNull();
        expect((await recover.client.rpc("update_my_profile",{p_first_name:null,p_last_name:null,p_language:"fr"})).error).toBeNull();
        expect(await status(await requestCheckout(recover),200)).toEqual({status:"contract_recovery_required"});
        const newQueue=await operator.client.rpc("admin_checkout_recovery_requests",{p_actor:operator.id});
        expect(newQueue.error).toBeNull();const proposal=newQueue.data.find((x:Row)=>x.recipient===recover.email)!;
        expect(proposal.version).not.toBe(oldProposal.version);expect(proposal.language).toBe("fr");expect(proposal.reason).toBe("delivery_repaired");
        const approval=(v:string)=>operator.client.rpc("admin_approve_checkout_recovery_request",{p_actor:operator.id,p_root:proposal.root_attempt,p_livemode:false,p_version:v,p_evidence:"LOCAL-REPAIR-001",p_confirmed:true});
        expect((await approval(oldProposal.version)).data).toBe("conflict");
        expect((await approval(proposal.version)).data).toBe("approved");
        expect((await approval(proposal.version)).data).toBe("conflict");
        expect(await status(await requestCheckout(recover),200)).toEqual({status:"awaiting_contract_delivery"});
        expect(contractEmails()).toHaveLength(mailCount+2);const replacement=contractEmails().at(-1)!;
        expect(replacement.provider_id).not.toBe(original.provider_id);expect(replacement.to).toEqual([recover.email]);
        await deliver(original); // old late event must not unlock the new generation
        expect(await status(await requestCheckout(recover),200)).toEqual({status:"awaiting_contract_delivery"});
        expect(provider.mutations.filter(x=>x==="create_checkout")).toHaveLength(checkoutCount);
        expect(contractEmails()).toHaveLength(mailCount+2);
        await deliver(replacement);
        const recovered=await status(await requestCheckout(recover),200);
        const recoveredCustomer=[...provider.customers.values()].find(c=>c.metadata?.user_id===recover.id)!;
        const stableKey="swatchwell-checkout-v2-"+recoveredCustomer.id+"-first";
        expect(proposal.root_attempt).toBe(await contractAttemptDigest(stableKey));
        expect(provider.checkoutKeys.slice(keyCount)).toEqual([stableKey]);
        const recoveredSession=[...provider.sessions.values()].find(x=>x.url===recovered.url)!;
        expect(recoveredSession.metadata.contract_attempt).not.toBe(proposal.root_attempt);
        expect(recoveredSession.metadata.contract_sha256).toBe(proposal.packet_sha256);
        expect(await status(await requestCheckout(recover),200)).toEqual(recovered);
        expect(provider.mutations.filter(x=>x==="create_checkout")).toHaveLength(checkoutCount+1);
        provider.complete(recoveredSession.id);
        expect((await sendEvent("checkout.session.completed",recoveredSession)).status).toBe(200);
        expect((await paid(recover.id))?.is_premium).toBe(true);
        const recoveryConfirmation=contractEmails().at(-1)!;
        expect(recoveryConfirmation.to).toEqual([recover.email]);expect(recoveryConfirmation.text).toContain(recoveredSession.id);
        await deliver(recoveryConfirmation);
        expect((await sendEvent("checkout.session.completed",recoveredSession)).status).toBe(200);
        expect(contractEmails()).toHaveLength(mailCount+3);
        expect((await admin.rpc("contract_notice_health")).data).toBe(true);
      }
    }finally{
      for(const id of ids){
        await admin.storage.from("wardrobe-photos").remove([id+"/fixture.png",id+"/blocked.png",id+"/after-delete.png"]);
        await admin.auth.admin.deleteUser(id);
      }
    }
  },120000);
});
