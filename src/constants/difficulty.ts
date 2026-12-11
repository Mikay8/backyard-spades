// Difficulty — how well the two opponents play, and what a win pays.
// Your rank sets the minimum level (it rises as you rank up); in Settings you
// can choose to play harder than that for more Coins, never easier.

export type Difficulty = 'easy' | 'normal' | 'hard' | 'expert';

export interface DifficultyDef {
  id: Difficulty;
  name: string;
  /** Coins for winning a game at this level (losing always pays LOSS_COINS). */
  winCoins: number;
  /** XP for winning / losing a game at this level. */
  winXp: number;
  lossXp: number;
  /** Rank at which this becomes the minimum level. */
  fromRank: number;
  /** One line on how the opponents play. */
  blurb: string;
}

export const DIFFICULTIES: DifficultyDef[] = [
  { id: 'easy', name: 'Easy', winCoins: 20, winXp: 75, lossXp: 20, fromRank: 1, blurb: 'They misjudge promises and waste their big cards.' },
  { id: 'normal', name: 'Normal', winCoins: 30, winXp: 100, lossXp: 25, fromRank: 5, blurb: 'Solid play: they win cheaply and cover each other.' },
  { id: 'hard', name: 'Hard', winCoins: 45, winXp: 125, lossXp: 30, fromRank: 10, blurb: 'They count cards, lead winners and play second-hand low. Now and then one bends a rule: catch them with Call it! Your cards are not locked either.' },
  { id: 'expert', name: 'Expert', winCoins: 60, winXp: 150, lossXp: 40, fromRank: 15, blurb: 'Hard, plus they hunt your go-zero, feed you extras and bluff more often. Watch every off-suit card. Your cards are not locked either: bluff if you dare.' },
];

const ORDER: Difficulty[] = DIFFICULTIES.map((d) => d.id);

export const difficultyDef = (id: Difficulty): DifficultyDef => DIFFICULTIES.find((d) => d.id === id) ?? DIFFICULTIES[0];

/** Lowest level your rank allows. Easy 1–4, Normal 5–9, Hard 10–14, Expert 15+. */
export const minDifficultyForRank = (rank: number): Difficulty =>
  [...DIFFICULTIES].reverse().find((d) => rank >= d.fromRank)?.id ?? 'easy';

/** The level you actually play: your choice, but never below your rank's minimum. */
export const effectiveDifficulty = (chosen: Difficulty, rank: number): Difficulty => {
  const floor = minDifficultyForRank(rank);
  return ORDER.indexOf(chosen) >= ORDER.indexOf(floor) ? chosen : floor;
};

export const isBelow = (a: Difficulty, b: Difficulty): boolean => ORDER.indexOf(a) < ORDER.indexOf(b);

/** Base chance the other side catches one of your lies, by rank band.
 *  New liars get caught about half the time; the risk drops every two
 *  ranks, reaching the veteran rates (Hard 20%, Expert 30%) at rank
 *  13, before the Expert floor at rank 15 ends regular Hard play.
 *  The Private Eye shifts it 10 points either way and Sneaky
 *  Sunglasses halve it (see playerCatchChance). */
export const catchChanceForRank = (rank: number, difficulty: Difficulty): number => {
  if (difficulty !== 'hard' && difficulty !== 'expert') return 0;
  const hard = rank <= 2 ? 0.5 : rank <= 4 ? 0.45 : rank <= 6 ? 0.4 : rank <= 8 ? 0.35 : rank <= 10 ? 0.3 : rank <= 12 ? 0.25 : 0.2;
  return difficulty === 'expert' ? hard + 0.1 : hard;
};
