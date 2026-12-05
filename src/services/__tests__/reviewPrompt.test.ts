// Rank 5 store-review request: trigger decision, once-per-install guard,
// survey deferral, and platform availability (expo-store-review mocked).
import { Platform } from 'react-native';
import * as StoreReview from 'expo-store-review';
import { REVIEW_PROMPT_RANK, requestStoreReview, reviewPromptDecision } from '../reviewPrompt';

jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
}));

jest.mock('expo-store-review', () => ({
  isAvailableAsync: jest.fn(),
  hasAction: jest.fn(),
  requestReview: jest.fn(),
}));

const isAvailable = StoreReview.isAvailableAsync as jest.Mock;
const hasAction = StoreReview.hasAction as jest.Mock;
const requestReview = StoreReview.requestReview as jest.Mock;

const setPlatform = (os: string) => {
  (Platform as { OS: string }).OS = os;
};

beforeEach(() => {
  jest.clearAllMocks();
  setPlatform('ios');
  isAvailable.mockResolvedValue(true);
  hasAction.mockResolvedValue(true);
  requestReview.mockResolvedValue(undefined);
});

describe('reviewPromptDecision', () => {
  it('fires on the game that crosses to Rank 5', () => {
    expect(REVIEW_PROMPT_RANK).toBe(5);
    expect(reviewPromptDecision({ rankBefore: 4, rankAfter: 5, reviewPrompted: false, surveyPromptShown: false })).toBe('request');
  });

  it('fires for a player already at Rank 5+ who was never prompted', () => {
    expect(reviewPromptDecision({ rankBefore: 7, rankAfter: 7, reviewPrompted: false, surveyPromptShown: false })).toBe('request');
  });

  it('does not fire below Rank 5', () => {
    expect(reviewPromptDecision({ rankBefore: 3, rankAfter: 4, reviewPrompted: false, surveyPromptShown: false })).toBe('none');
    expect(reviewPromptDecision({ rankBefore: 1, rankAfter: 2, reviewPrompted: false, surveyPromptShown: false })).toBe('none');
  });

  it('never refires once the install has been prompted', () => {
    expect(reviewPromptDecision({ rankBefore: 4, rankAfter: 5, reviewPrompted: true, surveyPromptShown: false })).toBe('none');
    expect(reviewPromptDecision({ rankBefore: 9, rankAfter: 10, reviewPrompted: true, surveyPromptShown: false })).toBe('none');
  });

  it('defers when the survey prompt shows on the same result screen, then fires next game', () => {
    expect(reviewPromptDecision({ rankBefore: 4, rankAfter: 5, reviewPrompted: false, surveyPromptShown: true })).toBe('defer');
    // Next finished game: survey not shown, still unprompted.
    expect(reviewPromptDecision({ rankBefore: 5, rankAfter: 5, reviewPrompted: false, surveyPromptShown: false })).toBe('request');
  });
});

describe('requestStoreReview', () => {
  it('requests the native sheet when available and spends the one prompt', async () => {
    await expect(requestStoreReview()).resolves.toEqual({ requested: true, markPrompted: true });
    expect(requestReview).toHaveBeenCalledTimes(1);
  });

  it('no-ops without spending the prompt when the platform is unavailable', async () => {
    isAvailable.mockResolvedValue(false);
    await expect(requestStoreReview()).resolves.toEqual({ requested: false, markPrompted: false });
    expect(requestReview).not.toHaveBeenCalled();
  });

  it('no-ops when there is no store action to take', async () => {
    hasAction.mockResolvedValue(false);
    await expect(requestStoreReview()).resolves.toEqual({ requested: false, markPrompted: false });
    expect(requestReview).not.toHaveBeenCalled();
  });

  it('is a silent no-op on web', async () => {
    setPlatform('web');
    await expect(requestStoreReview()).resolves.toEqual({ requested: false, markPrompted: false });
    expect(isAvailable).not.toHaveBeenCalled();
    expect(requestReview).not.toHaveBeenCalled();
  });

  it('never throws when the platform errors, and spends nothing', async () => {
    requestReview.mockRejectedValue(new Error('store unavailable'));
    await expect(requestStoreReview()).resolves.toEqual({ requested: false, markPrompted: false });
    isAvailable.mockRejectedValue(new Error('native module missing'));
    await expect(requestStoreReview()).resolves.toEqual({ requested: false, markPrompted: false });
  });
});
