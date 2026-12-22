import {
  breakdownSum, createGame, nextDeal, playAiTurn, playSeatWithAi,
  setPlayerPromise, sumBreakdowns, YOU, type GameState,
} from '../game';
import { BALANCED, choosePromise, makeRand } from '../ai';
import { parseCard } from '../cards';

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

const fullGame = (solo: boolean): GameState => {
  let g = createGame({ partnerId: 'becky', solo, difficulty: 'expert', seed: 99, target: 250 });
  for (let guard = 0; g.phase !== 'gameOver' && guard < 5000; guard++) {
    if (g.phase === 'promise') {
      g = setPlayerPromise(g, choosePromise(g.hands[YOU], { traits: BALANCED, skill: 'normal' }, makeRand(g.seed + g.dealNumber)));
    } else if (g.phase === 'dealScore') g = nextDeal(g);
    else if (g.turnSeat === YOU) g = playSeatWithAi(g, YOU, { traits: BALANCED, skill: 'normal' });
    else g = playAiTurn(g);
  }
  return g;
};

describe('score breakdown', () => {
  it('solo: components sum to seat points (made + extras)', () => {
    let g = createGame({ partnerId: 'becky', solo: true, difficulty: 'expert', seed: 42, fixedHands: spadeHands(), target: 500 });
    g = setPlayerPromise(g, 10);
    const d = playOut(g).lastDeal!;
    for (let seat = 0; seat < 4; seat++) {
      const b = d.seatBreakdown![seat];
      expect(breakdownSum(b)).toBe(b.total);
      expect(b.total).toBe(d.seatPoints![seat]);
    }
    expect(d.seatBreakdown![YOU]).toMatchObject({ promise: 100, extras: 3, extrasBank: 3, total: 103 });
  });

  it('solo: extras penalty and go-zero bust are line items', () => {
    let g = createGame({ partnerId: 'becky', solo: true, difficulty: 'hard', seed: 7, fixedHands: spadeHands(), target: 500, soloExtrasBank: [8, 0, 0, 0] });
    g = setPlayerPromise(g, 11);
    const d = playOut(g).lastDeal!;
    expect(d.seatBreakdown![YOU]).toMatchObject({ promise: 110, extras: 2, extrasPenalty: -100, extrasBank: 0, total: 12 });

    let z = createGame({ partnerId: 'becky', solo: true, difficulty: 'expert', seed: 9, fixedHands: spadeHands(), target: 500 });
    z = setPlayerPromise(z, 0);
    const zd = playOut(z).lastDeal!;
    expect(zd.seatBreakdown![YOU]).toMatchObject({ promise: 0, goZero: -100, total: -100 });
  });

  it('solo: game totals by component sum to final scores', () => {
    const g = fullGame(true);
    expect(g.phase).toBe('gameOver');
    for (let seat = 0; seat < 4; seat++) {
      const totals = sumBreakdowns(g.dealHistory.map((d) => d.seatBreakdown?.[seat]));
      expect(breakdownSum(totals)).toBe(totals.total);
      expect(totals.total).toBe(g.soloScores[seat]);
    }
  });

  it('partner: components sum per side, game totals match final scores', () => {
    const g = fullGame(false);
    expect(g.phase).toBe('gameOver');
    for (const d of g.dealHistory) {
      expect(breakdownSum(d.usBreakdown!)).toBe(d.usPoints);
      expect(breakdownSum(d.themBreakdown!)).toBe(d.themPoints);
    }
    expect(sumBreakdowns(g.dealHistory.map((d) => d.usBreakdown)).total).toBe(g.scores.us);
    expect(sumBreakdowns(g.dealHistory.map((d) => d.themBreakdown)).total).toBe(g.scores.them);
  });
});
