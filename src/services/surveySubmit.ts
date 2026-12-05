// Player survey delivery — finished surveys post to a Google Apps Script
// web app attached to Mikayla's spreadsheet, which appends one row per
// response (answers + anonymous context). Responses queue on-device first
// and retry on the next launch, so a finished survey is never lost and
// the player sees the thanks screen regardless of the network.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { chemistryLevelName } from '../constants/chemistry';
import { difficultyDef, effectiveDifficulty, type Difficulty } from '../constants/difficulty';
import type { HouseRules } from '../constants/houseRules';
import { PARTNERS, partnerById } from '../constants/partners';
import {
  APP_VERSION,
  EMPTY_SURVEY_STATE,
  SURVEY_ENDPOINT,
  SURVEY_TOKEN,
  SURVEY_VERSION,
  recordSurveyCompleted,
  surveyHouseRulesSummary,
  winRateBucket,
  type SurveyAnswers,
  type SurveyState,
} from '../constants/survey';

/** Anonymous context attached to every response — no account, no personal
 *  data. Field names match the Apps Script's spreadsheet columns. */
export interface SurveyContext {
  survey_version: number;
  platform: string;
  app_version: string;
  rank: number;
  games_played: number;
  win_rate_bucket: string;
  difficulty: string;
  game_length: string;
  most_played_partner: string;
  chemistry_level: string;
  house_rules: string;
  install_id: string;
}

export interface SurveyPayload {
  token: string;
  answers: SurveyAnswers;
  context: SurveyContext;
}

/** What the store hands over to build a response's context. */
export interface SurveyContextInput {
  rank: number;
  gamesPlayed: number;
  wins: number;
  gamesWithPartner: Record<string, { played: number; won: number }>;
  /** Chemistry points by partner id. */
  chemistryByPartner: Record<string, number>;
  /** The difficulty chosen in Settings (the rank floor applies on top). */
  difficulty: Difficulty;
  gameLength: 'quick' | 'classic';
  houseRules: HouseRules;
  /** Raw platform string; defaults to this device's. */
  platform?: string;
}

export const platformName = (os: string): string => (os === 'ios' ? 'iOS' : os === 'android' ? 'Android' : 'web');

/** The partner with the most finished games; ties keep roster order. */
export const mostPlayedPartnerId = (gamesWithPartner: Record<string, { played: number; won: number }>): string | null => {
  let best: string | null = null;
  let bestPlayed = 0;
  for (const def of PARTNERS) {
    const played = gamesWithPartner[def.id]?.played ?? 0;
    if (played > bestPlayed) {
      best = def.id;
      bestPlayed = played;
    }
  }
  return best;
};

export const buildSurveyContext = (input: SurveyContextInput, installId: string): SurveyContext => {
  const partnerId = mostPlayedPartnerId(input.gamesWithPartner);
  return {
    survey_version: SURVEY_VERSION,
    platform: platformName(input.platform ?? Platform.OS),
    app_version: APP_VERSION,
    rank: input.rank,
    games_played: input.gamesPlayed,
    win_rate_bucket: winRateBucket(input.wins, input.gamesPlayed),
    difficulty: difficultyDef(effectiveDifficulty(input.difficulty, input.rank)).name,
    game_length: input.gameLength === 'classic' ? 'Classic' : 'Quick',
    most_played_partner: partnerId ? partnerById(partnerId).name : 'none',
    chemistry_level: chemistryLevelName(partnerId ? (input.chemistryByPartner[partnerId] ?? 0) : 0),
    house_rules: surveyHouseRulesSummary(input.houseRules),
    install_id: installId,
  };
};

export const buildSurveyPayload = (answers: SurveyAnswers, context: SurveyContext): SurveyPayload => ({
  token: SURVEY_TOKEN,
  answers,
  context,
});

/** POST one payload to the Apps Script. text/plain + a JSON string body
 *  keeps the web build clear of CORS preflight (Apps Script can't answer
 *  one); the script parses the body itself. Any 2xx counts as sent —
 *  Apps Script redirects, and fetch follows. */
export async function postSurveyPayload(
  payload: SurveyPayload,
  opts: { endpoint?: string; fetchImpl?: typeof fetch } = {},
): Promise<boolean> {
  const endpoint = opts.endpoint ?? SURVEY_ENDPOINT;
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

export const enqueueSurvey = (queue: SurveyPayload[], payload: SurveyPayload): SurveyPayload[] => [...queue, payload];

/** Send queued payloads oldest-first, stopping at the first failure so
 *  order is kept and a dead network doesn't burn through the queue. */
export async function drainSurveyQueue(
  queue: SurveyPayload[],
  send: (p: SurveyPayload) => Promise<boolean>,
): Promise<{ remaining: SurveyPayload[]; sent: number }> {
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

const SURVEY_KEY = 'backyard:survey-v1';

export interface SurveyStore {
  state: SurveyState;
  queue: SurveyPayload[];
  /** Random per-install ID, generated once and kept on-device. */
  installId: string | null;
}

export const EMPTY_SURVEY_STORE: SurveyStore = { state: EMPTY_SURVEY_STATE, queue: [], installId: null };

export const newInstallId = (): string =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });

export async function loadSurveyStore(): Promise<SurveyStore> {
  try {
    const raw = await AsyncStorage.getItem(SURVEY_KEY);
    if (!raw) return EMPTY_SURVEY_STORE;
    const parsed = JSON.parse(raw) as Partial<SurveyStore>;
    const rawState = (parsed.state ?? {}) as Partial<SurveyState>;
    const state: SurveyState = { ...EMPTY_SURVEY_STATE, ...rawState };
    // Pre-reward saves have doneVersion but no completed/reward fields.
    // The old code could not tell a completion from a skip, so treat that
    // version's reward as already handled: no retro-grant, prompts stay
    // ended. New completions always write both fields.
    if (rawState.completedVersion === undefined && rawState.rewardGrantedVersion === undefined && state.doneVersion > 0) {
      state.completedVersion = state.doneVersion;
      state.rewardGrantedVersion = state.doneVersion;
    }
    return {
      state,
      queue: Array.isArray(parsed.queue) ? parsed.queue : [],
      installId: typeof parsed.installId === 'string' ? parsed.installId : null,
    };
  } catch {
    return EMPTY_SURVEY_STORE;
  }
}

/** Persist the survey store. Returns false when storage refused the write,
 *  so callers that pay Coins never claim a completion that did not stick. */
export async function saveSurveyStore(store: SurveyStore): Promise<boolean> {
  try {
    await AsyncStorage.setItem(SURVEY_KEY, JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}

/** Try to deliver everything queued. With no endpoint set yet, the queue
 *  simply waits. Returns the store as it now stands. */
export async function flushSurveyQueue(
  send: (p: SurveyPayload) => Promise<boolean> = (p) => postSurveyPayload(p),
): Promise<SurveyStore> {
  const store = await loadSurveyStore();
  if (store.queue.length === 0) return store;
  const { remaining } = await drainSurveyQueue(store.queue, send);
  const next = { ...store, queue: remaining };
  await saveSurveyStore(next);
  return next;
}

/** Queue a finished survey and record the completion on-device. This is
 *  the completion moment: prompts end and the Coin reward becomes
 *  claimable here, whether or not the network can deliver right now.
 *  Returns null when the queue write did not stick, so no reward is paid
 *  for a completion that was not persisted. */
export async function queueSurveyCompletion(
  answers: SurveyAnswers,
  input: SurveyContextInput,
): Promise<SurveyStore | null> {
  let store = await loadSurveyStore();
  const installId = store.installId ?? newInstallId();
  const payload = buildSurveyPayload(answers, buildSurveyContext(input, installId));
  store = { ...store, installId, queue: enqueueSurvey(store.queue, payload), state: recordSurveyCompleted(store.state) };
  const saved = await saveSurveyStore(store);
  return saved ? store : null;
}

/** Finish a survey: queue the response, end prompts for this version, and
 *  try to deliver right away. The response is safely queued either way. */
export async function submitSurvey(
  answers: SurveyAnswers,
  input: SurveyContextInput,
  send: (p: SurveyPayload) => Promise<boolean> = (p) => postSurveyPayload(p),
): Promise<SurveyStore> {
  const queued = await queueSurveyCompletion(answers, input);
  if (!queued) return loadSurveyStore();
  return flushSurveyQueue(send);
}
