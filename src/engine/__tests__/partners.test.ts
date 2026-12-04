// Partners + rank + Coins — brief §§9–10 (exact).
import { PARTNERS, RANK_ADVANTAGES, STARTER_COINS, STAT_BLURBS, STAT_LABELS, STAT_ORDER, STAT_TEXT, rankForXp, xpForRank, xpToNextRank, LEGACY_PARTNER_IDS, currentPartnerId, freePartnersAtRank, ownedAtRank } from '../../constants/partners';
import { CAST, pickOpponents } from '../../constants/cast';

describe('partners', () => {
  it('every stat is 1 to 5 dots', () => {
    for (const p of PARTNERS) {
      for (const v of Object.values(p.stats)) {
        expect(v).toBeGreaterThanOrEqual(1);
        expect(v).toBeLessThanOrEqual(5);
      }
    }
  });
  it('there are 9 partners at the table, Hoot included', () => {
    expect(PARTNERS).toHaveLength(9);
    expect(PARTNERS.map((p) => p.id)).toContain('hoot');
  });
  it('Milo is the one starter; Biscuit joins free at rank 2; the rest are locked by rank + Coins', () => {
    expect(PARTNERS[0].id).toBe('milo');
    expect(PARTNERS[1].id).toBe('biscuit');
    expect(PARTNERS.filter((p) => p.unlockRank === 0).map((p) => p.id)).toEqual(['milo']);
    expect(PARTNERS.find((p) => p.id === 'biscuit')).toMatchObject({ unlockRank: 2, price: 0 });
    expect(freePartnersAtRank(1)).toEqual(['milo']);
    expect(freePartnersAtRank(2)).toEqual(['milo', 'biscuit']);
    expect(PARTNERS.find((p) => p.id === 'rocco')).toMatchObject({ unlockRank: 3, price: 25 });
    expect(PARTNERS.find((p) => p.id === 'pip')).toMatchObject({ unlockRank: 5, price: 60 });
    expect(PARTNERS.find((p) => p.id === 'clover')).toMatchObject({ unlockRank: 8, price: 60 });
    expect(PARTNERS.find((p) => p.id === 'inkwell')).toMatchObject({ unlockRank: 10, price: 120 });
    expect(PARTNERS.find((p) => p.id === 'hazel')).toMatchObject({ unlockRank: 12, price: 120 });
    expect(PARTNERS.find((p) => p.id === 'gertie')).toMatchObject({ unlockRank: 15, price: 120 });
    expect(PARTNERS.find((p) => p.id === 'hoot')).toMatchObject({ unlockRank: 20, price: 200 });
  });
  it('you get what you pay for: skill never drops as the price rises, and the priciest plays best', () => {
    const order = ['easy', 'normal', 'hard', 'expert'];
    const byPrice = [...PARTNERS].sort((a, b) => a.price - b.price);
    const free = PARTNERS.filter((p) => p.price === 0);
    const top = byPrice[byPrice.length - 1];
    expect(free.every((p) => p.skill === 'normal')).toBe(true);
    expect(PARTNERS.filter((p) => p.price >= 120).every((p) => order.indexOf(p.skill) >= order.indexOf('hard'))).toBe(true);
    expect(top.id).toBe('hoot');
    expect(top.skill).toBe('expert');
  });
});

describe('partner styles — personality stat bars', () => {
  it('six styles, one plain-language blurb and five value lines each', () => {
    expect(STAT_LABELS).toEqual({
      bidsBig: 'Bold',
      savesSpades: 'Patient',
      wontSteal: 'Team Player',
      avoidsExtras: 'Precise',
      lovesZero: 'Daredevil',
      leadsStrong: 'Confident',
    });
    for (const k of STAT_ORDER) {
      expect(STAT_BLURBS[k].length).toBeGreaterThan(10);
      expect(STAT_TEXT[k]).toHaveLength(5);
    }
    // The Daredevil blurb must explain the bet, not just name it.
    expect(STAT_BLURBS.lovesZero).toContain('+100');
    expect(STAT_BLURBS.lovesZero).toContain('−100');
    expect(STAT_TEXT.lovesZero[4]).toContain('+100');
  });
});

describe('rank math — brief §10', () => {
  it('Rank = 1 + floor(XP / 100)', () => {
    expect(rankForXp(0)).toBe(1);
    expect(rankForXp(99)).toBe(1);
    expect(rankForXp(100)).toBe(2);
    expect(rankForXp(199)).toBe(2);
    expect(rankForXp(200)).toBe(3);
    expect(rankForXp(1400)).toBe(15);
  });
  it('XP to next rank', () => {
    expect(xpToNextRank(0)).toBe(100);
    expect(xpToNextRank(40)).toBe(60);
    expect(xpToNextRank(100)).toBe(100);
  });
  it('xpForRank is the inverse of rankForXp (dev rank chooser)', () => {
    expect(xpForRank(1)).toBe(0);
    expect(xpForRank(5)).toBe(400);
    expect(xpForRank(15)).toBe(1400);
    expect(rankForXp(xpForRank(10))).toBe(10);
    expect(xpForRank(0)).toBe(0);
    expect(xpForRank(20)).toBe(1900);
    expect(xpForRank(99)).toBe(1900);
  });
  it('starter Coins are exactly enough for the first locked partner', () => {
    expect(STARTER_COINS).toBe(25);
  });
  it('rank advantages cover ranks 2/3/5/8/10/12/15/20', () => {
    expect(RANK_ADVANTAGES.map((a) => a.rank)).toEqual([2, 3, 5, 8, 10, 12, 15, 20]);
  });
  it('brief §10 worked example: win then loss', () => {
    // Win: +100 XP (Rank 2), +20 Coins (45). Loss: +25 XP (125, still Rank 2), +5 Coins (50).
    let xp = 0;
    let coins = STARTER_COINS;
    xp += 100; coins += 20;
    expect(rankForXp(xp)).toBe(2);
    expect(coins).toBe(45);
    xp += 25; coins += 5;
    expect(rankForXp(xp)).toBe(2);
    expect(coins).toBe(50);
  });
});

describe('new cast migration', () => {
  it('maps every old partner id to a partner that exists', () => {
    const ids = PARTNERS.map((p) => p.id);
    // Targets may themselves be renamed (dad -> carol -> hazel), so resolve
    // each old id to its fixed point before checking it exists.
    for (const from of Object.keys(LEGACY_PARTNER_IDS)) expect(ids).toContain(currentPartnerId(from));
    expect(currentPartnerId('dre')).toBe('clover');
    expect(currentPartnerId('bill')).toBe('hoot');
    expect(currentPartnerId('grandma')).toBe('biscuit');
    expect(currentPartnerId('dad')).toBe('hazel');
    expect(currentPartnerId('grantie')).toBe('hazel');
    expect(currentPartnerId('mae')).toBe('gertie');
    expect(currentPartnerId('biscuit')).toBe('biscuit');
    expect(currentPartnerId('mikayla')).toBe('clover');
    expect(currentPartnerId('marcus')).toBe('rocco');
    expect(currentPartnerId('kendall')).toBe('pip');
    expect(currentPartnerId('mom')).toBe('inkwell');
  });
  it('a save with Grandma owned + chemistry lands on Biscuit with chemistry intact', () => {
    // Mirrors the store's on-load remap (owned/partnerStats keyed by id).
    const remap = <T,>(o: Record<string, T>): Record<string, T> =>
      Object.fromEntries(Object.entries(o).map(([k, v]) => [currentPartnerId(k), v]));
    const owned = ['mikayla', 'grandma', 'dad', 'sandra'].map(currentPartnerId);
    const stats = remap({ grandma: { chemistry: 85, games: 12 }, dad: { chemistry: 40, games: 5 }, sandra: { chemistry: 60, games: 9 } });
    expect(owned).toEqual(['clover', 'biscuit', 'hazel', 'inkwell']);
    expect(stats.inkwell).toEqual({ chemistry: 60, games: 9 });
    expect(stats.biscuit).toEqual({ chemistry: 85, games: 12 });
    expect(stats.hazel).toEqual({ chemistry: 40, games: 5 });
    expect(stats.grandma).toBeUndefined();
  });
  it('Clover is rank-locked even for saves that owned the old starter (Mikayla)', () => {
    const owned = ['milo', ...['mikayla', 'grandma'].map(currentPartnerId)];
    expect(owned).toEqual(['milo', 'clover', 'biscuit']);
    expect(ownedAtRank(owned, 2)).toEqual(['milo', 'biscuit']);
    expect(ownedAtRank(owned, 7)).toEqual(['milo', 'biscuit']);
    expect(ownedAtRank(owned, 8)).toEqual(['milo', 'clover', 'biscuit']);
    // Partners bought at rank are untouched.
    expect(ownedAtRank(['milo', 'rocco', 'pip'], 5)).toEqual(['milo', 'rocco', 'pip']);
  });
});

describe('opponent draw', () => {
  // Design (cast.ts header, commit "Random opponents drawn from the cast
  // each game"): opponents come from the whole cast, partners included,
  // never your own partner. A partner across the table is intended.
  it('never draws your partner, and the two opponents differ', () => {
    for (const p of PARTNERS) {
      for (let i = 0; i < 40; i++) {
        const [a, b] = pickOpponents(p.id, () => (i * 37 % 100) / 100);
        expect(a).not.toBe(p.id);
        expect(b).not.toBe(p.id);
        expect(a).not.toBe(b);
        expect(CAST.map((c) => c.id)).toContain(a);
        expect(CAST.map((c) => c.id)).toContain(b);
      }
    }
  });
  it('partners can sit across the table (full-cast pool)', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const [a, b] = pickOpponents('milo', () => (i * 53 % 97) / 97);
      seen.add(a);
      seen.add(b);
    }
    // Both a partner and a neighbour show up across many draws.
    expect(seen.has('rocco')).toBe(true);
    expect(seen.has('bandit')).toBe(true);
    expect(seen.has('milo')).toBe(false);
  });
});
