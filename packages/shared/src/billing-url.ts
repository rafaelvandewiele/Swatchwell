export type BillingDestination = "checkout" | "portal";

function isPortalDestination(url: URL): boolean {
  // Stripe's current hosted portal uses a query token on /p/session
  // (or /p/session/flow for a deep link). Retain the legacy path token.
  // Never accept another host, an arbitrary redirect parameter or a
  // token-less flow path. Keep the opaque provider token unchanged.
  if(url.hostname!=="billing.stripe.com"||url.hash)return false;
  if(url.pathname==="/p/session"||url.pathname==="/p/session/flow"){
    const secrets=url.searchParams.getAll("secret");
    let unexpected=false;
    url.searchParams.forEach((_value,key)=>{if(key!=="secret")unexpected=true;});
    return secrets.length===1&&/^[A-Za-z0-9_+/-]+={0,2}$/.test(secrets[0])&&secrets[0].length<=4096&&
      !unexpected;
  }
  return !url.search&&/^\/p\/session\/[A-Za-z0-9_-]+$/.test(url.pathname);
}

/** Do not open an arbitrary URL returned by a billing endpoint. */
export function hostedBillingUrl(value: unknown, destination: BillingDestination): string | null {
  if (typeof value !== "string" || value !== value.trim() || /[\u0000-\u0020\u007f\\]/.test(value)) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.port || url.username || url.password) return null;
    if (destination === "checkout") {
      if (url.hostname !== "checkout.stripe.com" ||
        !/^\/(?:[cg]\/pay|pay)\/[^/]+(?:\/.*)?$/.test(url.pathname)) return null;
    } else if (destination === "portal") {
      if (!isPortalDestination(url)) return null;
    } else return null;
    return value;
  } catch { return null; }
}
