# Native Swatchwell release

The Expo Router app lives in `apps/mobile` and uses the root npm workspace lockfile. Its iOS bundle identifier and Android application ID are provisionally `app.swatchwell.mobile`. Confirm that identifier before first store registration; it cannot be casually changed after publishing. Native auth uses the existing `swatchwell` custom scheme.

## What this release prepares

- A real account dashboard, seasonal palette, wardrobe statistics and private garment photos; photo-based outfit cards use the same layering rules as the website.
- Account-verified plan status, sign-out, signup, password recovery, account deletion confirmation request, privacy and terms links. The app does not open Stripe checkout or direct users to purchase outside the app. Existing web subscriptions remain unchanged. Review in-app purchase and regional distribution requirements before adding native premium purchasing.
- Private storage: signed photo URLs are obtained for the current owner's paths, not arbitrary supplied image paths. Only selected images are picked; no camera or microphone permission is needed. Session protection uses Expo Crypto and SecureStore; see the native session protection section below. No database migration is needed for these native screens.
- Preview profiles in `eas.json`: `preview` is internal distribution (APK on Android); `simulator` targets an iOS Simulator. The profile `production` is configuration only, not a released app. All profiles use the existing public Supabase configuration. Do not add a service-role key, secret key, Stripe key or signing credentials to source.

## Free local development and simulator test

From the repository root:

```sh
npm ci
cp apps/mobile/.env.example apps/mobile/.env.local
cd apps/mobile
npx expo start
```

Expo Go supports testing existing verified accounts and the wardrobe/outfit interface, but **not** the production custom-scheme email callbacks. The app blocks signup/reset-email requests in Expo Go and the Expo web preview rather than sending links that cannot return to that installation.

For a real local native build (Xcode with iOS Simulator on macOS, Android Studio/SDK for Android):

```sh
npx expo run:ios
# or
npx expo run:android
```

This generates native projects using Expo's config plugins. The generated ios/android directories are ignored. For a physical iOS device, configure signing for the actual developer team.

## Auth configuration prerequisite

In the existing Supabase Auth URL Configuration, retain all existing URLs and add these exact native callbacks (without replacing either website's callback):
- `swatchwell://auth/callback`
- `swatchwell://auth/callback?type=recovery`

Email links must preserve the requested redirect target and complete PKCE on the installation which initiated the request. This configuration was not changed through a client or through SQL. Test cold-start and already-open callbacks, invalid/expired links, signup verification and password reset with a disposable test account. The scheme is registered by a standalone/development native binary, not Expo Go. Universal links/app links require separately confirmed Apple team and Android signing identities.

## CI and release gates

Ordinary CI uses only the existing Sengi self-hosted runner; native lint, TypeScript, unit and static config tests use the locked workspace dependencies. Add the `verify-native-bundle` label before making a native release PR ready (or use the explicit manual CI input) to export real iOS/Android JS/Hermes bundles. This verifies Metro and shared workspace resolution, not native compilation or installation.

A signed APK/AAB or iOS build still requires a connected Expo project/account or local native tooling. No Expo cloud build or paid developer membership is created automatically. Before starting a cloud build, verify the existing account's quota and credentials. If connected and within the approved budget, run Expo Build from apps/mobile using the preview or simulator profile. Do not submit to an app store just because a bundle export passes.

## Manual acceptance

- Sign in using the same account on swatchwell.app, swatchwell.veyca.dev and the installed app. Compare wardrobe, colour profile and favourites; add/edit/remove a test garment and confirm foreground and realtime updates.
- Check narrow Android and iPhone screens, large accessibility text, keyboard, dropdown navigation, image picker, private photos and complete outfit layers. Test cold/warm auth callbacks on both OSes.
- Confirm account separation, password reset and email deletion request with a disposable account. Deletion confirmation is handled by the existing website and does not automatically cancel an existing paid subscription; ensure subscription cancellation is handled before confirmation. Do not test by deleting a real user.
- Recheck entitlement behavior, store-specific purchasing and account deletion rules, privacy disclosures, secure device-session storage and signing before distribution. Existing website billing and production data are not altered.

## Native Premium feature parity

The mobile dropdown and signed-in dashboard expose Colour combinations, Weekly planner, Style profiles, Shopping check and Wardrobe insights. The pure curated-colour, style-profile, shopping, planner and insight engines live in shared workspace packages; the original web import paths re-export these same functions. Existing web calculations are intentionally unchanged.

- The native gate checks the confirmed account and the server-owned plan on entry and foreground return. Free, unavailable and signed-out states are distinct. There is no native checkout or external purchase solicitation.
- Colour combinations uses the existing curated engine, progressively removes incompatible colours, and previews labelled colour swatches. It does not yet render the website's garment vector illustrations.
- Weekly planning reads the same account/week row, garment availability, colour profile, recent weeks and saved style profiles. It preserves pinned/worn days, supports generation, manual assignment, context, repeat avoidance, pin/clear/refresh, and loads private garment photos. Edits use the existing plan revision and never upsert a stale plan. Worn days use the atomic wear-history Edge endpoint, not direct writes. No mutation is retried automatically; after any response, reload and reconcile. Marking wear uses Expo Crypto's native cryptographically secure UUID generator; if unavailable, the action is declined without a write. Test this on installed iOS and Android builds before release.
- Style profiles uses the existing Premium account table and account-bound `save_my_style_profile` transaction. Create/edit from the five shared templates; select a default, formality, preferred categories, up to eight colours and up to 250 exclusions. The account supports up to 30 profiles. Exclusions for missing wardrobe pieces survive edits. Saves validate the complete returned profile; deletes confirm both owner and ID. Neither operation retries automatically. A draft remains separate from refreshed data; observed changes/deletions block saving the stale draft, and an uncertain save requires reviewing the refreshed list before another attempt. The server has no profile revision argument, so simultaneous profile saves still follow its existing last-writer-wins behavior. This is not the weekly planner's atomic revision check.
- The planner and Outfits link to native profile management and re-read profiles on return. A deleted selected profile can be cleared even when it was the last profile. Profile preferences affect the native weekly planner, native outfit suggestions and the existing web generators.
- Native Outfits offers saved default, no profile and a page-only saved-profile choice for verified Premium accounts. It filters unavailable clothes before applying profile exclusions and the shared ranking bonus; harmony scores and complete-layer requirements stay the same. The loader checks owner and plan before/after profile/status reads, rejects malformed or truncated snapshots, and skips Premium tables for a confirmed Free account. An unknown plan or failed preference read pauses new suggestions with an explicit retry state. Existing favourites are reconciled against the full wardrobe and remain available regardless of the selected profile, exclusions or garment status. Selecting a profile never changes the saved default or writes favourites. Profile matching counts appear only on new suggestions. Recent-wear rotation and one-off profile previews from the web remain separate future integrations.
- Shopping check uses the shared web calculation against the full owned wardrobe and saved colour season. Enter a proposed piece's name, category, main/extra colours, pattern, brand and optional EUR price. It finds similar owned pieces, identifies category gaps and shows up to six read-only candidate-inclusive examples. Shopping examples require a base top and trousers; they intentionally use the existing shopping rules instead of ordinary Outfits' complete-layer requirement. They cannot be saved as favourites or marked worn. An optional system-picker photo is a local draft preview only, with no upload, analysis or shortlist-photo persistence; owned photos use the existing owner-scoped signed URLs.
- The native shopping shortlist uses the existing Premium/admin RLS table shared with the web. Reads validate every returned row, exact owner, total count and timestamp. The newest 100 rows remain manageable even if the existing table has more; this is a UI/display cap, not a server-enforced quota. Native edits and deletes filter on the original `updated_at` and confirm the exact returned owner, item and version. Native edits advance the timestamp even with a slow device clock. Existing web writes still have their prior last-writer-wins behavior; this is not a new server revision protocol. A failed or interrupted save preserves the account-keyed draft and requires reviewing the refreshed list before another attempt. Inserts have no idempotency key and are never retried automatically. Preview results are hidden while data is unavailable or refreshed and must be checked again against the current snapshot.
- Wardrobe insights reads the complete revision-consistent paginated garment wear history from the existing endpoint and uses shared statistics. This native screen is currently read-only. Detailed wear-event editing, travel capsules and full native billing remain future work.
- Realtime INSERT/UPDATE events on relevant account-filtered tables and navigation/foreground refreshes reload the resource without overwriting an active mutation. Deletions and non-published profile changes are recovered by explicit refresh or returning to the screen. No new database migration, production mutation or paid service is required.

Acceptance: use a disposable Premium account on installed native builds and the website; test denied access on a free account, sign-out/account switch during reads, concurrent edits to the same week, preservation of worn/pinned days, different shoes not counting as a new outfit, and mark/undo with the existing atomic wear protocol. Confirm accurate statistics after wear changes. Bundle export does not replace these interactive tests.

For style profiles, create/edit/delete across web and native, switch defaults, and return to Outfits and the planner to use the result. Check empty/30-profile states, duplicate names, colour/exclusion limits, preserved missing exclusions, observed external edits/deletes while a draft is open, and an interrupted save followed by reviewing the latest list. In Outfits, switch between default/off/specific profiles; delete the selected profile from the other device; mark garments unavailable; verify that favourites remain visible and Free users retain ordinary generation. Test a failed preference read separately from a failed wardrobe read, and switch accounts during both. Verify keyboard scrolling, search, large text, screen-reader labels and discard/delete confirmation on installed iOS and Android. Draft values live in an account-keyed parent above the Premium gate, so temporary access-check errors hide all private UI without discarding the draft. A save interrupted by that gate requires reviewing the latest list on return. Drafts are cleared on account change/sign-out or a confirmed free plan, and are not persisted across app termination or unmounting the feature. Profile realtime publication is not configured by this change; navigation, foreground and manual refresh remain the synchronization fallback.

For shopping, compare native/web results for proposed shirts, jackets and accessories, including an empty wardrobe and missing tops/trousers. Test comma/dot prices, invalid hex codes, five extra colours, and a pending extra colour included on check/save. Create/edit/remove shortlist items across both clients, edit the same item concurrently, and interrupt a create response before reviewing the saved list. Check 100 and more-than-100 snapshots without blocking existing-item edits/deletes. Refresh or change the wardrobe while examples are open and confirm stale results disappear. Select/cancel/remove a local photo, return from the system picker, switch accounts during reads/writes/picking, and verify photos are neither uploaded nor included in shortlist payloads. Test on installed iOS/Android with large text and a screen reader. Shortlist realtime publication is not configured by this change; navigation, foreground and manual refresh remain the fallback.

## Native session protection

Expo Crypto (SDK-compatible 58.0.9) and SecureStore (58.0.3) protect the Supabase session and PKCE storage values. Each storage entry uses an AES-256-GCM key held in device-bound SecureStore, with authenticated ciphertext (including nonce and tag) in AsyncStorage. The entry name is bound as additional authenticated data. The iOS Keychain accessibility is restricted to this unlocked device; SecureStore's Android backup configuration excludes its encrypted preferences. Web auth storage is unchanged. No native session plaintext fallback is allowed.

Older plaintext native auth values are discarded on access rather than migrated. After updating the app, sign in once again and request new email links if necessary; existing cloud account, wardrobe and subscriptions are unchanged. The storage adapter serializes operations per entry and attempts both key and ciphertext removal at sign-out. Missing keys after backup restore invalidate the corresponding ciphertext. Unexpected native storage or decryption errors fail closed. Unit tests exercise storage orchestration with an opaque test cipher, not the native cryptographic implementation. Expo bundle export verifies module resolution, not on-device Keychain/Keystore or crypto behavior.

Before release, test real sign-in, relaunch, token refresh, logout, device lock/unlock, recovery links and account switching on both installed OS builds. Verify that native PKCE negotiates S256 and that long session values survive restart. This update adds native modules and requires a new native binary; it must not be delivered only as a JS update to an older binary without the modules. Review encryption declarations and store compliance at submission.
