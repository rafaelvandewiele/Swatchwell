import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { createElement, act } from 'react';
import { createRoot } from 'react-dom/client';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

// Keep the DOM runtime optional: normal npm test/build need no new dependency.
const runtime = process.env.SWATCHWELL_SESSION_TEST_RUNTIME;
if (!runtime) throw new Error('Set SWATCHWELL_SESSION_TEST_RUNTIME to a temporary directory containing jsdom@31.0.1; see docs/color-profile-account-release.md.');
const { JSDOM } = createRequire(resolve(runtime, 'package.json'))('jsdom');

const fake = vi.hoisted(() => ({
  user: { id: 'account-a', email_confirmed_at: '2026-01-01' } as { id: string; email_confirmed_at: string } | null,
  listeners: new Set<(event: string, session: {user: {id:string;email_confirmed_at:string}}|null) => void>(),
  emitInitial: false,
  autoJoin: true,
  pendingJoins: [] as Array<(status:string)=>void>,
  getUser: vi.fn(),
  writes: [] as { userId: string; patch: any }[],
  profiles: new Map<string, any>(),
  pendingWrite: null as null | Promise<any>,
}));

vi.mock('../apps/web/src/lib/i18n.tsx', () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock('../apps/web/src/lib/supabase.ts', () => ({
  supabase: {
    auth: {
      getUser: fake.getUser,
      getSession: async()=>({data:{session:fake.user?{user:fake.user,access_token:'synthetic'}:null},error:null}),
      onAuthStateChange: (listener: (event: string, session: {user: {id:string;email_confirmed_at:string}}|null) => void) => {
        fake.listeners.add(listener);
        if(fake.emitInitial)listener('INITIAL_SESSION',fake.user?{user:fake.user}:null);
        return { data: { subscription: { unsubscribe: () => fake.listeners.delete(listener) } } };
      },
    },
    channel: () => {
      const channel={on:()=>channel,subscribe:(listener?:(status:string)=>void)=>{
        if(listener){if(fake.autoJoin)listener('SUBSCRIBED');else fake.pendingJoins.push(listener);}
        return channel;
      }};
      return channel;
    },
    removeChannel: async()=>{},
    from: (table: string) => {
      if (table !== 'user_style_data') throw new Error('Unexpected table: ' + table);
      let userId = '';
      let patch: any = null;
      let revision:string|undefined;
      let profileFilter:string|undefined;
      const builder = {
        select: () => builder,
        eq: (key: string, value: string) => { if(key==='user_id')userId=value;else if(key==='updated_at')revision=value;else if(key==='color_profile')profileFilter=value;else throw new Error('Unexpected filter');return builder; },
        is:(key:string,value:null)=>{if(key!=='color_profile'||value!==null)throw new Error('Unexpected filter');profileFilter='null';return builder;},
        update: (value: any) => { patch = value; return builder; },
        maybeSingle: async () => {
          if (patch) {
            const existing=fake.profiles.get(userId);
            if(!existing||existing.updated_at!==revision||JSON.stringify(existing.color_profile)!==profileFilter)return {data:null,error:null};
            fake.writes.push({ userId, patch });
            if (fake.pendingWrite) return fake.pendingWrite;
            const updated={...existing,...patch};fake.profiles.set(userId,updated);
            return { data: updated, error: null };
          }
          return { data: fake.profiles.get(userId), error: null };
        },
      };
      return builder;
    },
  },
}));

import ColorProfile from '../apps/web/src/features/color-profile/ColorProfile.tsx';
import { createColorProfile } from '../apps/web/src/features/color-profile/color-profile.ts';

let root: ReturnType<typeof createRoot>;
let dom: InstanceType<typeof JSDOM>;
let container: HTMLDivElement;
const tick = () => new Promise(resolve => setTimeout(resolve, 5));
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}
function button(text: string): HTMLButtonElement {
  const result = Array.from(container.querySelectorAll('button')).find(node => node.textContent === text);
  if (!result) throw new Error('Button missing: ' + text + '\n' + container.textContent);
  return result;
}
async function click(text: string) { await act(async () => { button(text).click(); }); }
async function mount() { await act(async () => { root.render(createElement(ColorProfile)); }); }
async function completeWizard() {
  for (let i = 0; i < 20 && !container.textContent?.includes('Save colour profile'); i++) await click('Continue');
}
function emit(event: string) { for (const listener of fake.listeners) listener(event,fake.user?{user:fake.user}:null); }

beforeEach(() => {
  dom = new JSDOM('<div id="root"></div>', { url: 'https://swatchwell.test' });
  dom.window.confirm=()=>true;
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, localStorage: dom.window.localStorage, IS_REACT_ACT_ENVIRONMENT: true });
  container = document.getElementById('root') as HTMLDivElement;
  root = createRoot(container);
  fake.user = { id: 'account-a', email_confirmed_at: '2026-01-01' };
  fake.listeners.clear();
  fake.emitInitial=false;
  fake.autoJoin=true;
  fake.pendingJoins.length=0;
  fake.writes.length = 0;
  fake.pendingWrite = null;
  fake.profiles.clear();
  fake.profiles.set('account-a', { user_id:'account-a',updated_at:'2026-01-01T00:00:00Z',wardrobe: [], saved_outfits: [], color_profile: null });
  fake.profiles.set('account-b', { user_id:'account-b',updated_at:'2026-01-01T00:00:00Z',wardrobe: [], saved_outfits: [], color_profile: null });
  fake.getUser.mockReset().mockImplementation(async () => ({ data: { user: fake.user }, error: null }));
});

afterEach(async () => {
  await act(async () => { root.unmount(); });
  dom.window.close();
});

describe('colour profile account isolation using the actual component and storage helper', () => {
  it('only performs one initial load when the auth callback and getSession both resolve',async()=>{
    fake.emitInitial=true;
    await mount();
    await act(async()=>{await tick();});
    expect(button('Continue').disabled).toBe(false);
    // One getUser in the style read and one explicit verification in the
    // colour loader, not a second invocation of the complete loader.
    expect(fake.getUser).toHaveBeenCalledTimes(2);
    await act(async()=>{emit('INITIAL_SESSION');emit('SIGNED_IN');emit('TOKEN_REFRESHED');await tick();});
    expect(fake.getUser).toHaveBeenCalledTimes(2);
  });
  it('reviews a disagreeable automatic profile and explicitly saves a different styling palette',async()=>{
    fake.profiles.get('account-a').color_profile=createColorProfile({undertone:'neutral',value:'light',chroma:'clear',contrast:'high'});
    await mount();
    expect(container.textContent).toContain('Bright Spring');
    await click('This palette does not suit me');
    expect(container.querySelectorAll('.palette-review-card')).toHaveLength(12);
    expect(fake.writes).toEqual([]);
    const winter=[...container.querySelectorAll<HTMLButtonElement>('.palette-review-card')].find(item=>item.textContent?.includes('Deep Winter'))!;
    await act(async()=>{winter.click();});
    expect(fake.writes).toEqual([]);
    await click('Cancel');
    expect(container.textContent).toContain('Bright Spring');
    await click('This palette does not suit me');
    await act(async()=>{[...container.querySelectorAll<HTMLButtonElement>('.palette-review-card')].find(item=>item.textContent?.includes('Deep Winter'))!.click();});
    await click('Save colour profile');
    expect(fake.writes).toHaveLength(1);
    expect(fake.profiles.get('account-a').color_profile.profile.preferredSubSeason).toBe('deep-winter');
    expect(fake.profiles.get('account-a').color_profile.analysis.selection.recommendedSubSeason).toBe('bright-spring');
    expect(container.textContent).toContain('Your selected styling palette');
    expect(container.textContent).toContain('Deep Winter');
    await click('This palette does not suit me');
    await click('Use automatic recommendation');
    await click('Save colour profile');
    expect(fake.profiles.get('account-a').color_profile.profile.preferredSubSeason).toBeUndefined();
    expect(fake.profiles.get('account-a').color_profile.analysis.subSeason).toBe('bright-spring');
  });

  it('saves and resets only the account whose profile was loaded', async () => {
    await mount();
    await completeWizard();
    await click('Save colour profile');
    expect(container.textContent).toContain('YOUR CURRENT PROFILE');
    await click('Reset profile');
    expect(fake.writes.map(write => write.userId)).toEqual(['account-a', 'account-a']);
    expect(fake.writes[0].patch.color_profile).toBeTruthy();
    expect(fake.writes[1].patch.color_profile).toBeNull();
    expect(container.textContent).toContain('STEP 1 OF');
  });

  it('does not save account A answers into B when the save auth lookup resolves after a switch', async () => {
    await mount();
    await completeWizard();
    const auth = deferred<any>();
    fake.getUser.mockImplementationOnce(() => auth.promise);
    await click('Save colour profile');
    fake.user = { id: 'account-b', email_confirmed_at: '2026-01-01' };
    await act(async () => { auth.resolve({ data: { user: fake.user }, error: null }); });
    expect(fake.writes).toEqual([]);
    expect(container.textContent).toContain('Your profile could not be saved');
  });

  it('does not clear B when an account A reset auth lookup resolves after a switch', async () => {
    fake.profiles.get('account-a').color_profile = createColorProfile({ undertone: 'warm', value: 'light', chroma: 'clear', contrast: 'low' });
    await mount();
    const auth = deferred<any>();
    fake.getUser.mockImplementationOnce(() => auth.promise);
    await click('Reset profile');
    fake.user = { id: 'account-b', email_confirmed_at: '2026-01-01' };
    await act(async () => { auth.resolve({ data: { user: fake.user }, error: null }); });
    expect(fake.writes).toEqual([]);
    expect(container.textContent).toContain('YOUR CURRENT PROFILE');
    expect(container.querySelector('[role=alert]')?.textContent).toContain('Your profile could not be removed');
  });

  it('does not display a completed A save after B has loaded', async () => {
    await mount();
    await completeWizard();
    const write = deferred<any>();
    fake.pendingWrite = write.promise;
    await click('Save colour profile');
    fake.pendingWrite = null;
    fake.user = { id: 'account-b', email_confirmed_at: '2026-01-01' };
    await act(async () => { emit('SIGNED_IN'); await tick(); });
    expect(container.textContent).not.toContain('YOUR CURRENT PROFILE');
    await act(async () => { write.resolve({ data: { user_id: 'account-a' }, error: null }); });
    expect(container.textContent).not.toContain('YOUR CURRENT PROFILE');
    expect(container.textContent).toContain('STEP 1 OF');
  });

  it('does not clear a newly loaded B profile when an older A reset completes', async () => {
    fake.profiles.get('account-a').color_profile = createColorProfile({ undertone: 'warm', value: 'light', chroma: 'clear', contrast: 'low' });
    fake.profiles.get('account-b').color_profile = createColorProfile({ undertone: 'cool', value: 'deep', chroma: 'clear', contrast: 'high' });
    await mount();
    const write = deferred<any>();
    fake.pendingWrite = write.promise;
    await click('Reset profile');
    fake.pendingWrite = null;
    fake.user = { id: 'account-b', email_confirmed_at: '2026-01-01' };
    await act(async () => { emit('SIGNED_IN'); await tick(); });
    expect(container.textContent).toContain('YOUR CURRENT PROFILE');
    await act(async () => { write.resolve({ data: { user_id: 'account-a' }, error: null }); });
    expect(container.textContent).toContain('YOUR CURRENT PROFILE');
  });

  it('does not persist a profile when no verified account was loaded', async () => {
    fake.user = null;
    await mount();
    await completeWizard();
    fake.user = { id: 'account-b', email_confirmed_at: '2026-01-01' };
    await click('Save colour profile');
    expect(fake.writes).toEqual([]);
  });

  it('offers a retry after an initial transient auth read without allowing an unbound draft',async()=>{
    fake.getUser.mockResolvedValueOnce({data:{user:null},error:new Error('Temporary connection failure')});
    await mount();
    expect(container.querySelector('[role=alert]')?.textContent).toContain('could not be loaded');
    expect(button('Continue').disabled).toBe(true);
    expect(button('Reload colour profile').disabled).toBe(false);
    await click('Continue');
    expect(container.textContent).toContain('STEP 1 OF');
    await click('Reload colour profile');
    expect(container.querySelector('[role=alert]')).toBeNull();
    expect(button('Continue').disabled).toBe(false);
    await completeWizard();await click('Save colour profile');
    expect(fake.writes.map(write=>write.userId)).toEqual(['account-a']);
  });

  it('offers a retry even when the first raw snapshot is invalid',async()=>{
    const row=fake.profiles.get('account-a');
    row.updated_at='invalid-revision';
    await mount();
    expect(button('Reload colour profile').disabled).toBe(false);
    expect(button('Continue').disabled).toBe(true);
    row.updated_at='2026-01-01T00:00:00Z';
    await click('Reload colour profile');
    expect(container.querySelector('[role=alert]')).toBeNull();
    expect(button('Continue').disabled).toBe(false);
    expect(fake.writes).toEqual([]);
  });

  it('keeps unsaved answers when the same account receives SIGNED_IN', async () => {
    await mount();await click('Continue');
    expect(container.textContent).toContain('STEP 2 OF');
    await act(async()=>{emit('SIGNED_IN');await tick();});
    expect(container.textContent).toContain('STEP 2 OF');
    expect(fake.writes).toEqual([]);
  });

  it.each([true,false])('preserves a draft when the same account has saved a different cloud profile (realtime joined immediately: %s)',async(autoJoin)=>{
    fake.autoJoin=autoJoin;
    await mount();await completeWizard();
    const newer=createColorProfile({undertone:'cool',value:'deep',chroma:'clear',contrast:'high'});
    fake.profiles.get('account-a').color_profile=newer;
    await click('Save colour profile');
    expect(fake.writes).toEqual([]);
    expect(container.querySelector('[role=alert]')?.textContent).toContain('changed on another device');
    expect(container.textContent).toContain('Save colour profile');
    dom.window.confirm=()=>false;
    await click('Discard unsaved changes');
    expect(container.textContent).toContain('Save colour profile');
    dom.window.confirm=()=>true;
    await click('Discard unsaved changes');
    if(!autoJoin){
      // The first join deliberately has not been acknowledged. The actual
      // read gate must wait, without writing the discarded draft.
      expect(container.textContent).toContain('Loading your account colour profile');
      expect(fake.writes).toEqual([]);
      expect(fake.pendingJoins).toHaveLength(1);
      await act(async()=>{for(const joined of fake.pendingJoins.splice(0))joined('SUBSCRIBED');});
    }
    expect(container.textContent).toContain('YOUR CURRENT PROFILE');
    expect(container.querySelector('[role=alert]')).toBeNull();
    expect(fake.writes).toEqual([]);
    expect(fake.profiles.get('account-a').color_profile).toEqual(newer);
  });
  it('refuses to reset a newer cloud profile and allows cancelling the confirmation',async()=>{
    fake.profiles.get('account-a').color_profile=createColorProfile({undertone:'warm',value:'light',chroma:'clear',contrast:'low'});
    await mount();
    dom.window.confirm=()=>false;await click('Reset profile');expect(fake.writes).toEqual([]);
    dom.window.confirm=()=>true;
    const newer=createColorProfile({undertone:'cool',value:'deep',chroma:'clear',contrast:'high'});
    fake.profiles.get('account-a').color_profile=newer;
    await click('Reset profile');
    expect(fake.writes).toEqual([]);
    expect(container.querySelector('[role=alert]')?.textContent).toContain('changed on another device');
    expect(fake.profiles.get('account-a').color_profile).toEqual(newer);
  });

  it('defers auth reads until the task after the auth-state callback', async () => {
    await mount();
    const before = fake.getUser.mock.calls.length;
    await act(async () => {
      emit('USER_UPDATED');
      await Promise.resolve();
      expect(fake.getUser.mock.calls.length).toBe(before);
      await tick();
    });
    expect(fake.getUser.mock.calls.length).toBeGreaterThan(before);
  });
});
