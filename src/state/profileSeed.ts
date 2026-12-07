// Play-test profile seeding — web/test implementation.
//
// The store calls these instead of branching on the dev flag itself, so
// the native bundle (profileSeed.native.ts) contains no seeding behavior
// at all: every helper there is the identity. On web, the helpers seed
// a play-test profile only when the Railway development environment set
// EXPO_PUBLIC_DEV_UNLOCK_ALL=1 at build time (see constants/devmode).
import { DEV_COINS, DEV_UNLOCK_ALL } from '../constants/devmode';

/** True only on the Railway development website. */
export const isPlaytestSeed: boolean = DEV_UNLOCK_ALL;

type OwnedCoins = { owned: string[]; coins: number };

/** Starting profile: seeded play-test profile, or the empty profile. */
export const seedInitialProfile = <T extends OwnedCoins>(empty: T, allPartnerIds: string[]): T =>
  DEV_UNLOCK_ALL ? { ...empty, owned: allPartnerIds, coins: DEV_COINS } : empty;

/** Owned partners for a loaded save. */
export const seedLoadedOwned = (normalOwned: string[], allPartnerIds: string[]): string[] =>
  DEV_UNLOCK_ALL ? allPartnerIds : normalOwned;

/** Coin balance for a loaded save. */
export const seedLoadedCoins = (coins: number): number => (DEV_UNLOCK_ALL ? DEV_COINS : coins);

/** Whether partner buying skips the price and rank gate (play-test seed). */
export const seedFreeBuy = (): boolean => DEV_UNLOCK_ALL;

/** Whether the play-test rank setter may run. */
export const seedCanSetRank = (): boolean => DEV_UNLOCK_ALL;
