# Colour profile account isolation

## Problem and change

The colour profile form previously called `saveUserStyleData` without the
existing `expectedUserId` argument. If its pending authentication lookup
resolved with another account, the old form's answers or reset could be
applied to that newly active account. The application remounts account views
when the account changes, but that cannot cancel an already started write.

`ColorProfile` now records the verified owner of the successfully loaded
profile and supplies that identity for both save and reset. Without that
owner, it refuses the write. Authentication events and unmounts immediately
invalidate the owner and pending result generation. Older save/reset results
cannot replace a subsequently loaded profile or its error/saving state.

Auth-triggered reloads run in the next task and pending reload timers are
cleared on cleanup. This follows the deferred-auth-read pattern already used
by the wardrobe and language components. Reset errors are visible on the
result screen as well as in the questionnaire, so a refused reset is clear.

This changes only the colour profile component. It does not change database
permissions, billing, account deletion, or other profile fields.

## Reproducible regression check

The optional test uses the real React component and the real
`saveUserStyleData` implementation. Auth and database responses are controlled
in memory; no production account, network API, or email is used. It covers:

1. A normal save and reset remain bound to the loaded account.
2. A pending save that discovers account B cannot write account A's answers.
3. A pending reset that discovers B cannot clear B's profile.
4. An old A save result cannot replace the profile loaded for B.
5. An old A reset result cannot clear the profile loaded for B.
6. A form without a verified owner cannot save into a subsequently found account.
7. Auth-state callbacks defer their authentication reads until the next task.

The ordinary repository tests need no additional dependency. For this optional
DOM check, use Node 22.22.2 or newer in the Node 22 release line, Node 24.15.0 or
newer in the Node 24 line, or Node 26+. From the repository root, after `npm ci`:

```bash
SWATCHWELL_SESSION_TEST_RUNTIME="$(mktemp -d)"
npm install --prefix "$SWATCHWELL_SESSION_TEST_RUNTIME" --ignore-scripts --no-audit --no-fund --package-lock=false jsdom@31.0.1
SWATCHWELL_SESSION_TEST_RUNTIME="$SWATCHWELL_SESSION_TEST_RUNTIME" npm exec -- vitest run --config scripts/color-profile-account.vitest.config.mts
```

The `*.check.tsx` filename intentionally keeps this optional DOM test outside
the default Vitest discovery pattern. The dedicated config resolves React
and React DOM from the web workspace, so the mobile workspace's versions do
not affect the check. The temporary directory can be removed after the run.
No package manifest, lockfile, or CI workflow is changed by this patch.

## Validation evidence

Against main commit `7d1071cf235ae01312df774fadd7651f1f02458f`, the normal
save/reset case passed and the six isolation/deferral cases failed. With the
fix applied, all seven cases passed using jsdom 31.0.1 and the locked web
React/React DOM versions. The existing suite passed 394 tests and skipped 108
opt-in/integration tests. `npm run build:web` passed (TypeScript plus Vite).
These runs used Node 24.22.3. The existing bundle-size warning remains.
An independent review also reran the seven component cases successfully on
Node 22.23.5.

No code has been deployed solely by creating this patch. Account switching
while a write is already accepted by the server may still finish that write
for its original account; the change prevents rebinding it to another
account and prevents stale results from changing the current view.

## Cross-client profile version checks

The web form now captures the exact raw cloud profile after the existing account/legacy-data load and uses the same shared conditional-write core as native. A stale draft or reset cannot use an unconditional row update; the form retains the user's answers, and discarding them or resetting the saved profile requires confirmation. All new messages have EN/NL/FR/DE translations. This does not change legacy wardrobe migration or other callers of `saveUserStyleData`.

The optional DOM suite now simulates exact row revision and raw profile filters and adds stale-save, stale-reset and cancelled-discard cases. The new `supabase/tests/colour-sync-local-integration.test.ts` uses a disposable loopback stack to exercise the actual PostgREST JSONB and SQL NULL predicates, same-account concurrent sessions, unchanged wardrobe data and foreign-account rejection. It is included in the existing explicit opt-in Local Supabase integration workflow; do not enable it against production or run it without checking the Sengi credit budget. Normal CI uses mock store tests only. A successful mock suite does not establish real browser/device behavior.


Initial profile loading now distinguishes a verified account with unavailable or mismatched cloud data from a signed-out state. Transient first-load failures expose a retry even before an account baseline has been assigned, and disable wizard edits until a successful read. Two optional DOM regressions cover a failed first auth read and an invalid initial snapshot. These tests require the existing temporary DOM runtime; they are not yet executed.


The existing temporary DOM check is available in ordinary Sengi CI when the PR has the `verify-colour-dom` label, or through manual `verify_colour_dom`. It installs the pinned direct jsdom runtime in runner temporary storage only; it is not a new app dependency or a real browser/device test. The standard dependency audit and both offline importer suites from #87 share this CI run.
