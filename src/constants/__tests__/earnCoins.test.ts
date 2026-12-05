// Coin Shop "Ways to earn Coins": row states derive from the profile and
// survey record; amounts single-source the game's payout constants.
import { earnCoinRows } from '../earnCoins';
import { GO_ZERO_WIN_COINS_BONUS } from '../partners';
import { SURVEY_REWARD_COINS, surveyCompleted, recordSurveyCompleted, recordSurveySkipped, EMPTY_SURVEY_STATE } from '../survey';
import { SHARE_REWARD_COINS } from '../../services/shareResult';

const TODAY = '2026-12-05';
const TOMORROW = '2026-12-06';

describe('earnCoinRows', () => {
  it('starts with every row available and amounts from the payout constants', () => {
    const rows = earnCoinRows({ surveyCompleted: false, lastShareRewardDate: null, today: TODAY });
    expect(rows.map((r) => r.id)).toEqual(['win', 'go-zero', 'survey', 'share']);
    expect(rows.every((r) => !r.done)).toBe(true);
    expect(rows[0].reward).toBe('+20 to +60 Coins');
    expect(rows[1].reward).toBe(`+${GO_ZERO_WIN_COINS_BONUS} Coins bonus`);
    expect(rows[2].reward).toBe(`+${SURVEY_REWARD_COINS} Coins`);
    expect(rows[2].action).toBe('survey');
    expect(rows[3].reward).toBe(`+${SHARE_REWARD_COINS} Coins, once a day`);
    expect(rows[3].action).toBe('share');
  });

  it('greys the survey row once the survey is completed', () => {
    const rows = earnCoinRows({ surveyCompleted: true, lastShareRewardDate: null, today: TODAY });
    const survey = rows.find((r) => r.id === 'survey');
    expect(survey?.done).toBe(true);
    expect(survey?.title).toBe('Survey done');
  });

  it('greys the share row after today\'s rewarded share, available again tomorrow', () => {
    const today = earnCoinRows({ surveyCompleted: false, lastShareRewardDate: TODAY, today: TODAY });
    const shareToday = today.find((r) => r.id === 'share');
    expect(shareToday?.done).toBe(true);
    expect(shareToday?.title).toBe('Shared today');
    expect(shareToday?.note).toContain('tomorrow');
    const tomorrow = earnCoinRows({ surveyCompleted: false, lastShareRewardDate: TODAY, today: TOMORROW });
    const shareTomorrow = tomorrow.find((r) => r.id === 'share');
    expect(shareTomorrow?.done).toBe(false);
    expect(shareTomorrow?.title).toBe('Share a result');
  });

  it('win and go-zero rows are always available', () => {
    const rows = earnCoinRows({ surveyCompleted: true, lastShareRewardDate: TODAY, today: TODAY });
    expect(rows.find((r) => r.id === 'win')?.done).toBe(false);
    expect(rows.find((r) => r.id === 'go-zero')?.done).toBe(false);
  });
});

describe('surveyCompleted derivation (Settings + shop done state)', () => {
  it('is true only after an actual finish, not after a skip', () => {
    expect(surveyCompleted(EMPTY_SURVEY_STATE)).toBe(false);
    expect(surveyCompleted(recordSurveySkipped(EMPTY_SURVEY_STATE))).toBe(false);
    expect(surveyCompleted(recordSurveyCompleted(EMPTY_SURVEY_STATE))).toBe(true);
  });
});
