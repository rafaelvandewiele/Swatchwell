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

export function inspectSubscriptionList(value: unknown, requiredCompletedSubscriptionId: string | null = null): "clear" | "blocked" | "unverified" {
  const rows = completeList(value);
  if (!rows) return "unverified";
  let foundCompleted = requiredCompletedSubscriptionId === null;
  for (const candidate of rows) {
    const row = record(candidate);
    const status = row?.status;
    if (requiredCompletedSubscriptionId !== null && row?.id === requiredCompletedSubscriptionId) foundCompleted = true;
    if (status !== "canceled" && status !== "incomplete_expired") {
      // Unknown or missing states also prevent creation.
      return typeof status === "string" && status.length > 0 ? "blocked" : "unverified";
    }
  }
  return foundCompleted ? "clear" : "unverified";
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

export type CheckoutHistoryDecision =
  | { kind: "blocked" | "unverified" }
  | { kind: "reuse"; url: string }
  | { kind: "create"; previousSessionId: string | null; completedSubscriptionId: string | null };

// Read one history snapshot, rather than deriving a new key from a clock window.
// Concurrent requests seeing the same history must use the same Stripe key.
export function inspectCheckoutHistory(value: unknown, userId: string, customerId: string, now = Date.now()): CheckoutHistoryDecision {
  const rows = completeList(value);
  if (!rows) return { kind: "unverified" };
  const sessions: RecordValue[] = [];
  const seen = new Set<string>();
  for (const candidate of rows) {
    const row = record(candidate);
    if (!row || (row.status !== "open" && row.status !== "expired" && row.status !== "complete")) return { kind: "unverified" };
    if (row.mode === "payment" || row.mode === "setup") continue;
    if (row.mode !== "subscription") return { kind: "unverified" };
    const customer = typeof row.customer === "string" ? row.customer : record(row.customer)?.id;
    if (customer !== customerId || typeof row.id !== "string" || !/^cs_[A-Za-z0-9_]+$/.test(row.id) ||
        typeof row.created !== "number" || !Number.isSafeInteger(row.created) || row.created <= 0 ||
        seen.has(row.id)) return { kind: "unverified" };
    seen.add(row.id);
    sessions.push(row);
  }
  const open = sessions.filter(row => row.status === "open");
  const decision = inspectOpenCheckouts({ data: open, has_more: false }, userId, customerId, now);
  if (decision.kind === "reuse") return decision;
  if (decision.kind !== "create") return { kind: decision.kind };

  // Resolve the most recent session deterministically, even when timestamps tie.
  sessions.sort((a, b) => Number(b.created) - Number(a.created) ||
    (String(a.id) < String(b.id) ? 1 : String(a.id) > String(b.id) ? -1 : 0));
  const latestComplete = sessions.find(row => row.status === "complete");
  const completedId = latestComplete
    ? (typeof latestComplete.subscription === "string" ? latestComplete.subscription : record(latestComplete.subscription)?.id)
    : null;
  if (latestComplete && (typeof completedId !== "string" || !/^sub_[A-Za-z0-9_]+$/.test(completedId))) {
    // Stripe can mark checkout complete before payment finishes. Do not retry
    // while the completed subscription cannot be verified.
    return { kind: "blocked" };
  }
  return {
    kind: "create",
    previousSessionId: sessions.length ? String(sessions[0].id) : null,
    completedSubscriptionId: typeof completedId === "string" ? completedId : null,
  };
}

export function checkoutIdempotencyKey(customerId: string, previousSessionId: string | null): string {
  return "swatchwell-checkout-v2-" + customerId + "-" + (previousSessionId ?? "first");
}
