// Suggestion box delivery: payload shape, the Apps Script POST, and the
// on-device queue (persist-first, flush, retry). The UI confirms on
// queue-persist, never on network delivery.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SUGGESTION_MAX, SUGGESTION_TOKEN } from '../../constants/suggestion';
import {
  buildSuggestionPayload,
  drainSuggestionQueue,
  flushSuggestionQueue,
  loadSuggestionQueue,
  postSuggestionPayload,
  saveSuggestionQueue,
  submitSuggestion,
  type SuggestionPayload,
} from '../suggestionSubmit';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const input = { rank: 6, gamesPlayed: 14, platform: 'ios' };

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('buildSuggestionPayload', () => {
  it('carries the token, trimmed text, and anonymous context', () => {
    const p = buildSuggestionPayload('  More table themes please  ', input);
    expect(p).toEqual({
      token: SUGGESTION_TOKEN,
      suggestion: 'More table themes please',
      app_version: '1.0.0',
      platform: 'iOS',
      rank: 6,
      games_played: 14,
    });
  });

  it('returns null for empty or whitespace-only text', () => {
    expect(buildSuggestionPayload('', input)).toBeNull();
    expect(buildSuggestionPayload('   \n\t ', input)).toBeNull();
  });

  it('caps text at SUGGESTION_MAX', () => {
    const p = buildSuggestionPayload('x'.repeat(SUGGESTION_MAX + 50), input);
    expect(p?.suggestion).toHaveLength(SUGGESTION_MAX);
  });

  it('names platforms like the survey does', () => {
    expect(buildSuggestionPayload('hi', { ...input, platform: 'android' })?.platform).toBe('Android');
    expect(buildSuggestionPayload('hi', { ...input, platform: 'web' })?.platform).toBe('web');
  });
});

describe('postSuggestionPayload', () => {
  const payload = buildSuggestionPayload('hi', input) as SuggestionPayload;

  it('posts JSON as text/plain (no CORS preflight) and reports ok', async () => {
    const fetchImpl = jest.fn(async () => ({ ok: true })) as unknown as typeof fetch;
    await expect(postSuggestionPayload(payload, { fetchImpl })).resolves.toBe(true);
    const [url, init] = (fetchImpl as unknown as jest.Mock).mock.calls[0];
    expect(url).toContain('script.google.com');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'Content-Type': 'text/plain' });
    expect(JSON.parse(init.body)).toEqual(payload);
  });

  it('reports false on HTTP failure and on a thrown fetch', async () => {
    const notOk = jest.fn(async () => ({ ok: false })) as unknown as typeof fetch;
    await expect(postSuggestionPayload(payload, { fetchImpl: notOk })).resolves.toBe(false);
    const boom = jest.fn(async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    await expect(postSuggestionPayload(payload, { fetchImpl: boom })).resolves.toBe(false);
  });
});

describe('queue', () => {
  it('drains oldest-first and stops at the first failure', async () => {
    const a = buildSuggestionPayload('one', input) as SuggestionPayload;
    const b = buildSuggestionPayload('two', input) as SuggestionPayload;
    const sent: string[] = [];
    const { remaining, sent: count } = await drainSuggestionQueue([a, b], async (p) => {
      sent.push(p.suggestion);
      return p.suggestion === 'one';
    });
    expect(sent).toEqual(['one', 'two']);
    expect(count).toBe(1);
    expect(remaining).toEqual([b]);
  });

  it('submit persists to the queue and confirms without waiting on delivery', async () => {
    const neverResolves = jest.fn(() => new Promise<boolean>(() => undefined));
    await expect(submitSuggestion('A Daily Deal!', input, neverResolves)).resolves.toBe(true);
    const queue = await loadSuggestionQueue();
    expect(queue).toHaveLength(1);
    expect(queue[0].suggestion).toBe('A Daily Deal!');
  });

  it('submit returns false for empty text and queues nothing', async () => {
    await expect(submitSuggestion('   ', input)).resolves.toBe(false);
    await expect(loadSuggestionQueue()).resolves.toEqual([]);
  });

  it('submit returns false when the queue write fails', async () => {
    const setItem = AsyncStorage.setItem as jest.Mock;
    setItem.mockRejectedValueOnce(new Error('disk full'));
    await expect(submitSuggestion('hello', input)).resolves.toBe(false);
    await expect(loadSuggestionQueue()).resolves.toEqual([]);
  });

  it('flush delivers queued suggestions and clears them', async () => {
    await saveSuggestionQueue([buildSuggestionPayload('queued one', input) as SuggestionPayload]);
    const send = jest.fn(async () => true);
    await expect(flushSuggestionQueue(send)).resolves.toBe(0);
    expect(send).toHaveBeenCalledTimes(1);
    await expect(loadSuggestionQueue()).resolves.toEqual([]);
  });

  it('flush keeps undelivered suggestions for the next launch', async () => {
    await saveSuggestionQueue([buildSuggestionPayload('still waiting', input) as SuggestionPayload]);
    await expect(flushSuggestionQueue(async () => false)).resolves.toBe(1);
    const queue = await loadSuggestionQueue();
    expect(queue.map((p) => p.suggestion)).toEqual(['still waiting']);
  });
});
