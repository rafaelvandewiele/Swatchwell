export const NATIVE_AUTH_CALLBACK = 'swatchwell://auth/callback';
export const PRIMARY_WEBSITE = 'https://swatchwell.app';

export function nativeAuthCallbackUrl(recovery = false): string {
  return NATIVE_AUTH_CALLBACK + (recovery ? '?type=recovery' : '');
}

type Params = Record<string, string | string[] | undefined>;
export type NativeAuthCallback =
  | { ok: true; code: string; recovery: boolean }
  | { ok: false };

/** The callback route accepts only PKCE codes. Never accept access tokens,
 * redirect destinations, duplicate parameters or provider error messages. */
export function readNativeAuthCallback(params: Params): NativeAuthCallback {
  if (params.error !== undefined || params.error_code !== undefined ||
      params.error_description !== undefined || params.access_token !== undefined ||
      params.refresh_token !== undefined) return { ok: false };
  const code = params.code;
  const type = params.type;
  if (typeof code !== 'string' || code.length === 0 || code.length > 2048 ||
      !/^[A-Za-z0-9._~-]+$/.test(code) ||
      (type !== undefined && type !== 'recovery' && type !== 'signup')) return { ok: false };
  return { ok: true, code, recovery: type === 'recovery' };
}

export interface NativePlan {
  role: 'admin' | 'user';
  premium: boolean;
}

/** Missing/failed profile reads must not turn a paying user into a free user. */
export function readNativePlan(value: unknown): NativePlan | null {
  if (!value || typeof value !== 'object' || !('role' in value)) return null;
  if (value.role === 'admin') return { role: 'admin', premium: true };
  if (value.role !== 'user' || !('is_premium' in value) ||
      typeof value.is_premium !== 'boolean') return null;
  return { role: 'user', premium: value.is_premium };
}
