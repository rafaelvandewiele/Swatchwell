import { findReusableSubscriptionCheckoutUrl } from "./checkout-session.ts";

type RecordValue = Record<string, unknown>;
function record(value: unknown): RecordValue | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as RecordValue : null;
}

// A partial or malformed Stripe list cannot establish that checkout is safe.
function completeList(value: unknown): unknown[] | null {
  const page = record(value);
  return page?.has_more === false && Array.isArray(page.data) ? page.data : null;
}

export function inspectSubscriptionList(value: unknown): "clear" | "blocked" | "unverified" {
  const rows = completeList(value);
  if (!rows) return "unverified";
  for (const candidate of rows) {
    const status = record(candidate)?.status;
    if (status !== "canceled" && status !== "incomplete_expired") {
      // Unknown or missing states also prevent creation.
      return typeof status === "string" && status.length > 0 ? "blocked" : "unverified";
    }
  }
  return "clear";
}

export type CheckoutDecision = { kind: "create" | "blocked" | "unverified" } | { kind: "reuse"; url: string };

export function inspectOpenCheckouts(value: unknown, userId: string, customerId: string, now = Date.now()): CheckoutDecision {
  const rows = completeList(value);
  if (!rows) return { kind: "unverified" };
  const subscriptions: unknown[] = [];
  for (const candidate of rows) {
    const row = record(candidate);
    if (!row || row.status !== "open") return { kind: "unverified" };
    if (row.mode === "subscription") subscriptions.push(row);
    else if (row.mode !== "payment" && row.mode !== "setup") return { kind: "unverified" };
  }
  if (subscriptions.length === 0) return { kind: "create" };
  // Do not open a second checkout or expose an unverified legacy session.
  if (subscriptions.length !== 1) return { kind: "blocked" };
  const url = findReusableSubscriptionCheckoutUrl(subscriptions, userId, customerId, now);
  return url ? { kind: "reuse", url } : { kind: "blocked" };
}
