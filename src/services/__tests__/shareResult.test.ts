// Result sharing: the native share sheet on iOS/Android, Web Share with
// a clipboard fallback on web. Every path resolves to an honest status
// so the UI never claims "Copied" when nothing happened (the build-7
// iOS bug: navigator APIs do not exist on React Native).
import { Platform, Share } from 'react-native';
import { shareResultText } from '../shareResult';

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
