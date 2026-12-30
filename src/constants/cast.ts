// Everyone who can sit at the table. Each game draws two opponents at random
// from this cast (never your partner); they keep their seats for the game.
// Partners play with their own stat dots; the neighbours — Mary and Jane
// from next door, Ken from the corner house, Sandra the lawyer, the Mailwoman on her rounds,
// and George from across the street — have mild dots of their own near
// balanced: Mary careful, Jane steady, Ken patient, Sandra hates extras, the Mailwoman leads
// strong, and George is the gambler (Daredevil 5, so he is the neighbour who
// will promise zero blind when that house rule is on).
import { PARTNERS, currentPartnerId, type Stats } from './partners';

export interface CastMember {
  id: string;
  name: string;
  /** Short name for seat tags and status lines ("Luchador", "Mary"). */
  short: string;
  /** Portrait file stem (see src/assets/images.ts). */
  portrait: string;
  /** Personality dots; null = balanced. */
  stats: Stats | null;
}

const shortName = (name: string) => name.split(' ').pop() ?? name;

export const CAST: CastMember[] = [
  ...PARTNERS.map((p) => ({ id: p.id, name: p.name, short: p.short ?? shortName(p.name), portrait: p.portrait, stats: p.stats })),
  { id: 'mary', name: 'Neighbour Mary', short: 'Mary', portrait: 'mary', stats: { bidsBig: 2, savesSpades: 4, wontSteal: 5, avoidsExtras: 4, lovesZero: 3, leadsStrong: 3 } },
  { id: 'sandra', name: 'Neighbour Sandra', short: 'Sandra', portrait: 'sandra', stats: { bidsBig: 3, savesSpades: 3, wontSteal: 4, avoidsExtras: 5, lovesZero: 2, leadsStrong: 3 } },
  { id: 'jane', name: 'Neighbour Jane', short: 'Jane', portrait: 'jane', stats: { bidsBig: 3, savesSpades: 3, wontSteal: 5, avoidsExtras: 3, lovesZero: 2, leadsStrong: 3 } },
  { id: 'mailwoman', name: 'The Mailwoman', short: 'Mailwoman', portrait: 'mailwoman', stats: { bidsBig: 3, savesSpades: 3, wontSteal: 5, avoidsExtras: 3, lovesZero: 2, leadsStrong: 4 } },
  { id: 'ken', name: 'Neighbour Ken', short: 'Ken', portrait: 'ken', stats: { bidsBig: 3, savesSpades: 4, wontSteal: 4, avoidsExtras: 3, lovesZero: 2, leadsStrong: 3 } },
  { id: 'george', name: 'Neighbour George', short: 'George', portrait: 'george', stats: { bidsBig: 4, savesSpades: 2, wontSteal: 4, avoidsExtras: 2, lovesZero: 5, leadsStrong: 3 } },
];

/** Neighbours retired over time: old id -> who sits in their chair now. */
const LEGACY_NEIGHBOUR_IDS: Record<string, string> = {
  walter: 'jane',
  dottie: 'mary',
  faye: 'mailwoman',
  bandit: 'george',
};

export const castById = (id: string): CastMember => {
  const direct = CAST.find((c) => c.id === id);
  if (direct) return direct;
  const current = LEGACY_NEIGHBOUR_IDS[id] ?? currentPartnerId(id);
  return CAST.find((c) => c.id === current) ?? CAST.find((c) => c.id === 'jane')!;
};

/** Two different opponents for a game, never the player's partner. `rand` returns [0,1). */
/** Never drawn as an opponent: the Monster (every stat maxed) is a rank-50
 *  reward to play with, not something a new player meets across the table. */
export const NEVER_OPPONENT = new Set(['monster']);

export const pickOpponents = (partnerId: string, rand: () => number): [string, string] => {
  const pool = CAST.filter((c) => c.id !== partnerId && !NEVER_OPPONENT.has(c.id)).map((c) => c.id);
  const a = pool.splice(Math.floor(rand() * pool.length) % pool.length, 1)[0];
  const b = pool[Math.floor(rand() * pool.length) % pool.length];
  return [a, b];
};

/** Three different opponents for a solo table [left, across, right].
 *  Same pool as partner-mode opponents: crew and neighbours, never the
 *  Monster, ownership does not matter. `rand` returns [0,1). */
export const pickSoloTable = (rand: () => number): [string, string, string] => {
  const pool = CAST.filter((c) => !NEVER_OPPONENT.has(c.id)).map((c) => c.id);
  const draw = () => pool.splice(Math.floor(rand() * pool.length) % pool.length, 1)[0];
  return [draw(), draw(), draw()];
};
