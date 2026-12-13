import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Run the deterministic CI subset in the existing Pages preview build.
// This is not a live payment, retailer diagnostic or production migration.
const branch = 'review/coordinated-release-dec13';
const root = fileURLToPath(new URL('../', import.meta.url));
const commands = [
  ['runner-policy', 'node', ['scripts/check-ci-runners.mjs'], 30000],
  ['preview-guard', 'node', ['--test', 'scripts/verify-cloudflare-preview.check.mjs'], 30000],
  ['billing-offline', 'node', ['--experimental-transform-types', '--test', 'scripts/billing-sandbox-guard.check.mjs', 'supabase/functions/_shared/billing-return-origin.check.mjs', 'supabase/functions/_shared/contract-recovery.check.mjs', 'scripts/billing-initial-payment-integrity.check.mts', 'scripts/billing-sandbox-observed.check.mts'], 90000],
  ['unit-tests', 'npm', ['test', '--', '--silent', '--reporter=dot'], 180000],
  ['importer-offline', 'npm', ['run', 'test:import:offline'], 120000],
  ['private-import-extension', 'npm', ['run', 'build:private-import'], 90000],
  ['mobile-typecheck', 'npm', ['run', 'typecheck', '--workspace=@swatchwell/mobile'], 120000],
  ['mobile-lint', 'npm', ['run', 'lint', '--workspace=@swatchwell/mobile'], 90000],
  ['native-config', 'node', ['--test', 'scripts/check-native-release.mjs'], 30000],
];

export function verifyPreview(env = process.env, run = spawnSync, log = console.log) {
  if (env.CF_PAGES !== '1' || env.CF_PAGES_BRANCH !== branch) return false;
  if (!/^[a-f0-9]{40}$/.test(env.CF_PAGES_COMMIT_SHA ?? '')) throw new Error('Missing exact preview commit identity');
  // Preview and production share public backend configuration. Do not pass
  // any deployment-specific credentials or VITE/EXPO backend settings to QA.
  const isolated = Object.fromEntries(['PATH', 'HOME', 'USER', 'TMPDIR', 'TMP', 'TEMP', 'LANG', 'LC_ALL'].filter(key => typeof env[key] === 'string').map(key => [key, env[key]]));
  Object.assign(isolated, { CI: '1', NODE_ENV: 'test', EXPO_NO_TELEMETRY: '1', npm_config_offline: 'true', npm_config_audit: 'false', npm_config_fund: 'false' });
  log('[release-preview] commit ' + env.CF_PAGES_COMMIT_SHA);
  for (const [label, command, args, timeout] of commands) {
    log('[release-preview] START ' + label);
    // Pages limits the number of build log lines. Capture the full child
    // output locally, then retain the final summaries and failure details.
    const result = run(command, args, { cwd: root, env: isolated, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, timeout });
    const failed = !!result.error || result.status !== 0 || !!result.signal;
    for (const stream of [result.stdout, result.stderr]) {
      const lines = String(stream ?? '').trimEnd().split(/\r?\n/);
      if (lines.length > (failed ? 160 : 25)) log('[release-preview] Output shortened; showing final ' + (failed ? 160 : 25) + ' lines');
      for (const line of lines.slice(-(failed ? 160 : 25))) if (line) log(line);
    }
    if (failed) throw new Error('Preview check failed: ' + label + ' (' + (result.error?.code ?? result.signal ?? result.status) + ')');
    log('[release-preview] PASS ' + label);
  }
  log('[release-preview] All ' + commands.length + ' checks passed. Starting ordinary web build.');
  return true;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) verifyPreview();
