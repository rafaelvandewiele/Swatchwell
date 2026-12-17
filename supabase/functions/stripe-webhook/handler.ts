import { acquireBillingOperation } from "../_shared/billing-operation.ts";
import type { createClient as SupabaseCreateClient } from "https://esm.sh/@supabase/supabase-js@2";
import { readBoundedText } from "../_shared/billing-request.ts";
import { checkoutTermsIncident } from "../_shared/checkout-terms.ts";
import { verifyStripeSignature } from "../_shared/stripe-signature.ts";
import { eventTarget, stripeKeyMode, record } from "../_shared/billing-reconcile.mjs";
import { reconcileBilling, stripeJson } from "../_shared/billing-sync.mjs";
import { processContractPayment,isTaggedContractEvent,recordContractIncident } from "../_shared/contract-payment.mjs";
import { selectedCheckoutPrice } from "../_shared/checkout-price.mjs";

const reply=(body:string,status=200)=>new Response(body,{status,headers:{"Cache-Control":"no-store","Content-Type":"text/plain; charset=utf-8"}});
const MAX_PAYLOAD=2_000_000;
function assertDb(error:unknown,operation:string){if(error)throw new Error(operation);}

export function createWebhookHandler(createClient:typeof SupabaseCreateClient,env:(name:string)=>string|undefined,request:typeof fetch=fetch){
return async (req:Request)=>{
  if(req.method!=="POST")return reply("Method not allowed",405);
  const secret=env("STRIPE_WEBHOOK_SECRET"),url=env("SUPABASE_URL"),service=env("SUPABASE_SERVICE_ROLE_KEY"),stripeKey=env("STRIPE_SECRET_KEY");
  const configuredPrice=env("STRIPE_PREMIUM_PRICE_ID")||null;
  if(!secret||!url||!service||!stripeKey||stripeKeyMode(stripeKey)===null)return reply("Billing webhook is not configured",503);
  if(Number(req.headers.get("content-length"))>MAX_PAYLOAD)return reply("Payload too large",413);
  let payload:string;
  try{payload=await readBoundedText(req,MAX_PAYLOAD);}catch{return reply("Invalid or oversized payload",413);}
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
    // Do not withhold paid access when an external consent record is missing.
    // Raise an operational alert without leaking the event or customer data.
    if(event.type==="checkout.session.completed"&&checkoutTermsIncident(event.data.object)) console.error("Billing checkout terms record requires operator review");
    const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data:mapping,error:mappingError}=await admin.from("billing_customers").select("user_id").eq("stripe_customer_id",target.customerId).maybeSingle();
    assertDb(mappingError,"mapping_read_failed");
    if(!mapping){
      // Tagged payment events cannot silently disappear after account deletion
      // or a missing mapping. Persist an operator case, never restore access.
      if(isTaggedContractEvent(event)){
        if(!await recordContractIncident(admin,event,target,false))return reply("Contract incident not recorded; retry",503);
        return reply("Contract ownership requires review; retry",503);
      }
      // Never recreate or overwrite account mappings from an event. A delayed
      // event for an already deleted account or unrelated customer is harmless.
      const customer=await stripeJson(stripeKey,"customers/"+encodeURIComponent(target.customerId),request);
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
    try{
      const mode=stripeKeyMode(stripeKey),priceId=selectedCheckoutPrice(mode,env("STRIPE_CHECKOUT_PRICE_ID"));
      // Historical events must reconcile even without new-sale settings.
      // Confirmation is attempted first, but a paid consumer must not lose
      // their purchased access due to an internal mail or evidence failure.
      const contract=await processContractPayment(admin,stripeKey,{user_id:userId,customer_id:target.customerId,livemode:mode,priceId},event,target,env("RESEND_API_KEY"),request);
      const unresolved=contract.status==="incident"||contract.status==="pending";
      const evidenceRecorded=contract.status==="legacy"||contract.status==="deferred"||await recordContractIncident(admin,event,target,!unresolved);
      await reconcileBilling(admin,stripeKey,userId,target.customerId,target.subscriptionId,configuredPrice,request);
      if(unresolved||!evidenceRecorded){
        console.error("Billing contract confirmation requires retry");
        return reply("Contract confirmation pending; retry",503);
      }
      if(contract.status==="delivery_failed")console.error("Billing contract delivery requires manual follow-up");
    }finally{await lease.finish();}
    return reply("Received");
  }catch(error){
    // No Stripe payload, token, personal information or provider response body
    // in the logs. Returning a non-2xx response enables Stripe delivery retry.
    const code=error instanceof Error&&/^[a-z_]{1,80}$/.test(error.message)?error.message:"unexpected_failure";
    console.error("Billing reconciliation failed:",code);
    return reply("Webhook processing failed",500);
  }
};
}
