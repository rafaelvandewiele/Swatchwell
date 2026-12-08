import { acquireBillingOperation } from "../_shared/billing-operation.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { verifyStripeSignature } from "../_shared/stripe-signature.ts";
import { eventTarget, stripeKeyMode, record } from "../_shared/billing-reconcile.mjs";
import { reconcileBilling, stripeJson } from "../_shared/billing-sync.mjs";

const reply=(body:string,status=200)=>new Response(body,{status,headers:{"Cache-Control":"no-store","Content-Type":"text/plain; charset=utf-8"}});
const MAX_PAYLOAD=2_000_000;
function assertDb(error:unknown,operation:string){if(error)throw new Error(operation);}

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
    const {data:mapping,error:mappingError}=await admin.from("billing_customers").select("user_id").eq("stripe_customer_id",target.customerId).maybeSingle();
    assertDb(mappingError,"mapping_read_failed");
    if(!mapping){
      // Never recreate or overwrite account mappings from an event. A delayed
      // event for an already deleted account or unrelated customer is harmless.
      const customer=await stripeJson(stripeKey,"customers/"+encodeURIComponent(target.customerId));
      if(customer?.object!=="customer"||customer.id!==target.customerId||(customer.deleted!==true&&customer.livemode!==stripeKeyMode(stripeKey)))throw new Error("customer_identity_mismatch");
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
    const lease=await acquireBillingOperation((name,args)=>admin.rpc(name,args),userId,"checkout");
    if(!lease.ok) return reply("Billing operation pending; retry",503);
    try{await reconcileBilling(admin,stripeKey,userId,target.customerId,target.subscriptionId,configuredPrice);}finally{await lease.finish();}
    return reply("Received");
  }catch(error){
    // No Stripe payload, token, personal information or provider response body
    // in the logs. Returning a non-2xx response enables Stripe delivery retry.
    const code=error instanceof Error&&/^[a-z_]{1,80}$/.test(error.message)?error.message:"unexpected_failure";
    console.error("Billing reconciliation failed:",code);
    return reply("Webhook processing failed",500);
  }
});
