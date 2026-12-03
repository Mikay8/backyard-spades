// Shed items. Wearable ones raise one or two of a partner's stats by 1–3
// (each stat still caps at 5), shown as ◆ in the stat dots and drawn on the
// portrait. Prices rise with the total boost. One-use items stack up instead.
import { PARTNERS, STAT_LABELS, type PartnerDef, type StatKey, type Stats } from './partners';

export interface ItemDef {
  id: string;
  name: string;
  price: number;
  /** How much each stat goes up while a partner wears it. */
  boost: Partial<Record<StatKey, number>>;
  note: string;
  /** Lucky Clover: used during a deal to redeal you a stronger hand (applyClover). */
  lucky?: boolean;
  /** One-time use, bought into a stock, never equipped (Mirror, Clover, Sunglasses). */
  once?: boolean;
}

// Cheapest first; this is also the order the Shed and Pick Items list them.
// Stats: bidsBig = Bold, savesSpades = Patient, wontSteal = Team Player,
// avoidsExtras = Precise, lovesZero = Daredevil, leadsStrong = Confident.
export const ITEMS: ItemDef[] = [
  { id: 'nose', name: 'Clown Nose', price: 20, boost: { bidsBig: 2, lovesZero: 1 }, note: 'Honk! Gertie promises bolder and goes zero more often.' },
  { id: 'cake', name: 'Slice of Cake', price: 30, boost: { leadsStrong: 2, bidsBig: 1 }, note: 'Biscuit would do anything for cake. Sweet enough to play bold.' },
  { id: 'stache', name: 'Fake Mustache', price: 40, boost: { wontSteal: 2, avoidsExtras: 1 }, note: 'Looks very trustworthy. More of a team player, more precise.' },
  { id: 'lemonade', name: 'Cold Lemonade', price: 40, boost: { savesSpades: 2, lovesZero: 1 }, note: '' },
  { id: 'notebook', name: 'Score Notebook', price: 60, boost: { avoidsExtras: 2, bidsBig: 2 }, note: '' },
  { id: 'chicken', name: 'Rubber Chicken', price: 60, boost: { leadsStrong: 2, savesSpades: 2 }, note: 'Squeaks when he leads. More confident, more patient.' },
  { id: 'tongs', name: 'BBQ Tongs', price: 80, boost: { savesSpades: 3, wontSteal: 2 }, note: 'Hazel grips tight and waits — more patient, more of a team player.' },
  { id: 'sunhat', name: 'Sun Hat', price: 80, boost: { lovesZero: 3, leadsStrong: 2 }, note: '' },
  { id: 'shades', name: 'Sneaky Sunglasses', price: 150, boost: {}, once: true, note: 'Put them on and nobody notices: for one deal, play any card you like — off-suit, or a spade before spades are open.' },
  { id: 'clover', name: 'Lucky Clover', price: 200, boost: {}, once: true, lucky: true, note: 'Use one before you promise: the cards are reshuffled and you’re dealt a stronger hand. Good for one deal.' },
  { id: 'mirror', name: 'Cheater’s Mirror', price: 1000, boost: {}, once: true, note: 'Hoot’s mirror: one look at everyone’s cards, one time. It’s used up when you peek.' },
];

export const itemById = (id: string | null | undefined): ItemDef | null =>
  (id && ITEMS.find((i) => i.id === id)) || null;

/** Each partner's signature item — half price at Family Favourite chemistry. */
export const SIGNATURE_ITEM: Record<string, string> = {
  biscuit: 'cake',
  mikayla: 'chicken',
  derek: 'stache',
  kendall: 'lemonade',
  milo: 'sunhat',
  sandra: 'notebook',
  hazel: 'tongs',
  gertie: 'nose',
  hoot: 'mirror',
};

/** Items replaced over time: old id -> new id. Saves are moved over on load. */
export const LEGACY_ITEM_IDS: Record<string, string> = { glasses: 'cake' };
export const currentItemId = (id: string): string => LEGACY_ITEM_IDS[id] ?? id;

/** Price actually charged: a partner's signature item is half price once
 *  your chemistry with them reaches Family Favourite (80). */
export const itemPrice = (
  item: ItemDef,
  partnerStats: Record<string, { chemistry: number }>,
): number => {
  const owner = Object.entries(SIGNATURE_ITEM).find(([, it]) => it === item.id)?.[0];
  if (owner && (partnerStats[owner]?.chemistry ?? 0) >= 80) return Math.ceil(item.price / 2);
  return item.price;
};

/** An item's boosts, biggest first: [[stat, amount], ...]. */
export const boostList = (item: ItemDef | null): [StatKey, number][] =>
  item ? (Object.entries(item.boost) as [StatKey, number][]).sort((a, b) => b[1] - a[1]) : [];

/** "+2 Bold, +1 Daredevil". */
export const boostLabel = (item: ItemDef | null, sep = ', '): string =>
  boostList(item)
    .map(([k, n]) => `+${n} ${STAT_LABELS[k]}`)
    .join(sep);

export const boostedKeys = (_p: PartnerDef, item: ItemDef | null): StatKey[] => boostList(item).map(([k]) => k);

export const effectiveStats = (p: PartnerDef, item: ItemDef | null): Stats => {
  const out = { ...p.stats };
  for (const [k, n] of boostList(item)) out[k] = Math.min(5, out[k] + n);
  return out;
};

export const partnerFirstName = (id: string): string => {
  const p = PARTNERS.find((x) => x.id === id);
  if (!p) return '';
  const parts = p.name.split(' ');
  return parts[parts.length - 1];
};
