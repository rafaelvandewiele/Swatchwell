#!/usr/bin/env bash
# Disposable local stack only. Never link to or alter a hosted Supabase project.
set +x
set -euo pipefail
umask 077
if [ "${1:-}" != '--test-only' ] || [ "$#" -gt 2 ] || { [ "$#" -eq 2 ] && [ "$2" != '--refund-test' ]; } || [ ! -t 0 ]; then
  echo 'Usage (interactive terminal): bash scripts/start-billing-sandbox.sh --test-only [--refund-test]' >&2
  exit 2
fi
refund_test=0
if [ "${2:-}" = '--refund-test' ]; then refund_test=1; fi
repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
for cmd in node supabase docker git; do command -v "$cmd" >/dev/null || { echo "Missing $cmd" >&2; exit 1; }; done
node -e 'if(Number(process.versions.node.split(".")[0])<22)process.exit(1)'
(cd "$repo" && node -e "require.resolve('@supabase/supabase-js')") || { echo 'Run npm ci from the reviewed checkout first.' >&2; exit 1; }
docker info >/dev/null 2>&1 || { echo 'Start your local Docker-compatible runtime.' >&2; exit 1; }
for cmd in init start status stop; do supabase "$cmd" --help >/dev/null; done
# Match the validated integration environment. New CLI versions need review.
[ "$(supabase --version 2>/dev/null)" = '2.84.2' ] || { echo 'Use Supabase CLI 2.84.2, matching the passing integration run.' >&2; exit 1; }
node -e 'const net=require("node:net");const s=net.createServer();s.once("error",()=>process.exit(1));s.listen(5174,"127.0.0.1",()=>s.close());' || { echo 'Port 5174 is already occupied.' >&2; exit 1; }
running_containers="$(docker ps --format '{{.Names}}')"
if grep -q '^supabase_' <<< "$running_containers"; then
  echo 'An existing local Supabase stack is running. Stop it yourself or use a separate machine; this script never stops other projects.' >&2
  exit 1
fi
read -r -s -p 'Stripe sandbox-only secret/restricted key (not live): ' sandbox_key; printf '\n'
[[ "$sandbox_key" =~ ^(sk|rk)_test_[A-Za-z0-9_]{16,240}$ ]] || { echo 'Invalid test-only key.' >&2; exit 1; }
read -r -s -p 'Signing secret from the separate Stripe CLI test-mode listener: ' webhook_secret; printf '\n'
[[ "$webhook_secret" =~ ^whsec_[A-Za-z0-9_]{16,240}$ ]] || { echo 'Invalid signing secret.' >&2; exit 1; }
# Preflight the actual Stripe account and price before starting a local stack.
(cd "$repo" && SWATCHWELL_SANDBOX_STRIPE_KEY="$sandbox_key" node --input-type=module -e 'import {verifySandboxProvider} from "./scripts/billing-sandbox-guard.mjs"; try{await verifySandboxProvider(process.env.SWATCHWELL_SANDBOX_STRIPE_KEY);console.log("Verified sandbox account and catalogue.")}catch(e){console.error("Sandbox preflight failed:",e.message);process.exit(1)}')
tmp="$(mktemp -d "${TMPDIR:-/tmp}/swatchwell-billing-sandbox.XXXXXX")"
project="swatchwell-billing-sandbox-$(node -e 'console.log(require("node:crypto").randomBytes(8).toString("hex"))')"
stack="$tmp/$project"
mkdir "$stack"
cleanup(){
  status=$?
  trap - EXIT
  unset sandbox_key webhook_secret SWATCHWELL_SANDBOX_STRIPE_KEY SWATCHWELL_SANDBOX_WEBHOOK_SECRET
  if [ -f "$stack/supabase/config.toml" ] && grep -Fxq "project_id = \"$project\"" "$stack/supabase/config.toml"; then
    (cd "$stack" && supabase stop --no-backup) || { echo "Could not stop disposable stack at $stack; inspect manually." >&2; exit 1; }
  fi
  rm -rf -- "$tmp"
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
cd "$stack"
supabase init
[ -f supabase/config.toml ] && grep -Fxq "project_id = \"$project\"" supabase/config.toml
mkdir -p supabase/migrations
# The same foundational/billing migration versions as the passing CI.
# No production data, scheduled jobs, or test-admin fixture migrations.
for migration in \
  20261104000100_user_profiles_and_admin.sql \
  20261105000100_user_style_data.sql \
  20261106000100_shared_wardrobe_storage.sql \
  20261106000200_color_profile_storage.sql \
  20261106000300_profile_names.sql \
  20261107000100_profile_language_and_settings.sql \
  20261108000100_account_deletion_requests.sql \
  20261111000100_stripe_subscriptions.sql \
  20261120000100_premium_travel_plans.sql \
  20261205123102_wardrobe_import_daily_quota.sql \
  20261205141946_premium_shopping_shortlist.sql \
  20261205143213_premium_style_profiles_atomic.sql \
  20261205143505_bind_style_profile_save_to_account.sql \
  20261205160228_require_existing_profile_for_wardrobe_storage.sql \
  20261205160438_atomic_billing_projection.sql \
  20261205160727_guard_billing_reminder_marker.sql \
  20261206091351_require_verified_email_for_admin_privileges.sql \
  20261208124942_billing_operation_guard.sql \
  20261208131552_protected_withdrawal_intake_and_review.sql \
  20261208153730_synchronize_account_profile_metadata.sql \
  20261212145824_private_durable_contract_evidence.sql; do
  cp "$repo/supabase/migrations/$migration" supabase/migrations/
done
cmp "$repo/supabase/review/contract-notices.sql" "$repo/supabase/migrations/20261212145824_private_durable_contract_evidence.sql"
supabase start
container="supabase_db_$project"
running_containers="$(docker ps --format '{{.Names}}')"
grep -Fxq "$container" <<< "$running_containers"
docker exec -i "$container" psql -U postgres -d postgres -v ON_ERROR_STOP=1 -1 < "$repo/supabase/review/contract-recovery.sql"
docker exec "$container" psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c "NOTIFY pgrst, 'reload schema';"
supabase status -o env > "$tmp/local.env"
set -a
# Generated by the local CLI in the freshly created private directory.
source "$tmp/local.env"
set +a
cd "$repo"
SWATCHWELL_SANDBOX_ACK=test-only \
SWATCHWELL_SANDBOX_REFUND_TEST="$refund_test" \
SWATCHWELL_SANDBOX_STRIPE_KEY="$sandbox_key" \
SWATCHWELL_SANDBOX_WEBHOOK_SECRET="$webhook_secret" \
SWATCHWELL_LOCAL_URL="$API_URL" \
SWATCHWELL_LOCAL_ANON_KEY="$ANON_KEY" \
SWATCHWELL_LOCAL_SERVICE_KEY="$SERVICE_ROLE_KEY" \
node --experimental-transform-types scripts/billing-sandbox-smoke.mts
