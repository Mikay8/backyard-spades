// The lie system: Sneaky Sunglasses lies, the Private Eye catching them,
// The Monster's one uncatchable lie, The Tell's proven-void flags, and
// the heart loss a catch costs.
import {
  LEFT,
  PARTNER,
  RIGHT,
  YOU,
  applySunglasses,
  createGame,
  isLie,
  nextDeal,
  playCard,
  playSeatWithAi,
  privateEyeCatchChance,
  provenVoids,
  setPlayerPromise,
  strictLegalForTurn,
  type GameState,
} from '../game';
import { parseCard } from '../cards';
import { BALANCED } from '../ai';
import { EMPTY_PARTNER_STATS, applyCaughtLieHeartLoss, heartLossTargets } from '../../constants/chemistry';

// You lead; you hold spades, hearts and one club; spades aren't open yet.
// Leading the Ace of spades under the sunglasses is a lie.
const hands = () =>
  [
    ['AS', 'KS', '2H', '3H', '4H', '5H', '6H', '7H', '8H', '9H', '10H', 'JH', '2C'],
    ['3C', '4C', '5C', '6C', '7C', '8C', '9C', '10C', 'JC', 'QC', 'KC', 'AC', '2D'],
    ['3D', '4D', '5D', '6D', '7D', '8D', '9D', '10D', 'JD', 'QD', 'KD', 'AD', 'QH'],
    ['2S', '3S', '4S', '5S', '6S', '7S', '8S', '9S', '10S', 'JS', 'QS', 'KH', 'AH'],
  ].map((h) => h.map(parseCard));

const start = (seed: number, partnerId = 'oldman', opponents: [string, string] = ['privateeye', 'mary']): GameState =>
  setPlayerPromise(createGame({ partnerId, seed, fixedHands: hands(), dealerSeat: 3, opponents }), 3);

/** First seed (from 1) whose opening lie gets the wanted outcome. */
const seedFor = (wantCaught: boolean, partnerId = 'oldman', opponents: [string, string] = ['privateeye', 'mary']): number => {
  for (let seed = 1; seed <= 1000; seed++) {
    const on = applySunglasses(start(seed, partnerId, opponents));
    const after = playCard(on, YOU, parseCard('AS'));
    if ((after.caughtLie !== null) === wantCaught) return seed;
  }
  throw new Error('no seed found');
};

describe('Private Eye catch chance', () => {
  it('is 20% across the table, 5% as your partner, 0 without him', () => {
    expect(privateEyeCatchChance(start(7))).toBe(0.2);
    expect(privateEyeCatchChance(start(7, 'privateeye', ['mary', 'ken']))).toBe(0.05);
    expect(privateEyeCatchChance(start(7, 'oldman', ['mary', 'ken']))).toBe(0);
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

  it('never catches without the Private Eye at the table', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const on = applySunglasses(start(seed, 'oldman', ['mary', 'ken']));
      const played = playCard(on, YOU, parseCard('AS'));
      expect(played.caughtLie).toBeNull();
      expect(played.currentPlays[0].card).toEqual(parseCard('AS'));
    }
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

describe('The Tell (proven voids)', () => {
  it('flags seats that played off-suit, from finished rounds and the live one', () => {
    const g = start(7, 'privateeye', ['mary', 'ken']);
    const withRounds: GameState = {
      ...g,
      rounds: [
        [
          { seat: LEFT, card: parseCard('5H') },
          { seat: PARTNER, card: parseCard('3H') },
          { seat: RIGHT, card: parseCard('7C') },
          { seat: YOU, card: parseCard('9H') },
        ],
      ],
      currentPlays: [
        { seat: YOU, card: parseCard('4D') },
        { seat: LEFT, card: parseCard('2S') },
      ],
    };
    const voids = provenVoids(withRounds);
    expect(voids[RIGHT]).toEqual(['H']);
    expect(voids[LEFT]).toEqual(['D']);
    expect(voids[PARTNER]).toEqual([]);
  });

  it('never flags The Monster', () => {
    const g = start(7, 'monster', ['mary', 'ken']);
    const withRounds: GameState = {
      ...g,
      rounds: [
        [
          { seat: LEFT, card: parseCard('KH') },
          { seat: PARTNER, card: parseCard('2S') },
          { seat: RIGHT, card: parseCard('7H') },
          { seat: YOU, card: parseCard('9H') },
        ],
      ],
    };
    expect(provenVoids(withRounds)[PARTNER]).toEqual([]);
  });
});

describe('heart loss for a caught lie', () => {
  const stats = {
    oldman: { ...EMPTY_PARTNER_STATS, chemistry: 50 },
    becky: { ...EMPTY_PARTNER_STATS, chemistry: 30 },
    nick: { ...EMPTY_PARTNER_STATS, chemistry: 0 },
    kay: { ...EMPTY_PARTNER_STATS, chemistry: 10 },
  };

  it('takes one heart from the partner and table crew with chemistry, floored at 0', () => {
    const { partnerStats, losses } = applyCaughtLieHeartLoss(stats, 'oldman', ['becky', 'mary']);
    expect(losses).toEqual([
      { id: 'oldman', from: 50, to: 30 },
      { id: 'becky', from: 30, to: 10 },
    ]);
    expect(partnerStats.oldman.chemistry).toBe(30);
    // Neighbours (no record) and crew at 0 are untouched; input is unchanged.
    expect(stats.oldman.chemistry).toBe(50);
    const floored = applyCaughtLieHeartLoss(stats, 'kay', ['nick', 'mary']);
    expect(floored.losses).toEqual([{ id: 'kay', from: 10, to: 0 }]);
  });

  it('targets dedupe and skip ids without chemistry', () => {
    expect(heartLossTargets(stats, 'becky', ['becky', 'nick'])).toEqual(['becky']);
    expect(heartLossTargets(stats, 'milo', ['mary', 'ken'])).toEqual([]);
  });
});
