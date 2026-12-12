import { acquireBillingOperation } from "../_shared/billing-operation.ts";
import type { createClient as SupabaseCreateClient } from "https://esm.sh/@supabase/supabase-js@2";
import { readBoundedText } from "../_shared/billing-request.ts";
import { verifiedBillingCustomer, stripeKeyMode } from "../_shared/billing-reconcile.mjs";
import { isStripePortalUrl, stripeJson } from "../_shared/billing-sync.mjs";
import { billingReturnOrigin } from "../_shared/billing-return-origin.mjs";

const allowed = (origin: string) => origin === "https://swatchwell.app" || origin === "https://swatchwell.veyca.dev" || /^https:\/\/[a-z0-9-]+\.swatchwell\.pages\.dev$/.test(origin) || /^http:\/\/localhost:\d+$/.test(origin);
const cors = (origin: string) => ({ "Access-Control-Allow-Origin": allowed(origin) ? origin : "https://swatchwell.veyca.dev", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin" });
const json = (body: unknown, status = 200, origin = "") => new Response(JSON.stringify(body), { status, headers: { ...cors(origin), "Content-Type": "application/json", "Cache-Control":"no-store" } });

export function createPortalHandler(createClient:typeof SupabaseCreateClient,env:(name:string)=>string|undefined,request:typeof fetch=fetch){
return async (req:Request)=>{
  const origin = req.headers.get("Origin") ?? "";
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, origin);
  const url = env("SUPABASE_URL"), anon = env("SUPABASE_ANON_KEY"), service = env("SUPABASE_SERVICE_ROLE_KEY"), stripeKey = env("STRIPE_SECRET_KEY");
  if (!url || !anon || !service || !stripeKey || stripeKeyMode(stripeKey)===null) return json({ error: "Billing is not configured." }, 503, origin);
  const returnOrigin = billingReturnOrigin(stripeKeyMode(stripeKey), origin, env("STRIPE_SANDBOX_RETURN_ORIGIN"), "portal");
  if (!returnOrigin) return json({error:"Billing is unavailable for this environment."},403,origin);
  const userClient = createClient(url, anon, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } }, auth:{persistSession:false,autoRefreshToken:false} });
  const { data: { user }, error } = await userClient.auth.getUser();
  if (error || !user || !user.email_confirmed_at || user.is_anonymous) return json({ error: "Authentication required." }, 401, origin);
  if(req.body){
    try{
      if(Number(req.headers.get("content-length"))>1024)throw new Error("Too large");
      const raw=await readBoundedText(req,1024);
      if(raw.length>1024)throw new Error("Too large");
      if(raw.trim()){
        const parsed:unknown=JSON.parse(raw);
        if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))throw new Error("Invalid body");
        if("expectedUserId" in parsed&&parsed.expectedUserId!==user.id)
          return json({error:"The signed-in account changed. Please retry."},409,origin);
      }
    }catch{return json({error:"Invalid request."},400,origin);}
  }
  const admin = createClient(url, service,{auth:{persistSession:false,autoRefreshToken:false}});
  const lease=await acquireBillingOperation((name,args)=>admin.rpc(name,args),user.id,"checkout");
  if(!lease.ok)return json({error:"Billing operation unavailable. Please retry or contact support."},lease.reason==="busy"||lease.reason==="deletion_pending"?409:503,origin);
  try{
  const { data: customer, error: mappingError } = await admin.from("billing_customers").select("stripe_customer_id").eq("user_id", user.id).maybeSingle();
  if (mappingError) return json({error:"Could not verify billing profile."},500,origin);
  if (!customer?.stripe_customer_id || !/^cus_[A-Za-z0-9_]+$/.test(customer.stripe_customer_id)) return json({ error: "No billing profile exists for this account." }, 404, origin);
    const provider=await stripeJson(stripeKey,"customers/"+encodeURIComponent(customer.stripe_customer_id),request);
    if(!verifiedBillingCustomer(provider,customer.stripe_customer_id,user.id,stripeKeyMode(stripeKey)))
      return json({error:"Billing profile could not be verified. Contact support."},409,origin);
    const body=new URLSearchParams({customer:customer.stripe_customer_id,return_url:returnOrigin+"/settings"});
    lease.hold();
    const session=await stripeJson(stripeKey,"billing_portal/sessions",request,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body});
    if(session.object!=="billing_portal.session"||session.livemode!==stripeKeyMode(stripeKey)||session.customer!==customer.stripe_customer_id||!isStripePortalUrl(session.url))return json({error:"Could not verify billing portal."},502,origin);
    lease.settled();
    return json({url:session.url},200,origin);
  }catch{return json({error:"Could not open billing settings."},502,origin);}finally{await lease.finish();}
};
}
