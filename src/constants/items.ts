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
  /** Wizard Hat: every stat goes to 5 while worn. */
  maxAll?: boolean;
}

// Cheapest first; this is also the order the Shed and Pick Items list them.
// One-use prices measured 2026-12-09 (600 games each, Normal stand-in +
// Old Man): Clover +7.0% wins, Sunglasses +4.5%, Mirror a full-information
// deal. Priced at roughly two, two-and-a-half, and seven Normal wins.
// Each signature item boosts its owner's two lowest stats: the item covers
// the skills that partner lacks (pinned by items.test.ts).
// Stats: bidsBig = Bold, savesSpades = Patient, wontSteal = Team Player,
// avoidsExtras = Precise, lovesZero = Daredevil, leadsStrong = Confident.
export const ITEMS: ItemDef[] = [
  { id: 'goggles', name: 'Lab Goggles', price: 20, boost: { lovesZero: 2, bidsBig: 1 }, note: 'From Becky’s scientist days at the laboratory. She sees every card clearly, and Bronco gets a tiny pair too. Goes zero more often, promises bolder.' },
  { id: 'headphones', name: 'Headphones', price: 30, boost: { lovesZero: 2, leadsStrong: 1 }, note: 'Old Man’s headphones. Finally, quiet: no laboratory hum, no street noise. Daring enough to go zero, and starts stronger.' },
  { id: 'magnifier', name: 'Magnifying Glass', price: 40, boost: { wontSteal: 2, avoidsExtras: 1 }, note: 'The Private Eye’s magnifying glass, for the investigation nobody can explain. More of a team player, more precise.' },
  { id: 'mask', name: 'Sparrow Mask', price: 40, boost: { savesSpades: 2, avoidsExtras: 1 }, note: 'Sparrow Man retired, but the sparrow mask still fits. Patrol mode: more patient, and stops on time.' },
  { id: 'shades', name: 'Sneaky Sunglasses', price: 50, boost: {}, once: true, note: 'The Private Eye’s spare disguise. On Hard and Expert your cards are not locked: play off-suit if you dare, but the other side may catch you (the card goes back, −10 points, and a lost heart with everyone at the table who has hearts with you). Put the sunglasses on and for one deal you are half as likely to be caught.' },
  { id: 'cookietin', name: 'Cookie Tin', price: 60, boost: { lovesZero: 2, bidsBig: 2 }, note: 'Nick’s cookie tin. He counts the cookies twice, like his list. Goes zero more, promises bolder.' },
  { id: 'belt', name: 'Championship Belt', price: 60, boost: { wontSteal: 2, avoidsExtras: 2 }, note: 'The Luchador’s championship belt, worn at the table. Every deal is a title match, and a champion protects his partner: rarely takes your round, stops on time.' },
  { id: 'clover', name: 'Lucky Clover', price: 75, boost: {}, once: true, lucky: true, note: 'Use one before you promise: the cards are reshuffled and you’re dealt a stronger hand. Good for one deal.' },
  { id: 'nightlight', name: 'Nightlight', price: 80, boost: { avoidsExtras: 3, leadsStrong: 2 }, note: 'Little Kay’s nightlight, for the monster under the bed. She sleeps sound, stops on time, and starts stronger.' },
  { id: 'mouse', name: 'Catnip Mouse', price: 80, boost: { savesSpades: 3, wontSteal: 2 }, note: 'Milo’s catnip mouse: one mouse he is allowed to keep. He holds his spades back and rarely takes your round.' },
  { id: 'mirror', name: 'Cheater’s Mirror', price: 200, boost: {}, once: true, note: 'Ms. Cheryl’s compact mirror. She uses it to check who is making noise in the street at night: one look at everyone’s cards, one time. It’s used up when you peek.' },
  { id: 'cloak', name: 'Shadow Cloak', price: 300, boost: {}, once: true, note: 'Nobody sees a thing. On Hard and Expert, put it on and for one deal your lies cannot be caught at all: no card back, no lost points, no lost hearts. The Monster would approve.' },
  { id: 'wizardhat', name: 'Wizard Hat', price: 1500, boost: {}, maxAll: true, note: 'Nobody knows where The Monster found a wizard hat. Whoever wears it plays like the Monster: every stat maxed out.' },
];

export const itemById = (id: string | null | undefined): ItemDef | null =>
  (id && ITEMS.find((i) => i.id === id)) || null;

/** Each partner's signature item — half price at Best Friend chemistry. */
export const SIGNATURE_ITEM: Record<string, string> = {
  oldman: 'headphones',
  luchador: 'belt',
  sparrowman: 'mask',
  privateeye: 'magnifier',
  milo: 'mouse',
  becky: 'goggles',
  nick: 'cookietin',
  kay: 'nightlight',
  cheryl: 'mirror',
  monster: 'wizardhat',
};

/** Items replaced over time: old id -> new id. Saves are moved over on load.
 *  ('glasses' was Grandma's Glasses, long since the cake — so the new
 *  glasses are 'specs'.) Dec 2026 refresh: the six below. */
export const LEGACY_ITEM_IDS: Record<string, string> = {
  glasses: 'headphones',
  nose: 'goggles',
  lemonade: 'mask',
  notebook: 'cookietin',
  chicken: 'belt',
  tongs: 'nightlight',
  sunhat: 'mouse',
  specs: 'goggles',
  cake: 'headphones',
  earplugs: 'headphones',
  collar: 'wizardhat',
  stache: 'magnifier',
  tophat: 'mask',
  calculator: 'cookietin',
  phone: 'belt',
  carrot: 'nightlight',
  newspaper: 'mouse',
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
  item?.maxAll
    ? 'All stats maxed'
    : boostList(item)
    .map(([k, n]) => `+${n} ${STAT_LABELS[k]}`)
    .join(sep);

export const boostedKeys = (_p: PartnerDef, item: ItemDef | null): StatKey[] => boostList(item).map(([k]) => k);

export const effectiveStats = (p: PartnerDef, item: ItemDef | null): Stats => {
  if (item?.maxAll) return { bidsBig: 5, savesSpades: 5, wontSteal: 5, avoidsExtras: 5, lovesZero: 5, leadsStrong: 5 };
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
