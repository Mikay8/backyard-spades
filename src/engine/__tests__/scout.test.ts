import { EMPTY_SCOUT, scoutDots, scoutLines, scoutReads, updateScout } from '../scout';
import type { DealResult } from '../game';

const deal = (over: Partial<DealResult>): DealResult =>
  ({
    deal: 1, usPromise: 6, usWon: 6, themPromise: 5, themWon: 7, usPoints: 60, themPoints: 52,
    usExtras: 0, themExtras: 2, goZeroDeltaUs: 0, goZeroDeltaThem: 0, seatWon: [3, 4, 3, 3],
    blindZeros: [false, false, false, false], partnerPromise: 3, partnerWon: 3, playerPromise: 3,
    ...over,
  }) as DealResult;

describe('scout report', () => {
  it('starts with no opinions', () => {
    expect(scoutLines(EMPTY_SCOUT)[0]).toMatch(/still getting to know you/);
    expect(Object.values(scoutReads(EMPTY_SCOUT)).every((v) => v === false)).toBe(true);
  });

  it('notices a zero lover who overpromises and collects bags', () => {
    let s = EMPTY_SCOUT;
    for (let i = 0; i < 4; i++) {
      s = updateScout(s, [
        deal({ playerPromise: 0, seatWon: [0, 4, 3, 6], usExtras: 2 }),
        deal({ playerPromise: 5, seatWon: [2, 4, 3, 4], usExtras: 2, usWon: 5 }),
        deal({ playerPromise: 5, seatWon: [2, 4, 3, 4], usExtras: 1, usWon: 5 }),
      ]);
    }
    const r = scoutReads(s);
    expect(r.zeroLover).toBe(true);
    expect(r.overpromiser).toBe(true);
    expect(r.bagProne).toBe(true);
    expect(scoutLines(s).length).toBe(3);
  });

  it('dots: a bold zero lover reads high Daredevil, low Precise', () => {
    expect(scoutDots(EMPTY_SCOUT)).toBeNull();
    let s = EMPTY_SCOUT;
    for (let i = 0; i < 9; i++) {
      s = updateScout(s, [
        deal({ playerPromise: 0, usExtras: 2 }),
        deal({ playerPromise: 5, seatWon: [2, 4, 3, 4], usExtras: 2, usWon: 5 }),
      ], true);
    }
    const dots = scoutDots(s)!;
    expect(dots.lovesZero).toBeGreaterThanOrEqual(4);
    expect(dots.avoidsExtras).toBeLessThanOrEqual(2);
    for (const v of Object.values(dots)) {
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(5);
    }
  });

  it('bluff reads: bluffer, trigger-happy, sharp, never calls', () => {
    let s = EMPTY_SCOUT;
    for (let i = 0; i < 6; i++) {
      s = updateScout(s, [deal(), deal()], false, { bluffs: 1, bluffsCaught: 0, calls: 1, callsRight: 0 });
    }
    const r = scoutReads(s);
    expect(r.bluffer).toBe(true);
    expect(r.triggerHappy).toBe(true);
    expect(r.sharpCaller).toBe(false);
    expect(scoutLines(s).some((l) => l.includes('You bluff'))).toBe(true);

    let sharp = EMPTY_SCOUT;
    for (let i = 0; i < 6; i++) {
      sharp = updateScout(sharp, [deal(), deal()], false, { bluffs: 0, bluffsCaught: 0, calls: 1, callsRight: 1 });
    }
    expect(scoutReads(sharp).sharpCaller).toBe(true);

    let quiet = EMPTY_SCOUT;
    for (let i = 0; i < 10; i++) quiet = updateScout(quiet, [deal(), deal()], false);
    expect(scoutReads(quiet).neverCalls).toBe(true);
  });

  it('decays: old habits fade when play changes', () => {
    let s = updateScout(EMPTY_SCOUT, Array.from({ length: 10 }, () => deal({ playerPromise: 0 })));
    expect(scoutReads(s).zeroLover).toBe(true);
    for (let i = 0; i < 6; i++) s = updateScout(s, Array.from({ length: 6 }, () => deal({})));
    expect(scoutReads(s).zeroLover).toBe(false);
  });
});
