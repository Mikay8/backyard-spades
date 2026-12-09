// Dev-only unlock flag — off in production, absent on native.
// (see src/constants/devmode.web.ts and devmode.native.ts)

describe('DEV_UNLOCK_ALL flag (web)', () => {
  const loadFlag = (): boolean => {
    jest.resetModules();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('../../constants/devmode.web').DEV_UNLOCK_ALL as boolean;
  };

  afterEach(() => {
    delete process.env.EXPO_PUBLIC_DEV_UNLOCK_ALL;
    jest.resetModules();
  });

  it('is off by default (production: the variable is never set)', () => {
    delete process.env.EXPO_PUBLIC_DEV_UNLOCK_ALL;
    expect(loadFlag()).toBe(false);
  });

  it('is on only when the variable is exactly "1"', () => {
    process.env.EXPO_PUBLIC_DEV_UNLOCK_ALL = '1';
    expect(loadFlag()).toBe(true);
  });

  it('is off for any other value, including "true"', () => {
    process.env.EXPO_PUBLIC_DEV_UNLOCK_ALL = 'true';
    expect(loadFlag()).toBe(false);
    process.env.EXPO_PUBLIC_DEV_UNLOCK_ALL = '0';
    expect(loadFlag()).toBe(false);
    process.env.EXPO_PUBLIC_DEV_UNLOCK_ALL = '';
    expect(loadFlag()).toBe(false);
  });

  it('the dev balance covers every purchase many times over', () => {
    jest.resetModules();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { DEV_COINS } = require('../../constants/devmode.web') as { DEV_COINS: number };
    // All partners (505) + all Shed items (~355) + Cheater's Mirror (1000).
    expect(DEV_COINS).toBeGreaterThan(505 + 355 + 1000);
  });
});

describe('native devmode (shipped iOS/Android binary)', () => {
  afterEach(() => {
    delete process.env.EXPO_PUBLIC_DEV_UNLOCK_ALL;
    jest.resetModules();
  });

  it('carries no unlock flag or test balance, even with the dev variable set', () => {
    process.env.EXPO_PUBLIC_DEV_UNLOCK_ALL = '1';
    jest.resetModules();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const native = require('../../constants/devmode.native') as {
      DEV_UNLOCK_ALL?: boolean;
      DEV_COINS?: number;
      coinsDisplay: (coins: number) => string;
    };
    expect(native.DEV_UNLOCK_ALL).toBeUndefined();
    expect(native.DEV_COINS).toBeUndefined();
    expect(native.coinsDisplay(120)).toBe('120');
  });

  it('native seeding helpers are the identity (no unlock behavior ships)', () => {
    process.env.EXPO_PUBLIC_DEV_UNLOCK_ALL = '1';
    jest.resetModules();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const helpers = require('../../state/profileSeed.native') as {
      isPlaytestSeed: boolean;
      seedInitialProfile: (p: { owned: string[]; coins: number }, all: string[]) => { owned: string[]; coins: number };
      seedLoadedOwned: (owned: string[], all: string[]) => string[];
      seedLoadedCoins: (coins: number) => number;
      seedFreeBuy: () => boolean;
      seedCanSetRank: () => boolean;
    };
    const empty = { owned: ['milo'], coins: 120 };
    expect(helpers.isPlaytestSeed).toBe(false);
    expect(helpers.seedInitialProfile(empty, ['milo', 'cheryl'])).toBe(empty);
    expect(helpers.seedLoadedOwned(['milo'], ['milo', 'cheryl'])).toEqual(['milo']);
    expect(helpers.seedLoadedCoins(120)).toBe(120);
    expect(helpers.seedFreeBuy()).toBe(false);
    expect(helpers.seedCanSetRank()).toBe(false);
  });
});
