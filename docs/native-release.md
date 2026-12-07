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
