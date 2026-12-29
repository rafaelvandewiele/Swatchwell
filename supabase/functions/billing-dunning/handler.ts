import { acquireBillingOperation } from "../_shared/billing-operation.ts";
import type { createClient as SupabaseCreateClient } from "https://esm.sh/@supabase/supabase-js@2";
import { stripeKeyMode } from "../_shared/billing-reconcile.mjs";
import { reconcileBilling, reminderDue, reminderKey } from "../_shared/billing-sync.mjs";

const messages={
  en:{subject:"Your Swatchwell Premium payment needs attention",body:"Your latest Swatchwell Premium payment is still outstanding. Please review your payment method and billing details in account settings. Subscription access may be restricted if payment remains overdue."},
  nl:{subject:"Je Swatchwell Premium-betaling vereist aandacht",body:"Je meest recente Swatchwell Premium-betaling staat nog open. Controleer je betaalmethode en facturatiegegevens in je accountinstellingen. Abonnementstoegang kan worden beperkt als de betaling achterstallig blijft."},
  fr:{subject:"Votre paiement Swatchwell Premium nécessite votre attention",body:"Votre dernier paiement Swatchwell Premium reste en attente. Vérifiez votre moyen de paiement et vos informations de facturation dans les paramètres. L’accès à l’abonnement peut être limité si le paiement reste en retard."},
  de:{subject:"Deine Swatchwell-Premium-Zahlung erfordert Aufmerksamkeit",body:"Deine letzte Swatchwell-Premium-Zahlung steht noch aus. Prüfe Zahlungsmethode und Abrechnungsdaten in den Einstellungen. Der Abo-Zugang kann bei weiterhin ausstehender Zahlung eingeschränkt werden."},
};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
export function createDunningHandler(createClient:typeof SupabaseCreateClient,env:(name:string)=>string|undefined,request:typeof fetch=fetch){
return async (req:Request)=>{
  if(req.method!=="POST")return reply({error:"Method not allowed"},405);
  const expected=env("BILLING_CRON_SECRET");
  if(!expected||req.headers.get("Authorization")!=="Bearer "+expected)return reply({error:"Unauthorized"},401);
  const url=env("SUPABASE_URL"),service=env("SUPABASE_SERVICE_ROLE_KEY"),stripeKey=env("STRIPE_SECRET_KEY"),resendKey=env("RESEND_API_KEY");
  const price=env("STRIPE_PREMIUM_PRICE_ID")||null;
  if(!url||!service||!stripeKey||!resendKey||stripeKeyMode(stripeKey)===null)return reply({error:"Billing automation is not configured."},503);
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const startedAt=Date.now();
  const {data:rows,error}=await admin.from("billing_subscriptions").select("user_id,stripe_subscription_id").in("status",["past_due","unpaid"]).order("updated_at",{ascending:true}).limit(10);
  if(error)return reply({error:"Could not load overdue subscriptions."},500);
  let reconciled=0,reminders=0,failures=0,deferred=0;
  for(const row of rows??[]){
    if(Date.now()-startedAt>60000){deferred++;continue;}
    const lease=await acquireBillingOperation((name,args)=>admin.rpc(name,args),row.user_id,"checkout");
    if(!lease.ok){if(lease.reason==="unavailable")failures++;else deferred++;continue;}
    try{
      const {data:mapping,error:mappingError}=await admin.from("billing_customers").select("stripe_customer_id").eq("user_id",row.user_id).maybeSingle();
      if(mappingError||!mapping?.stripe_customer_id)throw new Error("mapping_unavailable");
      const projection=await reconcileBilling(admin,stripeKey,row.user_id,mapping.stripe_customer_id,row.stripe_subscription_id,price,request);
      reconciled++;
      // Stripe owns payment retries and the final subscription cancellation.
      // Never DELETE an externally payable subscription based on a stale scan.
      // The atomic projection independently enforces the five-day access grace.
      if(!reminderDue(projection))continue;
      const {data:profile,error:profileError}=await admin.from("profiles").select("email,language,role").eq("id",row.user_id).maybeSingle();
      if(profileError)throw new Error("profile_read_failed");
      if(!profile||profile.role==="admin"||!profile.email)continue;
      const language=Object.hasOwn(messages,profile.language)?profile.language as keyof typeof messages:"en";
      const copy=messages[language];
      const {data:latest,error:latestError}=await admin.from("billing_subscriptions").select("updated_at").eq("user_id",row.user_id).eq("stripe_subscription_id",projection.stripe_subscription_id).eq("updated_at",projection.updated_at).maybeSingle();
      if(latestError||!latest)throw new Error("projection_changed_before_reminder");
      lease.hold();
      const sent=await request("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+resendKey,"Content-Type":"application/json","Idempotency-Key":reminderKey(projection.stripe_subscription_id,projection.failed_at)},body:JSON.stringify({from:"Swatchwell <swatchwell@veyca.dev>",to:[profile.email],subject:copy.subject,text:copy.body+"\n\nhttps://swatchwell.app/settings"}),redirect:"error",signal:AbortSignal.timeout(12000)});
      if(!sent.ok)throw new Error("reminder_send_failed");
      lease.settled();
      // Guard the reminder timestamp against an intervening subscription update.
      const {data:marked,error:markError}=await admin.rpc("mark_billing_reminder_sent",{p_user_id:row.user_id,p_subscription_id:projection.stripe_subscription_id,p_expected_updated_at:projection.updated_at});
      if(markError||marked!==true)throw new Error("reminder_marker_retry");
      reminders++;
    }catch{failures++;}finally{await lease.finish();}
  }
  return reply({reconciled,reminders,failures,deferred,batchLimit:10},failures?503:200);
};
}
