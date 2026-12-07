/** Canonical marketing origin and exact production origins. Keep both active during migration. */
export const PRIMARY_SITE_ORIGIN = "https://swatchwell.app";
export const LEGACY_SITE_ORIGIN = "https://swatchwell.veyca.dev";
export const PRODUCTION_SITE_ORIGINS = [PRIMARY_SITE_ORIGIN, LEGACY_SITE_ORIGIN] as const;

/** PKCE must finish on the origin that stored the verifier.
 * Preserve the existing non-production callback fallback; never accept an arbitrary redirect target. */
export function authCallbackUrl(origin: string, recovery = false): string {
  const base = origin === PRIMARY_SITE_ORIGIN ? PRIMARY_SITE_ORIGIN : LEGACY_SITE_ORIGIN;
  return base + "/auth/callback" + (recovery ? "?type=recovery" : "");
}
