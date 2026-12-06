#!/usr/bin/env bash
# Disposable Supabase stack only. Never link to or use a hosted project.
set -euo pipefail
: "${RUNNER_TEMP:?Requires a disposable runner temp directory}"
: "${GITHUB_WORKSPACE:?Requires a checkout}"
root="$(mktemp -d "$RUNNER_TEMP/swatchwell-wear-native.XXXXXX")"
cleanup() {
  if [ -f "$root/supabase/config.toml" ]; then
    (cd "$root" && supabase stop --no-backup >/dev/null 2>&1) || true
  fi
  rm -rf "$root"
}
trap cleanup EXIT
unset SUPABASE_ACCESS_TOKEN SUPABASE_DB_PASSWORD SUPABASE_PROJECT_ID SUPABASE_PROJECT_REF
docker info >/dev/null
supabase --version
supabase init --help >/dev/null
supabase migration new --help >/dev/null
supabase start --help >/dev/null
supabase status --help >/dev/null
supabase stop --help >/dev/null
cd "$root"
supabase init
mkdir -p supabase/migrations supabase/functions/_shared supabase/functions/wear-history-mutate
for migration in 20261104000100_user_profiles_and_admin.sql 20261106000300_profile_names.sql 20261107000100_profile_language_and_settings.sql 20261119000100_premium_weekly_outfit_plans.sql 20261120000200_premium_wardrobe_insights.sql 20261120000300_premium_outfit_rotation.sql; do
  cp "$GITHUB_WORKSPACE/supabase/migrations/$migration" supabase/migrations/
done
if [ "${SWATCHWELL_BROWSER_WEAR_TEST:-0}" = 1 ]; then
  for migration in 20261105000100_user_style_data.sql 20261106000200_color_profile_storage.sql 20261111000100_stripe_subscriptions.sql 20261205143213_premium_style_profiles_atomic.sql 20261205143505_bind_style_profile_save_to_account.sql; do
    cp "$GITHUB_WORKSPACE/supabase/migrations/$migration" supabase/migrations/
  done
fi
if [ "${SWATCHWELL_CUTOVER_REHEARSAL:-0}" != 1 ]; then
  supabase migration new wear_history_review
  migration="$(find supabase/migrations -maxdepth 1 -name '*_wear_history_review.sql' -print)"
  test "$(printf '%s\n' "$migration" | wc -l)" = 1
  test -f "$migration"
  cp "$GITHUB_WORKSPACE/supabase/review/atomic-wear-history.sql" "$migration"
fi
cp "$GITHUB_WORKSPACE/supabase/functions/_shared/wear-history-command.mjs" supabase/functions/_shared/
cp "$GITHUB_WORKSPACE/supabase/functions/wear-history-mutate/index.ts" supabase/functions/wear-history-mutate/
printf '\n[functions.wear-history-mutate]\nverify_jwt = false\n' >> supabase/config.toml
printf 'WEAR_HISTORY_EXTRA_ORIGINS=http://127.0.0.1:4173\n' > supabase/functions/.env
unset WEAR_HISTORY_ATOMIC_ENABLED
# Keep the CLI's printed local keys out of workflow logs.
echo "Starting isolated Supabase services"
if ! supabase start -x studio,imgproxy,logflare,vector,supavisor >"$root/start.log" 2>&1; then
  echo "Disposable Supabase startup failed; no hosted project was contacted."
  grep -Ei 'error|failed|cannot|denied|not found|unavailable|timeout|Docker' "$root/start.log" | tail -n 25 | cut -c1-400 || true
  exit 1
fi
supabase status -o env >"$root/local.env"
set -a
source "$root/local.env"
set +a
runtime="$root/runtime"
mkdir -p "$runtime"
printf '{"private":true}' >"$runtime/package.json"
npm install --prefix "$runtime" --ignore-scripts --no-audit --no-fund @supabase/supabase-js@2.119.0 pg@8.16.3
export SWATCHWELL_NATIVE_WEAR_TEST=1 SWATCHWELL_WEAR_TEST_RUNTIME="$runtime"
export SWATCHWELL_LOCAL_URL="$API_URL" SWATCHWELL_LOCAL_DB_URL="$DB_URL"
export SWATCHWELL_LOCAL_ANON_KEY="$ANON_KEY" SWATCHWELL_LOCAL_SERVICE_KEY="$SERVICE_ROLE_KEY"
if [ "${SWATCHWELL_CUTOVER_REHEARSAL:-0}" = 1 ]; then
  export SWATCHWELL_LOCAL_STACK_ROOT="$root"
  node "$GITHUB_WORKSPACE/scripts/wear-history-cutover.check.mjs"
fi
if ! node "$GITHUB_WORKSPACE/scripts/wear-history-native.check.mjs"; then
  # Only the disposable project containers; do not dump keys, request payloads,
  # connection strings, complete logs or logs from unrelated projects.
  project_id="$(sed -n 's/^project_id = "\([^"]*\)".*/\1/p' supabase/config.toml | head -n 1)"
  if [ -n "$project_id" ]; then
    container="supabase_realtime_$project_id"
    # Print counts of diagnostic categories rather than raw server log lines.
    # This avoids accidental disclosure of connection strings or request metadata.
    docker logs --tail 150 "$container" >"$root/realtime.log" 2>&1 || true
    for category in replication publication WAL subscription error; do
      printf 'Realtime diagnostic %s log lines: ' "$category"
      grep -ic "$category" "$root/realtime.log" || true
    done
  fi
  exit 1
fi

if [ "${SWATCHWELL_BROWSER_WEAR_TEST:-0}" = 1 ]; then
  npm install --prefix "$runtime" --ignore-scripts --no-audit --no-fund playwright@1.51.1
  "$runtime/node_modules/.bin/playwright" install --only-shell chromium
  cd "$GITHUB_WORKSPACE"
  env -i PATH="$PATH" HOME="$HOME" CI=true VITE_SUPABASE_URL="$SWATCHWELL_LOCAL_URL" VITE_SUPABASE_PUBLISHABLE_KEY="$SWATCHWELL_LOCAL_ANON_KEY" npm run build:web
  node scripts/wear-history-browser.check.mjs
fi
