// Partner chemistry — how well you and a partner play together, and the
// record you build up game after game. Chemistry grows by playing: losing
// together still builds it, so nobody abandons a partner after a bad
// night. The one way it falls is getting caught cheating (the Private
// Eye's Tell): a caught lie costs one heart with everyone at the table
// who saw it. Perks are teamwork and communication, never raw card skill, so
// pricier partners stay the better players ("you get what you pay for")
// while loyalty buys teamwork.

import type { Difficulty } from './difficulty';
import type { DealResult } from '../engine/game';

export interface ChemistryLevel {
  /** Points needed to reach this level. */
  at: number;
  name: string;
  /** What reaching it unlocks, in plain words. */
  unlock: string;
}

export const CHEMISTRY_LEVELS: ChemistryLevel[] = [
  { at: 0, name: 'New at the table', unlock: 'Play games together to build chemistry.' },
  {
    at: 20,
    name: 'Getting Along',
    unlock: 'Learns your signals and leads your strong suits. Personal table-talk lines.',
  },
  {
    at: 50,
    name: 'In Sync',
    unlock: 'Covers your go-zero, stops stealing your card, and you see their promise from Rank 3.',
  },
  {
    at: 80,
    name: 'Best Friend',
    unlock: '+5 Coins per win together, a heart frame, and their signature item at half price.',
  },
];

export const CHEMISTRY_MAX = 100;
/** One heart on the five-heart display. */
export const HEART_POINTS = 20;

/** Who loses a heart when the Private Eye catches the player lying: the
 *  partner, plus every crew opponent at the table the player has any
 *  chemistry with. Neighbours have no chemistry record and are unaffected.
 *  Each loses one heart (HEART_POINTS, floored at zero). */
export const heartLossTargets = (
  partnerStats: Record<string, { chemistry: number }>,
  partnerId: string,
  opponents: readonly string[],
): string[] =>
  [partnerId, ...opponents].filter(
    (id, i, arr) => arr.indexOf(id) === i && (partnerStats[id]?.chemistry ?? 0) > 0,
  );

/** Chemistry after losing one heart (never below zero). */
export const loseHeart = (points: number): number => Math.max(0, points - HEART_POINTS);

export interface HeartLoss {
  id: string;
  from: number;
  to: number;
}

/** Apply one caught lie's heart loss: one heart off the partner and every
 *  crew member at the table with chemistry to lose. Pure: returns the next
 *  records plus who lost what, for the callout and the result screen. */
export const applyCaughtLieHeartLoss = (
  partnerStats: Record<string, PartnerStatsRecord>,
  partnerId: string,
  opponents: readonly string[],
): { partnerStats: Record<string, PartnerStatsRecord>; losses: HeartLoss[] } => {
  const losses: HeartLoss[] = [];
  const next = { ...partnerStats };
  for (const id of heartLossTargets(partnerStats, partnerId, opponents)) {
    const from = partnerStats[id].chemistry;
    const to = loseHeart(from);
    next[id] = { ...partnerStats[id], chemistry: to };
    losses.push({ id, from, to });
  }
  return { partnerStats: next, losses };
};
/** Most chemistry one game can earn, so Quick games can't farm a partner. */
export const CHEMISTRY_GAME_CAP = 10;

/** Level index 0–3 for a points total. */
export const chemistryLevel = (points: number): number => {
  let lvl = 0;
  CHEMISTRY_LEVELS.forEach((l, i) => {
    if (points >= l.at) lvl = i;
  });
  return lvl;
};

export const chemistryLevelName = (points: number): string => CHEMISTRY_LEVELS[chemistryLevel(points)].name;

/** Next level to reach, or null at the top. */
export const nextChemistryLevel = (points: number): ChemistryLevel | null =>
  CHEMISTRY_LEVELS.find((l) => points < l.at) ?? null;

/** Everything remembered about playing with one partner. */
export interface PartnerStatsRecord {
  games: number;
  wins: number;
  chemistry: number;
  deals: number;
  /** Deals where your team made its promise. */
  promisesMade: number;
  /** Partner go-zero deals: made (won none) and busted (won one or more). */
  partnerZerosMade: number;
  partnerZerosBusted: number;
  /** Times your partner covered your go-zero. */
  yourZerosSaved: number;
  /** Times you covered your partner's go-zero. */
  partnerZerosSaved: number;
  /** Partner big saves (topped a King/Ace, or cut a Queen-or-better). */
  bigSaves: number;
  /** Rounds your partner took that you already had covered. */
  steals: number;
  /** Biggest winning margin together. */
  bestMargin: number;
  /** Wins in a row together right now. */
  winStreak: number;
  /** Local day (YYYY-MM-DD) you last finished a game together. */
  lastDayISO: string | null;
  /** Days in a row you have played with this partner. */
  dayStreak: number;
  /** Local day the 3-day loyalty bonus was last paid. */
  loyaltyDayISO: string | null;
}

export const EMPTY_PARTNER_STATS: PartnerStatsRecord = {
  games: 0,
  wins: 0,
  chemistry: 0,
  deals: 0,
  promisesMade: 0,
  partnerZerosMade: 0,
  partnerZerosBusted: 0,
  yourZerosSaved: 0,
  partnerZerosSaved: 0,
  bigSaves: 0,
  steals: 0,
  bestMargin: 0,
  winStreak: 0,
  lastDayISO: null,
  dayStreak: 0,
  loyaltyDayISO: null,
};

/** Seed a record from the old gamesWithPartner tally (save migration). */
export const seedPartnerStats = (played: number, won: number): PartnerStatsRecord => ({
  ...EMPTY_PARTNER_STATS,
  games: played,
  wins: won,
});

export interface ChemistryGainLine {
  label: string;
  points: number;
}

export interface ChemistryGain {
  /** Points earned, after the per-game cap. */
  total: number;
  lines: ChemistryGainLine[];
  /** True when the raw lines added up past the cap. */
  capped: boolean;
}

const DIFFICULTY_BONUS: Record<Difficulty, number> = { easy: 0, normal: 1, hard: 2, expert: 3 };

/** Did your side trail by 100+ at any deal end before winning? */
export const wasComeback = (deals: DealResult[]): boolean => {
  let us = 0;
  let them = 0;
  for (const d of deals) {
    us += d.usPoints;
    them += d.themPoints;
    if (them - us >= 100) return true;
  }
  return false;
};

/** Round moments counted live during play (PartnerGameStats counters). */
export interface ChemistryEventCounts {
  /** Partner big saves. */
  bigSaves: number;
  /** Partner saved your go-zero. */
  zeroSaves: number;
  /** You covered the partner's go-zero. */
  zeroCovered: number;
  /** Rounds the partner took that you had covered. */
  steals: number;
}

export const EMPTY_CHEMISTRY_EVENTS: ChemistryEventCounts = {
  bigSaves: 0,
  zeroSaves: 0,
  zeroCovered: 0,
  steals: 0,
};

export interface ChemistryGameInput {
  won: boolean;
  difficulty: Difficulty;
  deals: DealResult[];
  events: ChemistryEventCounts;
  /** Final margin (your score minus theirs). */
  margin: number;
  /** The 3-days-in-a-row loyalty bonus applies to this game. */
  loyalty: boolean;
  partnerName: string;
}

/** Chemistry earned by one finished game, line by line. */
export const computeChemistryGain = (g: ChemistryGameInput): ChemistryGain => {
  const lines: ChemistryGainLine[] = [];
  const add = (label: string, points: number) => {
    if (points > 0) lines.push({ label, points });
  };
  add('Finished the game together', 2);
  if (g.won) {
    add('Won the game', 3);
    add('Harder game, bigger win', DIFFICULTY_BONUS[g.difficulty]);
  }
  const promises = g.deals.filter((d) => d.usWon >= d.usPromise).length;
  add(promises === 1 ? 'Team made its promise (1 deal)' : `Team made its promise (${promises} deals)`, promises);
  add(`${g.partnerName} saved your go-zero`, g.events.zeroSaves * 2);
  add(`You saved ${g.partnerName}’s go-zero`, g.events.zeroCovered * 2);
  add(`${g.partnerName}’s big saves`, Math.min(3, g.events.bigSaves));
  if (g.won && g.margin <= 30) add('Close win — won it together', 2);
  if (g.won && wasComeback(g.deals)) add('Comeback win from 100+ down', 3);
  if (g.loyalty) add('Three days in a row together', 2);
  const raw = lines.reduce((s, l) => s + l.points, 0);
  return { total: Math.min(CHEMISTRY_GAME_CAP, raw), lines, capped: raw > CHEMISTRY_GAME_CAP };
};

/** Fold one finished game into a partner's record (chemistry applied too). */
export const applyGameToStats = (
  prev: PartnerStatsRecord,
  g: ChemistryGameInput,
  gain: ChemistryGain,
): PartnerStatsRecord => {
  const zeros = g.deals.filter((d) => d.partnerPromise === 0);
  return {
    ...prev,
    games: prev.games + 1,
    wins: prev.wins + (g.won ? 1 : 0),
    chemistry: Math.min(CHEMISTRY_MAX, prev.chemistry + gain.total),
    deals: prev.deals + g.deals.length,
    promisesMade: prev.promisesMade + g.deals.filter((d) => d.usWon >= d.usPromise).length,
    partnerZerosMade: prev.partnerZerosMade + zeros.filter((d) => d.partnerWon === 0).length,
    partnerZerosBusted: prev.partnerZerosBusted + zeros.filter((d) => d.partnerWon > 0).length,
    yourZerosSaved: prev.yourZerosSaved + g.events.zeroSaves,
    partnerZerosSaved: prev.partnerZerosSaved + g.events.zeroCovered,
    bigSaves: prev.bigSaves + g.events.bigSaves,
    steals: prev.steals + g.events.steals,
    bestMargin: g.won ? Math.max(prev.bestMargin, g.margin) : prev.bestMargin,
    winStreak: g.won ? prev.winStreak + 1 : 0,
  };
};

/** Local day key (YYYY-MM-DD) for loyalty streaks. */
export const dayKey = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Update the day streak for a finished game; says whether the loyalty
 *  bonus (3 days in a row, once per day) is due. */
export const applyDayStreak = (
  prev: PartnerStatsRecord,
  today: string,
): { stats: PartnerStatsRecord; loyalty: boolean } => {
  if (prev.lastDayISO === today) return { stats: prev, loyalty: false };
  const yesterday = dayKey(new Date(new Date(`${today}T12:00:00`).getTime() - 86_400_000));
  const dayStreak = prev.lastDayISO === yesterday ? prev.dayStreak + 1 : 1;
  const loyalty = dayStreak >= 3 && prev.loyaltyDayISO !== today;
  return {
    stats: { ...prev, lastDayISO: today, dayStreak, loyaltyDayISO: loyalty ? today : prev.loyaltyDayISO },
    loyalty,
  };
};
