import type { createClient as SupabaseCreateClient } from "https://esm.sh/@supabase/supabase-js@2";
import { readBoundedText } from "../_shared/billing-request.ts";
import { collectStorageObjectPaths } from "../_shared/storage-cleanup.ts";
import { cleanupStripeAccount } from "../_shared/account-billing-cleanup.ts";
import { acquireBillingOperation } from "../_shared/billing-operation.ts";

const allowedOrigins = new Set([
  "https://swatchwell.app",
  "https://swatchwell.veyca.dev",
  "http://localhost:5173",
]);
const corsFor = (origin:string|null) => ({
  ...(origin&&allowedOrigins.has(origin)?{"Access-Control-Allow-Origin":origin}:{}),
  "Vary":"Origin",
  "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods":"POST, OPTIONS",
  "Cache-Control":"no-store",
});

const messages = {
  en: { subject:"Confirm your Swatchwell account deletion", body:"You requested deletion of your Swatchwell account. This link expires in 30 minutes. If you did not make this request, ignore this email.", button:"Confirm account deletion" },
  nl: { subject:"Bevestig de verwijdering van je Swatchwell-account", body:"Je hebt gevraagd om je Swatchwell-account te verwijderen. Deze link verloopt na 30 minuten. Heb je dit niet aangevraagd? Negeer deze e-mail dan.", button:"Accountverwijdering bevestigen" },
  fr: { subject:"Confirmez la suppression de votre compte Swatchwell", body:"Vous avez demandé la suppression de votre compte Swatchwell. Ce lien expire dans 30 minutes. Si vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail.", button:"Confirmer la suppression" },
  de: { subject:"Bestätige die Löschung deines Swatchwell-Kontos", body:"Du hast die Löschung deines Swatchwell-Kontos angefordert. Dieser Link läuft in 30 Minuten ab. Falls du diese Anfrage nicht gestellt hast, ignoriere diese E-Mail.", button:"Kontolöschung bestätigen" },
};

const digest = async (value: string) => {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2,"0")).join("");
};

export function createAccountDeletionHandler(createClient:typeof SupabaseCreateClient,env:(name:string)=>string|undefined,request:typeof fetch=fetch){
return async (req:Request)=>{
  const origin=req.headers.get("Origin");
  const cors=corsFor(origin);
  const returnOrigin=origin==="https://swatchwell.app"?"https://swatchwell.app":"https://swatchwell.veyca.dev";
  const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{
    status,headers:{...cors,"Content-Type":"application/json"},
  });
  if (req.method === "OPTIONS") return new Response("ok", { headers:cors });
  if (req.method !== "POST") return json({ error:"Method not allowed" },405);
  const url = env("SUPABASE_URL");
  const anon = env("SUPABASE_ANON_KEY");
  const service = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) return json({ error:"Account deletion is not configured" },503);
  const admin = createClient(url,service);
  let body: {action?:string;token?:string;expectedUserId?:string};
  try {
    const parsed: unknown = JSON.parse(await readBoundedText(req,4096));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return json({error:"Invalid request"},400);
    }
    body = parsed as {action?:string;token?:string;expectedUserId?:string};
  } catch {
    return json({error:"Invalid request"},400);
  }

  if(body.action==="request") {
    const authHeader = req.headers.get("Authorization") ?? "";
    const userClient = createClient(url,anon,{global:{headers:{Authorization:authHeader}}});
    const {data:{user},error:userError}=await userClient.auth.getUser();
    if(userError || !user || !user.email_confirmed_at || !user.email || user.is_anonymous) return json({error:"Unauthorized"},401);
    if(typeof body.expectedUserId!=="string" || body.expectedUserId!==user.id) {
      return json({error:"The signed-in account changed. Please retry."},409);
    }
    const apiKey=env("RESEND_API_KEY");
    if(!apiKey) return json({error:"Email provider is not configured"},503);
    const {data:profile,error:profileError}=await admin.from("profiles").select("language").eq("id",user.id).maybeSingle();
    if(profileError) return json({error:"Could not load account settings"},500);
    const language = typeof profile?.language === "string" &&
      Object.prototype.hasOwnProperty.call(messages, profile.language)
      ? profile.language as keyof typeof messages
      : "en";
    const copy=messages[language];
    const token = [...crypto.getRandomValues(new Uint8Array(32))].map((b)=>b.toString(16).padStart(2,"0")).join("");
    const tokenHash=await digest(token);
    const {data:reservation,error:reserveError}=await admin.rpc("reserve_account_deletion_confirmation",{p_user_id:user.id,p_token_hash:tokenHash});
    if(reserveError)return json({error:"Could not create confirmation"},503);
    if(reservation==="rate_limited")return json({error:"A confirmation email was already requested recently"},429);
    if(reservation==="busy")return json({error:"Account deletion is already in progress"},409);
    if(reservation!=="reserved")return json({error:"Could not create confirmation"},503);
    const confirmUrl = returnOrigin+"/account-deletion/confirm?token="+encodeURIComponent(token);
    let response: Response;
    try {
      response=await request("https://api.resend.com/emails",{
        redirect:"error",
        method:"POST",
        signal:AbortSignal.timeout(12000),
        headers:{"Authorization":"Bearer "+apiKey,"Content-Type":"application/json","Idempotency-Key":"swatchwell-deletion-"+tokenHash},
        body:JSON.stringify({
          from:"Swatchwell <swatchwell@veyca.dev>",
          to:[user.email],
          subject:copy.subject,
          html:`<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#243247"><h1>Swatchwell</h1><p>${copy.body}</p><p><a href="${confirmUrl}" style="display:inline-block;padding:13px 18px;background:#243247;color:white;text-decoration:none">${copy.button}</a></p><p style="font-size:12px;color:#777">30 minutes</p></div>`,
        }),
      });
    } catch {
      // The email may have been accepted despite a lost response. Preserve the
      // valid confirmation and the atomic rate limit; do not send a second link.
      return json({error:"Confirmation email delivery could not be verified. Check your inbox or retry later."},502);
    }
    if(!response.ok) return json({error:"Could not send confirmation email. Retry later."},502);
    return json({success:true});
  }

  if(body.action==="confirm") {
    if(typeof body.token!=="string" || !/^[0-9a-f]{64}$/.test(body.token)) return json({error:"Invalid token"},400);
    const tokenHash=await digest(body.token);
    const {data:confirmation,error:requestError}=await admin.from("account_deletion_requests")
      .select("id,user_id,expires_at").eq("token_hash",tokenHash).maybeSingle();
    const expiresAt = confirmation ? new Date(confirmation.expires_at).getTime() : Number.NaN;
    if(requestError || !confirmation || !Number.isFinite(expiresAt) || expiresAt<=Date.now()) {
      return json({error:"Invalid or expired token"},400);
    }
    const targetUserId=confirmation.user_id;
    const lease=await acquireBillingOperation((name,args)=>admin.rpc(name,args),targetUserId,"deletion",tokenHash);
    if(!lease.ok){
      if(lease.reason==="invalid_confirmation"||lease.reason==="missing_account")return json({error:"Invalid or expired token"},400);
      if(lease.reason==="busy")return json({error:"Another account operation is in progress. Please retry."},409);
      return json({error:"Could not safely start account deletion"},503);
    }
    try {

    // Resolve billing records before deleting the auth user. A database error
    // must not silently leave a live Stripe subscription behind.
    const [{data:subscription,error:subscriptionError},{data:billingCustomer,error:customerError}] = await Promise.all([
      admin.from("billing_subscriptions")
        .select("stripe_subscription_id,status")
        .eq("user_id",targetUserId)
        .maybeSingle(),
      admin.from("billing_customers")
        .select("stripe_customer_id")
        .eq("user_id",targetUserId)
        .maybeSingle(),
    ]);
    if(subscriptionError || customerError) {
      return json({error:"Could not verify billing records before account deletion"},500);
    }

    if(subscription || billingCustomer) {
      const stripeKey=env("STRIPE_SECRET_KEY");
      if(!stripeKey) return json({error:"Billing cleanup is not configured"},503);

      try {
        lease.hold();
        await cleanupStripeAccount({
          accountId: targetUserId,
          customerId: billingCustomer?.stripe_customer_id ?? null,
          subscriptionId: subscription?.stripe_subscription_id ?? null,
          stripeKey,
        },request);
        lease.settled();
      } catch {
        return json({error:"Could not safely remove the Stripe customer and subscriptions"},502);
      }
    }

    // Enumerate every nested folder before removing files. Supabase Storage
    // folders are virtual entries (null id), not removable object paths.
    const photoBucket=admin.storage.from("wardrobe-photos");
    let photoPaths:string[];
    try {
      photoPaths=await collectStorageObjectPaths(
        targetUserId,
        async (directory,page) => {
          const {data,error}=await photoBucket.list(directory,{...page,sortBy:{column:"name",order:"asc"}});
          return {data,error};
        },
      );
    } catch {
      return json({error:"Could not enumerate wardrobe photos"},500);
    }

    for(let offset=0;offset<photoPaths.length;offset+=1000) {
      const {error:removeError}=await photoBucket.remove(photoPaths.slice(offset,offset+1000));
      if(removeError) return json({error:"Could not remove wardrobe photos"},500);
    }

    // Never report successful account erasure if photos remain after removal.
    // A concurrent upload or incomplete Storage response can require a retry.
    try {
      const remaining=await collectStorageObjectPaths(targetUserId,async(directory,page)=>{
        const {data,error}=await photoBucket.list(directory,{...page,sortBy:{column:"name",order:"asc"}});
        return {data,error};
      });
      if(remaining.length) return json({error:"Wardrobe photos remain; please retry account deletion"},409);
    } catch {
      return json({error:"Could not verify wardrobe photo removal"},500);
    }

    lease.hold();
    const {error:deleteError}=await admin.auth.admin.deleteUser(targetUserId);
    // A concurrent confirmation or a retried request may already have removed
    // the auth user. Treat that terminal state as successful and idempotent.
    if(deleteError && deleteError.code!=="user_not_found") {
      return json({error:"Could not delete account"},500);
    }
    lease.settled();
    return json({success:true,userId:targetUserId});
    } catch {
      return json({error:"Account deletion could not be completed safely. Please retry or contact support."},503);
    } finally {
      await lease.finish();
    }
  }
  return json({error:"Unsupported action"},400);
};
}
