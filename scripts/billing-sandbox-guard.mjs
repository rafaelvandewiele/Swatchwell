// Local operator test harness only. Never imported by production handlers.
export const SANDBOX_ACCOUNT = 'acct_1UagKhRP10imEa2z';
export const SANDBOX_PRICE = 'price_1UlnuQRP10imEa2zyObrBErn';
export const SANDBOX_PRODUCT = 'prod_VnOhjcDFAJ8mqy';
export const SANDBOX_ORIGIN = 'http://localhost:5174';

export function sandboxSettings(env) {
  const key = env.SWATCHWELL_SANDBOX_STRIPE_KEY;
  const signingSecret = env.SWATCHWELL_SANDBOX_WEBHOOK_SECRET;
  const localUrl = env.SWATCHWELL_LOCAL_URL;
  const anon = env.SWATCHWELL_LOCAL_ANON_KEY;
  const service = env.SWATCHWELL_LOCAL_SERVICE_KEY;
  if (env.SWATCHWELL_SANDBOX_ACK !== 'test-only') throw Error('sandbox_ack_required');
  if (typeof key !== 'string' || !/^(sk|rk)_test_[A-Za-z0-9_]{16,240}$/.test(key)) throw Error('sandbox_key_required');
  if (typeof signingSecret !== 'string' || !/^whsec_[A-Za-z0-9_]{16,240}$/.test(signingSecret)) throw Error('sandbox_webhook_secret_required');
  if (!['http://127.0.0.1:54321', 'http://localhost:54321'].includes(localUrl)) throw Error('local_supabase_required');
  if (typeof anon !== 'string' || !anon || typeof service !== 'string' || !service || anon === service) throw Error('local_supabase_keys_required');
  return {key, signingSecret, localUrl, anon, service};
}

// The Stripe connector account and catalogue were independently verified.
// A test-mode key belonging to any other sandbox must also be refused.
export async function verifySandboxProvider(key, request = fetch) {
  if (typeof key !== 'string' || !/^(sk|rk)_test_[A-Za-z0-9_]{16,240}$/.test(key)) throw Error('sandbox_key_required');
  const get = async (path) => {
    let r;
    try {
      r = await request('https://api.stripe.com/v1/' + path, {headers:{Authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(12000)});
      if (!r.ok) throw Error();
      return await r.json();
    } catch { throw Error('sandbox_provider_read_failed'); }
  };
  const a = await get('account');
  if (a?.object !== 'account' || a.id !== SANDBOX_ACCOUNT || a.livemode === true) throw Error('sandbox_account_mismatch');
  const p = await get('prices/' + SANDBOX_PRICE + '?expand%5B%5D=product');
  if (p?.object !== 'price' || p.id !== SANDBOX_PRICE || p.livemode !== false || p.active !== true ||
      p.currency !== 'eur' || p.unit_amount !== 299 || p.type !== 'recurring' || p.billing_scheme !== 'per_unit' ||
      p.custom_unit_amount != null || p.transform_quantity != null || p.recurring?.interval !== 'month' ||
      p.recurring?.interval_count !== 1 || p.recurring?.usage_type !== 'licensed' || p.recurring?.meter != null ||
      p.product?.object !== 'product' || p.product.id !== SANDBOX_PRODUCT || p.product.name !== 'Swatchwell Premium' ||
      p.product.active !== true || p.product.livemode !== false) throw Error('sandbox_catalogue_mismatch');
  return true;
}

// Validate the transport again at every provider call. The real Stripe
// handlers use a separate injected mail fixture; Resend is never contacted.
export function matchesCompletedSandboxCheckout(session, expected) {
  return session?.object === 'checkout.session' &&
    /^cs_test_[A-Za-z0-9_]+$/.test(session.id ?? '') &&
    session.id === expected.sessionId &&
    session.customer === expected.customerId &&
    session.subscription === expected.subscriptionId &&
    session.client_reference_id === expected.userId &&
    session.livemode === false &&
    session.mode === 'subscription' &&
    session.status === 'complete' &&
    session.payment_status === 'paid' &&
    session.currency === 'eur' &&
    session.amount_total === 299 &&
    session.consent_collection?.terms_of_service === 'required' &&
    session.consent?.terms_of_service === 'accepted';
}

export function sandboxInvoicePaymentIntent(invoice, expected) {
  const subscription = invoice?.parent?.subscription_details?.subscription ?? invoice?.subscription;
  const payments = invoice?.payments;
  if (invoice?.object !== 'invoice' || invoice.id !== expected.invoiceId ||
      invoice.livemode !== false || invoice.customer !== expected.customerId ||
      subscription !== expected.subscriptionId ||
      (invoice.subscription != null && invoice.subscription !== expected.subscriptionId) ||
      invoice.billing_reason !== 'subscription_create' || invoice.status !== 'paid' ||
      invoice.currency !== 'eur' || invoice.amount_paid !== 299 ||
      payments?.object !== 'list' || payments.has_more !== false ||
      !Array.isArray(payments.data) || payments.data.length !== 1) return null;
  const payment = payments.data[0];
  const intent = payment?.payment?.payment_intent;
  if (payment?.object !== 'invoice_payment' || payment.invoice !== invoice.id ||
      payment.livemode !== false || payment.status !== 'paid' ||
      payment.currency !== 'eur' || payment.amount_paid !== 299 ||
      payment.payment?.type !== 'payment_intent' ||
      typeof intent !== 'string' || !/^pi_[A-Za-z0-9_]+$/.test(intent)) return null;
  return intent;
}

export function matchesSandboxRefund(page, paymentIntent) {
  if (typeof paymentIntent !== 'string' || !/^pi_[A-Za-z0-9_]+$/.test(paymentIntent) ||
      page?.object !== 'list' || page.has_more !== false ||
      !Array.isArray(page.data) || page.data.length !== 1) return false;
  const refund = page.data[0];
  return refund?.object === 'refund' &&
    (refund.livemode === undefined || refund.livemode === false) &&
    refund.payment_intent === paymentIntent &&
    typeof refund.charge === 'string' && /^ch_[A-Za-z0-9_]+$/.test(refund.charge) &&
    refund.status === 'succeeded' && refund.currency === 'eur' && refund.amount === 299;
}

export function isSandboxStripeRequest(input, init, key) {
  try {
    if (!/^(sk|rk)_test_[A-Za-z0-9_]{16,240}$/.test(key)) return false;
    const u = new URL(String(input)), method = init?.method ?? 'GET';
    if (u.origin !== 'https://api.stripe.com' || u.username || u.password || u.hash || init?.redirect !== 'error' ||
        new Headers(init?.headers).get('authorization') !== 'Bearer '+key) return false;
    const path = u.pathname;
    if (method === 'GET') return /^\/v1\/(?:customers\/cus_[A-Za-z0-9_]+|checkout\/sessions(?:\/cs_test_[A-Za-z0-9_]+)?|subscriptions(?:\/sub_[A-Za-z0-9_]+)?|invoices\/in_[A-Za-z0-9_]+)$/.test(path) || path === '/v1/prices/'+SANDBOX_PRICE;
    if (method === 'POST') return /^\/v1\/(?:customers|checkout\/sessions|checkout\/sessions\/cs_test_[A-Za-z0-9_]+\/expire|billing_portal\/sessions)$/.test(path) && !u.search;
    if (method === 'DELETE') return /^\/v1\/customers\/cus_[A-Za-z0-9_]+$/.test(path) && !u.search;
    return false;
  } catch { return false; }
}
