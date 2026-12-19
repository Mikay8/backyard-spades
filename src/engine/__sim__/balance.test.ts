// Balance report — `npm run balance` (not part of `npm test`).
// Partners play at the table's level with equal stat totals (Monster
// excepted): style and skill differentiate them, not strength. Checks:
// partners cluster within a band, and Expert is the hardest table.
// Human seat: balanced dots at Normal. Opponents: balanced neighbours.
import { PARTNERS } from '../../constants/partners';
import { type Difficulty } from '../../constants/difficulty';
import { winRate } from './balance';

jest.setTimeout(30 * 60 * 1000);
const GAMES = Number(process.env.BALANCE_GAMES ?? 500);

const report = (difficulty: Difficulty) => {
  const rows = PARTNERS.filter((p) => p.id !== 'monster').map((p) => ({
    p,
    win: winRate(GAMES, p.stats, difficulty === 'easy' ? 'normal' : difficulty, { difficulty, seed0: 500000 }),
  }));
  console.log(
    `${difficulty} table, ${GAMES} games each, first to 250\n` +
      rows.map(({ p, win }) => `  ${p.name.padEnd(18)} ${(100 * win).toFixed(1)}%`).join('\n'),
  );
  return rows;
};

it('partners cluster: no partner drags, none carries (Hard table)', () => {
  const rows = report('hard');
  const wins = rows.map((r) => r.win);
  expect(Math.max(...wins) - Math.min(...wins)).toBeLessThan(0.14);
  expect(Math.min(...wins)).toBeGreaterThan(0.4);
});

it('Expert is the hardest table', () => {
  const hard = report('hard').reduce((s, r) => s + r.win, 0) / 9;
  const expert = report('expert').reduce((s, r) => s + r.win, 0) / 9;
  expect(expert).toBeLessThan(hard);
});
