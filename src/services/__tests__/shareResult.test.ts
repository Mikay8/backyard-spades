// Result sharing: the native share sheet on iOS/Android, Web Share with
// a clipboard fallback on web. Every path resolves to an honest status
// so the UI never claims "Copied" when nothing happened (the build-7
// iOS bug: navigator APIs do not exist on React Native).
import { Platform, Share } from 'react-native';
import {
  APP_STORE_LINK,
  SHARE_REWARD_COINS,
  SHARE_REWARD_LINE,
  buildResultShareText,
  claimShareReward,
  shareRewardAvailable,
  shareRewardDay,
  shareResultText,
} from '../shareResult';

jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
  Share: {
    share: jest.fn(),
    sharedAction: 'sharedAction',
    dismissedAction: 'dismissedAction',
  },
}));

const shareMock = Share.share as jest.Mock;
const TEXT = 'Backyard Spades — with Milo\nWon 293 to 243\nBeat our score?';

const setPlatform = (os: string) => {
  (Platform as { OS: string }).OS = os;
};

const setNavigator = (nav: unknown) => {
  Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true, writable: true });
};

const abortError = () => Object.assign(new Error('cancelled'), { name: 'AbortError' });

beforeEach(() => {
  jest.clearAllMocks();
  setPlatform('ios');
  setNavigator(undefined);
});

describe('share text', () => {
  it('keeps the scorecard voice and ends with the App Store invite', () => {
    const text = buildResultShareText({
      partnerName: 'Milo',
      won: true,
      finalUs: 293,
      finalThem: 243,
      lastDeal: { usPromise: 4, usWon: 5 },
    });
    expect(text).toBe(
      [
        'Backyard Spades — with Milo',
        'Won 293 to 243',
        'Promised 4, won 5 in the last deal',
        'Beat our score?',
        `Play Backyard Spades: ${APP_STORE_LINK}`,
      ].join('\n'),
    );
    expect(APP_STORE_LINK).toBe('https://apps.apple.com/app/id6842196877');
    expect(text).toContain(APP_STORE_LINK);
  });

  it('omits the last-deal line when there is no deal to report', () => {
    const text = buildResultShareText({ partnerName: 'Pip', won: false, finalUs: 180, finalThem: 260 });
    expect(text).toContain('Lost 180 to 260');
    expect(text).not.toContain('Promised');
    expect(text.endsWith(APP_STORE_LINK)).toBe(true);
  });
});

describe('daily share reward', () => {
  const TODAY = '2026-12-05';
  const TOMORROW = '2026-12-06';

  it('pays exactly 10 Coins for the first completed share of the day and stamps the date', () => {
    expect(SHARE_REWARD_COINS).toBe(10);
    const claim = claimShareReward('shared', null, TODAY);
    expect(claim.granted).toBe(true);
    expect(claim.coins).toBe(10);
    expect(claim.lastShareRewardDate).toBe(TODAY);
    expect(340 + claim.coins).toBe(350);
  });

  it('pays nothing for a second share the same day', () => {
    const claim = claimShareReward('shared', TODAY, TODAY);
    expect(claim.granted).toBe(false);
    expect(claim.coins).toBe(0);
    expect(claim.lastShareRewardDate).toBe(TODAY);
    expect(shareRewardAvailable(TODAY, TODAY)).toBe(false);
  });

  it('pays again the next local day', () => {
    const claim = claimShareReward('shared', TODAY, TOMORROW);
    expect(claim.granted).toBe(true);
    expect(claim.coins).toBe(SHARE_REWARD_COINS);
    expect(claim.lastShareRewardDate).toBe(TOMORROW);
  });

  it('pays nothing and does not stamp for a cancelled or failed share', () => {
    expect(claimShareReward('dismissed', null, TODAY)).toEqual({ coins: 0, lastShareRewardDate: null, granted: false });
    expect(claimShareReward('failed', null, TODAY)).toEqual({ coins: 0, lastShareRewardDate: null, granted: false });
  });

  it('counts a successful web copy as a completed share', () => {
    const claim = claimShareReward('copied', null, TODAY);
    expect(claim.granted).toBe(true);
    expect(claim.coins).toBe(10);
  });

  it('keys the reward to the local calendar day', () => {
    expect(shareRewardDay(new Date(2026, 11, 5, 23, 59))).toBe('2026-12-05');
    expect(shareRewardDay(new Date(2026, 11, 6, 0, 1))).toBe('2026-12-06');
    expect(SHARE_REWARD_LINE).toContain(`${SHARE_REWARD_COINS} Coins`);
  });
});

describe('native (iOS/Android)', () => {
  it('opens the native share sheet with the message and reports shared', async () => {
    shareMock.mockResolvedValue({ action: 'sharedAction', activityType: 'com.apple.UIKit.activity.Message' });
    await expect(shareResultText(TEXT)).resolves.toEqual({ status: 'shared' });
    expect(shareMock).toHaveBeenCalledTimes(1);
    expect(shareMock).toHaveBeenCalledWith({ message: TEXT, title: 'Backyard Spades' });
  });

  it('reports dismissed when the player cancels the sheet', async () => {
    shareMock.mockResolvedValue({ action: 'dismissedAction' });
    await expect(shareResultText(TEXT)).resolves.toEqual({ status: 'dismissed' });
  });

  it('reports failed when the share sheet errors', async () => {
    shareMock.mockRejectedValue(new Error('no activity'));
    await expect(shareResultText(TEXT)).resolves.toEqual({ status: 'failed' });
  });

  it('never touches navigator on native', async () => {
    const webShare = jest.fn();
    setNavigator({ share: webShare, clipboard: { writeText: jest.fn() } });
    shareMock.mockResolvedValue({ action: 'sharedAction' });
    await shareResultText(TEXT);
    expect(webShare).not.toHaveBeenCalled();
  });
});

describe('web', () => {
  beforeEach(() => setPlatform('web'));

  it('prefers navigator.share and reports shared', async () => {
    const webShare = jest.fn().mockResolvedValue(undefined);
    const writeText = jest.fn();
    setNavigator({ share: webShare, clipboard: { writeText } });
    await expect(shareResultText(TEXT)).resolves.toEqual({ status: 'shared' });
    expect(webShare).toHaveBeenCalledWith({ text: TEXT, title: 'Backyard Spades' });
    expect(writeText).not.toHaveBeenCalled();
    expect(shareMock).not.toHaveBeenCalled();
  });

  it('falls back to the clipboard and reports copied', async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    setNavigator({ clipboard: { writeText } });
    await expect(shareResultText(TEXT)).resolves.toEqual({ status: 'copied' });
    expect(writeText).toHaveBeenCalledWith(TEXT);
  });

  it('reports dismissed when the player cancels the web share', async () => {
    setNavigator({ share: jest.fn().mockRejectedValue(abortError()) });
    await expect(shareResultText(TEXT)).resolves.toEqual({ status: 'dismissed' });
  });

  it('reports failed when web share errors for another reason', async () => {
    setNavigator({ share: jest.fn().mockRejectedValue(new Error('denied')) });
    await expect(shareResultText(TEXT)).resolves.toEqual({ status: 'failed' });
  });

  it('reports failed when the clipboard write is refused', async () => {
    setNavigator({ clipboard: { writeText: jest.fn().mockRejectedValue(new Error('not focused')) } });
    await expect(shareResultText(TEXT)).resolves.toEqual({ status: 'failed' });
  });

  it('reports failed when neither web API exists', async () => {
    setNavigator({});
    await expect(shareResultText(TEXT)).resolves.toEqual({ status: 'failed' });
  });
});
