import { describe, expect, it } from "vitest";
import { authCallbackUrl, PRIMARY_SITE_ORIGIN, LEGACY_SITE_ORIGIN, PRODUCTION_SITE_ORIGINS } from "./site-origins";

describe("auth callback origins", () => {
  it.each([...PRODUCTION_SITE_ORIGINS, "http://localhost:5173"])("keeps PKCE email callbacks on %s", origin => {
    expect(authCallbackUrl(origin)).toBe(origin + "/auth/callback");
    expect(authCallbackUrl(origin, true)).toBe(origin + "/auth/callback?type=recovery");
  });
  it("uses the new canonical origin without redirecting existing sessions", () => {
    expect(PRIMARY_SITE_ORIGIN).toBe("https://swatchwell.app");
    expect(LEGACY_SITE_ORIGIN).toBe("https://swatchwell.veyca.dev");
  });
  it.each(["https://swatchwell.app.evil.invalid","https://evil.invalid","http://swatchwell.app","https://swatchwell.app:444","https://swatchwell.app/path","https://preview.swatchwell.pages.dev"])("rejects a spoofed or unconfigured origin %s", origin => {
    expect(() => authCallbackUrl(origin)).toThrow("Unsupported authentication callback origin.");
  });
});
