// Scoring — brief §8 (exact). P = team promise excluding go-zero players.
// W = rounds the team actually won. E = W - P when W > P.
import { extrasCostPer10, type ExtrasMode } from '../constants/houseRules';

export interface GoZero {
  attempted: boolean;
  won: number;
  /** Promised zero without seeing the cards: +200 / −200 instead of ±100. */
  blind?: boolean;
}

export interface DealScoreInput {
  teamPromise: number;
  teamWon: number;
  goZero: GoZero[];
  extrasBankBefore: number;
  /** House rule: what every 10 banked extras costs (default standard). */
  extrasMode?: ExtrasMode;
}

export interface DealScore {
  points: number;
  /** Promise points alone: +10 per promised round made, -10 missed. */
  promisePoints: number;
  /** +1 per extra round (0 when set). */
  extrasPoints: number;
  extrasThisDeal: number;
  extrasPenalty: number;
  extrasBankAfter: number;
  goZeroDelta: number;
  madePromise: boolean;
}

export const scoreDeal = (input: DealScoreInput): DealScore => {
  const { teamPromise, teamWon, goZero, extrasBankBefore } = input;
  const madePromise = teamWon >= teamPromise;
  const extrasThisDeal = teamWon > teamPromise ? teamWon - teamPromise : 0;
  const bankTotal = extrasBankBefore + extrasThisDeal;
  const penalties = Math.floor(bankTotal / 10);
  // The bank cycles the same under every house rule; only the cost changes.
  const extrasPenalty = penalties * extrasCostPer10(input.extrasMode ?? 'standard');
  const extrasBankAfter = bankTotal % 10;
  let goZeroDelta = 0;
  for (const gz of goZero) {
    if (!gz.attempted) continue;
    const stake = gz.blind ? 200 : 100;
    goZeroDelta += gz.won === 0 ? stake : -stake;
  }
  const base = madePromise ? teamPromise * 10 + extrasThisDeal : -teamPromise * 10;
  return {
    points: base - extrasPenalty + goZeroDelta,
    promisePoints: madePromise ? teamPromise * 10 : -teamPromise * 10,
    extrasPoints: madePromise ? extrasThisDeal : 0,
    extrasThisDeal,
    extrasPenalty,
    extrasBankAfter,
    goZeroDelta,
    madePromise,
  };
};

export interface GameScores {
  us: number;
  them: number;
}

/** Losing floor for a target: -200 for 500, -100 for 250. */
export const loseFloor = (target: number): number => -Math.round((target * 0.4) / 50) * 50;

/** First to `target` (500 classic, 250 quick) wins; falling to the floor
 *  loses. Both crossing the target in one deal: higher wins. */
export const gameWinner = (scores: GameScores, target = 500): 'us' | 'them' | null => {
  const floor = loseFloor(target);
  const usOut = scores.us <= floor;
  const themOut = scores.them <= floor;
  if (usOut && themOut) return scores.us > scores.them ? 'us' : 'them';
  if (usOut) return 'them';
  if (themOut) return 'us';
  if (scores.us >= target || scores.them >= target) {
    if (scores.us === scores.them) return null; // tie — one more deal
    return scores.us > scores.them ? 'us' : 'them';
  }
  return null;
};
