// Partner chemistry: gain math, levels, stats folding, day streaks, and
// the round-event counting the stats are built from.
import {
  EMPTY_CHEMISTRY_EVENTS,
  EMPTY_PARTNER_STATS,
  applyDayStreak,
  applyGameToStats,
  chemistryLevel,
  computeChemistryGain,
  nextChemistryLevel,
  seedPartnerStats,
  wasComeback,
  type ChemistryGameInput,
} from '../../constants/chemistry';
import { itemPrice, itemById } from '../../constants/items';
import type { DealResult } from '../game';
import { detectRoundEvents } from '../roundEvents';
import { parseCard, type Play } from '../cards';

const deal = (over: Partial<DealResult>): DealResult => ({
  deal: 1,
  usPromise: 7,
  usWon: 7,
  themPromise: 6,
  themWon: 6,
  usPoints: 70,
  themPoints: 60,
  usExtras: 0,
  themExtras: 0,
  goZeroDeltaUs: 0,
  goZeroDeltaThem: 0,
  seatWon: [4, 3, 3, 3],
  blindZeros: [false, false, false, false],
  partnerPromise: 3,
  playerPromise: 3,
  partnerWon: 3,
  ...over,
});

const game = (over: Partial<ChemistryGameInput>): ChemistryGameInput => ({
  won: true,
  difficulty: 'normal',
  deals: [deal({}), deal({ deal: 2 })],
  events: { ...EMPTY_CHEMISTRY_EVENTS },
  margin: 80,
  loyalty: false,
  partnerName: 'Dre',
  ...over,
});

describe('chemistry levels', () => {
  it('levels step at 20 / 50 / 80', () => {
    expect(chemistryLevel(0)).toBe(0);
    expect(chemistryLevel(19)).toBe(0);
    expect(chemistryLevel(20)).toBe(1);
    expect(chemistryLevel(50)).toBe(2);
    expect(chemistryLevel(80)).toBe(3);
    expect(chemistryLevel(100)).toBe(3);
    expect(nextChemistryLevel(46)?.name).toBe('In Sync');
    expect(nextChemistryLevel(100)).toBeNull();
  });
});

describe('chemistry gain', () => {
  it('a plain Normal win: finish 2 + win 3 + difficulty 1 + promises 2', () => {
    const g = computeChemistryGain(game({}));
    expect(g.total).toBe(8);
    expect(g.capped).toBe(false);
  });
  it('losing still builds chemistry (finish + promises)', () => {
    const g = computeChemistryGain(game({ won: false, margin: -40, deals: [deal({}), deal({ deal: 2, usWon: 5 })] }));
    expect(g.total).toBe(3);
  });
  it('close wins, comebacks, and zero saves add up — capped at 10', () => {
    const g = computeChemistryGain(
      game({
        difficulty: 'expert',
        margin: 12,
        deals: [
          deal({ usPoints: -70, themPoints: 90 }),
          deal({ deal: 2, usPoints: 140, themPoints: -60 }),
        ],
        events: { ...EMPTY_CHEMISTRY_EVENTS, zeroSaves: 1, bigSaves: 5 },
        loyalty: true,
      }),
    );
    expect(g.capped).toBe(true);
    expect(g.total).toBe(10);
    const labels = g.lines.map((l) => l.label).join(' ');
    expect(labels).toMatch(/Close win/);
    expect(labels).toMatch(/Comeback/);
    expect(labels).toMatch(/saved your go-zero/);
    // Big saves line caps at +3 even with 5 saves.
    expect(g.lines.find((l) => l.label.includes('big saves'))?.points).toBe(3);
  });
  it('wasComeback needs a 100+ deficit at a deal end', () => {
    expect(wasComeback([deal({ usPoints: 0, themPoints: 90 })])).toBe(false);
    expect(wasComeback([deal({ usPoints: -20, themPoints: 90 })])).toBe(true);
  });
});

describe('stats folding', () => {
  it('applyGameToStats counts deals, zeros, saves, streaks, margin', () => {
    const input = game({
      deals: [
        deal({ partnerPromise: 0, partnerWon: 0 }),
        deal({ deal: 2, partnerPromise: 0, partnerWon: 2, usWon: 4 }),
      ],
      events: { ...EMPTY_CHEMISTRY_EVENTS, bigSaves: 2, steals: 1, zeroSaves: 1, zeroCovered: 1 },
      margin: 45,
    });
    const gain = computeChemistryGain(input);
    const next = applyGameToStats(EMPTY_PARTNER_STATS, input, gain);
    expect(next.games).toBe(1);
    expect(next.wins).toBe(1);
    expect(next.deals).toBe(2);
    expect(next.promisesMade).toBe(1);
    expect(next.partnerZerosMade).toBe(1);
    expect(next.partnerZerosBusted).toBe(1);
    expect(next.bigSaves).toBe(2);
    expect(next.steals).toBe(1);
    expect(next.yourZerosSaved).toBe(1);
    expect(next.partnerZerosSaved).toBe(1);
    expect(next.bestMargin).toBe(45);
    expect(next.winStreak).toBe(1);
    expect(next.chemistry).toBe(gain.total);
    const lost = applyGameToStats(next, game({ won: false, margin: -10 }), computeChemistryGain(game({ won: false })));
    expect(lost.winStreak).toBe(0);
    expect(lost.bestMargin).toBe(45); // losses never lower the best margin
  });
  it('seedPartnerStats migrates the old tally', () => {
    const s = seedPartnerStats(12, 8);
    expect(s.games).toBe(12);
    expect(s.wins).toBe(8);
    expect(s.chemistry).toBe(0);
  });
});

describe('day streaks and loyalty', () => {
  it('three days in a row pays the loyalty bonus once per day', () => {
    let s = EMPTY_PARTNER_STATS;
    let r = applyDayStreak(s, '2026-12-01');
    expect(r.loyalty).toBe(false);
    s = r.stats;
    r = applyDayStreak(s, '2026-12-02');
    expect(r.stats.dayStreak).toBe(2);
    s = r.stats;
    r = applyDayStreak(s, '2026-12-03');
    expect(r.loyalty).toBe(true);
    s = r.stats;
    // Same day again: no double pay.
    r = applyDayStreak(s, '2026-12-03');
    expect(r.loyalty).toBe(false);
    // A skipped day resets the streak.
    r = applyDayStreak(s, '2026-12-06');
    expect(r.stats.dayStreak).toBe(1);
  });
});

describe('round event detection (the live counters feed on this)', () => {
  const plays = (...codes: [number, string][]): Play[] => codes.map(([seat, c]) => ({ seat, card: parseCard(c) }));
  it('detects a partner steal and a big save', () => {
    // You win with QH, partner tops with AH: steal.
    const steal = detectRoundEvents(plays([0, 'QH'], [1, '3H'], [2, 'AH'], [3, '5H']), [3, 3, 3, 3], [0, 0, 1, 0]);
    expect(steal).toContainEqual({ kind: 'steal', seat: 2 });
    // Left wins with KH, partner cuts with 2S: big save (PR #18 rule).
    const save = detectRoundEvents(plays([1, 'KH'], [2, '2S'], [3, '5H'], [0, '3H']), [3, 3, 3, 3], [0, 0, 1, 0]);
    expect(save).toContainEqual({ kind: 'save', seat: 2 });
    // Topping a Queen with a King is just playing cards — no save.
    const plain = detectRoundEvents(plays([1, 'QH'], [2, 'KH'], [3, '5H'], [0, '3H']), [3, 3, 3, 3], [0, 0, 1, 0]);
    expect(plain.some((e) => e.kind === 'save')).toBe(false);
  });
  it('detects zero saves both ways', () => {
    // You are going zero and winning with 9H; partner tops with KH: saved.
    const saved = detectRoundEvents(plays([0, '9H'], [1, '3H'], [2, 'KH'], [3, '5H']), [0, 3, 3, 3], [0, 0, 1, 0]);
    expect(saved).toContainEqual({ kind: 'zeroSaved', seat: 0, zeroSeat: 0 });
    // Partner going zero, winning with 9H; you top with KH: you saved them.
    const saved2 = detectRoundEvents(plays([2, '9H'], [3, '3H'], [0, 'KH'], [1, '5H']), [3, 3, 0, 3], [1, 0, 0, 0]);
    expect(saved2).toContainEqual({ kind: 'zeroSaved', seat: 2, zeroSeat: 2 });
  });
});

describe('signature item pricing', () => {
  it('half price at Best Friend, full price before', () => {
    const glasses = itemById('headphones');
    expect(glasses).not.toBeNull();
    if (!glasses) return;
    expect(itemPrice(glasses, {})).toBe(glasses.price);
    expect(itemPrice(glasses, { oldman: { chemistry: 79 } })).toBe(glasses.price);
    expect(itemPrice(glasses, { oldman: { chemistry: 80 } })).toBe(Math.ceil(glasses.price / 2));
    // Another partner's chemistry does not discount Old Man's item.
    expect(itemPrice(glasses, { privateeye: { chemistry: 100 } })).toBe(glasses.price);
  });
});
