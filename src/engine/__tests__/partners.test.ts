// Partners + rank + Coins — brief §§9–10 (exact).
import { PARTNERS, RANK_ADVANTAGES, STARTER_COINS, STAT_BLURBS, STAT_LABELS, STAT_ORDER, STAT_TEXT, rankForXp, xpForGame, xpForRank, xpProgressPct, xpToNextRank, LEGACY_PARTNER_IDS, currentPartnerId, freePartnersAtRank, ownedWithFreeAtRank } from '../../constants/partners';
import { partnerById as _pb } from '../../constants/partners';
import { difficultyDef, minDifficultyForRank } from '../../constants/difficulty';
import { CAST, castById, pickOpponents } from '../../constants/cast';

describe('partners', () => {
  it('every stat is 1 to 5 dots', () => {
    for (const p of PARTNERS) {
      for (const v of Object.values(p.stats)) {
        expect(v).toBeGreaterThanOrEqual(1);
        expect(v).toBeLessThanOrEqual(5);
      }
    }
  });
  it('there are 10 partners at the table, Ms. Cheryl and the Monster included', () => {
    expect(PARTNERS).toHaveLength(10);
    expect(PARTNERS.map((p) => p.id)).toContain('cheryl');
    expect(PARTNERS.find((p) => p.id === 'monster')).toMatchObject({ unlockRank: 50, price: 1000, skill: 'expert' });
    expect(Object.values(_pb('monster').stats).every((v) => v === 5)).toBe(true);
  });
  it('Milo is the one starter; Old Man joins free at rank 2; the rest are locked by rank + Coins', () => {
    expect(PARTNERS[0].id).toBe('milo');
    expect(PARTNERS[1].id).toBe('oldman');
    expect(PARTNERS.filter((p) => p.unlockRank === 0).map((p) => p.id)).toEqual(['milo']);
    expect(PARTNERS.find((p) => p.id === 'oldman')).toMatchObject({ unlockRank: 2, price: 0 });
    expect(freePartnersAtRank(1)).toEqual(['milo']);
    expect(freePartnersAtRank(2)).toEqual(['milo', 'oldman']);
    expect(PARTNERS.find((p) => p.id === 'becky')).toMatchObject({ unlockRank: 3, price: 25 });
    expect(PARTNERS.find((p) => p.id === 'sparrowman')).toMatchObject({ unlockRank: 4, price: 40 });
    expect(PARTNERS.find((p) => p.id === 'privateeye')).toMatchObject({ unlockRank: 5, price: 60 });
    expect(PARTNERS.find((p) => p.id === 'luchador')).toMatchObject({ unlockRank: 10, price: 120 });
    expect(PARTNERS.find((p) => p.id === 'nick')).toMatchObject({ unlockRank: 8, price: 60 });
    expect(PARTNERS.find((p) => p.id === 'kay')).toMatchObject({ unlockRank: 15, price: 120 });
    expect(PARTNERS.find((p) => p.id === 'cheryl')).toMatchObject({ unlockRank: 20, price: 200 });
  });
  it('stat totals never drop as the unlock rank rises', () => {
    const total = (p: (typeof PARTNERS)[number]) => Object.values(p.stats).reduce((a, b) => a + b, 0);
    const byRank = [...PARTNERS].sort((a, b) => a.unlockRank - b.unlockRank);
    for (let i = 1; i < byRank.length; i++) expect(total(byRank[i])).toBeGreaterThanOrEqual(total(byRank[i - 1]));
  });
  it('you get what you pay for: skill never drops as the price rises, and the priciest plays best', () => {
    const order = ['easy', 'normal', 'hard', 'expert'];
    const byPrice = [...PARTNERS].sort((a, b) => a.price - b.price);
    const free = PARTNERS.filter((p) => p.price === 0);
    const top = byPrice[byPrice.length - 1];
    expect(free.every((p) => p.skill === 'normal')).toBe(true);
    expect(PARTNERS.filter((p) => p.price >= 120).every((p) => order.indexOf(p.skill) >= order.indexOf('hard'))).toBe(true);
    expect(top.id).toBe('monster');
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

describe('rank math — Steady curve + difficulty XP (Dec 2026)', () => {
  it('xpForRank pins the Steady curve (step k→k+1 costs 100 + (k-1)*50)', () => {
    expect(xpForRank(1)).toBe(0);
    expect(xpForRank(2)).toBe(100);
    expect(xpForRank(5)).toBe(700);
    expect(xpForRank(10)).toBe(2700);
    expect(xpForRank(15)).toBe(5950);
    expect(xpForRank(20)).toBe(10450);
    expect(xpForRank(0)).toBe(0);
    expect(xpForRank(50)).toBe(63700);
    expect(xpForRank(99)).toBe(63700);
  });
  it('rankForXp inverts the curve at the boundaries', () => {
    expect(rankForXp(0)).toBe(1);
    expect(rankForXp(99)).toBe(1);
    expect(rankForXp(100)).toBe(2);
    expect(rankForXp(699)).toBe(4);
    expect(rankForXp(700)).toBe(5);
    expect(rankForXp(2699)).toBe(9);
    expect(rankForXp(2700)).toBe(10);
    expect(rankForXp(10449)).toBe(19);
    expect(rankForXp(10450)).toBe(20);
    expect(rankForXp(63699)).toBe(49);
    expect(rankForXp(63700)).toBe(50);
    expect(rankForXp(999999)).toBe(50);
    expect(rankForXp(xpForRank(10))).toBe(10);
  });
  it('the curve is monotonic and each step costs more than the last', () => {
    let prevStep = 0;
    for (let r = 1; r < 20; r += 1) {
      const step = xpForRank(r + 1) - xpForRank(r);
      expect(step).toBe(100 + (r - 1) * 50);
      expect(step).toBeGreaterThan(prevStep);
      prevStep = step;
    }
  });
  it('XP to next rank and progress percent follow the curve', () => {
    expect(xpToNextRank(0)).toBe(100);
    expect(xpToNextRank(40)).toBe(60);
    expect(xpToNextRank(100)).toBe(150);
    expect(xpToNextRank(700)).toBe(300);
    expect(xpToNextRank(10450)).toBe(1050);
    expect(xpToNextRank(63700)).toBe(0);
    expect(xpProgressPct(0)).toBe(0);
    expect(xpProgressPct(50)).toBe(50);
    expect(xpProgressPct(175)).toBe(50);
    expect(xpProgressPct(63700)).toBe(100);
  });
  it('XP awards scale with the difficulty played', () => {
    expect(xpForGame('easy', true, false)).toBe(75);
    expect(xpForGame('normal', true, false)).toBe(100);
    expect(xpForGame('hard', true, false)).toBe(125);
    expect(xpForGame('expert', true, false)).toBe(150);
    expect(xpForGame('easy', false, false)).toBe(20);
    expect(xpForGame('normal', false, false)).toBe(25);
    expect(xpForGame('hard', false, false)).toBe(30);
    expect(xpForGame('expert', false, false)).toBe(40);
  });
  it('go-zero win bonus adds 50 on top of the difficulty win value', () => {
    expect(xpForGame('easy', true, true)).toBe(125);
    expect(xpForGame('expert', true, true)).toBe(200);
    expect(xpForGame('hard', false, true)).toBe(80);
  });
  it('pacing: games to key ranks at 60% wins on floor difficulty', () => {
    const avgXp = (rank: number) => {
      const d = difficultyDef(minDifficultyForRank(rank));
      return 0.6 * d.winXp + 0.4 * d.lossXp;
    };
    const reachedAt: Record<number, number> = {};
    let xp = 0;
    let games = 0;
    while (rankForXp(xp) < 20 && games < 1000) {
      xp += avgXp(rankForXp(xp));
      games += 1;
      const r = rankForXp(xp);
      if ([5, 10, 15, 20].includes(r) && reachedAt[r] === undefined) reachedAt[r] = games;
    }
    expect(reachedAt[5]).toBeGreaterThanOrEqual(12);
    expect(reachedAt[5]).toBeLessThanOrEqual(15);
    expect(reachedAt[10]).toBeGreaterThanOrEqual(40);
    expect(reachedAt[10]).toBeLessThanOrEqual(45);
    expect(reachedAt[15]).toBeGreaterThanOrEqual(76);
    expect(reachedAt[15]).toBeLessThanOrEqual(84);
    expect(reachedAt[20]).toBeGreaterThanOrEqual(118);
    expect(reachedAt[20]).toBeLessThanOrEqual(126);
  });
  it('starter Coins are exactly enough for the first locked partner', () => {
    expect(STARTER_COINS).toBe(25);
  });
  it('rank advantages cover ranks 2/3/4/5/8/10/15/20/50', () => {
    expect(RANK_ADVANTAGES.map((a) => a.rank)).toEqual([2, 3, 4, 5, 8, 10, 15, 20, 50]);
  });
  it('worked example: Normal win then loss', () => {
    // Normal win: +100 XP (Rank 2), +30 Coins (55). Normal loss: +25 XP (125, still Rank 2), +5 Coins (60).
    let xp = 0;
    let coins = STARTER_COINS;
    xp += xpForGame('normal', true, false); coins += 30;
    expect(rankForXp(xp)).toBe(2);
    expect(coins).toBe(55);
    xp += xpForGame('normal', false, false); coins += 5;
    expect(rankForXp(xp)).toBe(2);
    expect(coins).toBe(60);
    // One Easy win alone no longer ranks you up.
    expect(rankForXp(xpForGame('easy', true, false))).toBe(1);
  });
});

describe('new cast migration', () => {
  it('maps every old partner id to a partner that exists', () => {
    const ids = PARTNERS.map((p) => p.id);
    // Targets may themselves be renamed (dad -> carol -> hazel -> nick), so resolve
    // each old id to its fixed point before checking it exists.
    for (const from of Object.keys(LEGACY_PARTNER_IDS)) expect(ids).toContain(currentPartnerId(from));
    expect(currentPartnerId('dre')).toBe('privateeye');
    expect(currentPartnerId('bill')).toBe('cheryl');
    expect(currentPartnerId('grandma')).toBe('oldman');
    expect(currentPartnerId('dad')).toBe('nick');
    expect(currentPartnerId('grantie')).toBe('nick');
    expect(currentPartnerId('mae')).toBe('kay');
    expect(currentPartnerId('oldman')).toBe('oldman');
    expect(currentPartnerId('mikayla')).toBe('privateeye');
    expect(currentPartnerId('marcus')).toBe('becky');
    expect(currentPartnerId('kendall')).toBe('sparrowman');
    expect(currentPartnerId('mom')).toBe('luchador');
  });
  it('a save with Grandma owned + chemistry lands on Old Man with chemistry intact', () => {
    // Mirrors the store's on-load remap (owned/partnerStats keyed by id).
    const remap = <T,>(o: Record<string, T>): Record<string, T> =>
      Object.fromEntries(Object.entries(o).map(([k, v]) => [currentPartnerId(k), v]));
    const owned = ['mikayla', 'grandma', 'dad', 'sandra'].map(currentPartnerId);
    const stats = remap({ grandma: { chemistry: 85, games: 12 }, dad: { chemistry: 40, games: 5 }, sandra: { chemistry: 60, games: 9 } });
    expect(owned).toEqual(['privateeye', 'oldman', 'nick', 'luchador']);
    expect(stats.luchador).toEqual({ chemistry: 60, games: 9 });
    expect(stats.oldman).toEqual({ chemistry: 85, games: 12 });
    expect(stats.nick).toEqual({ chemistry: 40, games: 5 });
    expect(stats.grandma).toBeUndefined();
  });
  it('owned partners stay owned when a curve change drops the rank', () => {
    // Bought at old-curve rank 10 (900 XP); new curve puts 900 XP at rank 5.
    // Ownership must survive: buying checks rank, owning does not.
    expect(rankForXp(900)).toBe(5);
    expect(ownedWithFreeAtRank(['milo', 'luchador'], rankForXp(900))).toEqual(
      expect.arrayContaining(['milo', 'oldman', 'luchador']),
    );
    // Free partners still join at their rank.
    expect(ownedWithFreeAtRank(['milo'], 1)).toEqual(['milo']);
    expect(ownedWithFreeAtRank(['milo'], 2)).toEqual(['milo', 'oldman']);
    // Legacy-remapped ids are preserved as owned (no revocation path).
    const owned = ['milo', ...['mikayla', 'grandma'].map(currentPartnerId)];
    expect(ownedWithFreeAtRank(owned, 2)).toEqual(expect.arrayContaining(['milo', 'privateeye', 'oldman']));
  });
});

describe('opponent draw', () => {
  it('Neighbour Sandra is found directly, not through the old Mom save id', () => {
    expect(castById('sandra').name).toBe('Neighbour Sandra');
    expect(currentPartnerId('sandra')).toBe('luchador');
    expect(castById('walter').id).toBe('jane');
  });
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
    expect(seen.has('becky')).toBe(true);
    expect(seen.has('george')).toBe(true);
    expect(seen.has('milo')).toBe(false);
  });
});
