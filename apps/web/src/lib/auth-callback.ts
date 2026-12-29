import type { AuthLinkInfo } from "./routes";

export type AuthCallbackFeedback =
  | "idle"
  | "pending"
  | "complete"
  | "error"
  | "confirmed_no_session"
  | "recovery_no_session";

const initialized = new WeakMap<object, Promise<unknown>>();

/** Share the SDK's URL initialization promise across React effect replays. */
export function initializeAuthOnce<T>(
  auth: object & { initialize: () => Promise<T> },
): Promise<T> {
  const existing = initialized.get(auth);
  if (existing) return existing as Promise<T>;
  const promise = Promise.resolve().then(() => auth.initialize());
  initialized.set(auth, promise);
  return promise;
}

export function isMissingPkceVerifierError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { name?: unknown; message?: unknown };
  if (candidate.name === "AuthPKCECodeVerifierMissingError") return true;
  return typeof candidate.message === "string"
    && /both auth code and code verifier should be non-empty/i.test(candidate.message);
}

/** Classify callback state without exposing one-time codes or provider error text. */
export function resolveAuthCallbackFeedback(
  link: AuthLinkInfo,
  hasConfirmedSession: boolean,
  initializationError?: unknown,
): AuthCallbackFeedback {
  if (!link.callback) return "idle";
  if (link.error) return "error";
  if (hasConfirmedSession) return "complete";
  if (link.recovery) return "recovery_no_session";
  if (link.hasCode && isMissingPkceVerifierError(initializationError)) return "confirmed_no_session";
  return "error";
}
