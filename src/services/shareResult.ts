// Result sharing — the native share sheet on iOS/Android, the Web Share
// API on web with a clipboard fallback. The result screen used to call
// navigator.share / navigator.clipboard directly, which do not exist on
// React Native: tapping Share on iOS silently did nothing while the UI
// still toasted "Copied". This service is the one place that knows which
// platform's sharing to use, and it reports what actually happened so
// the UI only claims "Copied" when text really reached the clipboard.
import { Platform, Share } from 'react-native';
import { dayKey } from '../constants/chemistry';

/** Coins for the first completed share each local calendar day. */
export const SHARE_REWARD_COINS = 10;

/** App Store listing the share text invites people to. */
export const APP_STORE_LINK = 'https://apps.apple.com/app/id6842196877';

/** Reward line for the share sheet while today's Coins are still available. */
export const SHARE_REWARD_LINE = `Share today for +${SHARE_REWARD_COINS} Coins.`;

/** The scorecard blurb a player shares. The store link rides at the end so
 *  every share doubles as an invite. */
export const buildResultShareText = (input: {
  partnerName: string;
  won: boolean;
  finalUs: number;
  finalThem: number;
  lastDeal?: { usPromise: number; usWon: number } | null;
}): string =>
  [
    `Backyard Spades — with ${input.partnerName}`,
    `${input.won ? 'Won' : 'Lost'} ${input.finalUs} to ${input.finalThem}`,
    input.lastDeal ? `Promised ${input.lastDeal.usPromise}, won ${input.lastDeal.usWon} in the last deal` : '',
    'Beat our score?',
    `Play Backyard Spades: ${APP_STORE_LINK}`,
  ]
    .filter(Boolean)
    .join('\n');

/** Local calendar day (YYYY-MM-DD) the share reward is keyed to. */
export const shareRewardDay = (now: Date): string => dayKey(now);

/** Is today's share reward still available? */
export const shareRewardAvailable = (lastShareRewardDate: string | null, today: string): boolean =>
  lastShareRewardDate !== today;

export interface ShareRewardClaim {
  /** Coins to add now (0 when nothing is due). */
  coins: number;
  /** Date stamp to persist with the Coins (unchanged when nothing is due). */
  lastShareRewardDate: string | null;
  granted: boolean;
}

/** First completed share of the local day pays; cancels, failures, and
 *  repeat shares the same day pay nothing and never stamp the date.
 *  A successful web copy counts as completed, same as a native share. */
export const claimShareReward = (
  status: ShareOutcome,
  lastShareRewardDate: string | null,
  today: string,
): ShareRewardClaim => {
  const completed = status === 'shared' || status === 'copied';
  if (!completed || !shareRewardAvailable(lastShareRewardDate, today)) {
    return { coins: 0, lastShareRewardDate, granted: false };
  }
  return { coins: SHARE_REWARD_COINS, lastShareRewardDate: today, granted: true };
};

/** What sharing actually did: handed to another app ('shared'), put on
 *  the clipboard ('copied'), cancelled by the player ('dismissed'), or
 *  could not be done at all ('failed'). */
export type ShareOutcome = 'shared' | 'copied' | 'dismissed' | 'failed';

export interface ShareResult {
  status: ShareOutcome;
}

interface WebNavigator {
  share?: (data: { text: string; title?: string }) => Promise<void>;
  clipboard?: { writeText: (text: string) => Promise<void> };
}

const webNavigator = (): WebNavigator | undefined =>
  (globalThis as unknown as { navigator?: WebNavigator }).navigator;

/** A cancelled Web Share sheet rejects with an AbortError. */
const isAbort = (e: unknown): boolean =>
  typeof e === 'object' && e !== null && (e as { name?: string }).name === 'AbortError';

/** Share plain text (the result scorecard blurb). Never throws: every
 *  path resolves to a ShareResult the caller can toast honestly. */
export async function shareResultText(text: string): Promise<ShareResult> {
  if (Platform.OS !== 'web') {
    try {
      const result = await Share.share({ message: text, title: 'Backyard Spades' });
      return { status: result.action === Share.dismissedAction ? 'dismissed' : 'shared' };
    } catch {
      return { status: 'failed' };
    }
  }
  const nav = webNavigator();
  if (nav?.share) {
    try {
      await nav.share({ text, title: 'Backyard Spades' });
      return { status: 'shared' };
    } catch (e) {
      return { status: isAbort(e) ? 'dismissed' : 'failed' };
    }
  }
  if (nav?.clipboard) {
    try {
      await nav.clipboard.writeText(text);
      return { status: 'copied' };
    } catch {
      return { status: 'failed' };
    }
  }
  return { status: 'failed' };
}
