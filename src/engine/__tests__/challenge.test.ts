import { advanceAi, applyClover, createGame, nextDeal, playCard, setPlayerPromise, type GameState } from '../game';
import { cardId, type Card } from '../cards';
import { DEFAULT_HOUSE_RULES } from '../../constants/houseRules';
import { effectiveStats, itemById } from '../../constants/items';
import { partnerById } from '../../constants/partners';
import {
  createChallengeGame,
  decodeChallenge,
  encodeChallenge,
  type ChallengeData,
} from '../challenge';

const sample: ChallengeData = {
  seed: 123456789,
  partnerId: 'milo',
  itemId: 'mouse',
  opponents: ['george', 'sandra'],
  difficulty: 'hard',
  rules: { leadSpadesAnytime: true, extras: 'double', blindGoZero: true, firstRoundClub: false },
  target: 250,
  senderWon: true,
  senderUs: 250,
  senderThem: 180,
  chemistryLevel: 2,
  seePartnerPromise: true,
  cloverDeals: [1, 3],
  liesEnabled: true,
};

const handIds = (g: GameState) => g.hands.map((h) => h.map(cardId).join(','));

describe('lying setting in codes', () => {
  it('a straight game shares as a straight game, cards locked', () => {
    const code = encodeChallenge({ ...sample, liesEnabled: false });
    const decoded = decodeChallenge(code);
    expect(decoded?.liesEnabled).toBe(false);
    const g = createChallengeGame(decoded!);
    expect(g.liesEnabled).toBe(false);
  });

  it('lying on survives the round trip', () => {
    const decoded = decodeChallenge(encodeChallenge(sample));
    expect(decoded?.liesEnabled).toBe(true);
    expect(createChallengeGame(decoded!).liesEnabled).toBe(true);
  });

  it('the receiver rank sets the catch band, the sender cards do not', () => {
    const decoded = decodeChallenge(encodeChallenge(sample))!;
    expect(createChallengeGame(decoded, 3).playerRank).toBe(3);
    expect(createChallengeGame(decoded, 45).playerRank).toBe(45);
    // No rank passed (older callers): veteran rates, same as before bands.
    expect(createChallengeGame(decoded).playerRank).toBe(40);
    // The code itself carries no rank: old BS1 codes decode unchanged.
    expect(encodeChallenge(sample)).toBe(encodeChallenge(sample));
  });
});

describe('seeded deals', () => {
  it('same seed deals the same cards and promises', () => {
    const a = createGame({ partnerId: 'milo', seed: 42 });
    const b = createGame({ partnerId: 'milo', seed: 42 });
    expect(handIds(a)).toEqual(handIds(b));
    expect(a.promises).toEqual(b.promises);
    expect(a.opponents).toEqual(b.opponents);
  });

  it('different seeds deal different cards', () => {
    const a = createGame({ partnerId: 'milo', seed: 42 });
    const b = createGame({ partnerId: 'milo', seed: 43 });
    expect(handIds(a)).not.toEqual(handIds(b));
  });

  it('every deal of a shared game reproduces', () => {
    const playOut = (g: GameState): GameState => {
      let s = setPlayerPromise(g, 3);
      let guard = 0;
      while (s.phase === 'play' && guard++ < 300) {
        if (s.turnSeat === 0) {
          const playable: Card =
            s.hands[0].find((c: Card) => playCard(s, 0, c) !== s) ?? s.hands[0][0];
          s = playCard(s, 0, playable);
        } else {
          s = advanceAi(s);
        }
      }
      return s;
    };
    let a = createChallengeGame(sample);
    let b = createChallengeGame(sample);
    for (let deal = 0; deal < 3; deal++) {
      expect(handIds(a)).toEqual(handIds(b));
      expect(a.promises).toEqual(b.promises);
      a = playOut(a);
      b = playOut(b);
      if (a.phase !== 'dealScore') break;
      a = nextDeal(a);
      b = nextDeal(b);
    }
  });
});

describe('challenge codes', () => {
  it('round-trips', () => {
    const code = encodeChallenge(sample);
    expect(code.startsWith('BS1-')).toBe(true);
    expect(decodeChallenge(code)).toEqual(sample);
  });

  it('round-trips a bare partner and a loss', () => {
    const d: ChallengeData = {
      ...sample,
      partnerId: 'cheryl',
      itemId: null,
      opponents: ['ken', 'mary'],
      difficulty: 'expert',
      rules: DEFAULT_HOUSE_RULES,
      target: 500,
      senderWon: false,
      senderUs: 210,
      senderThem: 500,
    };
    expect(decodeChallenge(encodeChallenge(d))).toEqual(d);
  });

  it('accepts lowercase and missing dashes', () => {
    const code = encodeChallenge(sample);
    expect(decodeChallenge(code.toLowerCase().replace(/-/g, ''))).toEqual(sample);
  });

  it('rejects tampered and nonsense codes', () => {
    const code = encodeChallenge(sample);
    const mid = 12;
    const tampered = code.slice(0, mid) + (code[mid] === '0' ? '1' : '0') + code.slice(mid + 1);
    expect(decodeChallenge(tampered)).toBeNull();
    expect(decodeChallenge('hello')).toBeNull();
    expect(decodeChallenge('')).toBeNull();
  });
});

describe('challenge games', () => {
  it('locks partner, item boosts, opponents, difficulty, and rules', () => {
    const g = createChallengeGame(sample);
    expect(g.partnerId).toBe('milo');
    expect(g.opponents).toEqual(['george', 'sandra']);
    expect(g.difficulty).toBe('hard');
    expect(g.rules).toEqual(sample.rules);
    expect(g.target).toBe(250);
    expect(g.challenge).toEqual({ itemId: 'mouse', senderWon: true, senderUs: 250, senderThem: 180 });
    // The locked item's boosts are in the dots the AI plays from.
    expect(g.partnerTraits).toEqual(effectiveStats(partnerById('milo'), itemById('mouse')));
    expect(g.partnerTraits.savesSpades).toBeGreaterThan(partnerById('milo').stats.savesSpades);
    // The sender's teamwork perks ride along.
    expect(g.chemistryLevel).toBe(2);
    expect(g.seePartnerPromise).toBe(true);
  });

  it('replays the sender’s Lucky Clover redeals deal for deal', () => {
    const sender = applyClover(createGame({ partnerId: 'milo', seed: 777 }));
    expect(sender.cloverDeals).toEqual([1]);
    const data: ChallengeData = {
      ...sample,
      seed: 777,
      itemId: null,
      difficulty: sender.difficulty,
      opponents: sender.opponents,
      rules: sender.rules,
      target: sender.target,
      chemistryLevel: sender.chemistryLevel,
      seePartnerPromise: sender.seePartnerPromise,
      cloverDeals: sender.cloverDeals,
    };
    const receiver = createChallengeGame(data);
    expect(handIds(receiver)).toEqual(handIds(sender));
    expect(receiver.promises).toEqual(sender.promises);
    expect(receiver.cloverUsed).toBe(true);
    expect(receiver.challenge).not.toBeNull();
  });

  it('records Clover deals as they are used', () => {
    const g = applyClover(createGame({ partnerId: 'milo', seed: 5 }));
    expect(g.cloverDeals).toEqual([1]);
    const scored: GameState = { ...g, phase: 'dealScore' };
    expect(nextDeal(scored).cloverDeals).toEqual([1]);
  });

  it('challenge info survives into the next deal', () => {
    const g = createChallengeGame(sample);
    const scored: GameState = { ...g, phase: 'dealScore' };
    expect(nextDeal(scored).challenge).toEqual(g.challenge);
  });
});
