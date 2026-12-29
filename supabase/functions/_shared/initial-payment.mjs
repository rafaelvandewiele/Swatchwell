// Stripe can mark a delayed-payment subscription active before settlement.
// A new local paid period needs a matching, freshly retrieved paid invoice.
// Once this same subscription has a paid projection, retain its renewal grace.
function stripeRef(value,prefix){
  const id=typeof value==="string"?value:value&&typeof value==="object"&&!Array.isArray(value)?value.id:null;
  return typeof id==="string"&&id.startsWith(prefix)&&id.length>prefix.length&&id.length<=150&&/^[A-Za-z0-9_]+$/.test(id)?id:null;
}

export function needsInitialPaymentCheck(current,previous){
  const accessStates=["active","trialing","past_due","unpaid"];
  return accessStates.includes(current?.status)&&
    !(previous?.stripe_subscription_id===current.id&&accessStates.includes(previous.status));
}

export function initialInvoicePaymentState(invoice,subscription,livemode){
  const subscriptionId=stripeRef(subscription?.id,"sub_"),customerId=stripeRef(subscription?.customer,"cus_"),invoiceId=stripeRef(subscription?.latest_invoice,"in_");
  if(typeof livemode!=="boolean"||subscription?.livemode!==livemode||!subscriptionId||!customerId||!invoiceId||
     invoice?.object!=="invoice"||invoice.id!==invoiceId||invoice.livemode!==livemode||
     stripeRef(invoice.customer,"cus_")!==customerId||invoice.currency!=="eur"||
     invoice.collection_method!=="charge_automatically"||!["subscription_create","subscription_cycle"].includes(invoice.billing_reason))return "unverified";
  const modernRaw=invoice.parent?.subscription_details?.subscription,legacyRaw=invoice.subscription;
  const modern=stripeRef(modernRaw,"sub_"),legacy=stripeRef(legacyRaw,"sub_");
  if(modernRaw!=null&&(invoice.parent?.type!=="subscription_details"||!modern)||
     legacyRaw!=null&&!legacy||modern&&legacy&&modern!==legacy||
     (modern??legacy)!==subscriptionId)return "unverified";
  if(![invoice.amount_due,invoice.amount_paid,invoice.amount_remaining].every(x=>Number.isSafeInteger(x)&&x>=0))return "unverified";
  const paidAt=invoice.status_transitions?.paid_at;
  // A settled invoice must not claim a zero outstanding balance while its
  // recorded payment is below the final amount due. Credit/discount-adjusted
  // zero-due invoices and overpayments remain valid settlement evidence.
  if(invoice.status==="paid")return invoice.amount_remaining===0&&invoice.amount_paid>=invoice.amount_due&&Number.isSafeInteger(paidAt)&&paidAt>0?"paid":"unverified";
  if(["draft","open","uncollectible","void"].includes(invoice.status)&&paidAt==null)return "pending";
  return "unverified";
}

// 'incomplete' is the local effective payment state, not a Stripe mutation.
// It permits the customer to manage/cancel while withholding unearned access.
export function pendingInitialProjection(projection){
  return {...projection,status:"incomplete",failed_at:null,last_dunning_email_at:null,entitled:false};
}
