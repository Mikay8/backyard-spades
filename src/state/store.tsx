// On-device state only — brief §17. No accounts, no server. Mirrors the
// Flapjack21 AsyncStorage pattern (JSON under a namespaced key, silent
// failure leaves the game playable).
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  isPlaytestSeed,
  seedCanSetRank,
  seedFreeBuy,
  seedInitialProfile,
  seedLoadedCoins,
  seedLoadedOwned,
} from './profileSeed';
import {
  GO_ZERO_WIN_COINS_BONUS,
  LOSS_COINS,
  PARTNERS,
  STARTER_COINS,
  partnerById,
  rankForXp,
  type PartnerDef,
  xpForGame,
  xpForRank,
  currentPartnerId,
  ownedWithFreeAtRank,
} from '../constants/partners';
import { currentItemId, effectiveStats, itemById, itemPrice, partnerFirstName } from '../constants/items';
import {
  EMPTY_PARTNER_STATS,
  applyDayStreak,
  applyGameToStats,
  chemistryLevel,
  chemistryLevelName,
  computeChemistryGain,
  dayKey,
  seedPartnerStats,
  type ChemistryGainLine,
  type PartnerStatsRecord,
} from '../constants/chemistry';
import { difficultyDef, effectiveDifficulty, type Difficulty } from '../constants/difficulty';
import { DEFAULT_HOUSE_RULES, mergeHouseRules, type HouseRules } from '../constants/houseRules';
import { difficultyForExperience, type ExperienceLevel } from '../constants/experience';
import {
  claimSurveyReward,
  recordSurveyAsk,
  recordSurveySkipped,
  type SurveyAnswers,
  type SurveyState,
} from '../constants/survey';
import {
  EMPTY_SURVEY_STORE,
  flushSurveyQueue,
  loadSurveyStore,
  queueSurveyCompletion,
  saveSurveyStore,
  type SurveyStore,
} from '../services/surveySubmit';
import { flushSuggestionQueue } from '../services/suggestionSubmit';
import { claimShareReward, shareRewardDay, type ShareOutcome } from '../services/shareResult';
import { requestStoreReview, reviewPromptDecision } from '../services/reviewPrompt';
import { createGame, soloPlaceOf, soloStandings, type DealResult, type GameState } from '../engine/game';
import { castById } from '../constants/cast';
import { EMPTY_SCOUT, scoutReads, updateScout, type ScoutProfile } from '../engine/scout';
import { createChallengeGame, type ChallengeData } from '../engine/challenge';

const PROFILE_KEY = 'backyard:profile-v1';
const SETTINGS_KEY = 'backyard:settings-v1';

export interface LastGame {
  partnerId: string;
  won: boolean;
  finalUs: number;
  finalThem: number;
  coinsEarned: number;
  dateISO: string;
}

export interface Profile {
  xp: number;
  coins: number;
  owned: string[];
  favourite: string | null;
  gamesPlayed: number;
  wins: number;
  gamesWithPartner: Record<string, { played: number; won: number }>;
  /** Per-partner record + chemistry (seeded from gamesWithPartner on old saves). */
  partnerStats: Record<string, PartnerStatsRecord>;
  lastGame: LastGame | null;
  tutorialDone: boolean;
  /** The welcome screen has been through (first run only). */
  welcomed: boolean;
  /** A shared-game code waiting while a first-timer plays the tutorial. */
  pendingChallengeCode: string | null;
  /** The new-player intro popup on the Pick screen has been dismissed. */
  seenPickIntro: boolean;
  /** The Hard/Expert "Spades, but different" popup has been dismissed.
   *  Separate flag: it shows once on a player's first Hard/Expert pick,
   *  even if they started on Easy or Normal. */
  seenHardIntro: boolean;
  /** The "Welcome to Hard" bluffing explainer has been shown (rank-up to
   *  Hard, or a first Hard/Expert game after starting lower). */
  seenBluffIntro: boolean;
  /** Experience level picked on the welcome screen (sets starting difficulty). */
  experience: ExperienceLevel | null;
  /** Shed items owned (id → true). */
  items: Record<string, boolean>;
  /** Equipped item per partner (partnerId → itemId). One item per partner. */
  equip: Record<string, string>;
  /** Cheater's Mirror peeks left. */
  mirror: number;
  /** Lucky Clover uses left (one per deal). */
  clover: number;
  /** Sneaky Sunglasses uses left (one per deal). */
  shades: number;
  cloak: number;
  /** Partner currently picked (Home, Pick, Shed equip target). */
  picked: string;
  /** Highest survey version whose completion Coins are in this balance.
   *  Saved in the same profile record as the Coins, so the grant and its
   *  marker can never split across a restart. */
  surveyRewardVersion: number;
  /** Local day (YYYY-MM-DD) the daily share Coins were last granted. */
  lastShareRewardDate: string | null;
  /** The one native store-review request has been made on this install. */
  reviewPrompted: boolean;
  /** A review request is owed but was deferred (survey prompt shared the
   *  result screen, or the platform was unavailable). Retried after the
   *  next finished game. */
  reviewPending: boolean;
  /** What the neighborhood has noticed about your play (on-device only). */
  scout: ScoutProfile;
}

export const EMPTY_PROFILE: Profile = {
  xp: 0,
  coins: STARTER_COINS,
  owned: ['milo'],
  favourite: null,
  gamesPlayed: 0,
  wins: 0,
  gamesWithPartner: {},
  partnerStats: {},
  lastGame: null,
  tutorialDone: false,
  welcomed: false,
  pendingChallengeCode: null,
  seenPickIntro: false,
  seenHardIntro: false,
  seenBluffIntro: false,
  experience: null,
  items: {},
  equip: {},
  mirror: 0,
  clover: 0,
  shades: 0,
  cloak: 0,
  picked: 'milo',
  surveyRewardVersion: 0,
  lastShareRewardDate: null,
  reviewPrompted: false,
  reviewPending: false,
  scout: EMPTY_SCOUT,
};

/** On the Railway development website only, every partner is owned from
 *  the start with a bottomless Coin balance, so all 9 partners (and Shed
 *  items) can be play-tested without grinding rank + Coins. Everywhere
 *  else (and always on native) this is exactly EMPTY_PROFILE. The dev
 *  behavior lives in profileSeed.ts; the native build resolves
 *  profileSeed.native.ts, where it does not exist. */
const ALL_PARTNER_IDS = PARTNERS.map((p) => p.id);
const INITIAL_PROFILE: Profile = seedInitialProfile(EMPTY_PROFILE, ALL_PARTNER_IDS);

export interface Settings {
  /** Master switch: off silences music and sound effects. */
  sound: boolean;
  /** Background music level, 0–10. */
  musicVolume: number;
  /** Sound effects level, 0–10. */
  sfxVolume: number;
  haptics: boolean;
  reducedMotion: boolean;
  /** Table talk: crew members yell out on big moments. */
  tableTalk: boolean;
  colourVision: boolean;
  cardSize: 'normal' | 'large';
  tableTheme: 'check' | 'grass' | 'wood';
  cardBack: 'check' | 'green' | 'navy';
  /** Quick = first to 250, Classic = first to 500. */
  gameLength: 'quick' | 'classic';
  /** Difficulty you chose. You never play below your rank's minimum (effectiveDifficulty). */
  difficulty: Difficulty;
  /** Opponents may lie on Hard/Expert (Call it! catches). Off: straight game, no catch points. */
  lying: boolean;
  /** House rules: table preferences, snapshotted into each game at start. */
  houseRules: HouseRules;
}

export const DEFAULT_SETTINGS: Settings = {
  sound: true,
  // Music sits low as ambience; effects a little louder so they read over it.
  musicVolume: 2,
  sfxVolume: 4,
  haptics: true,
  reducedMotion: false,
  tableTalk: true,
  colourVision: false,
  cardSize: 'normal',
  tableTheme: 'check',
  cardBack: 'check',
  gameLength: 'quick',
  difficulty: 'easy',
  lying: true,
  houseRules: DEFAULT_HOUSE_RULES,
};

export interface GameResult {
  partnerId: string;
  won: boolean;
  finalUs: number;
  finalThem: number;
  deals: DealResult[];
  coinsEarned: number;
  xpEarned: number;
  rankBefore: number;
  rankAfter: number;
  partnerReview: string;
  partnerReview2: string | null;
  playerWentZeroClean: boolean;
  newlyBuyable: PartnerDef[];
  /** Free partners who joined because this game reached their rank. */
  newlyJoined: PartnerDef[];
  /** Difficulty the game was played at (sets the win Coins). */
  difficulty: Difficulty;
  /** House rules the game was played under (for the scorecard). */
  rules: HouseRules;
  /** Chemistry earned with this partner, for the result screen. */
  chemistry: {
    from: number;
    to: number;
    total: number;
    lines: ChemistryGainLine[];
    capped: boolean;
    leveled: boolean;
    levelName: string;
  };
  /** Best Friend win bonus included in coinsEarned (0 when none). */
  favouriteBonus: number;
  liesCaught: number;
  /** Everything a shared-game code needs to deal this game again. */
  seed: number;
  opponents: [string, string];
  /** Item the partner wore (null = bare). */
  itemId: string | null;
  target: number;
  /** Set when this result came from a shared-game challenge. */
  challenge: { senderWon: boolean; senderUs: number; senderThem: number } | null;
  /** Teamwork perks and Clover redeals the game was played with, so a
   *  shared code replays them for the receiver. */
  chemistryLevel: number;
  seePartnerPromise: boolean;
  cloverDeals: number[];
  liesEnabled: boolean;
  /** Solo table result: final standings 1st to 4th (null in partner games). */
  solo: { place: number; standings: { seat: number; name: string; points: number; place: number }[] } | null;
}

/** Points needed to win a game with these settings. */
export const targetFor = (s: Settings): number => (s.gameLength === 'classic' ? 500 : 250);

async function getJSON<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

async function setJSON(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage unavailable — the game still plays.
  }
}

interface AppContextValue {
  profile: Profile;
  settings: Settings;
  loaded: boolean;
  rank: number;
  /** True only on the Railway development website; always false on native. */
  isPlaytestSeed: boolean;
  game: GameState | null;
  result: GameResult | null;
  /** Last finished game, kept after a new game starts so Home's last-game
   *  card can open the result screen read-only (brief §12.1). */
  lastResult: GameResult | null;
  startGame: (partnerId: string, opts?: { solo?: boolean; soloOpponents?: [string, string, string] }) => void;
  startChallenge: (data: ChallengeData) => void;
  setGame: (g: GameState | null) => void;
  finishGame: (g: GameState) => GameResult;
  buyPartner: (partnerId: string) => boolean;
  /** Rank 10+: mark a favourite partner (null clears it). */
  setFavourite: (partnerId: string | null) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  markTutorialDone: () => void;
  /** Finish the welcome screen: record experience, set starting difficulty. */
  completeWelcome: (experience: ExperienceLevel) => void;
  markWelcomed: () => void;
  setPendingChallenge: (code: string | null) => void;
  resetAll: () => void;
  /** Buy a Shed item. Returns false when short of Coins. */
  buyItem: (itemId: string) => boolean;
  /** Buy a Shed item and put it on a partner in one step. False when short. */
  buyAndEquipItem: (itemId: string, partnerId: string) => boolean;
  /** Equip (or take off, if already on) an item on a partner. */
  equipItem: (itemId: string, partnerId: string) => void;
  /** Spend one Cheater's Mirror peek. */
  spendMirror: () => void;
  /** Spend one Lucky Clover. */
  spendClover: () => void;
  /** Spend one pair of Sneaky Sunglasses. */
  spendShades: () => void;
  spendCloak: () => void;
  /** Add Coins (Coin Shop — mock purchases for now, no payment taken). */
  addCoins: (n: number) => void;
  /** Pay today's share Coins after a completed share. Resolves to the
   *  Coins actually granted (0 when cancelled, failed, or already paid
   *  today); the balance and date stamp persist together. */
  grantShareReward: (status: ShareOutcome) => Promise<number>;
  /** After a finished game: request the native store-review sheet when
   *  Rank 5 has been reached and this install has not been asked yet.
   *  Defers (persisting reviewPending) when the survey prompt shared the
   *  result screen. Never offers anything for reviewing. */
  maybeRequestReview: (input: { rankBefore: number; rankAfter: number; surveyPromptShown: boolean }) => Promise<void>;
  /** Dev-only: jump to a rank for testing (Settings → Development).
   *  No-op in production. Sets XP to the start of that rank. */
  setRank: (rank: number) => void;
  setPicked: (partnerId: string) => void;
  /** The new-player intro popup on the Pick screen was dismissed. */
  markPickIntroSeen: () => void;
  /** Dismiss the Welcome to Hard bluffing explainer for good. */
  markBluffIntroSeen: () => void;
  /** Player survey prompt state: asks shown, snooze, version done. */
  surveyState: SurveyState;
  /** The result-screen prompt card was shown: count the ask, start the snooze. */
  recordSurveyPromptShown: () => void;
  /** Survey closed without finishing: prompts end for this version. */
  skipSurvey: () => void;
  /** Survey finished: queue the response for delivery, end prompts, and
   *  grant the one-time completion Coins. Resolves ok=false when the
   *  on-device queue write did not stick (nothing was recorded or paid). */
  finishSurvey: (answers: SurveyAnswers) => Promise<{ ok: boolean; rewardGranted: boolean; coins: number }>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const useApp = (): AppContextValue => {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
};

export const partnerReviewLines = (
  g: GameState,
  stats?: PartnerStatsRecord,
): { line1: string; line2: string | null } => {
  const partner = partnerById(g.partnerId);
  const promised = g.dealHistory.reduce((s, d) => s + d.partnerPromise, 0);
  const won = g.dealHistory.reduce((s, d) => s + d.partnerWon, 0);
  const line1 = `${partnerFirstName(partner.id)} promised ${promised}, won ${won}.`;
  let line2: string | null = null;
  // Best Friend: the review turns personal.
  if (stats && stats.chemistry >= 80) {
    line2 = `${partnerFirstName(partner.id)} trusts your promises now — ${stats.games} games, ${stats.wins} wins together.`;
    return { line1, line2 };
  }
  if (g.partnerId === 'oldman' && g.partnerStats.ledLow > 0) {
    line2 = `Old Man led low ${g.partnerStats.ledLow} time${g.partnerStats.ledLow === 1 ? '' : 's'}.`;
  } else if (g.partnerStats.stole > 0) {
    line2 = `${partnerFirstName(partner.id)} took ${g.partnerStats.stole} round${g.partnerStats.stole === 1 ? '' : 's'} you had covered.`;
  } else if (g.partnerId === 'milo') {
    line2 = 'Milo got the spades out early.';
  } else if (g.partnerId === 'becky') {
    line2 = 'Becky never wasted a spade. Bronco growled at every one.';
  }
  return { line1, line2 };
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [profile, setProfile] = useState<Profile>(INITIAL_PROFILE);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const [game, setGameState] = useState<GameState | null>(null);
  const [result, setResult] = useState<GameResult | null>(null);
  const [lastResult, setLastResult] = useState<GameResult | null>(null);
  const [surveyStore, setSurveyStore] = useState<SurveyStore>(EMPTY_SURVEY_STORE);
  const profileRef = useRef(profile);
  const settingsRef = useRef(settings);
  const surveyRef = useRef(surveyStore);
  useEffect(() => {
    profileRef.current = profile;
    settingsRef.current = settings;
    surveyRef.current = surveyStore;
  });

  /** Persist a profile and only then show it: reward grants use this so a
   *  "+Coins" claim is never made for a balance that did not stick. */
  const persistProfileStrict = useCallback(async (p: Profile): Promise<boolean> => {
    try {
      await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(p));
    } catch {
      return false;
    }
    profileRef.current = p;
    setProfile(p);
    return true;
  }, []);

  /** Pay the survey completion Coins if this survey store is due them.
   *  Coins and the profile reward marker persist in one profile write;
   *  the survey flag is repaired afterwards, so a crash between the two
   *  writes can neither double-pay nor lose a due reward. */
  const applySurveyReward = useCallback(
    async (storeIn: SurveyStore): Promise<{ store: SurveyStore; grantedNow: boolean; coins: number }> => {
      const p = profileRef.current;
      const claim = claimSurveyReward(storeIn.state, p.surveyRewardVersion ?? 0);
      if (claim.coins > 0) {
        const ok = await persistProfileStrict({
          ...p,
          coins: p.coins + claim.coins,
          surveyRewardVersion: claim.profileRewardVersion,
        });
        if (!ok) return { store: storeIn, grantedNow: false, coins: 0 };
      }
      const nextStore: SurveyStore = { ...storeIn, state: claim.state };
      if (claim.state !== storeIn.state) {
        await saveSurveyStore(nextStore);
        surveyRef.current = nextStore;
        setSurveyStore(nextStore);
      }
      return { store: nextStore, grantedNow: claim.grantedNow, coins: claim.grantedNow ? claim.coins : 0 };
    },
    [persistProfileStrict],
  );

  useEffect(() => {
    (async () => {
      const [p, s, sv] = await Promise.all([
        getJSON<Profile>(PROFILE_KEY),
        getJSON<Settings>(SETTINGS_KEY),
        loadSurveyStore(),
      ]);
      let loadedProfile: Profile = INITIAL_PROFILE;
      if (p) {
        // New cast (Dec 2026): move anything saved under an old partner id
        // (Uncle Dre, Marcus, ...) over to the character who took that slot.
        const mid = currentPartnerId;
        const remap = <T,>(o: Record<string, T> | undefined): Record<string, T> =>
          Object.fromEntries(Object.entries(o ?? {}).map(([k, v]) => [mid(k), v]));
        p.owned = (p.owned ?? []).map(mid);
        p.equip = remap(p.equip);
        p.gamesWithPartner = remap(p.gamesWithPartner);
        p.partnerStats = remap(p.partnerStats);
        if (p.picked) p.picked = mid(p.picked);
        if (p.favourite) p.favourite = mid(p.favourite);
        if (p.lastGame) p.lastGame = { ...p.lastGame, partnerId: mid(p.lastGame.partnerId) };
        // Items replaced over time (Grandma's Glasses -> Slice of Cake).
        p.items = Object.fromEntries(Object.entries(p.items ?? {}).map(([k, v]) => [currentItemId(k), v]));
        p.equip = Object.fromEntries(Object.entries(p.equip).map(([k, v]) => [k, currentItemId(v)]));
        // The Lucky Clover used to be worn by a partner; it's now a one-use
        // item. Turn an owned clover into one use and take it off whoever wore it.
        const hadClover = !!p.items?.clover;
        const items = { ...(p.items ?? {}) };
        delete items.clover;
        const equip = Object.fromEntries(Object.entries(p.equip ?? {}).filter(([, it]) => it !== 'clover'));
        // Chemistry arrived after gamesWithPartner: seed each partner's
        // record from the old tally so nobody's history is lost.
        const partnerStats: Record<string, PartnerStatsRecord> = { ...(p.partnerStats ?? {}) };
        for (const [id, t] of Object.entries(p.gamesWithPartner ?? {})) {
          if (!partnerStats[id]) partnerStats[id] = seedPartnerStats(t.played, t.won);
        }
        // Free partners join at their rank; partners already owned stay
        // owned even if a curve change drops the rank (buying checks rank
        // at purchase time). Anything pointing at a partner you do not
        // have falls back: picked -> the starter, favourite cleared,
        // their equipped item back in the Shed.
        const owned = seedLoadedOwned(ownedWithFreeAtRank(p.owned ?? [], rankForXp(p.xp ?? 0)), ALL_PARTNER_IDS);
        const equipOwned = Object.fromEntries(Object.entries(equip).filter(([id]) => owned.includes(id)));
        loadedProfile = {
          ...EMPTY_PROFILE,
          ...p,
          items,
          equip: equipOwned,
          partnerStats,
          picked: p.picked && owned.includes(p.picked) ? p.picked : PARTNERS[0].id,
          favourite: p.favourite && owned.includes(p.favourite) ? p.favourite : null,
          // Players from before the welcome screen existed skip it.
          scout: p.scout ?? EMPTY_SCOUT,
          welcomed: p.welcomed ?? ((p.gamesPlayed ?? 0) > 0 || !!p.tutorialDone || !!p.lastGame),
          // Anyone with history is not a new player: no intro popup.
          seenPickIntro: p.seenPickIntro ?? ((p.gamesPlayed ?? 0) > 0 || !!p.tutorialDone || !!p.lastGame),
          seenHardIntro: p.seenHardIntro ?? false,
          seenBluffIntro: p.seenBluffIntro ?? false,
          clover: (p.clover ?? 0) + (hadClover ? 1 : 0),
          // On the dev website, a profile carried over from prod gets
          // everyone plus the bottomless balance (profileSeed.ts).
          owned,
          coins: seedLoadedCoins(p.coins),
        };
      }
      if (s) setSettings({ ...DEFAULT_SETTINGS, ...s, houseRules: mergeHouseRules(s.houseRules) });
      setProfile(loadedProfile);
      profileRef.current = loadedProfile;
      surveyRef.current = sv;
      setSurveyStore(sv);
      // Pay a survey reward left pending by a previous launch (survey
      // finished and queued, app closed before the grant landed).
      const claimed = await applySurveyReward(sv);
      surveyRef.current = claimed.store;
      setSurveyStore(claimed.store);
      setLoaded(true);
      // Deliver any suggestions queued on a previous launch.
      void flushSuggestionQueue().catch(() => undefined);
      // Deliver any survey responses queued on a previous launch.
      void flushSurveyQueue()
        .then(async (flushed) => {
          const final = await applySurveyReward(flushed);
          surveyRef.current = final.store;
          setSurveyStore(final.store);
        })
        .catch(() => undefined);
    })();
  }, [applySurveyReward]);

  const saveProfile = useCallback((p: Profile) => {
    // Keep the ref current synchronously: chained actions in one tap
    // (buy a partner, then pick them) read profileRef before re-render.
    profileRef.current = p;
    setProfile(p);
    void setJSON(PROFILE_KEY, p);
  }, []);

  const setPendingChallenge = useCallback(
    (code: string | null) => {
      const p = profileRef.current;
      if (p.pendingChallengeCode !== code) saveProfile({ ...p, pendingChallengeCode: code });
    },
    [saveProfile],
  );

  const updateSettings = useCallback(
    (patch: Partial<Settings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        void setJSON(SETTINGS_KEY, next);
        return next;
      });
    },
    [],
  );

  const startGame = useCallback(
    (partnerId: string, opts?: { solo?: boolean; soloOpponents?: [string, string, string] }) => {
      const solo = !!opts?.solo;
      const rank = rankForXp(profileRef.current.xp);
      setResult(null);
      const p = profileRef.current;
      const chem = p.partnerStats[partnerId]?.chemistry ?? 0;
      setGameState(
        createGame({
          partnerId,
          solo,
          soloOpponents: solo ? opts?.soloOpponents : undefined,
          // Rank 5 shows every partner's promise; In Sync chemistry shows
          // this partner's from Rank 3. Solo: no partner, no peek.
          seePartnerPromise: !solo && (rank >= 5 || (chem >= 50 && rank >= 3)),
          target: targetFor(settingsRef.current),
          difficulty: effectiveDifficulty(settingsRef.current.difficulty, rank),
          liesEnabled: settingsRef.current.lying,
          playerRank: rank,
          rules: settingsRef.current.houseRules,
          // The partner plays from their dots, including any equipped item's boost.
          // Solo: three random opponents, no partner pick. The engine
          // seats them and derives dots/level. Items/chemistry: none.
          partnerTraits: solo
            ? undefined
            : effectiveStats(partnerById(partnerId), itemById(p.equip[partnerId])),
          chemistryLevel: solo ? 0 : chemistryLevel(chem),
          // Scout report is view-only below Expert; Expert opponents play to it.
          scoutReads:
            effectiveDifficulty(settingsRef.current.difficulty, rank) === 'expert'
              ? scoutReads(p.scout ?? EMPTY_SCOUT)
              : null,
        }),
      );
    },
    [],
  );

  const setGame = useCallback((g: GameState | null) => {
    setGameState(g);
  }, []);

  const startChallenge = useCallback(
    (data: ChallengeData) => {
      setResult(null);
      setPendingChallenge(null);
      // Your lying skill is yours: the receiver's rank sets the catch
      // chance, even though the cards are the sender's.
      setGameState(createChallengeGame(data, rankForXp(profileRef.current.xp)));
    },
    [setPendingChallenge],
  );

  const finishGame = useCallback(
    (g: GameState): GameResult => {
      const p = profileRef.current;
      // Shared-game challenge: bragging rights only. No XP, Coins,
      // chemistry, or profile writes; the result carries the sender's
      // score so the result screen can compare.
      if (g.challenge) {
        const won = g.winner === 'us';
        const prevStats = p.partnerStats[g.partnerId] ?? EMPTY_PARTNER_STATS;
        const { line1, line2 } = partnerReviewLines(g, prevStats);
        const res: GameResult = {
          partnerId: g.partnerId,
          won,
          finalUs: g.scores.us,
          finalThem: g.scores.them,
          deals: g.dealHistory,
          coinsEarned: 0,
          xpEarned: 0,
          rankBefore: rankForXp(p.xp),
          rankAfter: rankForXp(p.xp),
          partnerReview: line1,
          partnerReview2: rankForXp(p.xp) >= 10 ? line2 : null,
          playerWentZeroClean: g.playerWentZeroClean,
          newlyBuyable: [],
          newlyJoined: [],
          difficulty: g.difficulty,
          rules: g.rules,
          chemistry: {
            from: prevStats.chemistry,
            to: prevStats.chemistry,
            total: 0,
            lines: [],
            capped: false,
            leveled: false,
            levelName: chemistryLevelName(prevStats.chemistry),
          },
          favouriteBonus: 0,
          liesCaught: g.liesCaught,
          seed: g.seed,
          opponents: g.opponents,
          itemId: g.challenge.itemId,
          target: g.target,
          challenge: {
            senderWon: g.challenge.senderWon,
            senderUs: g.challenge.senderUs,
            senderThem: g.challenge.senderThem,
          },
          chemistryLevel: g.chemistryLevel,
          seePartnerPromise: g.seePartnerPromise,
          cloverDeals: g.cloverDeals,
          liesEnabled: g.liesEnabled,
          solo: null,
        };
        setResult(res);
        setLastResult(res);
        setGameState(null);
        return res;
      }
      const rankBefore = rankForXp(p.xp);
      const soloPlace = g.solo ? soloPlaceOf(g.soloScores, 0) : null;
      const won = g.solo ? soloPlace === 1 : g.winner === 'us';
      const goZeroBonus = won && g.playerWentZeroClean;
      const winXp = xpForGame(g.difficulty, true, goZeroBonus);
      const lossXp = xpForGame(g.difficulty, false, false);
      // Solo rewards by placement: 1st pays the win, 2nd half the win
      // (rounded), 3rd and 4th pay the loss rate.
      const xpEarned = g.solo
        ? soloPlace === 1
          ? winXp
          : soloPlace === 2
            ? Math.round(winXp / 2)
            : lossXp
        : xpForGame(g.difficulty, won, goZeroBonus);
      const winCoins = difficultyDef(g.difficulty).winCoins;
      // Chemistry: fold the game into this partner's record. The Best
      // Friend bonus uses the level the game started at.
      const prevStats = p.partnerStats[g.partnerId] ?? EMPTY_PARTNER_STATS;
      const favouriteBonus = !g.solo && won && prevStats.chemistry >= 80 ? 5 : 0;
      const placementCoins = g.solo
        ? soloPlace === 1
          ? winCoins
          : soloPlace === 2
            ? Math.round(winCoins / 2)
            : LOSS_COINS
        : won
          ? winCoins
          : LOSS_COINS;
      const coinsEarned =
        placementCoins + (goZeroBonus ? GO_ZERO_WIN_COINS_BONUS : 0) + favouriteBonus;
      const rankAfter = rankForXp(p.xp + xpEarned);
      const { stats: streaked, loyalty } = applyDayStreak(prevStats, dayKey(new Date()));
      const chemInput = {
        won,
        difficulty: g.difficulty,
        deals: g.dealHistory,
        // Round moments were counted live into PartnerGameStats as each
        // round finished — never replayed here (`rounds` is this-deal-only).
        events: {
          bigSaves: g.partnerStats.bigSaves,
          zeroSaves: g.partnerStats.zeroSaves,
          zeroCovered: g.partnerStats.zeroCovered,
          steals: g.partnerStats.stole,
        },
        margin: g.scores.us - g.scores.them,
        loyalty,
        partnerName: partnerFirstName(g.partnerId),
      };
      // Solo: chemistry does not move. The picked crew member was an
      // opponent, not a partner.
      const gain = g.solo
        ? { total: 0, lines: [], capped: false }
        : computeChemistryGain(chemInput);
      const nextStats = g.solo ? prevStats : applyGameToStats(streaked, chemInput, gain);
      const { line1, line2 } = g.solo
        ? { line1: `Solo table: you finished ${soloPlace === 1 ? '1st' : soloPlace === 2 ? '2nd' : soloPlace === 3 ? '3rd' : '4th'}.`, line2: null }
        : partnerReviewLines(g, nextStats);
      const unlocked: PartnerDef[] = [];
      const joined: PartnerDef[] = [];
      // Partners whose rank gate was crossed by this game and are not yet
      // owned. Free ones (Old Man) join straight away; the rest go on sale.
      for (const def of PARTNERS) {
        if (def.unlockRank > rankBefore && def.unlockRank <= rankAfter && !p.owned.includes(def.id)) {
          (def.price === 0 ? joined : unlocked).push(def);
        }
      }
      const withPartner = p.gamesWithPartner[g.partnerId] ?? { played: 0, won: 0 };
      const nextProfile: Profile = {
        ...p,
        xp: p.xp + xpEarned,
        coins: p.coins + coinsEarned,
        owned: joined.length ? [...p.owned, ...joined.map((d) => d.id)] : p.owned,
        gamesPlayed: p.gamesPlayed + 1,
        wins: p.wins + (won ? 1 : 0),
        gamesWithPartner: g.solo
          ? p.gamesWithPartner
          : {
              ...p.gamesWithPartner,
              [g.partnerId]: { played: withPartner.played + 1, won: withPartner.won + (won ? 1 : 0) },
            },
        partnerStats: g.solo ? p.partnerStats : { ...p.partnerStats, [g.partnerId]: nextStats },
        scout: updateScout(p.scout ?? EMPTY_SCOUT, g.dealHistory, won, g.bluffStats),
        lastGame: {
          partnerId: g.partnerId,
          won,
          finalUs: g.scores.us,
          finalThem: g.scores.them,
          coinsEarned,
          dateISO: new Date().toISOString(),
        },
      };
      saveProfile(nextProfile);
      const res: GameResult = {
        partnerId: g.partnerId,
        won,
        finalUs: g.scores.us,
        finalThem: g.scores.them,
        deals: g.dealHistory,
        coinsEarned,
        xpEarned,
        rankBefore,
        rankAfter,
        partnerReview: line1,
        partnerReview2: rankAfter >= 10 ? line2 : null,
        playerWentZeroClean: g.playerWentZeroClean,
        newlyBuyable: unlocked,
        newlyJoined: joined,
        difficulty: g.difficulty,
        rules: g.rules,
        chemistry: {
          from: prevStats.chemistry,
          to: nextStats.chemistry,
          total: gain.total,
          lines: gain.lines,
          capped: gain.capped,
          leveled: chemistryLevel(nextStats.chemistry) > chemistryLevel(prevStats.chemistry),
          levelName: chemistryLevelName(nextStats.chemistry),
        },
        favouriteBonus,
        liesCaught: g.liesCaught,
        seed: g.seed,
        opponents: g.opponents,
        itemId: g.solo ? null : p.equip[g.partnerId] ?? null,
        target: g.target,
        challenge: null,
        chemistryLevel: g.chemistryLevel,
        seePartnerPromise: g.seePartnerPromise,
        cloverDeals: g.cloverDeals,
        liesEnabled: g.liesEnabled,
        solo: g.solo
          ? {
              place: soloPlace ?? 4,
              standings: soloStandings(g.soloScores).map((row) => ({
                ...row,
                name:
                  row.seat === 0
                    ? 'You'
                    : row.seat === 2
                      ? castById(g.partnerId).name
                      : castById(g.opponents[row.seat === 1 ? 0 : 1]).name,
              })),
            }
          : null,
      };
      setResult(res);
      setLastResult(res);
      setGameState(null);
      return res;
    },
    [saveProfile],
  );

  const buyPartner = useCallback(
    (partnerId: string): boolean => {
      const p = profileRef.current;
      const def = partnerById(partnerId);
      if (p.owned.includes(partnerId)) return true;
      // Dev website only: buying is free and ignores the rank gate.
      if (seedFreeBuy()) {
        saveProfile({ ...p, owned: [...p.owned, partnerId] });
        return true;
      }
      const rank = rankForXp(p.xp);
      if (rank < def.unlockRank || p.coins < def.price) return false;
      saveProfile({ ...p, coins: p.coins - def.price, owned: [...p.owned, partnerId] });
      return true;
    },
    [saveProfile],
  );

  const setFavourite = useCallback(
    (partnerId: string | null) => {
      const p = profileRef.current;
      if (rankForXp(p.xp) < 10) return;
      saveProfile({ ...p, favourite: partnerId });
    },
    [saveProfile],
  );

  const markTutorialDone = useCallback(() => {
    const p = profileRef.current;
    saveProfile({ ...p, tutorialDone: true });
  }, [saveProfile]);

  const markPickIntroSeen = useCallback(() => {
    const p = profileRef.current;
    if (!p.seenPickIntro || !p.seenHardIntro) saveProfile({ ...p, seenPickIntro: true, seenHardIntro: true });
  }, [saveProfile]);

  const markBluffIntroSeen = useCallback(() => {
    const p = profileRef.current;
    if (!p.seenBluffIntro) saveProfile({ ...p, seenBluffIntro: true });
  }, [saveProfile]);

  const completeWelcome = useCallback(
    (experience: ExperienceLevel) => {
      const p = profileRef.current;
      saveProfile({ ...p, welcomed: true, experience });
      updateSettings({ difficulty: difficultyForExperience(experience) });
    },
    [saveProfile, updateSettings],
  );

  const markWelcomed = useCallback(() => {
    const p = profileRef.current;
    if (!p.welcomed) saveProfile({ ...p, welcomed: true });
  }, [saveProfile]);

  const buyItem = useCallback(
    (itemId: string): boolean => {
      const p = profileRef.current;
      const item = itemById(itemId);
      if (!item) return false;
      const price = itemPrice(item, p.partnerStats);
      if (p.coins < price) return false;
      if (item.once) {
        const stock =
          item.id === 'clover' ? { clover: p.clover + 1 } : item.id === 'shades' ? { shades: p.shades + 1 } : item.id === 'cloak' ? { cloak: p.cloak + 1 } : { mirror: p.mirror + 1 };
        saveProfile({ ...p, coins: p.coins - price, ...stock });
        return true;
      }
      if (p.items[itemId]) return true;
      saveProfile({ ...p, coins: p.coins - price, items: { ...p.items, [itemId]: true } });
      return true;
    },
    [saveProfile],
  );

  const equipItem = useCallback(
    (itemId: string, partnerId: string) => {
      const p = profileRef.current;
      if (!p.items[itemId]) return;
      const equip = { ...p.equip };
      if (equip[partnerId] === itemId) {
        delete equip[partnerId];
      } else {
        // An item sits on one partner at a time.
        for (const k of Object.keys(equip)) if (equip[k] === itemId) delete equip[k];
        equip[partnerId] = itemId;
      }
      saveProfile({ ...p, equip });
    },
    [saveProfile],
  );

  const buyAndEquipItem = useCallback(
    (itemId: string, partnerId: string): boolean => {
      const p = profileRef.current;
      const item = itemById(itemId);
      if (!item || item.once) return false;
      const price = itemPrice(item, p.partnerStats);
      if (!p.items[itemId] && p.coins < price) return false;
      const equip = { ...p.equip };
      for (const k of Object.keys(equip)) if (equip[k] === itemId) delete equip[k];
      equip[partnerId] = itemId;
      saveProfile({
        ...p,
        coins: p.items[itemId] ? p.coins : p.coins - price,
        items: { ...p.items, [itemId]: true },
        equip,
      });
      return true;
    },
    [saveProfile],
  );

  const addCoins = useCallback(
    (n: number) => {
      const p = profileRef.current;
      if (n > 0) saveProfile({ ...p, coins: p.coins + n });
    },
    [saveProfile],
  );

  const grantShareReward = useCallback(
    async (status: ShareOutcome): Promise<number> => {
      const p = profileRef.current;
      const claim = claimShareReward(status, p.lastShareRewardDate ?? null, shareRewardDay(new Date()));
      if (!claim.granted) return 0;
      const ok = await persistProfileStrict({
        ...p,
        coins: p.coins + claim.coins,
        lastShareRewardDate: claim.lastShareRewardDate,
      });
      return ok ? claim.coins : 0;
    },
    [persistProfileStrict],
  );

  const maybeRequestReview = useCallback(
    async (input: { rankBefore: number; rankAfter: number; surveyPromptShown: boolean }): Promise<void> => {
      const p = profileRef.current;
      const decision = reviewPromptDecision({
        rankBefore: input.rankBefore,
        rankAfter: input.rankAfter,
        reviewPrompted: p.reviewPrompted ?? false,
        surveyPromptShown: input.surveyPromptShown,
      });
      if (decision === 'none') return;
      if (decision === 'defer') {
        if (!p.reviewPending) saveProfile({ ...p, reviewPending: true });
        return;
      }
      const outcome = await requestStoreReview();
      const cur = profileRef.current;
      if (outcome.markPrompted) {
        // The one request is spent, whether or not the platform chose to
        // display its sheet under its own quotas.
        await persistProfileStrict({ ...cur, reviewPrompted: true, reviewPending: false });
      } else if (!cur.reviewPending) {
        // Platform unavailable (or web): stay pending, retry next game.
        saveProfile({ ...cur, reviewPending: true });
      }
    },
    [persistProfileStrict, saveProfile],
  );

  const spendMirror = useCallback(() => {
    const p = profileRef.current;
    if (p.mirror > 0) saveProfile({ ...p, mirror: p.mirror - 1 });
  }, [saveProfile]);

  const spendClover = useCallback(() => {
    const p = profileRef.current;
    if (p.clover > 0) saveProfile({ ...p, clover: p.clover - 1 });
  }, [saveProfile]);

  const spendShades = useCallback(() => {
    const p = profileRef.current;
    if (p.shades > 0) saveProfile({ ...p, shades: p.shades - 1 });
  }, [saveProfile]);

  const spendCloak = useCallback(() => {
    const p = profileRef.current;
    if (p.cloak > 0) saveProfile({ ...p, cloak: p.cloak - 1 });
  }, [saveProfile]);

  const setPicked = useCallback(
    (partnerId: string) => {
      const p = profileRef.current;
      if (p.owned.includes(partnerId) && p.picked !== partnerId) saveProfile({ ...p, picked: partnerId });
    },
    [saveProfile],
  );

  const setRank = useCallback(
    (rank: number) => {
      if (!seedCanSetRank()) return;
      const p = profileRef.current;
      const xp = xpForRank(rank);
      if (p.xp !== xp) saveProfile({ ...p, xp });
    },
    [saveProfile],
  );

  const saveSurvey = useCallback((next: SurveyStore) => {
    surveyRef.current = next;
    setSurveyStore(next);
    void saveSurveyStore(next);
  }, []);

  const recordSurveyPromptShown = useCallback(() => {
    const cur = surveyRef.current;
    saveSurvey({ ...cur, state: recordSurveyAsk(cur.state, new Date()) });
  }, [saveSurvey]);

  const skipSurvey = useCallback(() => {
    const cur = surveyRef.current;
    saveSurvey({ ...cur, state: recordSurveySkipped(cur.state) });
  }, [saveSurvey]);

  const finishSurvey = useCallback(
    async (answers: SurveyAnswers): Promise<{ ok: boolean; rewardGranted: boolean; coins: number }> => {
      const p = profileRef.current;
      const s = settingsRef.current;
      const queued = await queueSurveyCompletion(answers, {
        rank: rankForXp(p.xp),
        gamesPlayed: p.gamesPlayed,
        wins: p.wins,
        gamesWithPartner: p.gamesWithPartner,
        chemistryByPartner: Object.fromEntries(Object.entries(p.partnerStats).map(([id, r]) => [id, r.chemistry])),
        difficulty: s.difficulty,
        gameLength: s.gameLength,
        houseRules: s.houseRules,
      });
      if (!queued) return { ok: false, rewardGranted: false, coins: 0 };
      surveyRef.current = queued;
      setSurveyStore(queued);
      // The reward pays on the queued completion, matching how completion
      // itself is recorded; network delivery happens after and cannot
      // change the grant.
      const claimed = await applySurveyReward(queued);
      void flushSurveyQueue()
        .then(async (flushed) => {
          const final = await applySurveyReward(flushed);
          surveyRef.current = final.store;
          setSurveyStore(final.store);
        })
        .catch(() => undefined);
      return { ok: true, rewardGranted: claimed.grantedNow, coins: claimed.coins };
    },
    [applySurveyReward],
  );

  const resetAll = useCallback(() => {
    saveProfile(INITIAL_PROFILE);
    setSettings(DEFAULT_SETTINGS);
    void setJSON(SETTINGS_KEY, DEFAULT_SETTINGS);
    saveSurvey(EMPTY_SURVEY_STORE);
    setGameState(null);
    setResult(null);
    setLastResult(null);
  }, [saveProfile, saveSurvey]);

  const value = useMemo<AppContextValue>(
    () => ({
      profile,
      settings,
      loaded,
      rank: rankForXp(profile.xp),
      isPlaytestSeed,
      game,
      result,
      lastResult,
      startGame,
      startChallenge,
      setGame,
      finishGame,
      buyPartner,
      setFavourite,
      updateSettings,
      markTutorialDone,
      completeWelcome,
      markWelcomed,
      setPendingChallenge,
      resetAll,
      buyItem,
      buyAndEquipItem,
      equipItem,
      spendMirror,
      spendClover,
      spendShades,
      spendCloak,
      addCoins,
      grantShareReward,
      maybeRequestReview,
      setRank,
      setPicked,
      markPickIntroSeen,
      markBluffIntroSeen,
      surveyState: surveyStore.state,
      recordSurveyPromptShown,
      skipSurvey,
      finishSurvey,
    }),
    [profile, settings, loaded, game, result, lastResult, startGame, startChallenge, setGame, finishGame, buyPartner, setFavourite, updateSettings, markTutorialDone, completeWelcome, markWelcomed, setPendingChallenge, resetAll, buyItem, buyAndEquipItem, equipItem, spendMirror, spendClover, spendShades, spendCloak, addCoins, grantShareReward, maybeRequestReview, setRank, setPicked, markPickIntroSeen, markBluffIntroSeen, surveyStore, recordSurveyPromptShown, skipSurvey, finishSurvey],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};
