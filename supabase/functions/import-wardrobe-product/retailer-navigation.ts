import { isActiveImportUrl } from "./retailer-release.ts";

// Known navigation routes, not an exhaustive product allowlist. Reject only
// observed non-product paths, leaving unknown product routes to the parser.
export function isKnownRetailerNavigation(value: unknown): boolean {
  if (typeof value !== "string" && !(value instanceof URL)) return false;
  try {
    const page = new URL(value instanceof URL ? value.href : value.trim());
    if (page.protocol !== "https:" || page.port || page.username || page.password) return false;
    const host = page.hostname.replace(/^www\./, "");
    const path = page.pathname;
    if (path === "/" && isActiveImportUrl(page.href)) return true;
    if (host === "riverwoods.net") return path === "/";
    if (host !== "pullandbear.com") return false;
    // The Belgian catalogue publishes -n<number> category links and /null
    // placeholders, neither of which identifies an individual garment.
    return path === "/" || /^\/null\/?$/i.test(path) || /-n\d{4,10}\/?$/i.test(path);
  } catch { return false; }
}
