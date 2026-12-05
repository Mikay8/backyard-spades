// "Ways to earn Coins" rows for the Coin Shop. Amounts come from the same
// constants the game pays with, so the shop can never promise a number the
// game does not grant. Repeatable rows never grey out; one-time/daily rows
// flip to a done state derived from the profile/survey record.
import { DIFFICULTIES } from './difficulty';
import { GO_ZERO_WIN_COINS_BONUS } from './partners';
import { SURVEY_REWARD_COINS } from './survey';
import { SHARE_REWARD_COINS, shareRewardAvailable } from '../services/shareResult';

export type EarnRowId = 'win' | 'go-zero' | 'survey' | 'share';

export interface EarnRow {
  id: EarnRowId;
  title: string;
  reward: string;
  /** Completed for now: rendered greyed with a check. */
  done: boolean;
  /** Small line under the title (daily reset note). */
  note?: string;
  /** Where tapping the row goes while it can still be earned. */
  action: 'none' | 'survey' | 'share';
}

const WIN_COINS_MIN = Math.min(...DIFFICULTIES.map((d) => d.winCoins));
const WIN_COINS_MAX = Math.max(...DIFFICULTIES.map((d) => d.winCoins));

export const earnCoinRows = (input: {
  surveyCompleted: boolean;
  lastShareRewardDate: string | null;
  today: string;
}): EarnRow[] => {
  const sharedToday = !shareRewardAvailable(input.lastShareRewardDate, input.today);
  return [
    {
      id: 'win',
      title: 'Win a game',
      reward: `+${WIN_COINS_MIN} to +${WIN_COINS_MAX} Coins`,
      done: false,
      action: 'none',
    },
    {
      id: 'go-zero',
      title: 'Go zero and win none',
      reward: `+${GO_ZERO_WIN_COINS_BONUS} Coins bonus`,
      done: false,
      action: 'none',
    },
    input.surveyCompleted
      ? {
          id: 'survey',
          title: 'Survey done',
          reward: `+${SURVEY_REWARD_COINS} Coins`,
          done: true,
          action: 'survey',
        }
      : {
          id: 'survey',
          title: 'Finish the survey',
          reward: `+${SURVEY_REWARD_COINS} Coins`,
          done: false,
          action: 'survey',
        },
    sharedToday
      ? {
          id: 'share',
          title: 'Shared today',
          reward: `+${SHARE_REWARD_COINS} Coins`,
          done: true,
          note: `Back tomorrow for +${SHARE_REWARD_COINS} Coins`,
          action: 'none',
        }
      : {
          id: 'share',
          title: 'Share a result',
          reward: `+${SHARE_REWARD_COINS} Coins, once a day`,
          done: false,
          action: 'share',
        },
  ];
};
