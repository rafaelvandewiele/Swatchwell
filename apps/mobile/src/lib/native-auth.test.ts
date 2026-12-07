import { describe, expect, it } from 'vitest';
import { nativeAuthCallbackUrl, readNativeAuthCallback, readNativePlan } from './native-auth';

describe('native PKCE callbacks', () => {
  it('distinguishes registration and password recovery', () => {
    expect(nativeAuthCallbackUrl()).toBe('swatchwell://auth/callback');
    expect(nativeAuthCallbackUrl(true)).toBe('swatchwell://auth/callback?type=recovery');
    expect(readNativeAuthCallback({ code:'abc-123' })).toEqual({ ok:true,code:'abc-123',recovery:false });
    expect(readNativeAuthCallback({ code:'abc-123',type:'recovery' })).toEqual({ ok:true,code:'abc-123',recovery:true });
    expect(readNativeAuthCallback({ code:'abc-123',type:'signup' })).toEqual({ ok:true,code:'abc-123',recovery:false });
  });
  it.each([
    {}, {code:''}, {code:['one','two']}, {code:'a b'}, {code:'x'.repeat(2049)},
    {code:'abc',type:['recovery','signup']}, {code:'abc',type:'unknown'},
    {code:'abc',error:'access_denied'}, {code:'abc',error_description:'expired'},
    {code:'abc',access_token:'token'}, {code:'abc',refresh_token:'token'},
  ])('rejects invalid or ambiguous callback parameters', params => {
    expect(readNativeAuthCallback(params)).toEqual({ok:false});
  });
});

describe('native account plan', () => {
  it('never reports an unavailable profile as Free', () => {
    expect(readNativePlan(null)).toBeNull();
    expect(readNativePlan({role:'user'})).toBeNull();
    expect(readNativePlan({role:'user',is_premium:'false'})).toBeNull();
  });
  it('preserves verified admin entitlement and normal account plans', () => {
    expect(readNativePlan({role:'admin',is_premium:false})).toEqual({role:'admin',premium:true});
    expect(readNativePlan({role:'user',is_premium:true})).toEqual({role:'user',premium:true});
    expect(readNativePlan({role:'user',is_premium:false})).toEqual({role:'user',premium:false});
  });
});
