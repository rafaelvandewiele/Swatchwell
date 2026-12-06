# Synchronize already applied database migrations

Verified 6 December 2026 against `supabase_migrations.schema_migrations`. All five files below match the recorded SQL statements exactly, ignoring surrounding whitespace.

| Migration | Current production state | Original PR |
| --- | --- | --- |
| 20261205160228_require_existing_profile_for_wardrobe_storage | Applied | #43 |
| 20261205160438_atomic_billing_projection | Applied | #43 |
| 20261205160727_guard_billing_reminder_marker | Applied | #43 |
| 20261206091351_require_verified_email_for_admin_privileges | Applied | #51 |
| 20261206095438_atomic_wear_history_release | Applied | #50 |

These are existing production migrations, not a new rollout. Do not execute them again manually. PR #50 was merged at 7ca7ae9 and its frontend is live. The actual atomic wear migration was then applied with exact historical-row comparison and permission checks inside the transaction. This PR records its real migration timestamp rather than inventing a second migration.

The other four migrations were already applied before PR #50. The existing billing RPCs are additive; the legacy deployed billing Edge Functions have not been replaced by #43. No pending Stripe runtime code is included. The three corresponding SQL files in #43 are identical.

Production verification: five weekly plans, eight historical garment rows, five historical outfits preserved exactly; no inferred contribution or planner links; write switch enabled, direct authenticated garment/outfit writes revoked, service-only RPC grants verified. All three Premium profiles can read revision and both wear pages; all existing records readable. One verified Premium admin, one active subscription, one subscription-sourced Premium profile preserved. No production customer mutations or Stripe actions during verification.

The historical ledger predates some older manually applied SQL; the five-file reconciliation is not proof of a complete clean-room schema reconstruction. Merge normally; no branch protection or CI bypass.
