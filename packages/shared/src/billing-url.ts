export type BillingDestination = "checkout" | "portal";

/** Do not open an arbitrary URL returned by a billing endpoint. */
export function hostedBillingUrl(value: unknown, destination: BillingDestination): string | null {
  if (typeof value !== "string" || value !== value.trim() || /[\u0000-\u0020\u007f]/.test(value)) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.port || url.username || url.password) return null;
    if (destination === "checkout") {
      if (url.hostname !== "checkout.stripe.com" ||
        !/^\/(?:c\/pay|pay)\/[^/]+(?:\/.*)?$/.test(url.pathname)) return null;
    } else if (destination === "portal") {
      if (url.hostname !== "billing.stripe.com" || !/^\/p\/session\/[^/]+(?:\/.*)?$/.test(url.pathname)) return null;
    } else return null;
    return value;
  } catch { return null; }
}
