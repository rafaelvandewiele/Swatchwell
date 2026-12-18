#!/usr/bin/env bash
# Run only against the disposable stack created in this process.
set -euo pipefail
: "${RUNNER_TEMP:?}" "${GITHUB_WORKSPACE:?}"
[[ "${RUNNER_ENVIRONMENT:-}" == self-hosted ]]
root="$(mktemp -d "$RUNNER_TEMP/swatchwell-free-XXXXXX")"
cleanup() {
  if [[ -f "$root/supabase/config.toml" ]]; then
    (cd "$root" && supabase stop --no-backup >/dev/null 2>&1) || true
  fi
  rm -rf "$root"
}
trap cleanup EXIT
unset SUPABASE_ACCESS_TOKEN SUPABASE_PROJECT_ID SUPABASE_DB_PASSWORD
cd "$root"
supabase init
# Local Auth falls back to this loopback callback for unlisted redirect URLs.
python3 - <<'PY'
from pathlib import Path
import re, tomllib
p = Path("supabase/config.toml")
text = p.read_text()
for section, key, value in [
    ("auth", "site_url", '"http://127.0.0.1:4173/auth/callback"'),
    ("auth", "additional_redirect_urls", "[]"),
    ("auth.email", "enable_confirmations", "true"),
]:
    pattern = rf"(?ms)(^\[{re.escape(section)}\]\s*\n(?:(?!^\[).)*?^{key}\s*=\s*)[^\n]+"
    text, count = re.subn(pattern, lambda m: m[1]+value, text, count=1)
    assert count == 1, key
p.write_text(text)
auth = tomllib.loads(text)["auth"]
assert auth["email"]["enable_confirmations"] and not auth["additional_redirect_urls"]
assert auth["site_url"] == "http://127.0.0.1:4173/auth/callback"
PY
mkdir -p supabase/migrations
for name in 20261104000100_user_profiles_and_admin 20261105000100_user_style_data 20261106000100_shared_wardrobe_storage 20261106000200_color_profile_storage 20261106000300_profile_names 20261107000100_profile_language_and_settings 20261111000100_stripe_subscriptions 20261206091351_require_verified_email_for_admin_privileges 20261208153730_synchronize_account_profile_metadata; do
  cp "$GITHUB_WORKSPACE/supabase/migrations/$name.sql" supabase/migrations/
done
supabase start -x studio,imgproxy,logflare,vector,supavisor >"$root/stack.log" 2>&1
supabase status -o env >"$root/local.env"
source "$root/local.env"
[[ "$API_URL" == "http://127.0.0.1:54321" ]]
cd "$GITHUB_WORKSPACE"
env -i PATH="$PATH" HOME="$HOME" CI=true VITE_SUPABASE_URL="$API_URL" VITE_SUPABASE_PUBLISHABLE_KEY="$ANON_KEY" npm run build:web
npm install --prefix "$root/runtime" --ignore-scripts --no-audit --no-fund playwright@1.51.1
"$root/runtime/node_modules/.bin/playwright" install --only-shell chromium
env -i PATH="$PATH" HOME="$HOME" CI=true SWATCHWELL_BROWSER_RUNTIME="$root/runtime/package.json" node scripts/free-onboarding.check.mjs
