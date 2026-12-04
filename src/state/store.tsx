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
import { DEV_COINS, DEV_UNLOCK_ALL } from '../constants/devmode';
import {
  GO_ZERO_WIN_COINS_BONUS,
  GO_ZERO_WIN_XP_BONUS,
  LOSS_COINS,
  LOSS_XP,
  PARTNERS,
  STARTER_COINS,
  WIN_XP,
  partnerById,
  rankForXp,
  type PartnerDef,
  xpForRank,
  currentPartnerId,
  freePartnersAtRank,
  ownedAtRank,
} from '../constants/partners';
import { currentItemId, effectiveStats, itemById, itemPrice } from '../constants/items';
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
  recordSurveyAsk,
  recordSurveyDone,
  type SurveyAnswers,
  type SurveyState,
} from '../constants/survey';
import {
  EMPTY_SURVEY_STORE,
  flushSurveyQueue,
  loadSurveyStore,
  saveSurveyStore,
  submitSurvey,
  type SurveyStore,
} from '../services/surveySubmit';
import { createGame, type DealResult, type GameState } from '../engine/game';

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
  /** Partner currently picked (Home, Pick, Shed equip target). */
  picked: string;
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
  experience: null,
  items: {},
  equip: {},
  mirror: 0,
  clover: 0,
  shades: 0,
  picked: 'milo',
};

/** Dev-only (Railway development env): every partner owned from the start
 *  with a bottomless Coin balance, so all 9 partners (and Shed items) can
 *  be play-tested without grinding rank + Coins. Production never sets the
 *  flag, so this is exactly EMPTY_PROFILE there. */
const ALL_PARTNER_IDS = PARTNERS.map((p) => p.id);
const INITIAL_PROFILE: Profile = DEV_UNLOCK_ALL
  ? { ...EMPTY_PROFILE, owned: ALL_PARTNER_IDS, coins: DEV_COINS }
  : EMPTY_PROFILE;

export interface Settings {
  /** Master switch: off silences music and sound effects. */
  sound: boolean;
  /** Background music level, 0–10. */
  musicVolume: number;
  /** Sound effects level, 0–10. */
  sfxVolume: number;
  haptics: boolean;
  reducedMotion: boolean;
  /** Table talk: family members yell out on big moments. */
  tableTalk: boolean;
  colourVision: boolean;
  cardSize: 'normal' | 'large';
  tableTheme: 'check' | 'grass' | 'wood';
  cardBack: 'check' | 'green' | 'navy';
  /** Quick = first to 250, Classic = first to 500. */
  gameLength: 'quick' | 'classic';
  /** Difficulty you chose. You never play below your rank's minimum (effectiveDifficulty). */
  difficulty: Difficulty;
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
  /** Family Favourite win bonus included in coinsEarned (0 when none). */
  favouriteBonus: number;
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
  /** True only in the dev build (EXPO_PUBLIC_DEV_UNLOCK_ALL=1). */
  devUnlockAll: boolean;
  game: GameState | null;
  result: GameResult | null;
  /** Last finished game, kept after a new game starts so Home's last-game
   *  card can open the result screen read-only (brief §12.1). */
  lastResult: GameResult | null;
  startGame: (partnerId: string) => void;
  setGame: (g: GameState | null) => void;
  finishGame: (g: GameState) => GameResult;
  buyPartner: (partnerId: string) => boolean;
  /** Rank 10+: mark a favourite partner (null clears it). */
  setFavourite: (partnerId: string | null) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  markTutorialDone: () => void;
  /** Finish the welcome screen: record experience, set starting difficulty. */
  completeWelcome: (experience: ExperienceLevel) => void;
  /** Change experience later (Settings) — also resets the difficulty choice. */
  setExperience: (experience: ExperienceLevel) => void;
  resetAll: () => void;
  /** Buy a Shed item. Returns false when short of Coins. */
  buyItem: (itemId: string) => boolean;
  /** Equip (or take off, if already on) an item on a partner. */
  equipItem: (itemId: string, partnerId: string) => void;
  /** Spend one Cheater's Mirror peek. */
  spendMirror: () => void;
  /** Spend one Lucky Clover. */
  spendClover: () => void;
  /** Spend one pair of Sneaky Sunglasses. */
  spendShades: () => void;
  /** Add Coins (Coin Shop — mock purchases for now, no payment taken). */
  addCoins: (n: number) => void;
  /** Dev-only: jump to a rank for testing (Settings → Development).
   *  No-op in production. Sets XP to the start of that rank. */
  setRank: (rank: number) => void;
  setPicked: (partnerId: string) => void;
  /** Player survey prompt state: asks shown, snooze, version done. */
  surveyState: SurveyState;
  /** The result-screen prompt card was shown: count the ask, start the snooze. */
  recordSurveyPromptShown: () => void;
  /** Survey closed without finishing: prompts end for this version. */
  skipSurvey: () => void;
  /** Survey finished: queue the response for delivery and end prompts. */
  finishSurvey: (answers: SurveyAnswers) => void;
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
  const line1 = `${partner.name.split(' ')[0]} promised ${promised}, won ${won}.`;
  let line2: string | null = null;
  // Family Favourite: the review turns personal.
  if (stats && stats.chemistry >= 80) {
    line2 = `${partner.name.split(' ')[0]} trusts your promises now — ${stats.games} games, ${stats.wins} wins together.`;
    return { line1, line2 };
  }
  if (g.partnerId === 'biscuit' && g.partnerStats.ledLow > 0) {
    line2 = `Biscuit led low ${g.partnerStats.ledLow} time${g.partnerStats.ledLow === 1 ? '' : 's'}.`;
  } else if (g.partnerStats.stole > 0) {
    line2 = `${partner.name.split(' ')[0]} took ${g.partnerStats.stole} round${g.partnerStats.stole === 1 ? '' : 's'} you had covered.`;
  } else if (g.partnerId === 'milo') {
    line2 = 'Milo got the spades out early.';
  } else if (g.partnerId === 'inkwell') {
    line2 = 'Inkwell never wasted a spade.';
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

  useEffect(() => {
    (async () => {
      const [p, s, sv] = await Promise.all([
        getJSON<Profile>(PROFILE_KEY),
        getJSON<Settings>(SETTINGS_KEY),
        loadSurveyStore(),
      ]);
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
        // Owned partners must fit your rank (Clover, the old starter's slot,
        // is rank-locked). Anything pointing at a partner you no longer have
        // falls back: picked -> the starter, favourite cleared, their
        // equipped item back in the Shed.
        const owned = DEV_UNLOCK_ALL
          ? ALL_PARTNER_IDS
          : ownedAtRank(Array.from(new Set([...freePartnersAtRank(rankForXp(p.xp ?? 0)), ...(p.owned ?? [])])), rankForXp(p.xp ?? 0));
        const equipOwned = Object.fromEntries(Object.entries(equip).filter(([id]) => owned.includes(id)));
        setProfile({
          ...EMPTY_PROFILE,
          ...p,
          items,
          equip: equipOwned,
          partnerStats,
          picked: p.picked && owned.includes(p.picked) ? p.picked : PARTNERS[0].id,
          favourite: p.favourite && owned.includes(p.favourite) ? p.favourite : null,
          // Players from before the welcome screen existed skip it.
          welcomed: p.welcomed ?? ((p.gamesPlayed ?? 0) > 0 || !!p.tutorialDone || !!p.lastGame),
          clover: (p.clover ?? 0) + (hadClover ? 1 : 0),
          // Dev-only: a saved dev profile already owns everyone; a fresh
          // dev install (or a profile carried over from prod) gets them all
          // plus the bottomless balance.
          owned,
          coins: DEV_UNLOCK_ALL ? DEV_COINS : p.coins,
        });
      }
      if (s) setSettings({ ...DEFAULT_SETTINGS, ...s, houseRules: mergeHouseRules(s.houseRules) });
      setSurveyStore(sv);
      setLoaded(true);
      // Deliver any survey responses queued on a previous launch.
      void flushSurveyQueue()
        .then(setSurveyStore)
        .catch(() => undefined);
    })();
  }, []);

  const saveProfile = useCallback((p: Profile) => {
    setProfile(p);
    void setJSON(PROFILE_KEY, p);
  }, []);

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
    (partnerId: string) => {
      const rank = rankForXp(profileRef.current.xp);
      setResult(null);
      const p = profileRef.current;
      const chem = p.partnerStats[partnerId]?.chemistry ?? 0;
      setGameState(
        createGame({
          partnerId,
          // Rank 5 shows every partner's promise; In Sync chemistry shows
          // this partner's from Rank 3.
          seePartnerPromise: rank >= 5 || (chem >= 50 && rank >= 3),
          target: targetFor(settingsRef.current),
          difficulty: effectiveDifficulty(settingsRef.current.difficulty, rank),
          rules: settingsRef.current.houseRules,
          // The partner plays from their dots, including any equipped item's boost.
          partnerTraits: effectiveStats(partnerById(partnerId), itemById(p.equip[partnerId])),
          chemistryLevel: chemistryLevel(chem),
        }),
      );
    },
    [],
  );

  const setGame = useCallback((g: GameState | null) => setGameState(g), []);

  const finishGame = useCallback(
    (g: GameState): GameResult => {
      const p = profileRef.current;
      const rankBefore = rankForXp(p.xp);
      const won = g.winner === 'us';
      const goZeroBonus = won && g.playerWentZeroClean;
      const xpEarned = (won ? WIN_XP : LOSS_XP) + (goZeroBonus ? GO_ZERO_WIN_XP_BONUS : 0);
      const winCoins = difficultyDef(g.difficulty).winCoins;
      // Chemistry: fold the game into this partner's record. The Family
      // Favourite bonus uses the level the game started at.
      const prevStats = p.partnerStats[g.partnerId] ?? EMPTY_PARTNER_STATS;
      const favouriteBonus = won && prevStats.chemistry >= 80 ? 5 : 0;
      const coinsEarned =
        (won ? winCoins : LOSS_COINS) + (goZeroBonus ? GO_ZERO_WIN_COINS_BONUS : 0) + favouriteBonus;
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
        partnerName: partnerById(g.partnerId).name.split(' ')[0],
      };
      const gain = computeChemistryGain(chemInput);
      const nextStats = applyGameToStats(streaked, chemInput, gain);
      const { line1, line2 } = partnerReviewLines(g, nextStats);
      const unlocked: PartnerDef[] = [];
      const joined: PartnerDef[] = [];
      // Partners whose rank gate was crossed by this game and are not yet
      // owned. Free ones (Biscuit) join straight away; the rest go on sale.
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
        gamesWithPartner: {
          ...p.gamesWithPartner,
          [g.partnerId]: { played: withPartner.played + 1, won: withPartner.won + (won ? 1 : 0) },
        },
        partnerStats: { ...p.partnerStats, [g.partnerId]: nextStats },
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
      // Dev-only: buying is free and ignores the rank gate.
      if (DEV_UNLOCK_ALL) {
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

  const completeWelcome = useCallback(
    (experience: ExperienceLevel) => {
      const p = profileRef.current;
      saveProfile({ ...p, welcomed: true, experience });
      updateSettings({ difficulty: difficultyForExperience(experience) });
    },
    [saveProfile, updateSettings],
  );

  const setExperience = useCallback(
    (experience: ExperienceLevel) => {
      const p = profileRef.current;
      saveProfile({ ...p, experience });
      updateSettings({ difficulty: difficultyForExperience(experience) });
    },
    [saveProfile, updateSettings],
  );

  const buyItem = useCallback(
    (itemId: string): boolean => {
      const p = profileRef.current;
      const item = itemById(itemId);
      if (!item) return false;
      const price = itemPrice(item, p.partnerStats);
      if (p.coins < price) return false;
      if (item.once) {
        const stock =
          item.id === 'clover' ? { clover: p.clover + 1 } : item.id === 'shades' ? { shades: p.shades + 1 } : { mirror: p.mirror + 1 };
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

  const addCoins = useCallback(
    (n: number) => {
      const p = profileRef.current;
      if (n > 0) saveProfile({ ...p, coins: p.coins + n });
    },
    [saveProfile],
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

  const setPicked = useCallback(
    (partnerId: string) => {
      const p = profileRef.current;
      if (p.owned.includes(partnerId) && p.picked !== partnerId) saveProfile({ ...p, picked: partnerId });
    },
    [saveProfile],
  );

  const setRank = useCallback(
    (rank: number) => {
      if (!DEV_UNLOCK_ALL) return;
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
    saveSurvey({ ...cur, state: recordSurveyDone(cur.state) });
  }, [saveSurvey]);

  const finishSurvey = useCallback((answers: SurveyAnswers) => {
    const p = profileRef.current;
    const s = settingsRef.current;
    void submitSurvey(answers, {
      rank: rankForXp(p.xp),
      gamesPlayed: p.gamesPlayed,
      wins: p.wins,
      gamesWithPartner: p.gamesWithPartner,
      chemistryByPartner: Object.fromEntries(Object.entries(p.partnerStats).map(([id, r]) => [id, r.chemistry])),
      difficulty: s.difficulty,
      gameLength: s.gameLength,
      houseRules: s.houseRules,
    })
      .then((next) => {
        surveyRef.current = next;
        setSurveyStore(next);
      })
      .catch(() => undefined);
  }, []);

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
      devUnlockAll: DEV_UNLOCK_ALL,
      game,
      result,
      lastResult,
      startGame,
      setGame,
      finishGame,
      buyPartner,
      setFavourite,
      updateSettings,
      markTutorialDone,
      completeWelcome,
      setExperience,
      resetAll,
      buyItem,
      equipItem,
      spendMirror,
      spendClover,
      spendShades,
      addCoins,
      setRank,
      setPicked,
      surveyState: surveyStore.state,
      recordSurveyPromptShown,
      skipSurvey,
      finishSurvey,
    }),
    [profile, settings, loaded, game, result, lastResult, startGame, setGame, finishGame, buyPartner, setFavourite, updateSettings, markTutorialDone, completeWelcome, setExperience, resetAll, buyItem, equipItem, spendMirror, spendClover, spendShades, addCoins, setRank, setPicked, surveyStore, recordSurveyPromptShown, skipSurvey, finishSurvey],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};
