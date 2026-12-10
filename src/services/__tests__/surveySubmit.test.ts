// Player survey delivery: payload/context assembly, the Apps Script
// POST, and the on-device queue (enqueue, flush, retry).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_HOUSE_RULES } from '../../constants/houseRules';
import { SURVEY_TOKEN, SURVEY_VERSION, claimSurveyReward, type SurveyAnswers } from '../../constants/survey';
import {
  buildSurveyContext,
  buildSurveyPayload,
  drainSurveyQueue,
  flushSurveyQueue,
  loadSurveyStore,
  mostPlayedPartnerId,
  platformName,
  postSurveyPayload,
  queueSurveyCompletion,
  submitSurvey,
  type SurveyContextInput,
  type SurveyPayload,
} from '../surveySubmit';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const input = (over: Partial<SurveyContextInput> = {}): SurveyContextInput => ({
  rank: 6,
  gamesPlayed: 14,
  wins: 8,
  gamesWithPartner: { grandma: { played: 4, won: 2 }, milo: { played: 10, won: 6 } },
  chemistryByPartner: { grandma: 12, milo: 55 },
  difficulty: 'easy',
  gameLength: 'quick',
  houseRules: DEFAULT_HOUSE_RULES,
  platform: 'ios',
  ...over,
});

const ANSWERS: SurveyAnswers = {
  q1_partner_smart: 'Sharp — they play like a real partner',
  q7_build_next: ['A coach who explains good moves', 'Jokers as the top spades'],
  q10_change_text: 'More yelling, please',
};

describe('context assembly', () => {
  it('builds the exact context fields the spreadsheet expects', () => {
    const ctx = buildSurveyContext(input(), 'install-123');
    expect(Object.keys(ctx).sort()).toEqual(
      [
        'app_version',
        'chemistry_level',
        'difficulty',
        'game_length',
        'games_played',
        'house_rules',
        'install_id',
        'most_played_partner',
        'platform',
        'rank',
        'survey_version',
        'win_rate_bucket',
      ].sort(),
    );
    expect(ctx.survey_version).toBe(SURVEY_VERSION);
    expect(ctx.platform).toBe('iOS');
    expect(ctx.rank).toBe(6);
    expect(ctx.games_played).toBe(14);
    expect(ctx.win_rate_bucket).toBe('50-74%');
    // Rank 6's floor is Normal, so an Easy choice still reports Normal.
    expect(ctx.difficulty).toBe('Normal');
    expect(ctx.game_length).toBe('Quick');
    expect(ctx.most_played_partner).toBe('Milo');
    expect(ctx.chemistry_level).toBe('In Sync');
    expect(ctx.house_rules).toBe('standard');
    expect(ctx.install_id).toBe('install-123');
  });

  it('names platforms and game lengths for a human reader', () => {
    expect(platformName('web')).toBe('web');
    expect(platformName('ios')).toBe('iOS');
    expect(platformName('android')).toBe('Android');
    expect(buildSurveyContext(input({ gameLength: 'classic' }), 'x').game_length).toBe('Classic');
  });

  it('most-played partner: most games wins, ties keep roster order, none before any game', () => {
    expect(mostPlayedPartnerId({})).toBeNull();
    expect(mostPlayedPartnerId({ sparrowman: { played: 3, won: 1 }, oldman: { played: 3, won: 2 } })).toBe('oldman');
    expect(mostPlayedPartnerId({ sparrowman: { played: 4, won: 1 }, oldman: { played: 3, won: 2 } })).toBe('sparrowman');
    const fresh = buildSurveyContext(input({ gamesWithPartner: {}, gamesPlayed: 0, wins: 0 }), 'x');
    expect(fresh.most_played_partner).toBe('none');
    expect(fresh.win_rate_bucket).toBe('no games');
  });
});

describe('payload', () => {
  it('carries the token and answer labels verbatim', () => {
    const payload = buildSurveyPayload(ANSWERS, buildSurveyContext(input(), 'id-1'));
    expect(payload.token).toBe(SURVEY_TOKEN);
    expect(payload.answers.q1_partner_smart).toBe('Sharp — they play like a real partner');
    expect(payload.answers.q7_build_next).toEqual(['A coach who explains good moves', 'Jokers as the top spades']);
    expect(payload.answers.q4_cards_fair).toBeUndefined();
  });

  it('a fully answered survey carries all ten answer keys the spreadsheet expects', () => {
    const full: SurveyAnswers = {
      q1_partner_smart: 'Fine most of the time',
      q2_steal_feel: 'A little annoying, but fine',
      q3_personality_bars: 'Mostly',
      q4_cards_fair: 'Yes, fair',
      q5_challenge: 'Just right',
      q6_difficulty_accurate: 'Mostly, with the odd surprise',
      q7_build_next: ['A Daily Deal — same cards for everyone, every day'],
      q8_knew_spades: 'No — I learned here',
      q9_pay_preference: 'One payment to unlock everything',
      q10_change_text: 'More table talk, please',
    };
    const payload = buildSurveyPayload(full, buildSurveyContext(input(), 'id-1'));
    expect(Object.keys(payload.answers).sort()).toEqual(
      [
        'q1_partner_smart',
        'q2_steal_feel',
        'q3_personality_bars',
        'q4_cards_fair',
        'q5_challenge',
        'q6_difficulty_accurate',
        'q7_build_next',
        'q8_knew_spades',
        'q9_pay_preference',
        'q10_change_text',
      ].sort(),
    );
    expect(payload.answers).toEqual(full);
  });
});

describe('POST to the Apps Script', () => {
  const payload = buildSurveyPayload(ANSWERS, buildSurveyContext(input(), 'id-1'));

  it('posts JSON as text/plain (no CORS preflight) and treats 2xx as sent', async () => {
    const fetchImpl = jest.fn(async () => ({ ok: true }) as Response);
    await expect(postSurveyPayload(payload, { endpoint: 'https://script.example/exec', fetchImpl })).resolves.toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://script.example/exec');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('text/plain');
    expect(JSON.parse(init.body as string)).toEqual(payload);
  });

  it('reports failure on a non-2xx response or a thrown fetch', async () => {
    await expect(
      postSurveyPayload(payload, { endpoint: 'https://script.example/exec', fetchImpl: async () => ({ ok: false }) as Response }),
    ).resolves.toBe(false);
    await expect(
      postSurveyPayload(payload, {
        endpoint: 'https://script.example/exec',
        fetchImpl: async () => {
          throw new Error('offline');
        },
      }),
    ).resolves.toBe(false);
  });

  it('with no endpoint set, sends nothing and reports not-sent', async () => {
    const fetchImpl = jest.fn(async () => ({ ok: true }) as Response);
    await expect(postSurveyPayload(payload, { endpoint: '', fetchImpl })).resolves.toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('queue', () => {
  const mk = (n: number): SurveyPayload => buildSurveyPayload({ q10_change_text: `note ${n}` }, buildSurveyContext(input(), 'id-1'));

  it('drains oldest-first and clears on success', async () => {
    const sent: string[] = [];
    const { remaining, sent: count } = await drainSurveyQueue([mk(1), mk(2)], async (p) => {
      sent.push(p.answers.q10_change_text ?? '');
      return true;
    });
    expect(sent).toEqual(['note 1', 'note 2']);
    expect(count).toBe(2);
    expect(remaining).toEqual([]);
  });

  it('stops at the first failure and keeps the rest queued', async () => {
    const { remaining, sent } = await drainSurveyQueue([mk(1), mk(2), mk(3)], async (p) => p.answers.q10_change_text === 'note 1');
    expect(sent).toBe(1);
    expect(remaining.map((p) => p.answers.q10_change_text)).toEqual(['note 2', 'note 3']);
  });
});

describe('submit + storage', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('queues the response, records completion, and generates a stable install id', async () => {
    const store = await submitSurvey(ANSWERS, input(), async () => false);
    expect(store.queue).toHaveLength(1);
    expect(store.queue[0].answers).toEqual(ANSWERS);
    expect(store.state.doneVersion).toBe(SURVEY_VERSION);
    expect(store.state.completedVersion).toBe(SURVEY_VERSION);
    expect(store.state.rewardGrantedVersion).toBe(0);
    expect(store.installId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(store.queue[0].context.install_id).toBe(store.installId);

    const again = await submitSurvey({ q5_challenge: 'Too hard' }, input(), async () => false);
    expect(again.installId).toBe(store.installId);
    expect(again.queue).toHaveLength(2);
  });

  it('records completion when queued offline, before any delivery', async () => {
    const queued = await queueSurveyCompletion(ANSWERS, input());
    expect(queued).not.toBeNull();
    expect(queued?.queue).toHaveLength(1);
    expect(queued?.state.completedVersion).toBe(SURVEY_VERSION);
    const reloaded = await loadSurveyStore();
    expect(reloaded.state.completedVersion).toBe(SURVEY_VERSION);
    expect(reloaded.state.rewardGrantedVersion).toBe(0);
    // The persisted completion is exactly what the reward claim pays on.
    expect(claimSurveyReward(reloaded.state, 0).coins).toBe(50);
  });

  it('migrates a pre-reward completion to no retro-grant', async () => {
    await AsyncStorage.setItem(
      'backyard:survey-v1',
      JSON.stringify({
        state: { version: 1, asks: 1, snoozeUntil: null, doneVersion: 1 },
        queue: [],
        installId: 'legacy-install',
      }),
    );
    const store = await loadSurveyStore();
    expect(store.state.doneVersion).toBe(1);
    expect(store.state.completedVersion).toBe(1);
    expect(store.state.rewardGrantedVersion).toBe(1);
    expect(claimSurveyReward(store.state, 0).coins).toBe(0);
  });

  it('a later flush delivers the queue and empties it', async () => {
    await submitSurvey(ANSWERS, input(), async () => false);
    const flushed = await flushSurveyQueue(async () => true);
    expect(flushed.queue).toEqual([]);
    const reloaded = await loadSurveyStore();
    expect(reloaded.queue).toEqual([]);
    expect(reloaded.state.doneVersion).toBe(SURVEY_VERSION);
  });

  it('with the endpoint unset, finished surveys wait in the queue', async () => {
    const store = await submitSurvey(ANSWERS, input());
    expect(store.queue).toHaveLength(1);
    const flushed = await flushSurveyQueue();
    expect(flushed.queue).toHaveLength(1);
  });

  it('loads cleanly from empty or corrupt storage', async () => {
    const empty = await loadSurveyStore();
    expect(empty.queue).toEqual([]);
    expect(empty.state.doneVersion).toBe(0);
    await AsyncStorage.setItem('backyard:survey-v1', 'not json{');
    const corrupt = await loadSurveyStore();
    expect(corrupt.queue).toEqual([]);
    expect(corrupt.installId).toBeNull();
  });
});
