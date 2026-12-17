import { readStripeSubscriptionPeriod } from "../stripe-webhook/subscription-period.ts";

// Provider objects are untrusted: verify identities, price and complete lists before projecting access.
export function record(value){return value!==null&&typeof value==="object"&&!Array.isArray(value)?value:null;}

export function stripeId(value,prefix){const id=typeof value==="string"?value:record(value)?.id;return typeof id==="string"&&id.startsWith(prefix)&&id.length>prefix.length&&/^[A-Za-z0-9_]+$/.test(id)?id:null;}

export function eventTarget(event){
  const o=record(event?.data?.object);
  if(!o||typeof event?.type!=="string")throw new Error("invalid_event");
  const failedCheckout=event.type==="checkout.session.async_payment_failed";
  const checkoutEvent=failedCheckout||["checkout.session.completed","checkout.session.async_payment_succeeded"].includes(event.type);
  let subscription;
  if(checkoutEvent){
    // A failed Checkout can have no subscription to reconcile. Later subscription
    // and invoice events still use Stripe's current state when one exists.
    if(o.mode!=="subscription"||(failedCheckout&&o.subscription==null))return null;
    subscription=stripeId(o.subscription,"sub_");
  }else if(["invoice.paid","invoice.payment_succeeded","invoice.payment_failed"].includes(event.type)){
    const legacy=o.subscription;
    const modern=record(record(o.parent)?.subscription_details)?.subscription;
    if(legacy==null&&modern==null)return null;
    subscription=stripeId(legacy??modern,"sub_");
    if(legacy!=null&&modern!=null&&stripeId(modern,"sub_")!==subscription)throw new Error("conflicting_invoice_subscription");
  }else if(event.type.startsWith("customer.subscription.")){
    subscription=stripeId(o.id,"sub_");
  }else return null;
  const customerId=stripeId(o.customer,"cus_");
  if(!subscription||!customerId)throw new Error("missing_billing_identity");
  let checkoutAccount=null;
  if(checkoutEvent){
    const reference=o.client_reference_id??null,owner=record(o.metadata)?.user_id??null;
    if((reference!==null&&(typeof reference!=="string"||!reference))||(owner!==null&&(typeof owner!=="string"||!owner))||(reference!==null&&owner!==null&&reference!==owner))throw new Error("conflicting_checkout_owner");
    checkoutAccount=reference??owner;
  }
  return {customerId,subscriptionId:subscription,checkoutAccount};
}

export function stripeKeyMode(key){return /^(sk|rk)_live_/.test(key)?true:/^(sk|rk)_test_/.test(key)?false:null;}

// Both exact live catalogue prices were verified read-only on 7 December.
// Historical subscriptions retain entitlement even when their price is archived.
const LIVE_PREMIUM_PRICES=Object.freeze(["price_1UeLwSET0AdWrKcTRIkVKjz7","price_1UagPwET0AdWrKcT9xk02H4R"]);
export function reviewedPremiumPrices(mode,configuredPrice=null){
  if(mode===true){
    if(configuredPrice!==null&&!LIVE_PREMIUM_PRICES.includes(configuredPrice))throw new Error("unreviewed_premium_price");
    return LIVE_PREMIUM_PRICES;
  }
  if(mode===false&&typeof configuredPrice==="string"&&/^price_[A-Za-z0-9_]+$/.test(configuredPrice)&&!LIVE_PREMIUM_PRICES.includes(configuredPrice))return [configuredPrice];
  throw new Error("sandbox_premium_price_required");
}
export function verifiedBillingCustomer(value,customerId,userId,mode){
  return (mode===true||mode===false)&&value?.object==="customer"&&value.id===customerId&&value.deleted!==true&&value.livemode===mode&&record(value.metadata)?.user_id===userId;
}

export function chooseCurrentSubscription(value,userId,customerId,eventSubscriptionId,previousSubscriptionId=null,expectedMode=null){
  const page=record(value);
  if(!page||(expectedMode!==null&&page.object!=="list")||page.has_more!==false||!Array.isArray(page.data)||page.data.length===0||page.data.length>100)throw new Error("incomplete_subscription_list");
  const terminal=new Set(["canceled","incomplete_expired"]);
  const known=new Set(["active","trialing","past_due","unpaid","incomplete","paused","canceled","incomplete_expired"]);
  const seen=new Set(),rows=[];
  for(const candidate of page.data){
    const row=record(candidate),id=stripeId(row?.id,"sub_");
    if(!row||!id||seen.has(id)||stripeId(row.customer,"cus_")!==customerId||!known.has(row.status)||!Number.isSafeInteger(row.created)||row.created<=0)throw new Error("invalid_subscription");
    if(expectedMode!==null&&(row.object!=="subscription"||row.livemode!==expectedMode))throw new Error("subscription_mode_mismatch");
    const owner=record(row.metadata)?.user_id;
    if(owner!==userId&&!(owner==null&&id===previousSubscriptionId))throw new Error("subscription_owner_mismatch");
    seen.add(id);rows.push(row);
  }
  if(!seen.has(eventSubscriptionId))throw new Error("event_subscription_not_visible");
  const live=rows.filter(row=>!terminal.has(row.status));
  if(live.length>1)throw new Error("ambiguous_live_subscriptions");
  if(live.length===1)return live[0];
  const newest=Math.max(...rows.map(row=>row.created));
  const latest=rows.filter(row=>row.created===newest);
  if(latest.length===1)return latest[0];
  const existing=latest.find(row=>row.id===previousSubscriptionId);
  if(existing)return existing;
  throw new Error("ambiguous_terminal_subscriptions");
}

export function subscriptionProjection(row,previous,nowMs=Date.now(),configuredPriceId=null){
  if(!Number.isFinite(nowMs)||nowMs<=0)throw new Error("invalid_clock");
  const items=record(row.items);
  if(!items||items.object!=="list"||items.has_more!==false||!Array.isArray(items.data)||items.data.length!==1)throw new Error("unexpected_subscription_items");
  const item=record(items.data[0]),price=record(item?.price),recurring=record(price?.recurring);
  const priceId=stripeId(price?.id,"price_");
  if(!item||!priceId||price.currency!=="eur"||price.unit_amount!==299||price.type!=="recurring"||price.billing_scheme!=="per_unit"||price.custom_unit_amount!=null||price.transform_quantity!=null||recurring?.usage_type!=="licensed"||recurring.meter!=null||recurring?.interval!=="month"||recurring.interval_count!==1||item.quantity!==1||(configuredPriceId!==null&&!(Array.isArray(configuredPriceId)?configuredPriceId.includes(priceId):configuredPriceId===priceId)))throw new Error("unexpected_premium_price");
  const period=readStripeSubscriptionPeriod(row);
  if(typeof row.cancel_at_period_end!=="boolean")throw new Error("invalid_cancel_state");
  // Flexible-mode Customer Portal cancellations use cancel_at directly,
  // with cancel_at_period_end=false. For our one-item subscription, only
  // a cancellation at the verified current period end has that meaning.
  const cancelAt=row.cancel_at??null;
  if(cancelAt!==null&&(!Number.isSafeInteger(cancelAt)||cancelAt<=0||cancelAt>253402300799))throw new Error("invalid_cancel_state");
  const cancelAtPeriodEnd=row.cancel_at_period_end||(
    !["canceled","incomplete_expired"].includes(row.status)&&cancelAt!==null&&period.end!==null&&cancelAt*1000===Date.parse(period.end));
  const previousSame=previous?.stripe_subscription_id===row.id?previous:null;
  const overdue=["past_due","unpaid"].includes(row.status);
  const priorFailure=previousSame?.failed_at??null;
  const priorFailureMs=priorFailure===null?null:Date.parse(priorFailure);
  if(priorFailure!==null&&(!Number.isFinite(priorFailureMs)||priorFailureMs>nowMs))throw new Error("invalid_failure_date");
  const canceledAfterFailure=row.status==="canceled"&&priorFailure!==null&&["past_due","unpaid","canceled"].includes(previousSame?.status);
  const failedAt=overdue?(priorFailure??new Date(nowMs).toISOString()):canceledAfterFailure?priorFailure:null;
  const lastReminder=overdue?(previousSame?.last_dunning_email_at??null):canceledAfterFailure&&previousSame?.status==="canceled"?(previousSame.last_dunning_email_at??null):null;
  const entitled=["active","trialing"].includes(row.status)||(overdue&&nowMs-Date.parse(failedAt)<5*86400000);
  return {stripe_subscription_id:row.id,stripe_price_id:priceId,status:row.status,current_period_start:period.start,current_period_end:period.end,cancel_at_period_end:cancelAtPeriodEnd,failed_at:failedAt,last_dunning_email_at:lastReminder,entitled};
}
