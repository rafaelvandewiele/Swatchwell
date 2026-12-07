# Development and CI runner budget

The owner requires **zero additional GitHub-hosted runner minutes**. Swatchwell uses Sengi runners through GitHub Actions. GitHub remains the workflow and log interface; the jobs themselves must run on Sengi. Do not enable paid usage, add a payment method, or fall back to GitHub-hosted runners.

## Runner policy

- Ordinary CI and the optional retailer coverage job: `sengi-basic-2-ubuntu-2404` (2 vCPU / 8 GB).
- The optional disposable Supabase integration job: `sengi-basic-4-ubuntu-2404` (4 vCPU / 16 GB; more disk for Docker images).
- Sengi's advertised monthly free allowance is 3,000 credits. Basic 2 uses one credit per execution minute, Basic 4 uses two, and Basic 8 uses four. Check the project's actual remaining credits in its Sengi billing page; do not assume any paid overage is allowed.
- Keep the Sengi GitHub App connected to this repository. A queued job is not permission to change the label back to `ubuntu-latest`.
- Verify runner labels and names in GitHub's job details, and reconcile actual usage in Sengi's Job history/Billing pages. GitHub storage usage and unrelated repositories have separate accounting.
- Run `node scripts/check-ci-runners.mjs` before proposing workflow changes. This inexpensive check enforces literal Basic runner labels in the current workflow layout; it does not prevent an unsafe workflow from being scheduled if someone bypasses review.
- Review older open PRs before reopening, pushing or merging them; they may still contain previous runner labels, scheduled jobs or expensive triggers. In particular, do not merge legacy billing/deployment workflows without a separate security and budget review.

Official references: [Sengi runner sizes](https://sengi.run/docs/runner-sizes), [billing and free credits](https://sengi.run/docs/billing), [GitHub Actions billing](https://docs.github.com/en/actions/concepts/billing-and-usage).

## Normal development

- Batch related edits in a working branch. Do not open a PR or push to main for every small fix.
- Run targeted tests and typechecks locally when the checkout and dependencies are available. Reading GitHub files, existing logs and workflow status does not launch a runner.
- For temporary no-build checkpoints use a commit message beginning with `[skip ci]`; this is recognised by both GitHub Actions and Cloudflare Pages. Keep the branch separate from main. Do not merge a skip-CI commit as an untested release.
- When testing is authorised, prepare one reviewable PR with an ordinary (non-skip) head commit using only Sengi labels. The standard CI workflow runs unit tests, the web build and mobile typecheck for ready PRs. Draft PRs do not allocate the CI runner. Superseded PR runs are cancelled automatically.
- The workflow deliberately removes the duplicate automatic main-push run. Only merge the exact reviewed/tested tree from a passing PR. Do not push directly to main; if an exceptional direct update is needed, perform an explicit release check before deploying.
- Run `Retailer coverage` manually only when retailer access, public product metadata or image extraction specifically needs a live investigation. It checks established examples and the wider catalogue without production credentials.
- Run `Local Supabase integration` manually (workflow dispatch, or deliberately add the `run-local-supabase` label to a ready same-repository PR) only for changes that need actual Auth, Postgres quotas, private storage, shortlist or style profile ownership verification. Normal PR creation and pushes must not allocate this runner. It boots a disposable stack and is relatively expensive.
- Do not retry an entire workflow repeatedly to check external website availability. Inspect existing logs first and combine fixes before spending more minutes.
- Before any release, confirm the applicable tests, the exact commit, and the deployment outcome. If tests cannot be run within Sengi's available budget, keep the work staged and clearly mark it unverified.

References: [GitHub skip workflow runs](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/skip-workflow-runs), [Cloudflare Pages skip a build](https://developers.cloudflare.com/pages/configuration/git-integration/github-integration/#skipping-a-build-via-a-commit-message).

## Dependency-free importer check

Run `npm run test:import:offline` locally with Node.js 22.16 or later. This command uses the built-in Node test runner and actual TypeScript importer modules, with no dependency installation, GitHub runner, external requests or Supabase project. The explicit test filenames use `.check.mts` so they are not picked up as Vitest test files. It checks all recognised retailer host mappings using synthetic product fixtures, variant isolation, redirects, byte limits, JPEG validation and source-URL privacy. It is not a substitute for the full build, the Vitest suite or live retailer verification. When the importer changes, keep the offline fixtures and ordinary tests consistent.


## Rights gate takes precedence
Live retailer photo diagnostics and gallery contact sheets are paused. The separate factual-only Dstrezzed pilot requires its live robots gate on ordinary user-directed requests; CI remains synthetic. The manual retailer coverage workflow and normal CI use only synthetic/offline fixtures. Do not re-enable a previous photo audit workflow or merge a legacy importer branch that bypasses the rights gate. A documented, current source-specific licence/terms and separate visual QA permission are required before any external photo collection. No automatic scraping or training dataset creation from product photos.
