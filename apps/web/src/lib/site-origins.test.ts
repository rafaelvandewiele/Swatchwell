import { describe, expect, it } from "vitest";
import { authCallbackUrl, PRIMARY_SITE_ORIGIN, LEGACY_SITE_ORIGIN, PRODUCTION_SITE_ORIGINS } from "./site-origins";

describe("dual production origins", () => {
  it.each(PRODUCTION_SITE_ORIGINS)("keeps PKCE email callbacks on %s", origin => {
    expect(authCallbackUrl(origin)).toBe(origin + "/auth/callback");
    expect(authCallbackUrl(origin, true)).toBe(origin + "/auth/callback?type=recovery");
  });
  it("uses the new canonical origin without redirecting existing sessions", () => {
    expect(PRIMARY_SITE_ORIGIN).toBe("https://swatchwell.app");
    expect(LEGACY_SITE_ORIGIN).toBe("https://swatchwell.veyca.dev");
  });
  it.each(["https://swatchwell.app.evil.invalid","https://evil.invalid","http://swatchwell.app","https://swatchwell.app:444","https://swatchwell.app/path"])("does not accept a spoofed or arbitrary origin %s", origin => {
    expect(authCallbackUrl(origin)).toBe(LEGACY_SITE_ORIGIN + "/auth/callback");
  });
});
