import { acquireBillingOperation } from "../_shared/billing-operation.ts";
import type { createClient as SupabaseCreateClient } from "https://esm.sh/@supabase/supabase-js@2";
import { readBoundedText } from "../_shared/billing-request.ts";

const allowed = (origin: string) => origin === "https://swatchwell.app" || origin === "https://swatchwell.veyca.dev" || /^https:\/\/[a-z0-9-]+\.swatchwell\.pages\.dev$/.test(origin) || /^http:\/\/localhost:\d+$/.test(origin);
const cors = (origin: string) => ({ "Access-Control-Allow-Origin": allowed(origin) ? origin : "https://swatchwell.veyca.dev", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin" });
const json = (body: unknown, status = 200, origin = "") => new Response(JSON.stringify(body), { status, headers: { ...cors(origin), "Content-Type": "application/json", "Cache-Control":"no-store" } });

import { record, stripeKeyMode } from "../_shared/billing-reconcile.mjs";
import { readBillingSnapshot, reconcileBilling, stripeJson } from "../_shared/billing-sync.mjs";

export function createAdminSubscriptionHandler(createClient:typeof SupabaseCreateClient,env:(name:string)=>string|undefined,request:typeof fetch=fetch){
return async (req:Request)=>{
  const origin=req.headers.get("Origin")??"";
  if(req.method==="OPTIONS")return new Response("ok",{headers:cors(origin)});
  if(req.method!=="POST")return json({error:"Method not allowed"},405,origin);
  const url=env("SUPABASE_URL"),anon=env("SUPABASE_ANON_KEY"),service=env("SUPABASE_SERVICE_ROLE_KEY"),stripeKey=env("STRIPE_SECRET_KEY");
  const price=env("STRIPE_PREMIUM_PRICE_ID")||null;
  if(!url||!anon||!service||!stripeKey||stripeKeyMode(stripeKey)===null)return json({error:"Billing is not configured."},503,origin);
  const userClient=createClient(url,anon,{global:{headers:{Authorization:req.headers.get("Authorization")??""}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error:authError}=await userClient.auth.getUser();
  if(authError||!user||!user.email_confirmed_at||user.is_anonymous)return json({error:"Authentication required."},401,origin);
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:actor,error:actorError}=await userClient.rpc("is_admin");
  if(actorError)return json({error:"Could not verify access."},500,origin);
  if(actor!==true)return json({error:"Administrator access required."},403,origin);
  let body;
  try{body=record(JSON.parse(await readBoundedText(req,4096)));}catch{return json({error:"Invalid request."},400,origin);}
  if(!body||typeof body.userId!=="string"||!(/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(body.userId))||
    body.expectedActorId!==user.id||typeof body.expectedSubscriptionId!=="string"||!/^sub_[A-Za-z0-9_]+$/.test(body.expectedSubscriptionId)||
    !["cancel_now","cancel_at_period_end","resume"].includes(body.action))return json({error:"Invalid or outdated subscription request. Refresh billing settings."},400,origin);
  const targetUser=body.userId,expected=body.expectedSubscriptionId;
  const lease=await acquireBillingOperation((name,args)=>admin.rpc(name,args),targetUser,"checkout");
  if(!lease.ok)return json({error:"Billing operation unavailable. Refresh before retrying."},lease.reason==="busy"||lease.reason==="deletion_pending"?409:503,origin);
  let stripeAttempted=false,stripeAccepted=false;
  try{
    const {data:target,error:targetError}=await admin.from("profiles").select("role").eq("id",targetUser).maybeSingle();
    const {data:mapping,error:mappingError}=await admin.from("billing_customers").select("stripe_customer_id").eq("user_id",targetUser).maybeSingle();
    if(targetError||mappingError)throw new Error("billing_target_read_failed");
    if(!target||target.role==="admin"||!mapping?.stripe_customer_id)return json({error:"No eligible billing account."},404,origin);
    const snapshot=await readBillingSnapshot(admin,stripeKey,targetUser,mapping.stripe_customer_id,expected,price,request);
    // Never let an outdated admin page cancel a replacement subscription.
    if(snapshot.previous?.stripe_subscription_id!==expected||snapshot.current.id!==expected||
       ["canceled","incomplete_expired"].includes(snapshot.current.status))return json({error:"Subscription has changed. Refresh billing settings."},409,origin);
    const {data:currentActor,error:currentActorError}=await userClient.rpc("is_admin");
    if(currentActorError||currentActor!==true)return json({error:"Administrator access required."},403,origin);
    const endpoint="subscriptions/"+encodeURIComponent(expected);
    let response;
    lease.hold();stripeAttempted=true;
    if(body.action==="cancel_now"){
      response=await stripeJson(stripeKey,endpoint,request,{method:"DELETE"});
      stripeAccepted=true;
    }else{
      const form=new URLSearchParams({cancel_at_period_end:body.action==="cancel_at_period_end"?"true":"false",proration_behavior:"none"});
      response=await stripeJson(stripeKey,endpoint,request,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded","Idempotency-Key":"swatchwell-admin-"+expected+"-"+body.action+"-"+snapshot.previous.updated_at},body:form});
      stripeAccepted=true;
    }
    const customer=typeof response.customer==="string"?response.customer:record(response.customer)?.id;
    if(response.object!=="subscription"||response.livemode!==stripeKeyMode(stripeKey)||response.id!==expected||customer!==mapping.stripe_customer_id)throw new Error("stripe_response_identity_mismatch");
    lease.settled();
    const updated=await reconcileBilling(admin,stripeKey,targetUser,mapping.stripe_customer_id,expected,price,request);
    // Reflect actual provider state, not just HTTP success from the update.
    // Flexible-mode cancellation is normalized by reconciliation above.
    if((body.action==="cancel_at_period_end"&&!updated.cancel_at_period_end)||
       (body.action==="resume"&&(response.cancel_at!=null||updated.cancel_at_period_end))||
       (body.action==="cancel_now"&&updated.status!=="canceled"))throw new Error("stripe_cancellation_not_confirmed");
    return json({success:true,status:updated.status,cancel_at_period_end:updated.cancel_at_period_end},200,origin);
  }catch{
    // Do not retry a destructive provider mutation blindly after an uncertain result.
    return json({error:stripeAccepted?"Stripe accepted the action, but local synchronisation is pending. Refresh before retrying.":stripeAttempted?"The provider result is uncertain. Refresh and verify before retrying.":"Could not safely verify or update the subscription."},502,origin);
  }finally{await lease.finish();}
};
}
