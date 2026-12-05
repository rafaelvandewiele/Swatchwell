// UI entitlement is derived from the server-owned profile. RLS and Edge Functions
// remain the security boundary, independent of this presentation layer.
export const PREMIUM_FEATURES = {
  "Colour combinations": "Explore curated colour combinations and see how your selected pieces work together.",
  "Weekly planner": "Plan seven days of complete layered outfits from your own wardrobe. Keep favourite looks in place and avoid repeating the same combination.",
  "Wardrobe insights": "Understand what you wear, rediscover underused pieces and see the value of your wardrobe over time.",
  "Style profiles": "Save reusable occasion preferences for your outfit suggestions and weekly planning.",
  "Shopping check": "Check potential purchases against the clothes you own, discover combinations and save a private shortlist.",
  "Travel capsule": "Build a considered capsule wardrobe and packing list from clothes you already own.",
  "Outfit history": "Keep track of outfits you have worn, manage garment availability and avoid unnecessary repeats.",
} as const;
export type PremiumFeature = keyof typeof PREMIUM_FEATURES;
export type PremiumAccess = "checking" | "signedout" | "locked" | "allowed" | "error";
export type ProfileAccess = "locked" | "allowed" | "error";
export interface PremiumSnapshot {
  accountId: string;
  accountVersion: number;
  access: ProfileAccess;
}
export function isPremiumFeature(page: string): page is PremiumFeature {
  return Object.prototype.hasOwnProperty.call(PREMIUM_FEATURES, page);
}
export function accessFromProfile(profile: unknown, error: unknown = null): ProfileAccess {
  if (error || !profile || typeof profile !== "object") return "error";
  const data = profile as Record<string, unknown>;
  if (data.role === "admin") return "allowed";
  if (data.role !== "user" || typeof data.is_premium !== "boolean") return "error";
  return data.is_premium ? "allowed" : "locked";
}
export function resolvePremiumAccess(authReady: boolean, accountId: string | null, accountVersion: number, snapshot: PremiumSnapshot | null): PremiumAccess {
  if (!authReady) return "checking";
  if (!accountId) return "signedout";
  if (!snapshot || snapshot.accountId !== accountId || snapshot.accountVersion !== accountVersion) return "checking";
  return snapshot.access;
}
export function premiumCheckoutUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "checkout.stripe.com" && !url.username && !url.password && !url.port ? url.href : null;
  } catch { return null; }
}
