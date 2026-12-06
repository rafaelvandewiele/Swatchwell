# Synchronize already applied database migrations

Verified 6 December 2026 against `supabase_migrations.schema_migrations`. All four files below match the recorded SQL statements exactly (ignoring trailing whitespace).

| Migration | Current production state | Original PR |
| --- | --- | --- |
| 20261205160228_require_existing_profile_for_wardrobe_storage | Applied | #43 |
| 20261205160438_atomic_billing_projection | Applied | #43 |
| 20261205160727_guard_billing_reminder_marker | Applied | #43 |
| 20261206091351_require_verified_email_for_admin_privileges | Applied | #51 |

These files record changes that are already active in Supabase. They are **not a new production migration rollout**. Do not execute them again manually. The existing billing RPCs are additive and the legacy deployed Edge Functions have not been replaced by the pending #43 implementation.

The repository main branch currently lacks these four entries. Copying the three #43 SQL blobs into #51 keeps database migration history separate from the pending Stripe application code, and avoids making synchronization contingent on billing release approval. All corresponding files in #43 are byte-identical to these copies, so they should not require content conflict resolution when that branch is eventually merged. Check the actual merge diff before proceeding.

Prior verification: storage policy and billing projection/reminder functions were applied and checked with rollback fixtures on 5 December; verified administrator email checks passed 6 December, with no remaining fixture accounts. No customer data changes are introduced by this repository-only sync. Main still requires the normal reviewed merge; do not bypass CI or branch protection.

The historical migration ledger predates some older manually applied SQL; the four-file comparison is a reconciliation of the currently tracked live entries, not proof of a complete clean-room schema reconstruction. No new paid service, Stripe configuration change or GitHub-hosted CI is needed.
