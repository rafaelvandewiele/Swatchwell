# Single initial load across the web workspace

Reported 11 December 2026: opening a feature repeatedly showed its loading screen after a successful initial read.

## Root causes

- Each view already loaded its data on entry. The shared style refresh hook then treated the first Realtime SUBSCRIBED acknowledgment as a data change. If the read was still in progress, that redundant request was queued until it finished.
- Wear history likewise performed an eager read and an unconditional refresh on its first join.
- The colour wizard performed an eager read alongside its initial auth callback. Outfit history reloaded on every auth event, including same-account token refresh.
- Initial pageshow/focus and translation-dependent loader identities could cause additional reads.

## Behaviour after the fix

- Keep one authenticated, owner-filtered style-data channel across dashboard routes. Each page attaches only its relevant table listeners. Dispose the connection after the last owner reference is released.
- Coordinate the first authoritative read with the initial connection, without treating connection establishment as a database change. The wait is bounded to 700 ms and shared across consumers. A late first join or actual rejoin catches up, so offline startup does not hang or silently lose changes.
- Normal route changes do not create a new style-data socket subscription or force a second fetch. Actual row changes, reconnects, foreground return, online recovery and explicit refresh remain active. Drafts and writes retain the existing deferred refresh guard.
- Same-account initial/token auth notifications do not restart colour analysis or outfit history. Language-only changes do not restart weekly-plan and insight reads.
- Preserve account/version checks, RLS, Premium entitlement checks, atomic wear revisions and existing photo/storage behaviour. No new dependencies, migrations, database permissions or paid services.

Tests include the shared readiness gate, account-scoped connection reuse, table filtering, late connection, actual foreground return, owner isolation, and opt-in React auth/wear tests. These are deterministic regression tests; they are not a measured live-network performance guarantee. This change targets the web app. Native sync uses a separate lifecycle.
