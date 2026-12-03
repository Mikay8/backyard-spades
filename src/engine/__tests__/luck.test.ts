import { CLOVER_GAIN, applyClover, createGame, handStrength, setPlayerPromise, YOU } from '../game';

const N = 1000;
const games = Array.from({ length: N }, (_, i) => createGame({ partnerId: 'biscuit', seed: 1000 + i }));
const used = games.map(applyClover);

describe('Lucky Clover (reshuffle and redeal)', () => {
  it('never leaves your hand weaker, and almost always makes it stronger', () => {
    let better = 0;
    for (let i = 0; i < N; i++) {
      const before = handStrength(games[i].hands[YOU]);
      const after = handStrength(used[i].hands[YOU]);
      expect(after).toBeGreaterThanOrEqual(before);
      if (after > before) better++;
    }
    expect(better / N).toBeGreaterThan(0.99);
  });

  it('usually gains at least a full expected round', () => {
    let full = 0;
    for (let i = 0; i < N; i++) {
      if (handStrength(used[i].hands[YOU]) >= handStrength(games[i].hands[YOU]) + CLOVER_GAIN) full++;
    }
    expect(full / N).toBeGreaterThan(0.9);
  });

  it('deals a full, valid deck: 13 cards each, no duplicates', () => {
    for (const g of used.slice(0, 200)) {
      expect(g.hands.every((h) => h.length === 13)).toBe(true);
      expect(new Set(g.hands.flat().map((c) => `${c.suit}${c.rank}`)).size).toBe(52);
    }
  });

  it('remakes the other promises and keeps the game score', () => {
    const g = { ...games[3], scores: { us: 120, them: 80 } };
    const after = applyClover(g);
    expect(after.scores).toEqual({ us: 120, them: 80 });
    expect(after.promises[YOU]).toBeNull();
    expect(after.promises.filter((p) => p !== null)).toHaveLength(3);
    expect(after.phase).toBe('promise');
  });

  it('works once per deal, and only before you promise', () => {
    const once = used[0];
    expect(once.cloverUsed).toBe(true);
    expect(applyClover(once)).toBe(once);
    const promised = setPlayerPromise(games[0], 3);
    expect(applyClover(promised)).toBe(promised);
    expect(games.every((g) => !g.cloverUsed)).toBe(true);
  });
});
