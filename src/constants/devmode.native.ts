// Native builds (iOS/Android) never carry the development unlock.
//
// This platform file is what Metro bundles for native: it exports only
// the plain coin display, so no unlock flag, test balance, or dev
// control exists in the shipped binary. The unlock exists only on the
// Railway development website, through devmode.web.ts. (Apple flagged
// dormant unlock code in build 8 under Guideline 5.6; build 9 removes
// it from native entirely.)

/** Coins as the player sees them: the real count. */
export const coinsDisplay = (coins: number): string => String(coins);
