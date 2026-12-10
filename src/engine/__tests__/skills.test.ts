// Crew special skills: the lie system (Monster, Sneaky Sunglasses, the
// Private Eye's Tell), Bronco's Nose, and Second Wind.
import {
  LEFT,
  PARTNER,
  RIGHT,
  YOU,
  applySunglasses,
  createGame,
  isLie,
  nextDeal,
  playAiTurn,
  playCard,
  privateEyeCatchChance,
  provenVoids,
  setPlayerPromise,
  applyBroncoNose,
  bigCardsOut,
  type GameState,
} from '../game';
import { parseCard } from '../cards';
import { applyCaughtLieHeartLoss } from '../../constants/chemistry';

const hands = (rows: string[][]) => rows.map((h) => h.map(parseCard));

describe("The Monster's lie", () => {
  const monsterTurn = (lieUsed: boolean): GameState => {
    const g = createGame({
      partnerId: 'monster',
      seed: 7,
      fixedHands: hands([
        ['2C', '3C', '4C', '5C', '6C', '7C', '8C', '9C', '10C', 'JC', 'QC', 'KC', 'AC'],
        ['AH', '3D', '4D', '5D', '6D', '7D', '8D', '9D', '10D', 'JD', 'QD', 'KD', 'AD'],
        ['2H', '3S', '4S', '5S', '6S', '7S', '8S', '9S', '10S', 'JS', 'QS', 'KS', 'AS'],
        ['KH', 'QH', 'JH', '10H', '9H', '8H', '7H', '6H', '5H', '4H', '3H', '2D', '2S'],
      ]),
      dealerSeat: 3,
    });
    const started = setPlayerPromise(g, 3);
    // Left led the Ace of hearts; following suit loses, a spade takes it.
    return {
      ...started,
      turnSeat: PARTNER,
      currentPlays: [{ seat: LEFT, card: parseCard('AH') }],
      monsterLieUsed: lieUsed,
    };
  };

  it('trumps in while holding the led suit, once a game', () => {
    const after = playAiTurn(monsterTurn(false));
    expect(after.currentPlays[1].card).toEqual(parseCard('3S'));
    expect(after.monsterLieUsed).toBe(true);
  });

  it('plays by the rules after its one lie is spent', () => {
    const after = playAiTurn(monsterTurn(true));
    expect(after.currentPlays[1].card.suit).toBe('H');
  });
});

describe("the Private Eye's Tell", () => {
  const lieSetup = (partnerId: string, opponents: [string, string], seed: number): GameState => {
    const g = createGame({
      partnerId,
      seed,
      opponents,
      fixedHands: hands([
        ['AS', 'KS', '2H', '3H', '4H', '5H', '6H', '7H', '8H', '9H', '10H', 'JH', '2C'],
        ['3C', '4C', '5C', '6C', '7C', '8C', '9C', '10C', 'JC', 'QC', 'KC', 'AC', '2D'],
        ['3D', '4D', '5D', '6D', '7D', '8D', '9D', '10D', 'JD', 'QD', 'KD', 'AD', 'QH'],
        ['2S', '3S', '4S', '5S', '6S', '7S', '8S', '9S', '10S', 'JS', 'QS', 'KH', 'AH'],
      ]),
      dealerSeat: 3,
    });
    return applySunglasses(setPlayerPromise(g, 3));
  };

  it('catch chances: 20% against you, 5% as your partner, 0 without him', () => {
    expect(privateEyeCatchChance(lieSetup('oldman', ['privateeye', 'mary'], 1))).toBe(0.2);
    expect(privateEyeCatchChance(lieSetup('privateeye', ['mary', 'ken'], 1))).toBe(0.05);
    expect(privateEyeCatchChance(lieSetup('oldman', ['mary', 'ken'], 1))).toBe(0);
  });

  it('a caught lie hands the card back and demands a legal card', () => {
    const AS = parseCard('AS');
    let caught: GameState | null = null;
    let uncaught: GameState | null = null;
    for (let seed = 1; seed <= 60 && (!caught || !uncaught); seed++) {
      const g = lieSetup('oldman', ['privateeye', 'mary'], seed);
      expect(isLie(g, AS)).toBe(true); // spade lead before spades are open
      const after = playCard(g, YOU, AS);
      if (after.caughtLie) caught = after;
      else uncaught = after;
    }
    expect(caught).not.toBeNull();
    expect(uncaught).not.toBeNull();
    // Caught: card still in hand, nothing on the table, catch recorded.
    expect(caught!.hands[YOU].some((c) => c.suit === 'S' && c.rank === 14)).toBe(true);
    expect(caught!.currentPlays).toHaveLength(0);
    expect(caught!.liesCaught).toBe(1);
    expect(caught!.caughtLie!.byPartner).toBe(false);
    // Uncaught: the lie stands.
    expect(uncaught!.currentPlays[0].card).toEqual(AS);
    // After a catch, a legal card plays normally.
    const legal = playCard(caught!, YOU, parseCard('2H'));
    expect(legal.currentPlays[0].card).toEqual(parseCard('2H'));
  });

  it('as your partner he catches you too, just less often', () => {
    const AS = parseCard('AS');
    let caught: GameState | null = null;
    for (let seed = 1; seed <= 200 && !caught; seed++) {
      const after = playCard(lieSetup('privateeye', ['mary', 'ken'], seed), YOU, AS);
      if (after.caughtLie) caught = after;
    }
    expect(caught).not.toBeNull();
    expect(caught!.caughtLie!.byPartner).toBe(true);
  });

  it('proven voids flag off-suit plays, but never The Monster', () => {
    const g = createGame({ partnerId: 'monster', seed: 3 });
    const state: GameState = {
      ...g,
      rounds: [
        [
          { seat: YOU, card: parseCard('2H') },
          { seat: LEFT, card: parseCard('3C') },
          { seat: PARTNER, card: parseCard('3S') },
          { seat: RIGHT, card: parseCard('4H') },
        ],
      ],
    };
    const voids = provenVoids(state);
    expect(voids[LEFT]).toContain('H');
    expect(voids[PARTNER]).toEqual([]);
  });
});

describe('caught-lie heart loss', () => {
  it('takes one heart from the partner and crew opponents with hearts', () => {
    const stats = {
      becky: { chemistry: 85 },
      nick: { chemistry: 20 },
      kay: { chemistry: 10 },
    } as never;
    const { partnerStats, losses } = applyCaughtLieHeartLoss(stats, 'becky', ['nick', 'mary']);
    expect(partnerStats.becky.chemistry).toBe(65);
    expect(partnerStats.nick.chemistry).toBe(0);
    expect(partnerStats.kay.chemistry).toBe(10); // no full heart yet, untouched
    expect(losses.map((l) => l.id).sort()).toEqual(['becky', 'nick']);
  });
});

describe("Bronco's Nose", () => {
  it('counts each opponent\'s spades, once a game', () => {
    const g = createGame({
      partnerId: 'becky',
      seed: 5,
      fixedHands: hands([
        ['2C', '3C', '4C', '5C', '6C', '7C', '8C', '9C', '10C', 'JC', 'QC', 'KC', 'AC'],
        ['AS', 'KS', 'QS', '3D', '4D', '5D', '6D', '7D', '8D', '9D', '10D', 'JD', 'QD'],
        ['2H', '3H', '4H', '5H', '6H', '7H', '8H', '9H', '10H', 'JH', 'QH', 'KH', 'AH'],
        ['2S', '3S', 'KD', 'AD', '2D', '5S', '6S', '7S', '8S', '9S', '10S', 'JS', '4S'],
      ]),
    });
    const sniffed = applyBroncoNose(g);
    expect(sniffed.broncoNose).toEqual({ left: 3, right: 10 });
    expect(applyBroncoNose(sniffed)).toBe(sniffed); // once a game
    const fresh = nextDeal({ ...sniffed, phase: 'dealScore' });
    expect(fresh.broncoNoseUsed).toBe(true);
    expect(fresh.broncoNose).toBeNull();
  });

  it('only Becky can ask Bronco', () => {
    const g = createGame({ partnerId: 'oldman', seed: 5 });
    expect(applyBroncoNose(g)).toBe(g);
  });
});

describe('Second Wind', () => {
  const lastRound = (used: boolean): GameState => {
    const g = createGame({
      partnerId: 'sparrowman',
      seed: 9,
      fixedHands: hands([
        ['2C', '3C', '4C', '5C', '6C', '7C', '8C', '9C', '10C', 'JC', 'QC', 'KC', 'AC'],
        ['3D', '4D', '5D', '6D', '7D', '8D', '9D', '10D', 'JD', 'QD', 'KD', 'AD', '2D'],
        ['2H', '3H', '4H', '5H', '6H', '7H', '8H', '9H', '10H', 'JH', 'QH', 'KH', 'AH'],
        ['2S', '3S', '4S', '5S', '6S', '7S', '8S', '9S', '10S', 'JS', 'QS', 'KS', 'AS'],
      ]),
      dealerSeat: 3,
    });
    const started = setPlayerPromise(g, 2);
    return {
      ...started,
      hands: hands([['2C'], ['3D'], ['2H'], ['2S']]),
      promises: [2, 3, 2, 3],
      wonRounds: [1, 6, 1, 4],
      playedCards: Array.from({ length: 48 }, () => parseCard('2C')),
      secondWindUsed: used,
    };
  };

  const finish = (g: GameState): GameState => {
    let s = playCard(g, YOU, parseCard('2C'));
    s = playAiTurn(s);
    s = playAiTurn(s);
    s = playAiTurn(s);
    return s;
  };

  it('halves the set penalty once a game', () => {
    const done = finish(lastRound(false));
    expect(done.phase).toBe('dealScore');
    expect(done.lastDeal!.secondWind).toBe(true);
    expect(done.secondWindUsed).toBe(true);
    // Set by 2 (promised 4, won 2): -40 becomes -20.
    expect(done.scores.us).toBe(-20);
  });

  it('does not fire twice', () => {
    const done = finish(lastRound(true));
    expect(done.lastDeal!.secondWind).toBeUndefined();
    expect(done.scores.us).toBe(-40);
  });
});

describe("Little Kay's Bad Luck", () => {
  const kayGame = (kayHand: string[]) => {
    const deck = ['AS', 'KS', 'QS', 'JS', '10S', '9S', '8S', '7S', '6S', '5S', '4S', '3S', '2S', '2H', '3H', '4H', '5H', '6H', '7H', '8H', '9H', '10H', 'JH', 'QH', 'KH', 'AH', '2C', '3C', '4C', '5C', '6C', '7C', '8C', '9C', '10C', 'JC', 'QC', 'KC', 'AC', '2D', '3D', '4D', '5D', '6D', '7D', '8D', '9D', '10D', 'JD', 'QD', 'KD', 'AD'];
    const rest = deck.filter((c) => !kayHand.includes(c));
    const rows = [rest.slice(0, 13), rest.slice(13, 26), kayHand, rest.slice(26, 39)];
    return createGame({ partnerId: 'kay', seed: 42, fixedHands: rows.map((h) => h.map(parseCard)) });
  };

  it('sends her danger card across the table and she goes zero', () => {
    const g = kayGame(['AS', '2H', '3H', '4H', '5H', '2C', '3C', '4C', '5C', '2D', '3D', '4D', '5D']);
    expect(g.kayBadLuck).not.toBeNull();
    expect(g.kayBadLuck!.gave).toEqual({ suit: 'S', rank: 14 });
    expect(g.hands[PARTNER].some((c) => c.suit === 'S' && c.rank === 14)).toBe(false);
    expect(g.promises[PARTNER]).toBe(0);
    const all = g.hands.flat().map((c) => `${c.suit}${c.rank}`);
    expect(new Set(all).size).toBe(52); // swapped, not conjured
  });

  it('leaves a strong hand alone', () => {
    const g = kayGame(['AS', 'KS', 'QS', 'AH', 'KH', 'AC', 'KC', 'AD', 'KD', 'JS', '10S', '9H', '8H']);
    expect(g.kayBadLuck).toBeNull();
  });

  it('only Kay has bad luck', () => {
    const g = createGame({ partnerId: 'oldman', seed: 42 });
    expect(g.kayBadLuck).toBeNull();
  });
});

describe("Nick's Gift", () => {
  // Last round of the deal: you take it with the Ace of hearts, putting
  // your team one extra over its promise with 9 extras already banked.
  const lastRound = (partnerId: string, giftUsed: boolean): GameState => {
    const g = createGame({ partnerId, seed: 11 });
    return {
      ...g,
      phase: 'play',
      promises: [3, 3, 3, 3],
      wonRounds: [3, 3, 3, 3],
      hands: [[parseCard('AH')], [], [], []],
      currentPlays: [
        { seat: LEFT, card: parseCard('2H') },
        { seat: PARTNER, card: parseCard('3H') },
        { seat: RIGHT, card: parseCard('4H') },
      ],
      turnSeat: YOU,
      leaderSeat: LEFT,
      extrasBank: { us: 9, them: 0 },
      nickGiftUsed: giftUsed,
    };
  };

  it('forgives one extra: the every-10 penalty is dodged, minus its point', () => {
    const after = playCard(lastRound('nick', false), YOU, parseCard('AH'));
    expect(after.lastDeal?.nickGift).toBe(true);
    expect(after.lastDeal?.usPoints).toBe(60); // 61 made-promise points, 1 forgiven, no -100
    expect(after.extrasBank.us).toBe(9);
    expect(after.nickGiftUsed).toBe(true);
  });

  it('fires once a game, and only for Nick', () => {
    const spent = playCard(lastRound('nick', true), YOU, parseCard('AH'));
    expect(spent.lastDeal?.nickGift).toBeUndefined();
    expect(spent.lastDeal?.usPoints).toBe(-39); // 61 - 100 penalty
    const other = playCard(lastRound('oldman', false), YOU, parseCard('AH'));
    expect(other.lastDeal?.nickGift).toBeUndefined();
  });
});

describe("the Luchador's Crowd Favorite", () => {
  const lastRound = (partnerCard: string): GameState => {
    const g = createGame({ partnerId: 'luchador', seed: 13 });
    return {
      ...g,
      phase: 'play',
      promises: [3, 3, 3, 3],
      wonRounds: [3, 3, 3, 3],
      hands: [[], [], [parseCard(partnerCard)], []],
      currentPlays: [
        { seat: YOU, card: parseCard('5H') },
        { seat: LEFT, card: parseCard('6H') },
        { seat: RIGHT, card: parseCard('7H') },
      ],
      turnSeat: PARTNER,
      leaderSeat: YOU,
      spadesBroken: true,
    };
  };

  it('his spade win scores 5 bonus points on the deal sheet', () => {
    const after = playCard(lastRound('2S'), PARTNER, parseCard('2S'));
    expect(after.crowdFavoriteThisDeal).toBe(true);
    expect(after.lastDeal?.crowdFavorite).toBe(true);
    expect(after.lastDeal?.usPoints).toBe(66); // 61 + 5
  });

  it('a plain suit win earns no bonus', () => {
    const after = playCard(lastRound('AH'), PARTNER, parseCard('AH'));
    expect(after.crowdFavoriteThisDeal).toBe(false);
    expect(after.lastDeal?.crowdFavorite).toBeUndefined();
    expect(after.lastDeal?.usPoints).toBe(61);
  });
});

describe("Ms. Cheryl's Seen It All", () => {
  it('lists Aces and Kings neither played nor in your hand', () => {
    const g = createGame({ partnerId: 'cheryl', seed: 17 });
    const mine = g.hands[YOU];
    const state: GameState = { ...g, playedCards: [parseCard('KH'), parseCard('2C')] };
    const out = bigCardsOut(state).map((c) => `${c.suit}${c.rank}`);
    expect(out).not.toContain('H13'); // played
    for (const c of mine) {
      if (c.rank >= 13) expect(out).not.toContain(`${c.suit}${c.rank}`); // in your hand
    }
    expect(out.length).toBeGreaterThan(0);
    expect(out.every((k) => k.endsWith('13') || k.endsWith('14'))).toBe(true);
  });
});
