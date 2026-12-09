// Release candidates: the last recorded diagnostic completed product and photo
// retrieval. This is not a live availability guarantee or a rights grant.
// Keep the Edge and client copies identical; the catalogue remains internal.
const candidates = [
  { id: "ami", name: "AMI Paris", roots: ["amiparis.com"] },
  { id: "arte", name: "Arte Antwerp", roots: ["arte-antwerp.com"] },
  { id: "bellerose", name: "Bellerose", roots: ["bellerose.com"] },
  { id: "brooklyn", name: "Brooklyn", roots: ["brooklyn.be"] },
  { id: "tyrwhitt", name: "Charles Tyrwhitt", roots: ["charlestyrwhitt.com", "ctshirts.com"] },
  { id: "colorfulstandard", name: "Colorful Standard", roots: ["colorfulstandard.com"] },
  { id: "danjohn", name: "Dan John", roots: ["danjohn.com"] },
  { id: "e5", name: "e5", roots: ["e5.be", "e5mode.be"] },
  { id: "noexcess", name: "No Excess", roots: ["no-excess.com"] },
  { id: "uniqlo", name: "Uniqlo", roots: ["uniqlo.com"] },
] as const;
const ids = new Set<string>(candidates.map(shop => shop.id));
const hosts = new Set<string>(candidates.flatMap(shop => shop.roots.flatMap(root => [root, "www." + root])));
export const ACTIVE_IMPORT_RETAILER_NAMES = Object.freeze(candidates.map(shop => shop.name));
export const ACTIVE_IMPORT_RETAILER_IDS = Object.freeze(candidates.map(shop => shop.id));
export function isActiveImportRetailer(id: string): boolean { return ids.has(id); }
export function isActiveImportUrl(value: unknown): boolean {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" && !url.username && !url.password && !url.port && !url.hash && hosts.has(url.hostname);
  } catch { return false; }
}
