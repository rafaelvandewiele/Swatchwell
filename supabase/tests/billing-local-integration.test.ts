import { describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { readBillingSnapshot, applyBillingSnapshot, reconcileBilling } from "../functions/_shared/billing-sync.mjs";
import { cleanupStripeAccount } from "../functions/_shared/account-billing-cleanup.ts";
import { collectStorageObjectPaths } from "../functions/_shared/storage-cleanup.ts";

const enabled=process.env.SWATCHWELL_LOCAL_INTEGRATION==="1"&&process.env.SWATCHWELL_LOCAL_BILLING==="1";
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
function clients(){
  // Refuse to run against a hosted project, even with an opt-in environment flag.
  const url=process.env.SWATCHWELL_LOCAL_URL!;
  const parsed=new URL(url);
  if(parsed.protocol!=="http:"||!["localhost","127.0.0.1","[::1]"].includes(parsed.hostname)||parsed.username||parsed.password)throw Error("Disposable loopback Supabase required");
  const anon=process.env.SWATCHWELL_LOCAL_ANON_KEY!,service=process.env.SWATCHWELL_LOCAL_SERVICE_KEY!;
  if(!anon||!service||anon===service)throw Error("Separate local keys required");
  return {admin:createClient(url,service,options),writer:createClient(url,service,options),anonymous:createClient(url,anon,options),user:()=>createClient(url,anon,options)};
}
type Client=ReturnType<typeof createClient>;
async function syntheticUser(admin:Client,client:Client){
  const email="billing-local-"+crypto.randomUUID()+"@example.com",password="LocalOnly-"+crypto.randomUUID()+"!";
  const created=await admin.auth.admin.createUser({email,password,email_confirm:true});
  expect(created.error).toBeNull();
  const login=await client.auth.signInWithPassword({email,password});
  expect(login.error).toBeNull();
  const id=login.data.user!.id;
  expect(id).toBe(created.data.user!.id);
  return id;
}
const fixtureKey="sk_test_fixture_only",price="price_local_fixture";
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json"}});
function provider(userId:string,customerId:string,rows:Record<string,unknown>[],customerOverride:Record<string,unknown>={}):typeof fetch{
  return async(input,init)=>{
    const url=new URL(String(input));
    // No real Stripe requests: every response is generated here and every
    // unexpected method/path is rejected, including all mutation requests.
    expect(url.origin).toBe("https://api.stripe.com");
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer "+fixtureKey);
    expect(init?.method??"GET").toBe("GET");
    if(url.pathname==="/v1/customers/"+customerId)return reply({object:"customer",id:customerId,livemode:false,metadata:{user_id:userId},...customerOverride});
    if(url.pathname==="/v1/subscriptions"&&url.searchParams.get("customer")===customerId&&url.searchParams.get("status")==="all"&&url.searchParams.get("limit")==="100")return reply({object:"list",has_more:false,data:rows});
    throw Error("Unexpected synthetic provider request");
  };
}
function subscription(userId:string,customerId:string,id:string,status:string,created=Math.floor(Date.now()/1000)-60){
  return {id,object:"subscription",livemode:false,customer:customerId,metadata:{user_id:userId},created,status,cancel_at_period_end:false,items:{has_more:false,data:[{quantity:1,price:{object:"price",livemode:false,id:price,currency:"eur",unit_amount:299,recurring:{interval:"month",interval_count:1}},current_period_start:created,current_period_end:created+2592000}]}};
}
describe.skipIf(!enabled)("local billing integration (no real provider calls)",()=>{
  it("enforces real RPC permissions, atomic entitlement updates, concurrent CAS, grace and replacement subscriptions",async()=>{
    const {admin,writer,anonymous,user}=clients();
    const owner=user(),other=user();
    const id=await syntheticUser(admin,owner),otherId=await syntheticUser(admin,other);
    const suffix=crypto.randomUUID().replaceAll("-",""),customerId="cus_"+suffix,subId="sub_"+suffix,replacementId=subId+"_replacement";
    const active=subscription(id,customerId,subId,"active");
    const pastDue={...active,status:"past_due"},canceled={...active,status:"canceled"};
    const activeProvider=provider(id,customerId,[active]);
    const args={p_user_id:id,p_customer_id:customerId,p_expected_subscription_id:null,p_expected_updated_at:null,p_projection:{stripe_subscription_id:subId,stripe_price_id:price,status:"active",current_period_start:new Date(active.created*1000).toISOString(),current_period_end:new Date((active.created+2592000)*1000).toISOString(),cancel_at_period_end:false}};
    const source=async()=>{
      const result=await owner.from("profiles").select("premium_source,is_premium").eq("id",id).single();
      expect(result.error).toBeNull();return result.data;
    };
    const read=async()=>{
      const result=await admin.from("billing_subscriptions").select("*").eq("user_id",id).maybeSingle();
      expect(result.error).toBeNull();return result.data;
    };
    const snapshot=(row:Record<string,unknown>,client=admin)=>readBillingSnapshot(client,fixtureKey,id,customerId,subId,price,provider(id,customerId,[row]));
    const reconcile=(row:Record<string,unknown>)=>reconcileBilling(admin,fixtureKey,id,customerId,subId,price,provider(id,customerId,[row]));
    for(const client of [anonymous,owner,other]){
      expect((await client.rpc("apply_billing_projection",args)).error).not.toBeNull();
      expect((await client.rpc("mark_billing_reminder_sent",{p_user_id:id,p_subscription_id:subId,p_expected_updated_at:new Date().toISOString()})).error).not.toBeNull();
    }
    expect((await admin.rpc("apply_billing_projection",args)).data).toEqual({status:"missing_mapping"});
    expect(await source()).toMatchObject({premium_source:"none",is_premium:false});
    expect((await admin.from("billing_customers").insert({user_id:id,stripe_customer_id:customerId})).error).toBeNull();
    expect((await owner.from("billing_customers").select("stripe_customer_id")).error).not.toBeNull();
    await expect(readBillingSnapshot(admin,fixtureKey,id,customerId,subId,price,provider(id,customerId,[active],{livemode:true}))).rejects.toThrow("customer_owner_or_mode");
    await expect(readBillingSnapshot(admin,fixtureKey,id,customerId,subId,"price_other",activeProvider)).rejects.toThrow("price");
    expect(await read()).toBeNull();

    // Two actual HTTP clients see the same missing row. Exactly one RPC wins.
    const [a,b]=await Promise.all([snapshot(active),snapshot(active,writer)]);
    expect(a.previous).toBeNull();expect(b.previous).toBeNull();
    const contenders=await Promise.allSettled([applyBillingSnapshot(admin,a),applyBillingSnapshot(writer,b)]);
    expect(contenders.filter(x=>x.status==="fulfilled")).toHaveLength(1);
    const loser=contenders.find(x=>x.status==="rejected");
    expect(loser?.status==="rejected"&&String(loser.reason)).toContain("projection_conflict_retry");
    expect(await source()).toMatchObject({premium_source:"subscription",is_premium:true});
    const first=await read();expect(first).toMatchObject({status:"active",stripe_subscription_id:subId});
    expect((await owner.from("billing_subscriptions").select("stripe_subscription_id")).data).toEqual([{stripe_subscription_id:subId}]);
    expect((await other.from("billing_subscriptions").select("stripe_subscription_id")).data).toEqual([]);
    expect((await owner.from("billing_subscriptions").update({status:"canceled"}).eq("user_id",id)).error).not.toBeNull();
    expect((await other.rpc("apply_billing_projection",{...args,p_user_id:otherId})).error).not.toBeNull();

    // A late failure cannot overwrite a freshly applied successful snapshot.
    const staleFailure=await snapshot(pastDue),freshSuccess=await snapshot(active,writer);
    const recovered=await applyBillingSnapshot(writer,freshSuccess);
    expect(recovered.updated_at).not.toBe(first.updated_at);
    await expect(applyBillingSnapshot(admin,staleFailure)).rejects.toThrow("projection_conflict_retry");
    expect((await read()).status).toBe("active");

    const overdue=await reconcile(pastDue);
    expect(overdue.failed_at).toBeTruthy();expect(overdue.entitled).toBe(true);
    const reminderArgs={p_user_id:id,p_subscription_id:subId,p_expected_updated_at:overdue.updated_at};
    expect((await admin.rpc("mark_billing_reminder_sent",{...reminderArgs,p_expected_updated_at:recovered.updated_at})).data).toBe(false);
    const marks=await Promise.all([admin.rpc("mark_billing_reminder_sent",reminderArgs),writer.rpc("mark_billing_reminder_sent",reminderArgs)]);
    expect(marks.every(x=>x.error===null)).toBe(true);
    expect(marks.map(x=>x.data).sort()).toEqual([false,true]);
    const marked=await read();expect(marked.last_dunning_email_at).toBeTruthy();
    expect((await admin.rpc("mark_billing_reminder_sent",{...reminderArgs,p_expected_updated_at:marked.updated_at})).data).toBe(false);
    const repeat=await reconcile({...pastDue,status:"unpaid"});
    expect(repeat.failed_at).toBe(overdue.failed_at);
    expect(repeat.last_dunning_email_at).toBe(marked.last_dunning_email_at);
    // Set an old failure clock only on this disposable fixture.
    expect((await admin.from("billing_subscriptions").update({failed_at:new Date(Date.now()-6*86400000).toISOString(),updated_at:new Date().toISOString()}).eq("user_id",id)).error).toBeNull();
    const expired=await reconcile({...pastDue,status:"unpaid"});
    expect(expired.entitled).toBe(false);
    expect(await source()).toMatchObject({premium_source:"none",is_premium:false});
    expect((await admin.rpc("mark_billing_reminder_sent",{...reminderArgs,p_expected_updated_at:expired.updated_at})).data).toBe(false);

    // Manual Premium is preserved even when the provider cancels the subscription.
    expect((await admin.from("profiles").update({premium_source:"admin"}).eq("id",id)).error).toBeNull();
    expect((await reconcile(canceled)).entitled).toBe(false);
    expect(await source()).toMatchObject({premium_source:"admin",is_premium:true});
    const replacement=subscription(id,customerId,replacementId,"active",active.created+1);
    const updated=await reconcileBilling(admin,fixtureKey,id,customerId,subId,price,provider(id,customerId,[canceled,replacement]));
    expect(updated).toMatchObject({stripe_subscription_id:replacementId,status:"active",failed_at:null,last_dunning_email_at:null,entitled:true});
    expect(await source()).toMatchObject({premium_source:"admin",is_premium:true});
    // A stale event for the previous subscription still projects the current one.
    expect((await reconcileBilling(admin,fixtureKey,id,customerId,subId,price,provider(id,customerId,[canceled,replacement]))).stripe_subscription_id).toBe(replacementId);
    expect((await admin.from("billing_subscriptions").select("id").eq("user_id",otherId)).data).toEqual([]);
  },90000);

  it("deletes only a synthetic account after paginated private storage cleanup and rejects its old session",async()=>{
    const {admin,user}=clients(),owner=user(),other=user();
    const id=await syntheticUser(admin,owner),otherId=await syntheticUser(admin,other);
    const suffix=crypto.randomUUID().replaceAll("-",""),customerId="cus_"+suffix,subId="sub_"+suffix;
    expect((await admin.from("billing_customers").insert({user_id:id,stripe_customer_id:customerId})).error).toBeNull();
    expect((await admin.from("billing_subscriptions").insert({user_id:id,stripe_subscription_id:subId,stripe_price_id:price,status:"canceled"})).error).toBeNull();
    expect((await admin.from("account_deletion_requests").insert({user_id:id,token_hash:"synthetic-"+suffix,expires_at:new Date(Date.now()+1800000).toISOString()})).error).toBeNull();
    expect((await admin.from("user_style_data").insert({user_id:id,wardrobe:[],saved_outfits:[]})).error).toBeNull();
    const pixel=Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2i8AAAAASUVORK5CYII=","base64"));
    const ownPaths=[id+"/front.png",id+"/nested/back.png",id+"/nested/side.png"],foreignPath=otherId+"/keep.png";
    for(const path of ownPaths)expect((await owner.storage.from("wardrobe-photos").upload(path,pixel,{contentType:"image/png"})).error).toBeNull();
    expect((await other.storage.from("wardrobe-photos").upload(foreignPath,pixel,{contentType:"image/png"})).error).toBeNull();
    const session=(await owner.auth.getSession()).data.session!;
    expect(session.user.id).toBe(id);
    const bucket=admin.storage.from("wardrobe-photos");
    const enumerate=()=>collectStorageObjectPaths(id,async(directory,page)=>bucket.list(directory,{...page,sortBy:{column:"name",order:"asc"}}),1);
    expect((await enumerate()).sort()).toEqual(ownPaths.sort());
    // Stripe account cleanup is exercised through a strict in-memory provider.
    // No real customer, card, invoice, email or payment is used.
    const calls:string[]=[];
    const customer={object:"customer",id:customerId,livemode:false,metadata:{user_id:id}};
    const ownedSubscription={object:"subscription",id:subId,livemode:false,customer:customerId,metadata:{user_id:id}};
    const request:typeof fetch=async(input,init)=>{
      const url=new URL(String(input)),method=init?.method??"GET";
      expect(url.origin).toBe("https://api.stripe.com");
      expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer "+fixtureKey);
      calls.push(method+" "+url.pathname);
      if(method==="GET"&&url.pathname==="/v1/subscriptions/"+subId)return reply(ownedSubscription);
      if(method==="GET"&&url.pathname==="/v1/customers/"+customerId)return reply(customer);
      if(method==="DELETE"&&url.pathname==="/v1/customers/"+customerId)return reply({object:"customer",id:customerId,deleted:true});
      throw Error("Unexpected synthetic cleanup request");
    };
    await cleanupStripeAccount({accountId:id,customerId,subscriptionId:subId,stripeKey:fixtureKey},request);
    expect(calls).toEqual(["GET /v1/subscriptions/"+subId,"GET /v1/customers/"+customerId,"DELETE /v1/customers/"+customerId]);
    expect((await bucket.remove(ownPaths)).error).toBeNull();
    expect(await enumerate()).toEqual([]);
    expect((await admin.auth.admin.deleteUser(id)).error).toBeNull();
    for(const [table,column] of [["profiles","id"],["billing_customers","user_id"],["billing_subscriptions","user_id"],["account_deletion_requests","user_id"],["user_style_data","user_id"]]){
      const result=await admin.from(table).select(column).eq(column,id);
      expect(result.error).toBeNull();expect(result.data).toEqual([]);
    }
    // A captured JWT cannot resurrect wardrobe data or an object after erasure.
    const url=process.env.SWATCHWELL_LOCAL_URL!,anon=process.env.SWATCHWELL_LOCAL_ANON_KEY!;
    const stale=createClient(url,anon,{accessToken:async()=>session.access_token});
    expect((await stale.storage.from("wardrobe-photos").upload(id+"/resurrect.png",pixel,{contentType:"image/png"})).error).not.toBeNull();
    expect((await stale.from("user_style_data").insert({user_id:id,wardrobe:[],saved_outfits:[]})).error).not.toBeNull();
    expect(await enumerate()).toEqual([]);
    expect((await other.from("profiles").select("id").eq("id",otherId).single()).data?.id).toBe(otherId);
    expect((await other.storage.from("wardrobe-photos").download(foreignPath)).error).toBeNull();
  },90000);
});
