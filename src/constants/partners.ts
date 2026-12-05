import { difficultyDef, type Difficulty } from './difficulty';
// Partners, rank, Coins — brief §§9–10 (exact). Every partner totals 18.
export type StatKey =
  | 'bidsBig'
  | 'savesSpades'
  | 'wontSteal'
  | 'avoidsExtras'
  | 'lovesZero'
  | 'leadsStrong';

/** Personality styles — the stat bars, in words a non-player gets. More dots = more of that style. */
export const STAT_LABELS: Record<StatKey, string> = {
  bidsBig: 'Bold',
  savesSpades: 'Patient',
  wontSteal: 'Team Player',
  avoidsExtras: 'Precise',
  lovesZero: 'Daredevil',
  leadsStrong: 'Confident',
};

/** One-line plain-language meaning of each style (How to Play). */
export const STAT_BLURBS: Record<StatKey, string> = {
  bidsBig: 'Promises big — aims for lots of rounds.',
  savesSpades: 'Waits — keeps spades back for when they matter.',
  wontSteal: 'Shares the win — leaves a round you already won alone.',
  avoidsExtras: 'Stops on time — no extra rounds past the promise.',
  lovesZero: 'Promises to win no rounds at all. Win none: +100 points. Win even one: −100.',
  leadsStrong: 'Starts strong — opens a round with a big card.',
};

export const STAT_ORDER: StatKey[] = [
  'bidsBig',
  'savesSpades',
  'wontSteal',
  'avoidsExtras',
  'lovesZero',
  'leadsStrong',
];

export type Stats = Record<StatKey, number>;

export interface PartnerDef {
  id: string;
  name: string;
  role: string;
  quirk: string;
  goodWith: string;
  watchOut: string;
  stats: Stats;
  /** Rank needed before this partner can be bought. 0 = free starter. */
  unlockRank: number;
  /** Coins to buy once the rank is reached. 0 = free. */
  price: number;
  /** Portrait stem in src/assets/portraits (<stem>-<mood>.png). */
  portrait: string;
  /** Quirk icon file stem (i- prefix). */
  icon: string;
  /** How well they play the cards. Pricier partners play better. */
  skill: Difficulty;
}

export const PARTNERS: PartnerDef[] = [
  {
    id: 'milo',
    name: 'Milo',
    role: 'Plays Spades Early',
    quirk: 'Pounces on the spades the second they hit the table.',
    goodWith: 'Good with you if you want spades out early and the table opened up.',
    watchOut: 'Watch out: Milo burns spades you might have needed later.',
    stats: { bidsBig: 3, savesSpades: 1, wontSteal: 2, avoidsExtras: 3, lovesZero: 3, leadsStrong: 5 },
    unlockRank: 0,
    price: 0,
    portrait: 'milo',
    skill: 'normal',
    icon: 'i-sunhat',
  },
  {
    id: 'biscuit',
    name: 'Biscuit',
    role: 'The Steady One',
    quirk: "Sits by your chair and never takes what's yours.",
    goodWith: "Good with you if you want a partner who always has your back — he covers your zero like it's his own dinner.",
    watchOut: "Watch out: he won't take a round off you, even when he should.",
    stats: { bidsBig: 2, savesSpades: 3, wontSteal: 5, avoidsExtras: 5, lovesZero: 1, leadsStrong: 2 },
    // Joins for free once you reach rank 2 (no purchase).
    unlockRank: 2,
    price: 0,
    portrait: 'biscuit',
    skill: 'normal',
    icon: 'i-cake',
  },
  {
    id: 'rocco',
    name: 'Rocco',
    role: 'Bold and Sure',
    quirk: 'Crows before the sun is up. Promises big — sometimes too big.',
    goodWith: 'Good with you if your hand is strong — he leads strong and plays bold.',
    watchOut: 'Watch out: he promises 4 on a 3 hand, and sometimes takes a round you had covered.',
    stats: { bidsBig: 4, savesSpades: 3, wontSteal: 2, avoidsExtras: 2, lovesZero: 2, leadsStrong: 4 },
    unlockRank: 3,
    price: 25,
    portrait: 'rocco',
    skill: 'hard',
    icon: 'i-notebook',
  },
  {
    id: 'pip',
    name: 'Pip',
    role: 'The Bold Cover',
    quirk: 'Curls up around your win so nobody takes it — and pokes first.',
    goodWith: 'Good with you if you promise big and want cover plus pressure.',
    watchOut: 'Watch out: her strong leads can cost you extras.',
    stats: { bidsBig: 3, savesSpades: 2, wontSteal: 5, avoidsExtras: 3, lovesZero: 3, leadsStrong: 4 },
    unlockRank: 5,
    price: 60,
    portrait: 'pip',
    skill: 'normal',
    icon: 'i-tongs',
  },
  {
    id: 'clover',
    name: 'Clover',
    role: 'The Bunny Who Goes Zero',
    quirk: 'Freezes stock-still and wants nothing. A zero suits her fine.',
    goodWith: 'Good with you if you like huge swing games — she will go zero when she can.',
    watchOut: 'Watch out: terrible if you just want a safe win.',
    stats: { bidsBig: 3, savesSpades: 5, wontSteal: 2, avoidsExtras: 2, lovesZero: 5, leadsStrong: 2 },
    unlockRank: 8,
    price: 60,
    portrait: 'clover',
    skill: 'normal',
    icon: 'i-stache',
  },
  {
    id: 'inkwell',
    name: 'Inkwell',
    role: 'The Calculator',
    quirk: 'Tilts her head and counts every card. Twice.',
    goodWith: 'Good with you if you want a safe, steady game — she never wastes a spade.',
    watchOut: 'Watch out: slow, safe, never flashy — no big swings.',
    stats: { bidsBig: 3, savesSpades: 5, wontSteal: 3, avoidsExtras: 4, lovesZero: 1, leadsStrong: 2 },
    unlockRank: 10,
    price: 120,
    portrait: 'inkwell',
    skill: 'hard',
    icon: 'i-lemonade',
  },
  {
    id: 'hazel',
    name: 'Hazel',
    role: 'Hates Extras',
    quirk: 'Counts every extra like a nut put by for winter.',
    goodWith: 'Good with you when the game is tight and extras would cost you.',
    watchOut: 'Watch out: big wins are rare with her — she wins by a little.',
    stats: { bidsBig: 3, savesSpades: 3, wontSteal: 4, avoidsExtras: 5, lovesZero: 4, leadsStrong: 2 },
    unlockRank: 12,
    price: 120,
    portrait: 'hazel',
    skill: 'hard',
    icon: 'i-clover',
  },
  {
    id: 'gertie',
    name: 'Gertie',
    role: 'The Big Swing',
    quirk: "Huge wins or big misses. The fence doesn't care.",
    goodWith: 'Good with you if you like high-risk games.',
    watchOut: 'Watch out: the most stubborn partner — she promises big and means it.',
    stats: { bidsBig: 4, savesSpades: 3, wontSteal: 3, avoidsExtras: 2, lovesZero: 5, leadsStrong: 2 },
    unlockRank: 15,
    price: 120,
    portrait: 'gertie',
    skill: 'hard',
    icon: 'i-chicken',
  },
  {
    id: 'hoot',
    name: 'Hoot',
    role: 'The Old Pro',
    quirk: 'Has watched this backyard for thirty summers. Plays the perfect card.',
    goodWith: 'Good with you if you want the best partner at the table — he reads the whole game.',
    watchOut: 'Watch out: he costs the most, and loves going zero.',
    stats: { bidsBig: 3, savesSpades: 1, wontSteal: 4, avoidsExtras: 4, lovesZero: 5, leadsStrong: 5 },
    unlockRank: 20,
    price: 200,
    portrait: 'hoot',
    skill: 'expert',
    icon: 'i-clover',
  },
];

/** Free partners join by themselves once your rank reaches theirs (Biscuit at 2). */
export const freePartnersAtRank = (rank: number): string[] =>
  PARTNERS.filter((p) => p.price === 0 && p.unlockRank <= rank).map((p) => p.id);

/** Owned partners after adding the free partners your rank has reached.
 *  Partners you already own stay owned even if your rank drops (buying
 *  checks rank at purchase time; the Dec 2026 XP curve change re-ranks
 *  existing saves, and nobody loses a partner they paid for). */
export const ownedWithFreeAtRank = (owned: string[], rank: number): string[] =>
  Array.from(new Set([...freePartnersAtRank(rank), ...owned]));

/** Partners renamed in the new cast (Dec 2026): old id -> new id. Saved
 *  profiles are moved over on load, so nobody loses a partner or history.
 *  The Dec 3 half-animals swap adds a second hop for some saves
 *  (dad -> carol -> hazel, dre -> mikayla -> clover), so currentPartnerId resolves to a fixed point. */
export const LEGACY_PARTNER_IDS: Record<string, string> = {
  dre: 'mikayla',
  marcus: 'derek',
  theo: 'kendall',
  june: 'milo',
  mom: 'sandra',
  dad: 'carol',
  grantie: 'carol',
  bill: 'grandpa',
  grandma: 'biscuit',
  carol: 'hazel',
  mae: 'gertie',
  grandpa: 'hoot',
  // All-animals cast (Dec 3): the last four people.
  mikayla: 'clover',
  derek: 'rocco',
  kendall: 'pip',
  sandra: 'inkwell',
};
export const currentPartnerId = (id: string): string => {
  let current = id;
  while (LEGACY_PARTNER_IDS[current]) current = LEGACY_PARTNER_IDS[current];
  return current;
};

export const partnerById = (id: string): PartnerDef =>
  PARTNERS.find((p) => p.id === id) ?? PARTNERS[0];

export const statTotal = (p: PartnerDef): number =>
  STAT_ORDER.reduce((sum, k) => sum + p.stats[k], 0);


/** Rank + Coins. Rank curve (Dec 2026, Mikayla's "Steady" pick): the step
 *  from rank k to k+1 costs 100 + (k-1)*50 XP, so ranks slow down as you
 *  climb. XP awards scale with the difficulty actually played. */
export const STARTER_COINS = 25;
export const GO_ZERO_WIN_XP_BONUS = 50;
export const WIN_COINS = 20;
export const LOSS_COINS = 5;
export const GO_ZERO_WIN_COINS_BONUS = 10;

export const MAX_RANK = 20;

/** XP at the start of a rank (rank 1 → 0, rank 20 → 10450). Ranks clamp
 *  to 1–20. Used by the dev-only rank chooser. */
export const xpForRank = (rank: number): number => {
  const r = Math.min(MAX_RANK, Math.max(1, Math.floor(rank)));
  const n = r - 1;
  return n * 100 + 25 * n * (n - 1);
};

export const rankForXp = (xp: number): number => {
  const total = Math.max(0, xp);
  let rank = 1;
  while (rank < MAX_RANK && total >= xpForRank(rank + 1)) rank += 1;
  return rank;
};

/** XP earned inside the current rank. */
export const xpIntoRank = (xp: number): number => Math.max(0, xp) - xpForRank(rankForXp(xp));

/** XP still needed to reach the next rank (0 at the top rank). */
export const xpToNextRank = (xp: number): number => {
  const rank = rankForXp(xp);
  return rank >= MAX_RANK ? 0 : xpForRank(rank + 1) - Math.max(0, xp);
};

/** Progress through the current rank as a 0–100 percentage (100 at top rank). */
export const xpProgressPct = (xp: number): number => {
  const rank = rankForXp(xp);
  if (rank >= MAX_RANK) return 100;
  const span = xpForRank(rank + 1) - xpForRank(rank);
  return Math.min(100, Math.max(0, (xpIntoRank(xp) / span) * 100));
};

/** XP for one finished game at the difficulty actually played. */
export const xpForGame = (difficulty: Difficulty, won: boolean, goZeroBonus: boolean): number => {
  const def = difficultyDef(difficulty);
  return (won ? def.winXp : def.lossXp) + (goZeroBonus ? GO_ZERO_WIN_XP_BONUS : 0);
};

export interface RankAdvantage {
  rank: number;
  label: string;
}

export const RANK_ADVANTAGES: RankAdvantage[] = [
  { rank: 2, label: 'Biscuit joins the crew (free)' },
  { rank: 3, label: 'Rocco is ready to buy (25 Coins)' },
  { rank: 5, label: 'Pip is ready to buy (60 Coins) + See the promise' },
  { rank: 8, label: 'Clover is ready to buy (60 Coins)' },
  { rank: 10, label: 'Inkwell is ready to buy (120 Coins) + Favourite partner + partner review' },
  { rank: 12, label: 'Hazel is ready to buy (120 Coins)' },
  { rank: 15, label: 'Gertie is ready to buy (120 Coins) + Table themes' },
  { rank: 20, label: 'Hoot is ready to buy (200 Coins)' },
];

export const nextUnlockAfter = (rank: number): PartnerDef | null =>
  PARTNERS.filter((p) => p.unlockRank > rank).sort((a, b) => a.unlockRank - b.unlockRank)[0] ?? null;

/** Card header colour per partner — design canvas. */
export const PARTNER_ACCENT: Record<string, string> = {
  biscuit: '#28857a',
  clover: '#4a8a3a',
  rocco: '#2f6f8a',
  pip: '#e8903a',
  milo: '#d9631e',
  inkwell: '#2c9c8f',
  hazel: '#e3892f',
  gertie: '#eb6054',
  hoot: '#634a92',
};

/** Plain-language line for each style value 1..5 (partner detail screen). */
export const STAT_TEXT: Record<StatKey, string[]> = {
  bidsBig: ['promises a little', 'promises a little', 'promises about right', 'promises big', 'promises big'],
  savesSpades: ['plays spades early', 'plays spades early', 'uses spades when needed', 'holds spades back', 'holds spades back'],
  wontSteal: ['often takes your round', 'often takes your round', 'sometimes takes your round', 'rarely takes your round', 'never takes your round'],
  avoidsExtras: ['wins extra rounds freely', 'wins extra rounds freely', 'watches extra rounds a little', 'stops on time', 'stops on time'],
  lovesZero: ['never goes zero', 'rarely goes zero', 'sometimes goes zero', 'goes zero a lot', 'loves a zero — +100 if they win none, −100 if they win one'],
  leadsStrong: ['plays it safe', 'plays it safe', 'mixes it up', 'starts strong', 'starts strong'],
};

/** "Good with you if…" / "Watch out…" without the lead-in words (cards add them in bold). */
export const stripLead = (s: string): string =>
  s.replace(/^Good with you (if|when) /i, '').replace(/^Watch out:\s*/i, '').replace(/^./, (c) => c.toUpperCase());
