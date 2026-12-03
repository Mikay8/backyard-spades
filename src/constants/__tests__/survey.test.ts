// Player survey: question set, prompt timing/snooze rules, multi-pick
// cap, and the anonymous-context helpers.
import { DEFAULT_HOUSE_RULES } from '../houseRules';
import {
  EMPTY_SURVEY_STATE,
  SURVEY_MAX_ASKS,
  SURVEY_PROMPT_AFTER_GAMES,
  SURVEY_QUESTIONS,
  SURVEY_SNOOZE_MS,
  SURVEY_TEXT_MAX,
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
  it('has 10 tap questions then the optional text question, keys in order', () => {
    expect(SURVEY_QUESTIONS.map((q) => q.key)).toEqual([
      'q1_partner_smart',
      'q2_steal_feel',
      'q3_personality_bars',
      'q4_cards_fair',
      'q5_challenge',
      'q6_difficulty_accurate',
      'q7_build_next',
      'q8_knew_spades',
      'q9_pay_preference',
      'q11_cast_preference',
      'q10_change_text',
    ]);
    expect(SURVEY_QUESTIONS).toHaveLength(11);
    const last = SURVEY_QUESTIONS[SURVEY_QUESTIONS.length - 1];
    expect(last.textInput).toBe(true);
    expect(last.options).toBeUndefined();
  });

  it('asks who should sit at the table next (Q11, v2)', () => {
    const cast = SURVEY_QUESTIONS.find((q) => q.key === 'q11_cast_preference');
    expect(cast?.text).toBe('Who should sit at the table next?');
    expect(cast?.options).toEqual([
      'More family people',
      'More backyard animals',
      'Half and half is perfect',
      "Don't care — just good partners",
    ]);
  });

  it('every tap question has at least two options and Q7 allows two picks', () => {
    for (const q of SURVEY_QUESTIONS) {
      if (q.textInput) continue;
      expect((q.options ?? []).length).toBeGreaterThanOrEqual(2);
    }
    const q7 = SURVEY_QUESTIONS.find((q) => q.key === 'q7_build_next');
    expect(q7?.multi).toBe(2);
    expect(q7?.options).toHaveLength(6);
  });

  it('asks whether partners play like their bars and whether difficulty levels feel accurate', () => {
    const bars = SURVEY_QUESTIONS.find((q) => q.key === 'q3_personality_bars');
    expect(bars?.text).toBe('Do partners play the way their personality bars suggest?');
    expect(bars?.options).toEqual([
      'Yes — each one feels different',
      'Mostly',
      'Not really — they play alike',
      "I don't pay attention to the bars",
    ]);
    const accuracy = SURVEY_QUESTIONS.find((q) => q.key === 'q6_difficulty_accurate');
    expect(accuracy?.text).toBe('Do the difficulty levels feel accurate?');
    expect(accuracy?.options).toEqual([
      'Yes — harder levels really play harder',
      'Mostly, with the odd surprise',
      'Not really — they feel about the same',
      "I haven't tried other levels",
    ]);
  });

  it('gives the written answer room: 280 characters', () => {
    expect(SURVEY_TEXT_MAX).toBe(280);
  });

  it('stays in plain language — no bid/trick/bag/nil anywhere', () => {
    const all = SURVEY_QUESTIONS.flatMap((q) => [q.text, q.sub ?? '', ...(q.options ?? [])]).join(' ');
    expect(all).not.toMatch(/\b(bid|trick|bag|bags|nil)\b/i);
  });
});

describe('prompt timing', () => {
  it('waits for the 2nd finished game', () => {
    expect(SURVEY_PROMPT_AFTER_GAMES).toBe(2);
    expect(shouldShowSurveyPrompt(state({}), 1, NOW)).toBe(false);
    expect(shouldShowSurveyPrompt(state({}), 2, NOW)).toBe(true);
    expect(shouldShowSurveyPrompt(state({}), 40, NOW)).toBe(true);
  });

  it('recording an ask snoozes for 7 days, then asks once more', () => {
    const asked = recordSurveyAsk(state({}), NOW);
    expect(asked.asks).toBe(1);
    expect(Date.parse(asked.snoozeUntil ?? '') - NOW.getTime()).toBe(SURVEY_SNOOZE_MS);
    // During the snooze: hidden. After it: the second (last) ask.
    expect(shouldShowSurveyPrompt(asked, 2, new Date(NOW.getTime() + SURVEY_SNOOZE_MS - 1))).toBe(false);
    const afterSnooze = new Date(NOW.getTime() + SURVEY_SNOOZE_MS);
    expect(shouldShowSurveyPrompt(asked, 2, afterSnooze)).toBe(true);
    const askedTwice = recordSurveyAsk(asked, afterSnooze);
    expect(askedTwice.asks).toBe(SURVEY_MAX_ASKS);
    const muchLater = new Date(NOW.getTime() + 90 * 24 * 60 * 60 * 1000);
    expect(shouldShowSurveyPrompt(askedTwice, 2, muchLater)).toBe(false);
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
    expect(shouldShowSurveyPrompt(old, 2, NOW)).toBe(true);
  });
});

describe('multi-pick cap (Q7)', () => {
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
