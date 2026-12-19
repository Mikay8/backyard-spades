import { difficultyDef, type Difficulty } from './difficulty';
// Partners, rank, Coins — brief §§9–10. Stat totals rise with unlock rank:
// 17 for the early crew up to 23 for Ms. Cheryl; the Monster is all 5s.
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
  /** Name for seat tags and status lines, where the full name is long ("Luchador"). Default: the last word of the name. */
  short?: string;
  role: string;
  quirk: string;
  /** Short lore shown in the backstory box on the partner page. Alludes to the neighborhood mystery without spelling it out. */
  backstory: string;
  /** One line from the backstory that points at the neighborhood mystery
   *  (the laboratory). The Crew screen counts them as clues found. */
  clue: string;
  /** Inherent special skill, shown in the skill box on the partner page. Lower ranks have none. */
  specialSkill?: { name: string; text: string; short: string };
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
  /** Legacy tier, kept for saves/tests. Partners play at the table's level. */
  skill: Difficulty;
}

export const PARTNERS: PartnerDef[] = [
  {
    id: 'milo',
    name: 'Milo',
    role: 'Plays Spades Early',
    quirk: 'Pounces on the spades the second they hit the table.',
    backstory: 'Milo is a street cat who wanders the whole neighborhood. The mice fear him. The birds fear him. He naps wherever he wants, and lately he spends his nights watching the old laboratory at the end of the street.',
    clue: 'He watches the old laboratory at night',
    goodWith: 'Good with you if you want spades out early and the table opened up.',
    watchOut: 'Watch out: Milo burns spades you might have needed later.',
    stats: { bidsBig: 3, savesSpades: 1, wontSteal: 2, avoidsExtras: 4, lovesZero: 5, leadsStrong: 5 },
    unlockRank: 0,
    price: 0,
    portrait: 'milo',
    skill: 'normal',
    icon: 'i-sunhat',
  },
  {
    id: 'oldman',
    name: 'Old Man',
    short: 'Old Man',
    role: 'The Steady One',
    quirk: "Dozes off between turns, but never takes what's yours.",
    backstory: 'He has lived on this street for 50 years. It used to be quiet. Now it is too loud, especially since that strange laboratory showed up. He dozes off between turns, but he never misses a card.',
    clue: 'It got loud when the laboratory showed up',
    goodWith: "Good with you if you want a partner who always has your back — he covers your zero, even half asleep.",
    watchOut: "Watch out: he won't take a round off you, even when he should.",
    stats: { bidsBig: 4, savesSpades: 3, wontSteal: 5, avoidsExtras: 4, lovesZero: 1, leadsStrong: 3 },
    // Joins for free once you reach rank 2 (no purchase).
    unlockRank: 2,
    price: 0,
    portrait: 'oldman',
    skill: 'normal',
    icon: 'i-cake',
  },
  {
    id: 'becky',
    name: 'Becky & Bronco',
    short: 'Becky',
    role: 'The Careful One',
    quirk: 'Becky counts every card twice. Bronco growls at anyone who touches them.',
    backstory: 'Becky used to be a scientist at the laboratory down the street. She does not talk about why she left. Bronco appeared one day and never left her side. Nobody knows where Bronco came from. Bronco is not saying.',
    clue: 'She used to work at the laboratory',
    specialSkill: { name: 'Right on the Nose', text: 'Make your promise exactly, not one round more or less, and Bronco digs up 5 bonus points for your team. Becky counts twice; Bronco checks her work.', short: 'Make your promise exactly for 5 bonus points.' },
    goodWith: 'Good with you if you want a safe, steady game — she never wastes a spade, and Bronco guards the rest.',
    watchOut: 'Watch out: slow, safe, never flashy — and Bronco bites. No big swings.',
    stats: { bidsBig: 2, savesSpades: 4, wontSteal: 4, avoidsExtras: 5, lovesZero: 2, leadsStrong: 3 },
    unlockRank: 3,
    price: 25,
    portrait: 'becky',
    skill: 'normal',
    icon: 'i-lemonade',
  },
  {
    id: 'sparrowman',
    name: 'Sparrow Man',
    short: 'Sparrow',
    role: 'The Bold Cover',
    quirk: 'A retired hero, still on patrol. Swoops in to guard your win — and strikes first.',
    backstory: 'He used to be a superhero in a big city. He came to this neighborhood for a slower pace. Lately he has been noticing strange happenings after dark. Old habits die hard.',
    clue: 'Strange happenings after dark',
    specialSkill: { name: 'Second Wind', text: 'Once a game, when your team misses its promise, he catches you: the set penalty is cut in half, up to 20 points.', short: 'Once a game, he cuts your set penalty in half (up to 20 points).' },
    goodWith: 'Good with you if you promise big and want cover plus pressure.',
    watchOut: 'Watch out: his strong leads can cost you extras.',
    stats: { bidsBig: 4, savesSpades: 2, wontSteal: 5, avoidsExtras: 2, lovesZero: 3, leadsStrong: 4 },
    unlockRank: 4,
    price: 40,
    portrait: 'sparrowman',
    skill: 'normal',
    icon: 'i-tongs',
  },
  {
    id: 'privateeye',
    name: 'The Private Eye',
    short: 'Detective',
    role: 'Lies Low for Zero',
    quirk: 'Hat down, collar up. Wins nothing, sees everything.',
    backstory: 'Nobody knows when he showed up. Nobody knows where he lives. He is investigating somebody in the neighborhood. Nobody knows who, and nobody knows why.',
    clue: 'He is investigating someone on the street',
    specialSkill: { name: 'The Tell', text: 'Nobody bluffs past the Private Eye for long. On Hard and Expert, he catches opponents who cut or dump while holding the led suit, and proves it later if they play that suit. He watches you too: bluff while he is at the table and the other side catches you more often, unless he is your partner, when he mostly looks away. He cannot read The Monster.', short: 'Catches bluffs on Hard and Expert, and proves them later.' },
    goodWith: 'Good with you if you like huge swing games — he will go zero when he can.',
    watchOut: 'Watch out: terrible if you just want a safe win.',
    stats: { bidsBig: 3, savesSpades: 4, wontSteal: 2, avoidsExtras: 2, lovesZero: 5, leadsStrong: 4 },
    unlockRank: 5,
    price: 60,
    portrait: 'privateeye',
    skill: 'normal',
    icon: 'i-stache',
  },
  {
    id: 'nick',
    name: 'Nick',
    role: 'The Jolly One',
    quirk: 'Big laugh, white beard, keeps a list of who’s been naughty at the table. Checks it twice. Never says where he goes every December.',
    backstory: 'Nick is jolly, loves milk and cookies, and checks his list twice. Every December, he disappears. Nobody asks where he goes.',
    clue: 'He disappears every December',
    specialSkill: { name: 'The Gift', text: 'Once a game, Nick quietly takes one extra round off your team’s pile, so it never counts toward the extras penalty. He insists.', short: 'Once a game, he forgives one extra round.' },
    goodWith: 'Good with you if you play nice — he’s generous, patient, and somehow always knows what’s in your hand.',
    watchOut: 'Watch out: he plays it safe and almost never goes for zero. Too much of a team player to gamble.',
    // Patient, precise, generous; rarely daring.
    stats: { bidsBig: 2, savesSpades: 4, wontSteal: 5, avoidsExtras: 4, lovesZero: 2, leadsStrong: 3 },
    unlockRank: 8,
    price: 60,
    portrait: 'nick',
    skill: 'hard',
    icon: 'i-notebook',
  },
  {
    id: 'luchador',
    name: 'The Luchador',
    short: 'Luchador',
    role: 'Bold and Sure',
    quirk: "Plays every deal like it's a title match. Promises big — sometimes too big.",
    backstory: 'He has lived in the neighborhood about 20 years, with his family. He wrestles on weekends and swears Spades keeps his mind sharp for the ring. Every deal is a title match.',
    clue: 'He remembers the street before the laboratory',
    specialSkill: { name: 'Crowd Favorite', text: 'The crowd loves a title match. The first round he wins with a spade each deal scores 5 bonus points for your team.', short: 'His first spade win each deal scores 5 bonus points.' },
    goodWith: 'Good with you if your hand is strong — he leads strong and plays bold.',
    watchOut: 'Watch out: he promises 4 on a 3 hand, and sometimes takes a round you had covered.',
    stats: { bidsBig: 4, savesSpades: 3, wontSteal: 3, avoidsExtras: 3, lovesZero: 3, leadsStrong: 4 },
    unlockRank: 10,
    price: 120,
    portrait: 'luchador',
    skill: 'hard',
    icon: 'i-notebook',
  },
  {
    id: 'kay',
    name: 'Little Kay',
    short: 'Kay',
    role: 'The Big Swing',
    quirk: "All in, every time. She's five, and she means it.",
    backstory: 'Kay is five, and she has been playing cards since she was two. She might be a genius. She has the worst luck in the neighborhood: her good cards keep wandering off. Somehow, that is exactly what she wants. Lately she says there is a monster under her bed.',
    clue: 'She says there is a monster under her bed',
    specialSkill: { name: 'Bad Luck', text: 'Little Kay has terrible luck: her good cards keep wandering off. When her hand is close to a go-zero hand, the card that would spoil it ends up across the table, and a low card comes back. Perfect for going zero. She also cheats: once a deal she may cut in while holding the led suit to steal a round, or to cover your go-zero. If the other side catches her, the card comes back and your team loses 10 points.', short: 'Her good cards wander off. She also cheats, and sometimes gets caught.' },
    goodWith: 'Good with you if you like high-risk games: when her bad luck strikes, she goes zero and you promise big to cover the team.',
    watchOut: 'Watch out: the most stubborn partner. When she is not going zero, she promises big and means it.',
    stats: { bidsBig: 4, savesSpades: 3, wontSteal: 4, avoidsExtras: 2, lovesZero: 5, leadsStrong: 2 },
    unlockRank: 15,
    price: 120,
    portrait: 'kay',
    skill: 'hard',
    icon: 'i-chicken',
  },
  {
    id: 'cheryl',
    name: 'Ms. Cheryl',
    short: 'Cheryl',
    role: 'The Old Pro',
    quirk: "Has seen every hand there is. Wasn't impressed by any of them. Plays the perfect card anyway.",
    backstory: 'Ms. Cheryl has lived here as long as Old Man. She is unimpressed by everyone, and she does not care for all these new people moving in. Somebody keeps making loud noises in the street at night, and she would like it to stop.',
    clue: 'Somebody makes loud noises in the street at night',
    specialSkill: { name: "Old Pro's Poise", text: 'Nothing rattles Ms. Cheryl. Once a game, when your team misses its promise, she steadies the table: the set penalty drops by 30 points. Once a game, the Old Pro also bends a rule: she cuts in while holding the led suit to steal a round, or to cover your go-zero. She almost never gets caught.', short: 'Once a game she softens a set by 30 points, and bends one rule.' },
    goodWith: 'Good with you if you want a top partner at the table — she reads the whole game, and sighs about it.',
    watchOut: "Watch out: she's pricey, loves going zero, and won't ever tell you 'good job.'",
    stats: { bidsBig: 3, savesSpades: 3, wontSteal: 4, avoidsExtras: 3, lovesZero: 5, leadsStrong: 2 },
    unlockRank: 20,
    price: 200,
    portrait: 'cheryl',
    skill: 'expert',
    icon: 'i-clover',
  },
  {
    id: 'monster',
    name: 'The Monster',
    short: 'Monster',
    role: 'Maxed Out',
    quirk: 'Nobody knows where it came from. It never misses, and it never stops grinning.',
    backstory: 'It escaped from a secret facility. Nobody knows how it was made, or where it came from. All anyone knows is that it cannot be beaten. It grins, and it waits at Rank 50.',
    clue: 'It escaped from a secret facility',
    specialSkill: { name: 'Uncatchable', text: 'Once a deal, it breaks the rules: it plays a spade to take a round even while holding the suit that was led, and it will do it to cover your go-zero. Nobody catches it. Not even the Private Eye. And the neighbours are unnerved: one of them promises a round less than they meant to.', short: 'Once a deal it breaks the rules, and one neighbour promises less.' },
    goodWith: 'Good with you if you want everything at once — every style maxed, every card perfect.',
    watchOut: 'Watch out: it only answers to Rank 50, and it costs 1000 Coins. Items can’t make it any stronger.',
    // Every style at its maximum.
    stats: { bidsBig: 5, savesSpades: 5, wontSteal: 5, avoidsExtras: 5, lovesZero: 5, leadsStrong: 5 },
    unlockRank: 50,
    price: 1000,
    portrait: 'monster',
    skill: 'expert',
    icon: 'i-clover',
  },
];

/** How well a partner plays the cards, in plain words for the screens. */
export const playingLevelLabel = (p: PartnerDef): string =>
  p.skill === 'expert' ? 'Expert' : p.skill === 'hard' ? 'Hard' : 'Normal';

/** Free partners join by themselves once your rank reaches theirs (Old Man at 2). */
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
 *  (dad -> carol -> hazel, dre -> mikayla -> clover), and the Dec 8 people
 *  cast a third (-> nick, -> privateeye), so currentPartnerId resolves to a fixed point.
 *  ('sandra' here is the old Mom partner; Neighbour Sandra is a different
 *  cast id that castById finds directly, before this table.) */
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
  // People cast (Dec 8): everyone but Milo, slot for slot (the rank-3
  // and rank-10 people then swapped places; Becky & Bronco hold rank 3).
  biscuit: 'oldman',
  rocco: 'becky',
  pip: 'sparrowman',
  clover: 'privateeye',
  inkwell: 'luchador',
  hazel: 'nick',
  gertie: 'kay',
  hoot: 'cheryl',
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

export const MAX_RANK = 50;

/** XP at the start of a rank (rank 1 → 0, rank 20 → 10450, rank 50 →
 *  63700). Ranks clamp to 1–50 (raised from 20 for the Monster, Dec 8 2026). Used by the dev-only rank chooser. */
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
  { rank: 2, label: 'Old Man joins the crew (free)' },
  { rank: 3, label: 'Becky & Bronco are ready to buy (25 Coins)' },
  { rank: 4, label: 'Sparrow Man is ready to buy (40 Coins)' },
  { rank: 5, label: 'The Private Eye is ready to buy (60 Coins) + See the promise' },
  { rank: 8, label: 'Nick is ready to buy (60 Coins)' },
  { rank: 10, label: 'The Luchador is ready to buy (120 Coins) + Favourite partner + partner review' },
  { rank: 15, label: 'Little Kay is ready to buy (120 Coins) + Table themes' },
  { rank: 20, label: 'Ms. Cheryl is ready to buy (200 Coins)' },
  { rank: 50, label: 'The Monster is ready to buy (1000 Coins)' },
];

export const nextUnlockAfter = (rank: number): PartnerDef | null =>
  PARTNERS.filter((p) => p.unlockRank > rank).sort((a, b) => a.unlockRank - b.unlockRank)[0] ?? null;

/** Card header colour per partner — design canvas. */
export const PARTNER_ACCENT: Record<string, string> = {
  oldman: '#28857a',
  privateeye: '#8a3b3b',
  luchador: '#2f6f8a',
  sparrowman: '#6a7a2f',
  milo: '#d9631e',
  becky: '#3b5b8c',
  nick: '#225c3e',
  kay: '#d6a23a',
  cheryl: '#634a92',
  monster: '#3a2a4a',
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
