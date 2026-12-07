// Development-only unlock — web only, never in native builds.
//
// Set EXPO_PUBLIC_DEV_UNLOCK_ALL=1 as a variable on the Railway
// *development* environment only. Expo inlines EXPO_PUBLIC_* variables
// into the bundle at build time, so a build only sees the flag when its
// own environment sets it: the production website never sets it, so it
// plays exactly like the real game (partners locked by rank + Coins,
// Coins counted). Native bundles resolve devmode.native.ts instead,
// where the flag is a compile-time false with no environment lookup.
//
// When the flag is on: every partner is owned from the start, buying
// never charges or checks rank, and Coins display as ∞. There is no
// in-app switch for this — it is purely a build-time environment flag,
// so it cannot be turned on from the shipped app.
export const DEV_UNLOCK_ALL = process.env.EXPO_PUBLIC_DEV_UNLOCK_ALL === '1';

/** Dev-only starting balance — big enough to buy everything (all partners
 *  505 Coins, all Shed items ~355, Cheater's Mirror 1000) many times over.
 *  The display shows ∞ instead of this number (see coinsText in ui.tsx). */
export const DEV_COINS = 999999;

/** Coins as the player sees them: ∞ on the dev website, the real count
 *  elsewhere. Native resolves devmode.native.ts, which always shows the
 *  real count. */
export const coinsDisplay = (coins: number): string => (DEV_UNLOCK_ALL ? '∞' : String(coins));
