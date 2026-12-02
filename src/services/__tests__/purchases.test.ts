import { COIN_PACKS } from '../../constants/shop';
import {
  createPurchasesService,
  type KeyValueStorage,
  type PurchasesSdk,
  type SdkPackage,
} from '../purchases';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
}));

const handful = COIN_PACKS[0]; // 100 Coins
const bag = COIN_PACKS[2]; // 650 + 100 bonus

const memoryStorage = (): KeyValueStorage & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return {
    data,
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => {
      data.set(k, v);
    },
  };
};

const pkg = (productId: string, priceString: string): SdkPackage => ({
  product: { identifier: productId, priceString },
});

const fakeSdk = (overrides: Partial<PurchasesSdk> = {}): PurchasesSdk => ({
  configure: jest.fn(),
  getOfferings: async () => ({
    current: { availablePackages: [pkg('coins_handful', '$0.99'), pkg('coins_bag', '$5.99')] },
  }),
  purchasePackage: async (p) => ({
    productIdentifier: p.product.identifier,
    transaction: { transactionIdentifier: 'tx-1', productIdentifier: p.product.identifier },
  }),
  getCustomerInfo: async () => ({ nonSubscriptionTransactions: [] }),
  ...overrides,
});

describe('purchases service modes', () => {
  it('is store mode with an SDK and key', () => {
    const svc = createPurchasesService({ sdk: fakeSdk(), apiKey: 'appl_x', storage: memoryStorage(), isDev: false });
    expect(svc.mode()).toBe('store');
  });

  it('is preview in dev without a key, unavailable in production without one', () => {
    const dev = createPurchasesService({ sdk: null, apiKey: null, storage: memoryStorage(), isDev: true });
    const prod = createPurchasesService({ sdk: null, apiKey: null, storage: memoryStorage(), isDev: false });
    expect(dev.mode()).toBe('preview');
    expect(prod.mode()).toBe('unavailable');
  });
});

describe('preview and unavailable buys', () => {
  it('preview grants the pack Coins including bonus, no SDK involved', async () => {
    const svc = createPurchasesService({ sdk: null, apiKey: null, storage: memoryStorage(), isDev: true });
    const grant = jest.fn();
    const result = await svc.buy(bag, grant);
    expect(result).toEqual({ status: 'purchased', coins: 750 });
    expect(grant).toHaveBeenCalledWith(750);
  });

  it('unavailable grants nothing', async () => {
    const svc = createPurchasesService({ sdk: null, apiKey: null, storage: memoryStorage(), isDev: false });
    const grant = jest.fn();
    const result = await svc.buy(handful, grant);
    expect(result).toEqual({ status: 'unavailable' });
    expect(grant).not.toHaveBeenCalled();
  });
});

describe('store buys', () => {
  it('loads localized prices for known packs', async () => {
    const svc = createPurchasesService({ sdk: fakeSdk(), apiKey: 'appl_x', storage: memoryStorage(), isDev: false });
    await expect(svc.loadPrices()).resolves.toEqual({ coins_handful: '$0.99', coins_bag: '$5.99' });
  });

  it('configures once and grants on a successful purchase', async () => {
    const sdk = fakeSdk();
    const svc = createPurchasesService({ sdk, apiKey: 'appl_x', storage: memoryStorage(), isDev: false });
    const grant = jest.fn();
    const result = await svc.buy(handful, grant);
    expect(result).toEqual({ status: 'purchased', coins: 100 });
    expect(grant).toHaveBeenCalledTimes(1);
    expect(grant).toHaveBeenCalledWith(100);
    expect(sdk.configure).toHaveBeenCalledTimes(1);
  });

  it('never grants twice for the same transaction', async () => {
    const svc = createPurchasesService({ sdk: fakeSdk(), apiKey: 'appl_x', storage: memoryStorage(), isDev: false });
    const grant = jest.fn();
    await svc.buy(handful, grant);
    await svc.buy(handful, grant); // fake SDK returns tx-1 again
    expect(grant).toHaveBeenCalledTimes(1);
  });

  it('a cancelled purchase grants nothing and is not an error', async () => {
    const sdk = fakeSdk({
      purchasePackage: async () => {
        throw { userCancelled: true };
      },
    });
    const svc = createPurchasesService({ sdk, apiKey: 'appl_x', storage: memoryStorage(), isDev: false });
    const grant = jest.fn();
    await expect(svc.buy(handful, grant)).resolves.toEqual({ status: 'cancelled' });
    expect(grant).not.toHaveBeenCalled();
  });

  it('a store failure grants nothing and explains plainly', async () => {
    const sdk = fakeSdk({
      purchasePackage: async () => {
        throw new Error('network');
      },
    });
    const svc = createPurchasesService({ sdk, apiKey: 'appl_x', storage: memoryStorage(), isDev: false });
    const grant = jest.fn();
    const result = await svc.buy(handful, grant);
    expect(result.status).toBe('error');
    expect(grant).not.toHaveBeenCalled();
  });

  it('a pack missing from the offering is an error, not a grant', async () => {
    const svc = createPurchasesService({ sdk: fakeSdk(), apiKey: 'appl_x', storage: memoryStorage(), isDev: false });
    const grant = jest.fn();
    const chest = COIN_PACKS[3]; // not in the fake offering
    const result = await svc.buy(chest, grant);
    expect(result.status).toBe('error');
    expect(grant).not.toHaveBeenCalled();
  });
});

describe('interrupted purchase recovery', () => {
  it('grants Coins for paid transactions not yet granted, once', async () => {
    const sdk = fakeSdk({
      getCustomerInfo: async () => ({
        nonSubscriptionTransactions: [
          { transactionIdentifier: 'tx-old', productIdentifier: 'coins_bag' },
          { transactionIdentifier: 'tx-other', productIdentifier: 'some_other_app_product' },
        ],
      }),
    });
    const svc = createPurchasesService({ sdk, apiKey: 'appl_x', storage: memoryStorage(), isDev: false });
    const grant = jest.fn();
    await expect(svc.recoverGrants(grant)).resolves.toBe(750);
    expect(grant).toHaveBeenCalledWith(750);
    // Second visit: already granted, nothing more.
    await expect(svc.recoverGrants(grant)).resolves.toBe(0);
    expect(grant).toHaveBeenCalledTimes(1);
  });

  it('recovers nothing outside store mode', async () => {
    const svc = createPurchasesService({ sdk: null, apiKey: null, storage: memoryStorage(), isDev: true });
    await expect(svc.recoverGrants(jest.fn())).resolves.toBe(0);
  });
});
