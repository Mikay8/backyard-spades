// Grandma the coach: promise guidance, per-round hints, recaps, scoring.
import { parseCard } from '../cards';
import {
  coachHint,
  coachPromiseLine,
  coachPromiseReaction,
  coachRecap,
  coachScoring,
  coachTracker,
  suggestedPromise,
  type CoachTerm,
} from '../coach';
import {
  LEFT,
  PARTNER,
  RIGHT,
  TUTORIAL_HANDS,
  YOU,
  createGame,
  legalForTurn,
  playAiTurn,
  playCard,
  setPlayerPromise,
  type GameState,
} from '../game';

const tutorialGame = (promise = 3): GameState => {
  const g = createGame({ partnerId: 'grandma', fixedHands: TUTORIAL_HANDS, seed: 7, target: 250, difficulty: 'easy' });
  const fixed = { ...g, promises: [null, 2, 4, 2] as (number | null)[] };
  return setPlayerPromise(fixed, promise);
};

describe('coach promise guidance', () => {
  it('suggests 3 for the tutorial hand and names the winners', () => {
    expect(suggestedPromise(TUTORIAL_HANDS[YOU])).toBe(3);
    const { line, suggested } = coachPromiseLine(TUTORIAL_HANDS[YOU]);
    expect(suggested).toBe(3);
    expect(line).toMatch(/Ace of spades/);
    expect(line).toMatch(/promise 3/);
  });
  it('reacts to bold, careful, and go-zero picks without blocking any', () => {
    expect(coachPromiseReaction(3, 3)).toMatch(/just what I’d have said/);
    expect(coachPromiseReaction(1, 3)).toMatch(/careful/);
    expect(coachPromiseReaction(6, 3)).toMatch(/Bold/);
    expect(coachPromiseReaction(0, 3)).toMatch(/Going zero/);
  });
});

describe('coach hints', () => {
  it('teaches follow suit on the first led round', () => {
    let g = tutorialGame();
    g = playCard(g, LEFT, parseCard('9H'));
    g = playCard(g, PARTNER, parseCard('4H'));
    g = playCard(g, RIGHT, parseCard('7H'));
    expect(g.turnSeat).toBe(YOU);
    const hint = coachHint(g, new Set<CoachTerm>());
    expect(hint).not.toBeNull();
    expect(hint?.card.suit).toBe('H');
    expect(hint?.line).toMatch(/following suit/);
    expect(hint?.term).toBe('followSuit');
  });
  it('tells you to play low when Grandma is winning the round', () => {
    let g = tutorialGame();
    g = playCard(g, LEFT, parseCard('9H'));
    g = playCard(g, PARTNER, parseCard('AH'));
    g = playCard(g, RIGHT, parseCard('7H'));
    const hint = coachHint(g, new Set<CoachTerm>(['followSuit']));
    expect(hint?.line).toMatch(/Grandma’s winning/);
    expect(hint?.card).toEqual(parseCard('3H'));
    expect(hint?.term).toBe('partner');
  });
  it('tracker counts down the team promise', () => {
    const g = tutorialGame();
    expect(coachTracker(g)).toBe('Team promise 7 · won 0 · need 7 more');
  });
});

describe('coached deal playthrough', () => {
  it('plays the whole tutorial deal on hints alone and reaches scoring', () => {
    let g = tutorialGame();
    const taught = new Set<CoachTerm>();
    let recaps = 0;
    let guard = 0;
    while (g.phase === 'play' && guard < 200) {
      guard += 1;
      if (g.turnSeat === YOU) {
        const hint = coachHint(g, taught);
        expect(hint).not.toBeNull();
        // The hint is always a legal card.
        expect(legalForTurn(g).some((c) => c.suit === hint?.card.suit && c.rank === hint?.card.rank)).toBe(true);
        if (hint?.term) taught.add(hint.term);
        const prev = g;
        g = playCard(g, YOU, hint?.card as never);
        if (g.rounds.length > prev.rounds.length || g.phase !== 'play') {
          const recap = coachRecap(prev, g, taught);
          if (recap) {
            recaps += 1;
            if (recap.term) taught.add(recap.term);
          }
        }
      } else {
        const prev = g;
        g = playAiTurn(g);
        if (g.rounds.length > prev.rounds.length || g.phase !== 'play') {
          const recap = coachRecap(prev, g, taught);
          if (recap) {
            recaps += 1;
            if (recap.term) taught.add(recap.term);
          }
        }
      }
    }
    expect(g.phase).toBe('dealScore');
    expect(g.dealHistory).toHaveLength(1);
    expect(recaps).toBe(13);
    // The core terms all got taught along the way.
    expect(taught.has('followSuit')).toBe(true);
    expect(taught.has('spades')).toBe(true);
    expect(taught.has('round')).toBe(true);
    const scoring = coachScoring(g);
    expect(scoring[0]).toMatch(/promised 7 together/);
    expect(scoring[scoring.length - 1]).toMatch(/reaches 250/);
  });
});
