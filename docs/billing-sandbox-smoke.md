# Local genuine Stripe sandbox smoke test

**Operator-only, review branch.** This utility is deliberately separate from the passing payment candidate (PR #138, `5434843dc39912d66a686fe1b20ab2c77c5d92a4`). It never deploys to Cloudflare/Supabase, uses no Sengi jobs, creates no hosted project, and accepts only the separately verified Swatchwell Stripe sandbox account and its existing EUR 2.99/month test product. No live Stripe key, production Supabase URL, real payment card, real email recipient or actual Resend API call is permitted. The fixture's legal profile is synthetic and must never be copied into production.

## Already verified

- Exact candidate: [local Supabase integration 49005476384](https://github.com/rafaelvandewiele/Swatchwell/actions/runs/49005476384) and [CI 49006055861](https://github.com/rafaelvandewiele/Swatchwell/actions/runs/49006055861) both passed. The former completed five rollback SQL transactions, 12 dependency-free checks, two real-local-database/synthetic-provider integration suites, 17 targeted tests and the web build. The latter reported 1,439 passed unit tests (137 opt-in skipped), 137 offline importer tests, web build, mobile typecheck/lint and native release configuration checks. Opt-in browser and native production bundle tests were not run.
- The Stripe connector independently confirmed the sandbox account and exact product/price. The sandbox has a default active portal configuration with period-end cancellation; no hosted sandbox webhook endpoint exists. Use the local Stripe CLI listener instead of creating one. Sandbox tax settings are still pending; no tax/legal exemption is inferred.
- The new guard's six dependency-free tests passed locally on Node 22.16.0. Shell and TypeScript syntax checks passed. The complete interactive harness has **not** been run: this assistant environment lacks the disposable Supabase CLI/Docker stack, a secure actual sandbox key and local Stripe CLI listener. These scripts do not themselves establish successful genuine-provider integration.

## One manual local run (no extra subscription)

Use a trusted local copy of this exact review branch, Node.js 22.16 or later, npm dependencies installed with `npm ci`, the tested Supabase CLI 2.84.2, local Docker-compatible runtime and Stripe CLI. Do not copy production `.env` files into the sandbox directory. Do not run this in CI or on a shared/public host. Stop your own existing local Supabase stack and anything using port 5174 before starting; the script refuses other running Supabase stacks and never uses `supabase stop --all` or links to a hosted project.

1. In terminal A, authenticate Stripe CLI to **Swatchwell sandbox** (not the live account), check `stripe listen --help`, then start:
   ```sh
   stripe listen --events checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed,invoice.paid,invoice.payment_succeeded,invoice.payment_failed,customer.subscription.created,customer.subscription.updated,customer.subscription.deleted --forward-to http://127.0.0.1:5174/stripe-webhook
   ```
   Never pass `--live`. Use the listener's actual `whsec_...` signing secret. Do not paste it into chat, GitHub, a shared log or a source file. The listener is needed only during this local session; stop it afterward.
2. In terminal B, from the reviewed repository:
   ```sh
   bash scripts/start-billing-sandbox.sh --test-only
   ```
   Enter the sandbox-only `sk_test_...` or appropriately restricted `rk_test_...` key, then the listener signing secret, at the hidden terminal prompts. The key must permit the relevant sandbox account/price/customer/Checkout/portal/subscription/invoice read and write operations. The script first verifies the actual account ID and exact price/product, builds a uniquely named local Supabase database from the tested migration set, applies the reviewed recovery SQL only there, and uses the actual checkout/webhook/portal/deletion handler factories. It accepts only the expected loopback URL and a fresh empty database. Credentials are process-local, not written to repository files.
3. Follow the terminal prompts. Open only the generated hosted **test** Checkout URL; use the official Stripe test-card details (see https://docs.stripe.com/testing), accept the terms, then press Enter. Open the generated sandbox billing portal and schedule cancellation at period end, then press Enter. Before opening Checkout, the script holds its first Stripe request and verifies that a concurrent request is blocked by the account lease. Retrying once the first request finishes must reuse that open Checkout. After payment, it verifies the signed events and Premium projection, reads the exact session back from Stripe to check the EUR 2.99 payment and accepted terms, and verifies that the paid account cannot start another Checkout. The portal step checks that cancellation retains access for the paid period. Contract and deletion emails are intercepted by a local synthetic provider fixture, and only the synthetic contract deliveries are signed with a local fixture secret. No real mail is sent.
4. Cleanup runs through the actual account-deletion handler for the single generated test user, verifies the sandbox customer tombstone, verifies cancellation of the identified test subscription and removal of the local profile, and stops only the uniquely named disposable stack. The current deletion email link may contain a production hostname; the script extracts the token locally and never opens that link. If cleanup is not verified, inspect only the exact sandbox fixture customer printed to the terminal. Abrupt termination or an uncertain provider response can leave a test object. Do not delete other test objects or any live customer. Close the Stripe listener afterward.

## Separate sandbox refund and cancellation

Run the standard smoke first for Checkout, portal cancellation and account deletion. Start a fresh fixture for the refund scenario:

```sh
bash scripts/start-billing-sandbox.sh --test-only --refund-test
```

The test key also needs permission to read invoice payments and refunds. After the new hosted sandbox payment settles, the script reads back the first invoice and its single linked PaymentIntent. In the **Swatchwell sandbox** dashboard, refund the full EUR 2.99 on the exact PaymentIntent printed by the script and cancel the displayed subscription immediately. Leave the local account in place for the test. The script checks the completed refund and the real signed subscription cancellation event, then verifies that the local account no longer has Premium. It performs the existing account cleanup afterward. No refund request is made automatically.

This checks the provider-side handling of a manual refund and termination. A complete withdrawal test still requires a genuine web submission, confirmation delivery and processing in the operator queue.

## What this proves and what it does not

A complete successful run proves the actual Stripe sandbox backend checkout, real signed provider webhook, local account projection, portal cancellation, and sandbox deletion flow for the exact reviewed candidate. It is not a full browser test of the deployed application (the local return page is intentionally minimal), nor genuine Resend signed delivery, the full withdrawal flow, fiscal setup, provider retry configuration, or production cutover evidence. Those gates remain separate. Do not turn on production checkout or the recovery admin flag based on this utility alone.

Official references: https://supabase.com/docs/reference/cli/introduction ; https://supabase.com/docs/guides/local-development ; https://docs.stripe.com/cli/listen ; https://docs.stripe.com/testing .

## Migration packaging (separate review only)

The existing disposable billing integration accepts the explicit `run-local-billing-package` label on a same-repo draft. It generates `contract_checkout_recovery` with the installed, pinned Supabase CLI (unless the exact generated file is already committed), compares its bytes to the passing review SQL, and starts the temporary stack with it as an actual migration. The log reports only the migration filename, SQL Git blob hash and the applied version. The job checks the exact local history and runs the existing SQL rollback, signed-provider HTTP and targeted tests. No hosted database, deployment, provider secrets or production payment is involved. Keep the migration inactive until the remaining sandbox/operational gates have passed. An ordinary billing-only run continues to use the review SQL; it never applies a hosted migration.
