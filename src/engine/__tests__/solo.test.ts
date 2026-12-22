import {
  createGame, nextDeal, playAiTurn, playSeatWithAi, setPlayerPromise,
  soloPlaceOf, soloStandings, YOU, type GameState,
} from '../game';
import { BALANCED, choosePromise, makeRand } from '../ai';
import { parseCard } from '../cards';

// Fixed hands: you hold every spade, so you win all 13 rounds if you lead them.
const spadeHands = () => [
  ['AS','KS','QS','JS','10S','9S','8S','7S','6S','5S','4S','3S','2S'].map(parseCard),
  ['AH','KH','QH','JH','10H','9H','8H','7H','6H','5H','4H','3H','2H'].map(parseCard),
  ['AD','KD','QD','JD','10D','9D','8D','7D','6D','5D','4D','3D','2D'].map(parseCard),
  ['AC','KC','QC','JC','10C','9C','8C','7C','6C','5C','4C','3C','2C'].map(parseCard),
];

const playOut = (g: GameState): GameState => {
  let s = g;
  for (let guard = 0; s.phase === 'play' && guard < 200; guard++) {
    s = s.turnSeat === YOU
      ? playSeatWithAi(s, YOU, { traits: BALANCED, skill: 'normal' })
      : playAiTurn(s);
  }
  return s;
};

describe('solo table mode', () => {
  it('standings order and shared places for ties', () => {
    expect(soloStandings([300, 250, 250, 100])).toEqual([
      { seat: 0, points: 300, place: 1 },
      { seat: 1, points: 250, place: 2 },
      { seat: 2, points: 250, place: 2 },
      { seat: 3, points: 100, place: 4 },
    ]);
    expect(soloPlaceOf([100, 300, 300, 50], 0)).toBe(3);
  });

  it('scores each seat alone: make, extras, zero bust', () => {
    let g = createGame({
      partnerId: 'becky', solo: true, difficulty: 'expert', seed: 42,
      fixedHands: spadeHands(), target: 500,
    });
    expect(g.solo).toBe(true);
    g = setPlayerPromise(g, 10);
    const done = playOut(g);
    expect(done.phase).toBe('dealScore');
    const d = done.lastDeal!;
    // You won all 13: 10*10 + 3 extras = 103, extras bank 3.
    expect(d.seatWon[YOU]).toBe(13);
    expect(d.seatPoints![YOU]).toBe(103);
    expect(done.soloExtrasBank[YOU]).toBe(3);
    // Every other seat won 0: miss costs 10 per promised round, or zero pays.
    for (const seat of [1, 2, 3]) {
      const promise = d.seatPromises![seat];
      expect(d.seatPoints![seat]).toBe(promise === 0 ? 100 : -10 * promise);
    }
    expect(done.soloScores[YOU]).toBe(103);
    expect(done.scores.us).toBe(103);
  });

  it('extras bank per seat: 10 extras costs 100', () => {
    let g = createGame({
      partnerId: 'becky', solo: true, difficulty: 'hard', seed: 7,
      fixedHands: spadeHands(), target: 500, soloExtrasBank: [8, 0, 0, 0],
    });
    g = setPlayerPromise(g, 11); // win 13, 2 extras, bank 8+2=10
    const done = playOut(g);
    expect(done.lastDeal!.seatPoints![YOU]).toBe(110 + 2 - 100);
    expect(done.soloExtrasBank[YOU]).toBe(0);
  });

  it('go zero pays +100 clean and -100 busted', () => {
    // You promise zero holding all spades: you will be forced to win.
    let g = createGame({
      partnerId: 'becky', solo: true, difficulty: 'expert', seed: 9,
      fixedHands: spadeHands(), target: 500,
    });
    g = setPlayerPromise(g, 0);
    const done = playOut(g);
    expect(done.lastDeal!.seatWon[YOU]).toBeGreaterThan(0);
    expect(done.lastDeal!.seatPoints![YOU]).toBe(-100);
  });

  it('game ends when anyone reaches target, winner is 1st place', () => {
    let g = createGame({
      partnerId: 'cheryl', solo: true, difficulty: 'expert', seed: 11,
      fixedHands: spadeHands(), target: 100,
    });
    g = setPlayerPromise(g, 10);
    const done = playOut(g);
    expect(done.phase).toBe('gameOver');
    expect(done.winner).toBe('us');
    expect(soloPlaceOf(done.soloScores, YOU)).toBe(1);
  });

  it('next deal carries solo scores and extras', () => {
    let g = createGame({
      partnerId: 'becky', solo: true, difficulty: 'hard', seed: 13,
      fixedHands: spadeHands(), target: 500,
    });
    g = setPlayerPromise(g, 10);
    const done = playOut(g);
    const next = nextDeal(done);
    expect(next.solo).toBe(true);
    expect(next.soloScores).toEqual(done.soloScores);
    expect(next.soloExtrasBank).toEqual(done.soloExtrasBank);
    expect(next.dealNumber).toBe(2);
  });

  it('full solo games complete on Hard and Expert', () => {
    for (const difficulty of ['hard', 'expert'] as const) {
      let g = createGame({ partnerId: 'nick', solo: true, difficulty, seed: 1234, target: 250 });
      for (let guard = 0; g.phase !== 'gameOver' && guard < 5000; guard++) {
        if (g.phase === 'promise') {
          g = setPlayerPromise(g, choosePromise(g.hands[YOU], { traits: BALANCED, skill: 'normal' }, makeRand(g.seed + g.dealNumber)));
        } else if (g.phase === 'dealScore') g = nextDeal(g);
        else if (g.turnSeat === YOU) g = playSeatWithAi(g, YOU, { traits: BALANCED, skill: 'normal' });
        else g = playAiTurn(g);
      }
      expect(g.phase).toBe('gameOver');
      expect(Math.max(...g.soloScores)).toBeGreaterThanOrEqual(250);
      expect(soloStandings(g.soloScores)).toHaveLength(4);
    }
  });

  it('partner mode unchanged: no solo fields in play', () => {
    const g = createGame({ partnerId: 'becky', difficulty: 'expert', seed: 42 });
    expect(g.solo).toBe(false);
    expect(g.oppLieUsed).toEqual([0, 0]);
  });
});

describe('solo random table, no partner pick', () => {
  it('draws three distinct opponents and ignores partnerId', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const g = createGame({ partnerId: 'milo', solo: true, difficulty: 'hard', seed });
      const seats = [g.opponents[0], g.partnerId, g.opponents[1]];
      expect(new Set(seats).size).toBe(3);
      expect(seats).not.toContain('monster');
    }
  });

  it('seats an explicit table, neighbour across plays Normal', () => {
    const g = createGame({
      partnerId: 'milo', solo: true, difficulty: 'expert', seed: 5,
      soloOpponents: ['jane', 'george', 'cheryl'],
    });
    expect(g.opponents).toEqual(['jane', 'cheryl']);
    expect(g.partnerId).toBe('george');
    expect(g.partnerSkill).toBe('normal');
    expect(g.chemistryLevel).toBe(0);
  });

  it('crew across keeps their own level', () => {
    const g = createGame({
      partnerId: 'milo', solo: true, difficulty: 'hard', seed: 5,
      soloOpponents: ['jane', 'cheryl', 'ken'],
    });
    expect(g.partnerId).toBe('cheryl');
    expect(g.partnerSkill).toBe('expert');
  });
});
