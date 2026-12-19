// The scout report: what the neighborhood has noticed about how you play.
// Tracked on-device only, from public table behavior a human opponent
// could see. View-only on Easy/Normal/Hard; on Expert the opponents
// somewhat play to it. Counters decay each game so the profile is
// "recent you", not forever you.
import type { DealResult } from './game';
import type { Stats } from '../constants/partners';

export interface ScoutProfile {
  deals: number;
  zeroPromises: number;
  /** Deals where you promised more rounds than you personally won. */
  overpromises: number;
  /** Extra rounds your team collected. */
  bags: number;
  /** Deals your team missed its promise. */
  sets: number;
  promiseTotal: number;
  teamMade: number;
  games: number;
  gamesWon: number;
  /** Bluffs you tried (caught or not; the table only knows the caught
   *  ones for sure, but this profile is your own read). */
  bluffs: number;
  bluffsCaught: number;
  /** Call it! challenges you made, and how many were right. */
  calls: number;
  callsRight: number;
}

export const EMPTY_SCOUT: ScoutProfile = { deals: 0, zeroPromises: 0, overpromises: 0, bags: 0, sets: 0, promiseTotal: 0, teamMade: 0, games: 0, gamesWon: 0, bluffs: 0, bluffsCaught: 0, calls: 0, callsRight: 0 };

const DECAY = 0.85;

/** Deals before the table has a good read on you. */
export const SCOUT_MIN_DEALS = 8;

export interface BluffStats {
  bluffs: number;
  bluffsCaught: number;
  calls: number;
  callsRight: number;
}

export const updateScout = (
  prev: ScoutProfile,
  history: DealResult[],
  won = false,
  bluff: BluffStats = { bluffs: 0, bluffsCaught: 0, calls: 0, callsRight: 0 },
): ScoutProfile => {
  const next: ScoutProfile = {
    deals: prev.deals * DECAY,
    zeroPromises: prev.zeroPromises * DECAY,
    overpromises: prev.overpromises * DECAY,
    bags: prev.bags * DECAY,
    sets: prev.sets * DECAY,
    promiseTotal: (prev.promiseTotal ?? 0) * DECAY,
    teamMade: (prev.teamMade ?? 0) * DECAY,
    games: (prev.games ?? 0) * DECAY + 1,
    gamesWon: (prev.gamesWon ?? 0) * DECAY + (won ? 1 : 0),
    bluffs: (prev.bluffs ?? 0) * DECAY + bluff.bluffs,
    bluffsCaught: (prev.bluffsCaught ?? 0) * DECAY + bluff.bluffsCaught,
    calls: (prev.calls ?? 0) * DECAY + bluff.calls,
    callsRight: (prev.callsRight ?? 0) * DECAY + bluff.callsRight,
  };
  for (const d of history) {
    next.deals += 1;
    if (d.playerPromise === 0) next.zeroPromises += 1;
    else if (d.playerPromise > d.seatWon[0]) next.overpromises += 1;
    next.bags += d.usExtras;
    next.promiseTotal += d.playerPromise;
    if (d.usWon < d.usPromise) next.sets += 1;
    else next.teamMade += 1;
  }
  return next;
};

export interface ScoutReads {
  zeroLover: boolean;
  overpromiser: boolean;
  bagProne: boolean;
  /** Bluffs often: the table watches your off-suit cards closer. */
  bluffer: boolean;
  /** Calls Call it! a lot and is usually wrong: worth bluffing at. */
  triggerHappy: boolean;
  /** Calls rarely and is usually right: not worth bluffing at. */
  sharpCaller: boolean;
  /** Almost never calls: bluffing at you is nearly free. */
  neverCalls: boolean;
}

export const scoutReads = (s: ScoutProfile): ScoutReads => {
  const ready = s.deals >= SCOUT_MIN_DEALS;
  const calls = s.calls ?? 0;
  const accuracy = calls > 0 ? (s.callsRight ?? 0) / calls : 0;
  return {
    zeroLover: ready && s.zeroPromises / s.deals >= 0.18,
    overpromiser: ready && s.overpromises / s.deals >= 0.45,
    bagProne: ready && s.bags / s.deals >= 1.1,
    bluffer: ready && (s.bluffs ?? 0) / Math.max(1, s.games ?? 0) >= 0.5,
    triggerHappy: ready && calls >= 3 && accuracy < 0.4,
    sharpCaller: ready && calls >= 3 && accuracy >= 0.6,
    neverCalls: s.deals >= 10 && calls < 0.5,
  };
};

/** Plain-language lines for the scout report card. Empty until the table
 *  has seen enough of you. */
export const scoutLines = (s: ScoutProfile): string[] => {
  if (s.deals < SCOUT_MIN_DEALS) return ['The table is still getting to know you. Play a few games and they will start forming opinions.'];
  const r = scoutReads(s);
  const lines: string[] = [];
  if (r.zeroLover) lines.push('You go zero a lot. The table leads low to catch you at it.');
  if (r.overpromiser) lines.push('You promise big, sometimes bigger than your hand. The table hunts your set early.');
  if (r.bagProne) lines.push('You keep winning after your promise is made. The table feeds you extras.');
  if (r.bluffer) lines.push('You bluff. The table watches your off-suit cards closer now.');
  if (r.triggerHappy) lines.push('You call bluffs a lot, and you are often wrong. The table bluffs at you more.');
  if (r.sharpCaller) lines.push('When you call a bluff, you are usually right. The table bluffs at you less.');
  if (r.neverCalls) lines.push('You almost never call a bluff. The table has noticed, and bluffs at you more.');
  if (lines.length === 0) lines.push('No strong tells yet. You are hard to read, and the table respects it.');
  return lines;
};

const dot = (v: number): number => Math.max(1, Math.min(5, Math.round(v)));

/** Your personality dots, as the table reads them. Same six labels as the
 *  crew, derived from how you actually play. Null until enough deals. */
export const scoutDots = (s: ScoutProfile): Stats | null => {
  if (s.deals < SCOUT_MIN_DEALS) return null;
  const avgPromise = s.promiseTotal / s.deals;
  return {
    bidsBig: dot(1 + (avgPromise - 2) * 1.6),
    savesSpades: dot(5 - (s.sets / s.deals) * 8),
    wontSteal: dot(1 + (s.teamMade / s.deals) * 4),
    avoidsExtras: dot(5 - (s.bags / s.deals) * 2.2),
    lovesZero: dot(1 + (s.zeroPromises / s.deals) * 14),
    leadsStrong: dot(1 + (s.games > 0 ? s.gamesWon / s.games : 0.5) * 4),
  };
};
