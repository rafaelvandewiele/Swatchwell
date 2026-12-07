# Verified administrator email — applied 6 December 2026

Live migration: `20261206091351_require_verified_email_for_admin_privileges.sql`. This file is copied from the exact Supabase migration-history entry, rather than inventing a migration timestamp.

## Scope
- The Auth user trigger grants the allowlisted administrator role only when the email is confirmed. Email confirmation changes re-evaluate the profile.
- The existing SECURITY DEFINER administrator predicate now checks the current Auth email, confirmation timestamp, matching profile email and private allowlist. It returns only a boolean; no user-controlled metadata authorizes access.
- The existing Premium administration RPC rejects null account IDs and null enable/disable flags, with explicit SQLSTATE for permission/argument errors. Its established subscription restoration logic is unchanged.
- Existing verified administrator and ordinary subscription entitlements are not rewritten. No Stripe charge, refund, subscription or price operation.

## Verification
Before applying, 14 assertions ran successfully in a transaction containing the proposed DDL and synthetic Auth/allowlist fixtures, then rolled back. Assertions covered unverified and metadata-based role escalation, confirmed admin access, invalid Premium changes, grant/revoke, preservation of ordinary manual and subscription entitlements, allowlist removal, loss of confirmation, changed email, existing administrator access, and function permissions. Zero fixture profiles remained.
After applying, the live read-only invariants were one verified Premium admin, one subscription-sourced Premium profile, zero fixture profiles. A second rolled-back transaction checked the actual authenticated SQL role: unconfirmed admin rejected, confirmed admin access and ordinary Premium grant allowed, null flag rejected. Zero fixture profiles remained. The attached reusable local regression file incorporates these authenticated-role assertions plus confirmation-change checks; the complete committed file was subsequently executed inside its rollback transaction and passed, with zero synthetic profiles remaining.
The security advisor categories were unchanged. Existing SECURITY DEFINER RPC warnings remain because these deliberately restricted predicates/RPCs still serve authenticated callers. Leaked-password protection remains unavailable on the current free plan. This does not claim complete authentication/session revocation hardening.

The production migration is already applied; do not reapply manually. Keep migration history in sync when merging this PR. No GitHub-hosted CI or paid service was started for this change.
