// Everyone who can sit at the table. Each game draws two opponents at random
// from this cast (never your partner); they keep their seats for the game.
// Family members (Grandpa included) play with their own stat dots; the
// neighbours have mild dots of their own near balanced — Gus steady, Rita
// careful, Bea leads strong, and Ray is the gambler (Daredevil 5, so he is
// the neighbour who will promise zero blind when that house rule is on).
import { PARTNERS, type Stats } from './partners';

export interface CastMember {
  id: string;
  name: string;
  /** Short name for seat tags and status lines ("Dre", "Grandma"). */
  short: string;
  /** Portrait file stem (see src/assets/images.ts). */
  portrait: string;
  /** Personality dots; null = balanced. */
  stats: Stats | null;
}

const shortName = (name: string) => name.split(' ').pop() ?? name;

export const CAST: CastMember[] = [
  ...PARTNERS.map((p) => ({ id: p.id, name: p.name, short: shortName(p.name), portrait: p.portrait, stats: p.stats })),
  { id: 'gus', name: 'Neighbour Gus', short: 'Gus', portrait: 'gus', stats: { bidsBig: 3, savesSpades: 3, wontSteal: 5, avoidsExtras: 3, lovesZero: 2, leadsStrong: 3 } },
  { id: 'rita', name: 'Neighbour Rita', short: 'Rita', portrait: 'rita', stats: { bidsBig: 2, savesSpades: 4, wontSteal: 5, avoidsExtras: 4, lovesZero: 3, leadsStrong: 3 } },
  { id: 'bea', name: 'Neighbour Bea', short: 'Bea', portrait: 'bea', stats: { bidsBig: 3, savesSpades: 3, wontSteal: 5, avoidsExtras: 3, lovesZero: 2, leadsStrong: 4 } },
  { id: 'ray', name: 'Neighbour Ray', short: 'Ray', portrait: 'ray', stats: { bidsBig: 4, savesSpades: 2, wontSteal: 4, avoidsExtras: 2, lovesZero: 5, leadsStrong: 3 } },
];

export const castById = (id: string): CastMember => CAST.find((c) => c.id === id) ?? CAST.find((c) => c.id === 'rita')!;

/** Two different opponents for a game, never the player's partner. `rand` returns [0,1). */
export const pickOpponents = (partnerId: string, rand: () => number): [string, string] => {
  const pool = CAST.filter((c) => c.id !== partnerId).map((c) => c.id);
  const a = pool.splice(Math.floor(rand() * pool.length) % pool.length, 1)[0];
  const b = pool[Math.floor(rand() * pool.length) % pool.length];
  return [a, b];
};
