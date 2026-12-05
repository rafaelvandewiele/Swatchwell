# Development and GitHub Actions budget

The owner has requested careful use of the monthly 3,000-minute allowance and **zero additional GitHub Actions runs on 5 December 2026**. Do not assume a larger plan or paid overage is available.

## Normal development

- Batch related edits in a working branch. Do not open a PR or push to main for every small fix.
- Run targeted tests and typechecks locally when the checkout and dependencies are available. Reading GitHub files, existing logs and workflow status does not launch a runner.
- For temporary no-build checkpoints use a commit message beginning with `[skip ci]`; this is recognised by both GitHub Actions and Cloudflare Pages. Keep the branch separate from main. Do not merge a skip-CI commit as an untested release.
- On a later authorised testing day, prepare one reviewable PR with an ordinary (non-skip) head commit. The standard CI workflow runs unit tests, the web build and mobile typecheck for ready PRs. Draft PRs do not allocate the CI runner. Superseded PR runs are cancelled automatically.
- The proposed workflow deliberately removes the duplicate automatic main-push run. Only merge the exact reviewed/tested tree from a passing PR. Do not push directly to main; if an exceptional direct update is needed, perform an explicit release check before deploying.
- Run `Retailer coverage` manually only when retailer access, public product metadata or image extraction specifically needs a live investigation. It checks established examples and the wider catalogue without production credentials.
- Run `Wardrobe import integration` manually only for changes that need actual Auth, Postgres quotas or private storage verification. It boots a disposable stack and is relatively expensive.
- Do not retry an entire workflow repeatedly to check external website availability. Inspect existing logs first and combine fixes before spending more minutes.
- Before any release, confirm the applicable tests, the exact commit, and the deployment outcome. If tests cannot be run without consuming the remaining budget, keep the work staged and clearly mark it unverified.

References: [GitHub skip workflow runs](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/skip-workflow-runs), [Cloudflare Pages skip a build](https://developers.cloudflare.com/pages/configuration/git-integration/github-integration/#skipping-a-build-via-a-commit-message).

## Dependency-free importer check

Run `npm run test:import:offline` locally with Node.js 22.16 or later. This command uses the built-in Node test runner and actual TypeScript importer modules, with no dependency installation, GitHub runner, external requests or Supabase project. The explicit test filenames use `.check.mts` so they are not picked up as Vitest test files. It checks all recognised retailer host mappings using synthetic product fixtures, variant isolation, redirects, byte limits, JPEG validation and source-URL privacy. It is not a substitute for the full build, the Vitest suite or live retailer verification. When the importer changes, keep the offline fixtures and ordinary tests consistent.
