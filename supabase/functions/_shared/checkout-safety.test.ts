import { describe, expect, it } from "vitest";
import { inspectOpenCheckouts, inspectSubscriptionList } from "./checkout-safety";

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
