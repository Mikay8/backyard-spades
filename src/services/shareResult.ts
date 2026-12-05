// Result sharing — the native share sheet on iOS/Android, the Web Share
// API on web with a clipboard fallback. The result screen used to call
// navigator.share / navigator.clipboard directly, which do not exist on
// React Native: tapping Share on iOS silently did nothing while the UI
// still toasted "Copied". This service is the one place that knows which
// platform's sharing to use, and it reports what actually happened so
// the UI only claims "Copied" when text really reached the clipboard.
import { Platform, Share } from 'react-native';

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
