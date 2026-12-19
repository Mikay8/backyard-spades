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
}

export const EMPTY_SCOUT: ScoutProfile = { deals: 0, zeroPromises: 0, overpromises: 0, bags: 0, sets: 0, promiseTotal: 0, teamMade: 0, games: 0, gamesWon: 0 };

const DECAY = 0.85;

/** Deals before the table has a good read on you. */
export const SCOUT_MIN_DEALS = 8;

export const updateScout = (prev: ScoutProfile, history: DealResult[], won = false): ScoutProfile => {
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
}

export const scoutReads = (s: ScoutProfile): ScoutReads => ({
  zeroLover: s.deals >= SCOUT_MIN_DEALS && s.zeroPromises / s.deals >= 0.18,
  overpromiser: s.deals >= SCOUT_MIN_DEALS && s.overpromises / s.deals >= 0.45,
  bagProne: s.deals >= SCOUT_MIN_DEALS && s.bags / s.deals >= 1.1,
});

/** Plain-language lines for the scout report card. Empty until the table
 *  has seen enough of you. */
export const scoutLines = (s: ScoutProfile): string[] => {
  if (s.deals < SCOUT_MIN_DEALS) return ['The table is still getting to know you. Play a few games and they will start forming opinions.'];
  const r = scoutReads(s);
  const lines: string[] = [];
  if (r.zeroLover) lines.push('You go zero a lot. The table leads low to catch you at it.');
  if (r.overpromiser) lines.push('You promise big, sometimes bigger than your hand. The table hunts your set early.');
  if (r.bagProne) lines.push('You keep winning after your promise is made. The table feeds you extras.');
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
