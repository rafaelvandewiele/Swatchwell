import assert from 'node:assert/strict';
import { test } from 'node:test';
import { verifyPreview } from './verify-cloudflare-preview.mjs';
const env = { CF_PAGES: '1', CF_PAGES_BRANCH: 'review/coordinated-release-dec13', CF_PAGES_COMMIT_SHA: 'a'.repeat(40), PATH: '/usr/bin', VITE_SUPABASE_URL: 'https://production.invalid', STRIPE_SECRET_KEY: 'never-forward', RESEND_API_KEY: 'never-forward', EXPO_PUBLIC_SUPABASE_URL: 'https://production.invalid', NODE_OPTIONS: '--inspect' };
const silent = () => {};
test('local, main and other preview builds do not run the release checks', () => {
  for (const config of [{}, { ...env, CF_PAGES: '0' }, { ...env, CF_PAGES_BRANCH: 'main' }, { ...env, CF_PAGES_BRANCH: 'feature/other' }]) {
    assert.equal(verifyPreview(config, () => assert.fail('Unexpected process'), silent), false);
  }
});
test('the exact preview commit is required before any subprocess', () => {
  for (const sha of ['', 'main', '1234567']) assert.throws(() => verifyPreview({ ...env, CF_PAGES_COMMIT_SHA: sha }, () => assert.fail('Unexpected process'), silent), /commit identity/);
});
test('all nine checks run with an allowlisted environment and no network install', () => {
  const calls = [];
  assert.equal(verifyPreview(env, (command, args, options) => {
    calls.push([command, args]);
    assert.equal(options.env.PATH, env.PATH);
    assert.equal(options.env.CI, '1');
    assert.equal(options.env.npm_config_offline, 'true');
    assert.equal(options.env.EXPO_NO_TELEMETRY, '1');
    for (const key of ['VITE_SUPABASE_URL', 'STRIPE_SECRET_KEY', 'RESEND_API_KEY', 'EXPO_PUBLIC_SUPABASE_URL', 'NODE_OPTIONS', 'CF_PAGES_COMMIT_SHA']) assert.equal(Object.hasOwn(options.env, key), false);
    assert.ok(options.timeout > 0);
    assert.deepEqual(options.stdio, ['ignore', 'pipe', 'pipe']);
    assert.equal(options.encoding, 'utf8');
    assert.ok(options.maxBuffer >= 1024 * 1024);
    return { status: 0, signal: null };
  }, silent), true);
  assert.equal(calls.length, 9);
  assert.deepEqual(calls.map(([cmd, args]) => [cmd, args[0]]), [['node', 'scripts/check-ci-runners.mjs'], ['node', '--test'], ['node', '--experimental-transform-types'], ['npm', 'test'], ['npm', 'run'], ['npm', 'run'], ['npm', 'run'], ['npm', 'run'], ['node', '--test']]);
});
test('failed, killed or timed-out subprocesses stop before the ordinary build', () => {
  for (const result of [{ status: 1 }, { status: null, signal: 'SIGTERM' }, { error: { code: 'ETIMEDOUT' }, status: null }]) {
    let calls = 0;
    assert.throws(() => verifyPreview(env, () => ++calls === 2 ? result : { status: 0 }, silent), /Preview check failed: preview-guard/);
    assert.equal(calls, 2);
  }
});

test('verbose results keep the test summaries and failure tail within the Pages log limit', () => {
  const logs = [];
  const noisy = Array.from({ length: 1500 }, (_, i) => 'fixture log ' + i).join('\n');
  let calls = 0;
  assert.throws(() => verifyPreview(env, () => ++calls === 2 ? { status: 1, stdout: noisy + '\nFAILED ASSERTION', stderr: 'Failure details' } : { status: 0, stdout: noisy + '\nTest summary: passed' }, line => logs.push(line)), /Preview check failed: preview-guard/);
  assert.ok(logs.includes('Test summary: passed'));
  assert.ok(logs.includes('FAILED ASSERTION'));
  assert.ok(logs.includes('Failure details'));
  assert.ok(!logs.includes('fixture log 0'));
  assert.ok(logs.length < 220);
});
