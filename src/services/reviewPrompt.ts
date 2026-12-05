// Native app-store review request (Apple / Google in-app review).
//
// Asked once per install, after the finished game that first takes the
// player to Rank 5 (or their next finished game if they were already
// there). No incentive is ever offered for reviewing, and there is no
// custom pre-prompt: the native sheet is requested directly, and Apple /
// Google decide whether it actually displays under their quotas.
//
// Guard choice: reviewPrompted is set only when requestReview() is
// actually called. When the platform reports unavailable (including
// TestFlight, where iOS reports unavailable), the request stays pending
// and is retried after the next finished game, so a TestFlight tester
// who later installs the store build still gets their one request.
import { Platform } from 'react-native';
import * as StoreReview from 'expo-store-review';

/** Rank that earns the one review request. */
export const REVIEW_PROMPT_RANK = 5;

/** Let the result screen (and its rank-up banner) settle before asking. */
export const REVIEW_PROMPT_DELAY_MS = 1500;

export type ReviewDecision = 'request' | 'defer' | 'none';

/** Pure trigger decision for one finished game.
 *
 *  - Already prompted this install: never again.
 *  - Below Rank 5 after the game: not yet.
 *  - Survey prompt shown on this result screen: defer to the next game
 *    (never stack two prompts on one screen).
 *  - Otherwise (crossed to Rank 5 this game, or already Rank 5+ and
 *    never prompted): request. */
export const reviewPromptDecision = (input: {
  rankBefore: number;
  rankAfter: number;
  reviewPrompted: boolean;
  surveyPromptShown: boolean;
}): ReviewDecision => {
  if (input.reviewPrompted) return 'none';
  if (input.rankAfter < REVIEW_PROMPT_RANK) return 'none';
  if (input.surveyPromptShown) return 'defer';
  return 'request';
};

export interface ReviewRequestOutcome {
  /** requestReview() was called (the platform may still not display it). */
  requested: boolean;
  /** Persist reviewPrompted=true: the one request has been spent. */
  markPrompted: boolean;
}

/** Ask the platform for its review sheet. Never throws; web is a silent
 *  no-op. Availability is checked first: both isAvailableAsync and
 *  hasAction must agree before requestReview() is called. */
export async function requestStoreReview(): Promise<ReviewRequestOutcome> {
  if (Platform.OS === 'web') return { requested: false, markPrompted: false };
  try {
    const available = await StoreReview.isAvailableAsync();
    if (!available) return { requested: false, markPrompted: false };
    const actionable = await StoreReview.hasAction();
    if (!actionable) return { requested: false, markPrompted: false };
    await StoreReview.requestReview();
    return { requested: true, markPrompted: true };
  } catch {
    // A platform hiccup spends nothing: retry after the next game.
    return { requested: false, markPrompted: false };
  }
}
