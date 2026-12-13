import { chooseCurrentSubscription, subscriptionProjection, record, stripeKeyMode, stripeId, reviewedPremiumPrices, verifiedBillingCustomer } from "./billing-reconcile.mjs";
import { needsInitialPaymentCheck, initialInvoicePaymentState, pendingInitialProjection } from "./initial-payment.mjs";

export async function stripeJson(stripeKey, path, request = fetch, options = {}) {
  if (stripeKeyMode(stripeKey) === null) throw new Error("invalid_stripe_key_mode");
  const response = await request("https://api.stripe.com/v1/" + path, {
    ...options,
    headers: { ...options.headers, Authorization: "Bearer " + stripeKey },
    redirect: "error",
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error("stripe_request_failed");
  const body = record(await response.json());
  if (!body) throw new Error("invalid_stripe_response");
  return body;
}

export async function readBillingSnapshot(admin, stripeKey, userId, customerId, eventSubscriptionId, configuredPrice = null, request = fetch) {
  const mode=stripeKeyMode(stripeKey);
  const allowedPrices=reviewedPremiumPrices(mode,configuredPrice);
  if(!userId||stripeId(customerId,"cus_")!==customerId||stripeId(eventSubscriptionId,"sub_")!==eventSubscriptionId)throw new Error("invalid_billing_identity");
  // Read the exact database version BEFORE taking a fresh provider snapshot.
  const {data:previous,error}=await admin.from("billing_subscriptions")
    .select("stripe_subscription_id,status,failed_at,last_dunning_email_at,updated_at")
    .eq("user_id",userId).maybeSingle();
  if(error)throw new Error("projection_read_failed");
  const customer=await stripeJson(stripeKey,"customers/"+encodeURIComponent(customerId),request);
  if(!verifiedBillingCustomer(customer,customerId,userId,mode))throw new Error("customer_owner_or_mode_mismatch");
  const list=await stripeJson(stripeKey,"subscriptions?customer="+encodeURIComponent(customerId)+"&status=all&limit=100",request);
  const current=chooseCurrentSubscription(list,userId,customerId,eventSubscriptionId,previous?.stripe_subscription_id??null,mode);
  const price=record(current.items?.data?.[0]?.price);
  if(price?.object!=="price"||price.livemode!==mode)throw new Error("price_mode_mismatch");
  const projection=subscriptionProjection(current,previous,Date.now(),allowedPrices);
  return {userId,customerId,previous,current,projection};
}

export async function applyBillingSnapshot(admin,snapshot) {
  const {entitled: _ignored,failed_at: _failure,last_dunning_email_at: _reminder,...projection}=snapshot.projection;
  // The SQL function calculates entitlement and grace period itself and commits
  // both the subscription and profile changes together.
  const {data,error}=await admin.rpc("apply_billing_projection",{
    p_user_id:snapshot.userId,
    p_customer_id:snapshot.customerId,
    p_expected_subscription_id:snapshot.previous?.stripe_subscription_id??null,
    p_expected_updated_at:snapshot.previous?.updated_at??null,
    p_projection:projection,
  });
  if(error)throw new Error("atomic_projection_failed");
  if(data?.status!=="applied"||typeof data.updated_at!=="string"||
    !Number.isFinite(Date.parse(data.updated_at))||typeof data.subscription_entitled!=="boolean"){
    throw new Error(data?.status==="conflict"?"projection_conflict_retry":"projection_not_applied");
  }
  return {...projection,updated_at:data.updated_at,failed_at:data.failed_at??null,
    last_dunning_email_at:data.last_dunning_email_at??null,entitled:data.subscription_entitled};
}

export async function reconcileBilling(admin,stripeKey,userId,customerId,eventSubscriptionId,configuredPrice=null,request=fetch) {
  const snapshot=await readBillingSnapshot(admin,stripeKey,userId,customerId,eventSubscriptionId,configuredPrice,request);
  // Only the first access-granting transition of a subscription requires
  // payment proof; a later failed renewal keeps its existing grace policy.
  // Read before applying the CAS projection and while the caller owns its
  // billing lease. Never authorize access from the webhook's old payload.
  if(needsInitialPaymentCheck(snapshot.current,snapshot.previous)){
    const invoiceId=stripeId(snapshot.current.latest_invoice,"in_");
    if(!invoiceId)throw new Error("initial_invoice_unavailable");
    const invoice=await stripeJson(stripeKey,"invoices/"+encodeURIComponent(invoiceId),request);
    const state=initialInvoicePaymentState(invoice,snapshot.current,stripeKeyMode(stripeKey));
    if(state==="unverified")throw new Error("initial_invoice_unverified");
    if(state==="pending")snapshot.projection=pendingInitialProjection(snapshot.projection);
  }
  return await applyBillingSnapshot(admin,snapshot);
}

export function isStripePortalUrl(value) {
  try {
    if(typeof value!=="string"||/[\u0000-\u0020\u007f\\]/.test(value))return false;
    const url=new URL(value);
    if(url.protocol!=="https:"||url.port||url.username||url.password)return false;
    // Stripe's current hosted portal uses a query token on /p/session
    // (or /p/session/flow for a deep link). Retain the legacy path token.
    // Never accept another host, an arbitrary redirect parameter or a
    // token-less flow path. Keep the opaque provider token unchanged.
    if(url.hostname!=="billing.stripe.com"||url.hash)return false;
    if(url.pathname==="/p/session"||url.pathname==="/p/session/flow"){
      const secrets=url.searchParams.getAll("secret");
    let unexpected=false;
    url.searchParams.forEach((_value,key)=>{if(key!=="secret")unexpected=true;});
      return secrets.length===1&&/^[A-Za-z0-9_+/-]+={0,2}$/.test(secrets[0])&&secrets[0].length<=4096&&
        !unexpected;
    }
    return !url.search&&/^\/p\/session\/[A-Za-z0-9_-]+$/.test(url.pathname);
  }catch{return false;}
}

// No email or cancellation decision should be based on the old database scan.
export function reminderDue(projection,now=Date.now()) {
  if(!["past_due","unpaid"].includes(projection?.status)||!projection.failed_at||!Number.isFinite(now))return false;
  const failed=Date.parse(projection.failed_at);
  if(!Number.isFinite(failed)||failed>now||now-failed>=5*86400000)return false;
  const last=projection.last_dunning_email_at?Date.parse(projection.last_dunning_email_at):null;
  return last===null||(Number.isFinite(last)&&now-last>=23*3600000);
}

export function reminderKey(subscriptionId,failedAt,now=Date.now()) {
  if(!/^sub_[A-Za-z0-9_]+$/.test(subscriptionId)||!Number.isFinite(Date.parse(failedAt))||!Number.isFinite(now))throw new Error("invalid_reminder_identity");
  return "swatchwell-dunning-"+subscriptionId+"-"+Date.parse(failedAt)+"-"+new Date(now).toISOString().slice(0,10);
}
