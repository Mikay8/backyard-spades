// House rules — the four toggles: lead spades anytime, extras cost,
// blind go zero, 2 of clubs starts. Defaults must play exactly like the
// standard game; each toggle changes only what it says.
import {
  DEFAULT_HOUSE_RULES,
  houseRulesSummary,
  isStandardRules,
  mergeHouseRules,
  type HouseRules,
} from '../../constants/houseRules';
import { BALANCED, chooseBlindZero, chooseCard, makeRand, type AiContext } from '../ai';
import { legalCards, parseCard, type Card, type Play } from '../cards';
import {
  LEFT,
  PARTNER,
  RIGHT,
  YOU,
  advanceAi,
  createGame,
  isBlindZero,
  legalForTurn,
  playCard,
  setPlayerPromise,
  type GameState,
} from '../game';
import { scoreDeal } from '../scoring';
import { analyzeCompletedRound, analyzeLivePlays, dealTalk } from '../talk';

const rules = (over: Partial<HouseRules>): HouseRules => ({ ...DEFAULT_HOUSE_RULES, ...over });
const hand = (codes: string[]): Card[] => codes.map(parseCard);
const play = (seat: number, code: string): Play => ({ seat, card: parseCard(code) });

describe('settings merge (old saves)', () => {
  it('no saved rules → standard defaults', () => {
    expect(mergeHouseRules(undefined)).toEqual(DEFAULT_HOUSE_RULES);
    expect(mergeHouseRules(null)).toEqual(DEFAULT_HOUSE_RULES);
  });

  it('partial save fills the rest with defaults', () => {
    expect(mergeHouseRules({ blindGoZero: true })).toEqual({ ...DEFAULT_HOUSE_RULES, blindGoZero: true });
  });

  it('an unknown extras mode falls back to standard', () => {
    expect(mergeHouseRules({ extras: 'triple' as never }).extras).toBe('standard');
  });

  it('summary names only the rules that are on', () => {
    expect(isStandardRules(DEFAULT_HOUSE_RULES)).toBe(true);
    expect(houseRulesSummary(DEFAULT_HOUSE_RULES)).toBe('Standard');
    expect(houseRulesSummary(rules({ leadSpadesAnytime: true, extras: 'double' }))).toBe(
      'Lead spades anytime • Extras cost double',
    );
  });
});

describe('scoring matrix: extras modes × blind zeros', () => {
  const base = { teamPromise: 7, teamWon: 9, goZero: [], extrasBankBefore: 8 };

  it('standard: 10 banked extras cost 100', () => {
    const s = scoreDeal(base);
    expect(s.extrasPenalty).toBe(100);
    expect(s.extrasBankAfter).toBe(0);
    expect(s.points).toBe(72 - 100);
  });

  it('double: the same bank costs 200', () => {
    const s = scoreDeal({ ...base, extrasMode: 'double' });
    expect(s.extrasPenalty).toBe(200);
    expect(s.points).toBe(72 - 200);
  });

  it('off: extras cost nothing, the bank still cycles', () => {
    const s = scoreDeal({ ...base, extrasMode: 'off' });
    expect(s.extrasPenalty).toBe(0);
    expect(s.extrasBankAfter).toBe(0);
    expect(s.points).toBe(72);
  });

  it('blind zero pays +200 / −200; a plain zero stays ±100', () => {
    const made = scoreDeal({ teamPromise: 6, teamWon: 6, extrasBankBefore: 0, goZero: [{ attempted: true, won: 0, blind: true }] });
    expect(made.goZeroDelta).toBe(200);
    const busted = scoreDeal({ teamPromise: 6, teamWon: 6, extrasBankBefore: 0, goZero: [{ attempted: true, won: 1, blind: true }] });
    expect(busted.goZeroDelta).toBe(-200);
    const plain = scoreDeal({ teamPromise: 6, teamWon: 6, extrasBankBefore: 0, goZero: [{ attempted: true, won: 0 }] });
    expect(plain.goZeroDelta).toBe(100);
  });

  it('blind and plain zeros on one team add up separately', () => {
    const s = scoreDeal({
      teamPromise: 6,
      teamWon: 6,
      extrasBankBefore: 0,
      goZero: [
        { attempted: true, won: 0, blind: true },
        { attempted: true, won: 2 },
      ],
    });
    expect(s.goZeroDelta).toBe(200 - 100);
  });
});

describe('lead spades anytime', () => {
  const h = hand(['AS', '3H', '5D']);

  it('standard: a spade may not lead before one is played', () => {
    expect(legalCards(h, null, false).map((c) => c.suit)).toEqual(['H', 'D']);
  });

  it('house rule: a spade may lead any round', () => {
    expect(legalCards(h, null, false, true)).toHaveLength(3);
  });

  it('following suit is unchanged', () => {
    expect(legalCards(h, 'H', false, true).map((c) => c.suit)).toEqual(['H']);
  });

  it('the game lets you lead a spade first when the rule is on', () => {
    const g = createGame({
      partnerId: 'oldman',
      rules: rules({ leadSpadesAnytime: true }),
      fixedHands: [hand(['AS', '3H']), hand(['4H', '5H']), hand(['6H', '7H']), hand(['8H', '9H'])],
      dealerSeat: RIGHT, // YOU lead
      seed: 7,
    });
    const started = setPlayerPromise(g, 1);
    expect(legalForTurn(started).some((c) => c.suit === 'S')).toBe(true);
    const after = playCard(started, YOU, parseCard('AS'));
    expect(after).not.toBe(started);
    expect(after.spadesBroken).toBe(true);
  });
});

describe('first round: 2 of clubs starts', () => {
  const fixedHands = [
    hand(['AS', '3H', '5D']),
    hand(['4H', '6D', '7S']),
    hand(['2C', '9H', '10D']),
    hand(['8H', 'JS', 'QD']),
  ];

  it('the 2♣ holder leads the first round', () => {
    const g = createGame({ partnerId: 'oldman', rules: rules({ firstRoundClub: true }), fixedHands, dealerSeat: YOU, seed: 3 });
    expect(g.leaderSeat).toBe(PARTNER);
    expect(g.turnSeat).toBe(PARTNER);
  });

  it('standard rules keep the dealer rotation', () => {
    const g = createGame({ partnerId: 'oldman', fixedHands, dealerSeat: YOU, seed: 3 });
    expect(g.leaderSeat).toBe(LEFT);
  });

  it('round winners lead after the first round, as always', () => {
    let g = createGame({ partnerId: 'oldman', rules: rules({ firstRoundClub: true }), fixedHands, dealerSeat: YOU, seed: 3 });
    g = setPlayerPromise(g, 1);
    g = playCard(g, PARTNER, parseCard('2C'));
    g = playCard(g, RIGHT, parseCard('8H'));
    g = playCard(g, YOU, parseCard('3H'));
    g = playCard(g, LEFT, parseCard('4H'));
    // 2♣ led, everyone followed low: partner's 2 is the only club → partner wins.
    expect(g.lastRoundWinner).toBe(PARTNER);
    expect(g.leaderSeat).toBe(PARTNER);
    g = playCard(g, PARTNER, parseCard('9H'));
    g = playCard(g, RIGHT, parseCard('JS'));
    g = playCard(g, YOU, parseCard('AS'));
    g = playCard(g, LEFT, parseCard('7S'));
    expect(g.lastRoundWinner).toBe(YOU);
    expect(g.leaderSeat).toBe(YOU);
  });
});

describe('blind go zero: promise flow', () => {
  it('going blind records the blind zero and starts play', () => {
    const g = createGame({ partnerId: 'oldman', rules: rules({ blindGoZero: true }), seed: 11 });
    const started = setPlayerPromise(g, 0, true);
    expect(started.promises[YOU]).toBe(0);
    expect(isBlindZero(started, YOU)).toBe(true);
    expect(started.phase).toBe('play');
  });

  it('blind only counts on a zero promise with the rule on', () => {
    const on = createGame({ partnerId: 'oldman', rules: rules({ blindGoZero: true }), seed: 11 });
    expect(isBlindZero(setPlayerPromise(on, 3, true), YOU)).toBe(false);
    const off = createGame({ partnerId: 'oldman', seed: 11 });
    expect(isBlindZero(setPlayerPromise(off, 0, true), YOU)).toBe(false);
  });

  it('a blind zero scores ±200 at deal end and is named in the deal record', () => {
    // You hold only low cards and a tiny spade; partner covers everything.
    let g = createGame({
      partnerId: 'oldman',
      rules: rules({ blindGoZero: true }),
      fixedHands: [
        hand(['2H', '3D', '4C']),
        hand(['5H', '6D', '7C']),
        hand(['AH', 'AD', 'AC']),
        hand(['8H', '9D', '10C']),
      ],
      dealerSeat: RIGHT, // YOU lead
      seed: 5,
    });
    g = setPlayerPromise(g, 0, true);
    g = playCard(g, YOU, parseCard('2H'));
    g = advanceAi(g);
    g = playCard(g, YOU, parseCard('3D'));
    g = advanceAi(g);
    g = playCard(g, YOU, parseCard('4C'));
    g = advanceAi(g);
    expect(g.phase).toBe('dealScore');
    expect(g.wonRounds[YOU]).toBe(0);
    expect(g.lastDeal?.goZeroDeltaUs).toBe(200);
    expect(g.lastDeal?.blindZeros[YOU]).toBe(true);
    expect(g.lastDeal?.seatWon[YOU]).toBe(0);
  });
});

describe('AI blind zeros', () => {
  const blindsOver = (traits: typeof BALANCED, skill: 'easy' | 'normal' | 'hard' | 'expert', n = 400): number => {
    let count = 0;
    for (let i = 0; i < n; i++) if (chooseBlindZero({ traits, skill }, makeRand(1000 + i * 37))) count += 1;
    return count;
  };

  it('Daredevil 5 blinds sometimes, never always', () => {
    const n = blindsOver({ ...BALANCED, lovesZero: 5 }, 'normal');
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThan(200);
  });

  it('Daredevil 1 never blinds; Daredevil 3 stays under the threshold', () => {
    expect(blindsOver({ ...BALANCED, lovesZero: 1 }, 'normal')).toBe(0);
    expect(blindsOver({ ...BALANCED, lovesZero: 3 }, 'normal')).toBe(0);
  });

  it('better players blind less than reckless ones', () => {
    const traits = { ...BALANCED, lovesZero: 5 };
    expect(blindsOver(traits, 'expert')).toBeLessThan(blindsOver(traits, 'easy'));
  });

  it('at createGame, Private Eye sometimes goes blind and Old Man never does', () => {
    let juneBlind = 0;
    let grandmaBlind = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const j = createGame({ partnerId: 'privateeye', rules: rules({ blindGoZero: true }), seed });
      if (isBlindZero(j, PARTNER)) juneBlind += 1;
      const gm = createGame({ partnerId: 'oldman', rules: rules({ blindGoZero: true }), seed });
      if (isBlindZero(gm, PARTNER)) grandmaBlind += 1;
    }
    expect(juneBlind).toBeGreaterThan(0);
    expect(grandmaBlind).toBe(0);
  });

  it('with the rule off, nobody ever goes blind', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const g = createGame({ partnerId: 'privateeye', seed });
      expect(g.blindZeros.every((b) => !b)).toBe(true);
    }
  });

  it('opponents go blind too: George the gambler sometimes, Jane never', () => {
    let banditBlind = 0;
    let walterBlind = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const g = createGame({
        partnerId: 'oldman',
        rules: rules({ blindGoZero: true }),
        seed,
        opponents: ['george', 'jane'],
      });
      if (isBlindZero(g, LEFT)) banditBlind += 1;
      if (isBlindZero(g, RIGHT)) walterBlind += 1;
    }
    expect(banditBlind).toBeGreaterThan(0);
    expect(banditBlind).toBeLessThan(100);
    expect(walterBlind).toBe(0);
  });
});

describe('AI extras urgency reads the house rule', () => {
  const ctx = (over: Partial<AiContext>): AiContext => ({
    hand: hand(['AH', '3H']),
    ledSuit: 'H',
    plays: [play(LEFT, 'KH')],
    spadesBroken: false,
    mySeat: YOU,
    partnerSeat: PARTNER,
    currentWinnerSeat: LEFT,
    goingZero: false,
    teamMadePromise: true,
    roundsLeft: 5,
    ...over,
  });
  const lowPrecise = { traits: { ...BALANCED, avoidsExtras: 1 }, skill: 'normal' as const };

  it('extras off: a Precise-1 seat takes the round instead of ducking', () => {
    const choice = chooseCard(lowPrecise, ctx({ extrasMode: 'off' }), () => 0.01);
    expect(choice.card.rank).toBe(14);
  });

  it('extras ducking is a hard rule under standard and double; off means keep winning', () => {
    const standard = chooseCard(lowPrecise, ctx({ extrasMode: 'standard' }), () => 0.2);
    expect(standard.card.rank).toBe(3);
    const doubled = chooseCard(lowPrecise, ctx({ extrasMode: 'double' }), () => 0.2);
    expect(doubled.card.rank).toBe(3);
    const off = chooseCard(lowPrecise, ctx({ extrasMode: 'off' }), () => 0.2);
    expect(off.card.rank).toBe(14);
  });
});

describe('blind-zero table talk', () => {
  it('a blind zero winning mid-round yells the blind danger line', () => {
    const ev = analyzeLivePlays({
      plays: [play(YOU, 'KH')],
      promises: [0, 3, 3, 3],
      blindZeros: [true, false, false, false],
      wonRounds: [0, 0, 0, 0],
      roundIndex: 0,
    });
    expect(ev).toMatchObject({ seat: PARTNER, trigger: 'blindZeroDangerYou' });
  });

  it('a busted blind zero outranks a plain bust', () => {
    const ev = analyzeCompletedRound({
      plays: [play(YOU, 'AH'), play(LEFT, '2S'), play(PARTNER, '3H'), play(RIGHT, '5H')],
      promises: [3, 0, 3, 3],
      blindZeros: [false, true, false, false],
      wonRounds: [0, 1, 0, 0],
      roundIndex: 0,
    });
    expect(ev).toMatchObject({ seat: LEFT, trigger: 'blindZeroBusted', priority: 102 });
  });

  it('a saved blind zero yells the blind save', () => {
    const ev = analyzeCompletedRound({
      plays: [play(LEFT, '9C'), play(PARTNER, '6C'), play(RIGHT, 'AC'), play(YOU, '3C')],
      promises: [3, 0, 3, 3],
      blindZeros: [false, true, false, false],
      wonRounds: [0, 0, 0, 1],
      roundIndex: 0,
    });
    expect(ev).toMatchObject({ seat: LEFT, trigger: 'blindZeroSaved' });
  });

  it('a made blind zero gets its own deal quote', () => {
    const g: GameState = createGame({ partnerId: 'privateeye', rules: rules({ blindGoZero: true }), seed: 2 });
    const deal = {
      deal: 1,
      usPromise: 5,
      usWon: 5,
      themPromise: 6,
      themWon: 6,
      usPoints: 250,
      themPoints: 60,
      usExtras: 0,
      themExtras: 0,
      goZeroDeltaUs: 200,
      goZeroDeltaThem: 0,
      seatWon: [5, 3, 0, 3],
      blindZeros: [false, false, true, false],
      partnerPromise: 0,
      playerPromise: 3,
      partnerWon: 0,
    };
    expect(g.rules.blindGoZero).toBe(true);
    expect(dealTalk(deal, [5, 3, 0, 3]).partnerTrigger).toBe('blindZeroMade');
  });
});

describe('rules snapshot', () => {
  it('a game keeps the rules it started with, deal after deal', () => {
    const g = createGame({ partnerId: 'oldman', rules: rules({ extras: 'off', firstRoundClub: true }), seed: 9 });
    expect(g.rules).toEqual(rules({ extras: 'off', firstRoundClub: true }));
  });

  it('no rules passed → standard rules', () => {
    const g = createGame({ partnerId: 'oldman', seed: 9 });
    expect(g.rules).toEqual(DEFAULT_HOUSE_RULES);
    expect(g.blindZeros).toEqual([false, false, false, false]);
  });
});
