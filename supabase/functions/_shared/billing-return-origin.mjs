// Keep Stripe test-mode navigation separate from live accounts and keep
// Checkout return URLs deterministic across the two production origins.
const primary = "https://swatchwell.app";
const legacy = "https://swatchwell.veyca.dev";

function verifiedSandboxOrigin(value) {
  if (typeof value !== "string" || value.length > 200) return null;
  try {
    const url = new URL(value);
    if (url.origin !== value || url.username || url.password) return null;
    if (url.protocol === "http:" && url.hostname === "localhost" && url.port && Number(url.port) >= 1024) return value;
    if (url.protocol === "https:" && !url.port && /^[a-z0-9-]+\.swatchwell\.pages\.dev$/.test(url.hostname)) return value;
  } catch { /* Invalid configuration must fail closed. */ }
  return null;
}

export function billingReturnOrigin(livemode, origin, sandboxOrigin, destination) {
  if (destination !== "checkout" && destination !== "portal") return null;
  if (livemode === true) {
    if (origin !== primary && origin !== legacy) return null;
    return destination === "checkout" ? primary : origin;
  }
  if (livemode !== false) return null;
  const sandbox = verifiedSandboxOrigin(sandboxOrigin);
  return sandbox && origin === sandbox ? sandbox : null;
}
