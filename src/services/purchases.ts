// Coin purchases — RevenueCat on top of App Store / Google Play in-app
// purchases. Coins are consumables: a successful purchase grants the
// pack's Coins to the on-device balance, once per store transaction.
//
// Three modes:
// - 'store': native build with a RevenueCat key configured. Real money,
//   real store sheet, store-localized prices.
// - 'preview': dev builds (and any build before keys exist in __DEV__).
//   Buying grants Coins instantly with no payment, so the economy can be
//   playtested. Never reachable in a production build.
// - 'unavailable': production web, or a production native build with no
//   key configured. The shop explains itself and grants nothing.
//
// Interrupted purchases (app killed after paying, before granting) are
// recovered from the customer's non-subscription transactions on the
// next shop visit; granted transaction ids are remembered on-device so
// no purchase can ever grant twice.
//
// Setup steps for the store accounts live in docs/revenuecat-setup.md.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { COIN_PACKS, packByProductId, packCoins, type CoinPack } from '../constants/shop';

export type ShopMode = 'store' | 'preview' | 'unavailable';

export type BuyResult =
  | { status: 'purchased'; coins: number }
  | { status: 'cancelled' }
  | { status: 'unavailable' }
  | { status: 'error'; message: string };

/** The slice of the RevenueCat SDK this service uses (faked in tests). */
export interface PurchasesSdk {
  configure: (apiKey: string) => void;
  getOfferings: () => Promise<{
    current: { availablePackages: SdkPackage[] } | null;
  }>;
  purchasePackage: (pkg: SdkPackage) => Promise<{
    productIdentifier: string;
    transaction?: { transactionIdentifier: string; productIdentifier: string } | null;
  }>;
  getCustomerInfo: () => Promise<{
    nonSubscriptionTransactions: { transactionIdentifier: string; productIdentifier: string }[];
  }>;
}

export interface SdkPackage {
  product: { identifier: string; priceString: string };
}

export interface KeyValueStorage {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
}

export interface PurchasesDeps {
  sdk: PurchasesSdk | null;
  apiKey: string | null;
  storage: KeyValueStorage;
  isDev: boolean;
}

const GRANTED_KEY = 'backyard:granted-tx-v1';
const MAX_GRANTED_REMEMBERED = 300;

const ERROR_MESSAGE = "That didn't go through. No charge was made — please try again.";

export interface PurchasesService {
  mode: () => ShopMode;
  /** Localized store prices by productId; empty outside store mode. */
  loadPrices: () => Promise<Record<string, string>>;
  buy: (pack: CoinPack, grant: (coins: number) => void) => Promise<BuyResult>;
  /** Grant Coins for any paid transactions not yet granted (interrupted
   *  purchases). Returns how many Coins were granted. */
  recoverGrants: (grant: (coins: number) => void) => Promise<number>;
}

export const createPurchasesService = (deps: PurchasesDeps): PurchasesService => {
  const { sdk, apiKey, storage, isDev } = deps;
  let configured = false;
  let packagesByProductId: Map<string, SdkPackage> | null = null;

  const mode = (): ShopMode => (sdk && apiKey ? 'store' : isDev ? 'preview' : 'unavailable');

  const ensureConfigured = () => {
    if (!sdk || !apiKey || configured) return;
    sdk.configure(apiKey);
    configured = true;
  };

  const loadPackages = async (): Promise<Map<string, SdkPackage>> => {
    if (packagesByProductId) return packagesByProductId;
    ensureConfigured();
    const offerings = await sdk!.getOfferings();
    const map = new Map<string, SdkPackage>();
    for (const pkg of offerings.current?.availablePackages ?? []) {
      map.set(pkg.product.identifier, pkg);
    }
    packagesByProductId = map;
    return map;
  };

  const readGranted = async (): Promise<string[]> => {
    try {
      const raw = await storage.getItem(GRANTED_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  };

  /** Grant a pack's Coins unless this transaction already granted. */
  const grantOnce = async (
    txId: string | null,
    pack: CoinPack,
    grant: (coins: number) => void,
  ): Promise<boolean> => {
    if (txId) {
      const granted = await readGranted();
      if (granted.includes(txId)) return false;
      const next = [...granted, txId].slice(-MAX_GRANTED_REMEMBERED);
      await storage.setItem(GRANTED_KEY, JSON.stringify(next));
    }
    grant(packCoins(pack));
    return true;
  };

  const loadPrices = async (): Promise<Record<string, string>> => {
    if (mode() !== 'store') return {};
    try {
      const packages = await loadPackages();
      const prices: Record<string, string> = {};
      for (const pack of COIN_PACKS) {
        const pkg = packages.get(pack.productId);
        if (pkg) prices[pack.productId] = pkg.product.priceString;
      }
      return prices;
    } catch {
      return {};
    }
  };

  const buy = async (pack: CoinPack, grant: (coins: number) => void): Promise<BuyResult> => {
    const m = mode();
    if (m === 'unavailable') return { status: 'unavailable' };
    if (m === 'preview') {
      grant(packCoins(pack));
      return { status: 'purchased', coins: packCoins(pack) };
    }
    try {
      const packages = await loadPackages();
      const pkg = packages.get(pack.productId);
      if (!pkg) return { status: 'error', message: ERROR_MESSAGE };
      const result = await sdk!.purchasePackage(pkg);
      const txId = result.transaction?.transactionIdentifier ?? null;
      await grantOnce(txId, pack, grant);
      return { status: 'purchased', coins: packCoins(pack) };
    } catch (err) {
      if (err && typeof err === 'object' && (err as { userCancelled?: boolean }).userCancelled) {
        return { status: 'cancelled' };
      }
      return { status: 'error', message: ERROR_MESSAGE };
    }
  };

  const recoverGrants = async (grant: (coins: number) => void): Promise<number> => {
    if (mode() !== 'store') return 0;
    try {
      ensureConfigured();
      const info = await sdk!.getCustomerInfo();
      let grantedCoins = 0;
      for (const tx of info.nonSubscriptionTransactions) {
        const pack = packByProductId(tx.productIdentifier);
        if (!pack) continue;
        const did = await grantOnce(tx.transactionIdentifier, pack, grant);
        if (did) grantedCoins += packCoins(pack);
      }
      return grantedCoins;
    } catch {
      return 0;
    }
  };

  return { mode, loadPrices, buy, recoverGrants };
};

// --- Real wiring -----------------------------------------------------------

const apiKeyForPlatform = (): string | null => {
  if (Platform.OS === 'ios') return process.env.EXPO_PUBLIC_RC_IOS_KEY ?? null;
  if (Platform.OS === 'android') return process.env.EXPO_PUBLIC_RC_ANDROID_KEY ?? null;
  return null;
};

const loadSdk = (): PurchasesSdk | null => {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return null;
  try {
    // Lazy require so web bundles never evaluate the native module.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-purchases') as { default: PurchasesSdk };
    return mod.default;
  } catch {
    return null;
  }
};

let singleton: PurchasesService | null = null;

export const getPurchases = (): PurchasesService => {
  if (!singleton) {
    const apiKey = apiKeyForPlatform();
    singleton = createPurchasesService({
      sdk: apiKey ? loadSdk() : null,
      apiKey,
      storage: AsyncStorage,
      isDev: __DEV__,
    });
  }
  return singleton;
};
