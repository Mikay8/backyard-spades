// Player survey: question set, prompt timing/snooze rules, multi-pick
// cap, and the anonymous-context helpers.
import { DEFAULT_HOUSE_RULES } from '../houseRules';
import {
  EMPTY_SURVEY_STATE,
  SURVEY_MAX_ASKS,
  SURVEY_PROMPT_AFTER_GAMES,
  SURVEY_QUESTIONS,
  SURVEY_SNOOZE_MS,
  SURVEY_VERSION,
  currentSurveyState,
  recordSurveyAsk,
  recordSurveyDone,
  shouldShowSurveyPrompt,
  surveyHouseRulesSummary,
  toggleSurveyPick,
  winRateBucket,
  type SurveyState,
} from '../survey';

const NOW = new Date('2026-12-02T12:00:00Z');
const state = (over: Partial<SurveyState>): SurveyState => ({ ...EMPTY_SURVEY_STATE, ...over });

describe('question set', () => {
  it('has 7 tap questions then the optional text question, keys in order', () => {
    expect(SURVEY_QUESTIONS.map((q) => q.key)).toEqual([
      'q1_partner_smart',
      'q2_steal_feel',
      'q3_cards_fair',
      'q4_challenge',
      'q5_build_next',
      'q6_knew_spades',
      'q7_pay_preference',
      'q8_change_text',
    ]);
    const last = SURVEY_QUESTIONS[SURVEY_QUESTIONS.length - 1];
    expect(last.textInput).toBe(true);
    expect(last.options).toBeUndefined();
  });

  it('every tap question has at least two options and Q5 allows two picks', () => {
    for (const q of SURVEY_QUESTIONS) {
      if (q.textInput) continue;
      expect((q.options ?? []).length).toBeGreaterThanOrEqual(2);
    }
    const q5 = SURVEY_QUESTIONS.find((q) => q.key === 'q5_build_next');
    expect(q5?.multi).toBe(2);
    expect(q5?.options).toHaveLength(6);
  });

  it('stays in plain language — no bid/trick/bag/nil anywhere', () => {
    const all = SURVEY_QUESTIONS.flatMap((q) => [q.text, q.sub ?? '', ...(q.options ?? [])]).join(' ');
    expect(all).not.toMatch(/\b(bid|trick|bag|bags|nil)\b/i);
  });
});

describe('prompt timing', () => {
  it('waits for the 3rd finished game', () => {
    expect(shouldShowSurveyPrompt(state({}), SURVEY_PROMPT_AFTER_GAMES - 1, NOW)).toBe(false);
    expect(shouldShowSurveyPrompt(state({}), SURVEY_PROMPT_AFTER_GAMES, NOW)).toBe(true);
    expect(shouldShowSurveyPrompt(state({}), 40, NOW)).toBe(true);
  });

  it('recording an ask snoozes for 7 days, then asks once more', () => {
    const asked = recordSurveyAsk(state({}), NOW);
    expect(asked.asks).toBe(1);
    expect(Date.parse(asked.snoozeUntil ?? '') - NOW.getTime()).toBe(SURVEY_SNOOZE_MS);
    // During the snooze: hidden. After it: the second (last) ask.
    expect(shouldShowSurveyPrompt(asked, 3, new Date(NOW.getTime() + SURVEY_SNOOZE_MS - 1))).toBe(false);
    const afterSnooze = new Date(NOW.getTime() + SURVEY_SNOOZE_MS);
    expect(shouldShowSurveyPrompt(asked, 3, afterSnooze)).toBe(true);
    const askedTwice = recordSurveyAsk(asked, afterSnooze);
    expect(askedTwice.asks).toBe(SURVEY_MAX_ASKS);
    const muchLater = new Date(NOW.getTime() + 90 * 24 * 60 * 60 * 1000);
    expect(shouldShowSurveyPrompt(askedTwice, 3, muchLater)).toBe(false);
  });

  it('completing or skipping ends prompts for this version', () => {
    const done = recordSurveyDone(state({}));
    expect(done.doneVersion).toBe(SURVEY_VERSION);
    expect(shouldShowSurveyPrompt(done, 99, NOW)).toBe(false);
  });

  it('a version bump re-asks: old counters reset', () => {
    const old: SurveyState = {
      version: SURVEY_VERSION - 1,
      asks: SURVEY_MAX_ASKS,
      snoozeUntil: new Date(NOW.getTime() + SURVEY_SNOOZE_MS).toISOString(),
      doneVersion: SURVEY_VERSION - 1,
    };
    const cur = currentSurveyState(old);
    expect(cur.version).toBe(SURVEY_VERSION);
    expect(cur.asks).toBe(0);
    expect(cur.snoozeUntil).toBeNull();
    expect(shouldShowSurveyPrompt(old, 3, NOW)).toBe(true);
  });
});

describe('multi-pick cap (Q5)', () => {
  it('adds up to two, refuses a third, and toggles off', () => {
    let picked: string[] = [];
    picked = toggleSurveyPick(picked, 'a', 2);
    picked = toggleSurveyPick(picked, 'b', 2);
    expect(picked).toEqual(['a', 'b']);
    picked = toggleSurveyPick(picked, 'c', 2);
    expect(picked).toEqual(['a', 'b']);
    picked = toggleSurveyPick(picked, 'a', 2);
    expect(picked).toEqual(['b']);
    picked = toggleSurveyPick(picked, 'c', 2);
    expect(picked).toEqual(['b', 'c']);
  });
});

describe('anonymous context helpers', () => {
  it('buckets win rates', () => {
    expect(winRateBucket(0, 0)).toBe('no games');
    expect(winRateBucket(1, 10)).toBe('0-24%');
    expect(winRateBucket(3, 10)).toBe('25-49%');
    expect(winRateBucket(5, 10)).toBe('50-74%');
    expect(winRateBucket(9, 10)).toBe('75-100%');
    expect(winRateBucket(3, 4)).toBe('75-100%');
  });

  it('summarises house rules compactly', () => {
    expect(surveyHouseRulesSummary(DEFAULT_HOUSE_RULES)).toBe('standard');
    expect(surveyHouseRulesSummary({ ...DEFAULT_HOUSE_RULES, leadSpadesAnytime: true, extras: 'double' })).toBe(
      'lead-anytime, extras-double',
    );
    expect(surveyHouseRulesSummary({ ...DEFAULT_HOUSE_RULES, extras: 'off', blindGoZero: true, firstRoundClub: true })).toBe(
      'extras-off, blind-go-zero, first-round-club',
    );
  });
});
