import { describe, expect, it, vi } from "vitest";
import { initializeAuthOnce, isMissingPkceVerifierError, resolveAuthCallbackFeedback } from "./auth-callback";
import type { AuthLinkInfo } from "./routes";

const signupLink: AuthLinkInfo = { callback: true, recovery: false, error: false, hasCode: true };
const recoveryLink: AuthLinkInfo = { callback: true, recovery: true, error: false, hasCode: true };

describe("Auth callback feedback", () => {
  it("explains that a confirmed signup has no browser session when PKCE lacks its verifier", () => {
    const error = { code: "validation_failed", message: "invalid request: both auth code and code verifier should be non-empty" };
    expect(isMissingPkceVerifierError(error)).toBe(true);
    expect(resolveAuthCallbackFeedback(signupLink, false, error)).toBe("confirmed_no_session");
  });
  it("does not claim confirmation for other code exchange failures", () => {
    expect(resolveAuthCallbackFeedback(signupLink, false, { message: "invalid flow state" })).toBe("error");
  });
  it("shows a recovery-specific message when a reset link does not create a session", () => {
    expect(resolveAuthCallbackFeedback(recoveryLink, false, { message: "missing verifier" })).toBe("recovery_no_session");
  });
  it("clears an earlier callback error when a confirmed session is available", () => {
    expect(resolveAuthCallbackFeedback(signupLink, true, { message: "stale failure" })).toBe("complete");
  });
  it("preserves explicit provider errors", () => {
    expect(resolveAuthCallbackFeedback({ ...signupLink, error: true }, true)).toBe("error");
  });
  it("shares one SDK initialization across concurrent React effect replays", async () => {
    const initialize = vi.fn(async () => ({ error: null }));
    const auth = { initialize };
    await Promise.all([initializeAuthOnce(auth), initializeAuthOnce(auth), initializeAuthOnce(auth)]);
    expect(initialize).toHaveBeenCalledTimes(1);
  });
});
