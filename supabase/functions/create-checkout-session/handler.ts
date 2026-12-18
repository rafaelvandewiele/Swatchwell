import type { createClient as SupabaseCreateClient } from "https://esm.sh/@supabase/supabase-js@2";
import { readBoundedText } from "../_shared/billing-request.ts";
import { configuredContractProfile,prepareContractCheckout,verifyReusedContractCheckout,bindPreparedContract } from "../_shared/contract-checkout.mjs";
import { reusableContractCheckout } from "../_shared/contract-order.mjs";
import { reserveCheckoutBinding } from "../_shared/contract-recovery.mjs";
import { billingReturnOrigin } from "../_shared/billing-return-origin.mjs";
import { applyCheckoutTerms, checkoutTermsReady, hasCurrentCheckoutTerms } from "../_shared/checkout-terms.ts";
import { findReusableSubscriptionCheckoutUrl } from "../_shared/checkout-session.ts";
import { isBlockingSubscriptionStatus } from "../_shared/billing-subscription.ts";
import { checkoutIdempotencyKey, inspectCheckoutHistory, inspectSubscriptionList } from "../_shared/checkout-safety.ts";
import { stripeModeFromSecret, verifiedCheckoutCustomer, stableCustomerMapping } from "../_shared/checkout-customer.mjs";
import { selectedCheckoutPrice, verifiedCheckoutPrice } from "../_shared/checkout-price.mjs";
import { acquireBillingOperation } from "../_shared/billing-operation.ts";
import { verifiedCheckoutRows, verifiedSubscriptionRows, completedCheckoutSubscriptionsExist } from "../_shared/stripe-owned-history.ts";

const originAllowed = (origin: string) =>
  origin === "https://swatchwell.app" || origin === "https://swatchwell.veyca.dev" ||
  /^https:\/\/[a-z0-9-]+\.swatchwell\.pages\.dev$/.test(origin) ||
  /^http:\/\/localhost:\d+$/.test(origin);
const cors = (origin: string) => ({
  "Access-Control-Allow-Origin": originAllowed(origin) ? origin : "https://swatchwell.veyca.dev",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const json = (body: unknown, status = 200, origin = "") =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(origin), "Content-Type": "application/json", "Cache-Control": "no-store" } });

export function createCheckoutHandler(createClient:typeof SupabaseCreateClient,env:(name:string)=>string|undefined,request:typeof fetch=fetch){
return async (req:Request)=>{
  const origin = req.headers.get("Origin") ?? "";
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, origin);

  const url = env("SUPABASE_URL");
  const anonKey = env("SUPABASE_ANON_KEY");
  const serviceKey = env("SUPABASE_SERVICE_ROLE_KEY");
  const stripeKey = env("STRIPE_SECRET_KEY");
  const stripeMode = stripeModeFromSecret(stripeKey);
  if (!url || !anonKey || !serviceKey || !stripeKey || stripeMode === null) return json({ error: "Billing is not configured." }, 503, origin);
  const returnOrigin = billingReturnOrigin(stripeMode, origin, env("STRIPE_SANDBOX_RETURN_ORIGIN"), "checkout");
  if (!returnOrigin) return json({error:"Billing is unavailable for this environment."},403,origin);

  // Do not open a new sale merely because Stripe credentials exist. The
  // operator sets this revision only after the legal URLs, tax disclosure,
  // withdrawal intake and sandbox checks are verified.
  if (!checkoutTermsReady(env("STRIPE_CHECKOUT_TERMS_REVISION"))) return json({error:"New subscriptions are temporarily unavailable. Please contact support."},503,origin);

  const legalProfile=configuredContractProfile(env("STRIPE_CONTRACT_PROFILE")),resendKey=env("RESEND_API_KEY");
  if(!legalProfile||!resendKey)return json({error:"New subscriptions are temporarily unavailable. Please contact support."},503,origin);
  const authorization = req.headers.get("Authorization") ?? "";
  const userClient = createClient(url, anonKey, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false } });
  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user || !user.email_confirmed_at || user.is_anonymous || typeof user.email!=="string" || !/^[^@\s]+@[^@\s]+$/.test(user.email)) return json({ error: "Authentication required." }, 401, origin);
  // New clients bind the intent to an account; retain compatibility with
  // previously cached checkout clients that send an empty JSON object.
  if(req.body){
    try{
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

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const leaseId=crypto.randomUUID();
  const lease=await acquireBillingOperation((name,args)=>admin.rpc(name,args),user.id,"checkout",null,leaseId);
  if(!lease.ok){
    if(lease.reason==="deletion_pending")return json({error:"Account deletion is in progress. Contact support if necessary."},409,origin);
    if(lease.reason==="busy")return json({error:"Another billing operation is in progress. Please retry."},409,origin);
    return json({error:"Could not safely verify the billing operation."},503,origin);
  }
  try {
  const { data: profile, error: profileError } = await admin.from("profiles").select("role, language, premium_source").eq("id", user.id).maybeSingle();
  if (profileError) return json({ error: "Could not verify the account profile." }, 500, origin);
  if (!profile) return json({ error: "Account profile not found." }, 404, origin);
  if (profile.role === "admin" || profile.premium_source === "admin") return json({ error: "This account already has Premium access." }, 409, origin);

  const { data: currentSubscription, error: subscriptionError } = await admin
    .from("billing_subscriptions")
    .select("status")
    .eq("user_id", user.id)
    .maybeSingle();
  if (subscriptionError) return json({ error: "Could not verify the existing subscription." }, 500, origin);
  if (currentSubscription && (isBlockingSubscriptionStatus(currentSubscription.status)||!["canceled","incomplete_expired"].includes(currentSubscription.status))) {
    return json({ error: "A subscription already exists for this account. Manage it in billing settings." }, 409, origin);
  }

    // Do not admit additional purchases during an unresolved confirmation incident.
    const {data:contractHealthy,error:contractHealthError}=await admin.rpc("contract_notice_health");
    if(contractHealthError||contractHealthy!==true)return json({error:"New subscriptions are temporarily unavailable. Please contact support."},503,origin);
  const { data: existing, error: customerError } = await admin.from("billing_customers").select("stripe_customer_id").eq("user_id", user.id).maybeSingle();
  if (customerError) return json({ error: "Could not load the billing customer." }, 500, origin);
  let customerId = existing?.stripe_customer_id as string | undefined;
  let stripeEmail:string|undefined;
  const stripeHeaders = { Authorization: "Bearer " + stripeKey, "Content-Type": "application/x-www-form-urlencoded" };
  const stripeFetch = (path: string, init?: RequestInit) => request("https://api.stripe.com/v1/" + path, { ...init, redirect:"error", signal: AbortSignal.timeout(12000) });

  // An existing subscription must never be attached to a newly created
  // customer just because its historical local mapping is absent.
  if (!customerId && currentSubscription) return json({ error: "Existing billing history could not be verified. Contact support." }, 409, origin);
  try {
    if (!customerId) {
      const customerBody = new URLSearchParams();
      customerBody.set("email", user.email ?? "");
      customerBody.set("metadata[user_id]", user.id);
      customerBody.set("preferred_locales[0]", profile.language === "nl" ? "nl" : profile.language === "fr" ? "fr" : profile.language === "de" ? "de" : "en");
      lease.hold();
      const customerResponse = await stripeFetch("customers", { method: "POST", headers: { ...stripeHeaders, "Idempotency-Key": "swatchwell-customer-" + user.id }, body: customerBody });
      const customer = await customerResponse.json();
      const verified = verifiedCheckoutCustomer(customer, user.id, stripeMode);
      if (!customerResponse.ok || !verified) return json({ error: "Could not verify the billing customer." }, 502, origin);
      // A retry can hit the unique user_id constraint. Never replace an
      // established mapping; proceed only if the other writer saved this ID.
      const { error: saveError } = await admin.from("billing_customers").insert({ user_id: user.id, stripe_customer_id: verified });
      if (saveError) {
        if (saveError.code !== "23505") return json({ error: "Could not save the billing customer." }, 500, origin);
        const { data: saved, error: savedError } = await admin.from("billing_customers").select("stripe_customer_id").eq("user_id", user.id).maybeSingle();
        if (savedError || !stableCustomerMapping(saved?.stripe_customer_id, verified)) return json({ error: "Billing customer mapping changed. Contact support." }, 409, origin);
      }
      customerId = verified;
      lease.settled();
    }
    if (!/^cus_[A-Za-z0-9_]+$/.test(customerId)) return json({ error: "Invalid billing customer." }, 409, origin);
    const customerResponse = await stripeFetch("customers/" + encodeURIComponent(customerId), { headers: { Authorization: "Bearer " + stripeKey } });
    const customer = await customerResponse.json();
    if (!customerResponse.ok || !verifiedCheckoutCustomer(customer, user.id, stripeMode, customerId)) return json({ error: "Billing customer ownership could not be verified. Contact support." }, 409, origin);
    if(typeof customer.email!=="string"||customer.email.toLowerCase()!==user.email.toLowerCase())return json({error:"Billing email differs from the verified account email. Contact support."},409,origin);
    stripeEmail=customer.email;
  } catch {
    return json({ error: "Billing customer could not be verified." }, 502, origin);
  }

  // Inspect a single Checkout history snapshot, including expired and completed
  // sessions. The latest session anchors a stable retry key.
  try {
    const historyResponse = await stripeFetch(
      "checkout/sessions?customer=" + encodeURIComponent(customerId) + "&limit=100",
      { headers: { Authorization: "Bearer " + stripeKey } },
    );
    const history = await historyResponse.json();
    const owner={userId:user.id,customerId,livemode:stripeMode};
    const sessions=verifiedCheckoutRows(history,owner);
    const checkoutDecision = sessions?inspectCheckoutHistory(history,user.id,customerId):{kind:"unverified" as const};
    if (!historyResponse.ok || !sessions || checkoutDecision.kind === "unverified") {
      return json({ error: "Could not verify checkout history." }, 502, origin);
    }
    if (checkoutDecision.kind === "blocked") {
      return json({ error: "An existing checkout could not be verified. Please retry after it expires or contact support." }, 409, origin);
    }

    // Verify Stripe subscriptions after reading session history to reduce the
    // window in which a completed checkout is not yet reflected in local data.
    const subscriptionsResponse = await stripeFetch(
      "subscriptions?customer=" + encodeURIComponent(customerId) + "&status=all&limit=100",
      { headers: { Authorization: "Bearer " + stripeKey } },
    );
    const subscriptionsResult = await subscriptionsResponse.json();
    const subscriptions=verifiedSubscriptionRows(subscriptionsResult,owner);
    if(!subscriptions||!completedCheckoutSubscriptionsExist(sessions,subscriptions))return json({error:"Could not verify completed checkout subscriptions."},502,origin);
    const subscriptionDecision = inspectSubscriptionList(
      subscriptionsResult,
      checkoutDecision.kind === "create" ? checkoutDecision.completedSubscriptionId : null,
    );
    if (!subscriptionsResponse.ok || subscriptionDecision === "unverified") {
      return json({ error: "Could not verify existing Stripe subscriptions." }, 502, origin);
    }
    if (subscriptionDecision === "blocked") {
      return json({ error: "A subscription already exists for this account. Manage it in billing settings." }, 409, origin);
    }
    const priceId = selectedCheckoutPrice(stripeMode, env("STRIPE_CHECKOUT_PRICE_ID"));
    if (!priceId) return json({ error: "The billing price is not configured." }, 503, origin);
    const contractOwner={user_id:user.id,customer_id:customerId,livemode:stripeMode,priceId};
    if (checkoutDecision.kind === "reuse") {
      const reusable=sessions.find(row=>row.status==="open"&&row.url===checkoutDecision.url);
      if(!hasCurrentCheckoutTerms(reusable)||!await verifyReusedContractCheckout(admin,contractOwner,reusable,user.email))return json({error:"An earlier checkout is still open. Please contact support or retry after it expires."},409,origin);
      return json({ url: checkoutDecision.url }, 200, origin);
    }
    if (checkoutDecision.kind !== "create") return json({ error: "Could not verify checkout history." }, 502, origin);

    // Do not create a new inline product/price on every checkout. Verify the
    // current catalog object before creating a session; existing subscriptions
    // and still-valid legacy sessions are not migrated.
    const priceResponse = await stripeFetch("prices/" + encodeURIComponent(priceId) + "?expand%5B%5D=product",
      { headers: { Authorization: "Bearer " + stripeKey } });
    const price = await priceResponse.json();
    if (!priceResponse.ok || !verifiedCheckoutPrice(price, priceId, stripeMode)) {
      return json({ error: "The billing price could not be verified." }, 503, origin);
    }

    const checkoutAttempt = checkoutIdempotencyKey(customerId, checkoutDecision.previousSessionId);
    const language=["en","nl","fr","de"].includes(profile.language)?profile.language:"en";
    const prepared=await prepareContractCheckout(admin,contractOwner,checkoutAttempt,legalProfile,language,user.email,stripeEmail,resendKey,request,Date.now(),leaseId);
    if(prepared.status==="awaiting_delivery")return json({status:"awaiting_contract_delivery"},200,origin);
    if(prepared.status==="delivery_failed")return json({status:"contract_delivery_failed"},200,origin);
    if(prepared.status==="recovery_required")return json({status:"contract_recovery_required"},200,origin);
    if(prepared.status!=="ready")return json({error:"Contract information could not be verified. Contact support."},503,origin);
    const form = new URLSearchParams();
    form.set("mode", "subscription");
    form.set("customer", customerId);
    form.set("client_reference_id", user.id);
    form.set("metadata[user_id]", user.id);
    form.set("line_items[0][price]", priceId);
    form.set("line_items[0][quantity]", "1");
    form.set("subscription_data[metadata][user_id]", user.id);
    form.set("success_url", returnOrigin+"/settings?billing=success");
    form.set("cancel_url", returnOrigin+"/settings?billing=cancelled");
    form.set("billing_address_collection", "auto");
    form.set("allow_promotion_codes", "true");
    applyCheckoutTerms(form, language);
    bindPreparedContract(form,prepared);
    // Reserve BEFORE any possibly successful external POST. A transport
    // failure cannot authorize another generation or changed form.
    if(!await reserveCheckoutBinding(admin,prepared.recovery,prepared.expected?.attempt,form))return json({status:"contract_recovery_required"},200,origin);

    // Requests seeing the same history share a key even at a clock boundary.
    // Stripe can return a cached error; never bypass it by minting a random key.
    lease.hold();
    const response = await stripeFetch("checkout/sessions", {
      method: "POST",
      headers: {
        ...stripeHeaders,
        "Idempotency-Key": checkoutAttempt,
      },
      body: form.toString(),
    });
    const session = await response.json();
    const verifiedSession=verifiedCheckoutRows({object:"list",has_more:false,data:[session]},owner);
    const checkoutUrl=verifiedSession?findReusableSubscriptionCheckoutUrl([session],user.id,customerId):null;
    if (!response.ok || !checkoutUrl || !hasCurrentCheckoutTerms(session) || !reusableContractCheckout(session,prepared.expected)) return json({ error: "Could not start checkout." }, 502, origin);
    lease.settled();
    return json({ url: checkoutUrl }, 200, origin);
  } catch {
    return json({ error: "Could not safely verify or start checkout." }, 502, origin);
  }
  } catch {
    return json({error:"Could not safely start billing."},502,origin);
  } finally {
    await lease.finish();
  }
};
}
