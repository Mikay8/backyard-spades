# Coin Shop setup — RevenueCat + store accounts

The game code is wired (see `src/services/purchases.ts`).

## Current state (2026-12-02)

- RevenueCat account (mikayla.hill8@gmail.com) already existed with a
  CRRNT project. **Backyard Spades project created** (ID `30f0b761`):
  https://app.revenuecat.com/projects/30f0b761
- **Android app created** (`game.backyardspades.app`); Google
  service-account JSON still to upload, so Play products show "Could not
  check" until then.
- **Products created** (consumables, by identifier): `coins_handful`,
  `coins_pouch`, `coins_bag`, `coins_chest` — Play Store + Test Store.
- **Offering `default` created** (current) with four packages, one per
  product, attached to the Play + Test Store products.
- **Public keys** (publishable, safe to ship):
  - iOS: `appl_zYNJYQLDTlUEcwOiKpOaSugfvlZ`
  - Android: `goog_GtvSvypDJfvYgQmKMAWftEcTFEE`
  - Test Store: `test_ZBaJBgqeufGWEjDZtNWrqQtKHBb` — can stand in for
    either platform key in a dev build to test purchases without store
    accounts.
- **iOS setup complete (2026-12-02)**: In-App Purchase Key generated in
  App Store Connect ("Backyard Spades RevenueCat", Key ID
  `BWP79WJ45P`, Issuer ID `f54827aa-8750-4c36-a830-6d40ff8a1e8e`; the
  .p8 file is kept at `~/workspace/user/keys/` — Apple allows only one
  download, keep it safe). Bundle ID `game.backyardspades.app`
  registered with the In-App Purchase capability. App record created
  ("Backyard Spades", Apple ID 6842196877, SKU backyard-spades). The
  four consumable IAPs exist in App Store Connect at $0.99/$2.99/$5.99/
  $11.99, status "Prepare for Submission". RevenueCat App Store app
  created with the key ("Valid credentials"), iOS products added and
  attached to the default offering — all four packages now carry Play +
  Test Store + App Store products.
- **Still needed before selling**: sign the Paid Apps agreement +
  banking/tax in App Store Connect (Business); a review screenshot per
  IAP; the first consumable submits together with app version 1.0.
  Optional: App Store Connect API key in RevenueCat for product import;
  Google Play service-account JSON for the Play app.
- Test Store placeholder prices for bag/chest are $4.99/$9.99; real
  prices come from the stores once products exist there ($5.99/$11.99
  planned) — placeholders only affect Test Store testing.

What remains is store-account setup below, then the iOS key. Until keys
exist for a platform, dev builds run the shop as a preview (Coins
granted, no payment) and production builds show the shop as opening in
the phone app — nothing breaks either way.

Product ids (must match everywhere): `coins_handful`, `coins_pouch`,
`coins_bag`, `coins_chest`. Packs: 100 Coins $0.99 · 330 Coins $2.99 ·
750 Coins $5.99 · 1700 Coins $11.99 (bonus included).

## 1. Apple — App Store Connect

1. Agreements, Tax, and Banking: sign the **Paid Apps** agreement, add
   bank account + tax forms. IAPs won't sell until this is active.
2. Enroll in the **Small Business Program** (15% commission instead of 30%).
3. Your app → Monetization → In-App Purchases: create four **consumable**
   products with the ids above, price tiers $0.99 / $2.99 / $5.99 / $11.99,
   display names "Handful of Coins" etc., one screenshot each (the Coin
   Shop screen works).
4. Users and Access → Sandbox: create a sandbox tester Apple ID for
   testing purchases with fake money.

## 2. Google — Play Console

1. Create the developer account ($25 one-time) and a payments profile.
2. Note: new personal accounts must run a **closed test with 12 testers
   for 14 days** before production publishing — start that clock early.
3. Monetize → Products → In-app products: create the four products with
   the same ids and prices (Google converts currencies automatically).
4. Setup → License testing: add your test Google accounts.

## 3. RevenueCat

1. Create a free account at app.revenuecat.com and a project "Backyard Spades".
2. Add the iOS app (bundle id `game.backyardspades.app`) and the Android
   app (package `game.backyardspades.app`). For iOS you'll paste an
   App Store Connect in-app purchase key / shared secret so RevenueCat
   can validate receipts; for Android, connect Play via a service account
   (RevenueCat walks through both).
3. Product catalog: import the four products from each store.
4. Create one **Offering** (e.g. "default") containing the four packages,
   one per product. The game reads the current offering's packages and
   matches them by product id — no entitlements needed for consumables.
5. Project settings → API keys: copy the **public** SDK keys
   (`appl_…` for iOS, `goog_…` for Android). These are publishable keys,
   safe to ship in the app.

## 4. Wire the keys into the build

Set these environment variables for EAS builds (and locally in `.env`
for dev builds — see `.env.example`):

- `EXPO_PUBLIC_RC_IOS_KEY=appl_…`
- `EXPO_PUBLIC_RC_ANDROID_KEY=goog_…`

Purchases need a native dev/production build (EAS) — they cannot run in
Expo Go or on the web. The web build keeps showing the "opens in the
phone app" shop.

## 5. Test before launch

1. TestFlight build on your iPhone, signed into the sandbox tester
   account: buy each pack, cancel one mid-sheet, kill the app
   mid-purchase once — Coins should land exactly once per purchase
   (the game remembers granted transaction ids and recovers
   interrupted grants on the next shop visit). EAS production build 5
   (v1.0.0) was submitted 2026-12-02 and App Store Connect shows it as
   VALID; add yourself as an internal tester to install it.
2. Same on Android with a license-tester account.
3. Submit the IAPs for review together with the app build (App Store
   Connect: add the IAPs to the version; Play: products activate with
   the release).

## Notes

- Build status: PR #36 merged before the EAS setup finished; PR #38
  carries the EAS setup, encryption declaration, iOS setup doc update,
  and SDK pin into `develop`. EAS submission
  8208e3c2-532e-4712-9bd5-dbd1e3d98e51 finished and App Store Connect
  build 5 is VALID. No App Review submission has been made.
- SDK pin: `react-native-purchases` is pinned to **11.1.1** (2026-12-02).
  12.1.0's podspec requires PurchasesHybridCommon 21.3.0, which is not
  on CocoaPods trunk (latest published: 20.16.0), so iOS builds fail in
  the pod step (EAS build 3). 11.1.1 pins 20.16.0. Revisit the pin once
  21.x lands on trunk; the purchase code compiles and tests green on
  11.1.1.
- Refunds: Apple/Google handle them. If a refunded pack's Coins were
  already spent, the balance can go negative in theory — v1 accepts
  this; RevenueCat webhooks + a small server can claw back later if it
  ever matters.
- Coins are per-device (no accounts), so a pack bought on iPhone does
  not appear on Android. Normal for offline games.
- Prices shown in the shop come from the store (localized) once loaded;
  the dollar prices in `src/constants/shop.ts` are only fallbacks.
