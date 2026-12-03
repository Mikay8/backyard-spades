// Player survey — a few quick taps that tell us how the family plays.
// Plain language throughout (no bid/trick/bag/nil), one question per
// screen, always skippable. Answers are anonymous and never affect the
// game. Spec: PLAYER-SURVEY-SPEC-2026-12-02.md.
import type { HouseRules } from './houseRules';

/** Bump when the questions change: prompts re-ask once under the same rules. */
export const SURVEY_VERSION = 2;

/** Apps Script web-app URL responses post to. Empty until Mikayla deploys
 *  the script (setup: backyard-spades-survey-setup) — finished surveys
 *  queue on-device meanwhile and send once this is set. */
export const SURVEY_ENDPOINT =
  'https://script.google.com/macros/s/AKfycbzARpKtzYbpXvyANRbUIfC_xGtqR0ZfBuDdTGzB2OJxaLNbrK2o10TYa-rJ9lNPiEYS/exec';

/** Shared token the Apps Script checks before appending a row. */
export const SURVEY_TOKEN = 'f3f6437d8635b6a91326f938fc55a3d4';

/** Keep in step with app.json's version. */
export const APP_VERSION = '1.0.0';

export type SurveyAnswerKey =
  | 'q1_partner_smart'
  | 'q2_steal_feel'
  | 'q3_personality_bars'
  | 'q4_cards_fair'
  | 'q5_challenge'
  | 'q6_difficulty_accurate'
  | 'q7_build_next'
  | 'q8_knew_spades'
  | 'q9_pay_preference'
  | 'q11_cast_preference'
  | 'q10_change_text';

export interface SurveyQuestion {
  key: SurveyAnswerKey;
  text: string;
  sub?: string;
  /** Tap options, in display order. Absent on the free-text question. */
  options?: string[];
  /** Most picks allowed (Q7). Absent means one pick. */
  multi?: number;
  /** Free-text answer (Q10, optional, last). */
  textInput?: boolean;
}

export const SURVEY_TEXT_MAX = 280;

export const SURVEY_QUESTIONS: SurveyQuestion[] = [
  {
    key: 'q1_partner_smart',
    text: 'How smart does your partner feel?',
    options: [
      'Sharp — they play like a real partner',
      'Fine most of the time',
      "They make moves I don't understand",
      'They cost me games',
    ],
  },
  {
    key: 'q2_steal_feel',
    text: 'When your partner takes a round you were already winning, how does it feel?',
    options: [
      "Funny — that's just who they are",
      'A little annoying, but fine',
      'Frustrating — it feels like a mistake',
      "It hasn't happened / I don't notice",
    ],
  },
  {
    key: 'q3_personality_bars',
    text: 'Do partners play the way their personality bars suggest?',
    options: [
      'Yes — each one feels different',
      'Mostly',
      'Not really — they play alike',
      "I don't pay attention to the bars",
    ],
  },
  {
    key: 'q4_cards_fair',
    text: 'Do the cards feel fair?',
    options: ['Yes, fair', 'Mostly, but sometimes it feels stacked', 'No — the other side gets better cards'],
  },
  {
    key: 'q5_challenge',
    text: "How's the challenge at your level?",
    options: ['Too easy', 'Just right', 'Too hard'],
  },
  {
    key: 'q6_difficulty_accurate',
    text: 'Do the difficulty levels feel accurate?',
    options: [
      'Yes — harder levels really play harder',
      'Mostly, with the odd surprise',
      'Not really — they feel about the same',
      "I haven't tried other levels",
    ],
  },
  {
    key: 'q7_build_next',
    text: 'What should we add next?',
    sub: 'Pick up to two.',
    multi: 2,
    options: [
      'A Daily Deal — same cards for everyone, every day',
      'A coach who explains good moves',
      'Replay a deal or send it to a friend',
      'Play with family on one phone (pass-and-play)',
      'Jokers as the top spades',
      'More family members to play with',
    ],
  },
  {
    key: 'q8_knew_spades',
    text: 'Did you know how to play Spades before this game?',
    options: ['Yes, I play a lot', 'I knew the basics', 'No — I learned here'],
  },
  {
    key: 'q9_pay_preference',
    text: 'If Backyard Spades ever cost money, which would you prefer?',
    options: ['One payment to unlock everything', 'Free with optional extras to buy', 'Free with ads', "I'd stop playing"],
  },
  {
    key: 'q11_cast_preference',
    text: 'Who should sit at the table next?',
    options: ['More family people', 'More backyard animals', 'Half and half is perfect', "Don't care — just good partners"],
  },
  {
    key: 'q10_change_text',
    text: "One thing you'd change?",
    sub: 'Tell us in your own words — this is the part we read first.',
    textInput: true,
  },
];

/** Answers as sent: option labels exactly as shown; skipped questions absent. */
export interface SurveyAnswers {
  q1_partner_smart?: string;
  q2_steal_feel?: string;
  q3_personality_bars?: string;
  q4_cards_fair?: string;
  q5_challenge?: string;
  q6_difficulty_accurate?: string;
  q7_build_next?: string[];
  q8_knew_spades?: string;
  q9_pay_preference?: string;
  q11_cast_preference?: string;
  q10_change_text?: string;
}

/** Toggle one option on a multi-pick question, capped at `max` picks. */
export const toggleSurveyPick = (picked: string[], option: string, max: number): string[] => {
  if (picked.includes(option)) return picked.filter((o) => o !== option);
  if (picked.length >= max) return picked;
  return [...picked, option];
};

// ───────────────────────────── Prompt timing

/** The prompt pop-up first appears after this many finished games. */
export const SURVEY_PROMPT_AFTER_GAMES = 2;
/** First ask + one more after the snooze, then never again. */
export const SURVEY_MAX_ASKS = 2;
/** "Not now" snoozes the prompt for a week. */
export const SURVEY_SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

export interface SurveyState {
  /** Survey version the ask/snooze counters below belong to. */
  version: number;
  /** How many times the prompt pop-up has been shown for `version`. */
  asks: number;
  /** ISO time the prompt stays hidden until ("Not now" snooze). */
  snoozeUntil: string | null;
  /** Highest survey version completed or skipped — prompts end for it. */
  doneVersion: number;
}

export const EMPTY_SURVEY_STATE: SurveyState = {
  version: SURVEY_VERSION,
  asks: 0,
  snoozeUntil: null,
  doneVersion: 0,
};

/** Ask/snooze counters reset when the survey version moves on, so a bump
 *  re-asks once under the same rules. */
export const currentSurveyState = (s: SurveyState): SurveyState =>
  s.version === SURVEY_VERSION ? s : { version: SURVEY_VERSION, asks: 0, snoozeUntil: null, doneVersion: s.doneVersion };

/** Should the result screen show the "Got 30 seconds?" prompt pop-up? */
export const shouldShowSurveyPrompt = (s: SurveyState, gamesPlayed: number, now: Date): boolean => {
  const cur = currentSurveyState(s);
  if (cur.doneVersion >= SURVEY_VERSION) return false;
  if (gamesPlayed < SURVEY_PROMPT_AFTER_GAMES) return false;
  if (cur.asks >= SURVEY_MAX_ASKS) return false;
  if (cur.snoozeUntil && now.getTime() < Date.parse(cur.snoozeUntil)) return false;
  return true;
};

/** The prompt pop-up was shown: count the ask and start the snooze clock, so
 *  leaving the result screen without answering behaves like "Not now". */
export const recordSurveyAsk = (s: SurveyState, now: Date): SurveyState => {
  const cur = currentSurveyState(s);
  return { ...cur, asks: cur.asks + 1, snoozeUntil: new Date(now.getTime() + SURVEY_SNOOZE_MS).toISOString() };
};

/** Completed or skipped: no more prompts for this survey version. */
export const recordSurveyDone = (s: SurveyState): SurveyState => {
  const cur = currentSurveyState(s);
  return { ...cur, doneVersion: SURVEY_VERSION };
};

// ───────────────────────────── Anonymous context helpers

/** Win-rate bucket for the survey row (exact records stay on-device). */
export const winRateBucket = (wins: number, gamesPlayed: number): string => {
  if (gamesPlayed <= 0) return 'no games';
  const pct = (wins / gamesPlayed) * 100;
  if (pct < 25) return '0-24%';
  if (pct < 50) return '25-49%';
  if (pct < 75) return '50-74%';
  return '75-100%';
};

/** Compact house-rules summary for the survey row, e.g. "lead-anytime, extras-double". */
export const surveyHouseRulesSummary = (r: HouseRules): string => {
  const parts: string[] = [];
  if (r.leadSpadesAnytime) parts.push('lead-anytime');
  if (r.extras === 'double') parts.push('extras-double');
  if (r.extras === 'off') parts.push('extras-off');
  if (r.blindGoZero) parts.push('blind-go-zero');
  if (r.firstRoundClub) parts.push('first-round-club');
  return parts.length ? parts.join(', ') : 'standard';
};
