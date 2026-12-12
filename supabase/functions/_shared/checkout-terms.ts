/**
 * Merchant-reviewed policy revision. New sessions require the operator to
 * attest to the operational release gates separately from text approval.
 * Stripe enforces the checkbox on hosted Checkout; revision metadata is set
 * exclusively by the server, not taken from the client.
 */
export const CHECKOUT_TERMS_REVISION = "2026-12-08";
export function checkoutTermsReady(configured: string | undefined): boolean {
  return configured === CHECKOUT_TERMS_REVISION;
}

const messages = {
  en: "Premium is a monthly subscription that renews until cancelled. Your statutory withdrawal and refund rights remain unaffected.",
  nl: "Premium is een maandabonnement dat wordt verlengd totdat je opzegt. Je wettelijke herroepings- en terugbetalingsrechten blijven gelden.",
  fr: "Premium est un abonnement mensuel renouvelé jusqu’à résiliation. Vos droits légaux de rétractation et de remboursement restent applicables.",
  de: "Premium ist ein Monatsabonnement, das sich bis zur Kündigung verlängert. Deine gesetzlichen Widerrufs- und Erstattungsrechte bleiben unberührt.",
} as const;

export function applyCheckoutTerms(form: URLSearchParams, language: unknown): void {
  const locale = typeof language === "string" && Object.hasOwn(messages, language)
    ? language as keyof typeof messages : "en";
  form.set("locale", locale);
  form.set("consent_collection[terms_of_service]", "required");
  form.set("metadata[terms_revision]", CHECKOUT_TERMS_REVISION);
  form.set("subscription_data[metadata][terms_revision]", CHECKOUT_TERMS_REVISION);
  form.set("custom_text[submit][message]", messages[locale]);
}

const record = (value:unknown): Record<string,unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string,unknown> : null;

/** Never reuse a pre-policy or unverified open session. This checks the
 * configured checkbox, not customer consent (which occurs after payment UI). */
export function hasCurrentCheckoutTerms(session: unknown): boolean {
  const row=record(session);
  return !!row && record(row.metadata)?.terms_revision === CHECKOUT_TERMS_REVISION &&
    record(row.consent_collection)?.terms_of_service === "required";
}

/** Old sessions are not retroactively made subject to new checkout metadata.
 * A completed newly tagged session lacking consent is an operational incident.
 * It must not cause a successfully paying customer to lose their entitlement. */
export function checkoutTermsIncident(session: unknown): boolean {
  const row=record(session);
  const revision=record(row?.metadata)?.terms_revision;
  if (revision===undefined || revision===null) return false;
  return typeof revision!=="string" || !revision ||
    record(row?.consent_collection)?.terms_of_service!=="required" ||
    record(row?.consent)?.terms_of_service!=="accepted";
}
