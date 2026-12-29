/** Canonical marketing origin and exact production origins. Keep both active during migration. */
export const PRIMARY_SITE_ORIGIN = "https://swatchwell.app";
export const LEGACY_SITE_ORIGIN = "https://swatchwell.veyca.dev";
export const PRODUCTION_SITE_ORIGINS = [PRIMARY_SITE_ORIGIN, LEGACY_SITE_ORIGIN] as const;

/** Exact origins permitted by Supabase Auth URL Configuration. Unknown origins fail closed so PKCE never crosses origins. */
export const AUTH_CALLBACK_ORIGINS = [...PRODUCTION_SITE_ORIGINS, "http://localhost:5173"] as const;

export function authCallbackUrl(origin: string, recovery = false): string {
  if (!(AUTH_CALLBACK_ORIGINS as readonly string[]).includes(origin)) {
    throw new Error("Unsupported authentication callback origin.");
  }
  return origin + "/auth/callback" + (recovery ? "?type=recovery" : "");
}
