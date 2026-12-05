// Player survey: question set, prompt timing/snooze rules, multi-pick
// cap, and the anonymous-context helpers.
import { DEFAULT_HOUSE_RULES } from '../houseRules';
import {
  EMPTY_SURVEY_STATE,
  SURVEY_MAX_ASKS,
  SURVEY_PROMPT_BODY,
  SURVEY_PROMPT_MIN_RANK,
  SURVEY_QUESTIONS,
  SURVEY_REWARD_COINS,
  SURVEY_SNOOZE_MS,
  SURVEY_TEXT_MAX,
  SURVEY_VERSION,
  claimSurveyReward,
  currentSurveyState,
  recordSurveyAsk,
  recordSurveyCompleted,
  recordSurveySkipped,
  shouldShowSurveyPrompt,
  surveyHouseRulesSummary,
  surveyRewardAvailable,
  toggleSurveyPick,
  winRateBucket,
  type SurveyState,
} from '../survey';

const NOW = new Date('2026-12-02T12:00:00Z');
const state = (over: Partial<SurveyState>): SurveyState => ({ ...EMPTY_SURVEY_STATE, ...over });

describe('question set', () => {
  it('has 9 tap questions then the optional text question, keys in order', () => {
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
      'q10_change_text',
    ]);
    const last = SURVEY_QUESTIONS[SURVEY_QUESTIONS.length - 1];
    expect(last.textInput).toBe(true);
    expect(last.options).toBeUndefined();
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
  it('waits for Rank 3: no prompt at Rank 2, prompt when Rank 3 is reached', () => {
    expect(SURVEY_PROMPT_MIN_RANK).toBe(3);
    expect(shouldShowSurveyPrompt(state({}), 1, NOW)).toBe(false);
    expect(shouldShowSurveyPrompt(state({}), 2, NOW)).toBe(false);
    expect(shouldShowSurveyPrompt(state({}), 3, NOW)).toBe(true);
  });

  it('prompts a Rank 5 player who has never been asked', () => {
    expect(shouldShowSurveyPrompt(state({}), 5, NOW)).toBe(true);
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
    expect(shouldShowSurveyPrompt(askedTwice, 5, muchLater)).toBe(false);
  });

  it('completing or skipping ends prompts for this version', () => {
    const completed = recordSurveyCompleted(state({}));
    expect(completed.doneVersion).toBe(SURVEY_VERSION);
    expect(completed.completedVersion).toBe(SURVEY_VERSION);
    expect(shouldShowSurveyPrompt(completed, 99, NOW)).toBe(false);
    const skipped = recordSurveySkipped(state({}));
    expect(skipped.doneVersion).toBe(SURVEY_VERSION);
    expect(skipped.completedVersion).toBe(0);
    expect(shouldShowSurveyPrompt(skipped, 99, NOW)).toBe(false);
  });

  it('a version bump re-asks: old counters reset, history kept', () => {
    const old: SurveyState = {
      version: SURVEY_VERSION - 1,
      asks: SURVEY_MAX_ASKS,
      snoozeUntil: new Date(NOW.getTime() + SURVEY_SNOOZE_MS).toISOString(),
      doneVersion: SURVEY_VERSION - 1,
      completedVersion: SURVEY_VERSION - 1,
      rewardGrantedVersion: SURVEY_VERSION - 1,
    };
    const cur = currentSurveyState(old);
    expect(cur.version).toBe(SURVEY_VERSION);
    expect(cur.asks).toBe(0);
    expect(cur.snoozeUntil).toBeNull();
    expect(cur.doneVersion).toBe(SURVEY_VERSION - 1);
    expect(cur.completedVersion).toBe(SURVEY_VERSION - 1);
    expect(cur.rewardGrantedVersion).toBe(SURVEY_VERSION - 1);
    expect(shouldShowSurveyPrompt(old, 3, NOW)).toBe(true);
    expect(shouldShowSurveyPrompt(old, 2, NOW)).toBe(false);
  });
});

describe('completion reward', () => {
  it('grants exactly 50 Coins once on completion', () => {
    expect(SURVEY_REWARD_COINS).toBe(50);
    const claim = claimSurveyReward(recordSurveyCompleted(state({})), 0);
    expect(claim.grantedNow).toBe(true);
    expect(claim.coins).toBe(50);
    expect(claim.state.rewardGrantedVersion).toBe(SURVEY_VERSION);
    expect(claim.profileRewardVersion).toBe(SURVEY_VERSION);
    expect(340 + claim.coins).toBe(390);
  });

  it('never grants twice across remounts/restarts (persisted flags)', () => {
    const first = claimSurveyReward(recordSurveyCompleted(state({})), 0);
    const second = claimSurveyReward(first.state, first.profileRewardVersion);
    expect(second.grantedNow).toBe(false);
    expect(second.coins).toBe(0);
    expect(second.alreadyGranted).toBe(true);
    // Profile marker saved but survey flag lost: still no second grant,
    // the claim only repairs the survey flag.
    const repaired = claimSurveyReward(recordSurveyCompleted(state({})), SURVEY_VERSION);
    expect(repaired.coins).toBe(0);
    expect(repaired.state.rewardGrantedVersion).toBe(SURVEY_VERSION);
  });

  it('grants nothing for a skip, a snooze, or an unanswered ask', () => {
    expect(claimSurveyReward(recordSurveySkipped(state({})), 0).coins).toBe(0);
    expect(claimSurveyReward(recordSurveyAsk(state({}), NOW), 0).coins).toBe(0);
    expect(claimSurveyReward(state({}), 0).coins).toBe(0);
  });

  it('a persisted completion stays claimable after a restart', () => {
    const pending = recordSurveyCompleted(state({}));
    expect(pending.rewardGrantedVersion).toBe(0);
    expect(surveyRewardAvailable(pending, 0)).toBe(true);
    expect(claimSurveyReward(pending, 0).coins).toBe(SURVEY_REWARD_COINS);
  });

  it('prompt copy names the reward from the single constant', () => {
    expect(SURVEY_PROMPT_BODY).toContain(`${SURVEY_REWARD_COINS} Coins`);
    expect(SURVEY_PROMPT_BODY).toContain('50 Coins');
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
