// House rules — the table preferences a family can switch on in Settings.
// Plain language only: the old Spades words (blind nil, bags) stay in the
// How to Play "Know Spades?" box. A game snapshots these at createGame, so
// changing a toggle mid-game applies to the next game, like game length.

/** What every 10 banked extras costs: the usual 100, double, or nothing. */
export type ExtrasMode = 'standard' | 'double' | 'off';

export interface HouseRules {
  /** A spade may start any round, even before one has been played. */
  leadSpadesAnytime: boolean;
  /** What every 10 extras costs. */
  extras: ExtrasMode;
  /** Promise zero before seeing your cards: +200 if you win none, −200 if you win one. */
  blindGoZero: boolean;
  /** Whoever holds the 2 of clubs starts the first round of each deal. */
  firstRoundClub: boolean;
}

/** Today's game exactly — every toggle off. */
export const DEFAULT_HOUSE_RULES: HouseRules = {
  leadSpadesAnytime: false,
  extras: 'standard',
  blindGoZero: false,
  firstRoundClub: false,
};

const EXTRAS_MODES: ExtrasMode[] = ['standard', 'double', 'off'];

/** Fill a saved (possibly old or partial) house-rules object with defaults,
 *  so saves from before house rules existed load cleanly. */
export const mergeHouseRules = (saved?: Partial<HouseRules> | null): HouseRules => ({
  leadSpadesAnytime: saved?.leadSpadesAnytime === true,
  extras: saved?.extras && EXTRAS_MODES.includes(saved.extras) ? saved.extras : 'standard',
  blindGoZero: saved?.blindGoZero === true,
  firstRoundClub: saved?.firstRoundClub === true,
});

export const isStandardRules = (r: HouseRules): boolean =>
  !r.leadSpadesAnytime && r.extras === 'standard' && !r.blindGoZero && !r.firstRoundClub;

/** Points lost per 10 banked extras under each mode. */
export const extrasCostPer10 = (mode: ExtrasMode): number =>
  mode === 'double' ? 200 : mode === 'off' ? 0 : 100;

/** Short plain-language name for each rule, for summaries and breakdowns. */
export const ruleNames = (r: HouseRules): string[] => {
  const names: string[] = [];
  if (r.leadSpadesAnytime) names.push('Lead spades anytime');
  if (r.extras === 'double') names.push('Extras cost double');
  if (r.extras === 'off') names.push('Extras don’t cost');
  if (r.blindGoZero) names.push('Blind go zero');
  if (r.firstRoundClub) names.push('2 of clubs starts');
  return names;
};

/** One-line summary for Pick Items / result screens. */
export const houseRulesSummary = (r: HouseRules): string => {
  const names = ruleNames(r);
  return names.length === 0 ? 'Standard' : names.join(' • ');
};

/** One plain-language line per rule currently on, for How to Play. */
export const activeRuleLines = (r: HouseRules): string[] => {
  const lines: string[] = [];
  if (r.leadSpadesAnytime) lines.push('Spades can start a round any time — no waiting for one to be played first.');
  if (r.extras === 'double') lines.push('Every 10 extras costs 200 points instead of 100.');
  if (r.extras === 'off') lines.push('Extras don’t cost anything — win as many rounds as you like.');
  if (r.blindGoZero) lines.push('You may promise zero before seeing your cards: +200 if you win none, −200 if you win even one.');
  if (r.firstRoundClub) lines.push('Whoever holds the 2 of clubs starts the first round of each deal.');
  return lines;
};
