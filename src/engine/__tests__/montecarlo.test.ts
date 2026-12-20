import { chooseCard, makeRand, opponentPlayer, sampleLayout, type AiContext } from '../ai';
import { newDeck, parseCard } from '../cards';

const ctx = (over: Partial<AiContext> = {}): AiContext => {
  const hand = ['AS', 'KH', '3D'].map(parseCard);
  const played = newDeck().filter(
    (c) => !hand.some((h) => h.suit === c.suit && h.rank === c.rank),
  ).slice(0, 40);
  return {
    hand,
    ledSuit: null,
    plays: [],
    spadesBroken: true,
    mySeat: 1,
    partnerSeat: 3,
    currentWinnerSeat: null,
    goingZero: false,
    teamMadePromise: false,
    teamNeeds: 2,
    enemyNeeds: 2,
    roundsLeft: 3,
    played,
    rounds: [],
    dealState: {
      teamPromise: 6, enemyPromise: 6, teamWon: 4, enemyWon: 4,
      myZeroClean: false, partnerZeroClean: false, enemyZeroClean: false,
      promises: [3, 3, 3, 3], wonRounds: [2, 2, 2, 2],
    },
    deepThink: 32,
    ...over,
  };
};

describe('Monte Carlo endgame lookahead', () => {
  it('samples layouts with right sizes and no seen cards', () => {
    const c = ctx();
    const layout = sampleLayout(c, makeRand(7));
    expect(layout).not.toBeNull();
    expect(layout!.map((h) => h.length)).toEqual([3, 3, 3, 3]);
    const all = layout!.flat().map((x) => `${x.suit}${x.rank}`);
    expect(new Set(all).size).toBe(12);
    for (const p of c.played!) expect(all).not.toContain(`${p.suit}${p.rank}`);
  });

  it('respects known voids when sampling', () => {
    const rounds = [[
      { seat: 0, card: parseCard('5H') },
      { seat: 1, card: parseCard('9H') },
      { seat: 2, card: parseCard('2C') },
      { seat: 3, card: parseCard('JH') },
    ]];
    const c = ctx({ rounds });
    for (let seed = 1; seed <= 20; seed++) {
      const layout = sampleLayout(c, makeRand(seed));
      if (!layout) continue;
      expect(layout[2].some((x) => x.suit === 'H')).toBe(false);
    }
  });

  it('deep-thinking pick is legal and deterministic', () => {
    const player = opponentPlayer('expert');
    const a = chooseCard(player, ctx());
    const b = chooseCard(player, ctx());
    expect(a.card).toEqual(b.card);
    expect(ctx().hand).toContainEqual(a.card);
  });

  it('partners never deep-think: Normal skill ignores the flag', () => {
    const normal = { traits: opponentPlayer('normal').traits, skill: 'normal' as const };
    const withFlag = chooseCard(normal, ctx());
    const without = chooseCard(normal, ctx({ deepThink: 0 }));
    expect(withFlag.card).toEqual(without.card);
  });
});
