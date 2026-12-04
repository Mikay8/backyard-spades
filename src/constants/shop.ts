// Coin Shop packs. Real purchases run through RevenueCat on top of App
// Store / Google Play in-app purchases (see src/services/purchases.ts and
// docs/revenuecat-setup.md). Each pack's productId must match the product
// created in App Store Connect, Google Play Console, and RevenueCat. The
// usd price here is only a fallback label until the store's localized
// price loads — the store always sets the real price.

export interface CoinPack {
  id: string;
  /** Store product id (same in App Store Connect, Play Console, RevenueCat). */
  productId: string;
  name: string;
  coins: number;
  /** Extra Coins on top, shown as "+N bonus". */
  bonus: number;
  /** Fallback price label in US dollars, used until store prices load. */
  usd: number;
  /** Short tag such as "Best value". */
  tag?: string;
  /** How many coin sprites to draw on the card (1–4). */
  stack: number;
}

export const COIN_PACKS: CoinPack[] = [
  { id: 'handful', productId: 'coins_handful', name: 'Handful', coins: 100, bonus: 0, usd: 0.99, stack: 1 },
  { id: 'pouch', productId: 'coins_pouch', name: 'Pouch', coins: 300, bonus: 30, usd: 2.99, stack: 2 },
  { id: 'bag', productId: 'coins_bag', name: 'Bag', coins: 650, bonus: 100, usd: 5.99, tag: 'Popular', stack: 3 },
  { id: 'chest', productId: 'coins_chest', name: 'Chest', coins: 1400, bonus: 300, usd: 11.99, tag: 'Best value', stack: 4 },
];

export const packCoins = (pack: CoinPack) => pack.coins + pack.bonus;

export const packByProductId = (productId: string): CoinPack | undefined =>
  COIN_PACKS.find((p) => p.productId === productId);

export const formatUsd = (usd: number) => '$' + usd.toFixed(2);
