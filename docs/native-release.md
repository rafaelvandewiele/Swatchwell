# Native Swatchwell release

The Expo Router app lives in `apps/mobile` and uses the root npm workspace lockfile. Its iOS bundle identifier and Android application ID are provisionally `app.swatchwell.mobile`. Confirm that identifier before first store registration; it cannot be casually changed after publishing. Native auth uses the existing `swatchwell` custom scheme.

## What this release prepares

- A real account dashboard, seasonal palette, wardrobe statistics and private garment photos; photo-based outfit cards use the same layering rules as the website.
- Account-verified plan status, sign-out, signup, password recovery, account deletion confirmation request, privacy and terms links. The app does not open Stripe checkout or direct users to purchase outside the app. Existing web subscriptions remain unchanged. Review in-app purchase and regional distribution requirements before adding native premium purchasing.
- Private storage: signed photo URLs are obtained for the current owner's paths, not arbitrary supplied image paths. Only selected images are picked; no camera or microphone permission is needed. No new native dependencies or database migrations.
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

Ordinary CI uses only the existing Sengi self-hosted runner; native lint, TypeScript, unit and static config tests run without new dependencies. Add the `verify-native-bundle` label before making a native release PR ready (or use the explicit manual CI input) to export real iOS/Android JS/Hermes bundles. This verifies Metro and shared workspace resolution, not native compilation or installation.

A signed APK/AAB or iOS build still requires a connected Expo project/account or local native tooling. No Expo cloud build or paid developer membership is created automatically. Before starting a cloud build, verify the existing account's quota and credentials. If connected and within the approved budget, run Expo Build from apps/mobile using the preview or simulator profile. Do not submit to an app store just because a bundle export passes.

## Manual acceptance

- Sign in using the same account on swatchwell.app, swatchwell.veyca.dev and the installed app. Compare wardrobe, colour profile and favourites; add/edit/remove a test garment and confirm foreground and realtime updates.
- Check narrow Android and iPhone screens, large accessibility text, keyboard, dropdown navigation, image picker, private photos and complete outfit layers. Test cold/warm auth callbacks on both OSes.
- Confirm account separation, password reset and email deletion request with a disposable account. Deletion confirmation is handled by the existing website and does not automatically cancel an existing paid subscription; ensure subscription cancellation is handled before confirmation. Do not test by deleting a real user.
- Recheck entitlement behavior, store-specific purchasing and account deletion rules, privacy disclosures, secure device-session storage and signing before distribution. Existing website billing and production data are not altered.

## Native Premium feature parity

The mobile dropdown and signed-in dashboard expose Colour combinations, Weekly planner and Wardrobe insights. The pure curated-colour, style-profile, planner and insight engines now live in shared workspace packages; the original web import paths re-export these same functions. Existing web calculations are intentionally unchanged.

- The native gate checks the confirmed account and the server-owned plan on entry and foreground return. Free, unavailable and signed-out states are distinct. There is no native checkout or external purchase solicitation.
- Colour combinations uses the existing curated engine, progressively removes incompatible colours, and previews labelled colour swatches. It does not yet render the website's garment vector illustrations.
- Weekly planning reads the same account/week row, garment availability, colour profile, recent weeks and saved style profiles. It preserves pinned/worn days, supports generation, manual assignment, context, repeat avoidance, pin/clear/refresh, and loads private garment photos. Edits use the existing plan revision and never upsert a stale plan. Worn days use the atomic wear-history Edge endpoint, not direct writes. No mutation is retried automatically; after any response, reload and reconcile. Marking wear uses Expo Crypto's native cryptographically secure UUID generator; if unavailable, the action is declined without a write. Test this on installed iOS and Android builds before release.
- Wardrobe insights reads the complete revision-consistent paginated garment wear history from the existing endpoint and uses shared statistics. This native screen is currently read-only. Detailed wear-event editing, style-profile management, travel capsules, shopping checks and full native billing remain future work.
- Realtime INSERT/UPDATE events on relevant account-filtered tables and navigation/foreground refreshes reload the resource without overwriting an active mutation. Deletions and non-published profile changes are recovered by explicit refresh or returning to the screen. No new database migration, production mutation or paid service is required.

Acceptance: use a disposable Premium account on installed native builds and the website; test denied access on a free account, sign-out/account switch during reads, concurrent edits to the same week, preservation of worn/pinned days, different shoes not counting as a new outfit, and mark/undo with the existing atomic wear protocol. Confirm accurate statistics after wear changes. Bundle export does not replace these interactive tests.

## Native session protection

Expo Crypto (SDK-compatible 58.0.9) and SecureStore (58.0.3) protect the Supabase session and PKCE storage values. Each storage entry uses an AES-256-GCM key held in device-bound SecureStore, with authenticated ciphertext (including nonce and tag) in AsyncStorage. The entry name is bound as additional authenticated data. The iOS Keychain accessibility is restricted to this unlocked device; SecureStore's Android backup configuration excludes its encrypted preferences. Web auth storage is unchanged. No native session plaintext fallback is allowed.

Older plaintext native auth values are discarded on access rather than migrated. After updating the app, sign in once again and request new email links if necessary; existing cloud account, wardrobe and subscriptions are unchanged. The storage adapter serializes operations per entry and attempts both key and ciphertext removal at sign-out. Missing keys after backup restore invalidate the corresponding ciphertext. Unexpected native storage or decryption errors fail closed. Unit tests exercise storage orchestration with an opaque test cipher, not the native cryptographic implementation. Expo bundle export verifies module resolution, not on-device Keychain/Keystore or crypto behavior.

Before release, test real sign-in, relaunch, token refresh, logout, device lock/unlock, recovery links and account switching on both installed OS builds. Verify that native PKCE negotiates S256 and that long session values survive restart. This update adds native modules and requires a new native binary; it must not be delivered only as a JS update to an older binary without the modules. Review encryption declarations and store compliance at submission.
