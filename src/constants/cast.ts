// Everyone who can sit at the table. Each game draws two opponents at random
// from this cast (never your partner); they keep their seats for the game.
// Partners play with their own stat dots; the neighbours — backyard animals
// from across the fence — have mild dots of their own near balanced: Walter
// the tortoise steady, Dottie the duck careful, Faye the fox leads strong,
// and Bandit the raccoon is the gambler (Daredevil 5, so he is the neighbour
// who will promise zero blind when that house rule is on).
import { PARTNERS, type Stats } from './partners';

export interface CastMember {
  id: string;
  name: string;
  /** Short name for seat tags and status lines ("Rocco", "Biscuit"). */
  short: string;
  /** Portrait file stem (see src/assets/images.ts). */
  portrait: string;
  /** Personality dots; null = balanced. */
  stats: Stats | null;
}

const shortName = (name: string) => name.split(' ').pop() ?? name;

export const CAST: CastMember[] = [
  ...PARTNERS.map((p) => ({ id: p.id, name: p.name, short: shortName(p.name), portrait: p.portrait, stats: p.stats })),
  { id: 'walter', name: 'Neighbour Walter', short: 'Walter', portrait: 'walter', stats: { bidsBig: 3, savesSpades: 3, wontSteal: 5, avoidsExtras: 3, lovesZero: 2, leadsStrong: 3 } },
  { id: 'dottie', name: 'Neighbour Dottie', short: 'Dottie', portrait: 'dottie', stats: { bidsBig: 2, savesSpades: 4, wontSteal: 5, avoidsExtras: 4, lovesZero: 3, leadsStrong: 3 } },
  { id: 'faye', name: 'Neighbour Faye', short: 'Faye', portrait: 'faye', stats: { bidsBig: 3, savesSpades: 3, wontSteal: 5, avoidsExtras: 3, lovesZero: 2, leadsStrong: 4 } },
  { id: 'bandit', name: 'Neighbour Bandit', short: 'Bandit', portrait: 'bandit', stats: { bidsBig: 4, savesSpades: 2, wontSteal: 4, avoidsExtras: 2, lovesZero: 5, leadsStrong: 3 } },
];

export const castById = (id: string): CastMember => CAST.find((c) => c.id === id) ?? CAST.find((c) => c.id === 'dottie')!;

/** Two different opponents for a game, never the player's partner. `rand` returns [0,1). */
export const pickOpponents = (partnerId: string, rand: () => number): [string, string] => {
  const pool = CAST.filter((c) => c.id !== partnerId).map((c) => c.id);
  const a = pool.splice(Math.floor(rand() * pool.length) % pool.length, 1)[0];
  const b = pool[Math.floor(rand() * pool.length) % pool.length];
  return [a, b];
};
