// Suggestion box delivery — suggestions post to a Google Apps Script web
// app attached to Mikayla's "Backyard Spades suggestions" spreadsheet,
// which appends one row per suggestion (text + anonymous context). Like
// the survey, suggestions queue on-device first and retry on the next
// launch: the Apps Script can take 30-90s to answer, so the player sees
// "Thanks, sent" as soon as the suggestion is safely queued, never
// waiting on the network.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { SUGGESTION_ENDPOINT, SUGGESTION_MAX, SUGGESTION_TOKEN } from '../constants/suggestion';
import { APP_VERSION } from '../constants/survey';
import { platformName } from './surveySubmit';

/** Row shape the Apps Script expects. Field names match its columns. */
export interface SuggestionPayload {
  token: string;
  suggestion: string;
  app_version: string;
  platform: string;
  rank: number;
  games_played: number;
}

export interface SuggestionContextInput {
  rank: number;
  gamesPlayed: number;
  /** Raw platform string; defaults to this device's. */
  platform?: string;
}

/** Build the payload, or null when there is nothing to send. Text is
 *  trimmed and capped at SUGGESTION_MAX (the box enforces the cap too;
 *  this keeps any other caller honest). */
export const buildSuggestionPayload = (text: string, input: SuggestionContextInput): SuggestionPayload | null => {
  const suggestion = text.trim().slice(0, SUGGESTION_MAX);
  if (!suggestion) return null;
  return {
    token: SUGGESTION_TOKEN,
    suggestion,
    app_version: APP_VERSION,
    platform: platformName(input.platform ?? Platform.OS),
    rank: input.rank,
    games_played: input.gamesPlayed,
  };
};

/** POST one payload to the Apps Script. text/plain + a JSON string body
 *  keeps the web build clear of CORS preflight, same as the survey. */
export async function postSuggestionPayload(
  payload: SuggestionPayload,
  opts: { endpoint?: string; fetchImpl?: typeof fetch } = {},
): Promise<boolean> {
  const endpoint = opts.endpoint ?? SUGGESTION_ENDPOINT;
  if (!endpoint) return false;
  const doFetch = opts.fetchImpl ?? fetch;
  try {
    const res = await doFetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(payload),
    });
    return res.ok;
  } catch {
    return false;
  }
}

// ───────────────────────────── On-device queue

export const enqueueSuggestion = (queue: SuggestionPayload[], payload: SuggestionPayload): SuggestionPayload[] => [
  ...queue,
  payload,
];

/** Send queued payloads oldest-first, stopping at the first failure. */
export async function drainSuggestionQueue(
  queue: SuggestionPayload[],
  send: (p: SuggestionPayload) => Promise<boolean>,
): Promise<{ remaining: SuggestionPayload[]; sent: number }> {
  const remaining = [...queue];
  let sent = 0;
  while (remaining.length > 0) {
    const ok = await send(remaining[0]);
    if (!ok) break;
    remaining.shift();
    sent += 1;
  }
  return { remaining, sent };
}

// ───────────────────────────── Storage

const SUGGESTIONS_KEY = 'backyard:suggestions-v1';

export async function loadSuggestionQueue(): Promise<SuggestionPayload[]> {
  try {
    const raw = await AsyncStorage.getItem(SUGGESTIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as SuggestionPayload[]) : [];
  } catch {
    return [];
  }
}

/** Persist the queue. Returns false when storage refused the write, so
 *  the UI never claims a suggestion was saved when it was not. */
export async function saveSuggestionQueue(queue: SuggestionPayload[]): Promise<boolean> {
  try {
    await AsyncStorage.setItem(SUGGESTIONS_KEY, JSON.stringify(queue));
    return true;
  } catch {
    return false;
  }
}

/** Try to deliver everything queued. Returns how many remain unsent. */
export async function flushSuggestionQueue(
  send: (p: SuggestionPayload) => Promise<boolean> = (p) => postSuggestionPayload(p),
): Promise<number> {
  const queue = await loadSuggestionQueue();
  if (queue.length === 0) return 0;
  const { remaining } = await drainSuggestionQueue(queue, send);
  await saveSuggestionQueue(remaining);
  return remaining.length;
}

/** Queue a suggestion on-device. This is the "sent" moment for the UI:
 *  the suggestion is safe here whether or not the network can deliver
 *  right now. Returns false when the text is empty or the queue write
 *  did not stick. Delivery is kicked off in the background and retried
 *  on the next launch. */
export async function submitSuggestion(
  text: string,
  input: SuggestionContextInput,
  send: (p: SuggestionPayload) => Promise<boolean> = (p) => postSuggestionPayload(p),
): Promise<boolean> {
  const payload = buildSuggestionPayload(text, input);
  if (!payload) return false;
  const queue = await loadSuggestionQueue();
  const saved = await saveSuggestionQueue(enqueueSuggestion(queue, payload));
  if (!saved) return false;
  void flushSuggestionQueue(send).catch(() => undefined);
  return true;
}
