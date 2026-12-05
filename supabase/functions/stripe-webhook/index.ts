import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { verifyStripeSignature } from "../_shared/stripe-signature.ts";
import { eventTarget, chooseCurrentSubscription, subscriptionProjection, stripeKeyMode, record } from "../_shared/billing-reconcile.mjs";

const reply=(body:string,status=200)=>new Response(body,{status,headers:{"Cache-Control":"no-store","Content-Type":"text/plain; charset=utf-8"}});
const MAX_PAYLOAD=2_000_000;
function assertDb(error:unknown,operation:string){if(error)throw new Error(operation);}
function nextVersion(previous:string|null):string{
  const time=Date.now();
  const prior=previous===null?0:Date.parse(previous);
  if(!Number.isFinite(prior))throw new Error("invalid_projection_version");
  return new Date(Math.max(time,prior+1)).toISOString();
}

Deno.serve(async(req)=>{
  if(req.method!=="POST")return reply("Method not allowed",405);
  const secret=Deno.env.get("STRIPE_WEBHOOK_SECRET"),url=Deno.env.get("SUPABASE_URL"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),stripeKey=Deno.env.get("STRIPE_SECRET_KEY");
  const configuredPrice=Deno.env.get("STRIPE_PREMIUM_PRICE_ID")||null;
  if(!secret||!url||!service||!stripeKey||stripeKeyMode(stripeKey)===null)return reply("Billing webhook is not configured",503);
  if(Number(req.headers.get("content-length"))>MAX_PAYLOAD)return reply("Payload too large",413);
  const payload=await req.text();
  if(new TextEncoder().encode(payload).length>MAX_PAYLOAD)return reply("Payload too large",413);
  if(!await verifyStripeSignature(payload,req.headers.get("Stripe-Signature")??"",secret))return reply("Invalid signature",400);

  let event;
  try{
    event=JSON.parse(payload);
    if(!record(event)||typeof event.id!=="string"||!event.id.startsWith("evt_")||typeof event.type!=="string"||!record(event.data?.object)||typeof event.livemode!=="boolean"||event.livemode!==stripeKeyMode(stripeKey))return reply("Invalid event or Stripe mode",400);
  }catch{return reply("Invalid JSON",400);}

  try{
    const target=eventTarget(event);
    if(!target)return reply("Received");
    const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
    const loadStripe=async(path:string)=>{
      const response=await fetch("https://api.stripe.com/v1/"+path,{headers:{Authorization:"Bearer "+stripeKey},signal:AbortSignal.timeout(12000)});
      if(!response.ok)throw new Error("stripe_read_failed");
      return await response.json();
    };
    const {data:mapping,error:mappingError}=await admin.from("billing_customers").select("user_id").eq("stripe_customer_id",target.customerId).maybeSingle();
    assertDb(mappingError,"mapping_read_failed");
    if(!mapping){
      // Never recreate or overwrite account mappings from an event. A delayed
      // event for an already deleted account or unrelated customer is harmless.
      const customer=await loadStripe("customers/"+encodeURIComponent(target.customerId));
      if(customer?.id!==target.customerId)throw new Error("customer_identity_mismatch");
      const owner=record(customer.metadata)?.user_id;
      if(customer.deleted===true||typeof owner!=="string"||!owner)return reply("Received");
      if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(owner))throw new Error("invalid_customer_owner");
      const {data:profile,error}=await admin.from("profiles").select("id").eq("id",owner).maybeSingle();
      assertDb(error,"owner_read_failed");
      if(!profile)return reply("Received");
      throw new Error("customer_mapping_not_ready");
    }
    const userId=mapping.user_id;
    if(target.checkoutAccount!==null&&target.checkoutAccount!==userId)throw new Error("checkout_owner_mismatch");
    // Read the previous projection BEFORE fetching the current provider state.
    // Compare its exact version on write: a concurrent writer triggers a retry.
    const {data:previous,error:previousError}=await admin.from("billing_subscriptions").select("stripe_subscription_id,status,failed_at,last_dunning_email_at,updated_at").eq("user_id",userId).maybeSingle();
    assertDb(previousError,"projection_read_failed");
    const list=await loadStripe("subscriptions?customer="+encodeURIComponent(target.customerId)+"&status=all&limit=100");
    const current=chooseCurrentSubscription(list,userId,target.customerId,target.subscriptionId,previous?.stripe_subscription_id??null);
    const {entitled,...projection}=subscriptionProjection(current,previous,Date.now(),configuredPrice);
    const version=nextVersion(previous?.updated_at??null);
    const values={...projection,updated_at:version};

    if(previous){
      const {data:changed,error}=await admin.from("billing_subscriptions").update(values).eq("user_id",userId).eq("stripe_subscription_id",previous.stripe_subscription_id).eq("updated_at",previous.updated_at).select("stripe_subscription_id").maybeSingle();
      assertDb(error,"projection_write_failed");
      if(!changed)throw new Error("projection_changed_retry");
    }else{
      const {error}=await admin.from("billing_subscriptions").insert({user_id:userId,...values});
      assertDb(error,"projection_insert_failed");
    }

    // Do not overwrite an admin account or a manually granted Premium source.
    // These are column predicates, not a stale read of the profile role.
    const {error:profileError}=await admin.from("profiles").update({premium_source:entitled?"subscription":"none",updated_at:new Date().toISOString()}).eq("id",userId).neq("role","admin").neq("premium_source","admin");
    assertDb(profileError,"entitlement_write_failed");

    // This is an optimistic retry guard, not a cross-table transaction. If an
    // overlapping writer changed the state, Stripe retries this delivery.
    const {data:verified,error:verifyError}=await admin.from("billing_subscriptions").select("stripe_subscription_id,updated_at").eq("user_id",userId).maybeSingle();
    assertDb(verifyError,"projection_verify_failed");
    if(!verified||verified.stripe_subscription_id!==projection.stripe_subscription_id||Date.parse(verified.updated_at)!==Date.parse(version))throw new Error("projection_superseded_retry");
    return reply("Received");
  }catch(error){
    // No Stripe payload, token, personal information or provider response body
    // in the logs. Returning a non-2xx response enables Stripe delivery retry.
    const code=error instanceof Error&&/^[a-z_]{1,80}$/.test(error.message)?error.message:"unexpected_failure";
    console.error("Billing reconciliation failed:",code);
    return reply("Webhook processing failed",500);
  }
});
