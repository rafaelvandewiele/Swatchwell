import { describe, expect, it } from "vitest";
import { checkoutIdempotencyKey, inspectCheckoutHistory, inspectOpenCheckouts, inspectSubscriptionList } from "./checkout-safety";

const now = 1800000000000;
const session = {
  status: "open", mode: "subscription", customer: "cus_1", client_reference_id: "user-1",
  metadata: { user_id: "user-1" }, expires_at: now / 1000 + 100,
  url: "https://checkout.stripe.com/c/pay/cs_test_example",
};
const list = (data: unknown[], has_more = false) => ({ data, has_more });
const inspect = (data: unknown) => inspectOpenCheckouts(data, "user-1", "cus_1", now);

describe("checkout safety", () => {
  it("allows only terminal or absent subscriptions", () => {
    expect(inspectSubscriptionList(list([]))).toBe("clear");
    expect(inspectSubscriptionList(list([{ status: "canceled" }, { status: "incomplete_expired" }]))).toBe("clear");
  });
  it.each(["active","trialing","past_due","unpaid","incomplete","paused","future_status"])("blocks %s", status => {
    expect(inspectSubscriptionList(list([{ status }]))).toBe("blocked");
  });
  it("fails closed for incomplete or malformed subscription lists", () => {
    for (const value of [null, {}, { data: [] }, list([], true), list([null]), list([{}])]) {
      expect(inspectSubscriptionList(value)).toBe("unverified");
    }
  });
  it("creates only when there are no open subscription sessions", () => {
    expect(inspect(list([]))).toEqual({ kind: "create" });
    expect(inspect(list([{ status: "open", mode: "payment" }]))).toEqual({ kind: "create" });
  });
  it("reuses exactly one verified session", () => {
    expect(inspect(list([session]))).toEqual({ kind: "reuse", url: session.url });
  });
  it("does not create another session if open checkout identity or URL cannot be verified", () => {
    for (const value of [
      { ...session, client_reference_id: null, metadata: {} },
      { ...session, customer: "cus_other" },
      { ...session, metadata: { user_id: "other" } },
      { ...session, expires_at: now / 1000 },
      { ...session, url: "https://example.com/checkout" },
    ]) expect(inspect(list([value]))).toEqual({ kind: "blocked" });
    expect(inspect(list([session, session]))).toEqual({ kind: "blocked" });
  });
  it("does not create from partial or malformed checkout lists", () => {
    for (const value of [null, {}, { data: [] }, list([], true), list([null]), list([{status:"open",mode:"unknown"}])]) {
      expect(inspect(value)).toEqual({ kind: "unverified" });
    }
  });
});


describe("checkout history and retry identity", () => {
  const historical = { ...session, id: "cs_test_previous", created: now / 1000 - 200, status: "expired" };
  const inspectHistory = (data: unknown, at = now) => inspectCheckoutHistory(data, "user-1", "cus_1", at);
  it("uses the same retry key across a time-window boundary", () => {
    const a = inspectHistory(list([historical]), now);
    const b = inspectHistory(list([historical]), now + 601000);
    expect(a).toEqual(b);
    expect(a).toEqual({ kind: "create", previousSessionId: historical.id, completedSubscriptionId: null });
    expect(checkoutIdempotencyKey("cus_1", historical.id)).toBe("swatchwell-checkout-v2-cus_1-cs_test_previous");
    expect(checkoutIdempotencyKey("cus_1", historical.id)).not.toBe(checkoutIdempotencyKey("cus_1", null));
    expect(checkoutIdempotencyKey("cus_1", historical.id)).not.toBe(checkoutIdempotencyKey("cus_2", historical.id));
  });
  it("uses a deterministic anchor even if the response order varies", () => {
    const newer = { ...historical, id: "cs_test_newer", created: historical.created + 1 };
    const tie = { ...newer, id: "cs_test_z" };
    expect(inspectHistory(list([historical, tie, newer]))).toEqual(inspectHistory(list([newer, historical, tie])));
    expect(inspectHistory(list([newer, historical, tie]))).toEqual({ kind: "create", previousSessionId: tie.id, completedSubscriptionId: null });
    expect(inspectHistory(list([]))).toEqual({ kind: "create", previousSessionId: null, completedSubscriptionId: null });
  });
  it("reuses a verified open session and refuses ambiguous histories", () => {
    const open = { ...historical, ...session };
    expect(inspectHistory(list([open]))).toEqual({ kind: "reuse", url: session.url });
    expect(inspectHistory(list([open, { ...open, id: "cs_test_other" }]))).toEqual({ kind: "blocked" });
    expect(inspectHistory(list([{ ...open, customer: "cus_other" }]))).toEqual({ kind: "unverified" });
    expect(inspectHistory(list([historical, historical]))).toEqual({ kind: "unverified" });
    expect(inspectHistory(list([historical], true))).toEqual({ kind: "unverified" });
  });
  it("requires a completed checkout's subscription to exist and be terminal", () => {
    const completed = { ...historical, status: "complete", subscription: "sub_previous" };
    expect(inspectHistory(list([completed]))).toEqual({ kind: "create", previousSessionId: completed.id, completedSubscriptionId: "sub_previous" });
    expect(inspectHistory(list([{ ...completed, subscription: null }]))).toEqual({ kind: "blocked" });
    expect(inspectSubscriptionList(list([]), "sub_previous")).toBe("unverified");
    expect(inspectSubscriptionList(list([{ id: "sub_other", status: "canceled" }]), "sub_previous")).toBe("unverified");
    expect(inspectSubscriptionList(list([{ id: "sub_previous", status: "active" }]), "sub_previous")).toBe("blocked");
    expect(inspectSubscriptionList(list([{ id: "sub_previous", status: "canceled" }]), "sub_previous")).toBe("clear");
  });
});
