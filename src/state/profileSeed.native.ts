// Play-test profile seeding — native implementation.
//
// Every helper is the identity: the shipped iOS/Android binary contains
// no seeding behavior, no test balance, and no rank setter. Seeding
// exists only on the Railway development website (profileSeed.ts +
// constants/devmode.web.ts). See devmode.native.ts for why.
export const isPlaytestSeed = false;

type OwnedCoins = { owned: string[]; coins: number };

export const seedInitialProfile = <T extends OwnedCoins>(empty: T): T => empty;

export const seedLoadedOwned = (normalOwned: string[]): string[] => normalOwned;

export const seedLoadedCoins = (coins: number): number => coins;

export const seedFreeBuy = (): boolean => false;

export const seedCanSetRank = (): boolean => false;
