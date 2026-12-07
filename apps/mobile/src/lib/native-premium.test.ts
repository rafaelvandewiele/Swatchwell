import {describe,it,expect,vi} from 'vitest';
vi.mock('./supabase',()=>({supabase:null}));
import {nativePremiumAccess} from './native-premium';
const paid={role:'user',premium:true} as const;
const free={role:'user',premium:false} as const;
describe('native Premium access',()=>{
  it('requires a ready and matching verified account',()=>{
    expect(nativePremiumAccess('loading','a',paid,null)).toBe('checking');
    expect(nativePremiumAccess('signedOut',null,paid,{accountId:'a',access:'allowed'})).toBe('signedout');
    expect(nativePremiumAccess('error','a',paid,{accountId:'a',access:'allowed'})).toBe('error');
    expect(nativePremiumAccess('ready','b',paid,{accountId:'a',access:'allowed'})).toBe('checking');
    expect(nativePremiumAccess('ready','a',paid,null)).toBe('checking');
  });
  it('never promotes an unknown or revoked plan',()=>{
    expect(nativePremiumAccess('ready','a',null,{accountId:'a',access:'allowed'})).toBe('error');
    expect(nativePremiumAccess('ready','a',paid,{accountId:'a',access:'error'})).toBe('error');
    expect(nativePremiumAccess('ready','a',paid,{accountId:'a',access:'locked'})).toBe('locked');
    expect(nativePremiumAccess('ready','a',free,{accountId:'a',access:'allowed'})).toBe('locked');
    expect(nativePremiumAccess('ready','a',paid,{accountId:'a',access:'allowed'})).toBe('allowed');
    expect(nativePremiumAccess('ready','a',{role:'admin',premium:true},{accountId:'a',access:'allowed'})).toBe('allowed');
  });
});
