import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

import { verifyStripeSignature } from "../_shared/stripe-signature.ts";
import { readStripeSubscriptionPeriod } from "./subscription-period.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const secret = Deno.env.get("STRIPE_WEBHOOK_SECRET"), url = Deno.env.get("SUPABASE_URL"), service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!secret || !url || !service) return new Response("Billing webhook is not configured.", { status: 503 });
  // Stripe can retry a rejected event; do not acknowledge oversized or malformed input.
  if (Number(req.headers.get("content-length")) > 2_000_000) return new Response("Payload too large", { status: 413 });
  const payload = await req.text();
  if (new TextEncoder().encode(payload).length > 2_000_000) return new Response("Payload too large", { status: 413 });
  if (!await verifyStripeSignature(payload, req.headers.get("Stripe-Signature") ?? "", secret)) return new Response("Invalid signature", { status: 400 });
  let event: any;
  try { event = JSON.parse(payload); if (!event || typeof event !== "object" || typeof event.type !== "string" || !event.data?.object || typeof event.data.object !== "object") throw new Error("Invalid event"); } catch { return new Response("Invalid JSON or event", { status: 400 }); }
  const admin = createClient(url, service);
  const object = event.data?.object ?? {};

  if (event.type === "checkout.session.completed" && object.customer && object.client_reference_id) {
    await admin.from("billing_customers").upsert({ user_id: object.client_reference_id, stripe_customer_id: object.customer }, { onConflict: "user_id" });
  }

  if (event.type.startsWith("customer.subscription.") && object.id) {
    const customerId = typeof object.customer === "string" ? object.customer : object.customer?.id;
    const { data: customer, error: customerError } = await admin.from("billing_customers").select("user_id").eq("stripe_customer_id", customerId).maybeSingle();
    if (customerError) return new Response("Could not verify billing customer", { status: 503 });
    if (customer?.user_id) {
      let period;
      try { period = readStripeSubscriptionPeriod(object); }
      catch { console.warn("Stripe subscription period unavailable"); return new Response("Could not verify subscription period", { status: 503 }); }
      const { data: previous, error: previousError } = await admin.from("billing_subscriptions").select("failed_at,last_dunning_email_at").eq("user_id", customer.user_id).maybeSingle();
      if (previousError) return new Response("Could not load subscription", { status: 503 });
      const failedAt = object.status === "past_due" || object.status === "unpaid" ? (previous?.failed_at ?? new Date().toISOString()) : null;
      const { error: saveError } = await admin.from("billing_subscriptions").upsert({
        user_id: customer.user_id,
        stripe_subscription_id: object.id,
        stripe_price_id: object.items?.data?.[0]?.price?.id ?? null,
        status: object.status,
        current_period_start: period.start,
        current_period_end: period.end,
        cancel_at_period_end: Boolean(object.cancel_at_period_end),
        failed_at: failedAt,
        last_dunning_email_at: failedAt ? previous?.last_dunning_email_at ?? null : null,
        updated_at: new Date().toISOString(),
      }, { onConflict: "user_id" });
      if (saveError) return new Response("Could not save subscription", { status: 503 });
      {
        const { data: profile, error: profileError } = await admin.from("profiles").select("role").eq("id", customer.user_id).maybeSingle();
        if (profileError || !profile) return new Response("Could not load billing profile", { status: 503 });
        const entitled = ["active", "trialing", "past_due", "unpaid"].includes(object.status) && (!failedAt || Date.now() - new Date(failedAt).getTime() < 5 * 86400000);
        if (profile.role !== "admin") {
          const { error: entitlementError } = await admin.from("profiles").update({ premium_source: entitled ? "subscription" : "none", updated_at: new Date().toISOString() }).eq("id", customer.user_id);
          if (entitlementError) return new Response("Could not save Premium access", { status: 503 });
        }
      }
    }
  }

  if (event.type === "invoice.paid" || event.type === "invoice.payment_succeeded") {
    const subscriptionId = object.subscription ?? object.parent?.subscription_details?.subscription;
    if (subscriptionId) {
      const { data: sub } = await admin.from("billing_subscriptions").select("user_id").eq("stripe_subscription_id", subscriptionId).maybeSingle();
      if (sub?.user_id) {
        await admin.from("billing_subscriptions").update({ failed_at: null, last_dunning_email_at: null, status: "active", updated_at: new Date().toISOString() }).eq("user_id", sub.user_id);
        const { data: profile } = await admin.from("profiles").select("role").eq("id", sub.user_id).maybeSingle();
        if (profile?.role !== "admin") await admin.from("profiles").update({ premium_source: "subscription", updated_at: new Date().toISOString() }).eq("id", sub.user_id);
      }
    }
  }

  if (event.type === "invoice.payment_failed") {
    const subscriptionId = object.subscription ?? object.parent?.subscription_details?.subscription;
    if (subscriptionId) {
      const { data: sub } = await admin.from("billing_subscriptions").select("user_id").eq("stripe_subscription_id", subscriptionId).maybeSingle();
      if (sub?.user_id) {
        const { data: previous } = await admin.from("billing_subscriptions").select("failed_at,last_dunning_email_at").eq("user_id", sub.user_id).maybeSingle();
        await admin.from("billing_subscriptions").update({ status: "past_due", failed_at: previous?.failed_at ?? new Date().toISOString(), last_dunning_email_at: previous?.last_dunning_email_at ?? null, updated_at: new Date().toISOString() }).eq("user_id", sub.user_id);
      }
    }
  }

  return new Response(JSON.stringify({ received: true }), { headers: { "Content-Type": "application/json" } });
});
