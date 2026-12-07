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
      onAuthStateChange: (listener: (event: string, session: {user: {id:string;email_confirmed_at:string}}|null) => void) => {
        fake.listeners.add(listener);
        return { data: { subscription: { unsubscribe: () => fake.listeners.delete(listener) } } };
      },
    },
    channel: () => {const channel={on:()=>channel,subscribe:()=>channel};return channel;},
    removeChannel: async()=>{},
    from: (table: string) => {
      if (table !== 'user_style_data') throw new Error('Unexpected table: ' + table);
      let userId = '';
      let patch: any = null;
      const builder = {
        select: () => builder,
        eq: (key: string, value: string) => { if (key !== 'user_id') throw new Error('Unexpected filter'); userId = value; return builder; },
        update: (value: any) => { patch = value; return builder; },
        maybeSingle: async () => {
          if (patch) {
            fake.writes.push({ userId, patch });
            if (fake.pendingWrite) return fake.pendingWrite;
            fake.profiles.set(userId, { ...fake.profiles.get(userId), ...patch });
            return { data: { user_id: userId }, error: null };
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
  for (let i = 0; i < 10 && !container.textContent?.includes('Save colour profile'); i++) await click('Continue');
}
function emit(event: string) { for (const listener of fake.listeners) listener(event,fake.user?{user:fake.user}:null); }

beforeEach(() => {
  dom = new JSDOM('<div id="root"></div>', { url: 'https://swatchwell.test' });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, localStorage: dom.window.localStorage, IS_REACT_ACT_ENVIRONMENT: true });
  container = document.getElementById('root') as HTMLDivElement;
  root = createRoot(container);
  fake.user = { id: 'account-a', email_confirmed_at: '2026-01-01' };
  fake.listeners.clear();
  fake.writes.length = 0;
  fake.pendingWrite = null;
  fake.profiles.clear();
  fake.profiles.set('account-a', { wardrobe: [], saved_outfits: [], color_profile: null });
  fake.profiles.set('account-b', { wardrobe: [], saved_outfits: [], color_profile: null });
  fake.getUser.mockReset().mockImplementation(async () => ({ data: { user: fake.user }, error: null }));
});

afterEach(async () => {
  await act(async () => { root.unmount(); });
  dom.window.close();
});

describe('colour profile account isolation using the actual component and storage helper', () => {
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

  it('keeps unsaved answers when the same account receives SIGNED_IN', async () => {
    await mount();await click('Continue');
    expect(container.textContent).toContain('STEP 2 OF');
    await act(async()=>{emit('SIGNED_IN');await tick();});
    expect(container.textContent).toContain('STEP 2 OF');
    expect(fake.writes).toEqual([]);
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
