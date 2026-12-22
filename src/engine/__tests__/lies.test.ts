// The lie system: Sneaky Sunglasses lies, the Private Eye catching them,
// The Monster's one uncatchable lie, The Tell's proven-void flags, and
// the heart loss a catch costs.
import {
  LEFT,
  PARTNER,
  RIGHT,
  YOU,
  applyClover,
  applySunglasses,
  challengeLie,
  createGame,
  isLie,
  nextDeal,
  playAiTurn,
  playCard,
  playSeatWithAi,
  playerCatchChance,
  setPlayerPromise,
  strictLegalForTurn,
  type GameState,
} from '../game';
import { parseCard } from '../cards';
import { BALANCED } from '../ai';

// You lead; you hold spades, hearts and one club; spades aren't open yet.
// Leading the Ace of spades under the sunglasses is a lie.
const hands = () =>
  [
    ['AS', 'KS', '2H', '3H', '4H', '5H', '6H', '7H', '8H', '9H', '10H', 'JH', '2C'],
    ['3C', '4C', '5C', '6C', '7C', '8C', '9C', '10C', 'JC', 'QC', 'KC', 'AC', '2D'],
    ['3D', '4D', '5D', '6D', '7D', '8D', '9D', '10D', 'JD', 'QD', 'KD', 'AD', 'QH'],
    ['2S', '3S', '4S', '5S', '6S', '7S', '8S', '9S', '10S', 'JS', 'QS', 'KH', 'AH'],
  ].map((h) => h.map(parseCard));

const start = (seed: number, partnerId = 'oldman', opponents: [string, string] = ['privateeye', 'mary'], difficulty: 'easy' | 'normal' | 'hard' | 'expert' = 'hard'): GameState =>
  setPlayerPromise(createGame({ partnerId, seed, fixedHands: hands(), dealerSeat: 3, opponents, difficulty }), 3);

/** First seed (from 1) whose opening lie gets the wanted outcome. */
const seedFor = (wantCaught: boolean, partnerId = 'oldman', opponents: [string, string] = ['privateeye', 'mary']): number => {
  for (let seed = 1; seed <= 1000; seed++) {
    const on = applySunglasses(start(seed, partnerId, opponents));
    const after = playCard(on, YOU, parseCard('AS'));
    if ((after.caughtLie !== null) === wantCaught) return seed;
  }
  throw new Error('no seed found');
};

describe('player catch chance', () => {
  it('is 20% on Hard and 30% on Expert, sharpened by the Eye across, blunted as partner', () => {
    expect(playerCatchChance(start(7, 'oldman', ['mary', 'ken']))).toBe(0.2);
    expect(playerCatchChance(start(7))).toBe(0.3);
    expect(playerCatchChance(start(7, 'privateeye', ['mary', 'ken']))).toBe(0.1);
    expect(playerCatchChance(start(7, 'oldman', ['mary', 'ken'], 'expert'))).toBe(0.3);
    expect(playerCatchChance(start(7, 'oldman', ['privateeye', 'mary'], 'expert'))).toBe(0.4);
    expect(playerCatchChance(start(7, 'privateeye', ['mary', 'ken'], 'expert'))).toBe(0.2);
  });

  it('falls as rank rises: new liars are caught about half the time', () => {
    const atRank = (rank: number, difficulty: 'hard' | 'expert' = 'hard', opponents: [string, string] = ['mary', 'ken']) =>
      playerCatchChance(setPlayerPromise(createGame({ partnerId: 'oldman', seed: 7, fixedHands: hands(), dealerSeat: 3, opponents, difficulty, playerRank: rank }), 3));
    // Hard bands drop every two ranks: 50 / 45 / 40 / 35 / 30 / 25 / 20,
    // reaching the veteran 20% at rank 13, before the Expert floor.
    expect(atRank(1)).toBe(0.5);
    expect(atRank(2)).toBe(0.5);
    expect(atRank(3)).toBe(0.45);
    expect(atRank(4)).toBe(0.45);
    expect(atRank(5)).toBe(0.4);
    expect(atRank(6)).toBe(0.4);
    expect(atRank(7)).toBe(0.35);
    expect(atRank(8)).toBe(0.35);
    expect(atRank(9)).toBe(0.3);
    expect(atRank(10)).toBe(0.3);
    expect(atRank(11)).toBe(0.25);
    expect(atRank(12)).toBe(0.25);
    expect(atRank(13)).toBe(0.2);
    expect(atRank(14)).toBe(0.2);
    expect(atRank(40)).toBe(0.2);
    expect(atRank(50)).toBe(0.2);
    // Expert runs 10 points higher in every band.
    expect(atRank(1, 'expert')).toBe(0.6);
    expect(atRank(12, 'expert')).toBe(0.35);
    expect(atRank(17, 'expert')).toBe(0.3);
    expect(atRank(40, 'expert')).toBe(0.3);
    // The Eye still shifts the band, and sunglasses still halve it.
    expect(atRank(1, 'hard', ['privateeye', 'mary'])).toBe(0.6);
    const rank1 = setPlayerPromise(createGame({ partnerId: 'oldman', seed: 7, fixedHands: hands(), dealerSeat: 3, opponents: ['mary', 'ken'], difficulty: 'hard', playerRank: 1 }), 3);
    expect(playerCatchChance(applySunglasses(rank1))).toBe(0.25);
    // The rank rides along to the next deal.
    expect(nextDeal({ ...rank1, phase: 'dealScore' }).playerRank).toBe(1);
  });

  it('rank band edges: Eye clamp at the top, partner blunting, Clover carry', () => {
    const atRank = (rank: number, difficulty: 'hard' | 'expert', partnerId: string, opponents: [string, string]) =>
      playerCatchChance(setPlayerPromise(createGame({ partnerId, seed: 7, fixedHands: hands(), dealerSeat: 3, opponents, difficulty, playerRank: rank }), 3));
    // The ceiling is 70%, so the Eye across sharpens every band:
    // Expert rank 1-2 base 60% + 10 = 70%; rank 7-8 base 45% + 10 = 55%.
    expect(atRank(1, 'expert', 'oldman', ['privateeye', 'mary'])).toBe(0.7);
    expect(atRank(7, 'expert', 'oldman', ['privateeye', 'mary'])).toBe(0.55);
    // The Eye as partner blunts the band by 10 points.
    expect(atRank(1, 'hard', 'privateeye', ['mary', 'ken'])).toBe(0.4);
    expect(atRank(3, 'expert', 'privateeye', ['mary', 'ken'])).toBe(0.45);
    // Sunglasses halve after the Eye shift and the cap.
    const capped = setPlayerPromise(createGame({ partnerId: 'oldman', seed: 7, fixedHands: hands(), dealerSeat: 3, opponents: ['privateeye', 'mary'], difficulty: 'expert', playerRank: 2 }), 3);
    expect(playerCatchChance(applySunglasses(capped))).toBe(0.35);
    // A Lucky Clover redeal keeps the rank snapshot from game start.
    const clovered = applyClover(createGame({ partnerId: 'oldman', seed: 7, difficulty: 'hard', playerRank: 3 }));
    expect(clovered.playerRank).toBe(3);
    expect(playerCatchChance(setPlayerPromise(clovered, 3))).toBe(0.45);
  });

  it('is halved by Sneaky Sunglasses and zero on Easy/Normal or with lying off', () => {
    expect(playerCatchChance(applySunglasses(start(7)))).toBe(0.15);
    expect(playerCatchChance(start(7, 'oldman', ['privateeye', 'mary'], 'normal'))).toBe(0);
    expect(playerCatchChance(start(7, 'oldman', ['privateeye', 'mary'], 'easy'))).toBe(0);
    const off = setPlayerPromise(createGame({ partnerId: 'oldman', seed: 7, fixedHands: hands(), dealerSeat: 3, opponents: ['privateeye', 'mary'], difficulty: 'hard', liesEnabled: false }), 3);
    expect(playerCatchChance(off)).toBe(0);
  });
});

describe('free player lies on Hard/Expert', () => {
  it('accepts an off-rules card without sunglasses (caught or played, never refused)', () => {
    const g = start(7);
    const AS = parseCard('AS');
    expect(isLie(g, AS)).toBe(true);
    const after = playCard(g, YOU, AS);
    expect(after).not.toBe(g);
    expect(after.caughtLie !== null || after.currentPlays[0]?.card.suit === 'S').toBe(true);
  });

  it('keeps Easy/Normal locked: the same card is refused, sunglasses or not', () => {
    const g = start(7, 'oldman', ['privateeye', 'mary'], 'normal');
    expect(playCard(g, YOU, parseCard('AS'))).toBe(g);
    const on = applySunglasses(g);
    expect(playCard(on, YOU, parseCard('AS'))).toBe(on);
  });

  it('locks again on Hard when lying is turned off', () => {
    const off = setPlayerPromise(createGame({ partnerId: 'oldman', seed: 7, fixedHands: hands(), dealerSeat: 3, opponents: ['privateeye', 'mary'], difficulty: 'hard', liesEnabled: false }), 3);
    expect(playCard(off, YOU, parseCard('AS'))).toBe(off);
  });

  it('can be caught without the Private Eye at the table', () => {
    let caught = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const after = playCard(start(seed, 'oldman', ['mary', 'ken']), YOU, parseCard('AS'));
      if (after.caughtLie) caught++;
    }
    expect(caught).toBeGreaterThan(0);
  });
});

describe('caught lies', () => {
  it('hands the card back, blocks a second lie, and a legal card settles it', () => {
    const on = applySunglasses(start(seedFor(true)));
    const AS = parseCard('AS');
    expect(isLie(on, AS)).toBe(true);
    const caught = playCard(on, YOU, AS);
    expect(caught.caughtLie).toEqual({ id: 1, card: AS, byPartner: false });
    expect(caught.liesCaught).toBe(1);
    // Getting caught costs the team 10 points, banked with the call tally.
    expect(caught.challengeBonus.us).toBe(-10);
    // The card is back in your hand; nothing was played.
    expect(caught.hands[YOU]).toHaveLength(13);
    expect(caught.currentPlays).toHaveLength(0);
    expect(caught.turnSeat).toBe(YOU);
    // No second lie while the catch is fresh — the Eye is watching.
    expect(playCard(caught, YOU, parseCard('KS'))).toBe(caught);
    // A card that follows the rules plays, and the catch clears.
    const legal = strictLegalForTurn(caught)[0];
    const played = playCard(caught, YOU, legal);
    expect(played).not.toBe(caught);
    expect(played.caughtLie).toBeNull();
    expect(played.currentPlays[0].card).toEqual(legal);
    expect(played.liesCaught).toBe(1);
  });

  it('lets an uncaught lie play through', () => {
    const on = applySunglasses(start(seedFor(false)));
    const played = playCard(on, YOU, parseCard('AS'));
    expect(played.caughtLie).toBeNull();
    expect(played.currentPlays[0].card).toEqual(parseCard('AS'));
    expect(played.spadesBroken).toBe(true);
  });

  it('catches less often with sunglasses on than without', () => {
    let bare = 0;
    let shaded = 0;
    for (let seed = 1; seed <= 200; seed++) {
      if (playCard(start(seed), YOU, parseCard('AS')).caughtLie) bare++;
      if (playCard(applySunglasses(start(seed)), YOU, parseCard('AS')).caughtLie) shaded++;
    }
    expect(bare).toBeGreaterThan(0);
    expect(shaded).toBeLessThan(bare);
  });

  it('marks a partner catch as byPartner', () => {
    const seed = seedFor(true, 'privateeye', ['mary', 'ken']);
    const on = applySunglasses(start(seed, 'privateeye', ['mary', 'ken']));
    const caught = playCard(on, YOU, parseCard('AS'));
    expect(caught.caughtLie?.byPartner).toBe(true);
  });

  it('keeps the catch count across deals', () => {
    const on = applySunglasses(start(seedFor(true)));
    const caught = playCard(on, YOU, parseCard('AS'));
    const next = nextDeal({ ...caught, phase: 'dealScore' });
    expect(next.liesCaught).toBe(1);
    expect(next.caughtLie).toBeNull();
  });
});

describe("The Monster's lie", () => {
  // Hearts led by the left opponent with the King; the Monster plays last.
  // It holds the Queen (following suit loses) and the 2 of spades
  // (sneaking it wins, and nobody can overtrump the last seat).
  const monsterTurn = (over: Partial<GameState> = {}): GameState => {
    const g = start(7, 'monster', ['mary', 'ken']);
    const monsterHand = ['QH', '2S', '3D', '4D', '5D', '6D', '7D', '8D', '9D', '10D', 'JD', 'QD', 'KD'].map(parseCard);
    return {
      ...g,
      hands: g.hands.map((h, i) => (i === PARTNER ? monsterHand : h)),
      promises: [3, 3, 3, 3],
      currentPlays: [
        { seat: LEFT, card: parseCard('KH') },
        { seat: YOU, card: parseCard('3H') },
        { seat: RIGHT, card: parseCard('4H') },
      ],
      turnSeat: PARTNER,
      ...over,
    };
  };
  const monsterPlayer = { traits: BALANCED, skill: 'expert' as const };

  it('sneaks a spade in once and takes the round', () => {
    const g = monsterTurn();
    const after = playSeatWithAi(g, PARTNER, monsterPlayer);
    expect(after.monsterLieUsed).toBe(true);
    expect(after.lastRoundWinner).toBe(PARTNER);
  });

  it('does not lie twice in a deal, and the lie is ready again next deal', () => {
    const g = monsterTurn({ monsterLieUsed: true });
    const after = playSeatWithAi(g, PARTNER, monsterPlayer);
    expect(after.lastRoundWinner).toBe(LEFT); // followed suit with the Queen
    const next = nextDeal({ ...after, phase: 'dealScore' });
    expect(next.monsterLieUsed).toBe(false);
  });

  it('does not lie when following suit already wins', () => {
    const g = monsterTurn({
      currentPlays: [
        { seat: LEFT, card: parseCard('9H') },
        { seat: YOU, card: parseCard('3H') },
        { seat: RIGHT, card: parseCard('4H') },
      ],
    });
    const after = playSeatWithAi(g, PARTNER, monsterPlayer);
    expect(after.monsterLieUsed).toBe(false);
    expect(after.lastRoundWinner).toBe(PARTNER); // the Queen took it fairly
  });

  it('does not lie while its own go-zero is clean', () => {
    const g = monsterTurn({ promises: [3, 3, 0, 3] });
    const after = playSeatWithAi(g, PARTNER, monsterPlayer);
    expect(after.monsterLieUsed).toBe(false);
    expect(after.lastRoundWinner).toBe(LEFT);
  });
});


// Expert opponents cut and dump while holding the led suit; the player
// can call it out before the next card lands.
const lieHands = (rightVoid: boolean) =>
  [
    ['AH', '2C', '3C', '4C', '5C', '6C', '7C', '8C', '9C', '10C', 'JC', 'QC', 'KC'],
    ['2H', '2D', '3D', '4D', '5D', '6D', '7D', '8D', '9D', '10D', 'JD', 'QD', 'KD'],
    ['3H', '4S', '5S', '6S', '7S', '8S', '9S', '10S', 'JS', 'QS', 'KS', 'AS', 'AD'],
    rightVoid
      ? ['3S', '4H', '5H', '6H', '7H', '8H', '9H', '10H', 'JH', 'KH', '2S', 'AC', '2D']
      : ['QH', '3S', '4H', '5H', '6H', '7H', '8H', '9H', '10H', 'JH', 'KH', 'AC'],
  ].map((h) => h.map(parseCard));

const playToRight = (rightVoid: boolean, seed = 7): GameState => {
  let g = setPlayerPromise(
    createGame({ partnerId: 'oldman', seed, fixedHands: lieHands(rightVoid), dealerSeat: 3, difficulty: 'expert' }),
    3,
  );
  g = playCard(g, YOU, parseCard('AH'));
  g = playAiTurn(g);
  g = playAiTurn(g);
  return g;
};

describe('opponent lies and challenges', () => {
  // Left holds the Queen of hearts and the Queen of spades. You lead the
  // Ace of hearts; following loses, so an Expert Left may cut in with the
  // spade. The King and Ace of spades are already played, so the Queen is
  // unbeatable. Challenges only work mid-round: you cannot call a
  // previous round.
  const leftLieHands = [
    ['AH', '2C', '3C', '4C', '5C', '6C', '7C', '8C', '9C', '10C', 'JC', 'QC', 'KC'],
    ['QH', 'QS', '4H', '5H', '6H', '7H', '8H', '9H', '10H', 'JH', 'KH', '2D', '3D'],
    ['3H', '4S', '5S', '6S', '7S', '8S', '9S', '10S', 'JS', 'AD', '4D', '5D', '6D'],
    ['2H', '3S', '7D', '8D', '9D', '10D', 'JD', 'QD', 'KD', 'AC', '2S', '4H', '5H'],
  ].map((h) => h.map(parseCard));
  const playToLeft = (seed: number): GameState => {
    let g = setPlayerPromise(
      createGame({ partnerId: 'oldman', seed, fixedHands: leftLieHands, dealerSeat: 3, difficulty: 'expert' }),
      3,
    );
    g = { ...g, playedCards: [parseCard('KS'), parseCard('AS')] };
    return playCard(g, YOU, parseCard('AH'));
  };

  it('an Expert opponent cuts while holding the led suit, and a call catches it', () => {
    let g: GameState | null = null;
    for (let seed = 1; seed <= 60; seed++) {
      const tryG = playAiTurn(playToLeft(seed));
      if (tryG.challengeable?.wasLie && tryG.challengeable.seat === LEFT) {
        g = tryG;
        break;
      }
    }
    expect(g).not.toBeNull();
    g = g as GameState;
    expect(g.currentPlays.some((p) => p.seat === LEFT && p.card.suit === 'S')).toBe(true);
    const caught = challengeLie(g);
    expect(caught.challengeBonus.us).toBe(10);
    expect(caught.turnSeat).toBe(LEFT);
    expect(caught.hands[LEFT].some((c) => c.suit === 'S' && c.rank === 12)).toBe(true);
    expect(caught.currentPlays.some((p) => p.seat === LEFT)).toBe(false);
    // The replay must follow suit.
    const replayed = playAiTurn(caught);
    expect(replayed.currentPlays.some((p) => p.seat === LEFT && p.card.suit === 'H')).toBe(true);
  });

  it('with lying turned off, opponents never lie and nothing is challengeable', () => {
    for (let seed = 1; seed <= 60; seed++) {
      let g = setPlayerPromise(
        createGame({ partnerId: 'oldman', seed, fixedHands: leftLieHands, dealerSeat: 3, difficulty: 'expert', liesEnabled: false }),
        3,
      );
      g = { ...g, playedCards: [parseCard('KS'), parseCard('AS')] };
      g = playAiTurn(playCard(g, YOU, parseCard('AH')));
      expect(g.challengeable).toBeNull();
      // Left followed suit legally: no spade while holding hearts.
      const leftPlay = g.currentPlays.find((p) => p.seat === LEFT);
      expect(leftPlay?.card.suit).toBe('H');
      expect(g.oppLieUsed).toEqual([0, 0]);
      expect(g.oppDumpUsed).toEqual([0, 0]);
    }
  });

  it('a wrong call costs 10 and the panel keeps showing that deal', () => {
    // Left is genuinely out of hearts here: the spade is honest.
    const voidHands = [
      ['AH', '2C', '3C', '4C', '5C', '6C', '7C', '8C', '9C', '10C', 'JC', 'QC', 'KC'],
      ['QS', '4C', '5C', '6C', '7C', '8C', '9C', '10C', 'JC', 'QC', 'KC', '2D', '3D'],
      ['3H', '4S', '5S', '6S', '7S', '8S', '9S', '10S', 'JS', 'AD', '4D', '5D', '6D'],
      ['2H', '3S', '7D', '8D', '9D', '10D', 'JD', 'QD', 'KD', 'AC', '2S', '4H', '5H'],
    ].map((h) => h.map(parseCard));
    let g = setPlayerPromise(
      createGame({ partnerId: 'oldman', seed: 7, fixedHands: voidHands, dealerSeat: 3, difficulty: 'expert' }),
      3,
    );
    g = playCard(g, YOU, parseCard('AH'));
    g = playAiTurn(g);
    expect(g.challengeable).not.toBeNull();
    expect(g.challengeable?.wasLie).toBe(false);
    const wrong = challengeLie(g);
    expect(wrong.challengeBonus.us).toBe(-10);
    expect(wrong.challengeClosed).toBe(false);
    expect(wrong.challengeable).toBeNull();
    // A later off-suit play that deal is callable again.
    const again = challengeLie({ ...wrong, challengeable: g.challengeable });
    expect(again.challengeBonus.us).toBe(-20);
  });

  it('an off-suit play that closes the round stays callable until the next lead', () => {
    // Right is void in hearts and trumps in last. The prompt pauses the
    // game, so the call is still open; letting it go closes it.
    const voidRight = [
      ['AH', '2C', '3C', '4C', '5C', '6C', '7C', '8C', '9C', '10C', 'JC', 'QC', 'KC'],
      ['2H', '2D', '3D', '4D', '5D', '6D', '7D', '8D', '9D', '10D', 'JD', 'QD', 'KD'],
      ['3H', '4S', '5S', '6S', '7S', '8S', '9S', '10S', 'JS', 'QS', 'KS', 'AS', 'AD'],
      ['3S', '4C', '5C', '6C', '7C', '8C', '9C', '10C', 'JC', 'QC', 'KC', 'AC', '2S'],
    ].map((h) => h.map(parseCard));
    let g = setPlayerPromise(
      createGame({ partnerId: 'oldman', seed: 7, fixedHands: voidRight, dealerSeat: 3, difficulty: 'expert' }),
      3,
    );
    g = playCard(g, YOU, parseCard('AH'));
    g = playAiTurn(g);
    g = playAiTurn(g);
    g = playAiTurn(g);
    expect(g.currentPlays).toHaveLength(0);
    expect(g.challengeable?.seat).toBe(RIGHT);
    expect(g.challengeable?.wasLie).toBe(false);
  });

  it('Little Kay lies for your team and may be caught', () => {
    const kayHands = [
      ['2H', '2S', '4S', '5S', '6S', '7S', '8S', '9S', '10S', 'JS', 'QS', 'KS', 'AS'],
      ['3H', '2C', '3C', '4C', '5C', '6C', '7C', '8C', '9C', '10C', 'JC', 'QC', 'KC'],
      ['QH', '3S', '4H', '5H', '6H', '7H', '8H', '9H', '10H', 'JH', 'KH', 'AC'],
      ['AH', '2D', '3D', '4D', '5D', '6D', '7D', '8D', '9D', '10D', 'JD', 'QD', 'KD'],
    ].map((h) => h.map(parseCard));
    let sawLie = false;
    for (let seed = 1; seed <= 40 && !sawLie; seed++) {
      let g = setPlayerPromise(
        createGame({ partnerId: 'kay', seed, fixedHands: kayHands, dealerSeat: 2, difficulty: 'hard' }),
        3,
      );
      // Right leads the Ace of hearts; you and Left duck low; Kay is last.
      g = { ...g, promises: [3, 2, 3, 2] };
      g = playCard(g, RIGHT, parseCard('AH'));
      if (g.turnSeat !== YOU) continue;
      g = playCard(g, YOU, parseCard('2H'));
      g = playAiTurn(g);
      if (g.turnSeat !== PARTNER) continue;
      g = playAiTurn(g);
      if (g.kayLieUsed || g.kayCaught) {
        sawLie = true;
        if (g.kayCaught) {
          expect(g.challengeBonus.us).toBe(-10);
          expect(g.kayLieBanned).toBe(true);
        } else {
          expect(g.lastRoundPlays.some((p) => p.seat === PARTNER && p.card.suit === 'S')).toBe(true);
        }
      }
    }
    expect(sawLie).toBe(true);
  });

  it('Ms. Cheryl bends one rule a game and rarely gets caught', () => {
    const cherylHands = [
      ['2H', '2S', '4S', '5S', '6S', '7S', '8S', '9S', '10S', 'JS', 'QS', 'KS', 'AS'],
      ['3H', '2C', '3C', '4C', '5C', '6C', '7C', '8C', '9C', '10C', 'JC', 'QC', 'KC'],
      ['QH', '3S', '4H', '5H', '6H', '7H', '8H', '9H', '10H', 'JH', 'KH', 'AC'],
      ['AH', '2D', '3D', '4D', '5D', '6D', '7D', '8D', '9D', '10D', 'JD', 'QD', 'KD'],
    ].map((h) => h.map(parseCard));
    let g = setPlayerPromise(
      createGame({ partnerId: 'cheryl', seed: 3, fixedHands: cherylHands, dealerSeat: 2, difficulty: 'expert' }),
      3,
    );
    g = { ...g, promises: [3, 2, 3, 2] };
    g = playCard(g, RIGHT, parseCard('AH'));
    g = playCard(g, YOU, parseCard('2H'));
    g = playAiTurn(g);
    expect(g.turnSeat).toBe(PARTNER);
    g = playAiTurn(g);
    expect(g.cherylLieUsed).toBe(true);
    if (g.cherylCaught) {
      expect(g.challengeBonus.us).toBe(-10);
    } else {
      expect(g.lastRoundPlays.some((p) => p.seat === PARTNER && p.card.suit === 'S')).toBe(true);
    }
    // Once a game: the flag carries across deals.
    const carried = nextDeal({ ...g, phase: 'dealScore' as const });
    expect(carried.cherylLieUsed).toBe(true);
  });

  it('Kay, Cheryl, and the Monster lie to cover your go-zero', () => {
    const coverHands = [
      ['KH', '2S', '4S', '5S', '6S', '7S', '8S', '9S', '10S', 'JS', 'QS', 'KS', 'AS'],
      ['3H', '2C', '3C', '4C', '5C', '6C', '7C', '8C', '9C', '10C', 'JC', 'QC', 'KC'],
      ['QH', '3S', '4H', '5H', '6H', '7H', '8H', '9H', '10H', 'JH', 'AC', '2D'],
      ['2H', 'AH', '3D', '4D', '5D', '6D', '7D', '8D', '9D', '10D', 'JD', 'QD', 'KD'],
    ].map((h) => h.map(parseCard));
    for (const partnerId of ['kay', 'cheryl', 'monster']) {
      let g = setPlayerPromise(
        createGame({ partnerId, seed: 5, fixedHands: coverHands, dealerSeat: 2, difficulty: 'hard' }),
        0,
      );
      g = { ...g, promises: [0, 2, 3, 2] };
      g = playCard(g, RIGHT, parseCard('2H'));
      g = playCard(g, YOU, parseCard('KH'));
      g = playAiTurn(g);
      expect(g.turnSeat).toBe(PARTNER);
      g = playAiTurn(g);
      // The partner trumped in with the 3 of spades to take the round off
      // your King, covering your zero (or was caught trying).
      const covered = g.lastRoundPlays.some((p) => p.seat === PARTNER && p.card.suit === 'S');
      const caught = partnerId === 'kay' ? !!g.kayCaught : partnerId === 'cheryl' ? !!g.cherylCaught : false;
      expect(covered || caught).toBe(true);
      if (covered) expect(g.wonRounds[YOU]).toBe(0);
    }
  });
});

describe('who the player may call bluff on', () => {
  // You lead clubs, Left follows, the across seat plays off-suit diamonds.
  const offSuitHands = () =>
    [
      ['AC', '2H', '3H', '4H', '5H', '6H', '7H', '8H', '9H', '10H', 'JH', 'QH', 'KH'],
      ['2C', '2D', '3D', '4D', '5D', '6D', '7D', '8D', '9D', '10D', 'QD', 'KD', 'AD'],
      ['JD', '2S', '3S', '4S', '5S', '6S', '7S', '8S', '9S', '10S', 'JS', 'QS', 'KS'],
      ['3C', '4C', '5C', '6C', '7C', '8C', '9C', '10C', 'JC', 'QC', 'KC', 'AH', 'AS'],
    ].map((h) => h.map(parseCard));
  const playToAcross = (solo: boolean): GameState => {
    let g = setPlayerPromise(
      createGame({ partnerId: 'nick', seed: 7, fixedHands: offSuitHands(), dealerSeat: 3, difficulty: 'expert', solo }),
      3,
    );
    g = playCard(g, YOU, parseCard('AC'));
    g = playCard(g, LEFT, parseCard('2C'));
    return playCard(g, PARTNER, parseCard('JD'));
  };

  it('partner mode: your partner playing off-suit is never challengeable', () => {
    const g = playToAcross(false);
    expect(g.currentPlays.some((p) => p.seat === PARTNER)).toBe(true);
    expect(g.challengeable).toBeNull();
  });

  it('solo mode: the across opponent playing off-suit is challengeable', () => {
    const g = playToAcross(true);
    expect(g.challengeable?.seat).toBe(PARTNER);
    expect(g.challengeable?.wasLie).toBe(false);
  });

  it('challengeLie refuses a partner-seat challenge in partner mode', () => {
    const g = playToAcross(false);
    const stale = {
      ...g,
      challengeable: { seat: PARTNER, card: parseCard('JD'), wasLie: true, ledSuit: 'C' as const, id: 999 },
    };
    const after = challengeLie(stale);
    expect(after.challengeable).toBeNull();
    expect(after.challengeBonus.us).toBe(g.challengeBonus.us);
  });
});
