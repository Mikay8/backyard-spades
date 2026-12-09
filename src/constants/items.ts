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
  { id: 'specs', name: 'Reading Glasses', price: 20, boost: { bidsBig: 2, lovesZero: 1 }, note: 'Becky reads her cards up close while Bronco guards the deck. Promises bolder and goes zero more often.' },
  { id: 'cake', name: 'Slice of Cake', price: 30, boost: { leadsStrong: 2, bidsBig: 1 }, note: 'Old Man saves a slice for after his nap. Sweet enough to play bold.' },
  { id: 'stache', name: 'Fake Mustache', price: 40, boost: { wontSteal: 2, avoidsExtras: 1 }, note: 'The Private Eye’s best disguise. Looks very trustworthy. More of a team player, more precise.' },
  { id: 'tophat', name: 'Top Hat', price: 40, boost: { savesSpades: 2, lovesZero: 1 }, note: 'Sparrow Man’s evening wear. Very distinguished. More patient, and a touch more daring.' },
  { id: 'calculator', name: 'Pocket Calculator', price: 60, boost: { avoidsExtras: 2, bidsBig: 2 }, note: 'Nick’s pocket calculator. He adds everything up twice, like a list. More precise, bolder.' },
  { id: 'phone', name: 'Smartphone', price: 60, boost: { leadsStrong: 2, savesSpades: 2 }, note: 'The Luchador checks on his fans between turns. More confident, more patient.' },
  { id: 'carrot', name: 'Crunchy Carrot', price: 80, boost: { savesSpades: 3, wontSteal: 2 }, note: 'Little Kay’s favourite snack to nibble while waiting — more patient, more of a team player.' },
  { id: 'newspaper', name: 'Rolled Newspaper', price: 80, boost: { lovesZero: 3, leadsStrong: 2 }, note: 'Milo’s favourite thing to nap on. Swats the table on the big plays. Goes zero more, leads with confidence.' },
  { id: 'shades', name: 'Sneaky Sunglasses', price: 150, boost: {}, once: true, note: 'Put them on and nobody notices: for one deal, play any card you like — off-suit, or a spade before spades are open.' },
  { id: 'clover', name: 'Lucky Clover', price: 200, boost: {}, once: true, lucky: true, note: 'Use one before you promise: the cards are reshuffled and you’re dealt a stronger hand. Good for one deal.' },
  { id: 'mirror', name: 'Cheater’s Mirror', price: 1000, boost: {}, once: true, note: 'Ms. Cheryl’s compact mirror — she’s seen it all already: one look at everyone’s cards, one time. It’s used up when you peek.' },
];

export const itemById = (id: string | null | undefined): ItemDef | null =>
  (id && ITEMS.find((i) => i.id === id)) || null;

/** Each partner's signature item — half price at Best Friend chemistry. */
export const SIGNATURE_ITEM: Record<string, string> = {
  oldman: 'cake',
  luchador: 'phone',
  sparrowman: 'tophat',
  privateeye: 'stache',
  milo: 'newspaper',
  becky: 'specs',
  nick: 'calculator',
  kay: 'carrot',
  cheryl: 'mirror',
};

/** Items replaced over time: old id -> new id. Saves are moved over on load.
 *  ('glasses' was Grandma's Glasses, long since the cake — so the new
 *  glasses are 'specs'.) Dec 2026 refresh: the six below. */
export const LEGACY_ITEM_IDS: Record<string, string> = {
  glasses: 'cake',
  nose: 'specs',
  lemonade: 'tophat',
  notebook: 'calculator',
  chicken: 'phone',
  tongs: 'carrot',
  sunhat: 'newspaper',
};
export const currentItemId = (id: string): string => LEGACY_ITEM_IDS[id] ?? id;

/** Price actually charged: a partner's signature item is half price once
 *  your chemistry with them reaches Best Friend (80). */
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
  if (p.short) return p.short;
  const parts = p.name.split(' ');
  return parts[parts.length - 1];
};
