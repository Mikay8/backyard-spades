# Coin Shop setup — RevenueCat + store accounts

The game code is wired (see `src/services/purchases.ts`). What remains is
account setup in three dashboards, then pasting two public SDK keys into
the build environment. Until the keys exist, dev builds run the shop as a
preview (Coins granted, no payment) and production builds show the shop
as opening in the phone app — nothing breaks either way.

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

1. EAS dev build on your iPhone, signed into the sandbox tester account:
   buy each pack, cancel one mid-sheet, kill the app mid-purchase once —
   Coins should land exactly once per purchase (the game remembers
   granted transaction ids and recovers interrupted grants on the next
   shop visit).
2. Same on Android with a license-tester account.
3. Submit the IAPs for review together with the app build (App Store
   Connect: add the IAPs to the version; Play: products activate with
   the release).

## Notes

- Refunds: Apple/Google handle them. If a refunded pack's Coins were
  already spent, the balance can go negative in theory — v1 accepts
  this; RevenueCat webhooks + a small server can claw back later if it
  ever matters.
- Coins are per-device (no accounts), so a pack bought on iPhone does
  not appear on Android. Normal for offline games.
- Prices shown in the shop come from the store (localized) once loaded;
  the dollar prices in `src/constants/shop.ts` are only fallbacks.
