// Game state machine — brief §§6–8. Pure functions over plain state so the
// engine can be unit-tested and driven by the UI or by a scripted playthrough.
// Seats: 0 = You, 1 = Left opponent, 2 = Partner, 3 = Right opponent.
// Play order is clockwise: 0 -> 1 -> 2 -> 3 -> 0.
import {
  legalCards,
  newDeck,
  parseCard,
  roundWinner,
  sortHand,
  type Card,
  type Play,
  type Suit,
} from './cards';
import { chooseBlindZero, chooseCard, choosePromise, estimateRaw, makeRand, opponentPlayer, type AiPlayer } from './ai';
import { PARTNERS, partnerById, type Stats } from '../constants/partners';
import { catchChanceForRank, type Difficulty } from '../constants/difficulty';
import { DEFAULT_HOUSE_RULES, extrasCostPer10, type HouseRules } from '../constants/houseRules';
import { castById, pickOpponents, pickSoloTable } from '../constants/cast';
import { gameWinner, scoreDeal } from './scoring';
import { detectRoundEvents } from './roundEvents';

export const YOU = 0;
export const LEFT = 1;
export const PARTNER = 2;
export const RIGHT = 3;

export const TEAM_OF: Record<number, 'us' | 'them'> = {
  [YOU]: 'us',
  [PARTNER]: 'us',
  [LEFT]: 'them',
  [RIGHT]: 'them',
};

/** Where a deal's points came from. Components sum exactly to total. */
export interface ScoreBreakdown {
  /** +10 per promised round made, -10 per round missed. */
  promise: number;
  /** +1 per extra round. */
  extras: number;
  /** Negative: every 10 banked extras. */
  extrasPenalty: number;
  /** Extras banked after this deal (0-9). */
  extrasBank: number;
  /** Go zero +100/-100 per attempt (blind 200). */
  goZero: number;
  /** Call it! caught bluffs and wrong calls, +-10 each. */
  calls: number;
  /** Partner skill bonus points (partner mode, your side only). */
  skill: number;
  total: number;
}

export const breakdownSum = (b: ScoreBreakdown): number =>
  b.promise + b.extras + b.extrasPenalty + b.goZero + b.calls + b.skill;

/** Game-long component totals from deal breakdowns. */
export const sumBreakdowns = (list: (ScoreBreakdown | undefined)[]): ScoreBreakdown => {
  const out: ScoreBreakdown = { promise: 0, extras: 0, extrasPenalty: 0, extrasBank: 0, goZero: 0, calls: 0, skill: 0, total: 0 };
  for (const b of list) {
    if (!b) continue;
    out.promise += b.promise; out.extras += b.extras; out.extrasPenalty += b.extrasPenalty;
    out.goZero += b.goZero; out.calls += b.calls; out.skill += b.skill; out.total += b.total;
    out.extrasBank = b.extrasBank;
  }
  return out;
};

export interface DealResult {
  deal: number;
  usPromise: number;
  usWon: number;
  themPromise: number;
  themWon: number;
  usPoints: number;
  themPoints: number;
  usExtras: number;
  themExtras: number;
  goZeroDeltaUs: number;
  goZeroDeltaThem: number;
  /** Rounds won per seat this deal (go-zero seats included). */
  seatWon: number[];
  /** Seats that promised zero blind this deal (house rule). */
  blindZeros: boolean[];
  /** Partner's own promise / rounds won this deal (for the result review line). */
  partnerPromise: number;
  /** Your own promise this deal (for the scout report). */
  playerPromise: number;
  partnerWon: number;
  /** Sparrow Man's Second Wind halved this deal's set penalty. */
  secondWind?: boolean;
  /** Becky & Bronco's Right on the Nose paid +10 for an exact promise. */
  beckyExact?: boolean;
  /** Ms. Cheryl's Old Pro's Poise cut this deal's set penalty by 30. */
  cherylPoise?: boolean;
  /** Nick's Gift forgave one extra this deal. */
  nickGift?: boolean;
  /** The Luchador's Crowd Favorite scored its 5 bonus points this deal. */
  crowdFavorite?: boolean;
  /** Solo table only: points, extras and promises per seat this deal. */
  seatPoints?: number[];
  seatExtras?: number[];
  seatPromises?: number[];
  /** Per-seat score breakdown (solo). */
  seatBreakdown?: ScoreBreakdown[];
  /** Per-side score breakdown (partner mode). */
  usBreakdown?: ScoreBreakdown;
  themBreakdown?: ScoreBreakdown;
}

export interface PartnerGameStats {
  /** Partner's promise for the current deal. */
  promisedTotal: number;
  /** Rounds the partner has won in the current deal. */
  wonTotal: number;
  /** Whole-game counters, incremented live as rounds finish. They carry
   *  across deals (unlike `rounds`, which only holds the current deal),
   *  so chemistry stats never lose earlier deals. */
  ledLow: number;
  /** Rounds the partner took that you already had covered. */
  stole: number;
  /** Partner big saves (PR #18 rule: King/Ace topped, or Queen+ cut). */
  bigSaves: number;
  /** Times the partner saved your go-zero. */
  zeroSaves: number;
  /** Times you covered the partner's go-zero. */
  zeroCovered: number;
}

export type GamePhase = 'promise' | 'play' | 'dealScore' | 'gameOver';

export interface GameState {
  partnerId: string;
  /** Solo table (Hard/Expert): everyone for themselves. The picked crew
   *  member sits across as a third opponent at their own playing level.
   *  Per-seat scores live in soloScores; scores.us mirrors your points and
   *  scores.them the best other seat, so legacy readers stay sane. */
  solo: boolean;
  soloScores: number[];
  soloExtrasBank: number[];
  dealNumber: number;
  dealerSeat: number;
  hands: Card[][];
  promises: (number | null)[];
  /** Seats that promised zero blind this deal (house rule; promise is 0). */
  blindZeros: boolean[];
  spadesBroken: boolean;
  currentPlays: Play[];
  leaderSeat: number;
  turnSeat: number;
  wonRounds: number[];
  scores: { us: number; them: number };
  extrasBank: { us: number; them: number };
  dealHistory: DealResult[];
  lastDeal: DealResult | null;
  phase: GamePhase;
  winner: 'us' | 'them' | null;
  lastRoundWinner: number | null;
  lastRoundPlays: Play[];
  partnerStats: PartnerGameStats;
  playerWentZeroClean: boolean;
  /** Rank 5 advantage: the player sees the partner's promise before promising. */
  seePartnerPromise: boolean;
  /** Points to win: 500 classic, 250 quick. */
  target: number;
  /** How well the opponents play. */
  difficulty: Difficulty;
  /** House rules for this game, snapshotted from Settings at createGame. */
  rules: HouseRules;
  /** The partner's stat dots for this game (item boost included) — the AI plays from these. */
  partnerTraits: Stats;
  /** How well the partner plays the cards (pricier partners play better). */
  partnerSkill: Difficulty;
  /** Seeds the AI's chances so a game is reproducible. */
  seed: number;
  /** Every card played so far this deal (for card counting). */
  playedCards: Card[];
  /** Finished rounds this deal, in order (who played what — for spotting empty suits). */
  rounds: Play[][];
  /** Cast ids of the opponents: [left, right]. Drawn at random per game. */
  opponents: [string, string];
  /** A Lucky Clover was used this deal (one per deal; resets on the next). */
  cloverUsed: boolean;
  /** Deal numbers where a Lucky Clover redealt the hands. Carried into
   *  shared-game codes so the receiver's game replays the same redeals. */
  cloverDeals: number[];
  /** Sneaky Sunglasses on: your catch risk is halved this deal (resets on the next). */
  shades: boolean;
  /** Shadow Cloak on: your lies cannot be caught this deal (resets on the next). */
  cloak: boolean;
  /** The Monster has used its one lie this deal. */
  monsterLieUsed: boolean;
  /** The Monster's second lie this deal (only when your team trails). */
  monsterSecondLieUsed: boolean;
  /** Hard/Expert opponents: trump lies used this deal, per opponent seat. */
  liesEnabled: boolean;
  /** Your rank when the game started; sets your lie catch chance band. */
  playerRank: number;
  oppLieUsed: number[];
  /** Expert opponents: dump lies used this deal (separate budget). */
  oppDumpUsed: number[];
  /** Opponent seats caught lying: no more lies this game. */
  oppLieBanned: boolean[];
  /** Suits each opponent has lied about this deal (for later exposure). */
  oppLiedSuits: Record<number, Suit[]>;
  /** The latest opponent off-suit play the player may challenge. */
  challengeable: { seat: number; card: Card; wasLie: boolean; ledSuit: Suit; id: number } | null;
  /** Legacy: wrong calls used to close challenges for the deal. Kept
   *  for save compatibility; always false now, the panel keeps showing. */
  challengeClosed: boolean;
  /** Challenge bonus points for this deal, by team (can be negative). */
  challengeBonus: { us: number; them: number };
  /** An opponent just played a suit they lied about: exposed. */
  exposedLie: { seat: number; suit: Suit; id: number } | null;
  /** The Private Eye (your partner) spotted an opponent lie. */
  peCatch: { seat: number; card: Card; id: number } | null;
  /** Little Kay has used her lie this deal / was caught this game. */
  kayLieUsed: boolean;
  kayLieBanned: boolean;
  /** Kay was just caught lying by the opponents. */
  kayCaught: { card: Card; id: number } | null;
  /** Ms. Cheryl has used her one lie this game / was caught. */
  cherylLieUsed: boolean;
  cherylCaught: { card: Card; id: number } | null;
  /** The player's latest caught lie: the card was handed back and a legal
   *  card must be played instead. `id` rises per catch so the caught
   *  moment (overlay, haptic, bubbles) plays exactly once. */
  caughtLie: { id: number; card: Card; byPartner: boolean } | null;
  /** How many of the player's lies have been caught this game. */
  liesCaught: number;
  /** Bluff bookkeeping for the scout report: your bluffs tried and
   *  caught, your Call it! calls and how many were right. */
  bluffStats: { bluffs: number; bluffsCaught: number; calls: number; callsRight: number };
  /** Second Wind (Sparrow Man's skill) has been used this game. */
  secondWindUsed: boolean;
  /** Old Pro's Poise (Ms. Cheryl's skill) has been used this game. */
  cherylPoiseUsed: boolean;
  /** Bad Luck (Little Kay's skill) fired this deal: her danger card
   *  wandered across the table and a low card came back. */
  kayBadLuck: { gave: Card; got: Card } | null;
  /** The Gift (Nick's skill) has been used this game. */
  nickGiftUsed: boolean;
  /** Crowd Favorite (the Luchador's skill) fired this deal: his first
   *  spade win is worth 5 bonus points at deal end. Resets each deal. */
  crowdFavoriteThisDeal: boolean;
  /** Chemistry level with this partner (0–3), fixed for the whole game.
   *  Drives the teamwork perks: signal leads, zero cover, steal restraint. */
  chemistryLevel: number;
  /** Scout reads the Expert opponents play to (null below Expert: view-only). */
  scoutReads: import('./scout').ScoutReads | null;
  /** Set when this game came from a shared-game code: the sender's result
   *  to beat, and the item locked onto the partner. Challenge games earn
   *  no rewards and one-use items stay in the Shed. */
  challenge: ChallengeInfo | null;
}

export interface ChallengeInfo {
  /** The item locked onto the partner for this game (null = bare). */
  itemId: string | null;
  /** The sender's final result, carried in the code (honor system). */
  senderWon: boolean;
  senderUs: number;
  senderThem: number;
}

export interface NewGameOptions {
  partnerId: string;
  /** Solo table mode (Hard/Expert only in the UI). */
  solo?: boolean;
  /** Solo table cast ids [left, across, right]; drawn at random when omitted.
   *  Solo never uses partnerId to seat anyone: no partner pick. */
  soloOpponents?: [string, string, string];
  soloScores?: number[];
  soloExtrasBank?: number[];
  /** Carried across deals: opponent lie bans and Kay's lie ban. */
  oppLieBanned?: boolean[];
  kayLieBanned?: boolean;
  cherylLieUsed?: boolean;
  cherylPoiseUsed?: boolean;
  seePartnerPromise?: boolean;
  /** Points to win (default 500). */
  target?: number;
  /** Opponent skill (default 'normal'). */
  difficulty?: Difficulty;
  /** Opponent lying on Hard/Expert (default true). Off: no lies, no Call it! */
  liesEnabled?: boolean;
  /** Your rank at game start (default 40: the veteran catch rates). */
  playerRank?: number;
  /** House rules for this game (default: standard rules). */
  rules?: HouseRules;
  /** Partner dots incl. item boost (default: the partner's own dots). */
  partnerTraits?: Stats;
  /** Partner card skill (default: the partner's own). */
  partnerSkill?: Difficulty;
  /** Chemistry level with this partner, 0–3 (default 0). */
  chemistryLevel?: number;
  scoutReads?: import('./scout').ScoutReads | null;
  bluffStats?: { bluffs: number; bluffsCaught: number; calls: number; callsRight: number };
  seed?: number;
  /** Deal number (varies the AI's chances from deal to deal). */
  dealNumber?: number;
  /** Opponent cast ids [left, right]; drawn from the seed when omitted. */
  opponents?: [string, string];
  /** Fixed hands for the tutorial / tests: [you, left, partner, right]. */
  fixedHands?: Card[][];
  dealerSeat?: number;
  /** Shared-game challenge info, when this game came from a code. */
  challenge?: ChallengeInfo;
  /** Deals where the sender used a Lucky Clover (shared games replay them). */
  cloverDeals?: number[];
}

const dealHands = (seed: number, deal: number, fixedHands?: Card[][]): Card[][] => {
  if (fixedHands) return fixedHands.map((h) => sortHand(h));
  // Seeded, like every other chance in the game: the same seed and deal
  // number always deal the same cards, which is what makes a shared game
  // (and the Daily Deal) possible. Same stream shape as the Clover redeal.
  const deck = seededShuffle(newDeck(), makeRand(seed + deal * 7919 + 3));
  return [0, 1, 2, 3].map((seat) => sortHand(deck.slice(seat * 13, seat * 13 + 13)));
};

/** Opponents play one brain tier above the table (capped at Expert):
 *  partner scales with difficulty, opponents scale past it. Their edge
 *  is deeper reads and pair coordination, never a weaker partner. */
export const opponentSkillFor = (difficulty: Difficulty): Difficulty =>
  difficulty === 'hard' || difficulty === 'expert' ? 'expert' : difficulty;

/** An opponent's promise for a hand (same seeded choice the deal start makes). */
const opponentPromise = (
  hand: Card[],
  seat: number,
  difficulty: Difficulty,
  opponents: [string, string],
  seed: number,
  deal: number,
): number =>
  choosePromise(
    hand,
    opponentPlayer(opponentSkillFor(difficulty), castById(opponents[seat === LEFT ? 0 : 1]).stats),
    makeRand(seed + deal * 1009 + seat * 97 + 7),
    { promiseUp: difficulty === 'hard' || difficulty === 'expert' },
  );

/** How strong a hand is: the expected number of rounds it wins (spades
 *  count for a lot). Used to make sure a Lucky Clover redeal helps you. */
export const handStrength = (hand: Card[]): number => estimateRaw(hand, 'hard');

/** A Lucky Clover redeal aims for at least this many more expected rounds. */
export const CLOVER_GAIN = 1;
const CLOVER_TRIES = 400;

const seededShuffle = <T,>(arr: T[], rand: () => number): T[] => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/** Use a Lucky Clover on this deal, before you promise: all four hands are
 *  reshuffled and redealt so that yours comes out stronger (by CLOVER_GAIN
 *  expected rounds if a redeal can manage it; never weaker than before).
 *  Everyone else's promises are remade for their new hands. Once per deal. */
export const applyClover = (state: GameState): GameState => {
  if (state.phase !== 'promise' || state.cloverUsed || state.promises[YOU] !== null) return state;
  const old = handStrength(state.hands[YOU]);
  const rand = makeRand(state.seed + state.dealNumber * 7919 + 3);
  let best: Card[][] | null = null;
  let bestScore = old;
  for (let t = 0; t < CLOVER_TRIES; t++) {
    const deck = seededShuffle(newDeck(), rand);
    const hands = [0, 1, 2, 3].map((seat) => deck.slice(seat * 13, seat * 13 + 13));
    const score = handStrength(hands[YOU]);
    if (score > bestScore) {
      best = hands;
      bestScore = score;
      if (score >= old + CLOVER_GAIN) break;
    }
  }
  const cloverDeals = state.cloverDeals.includes(state.dealNumber)
    ? state.cloverDeals
    : [...state.cloverDeals, state.dealNumber];
  // Nothing beat your hand (very rare): keep it rather than make it worse.
  if (!best) return { ...state, cloverUsed: true, cloverDeals };
  const fresh = createGame({
    partnerId: state.partnerId,
    solo: state.solo,
    soloOpponents: state.solo ? [state.opponents[0], state.partnerId, state.opponents[1]] : undefined,
    soloScores: state.soloScores,
    soloExtrasBank: state.soloExtrasBank,
    seePartnerPromise: state.seePartnerPromise,
    target: state.target,
    dealerSeat: state.dealerSeat,
    difficulty: state.difficulty,
    liesEnabled: state.liesEnabled,
    playerRank: state.playerRank,
    rules: state.rules,
    partnerTraits: state.partnerTraits,
    partnerSkill: state.partnerSkill,
    chemistryLevel: state.chemistryLevel,
    scoutReads: state.scoutReads,
    bluffStats: state.bluffStats,
    seed: state.seed,
    dealNumber: state.dealNumber,
    opponents: state.opponents,
    fixedHands: best,
  });
  return {
    ...fresh,
    scores: state.scores,
    extrasBank: state.extrasBank,
    soloScores: state.soloScores,
    soloExtrasBank: state.soloExtrasBank,
    dealHistory: state.dealHistory,
    playerWentZeroClean: state.playerWentZeroClean,
    partnerStats: carryPartnerCounters(fresh, state.partnerStats),
    monsterLieUsed: state.monsterLieUsed,
    liesCaught: state.liesCaught,
    secondWindUsed: state.secondWindUsed,
    cherylPoiseUsed: state.cherylPoiseUsed,
    nickGiftUsed: state.nickGiftUsed,
    cloverUsed: true,
    cloverDeals,
    shades: state.shades,
    cloak: state.cloak,
    challenge: state.challenge,
  };
};


/** Put on Sneaky Sunglasses: for the rest of this deal you may play any card
 *  on your turn (off-suit, or a spade before spades are open). The computer
 *  players still follow the rules. Once per deal. */
export const applySunglasses = (state: GameState): GameState => {
  if (state.shades || (state.phase !== 'promise' && state.phase !== 'play')) return state;
  return { ...state, shades: true };
};

/** Put on the Shadow Cloak: for the rest of this deal your lies on
 *  Hard/Expert cannot be caught at all. Once per deal. */
export const applyCloak = (state: GameState): GameState => {
  if (state.cloak || (state.phase !== 'promise' && state.phase !== 'play')) return state;
  return { ...state, cloak: true };
};

export const createGame = (opts: NewGameOptions): GameState => {
  const seed = opts.seed ?? Math.floor(Math.random() * 2 ** 31);
  const deal = opts.dealNumber ?? 1;
  const hands = dealHands(seed, deal, opts.fixedHands);
  // Bad Luck (Little Kay's skill): her good cards wander off. When her
  // hand is close to a go-zero hand but one danger card spoils it (Ace or
  // King of spades, a side Ace, or a fourth spade), that card ends up
  // across the table and a low card comes back before anyone promises.
  let kayBadLuck: { gave: Card; got: Card } | null = null;
  if (opts.partnerId === 'kay' && !opts.solo) {
    const hers = hands[PARTNER];
    const est = estimateRaw(hers, 'normal');
    const sp = hers.filter((c) => c.suit === 'S');
    const danger =
      sp.filter((c) => c.rank >= 13).sort((a, b) => b.rank - a.rank)[0] ??
      hers.filter((c) => c.suit !== 'S' && c.rank === 14)[0] ??
      (sp.length > 3 ? [...sp].sort((a, b) => b.rank - a.rank)[0] : undefined);
    if (est <= 2.5 && danger) {
      const rand = makeRand(seed + deal * 1009 + 778);
      const donors = [LEFT, RIGHT].filter((seat) => hands[seat].some((c) => c.suit !== 'S'));
      if (donors.length > 0) {
        const donor = donors[Math.floor(rand() * donors.length)];
        const donorLows = hands[donor].filter((c) => c.suit !== 'S').sort((a, b) => a.rank - b.rank);
        const got = donorLows[Math.floor(rand() * Math.min(3, donorLows.length))];
        hands[PARTNER] = sortHand(hers.map((c) => (c === danger ? got : c)));
        hands[donor] = sortHand(hands[donor].map((c) => (c === got ? danger : c)));
        kayBadLuck = { gave: danger, got };
      }
    }
  }
  const dealerSeat = opts.dealerSeat ?? YOU;
  const rules: HouseRules = { ...(opts.rules ?? DEFAULT_HOUSE_RULES) };
  // House rule: the 2 of clubs starts the first round of the deal.
  const clubSeat = hands.findIndex((h) => h.some((c) => c.suit === 'C' && c.rank === 2));
  const leaderSeat = rules.firstRoundClub && clubSeat >= 0 ? clubSeat : (dealerSeat + 1) % 4;
  // AI promises are made at deal start (partner + both opponents).
  const difficulty = opts.difficulty ?? 'normal';
  // Solo: three random opponents, no partner pick. The across seat is
  // stored in partnerId/opponents so the rest of the engine keeps working.
  const soloTable = opts.solo
    ? opts.soloOpponents ?? pickSoloTable(makeRand(seed ^ 0x5010))
    : null;
  const acrossId = soloTable ? soloTable[1] : opts.partnerId;
  const acrossPartner = PARTNERS.find((x) => x.id === acrossId);
  const partnerTraits = opts.solo
    ? castById(acrossId).stats ?? partnerById(acrossId).stats
    : opts.partnerTraits ?? partnerById(opts.partnerId).stats;
  // Partners play at the table's level (never below Normal): difficulty
  // sharpens both sides, and the opponents' edge is pair coordination,
  // bluffing, and deeper reads, not a weaker partner.
  const partnerSkill = opts.solo ? acrossPartner?.skill ?? 'normal' : opts.partnerSkill ?? partnerById(opts.partnerId).skill;
  const opponents: [string, string] = soloTable ? [soloTable[0], soloTable[2]] : opts.opponents ?? pickOpponents(opts.partnerId, makeRand(seed ^ 0x5eed));
  const promises: (number | null)[] = [null, null, null, null];
  const blindZeros = [false, false, false, false];
  const promiseRand = (seat: number) => makeRand(seed + deal * 1009 + seat * 97 + 7);
  // House rule: an AI seat may promise zero blind — decided from Daredevil
  // and skill before "seeing" its hand, on its own rand stream so the
  // normal promise streams never shift. Both sides roll the same way.
  const aiPromiseFor = (seat: number, player: AiPlayer, normal: () => number, allowBlind = true): number => {
    if (allowBlind && rules.blindGoZero && chooseBlindZero(player, makeRand(seed + deal * 1009 + seat * 97 + 31))) {
      blindZeros[seat] = true;
      return 0;
    }
    return normal();
  };
  // What LEFT meant to promise, before the Monster's Terror takes a
  // round off it. The team floor below is figured from this, so the
  // second opponent's top-up never quietly undoes Terror.
  let leftMeant: number | null = null;
  promises[LEFT] = aiPromiseFor(
    LEFT,
    opponentPlayer(opponentSkillFor(difficulty), castById(opponents[0]).stats),
    () => {
      const own = opponentPromise(hands[LEFT], LEFT, difficulty, opponents, seed, deal);
      leftMeant = own;
      return !opts.solo && opts.partnerId === 'monster' && own > 1 ? own - 1 : own;
    },
  );
  promises[PARTNER] = aiPromiseFor(PARTNER, { traits: partnerTraits, skill: partnerSkill }, () =>
    choosePromise(hands[PARTNER], { traits: partnerTraits, skill: partnerSkill }, promiseRand(PARTNER)),
  );
  promises[RIGHT] = aiPromiseFor(
    RIGHT,
    opponentPlayer(opponentSkillFor(difficulty), castById(opponents[1]).stats),
    () => {
      const own = opponentPromise(hands[RIGHT], RIGHT, difficulty, opponents, seed, deal);
      // The second opponent promises as a team: never both go zero, so a
      // partner's go-zero is always covered by at least 1. Hard+ also
      // covers it with one more, and shades one down when the partner
      // already promised big, so the pair does not overpromise into a set.
      if (!opts.solo && promises[LEFT] === 0) {
        if (own === 0) return 1;
        if (difficulty === 'hard' || difficulty === 'expert') return Math.min(13, own + 1);
      }
      let result = own;
      if (!opts.solo && (difficulty === 'hard' || difficulty === 'expert') && own > 0 && (promises[LEFT] ?? 0) >= 4) {
        result = Math.max(1, own - 1);
      }
      // Team floor: unless the partner went zero (covered above), the
      // pair promises at least 3 between them. Two weak hands still win
      // rounds, so a combined 1 or 2 just piles up extras. The second
      // opponent tops the pair up, even if their own hand said go zero:
      // covering the team comes first. Solo seats promise for themselves.
      const leftBase = leftMeant ?? promises[LEFT] ?? 0;
      if (!opts.solo && leftBase > 0 && leftBase + result < 3) {
        result = 3 - leftBase;
      }
      return result;
    },
    // No blind go-zero on top of a partner's go-zero either.
    opts.solo || promises[LEFT] !== 0,
  );
  return {
    partnerId: acrossId,
    solo: opts.solo ?? false,
    soloScores: opts.soloScores ? [...opts.soloScores] : [0, 0, 0, 0],
    soloExtrasBank: opts.soloExtrasBank ? [...opts.soloExtrasBank] : [0, 0, 0, 0],
    dealNumber: deal,
    dealerSeat,
    hands,
    promises,
    blindZeros,
    spadesBroken: false,
    currentPlays: [],
    leaderSeat,
    turnSeat: leaderSeat,
    wonRounds: [0, 0, 0, 0],
    scores: { us: 0, them: 0 },
    extrasBank: { us: 0, them: 0 },
    dealHistory: [],
    lastDeal: null,
    phase: 'promise',
    winner: null,
    lastRoundWinner: null,
    lastRoundPlays: [],
    partnerStats: {
      promisedTotal: promises[PARTNER] ?? 0,
      wonTotal: 0,
      ledLow: 0,
      stole: 0,
      bigSaves: 0,
      zeroSaves: 0,
      zeroCovered: 0,
    },
    playerWentZeroClean: false,
    seePartnerPromise: opts.seePartnerPromise ?? false,
    target: opts.target ?? 500,
    difficulty,
    rules,
    partnerTraits,
    partnerSkill,
    seed,
    playedCards: [],
    rounds: [],
    opponents,
    cloverUsed: false,
    shades: false,
    cloak: false,
    monsterLieUsed: false,
    monsterSecondLieUsed: false,
    liesEnabled: opts.liesEnabled ?? true,
    playerRank: opts.playerRank ?? 40,
    oppLieUsed: opts.solo ? [0, 0, 0] : [0, 0],
    oppDumpUsed: opts.solo ? [0, 0, 0] : [0, 0],
    oppLieBanned: opts.oppLieBanned ?? (opts.solo ? [false, false, false] : [false, false]),
    oppLiedSuits: {},
    challengeable: null,
    challengeClosed: false,
    challengeBonus: { us: 0, them: 0 },
    exposedLie: null,
    peCatch: null,
    kayLieUsed: false,
    kayLieBanned: opts.kayLieBanned ?? false,
    kayCaught: null,
    cherylLieUsed: opts.cherylLieUsed ?? false,
    cherylCaught: null,
    caughtLie: null,
    liesCaught: 0,
    secondWindUsed: false,
    cherylPoiseUsed: opts.cherylPoiseUsed ?? false,
    kayBadLuck,
    nickGiftUsed: false,
    crowdFavoriteThisDeal: false,
    chemistryLevel: opts.chemistryLevel ?? 0,
    scoutReads: opts.scoutReads ?? null,
    bluffStats: opts.bluffStats ?? { bluffs: 0, bluffsCaught: 0, calls: 0, callsRight: 0 },
    challenge: opts.challenge ?? null,
    cloverDeals: opts.cloverDeals ?? [],
  };
};

/** Deal a shared game's opening deal, replaying the sender's Lucky
 *  Clover redeal when they used one on this deal. The redeal is seeded,
 *  so the replay lands on the exact hands the sender played. */
export const replayCloverIfNeeded = (state: GameState): GameState =>
  state.cloverDeals.includes(state.dealNumber) && !state.cloverUsed ? applyClover(state) : state;

/** Whole-game partner counters carry into the next deal; the per-deal
 *  promise/won fields come from the fresh deal. */
const carryPartnerCounters = (fresh: GameState, prev: PartnerGameStats): PartnerGameStats => ({
  ...fresh.partnerStats,
  ledLow: prev.ledLow,
  stole: prev.stole,
  bigSaves: prev.bigSaves,
  zeroSaves: prev.zeroSaves,
  zeroCovered: prev.zeroCovered,
});

/** Team promise, excluding any go-zero player (brief §8.1). */
export const teamPromise = (state: GameState, team: 'us' | 'them'): number => {
  const seats = team === 'us' ? [YOU, PARTNER] : [LEFT, RIGHT];
  return seats.reduce((sum, s) => {
    const p = state.promises[s];
    return sum + (p && p > 0 ? p : 0);
  }, 0);
};

/**
 * Rounds the team won that count toward its promise. A go-zero player's
 * rounds do NOT count: brief §8.2 proves it — June goes zero, wins 1 round,
 * team made 6 → 60 - 100 = -40 (not -39, which is what counting her round
 * as an extra would give). Her round still costs the team the -100.
 */
export const teamWon = (state: GameState, team: 'us' | 'them'): number => {
  const seats = team === 'us' ? [YOU, PARTNER] : [LEFT, RIGHT];
  return seats.reduce((sum, s) => sum + (isGoZero(state, s) ? 0 : state.wonRounds[s]), 0);
};

export interface SoloStanding { seat: number; points: number; place: number }

/** Solo standings, best first. Ties share a place (1st, 1st, 3rd, 4th). */
export const soloStandings = (scores: number[]): SoloStanding[] => {
  const sorted = scores.map((points, seat) => ({ seat, points })).sort((a, b) => b.points - a.points || a.seat - b.seat);
  return sorted.map((row, i) => ({
    ...row,
    place: i > 0 && sorted[i - 1].points === row.points ? soloStandingsPlace(sorted, i) : i + 1,
  }));
};
const soloStandingsPlace = (sorted: { points: number }[], i: number): number => {
  let j = i;
  while (j > 0 && sorted[j - 1].points === sorted[i].points) j--;
  return j + 1;
};
export const soloPlaceOf = (scores: number[], seat: number): number =>
  soloStandings(scores).find((r) => r.seat === seat)?.place ?? 4;

export const isGoZero = (state: GameState, seat: number): boolean => state.promises[seat] === 0;

/** The seat promised zero without seeing its cards (house rule). */
export const isBlindZero = (state: GameState, seat: number): boolean =>
  isGoZero(state, seat) && state.blindZeros[seat] === true;

export const setPlayerPromise = (state: GameState, promise: number, blind = false): GameState => {
  if (state.phase !== 'promise') return state;
  const next: GameState = { ...state, promises: [...state.promises], blindZeros: [...state.blindZeros] };
  next.promises[YOU] = promise;
  // Hard/Expert partners promise as a team once they see your promise:
  // cover your go-zero with one more, shade one down when you promised
  // big so the pair does not overpromise into a set.
  const partnerPromise = next.promises[PARTNER];
  if (
    !state.solo &&
    (state.partnerSkill === 'hard' || state.partnerSkill === 'expert') &&
    partnerPromise !== null &&
    partnerPromise > 0
  ) {
    if (promise === 0) next.promises[PARTNER] = Math.min(13, partnerPromise + 1);
    else if (promise >= 4) next.promises[PARTNER] = Math.max(1, partnerPromise - 1);
  }
  // Blind only counts on a zero promise, and only with the house rule on.
  next.blindZeros[YOU] = blind && promise === 0 && state.rules.blindGoZero;
  next.phase = 'play';
  next.turnSeat = next.leaderSeat;
  return next;
};

/** AI promise for a seat (used by the UI to show the partner's promise early). */
export const aiPromise = (state: GameState, seat: number): number | null => state.promises[seat];

export const legalForTurn = (state: GameState): Card[] => {
  // On Hard and Expert the player's cards are not locked: play any card,
  // but an off-suit lie risks getting caught (see playerCatchChance).
  // Easy and Normal stay a straight game: legal cards only.
  if (state.turnSeat === YOU && state.liesEnabled && (state.difficulty === 'hard' || state.difficulty === 'expert')) return state.hands[YOU];
  const ledSuit = state.currentPlays.length > 0 ? state.currentPlays[0].card.suit : null;
  return legalCards(state.hands[state.turnSeat], ledSuit, state.spadesBroken, state.rules.leadSpadesAnytime);
};

/** Cards the plain rules allow this turn, sunglasses or not. */
export const strictLegalForTurn = (state: GameState): Card[] => {
  const ledSuit = state.currentPlays.length > 0 ? state.currentPlays[0].card.suit : null;
  return legalCards(state.hands[state.turnSeat], ledSuit, state.spadesBroken, state.rules.leadSpadesAnytime);
};

const sameCard = (a: Card, b: Card): boolean => a.suit === b.suit && a.rank === b.rank;

/** Playing this card breaks the plain rules (off-suit while holding the
 *  led suit, or a spade before spades are open). Only possible for the
 *  player under Sneaky Sunglasses, and for The Monster once a game. */
export const isLie = (state: GameState, card: Card): boolean =>
  !strictLegalForTurn(state).some((c) => sameCard(c, card));

/** Chance the other side catches one of the player's lies on Hard/Expert.
 *  Base by rank band and difficulty (new liars get caught about half
 *  the time; veterans slip by); the Private Eye across the table
 *  sharpens it, as your partner he blunts it, and Sneaky Sunglasses
 *  halve it. The Shadow Cloak makes lies uncatchable. */
export const playerCatchChance = (state: GameState): number => {
  if (state.cloak) return 0;
  if (!state.liesEnabled || (state.difficulty !== 'hard' && state.difficulty !== 'expert')) return 0;
  let chance = catchChanceForRank(state.playerRank, state.difficulty);
  if (state.opponents.includes('privateeye')) chance += 0.1;
  if (state.scoutReads?.bluffer) chance += 0.1;
  if (!state.solo && state.partnerId === 'privateeye') chance -= 0.1;
  chance = Math.min(0.7, Math.max(0.05, chance));
  return Math.round((state.shades ? chance / 2 : chance) * 100) / 100;
};


/**
 * Play a card for the seat whose turn it is. Returns the next state, or the
 * same state if the play is illegal (wrong turn, card not in hand, not legal).
 */

/** Resolve a successful catch of an opponent lie: the card goes back,
 *  the liar replays a legal card, your team gains 10 bonus points, and
 *  the liar may not lie again this game. */
const resolveCatch = (state: GameState): GameState => {
  const ch = state.challengeable;
  if (!ch || !ch.wasLie) return state;
  const idx = ch.seat === LEFT ? 0 : ch.seat === RIGHT ? 1 : 2;
  const hands = state.hands.map((h, i) => (i === ch.seat ? sortHand([...h, ch.card]) : h));
  const oppLieUsed = [...state.oppLieUsed];
  oppLieUsed[idx] = 99;
  const oppDumpUsed = [...state.oppDumpUsed];
  oppDumpUsed[idx] = 99;
  // The lie may have closed the round: unwind its scoring first.
  const roundClosed = state.currentPlays.length === 0 && state.lastRoundPlays.some((p) => p.seat === ch.seat && p.card.suit === ch.card.suit && p.card.rank === ch.card.rank);
  const wonRounds = [...state.wonRounds];
  if (roundClosed && state.lastRoundWinner !== null) wonRounds[state.lastRoundWinner] -= 1;
  return {
    ...state,
    hands,
    wonRounds,
    lastRoundPlays: roundClosed ? [] : state.lastRoundPlays,
    lastRoundWinner: roundClosed ? null : state.lastRoundWinner,
    rounds: roundClosed ? state.rounds.slice(0, -1) : state.rounds,
    leaderSeat: roundClosed ? state.lastRoundPlays[0].seat : state.leaderSeat,
    currentPlays: (roundClosed ? state.lastRoundPlays : state.currentPlays).filter((p) => !(p.seat === ch.seat && p.card.suit === ch.card.suit && p.card.rank === ch.card.rank)),
    playedCards: (() => {
      const idx = state.playedCards.map((c, i) => ({ c, i })).filter(({ c }) => c.suit === ch.card.suit && c.rank === ch.card.rank).pop()?.i;
      return idx === undefined ? state.playedCards : state.playedCards.filter((_, i) => i !== idx);
    })(),
    turnSeat: ch.seat,
    challengeable: null,
    peCatch: null,
    oppLieUsed,
    oppDumpUsed,
    oppLiedSuits: { ...state.oppLiedSuits, [ch.seat]: (state.oppLiedSuits[ch.seat] ?? []).filter((s2) => s2 !== ch.ledSuit) },
    challengeBonus: { ...state.challengeBonus, us: state.challengeBonus.us + 10 },
  };
};


/** How likely an opponent takes a bluff opportunity. On Expert the scout
 *  read moves it: bluff more at players who never call or call wrong,
 *  less at players whose calls are usually right. */
const oppLieChance = (state: GameState): number => {
  if (state.difficulty !== 'expert') return 0.05;
  const r = state.scoutReads;
  if (r?.sharpCaller) return 0.35;
  if (r?.triggerHappy || r?.neverCalls) return 0.65;
  return 0.5;
};

/** The player calls out an opponent's off-suit play. A real lie is caught
 *  (card back, legal replay, +10, liar banned). A wrong call costs 10
 *  points; the panel keeps showing on later off-suit plays that deal. */
export const challengeLie = (state: GameState): GameState => {
  const ch = state.challengeable;
  if (!ch || state.phase !== 'play') return state;
  // Never call bluff on your own partner.
  if (!state.solo && ch.seat === PARTNER) return { ...state, challengeable: null };
  const bluffStats = {
    ...state.bluffStats,
    calls: state.bluffStats.calls + 1,
    callsRight: state.bluffStats.callsRight + (ch.wasLie ? 1 : 0),
  };
  if (ch.wasLie) return { ...resolveCatch(state), bluffStats };
  return {
    ...state,
    bluffStats,
    challengeable: null,
    challengeBonus: { ...state.challengeBonus, us: state.challengeBonus.us - 10 },
  };
};

/** The Private Eye's automatic catch resolves (UI shows his moment first). */
export const resolvePeCatch = (state: GameState): GameState => {
  if (!state.peCatch) return state;
  return resolveCatch(state);
};

export const playCard = (state: GameState, seat: number, card: Card): GameState => {
  if (state.phase !== 'play' || seat !== state.turnSeat) return state;
  const hand = state.hands[seat];
  if (!hand.some((c) => c.suit === card.suit && c.rank === card.rank)) return state;
  const legal = legalForTurn(state);
  if (!legal.some((c) => c.suit === card.suit && c.rank === card.rank)) return state;
  // A player lie on Hard/Expert: the other side may catch it. Caught
  // means the card comes back, a legal card must be played instead, and
  // the team loses 10 points — while the catch is fresh, no second lie
  // this turn (they are watching).
  if (seat === YOU && isLie(state, card)) {
    if (state.caughtLie) return state;
    state = { ...state, bluffStats: { ...state.bluffStats, bluffs: state.bluffStats.bluffs + 1 } };
    const chance = playerCatchChance(state);
    const suitIdx = 'SHDC'.indexOf(card.suit);
    const roll = makeRand(
      state.seed + state.dealNumber * 1009 + state.playedCards.length * 31 + state.liesCaught * 7919 + card.rank * 13 + suitIdx * 101 + 4242,
    )();
    if (chance > 0 && roll < chance) {
      return {
        ...state,
        caughtLie: { id: state.liesCaught + 1, card, byPartner: !state.solo && state.partnerId === 'privateeye' },
        liesCaught: state.liesCaught + 1,
        bluffStats: { ...state.bluffStats, bluffsCaught: state.bluffStats.bluffsCaught + 1 },
        challengeBonus: { ...state.challengeBonus, us: state.challengeBonus.us - 10 },
      };
    }
  }
  return applyPlay(state, seat, card);
};

/** Put a card on the table with no legality check (playCard validates;
 *  The Monster's one lie comes through here). */
const applyPlay = (state: GameState, seat: number, card: Card): GameState => {

  const next: GameState = {
    ...state,
    // Your legal card settles a caught lie: the catch stops being fresh.
    caughtLie: seat === YOU ? null : state.caughtLie,
    hands: state.hands.map((h, i) =>
      i === seat ? h.filter((c) => !(c.suit === card.suit && c.rank === card.rank)) : h,
    ),
    currentPlays: [...state.currentPlays, { seat, card }],
    playedCards: [...state.playedCards, card],
    spadesBroken: state.spadesBroken || card.suit === 'S',
    partnerStats: { ...state.partnerStats },
    // Any new play closes the previous challenge window. The off-suit
    // block below opens a fresh one when this play itself is off-suit.
    // (Without this, a stale challengeable could be caught after the
    // round moved on, duplicating the lie card.)
    challengeable: null,
  };

  // Lie bookkeeping for Hard/Expert opponents. An off-suit play on a suit
  // lead is challengeable until the next seat plays; it was a lie if the
  // seat still held the led suit. Playing a suit they lied about exposes
  // them. The Private Eye as your partner catches lies on the spot 30%
  // of the time: the card never lands and the liar must replay legally.
  if (!state.solo && (seat === LEFT || seat === RIGHT) && state.currentPlays.length > 0) {
    const ledSuitPe = state.currentPlays[0].card.suit;
    if (
      card.suit !== ledSuitPe &&
      ledSuitPe !== 'S' &&
      (state.difficulty === 'hard' || state.difficulty === 'expert') &&
      state.partnerId === 'privateeye' &&
      state.hands[seat].some((c) => c.suit === ledSuitPe)
    ) {
      const roll = makeRand(state.seed + state.dealNumber * 1009 + state.playedCards.length * 31 + seat * 7 + 777)();
      if (roll < 0.3) {
        const oppLieUsed = [...state.oppLieUsed];
        oppLieUsed[seat === LEFT ? 0 : seat === RIGHT ? 1 : 2] = 99;
        const oppDumpUsed = [...state.oppDumpUsed];
        oppDumpUsed[seat === LEFT ? 0 : seat === RIGHT ? 1 : 2] = 99;
        return {
          ...state,
          peCatch: { seat, card, id: (state.peCatch?.id ?? 0) + 1 },
          oppLieUsed,
          oppDumpUsed,
          challengeBonus: { ...state.challengeBonus, us: state.challengeBonus.us + 10 },
        };
      }
    }
  }
  // Only opponent seats are challengeable by the player: in partner mode
  // that is LEFT/RIGHT (never your partner, even when Kay/Cheryl/Monster
  // lie for your team); in solo all three other seats are opponents.
  const isOpponentSeat = state.solo ? seat !== YOU : seat === LEFT || seat === RIGHT;
  if (isOpponentSeat && state.currentPlays.length > 0) {
    const ledSuit = state.currentPlays[0].card.suit;
    const idx = seat === LEFT ? 0 : seat === RIGHT ? 1 : 2;
    // Exposure: only the Private Eye (your partner) retroactively proves
    // a lie when the liar later plays the suit they claimed not to hold.
    if (!state.solo && card.suit === ledSuit && state.partnerId === 'privateeye' && (state.oppLiedSuits[seat] ?? []).includes(ledSuit)) {
      next.exposedLie = { seat, suit: ledSuit, id: (state.exposedLie?.id ?? 0) + 1 };
      next.challengeBonus = { ...state.challengeBonus, us: state.challengeBonus.us + 10 };
      next.oppLieUsed = [...state.oppLieUsed];
      next.oppLieUsed[idx] = 99;
      next.oppDumpUsed = [...state.oppDumpUsed];
      next.oppDumpUsed[idx] = 99;
      next.oppLiedSuits = { ...state.oppLiedSuits, [seat]: [] };
    }
    if (card.suit !== ledSuit && ledSuit !== 'S' && state.liesEnabled && (state.difficulty === 'hard' || state.difficulty === 'expert')) {
      const wasLie = state.hands[seat].some((c) => c.suit === ledSuit);
      next.challengeable = { seat, card, wasLie, ledSuit, id: state.dealNumber * 1000 + state.rounds.length * 13 + state.playedCards.length + state.currentPlays.length + 1 };
      if (wasLie) {
        next.oppLiedSuits = { ...state.oppLiedSuits, [seat]: [...(state.oppLiedSuits[seat] ?? []), ledSuit] };
      }
    }
  }
  // The challenge window closes when the next seat plays. A play that
  // closes the round stays challengeable until the next lead, because
  // the prompt pauses the game before the next card lands; a catch then
  // unwinds the finished round.

  if (next.currentPlays.length < 4) {
    next.turnSeat = (seat + 1) % 4;
    return next;
  }

  // Round complete.
  const winner = roundWinner(next.currentPlays);
  next.wonRounds = [...state.wonRounds];
  next.wonRounds[winner] += 1;
  next.lastRoundWinner = winner;
  next.lastRoundPlays = next.currentPlays;
  next.rounds = [...state.rounds, next.currentPlays];
  // Count the round's big moments live, with the same detection table
  // talk yells from — never by replaying rounds at game end (`rounds`
  // only holds the current deal, so a replay would lose earlier deals).
  for (const e of detectRoundEvents(next.currentPlays, state.promises, next.wonRounds)) {
    if (e.kind === 'save') next.partnerStats.bigSaves += 1;
    else if (e.kind === 'steal') next.partnerStats.stole += 1;
    else if (e.kind === 'zeroSaved' && e.zeroSeat === YOU) next.partnerStats.zeroSaves += 1;
    else if (e.kind === 'zeroSaved' && e.zeroSeat === PARTNER) next.partnerStats.zeroCovered += 1;
  }
  next.currentPlays = [];
  next.leaderSeat = winner;
  next.turnSeat = winner;
  if (winner === PARTNER) {
    next.partnerStats.wonTotal += 1;
    // Crowd Favorite (the Luchador's skill): the first round he wins with
    // a spade each deal scores 5 bonus points at deal end.
    const winningCard = next.lastRoundPlays.find((p) => p.seat === PARTNER)?.card;
    if (!state.solo && state.partnerId === 'luchador' && !state.crowdFavoriteThisDeal && winningCard?.suit === 'S') {
      next.crowdFavoriteThisDeal = true;
    }
  }

  // Deal complete?
  if (next.hands.every((h) => h.length === 0)) {
    return finishDeal(next);
  }
  return next;
};

/** AI plays its turn. Returns the next state (same state if not an AI turn). */
export const playAiTurn = (state: GameState): GameState => {
  const seat = state.turnSeat;
  if (state.phase !== 'play' || seat === YOU) return state;
  const player: AiPlayer =
    seat === PARTNER
      ? { traits: state.partnerTraits, skill: state.partnerSkill }
      : opponentPlayer(opponentSkillFor(state.difficulty), castById(state.opponents[seat === LEFT ? 0 : 1]).stats);
  return playSeatWithAi(state, seat, player);
};

/** Let an AI player choose and play the card for `seat` (used for AI seats,
 *  and by the balance simulation to play the human seat too). */
export const playSeatWithAi = (state: GameState, seat: number, player: AiPlayer): GameState => {
  if (state.phase !== 'play' || seat !== state.turnSeat) return state;
  const otherTeam = TEAM_OF[seat] === 'us' ? [LEFT, RIGHT] : [YOU, PARTNER];
  const partnerSeat = seat === PARTNER ? YOU : seat === YOU ? PARTNER : seat === LEFT ? RIGHT : LEFT;
  const cleanZero = (s: number) => isGoZero(state, s) && state.wonRounds[s] === 0;
  // A different but reproducible stream for every turn of the game.
  const rand = makeRand(state.seed + state.dealNumber * 1009 + state.playedCards.length * 31 + seat * 7);
  const ledSuit = state.currentPlays.length > 0 ? state.currentPlays[0].card.suit : null;
  // The Monster lies once a deal: holding the led suit, it trumps in anyway
  // when following suit would lose a round the other team is winning. The
  // Private Eye never catches it.
  if (
    !state.solo &&
    seat === PARTNER &&
    state.partnerId === 'monster' &&
    (!state.monsterLieUsed || (!state.monsterSecondLieUsed && state.scores.us < state.scores.them)) &&
    ledSuit !== null &&
    ledSuit !== 'S' &&
    state.currentPlays.length > 0
  ) {
    const hand = state.hands[seat];
    const follows = hand.filter((c) => c.suit === ledSuit).sort((a, b) => b.rank - a.rank);
    const spades = hand.filter((c) => c.suit === 'S').sort((a, b) => a.rank - b.rank);
    const winnerNow = roundWinner(state.currentPlays);
    const followWins = follows.length > 0 && roundWinner([...state.currentPlays, { seat, card: follows[0] }]) === seat;
    // No lie once the team has made its promise (the round would only add
    // an extra), unless the lie protects your clean go-zero.
    const usPromise = (state.promises[YOU] ?? 0) + (state.promises[PARTNER] ?? 0);
    const usWon = state.wonRounds[YOU] + state.wonRounds[PARTNER];
    const protectsZero = state.promises[YOU] === 0 && state.wonRounds[YOU] === 0;
    const teamMade = usPromise > 0 && usWon >= usPromise;
    // Never lie while the Monster's own go-zero is still clean: taking the
    // round would bust it.
    const monsterZeroClean = state.promises[PARTNER] === 0 && state.wonRounds[PARTNER] === 0;
    if (follows.length > 0 && spades.length > 0 && (TEAM_OF[winnerNow] === 'them' || (winnerNow === YOU && protectsZero)) && !followWins && !monsterZeroClean && (!teamMade || protectsZero)) {
      const card = spades[0];
      // Only lie when the spade cannot be beaten back: last to play, or no
      // higher spade is still out. A low spade trumped in early just gets
      // overtrumped by the next seat and the spade is wasted.
      const seen = new Set([...state.playedCards, ...state.currentPlays.map((p) => p.card), ...hand].map((c) => `${c.suit}${c.rank}`));
      const bossSpade = !newDeck().some((c) => c.suit === 'S' && c.rank > card.rank && !seen.has(`S${c.rank}`));
      if (card.rank <= 12 && (state.currentPlays.length === 3 || bossSpade) && roundWinner([...state.currentPlays, { seat, card }]) === seat) {
        return { ...applyPlay(state, seat, card), monsterLieUsed: true, monsterSecondLieUsed: state.monsterLieUsed ? true : state.monsterSecondLieUsed };
      }
    }
  }
  // Little Kay lies too: once a deal, on about half her deals, she cuts
  // in while holding the led suit to steal a round your team would lose.
  // The opponents may catch her (25% Hard, 40% Expert, 15% otherwise):
  // caught means the card comes back, she replays legally, your team
  // loses 10 points, and she may not lie again this game.
  if (
    !state.solo &&
    seat === PARTNER &&
    state.partnerId === 'kay' &&
    !state.kayLieUsed &&
    !state.kayLieBanned &&
    ledSuit !== null &&
    ledSuit !== 'S' &&
    state.currentPlays.length > 0
  ) {
    const hand = state.hands[seat];
    const follows = hand.filter((c) => c.suit === ledSuit).sort((a, b) => b.rank - a.rank);
    const spades = hand.filter((c) => c.suit === 'S').sort((a, b) => a.rank - b.rank);
    const winnerNow = roundWinner(state.currentPlays);
    const followWins = follows.length > 0 && roundWinner([...state.currentPlays, { seat, card: follows[0] }]) === seat;
    const usPromise = teamPromise(state, 'us');
    const usWon = teamWon(state, 'us');
    const teamMade = usPromise > 0 && usWon >= usPromise;
    const kayZeroClean = state.promises[PARTNER] === 0 && state.wonRounds[PARTNER] === 0;
    const protectsZero = state.promises[YOU] === 0 && state.wonRounds[YOU] === 0;
    const gate = makeRand(state.seed + state.dealNumber * 1009 + 555)() < 0.5;
    if ((gate || (winnerNow === YOU && protectsZero)) && follows.length > 0 && spades.length > 0 && (TEAM_OF[winnerNow] === 'them' || (winnerNow === YOU && protectsZero)) && !followWins && !kayZeroClean && (!teamMade || protectsZero)) {
      const card = spades[0];
      const seen = new Set([...state.playedCards, ...state.currentPlays.map((p) => p.card), ...hand].map((c) => `${c.suit}${c.rank}`));
      const bossSpade = !newDeck().some((c) => c.suit === 'S' && c.rank > card.rank && !seen.has(`S${c.rank}`));
      if (card.rank <= 10 && (state.currentPlays.length === 3 || bossSpade) && roundWinner([...state.currentPlays, { seat, card }]) === seat) {
        const catchChance = state.difficulty === 'expert' ? 0.25 : state.difficulty === 'hard' ? 0.25 : 0.15;
        const roll = makeRand(state.seed + state.dealNumber * 1009 + state.playedCards.length * 31 + 999)();
        if (roll < catchChance) {
          return {
            ...state,
            kayLieUsed: true,
            kayLieBanned: true,
            kayCaught: { card, id: (state.kayCaught?.id ?? 0) + 1 },
            challengeBonus: { ...state.challengeBonus, us: state.challengeBonus.us - 10 },
          };
        }
        return { ...applyPlay(state, seat, card), kayLieUsed: true };
      }
    }
  }
  // Ms. Cheryl lies like a pro: once a game, only when the round is
  // worth stealing and the spade cannot be beaten back. The other side
  // catches her only 10% of the time. Caught: card back, legal replay,
  // your team loses 10 points.
  if (
    !state.solo &&
    seat === PARTNER &&
    state.partnerId === 'cheryl' &&
    !state.cherylLieUsed &&
    ledSuit !== null &&
    ledSuit !== 'S' &&
    state.currentPlays.length > 0
  ) {
    const hand = state.hands[seat];
    const follows = hand.filter((c) => c.suit === ledSuit).sort((a, b) => b.rank - a.rank);
    const spades = hand.filter((c) => c.suit === 'S').sort((a, b) => a.rank - b.rank);
    const winnerNow = roundWinner(state.currentPlays);
    const followWins = follows.length > 0 && roundWinner([...state.currentPlays, { seat, card: follows[0] }]) === seat;
    const usPromise = teamPromise(state, 'us');
    const usWon = teamWon(state, 'us');
    const teamMade = usPromise > 0 && usWon >= usPromise;
    const cherylZeroClean = state.promises[PARTNER] === 0 && state.wonRounds[PARTNER] === 0;
    const protectsZero = state.promises[YOU] === 0 && state.wonRounds[YOU] === 0;
    if (follows.length > 0 && spades.length > 0 && (TEAM_OF[winnerNow] === 'them' || (winnerNow === YOU && protectsZero)) && !followWins && !cherylZeroClean && (!teamMade || protectsZero)) {
      const card = spades[0];
      const seen = new Set([...state.playedCards, ...state.currentPlays.map((p) => p.card), ...hand].map((c) => `${c.suit}${c.rank}`));
      const bossSpade = !newDeck().some((c) => c.suit === 'S' && c.rank > card.rank && !seen.has(`S${c.rank}`));
      if (card.rank <= 10 && (state.currentPlays.length === 3 || bossSpade) && roundWinner([...state.currentPlays, { seat, card }]) === seat) {
        const roll = makeRand(state.seed + state.dealNumber * 1009 + state.playedCards.length * 31 + 1212)();
        if (roll < 0.1) {
          return {
            ...state,
            cherylLieUsed: true,
            cherylCaught: { card, id: (state.cherylCaught?.id ?? 0) + 1 },
            challengeBonus: { ...state.challengeBonus, us: state.challengeBonus.us - 10 },
          };
        }
        return { ...applyPlay(state, seat, card), cherylLieUsed: true };
      }
    }
  }
  // Hard/Expert opponents can cut you: trump in while holding the led
  // suit, once a deal each, when following suit would lose a round your
  // team is winning. Same guards as the Monster's lie.
  if (
    state.liesEnabled &&
    (seat !== YOU) &&
    (state.difficulty === 'hard' || state.difficulty === 'expert') &&
    state.oppLieUsed[seat === LEFT ? 0 : seat === RIGHT ? 1 : 2] < (state.difficulty === 'expert' ? 2 : 1) &&
    !state.oppLieBanned[seat === LEFT ? 0 : seat === RIGHT ? 1 : 2] &&
    ledSuit !== null &&
    ledSuit !== 'S' &&
    state.currentPlays.length > 0
  ) {
    const hand = state.hands[seat];
    const follows = hand.filter((c) => c.suit === ledSuit).sort((a, b) => b.rank - a.rank);
    const spades = hand.filter((c) => c.suit === 'S').sort((a, b) => a.rank - b.rank);
    const winnerNow = roundWinner(state.currentPlays);
    const followWins = follows.length > 0 && roundWinner([...state.currentPlays, { seat, card: follows[0] }]) === seat;
    const themPromise = state.solo ? Math.max(0, state.promises[seat] ?? 0) : teamPromise(state, 'them');
    const themWon = state.solo ? (state.promises[seat] === 0 ? 0 : state.wonRounds[seat]) : teamWon(state, 'them');
    const teamMade = themPromise > 0 && themWon >= themPromise;
    const ownZeroClean = state.promises[seat] === 0 && state.wonRounds[seat] === 0;
    const partnerZeroClean = !state.solo && state.promises[partnerSeat] === 0 && state.wonRounds[partnerSeat] === 0 && winnerNow === partnerSeat;
    if (follows.length > 0 && spades.length > 0 && (state.solo ? winnerNow !== seat : TEAM_OF[winnerNow] === 'us') && !followWins && !ownZeroClean && (!teamMade || partnerZeroClean)) {
      const card = spades[0];
      const seen = new Set([...state.playedCards, ...state.currentPlays.map((p) => p.card), ...hand].map((c) => `${c.suit}${c.rank}`));
      const bossSpade = !newDeck().some((c) => c.suit === 'S' && c.rank > card.rank && !seen.has(`S${c.rank}`));
      // Rolled once per deal per opponent, not per opportunity.
      // Hard lies in about 1 deal in 12; Expert in about half its deals.
      const lieRand = makeRand(state.seed + state.dealNumber * 1009 + seat * 7 + 31337);
      const takesLie = lieRand() < oppLieChance(state);
      if (takesLie && card.rank <= (state.difficulty === 'expert' ? 12 : 10) && (state.currentPlays.length === 3 || bossSpade) && roundWinner([...state.currentPlays, { seat, card }]) === seat) {
        const after = applyPlay(state, seat, card);
        const oppLieUsed = [...after.oppLieUsed];
        if (oppLieUsed[seat === LEFT ? 0 : seat === RIGHT ? 1 : 2] < 99) oppLieUsed[seat === LEFT ? 0 : seat === RIGHT ? 1 : 2] += 1;
        return { ...after, oppLieUsed };
      }
    }
  }
  // The dump lie: holding the led suit, an opponent throws away a bad
  // off-suit card instead of wasting a winner or stealing their partner's
  // round. Same once-a-deal budget as the trump lie.
  if (
    state.liesEnabled &&
    seat !== YOU &&
    (state.difficulty === 'hard' || state.difficulty === 'expert') &&
    !(state.difficulty === 'expert' ? state.oppDumpUsed[seat === LEFT ? 0 : seat === RIGHT ? 1 : 2] >= 2 : state.oppLieUsed[seat === LEFT ? 0 : seat === RIGHT ? 1 : 2] > 0) &&
    !state.oppLieBanned[seat === LEFT ? 0 : seat === RIGHT ? 1 : 2] &&
    ledSuit !== null &&
    ledSuit !== 'S' &&
    state.currentPlays.length > 0
  ) {
    const hand = state.hands[seat];
    const follows = hand.filter((c) => c.suit === ledSuit);
    const dumps = hand.filter((c) => c.suit !== ledSuit && c.suit !== 'S').sort((a, b) => a.rank - b.rank);
    const winnerNow = roundWinner(state.currentPlays);
    const allFollowsWin = follows.length > 0 && follows.every((c) => roundWinner([...state.currentPlays, { seat, card: c }]) === seat);
    const lowestFollow = follows.length > 0 ? Math.min(...follows.map((c) => c.rank)) : 0;
    const themPromise = state.solo ? Math.max(0, state.promises[seat] ?? 0) : teamPromise(state, 'them');
    const themWon = state.solo ? (state.promises[seat] === 0 ? 0 : state.wonRounds[seat]) : teamWon(state, 'them');
    const teamMade = themPromise > 0 && themWon >= themPromise;
    const ownZero = state.promises[seat] === 0 && state.wonRounds[seat] === 0;
    const partnerWinning = !state.solo && winnerNow === partnerSeat;
    // Dump when following would waste strength: every follow wins a round
    // the team does not want (partner already has it, promise made, or a
    // clean go-zero to protect), or the cheapest follow is a big card.
    const wantsDump = allFollowsWin && (partnerWinning || teamMade || ownZero) || lowestFollow >= 12;
    const lieRand = makeRand(state.seed + state.dealNumber * 1009 + seat * 7 + 31337);
    const takesLie = lieRand() < oppLieChance(state);
    if (takesLie && follows.length > 0 && dumps.length > 0 && wantsDump) {
      if (state.difficulty === 'expert') {
        const after = applyPlay(state, seat, dumps[0]);
        const oppDumpUsed = [...after.oppDumpUsed];
        if (oppDumpUsed[seat === LEFT ? 0 : seat === RIGHT ? 1 : 2] < 99) oppDumpUsed[seat === LEFT ? 0 : seat === RIGHT ? 1 : 2] += 1;
        return { ...after, oppDumpUsed };
      }
      const after = applyPlay(state, seat, dumps[0]);
      const oppLieUsed = [...after.oppLieUsed];
      if (oppLieUsed[seat === LEFT ? 0 : seat === RIGHT ? 1 : 2] < 99) oppLieUsed[seat === LEFT ? 0 : seat === RIGHT ? 1 : 2] += 1;
      return { ...after, oppLieUsed };
    }
  }
  const currentWinnerSeat =
    state.currentPlays.length > 0 ? roundWinner(state.currentPlays) : null;
  const team = TEAM_OF[seat];
  // Solo: every seat plays its own promise. "Team" fields carry the seat's
  // own promise; "enemy" fields carry the most urgent other seat (fewest
  // rounds still needed), so set-hunt and feed-extras logic aim at whoever
  // is closest to making it.
  const soloOthers = [0, 1, 2, 3].filter((x) => x !== seat);
  const ownPromise = Math.max(0, state.promises[seat] ?? 0);
  const ownWon = state.promises[seat] === 0 ? 0 : state.wonRounds[seat];
  const otherNeeds = soloOthers
    .map((x) => Math.max(0, Math.max(0, state.promises[x] ?? 0) - (state.promises[x] === 0 ? 0 : state.wonRounds[x])))
    .filter((n) => n > 0);
  const soloEnemyNeeds = otherNeeds.length ? Math.min(...otherNeeds) : 0;
  const soloEnemyMade = soloOthers.some(
    (x) => (state.promises[x] ?? 0) > 0 && state.wonRounds[x] >= (state.promises[x] ?? 0),
  );
  // Signals: a seat reads its partner's strength — the last suit the
  // partner won a round with a King or Ace. Your partner reads yours
  // through chemistry; Expert opponents read each other's the same way.
  let signalSuit: Card['suit'] | null = null;
  if (!state.solo && (seat === PARTNER || state.difficulty === 'expert')) {
    for (let i = state.rounds.length - 1; i >= 0; i--) {
      const r = state.rounds[i];
      if (roundWinner(r) === partnerSeat) {
        const mine = r.find((p) => p.seat === partnerSeat);
        if (mine && mine.card.rank >= 13) signalSuit = mine.card.suit;
        break;
      }
    }
  }
  const choice = chooseCard(player, {
    hand: state.hands[seat],
    ledSuit,
    plays: state.currentPlays,
    spadesBroken: state.spadesBroken,
    leadAnytime: state.rules.leadSpadesAnytime,
    extrasMode: state.rules.extras,
    mySeat: seat,
    partnerSeat,
    currentWinnerSeat,
    goingZero: isGoZero(state, seat),
    solo: state.solo,
    teamMadePromise: state.solo ? ownPromise > 0 && ownWon >= ownPromise : teamWon(state, team) >= teamPromise(state, team),
    teamNeeds: state.solo ? Math.max(0, ownPromise - ownWon) : Math.max(0, teamPromise(state, team) - teamWon(state, team)),
    enemyNeeds: state.solo ? soloEnemyNeeds : Math.max(0, teamPromise(state, team === 'us' ? 'them' : 'us') - teamWon(state, team === 'us' ? 'them' : 'us')),
    enemyMadePromise: state.solo ? soloEnemyMade : teamWon(state, team === 'us' ? 'them' : 'us') >= teamPromise(state, team === 'us' ? 'them' : 'us'),
    dealState: {
      teamPromise: state.solo ? ownPromise : teamPromise(state, team),
      enemyPromise: teamPromise(state, team === 'us' ? 'them' : 'us'),
      teamWon: state.solo ? ownWon : teamWon(state, team),
      enemyWon: teamWon(state, team === 'us' ? 'them' : 'us'),
      myZeroClean: cleanZero(seat),
      partnerZeroClean: state.solo ? false : cleanZero(partnerSeat),
      enemyZeroClean: (state.solo ? soloOthers : otherTeam).some(cleanZero),
      promises: [...state.promises],
      wonRounds: [...state.wonRounds],
      solo: state.solo,
    },
    // Monte Carlo endgame lookahead: opponents only, deeper on Expert.
    // Partners keep their own playing level, so the ladder still means
    // something and a sharper partner stays a real unlock.
    deepThink:
      seat === YOU || (seat === PARTNER && !state.solo)
        ? 0
        : state.difficulty === 'expert' && state.hands[seat].length <= 5
          ? 32
          : state.difficulty === 'hard' && state.hands[seat].length <= 3
            ? 12
            : 0,
    roundsLeft: state.hands[seat].length,
    played: state.playedCards,
    rounds: state.rounds,
    partnerGoingZero: state.solo ? false : cleanZero(partnerSeat),
    zeroTargets: (state.solo ? soloOthers : otherTeam).filter(cleanZero),
    chemistryLevel: state.solo ? 0 : seat === PARTNER ? state.chemistryLevel : state.difficulty === 'expert' ? 3 : 0,
    partnerNeedsRounds:
      !state.solo && seat === PARTNER ? Math.max(0, (state.promises[PARTNER] ?? 0) - state.wonRounds[PARTNER]) : 0,
    signalSuit: state.solo ? null : signalSuit,
    scout: seat !== YOU && (state.solo || seat !== PARTNER) ? state.scoutReads ?? undefined : undefined,
  }, rand);
  // Record partner quirk stats before the play mutates state.
  const before = state;
  const after = playCard(state, seat, choice.card);
  if (after === before) return state;
  if (seat === PARTNER) {
    after.partnerStats.ledLow += choice.ledLow && ledSuit === null ? 1 : 0;
    // `stole` is counted when the round completes (playCard), so a steal
    // the last seat overtakes never counts — same as the table-talk yell.
  }
  return after;
};

/** Play the AI's turn repeatedly until it is the player's turn or the deal ends. */
export const advanceAi = (state: GameState): GameState => {
  let next = state;
  let guard = 0;
  while (next.phase === 'play' && next.turnSeat !== YOU && guard < 8) {
    const after = playAiTurn(next);
    if (after === next) break;
    next = after;
    guard += 1;
  }
  return next;
};

const finishDeal = (state: GameState): GameState => {
  if (state.solo) return finishSoloDeal(state);
  const usPromise = teamPromise(state, 'us');
  const themPromise = teamPromise(state, 'them');
  const usWon = teamWon(state, 'us');
  const themWon = teamWon(state, 'them');
  const usScore = scoreDeal({
    teamPromise: usPromise,
    teamWon: usWon,
    goZero: [
      { attempted: isGoZero(state, YOU), won: state.wonRounds[YOU], blind: isBlindZero(state, YOU) },
      { attempted: isGoZero(state, PARTNER), won: state.wonRounds[PARTNER], blind: isBlindZero(state, PARTNER) },
    ],
    extrasBankBefore: state.extrasBank.us,
    extrasMode: state.rules.extras,
  });
  const themScore = scoreDeal({
    teamPromise: themPromise,
    teamWon: themWon,
    goZero: [
      { attempted: isGoZero(state, LEFT), won: state.wonRounds[LEFT], blind: isBlindZero(state, LEFT) },
      { attempted: isGoZero(state, RIGHT), won: state.wonRounds[RIGHT], blind: isBlindZero(state, RIGHT) },
    ],
    extrasBankBefore: state.extrasBank.them,
    extrasMode: state.rules.extras,
  });
  const deal: DealResult = {
    deal: state.dealNumber,
    usPromise,
    usWon,
    themPromise,
    themWon,
    usPoints: usScore.points,
    themPoints: themScore.points,
    usExtras: usScore.extrasThisDeal,
    themExtras: themScore.extrasThisDeal,
    goZeroDeltaUs: usScore.goZeroDelta,
    goZeroDeltaThem: themScore.goZeroDelta,
    seatWon: [...state.wonRounds],
    blindZeros: [...state.blindZeros],
    partnerPromise: state.promises[PARTNER] ?? 0,
    playerPromise: state.promises[YOU] ?? 0,
    partnerWon: state.wonRounds[PARTNER],
  };
  // Second Wind (Sparrow Man's skill): once a game, when your team is set,
  // he catches you and the set penalty is halved.
  const secondWind =
    state.partnerId === 'sparrowman' && !state.secondWindUsed && usPromise > 0 && !usScore.madePromise;
  const secondWindBonus = secondWind ? Math.min((usPromise * 10) / 2, 20) : 0;
  let usPoints = usScore.points + secondWindBonus;
  let skillBonus = secondWindBonus;
  let usExtrasPoints = usScore.extrasPoints;
  let usExtrasPenalty = usScore.extrasPenalty;
  if (secondWind) deal.secondWind = true;
  // The Gift (Nick's skill): once a game, one extra round is forgiven. It
  // leaves the extras bank (so it can dodge the every-10 penalty) and its
  // single point goes with it. Worth about 9 points a game on average.
  let usExtrasBankAfter = usScore.extrasBankAfter;
  const nickGift =
    state.partnerId === 'nick' &&
    !state.nickGiftUsed &&
    usScore.extrasThisDeal > 0 &&
    state.rules.extras !== 'off';
  if (nickGift) {
    const bankTotal = state.extrasBank.us + usScore.extrasThisDeal - 1;
    const penalty = Math.floor(bankTotal / 10) * extrasCostPer10(state.rules.extras);
    usPoints += usScore.extrasPenalty - penalty - 1;
    // Breakdown shows the forgiven extra as never scored, penalty as paid.
    usExtrasPoints = Math.max(0, usScore.extrasPoints - 1);
    usExtrasPenalty = penalty;
    usExtrasBankAfter = bankTotal % 10;
    deal.nickGift = true;
  }
  // Crowd Favorite (the Luchador's skill): 5 bonus points for his first
  // spade win of the deal.
  if (state.partnerId === 'luchador' && state.crowdFavoriteThisDeal) {
    usPoints += 5;
    skillBonus += 5;
    deal.crowdFavorite = true;
  }
  // Right on the Nose (Becky & Bronco's skill): make your promise exactly
  // and Bronco digs up 10 bonus points.
  if (state.partnerId === 'becky' && usPromise > 0 && usWon === usPromise) {
    usPoints += 5;
    skillBonus += 5;
    deal.beckyExact = true;
  }
  // Old Pro's Poise (Ms. Cheryl's skill): once a game, when your team is
  // set, she steadies the table and the set penalty drops by 30 points.
  const cherylPoise =
    state.partnerId === 'cheryl' && !state.cherylPoiseUsed && usPromise > 0 && !usScore.madePromise;
  if (cherylPoise) {
    usPoints += 30;
    skillBonus += 30;
    deal.cherylPoise = true;
  }
  // Challenge bonuses: caught lies, wrong calls, exposures, Kay caught.
  usPoints += state.challengeBonus.us;
  const themPoints = themScore.points + state.challengeBonus.them;
  deal.usPoints = usPoints;
  deal.themPoints = themPoints;
  deal.usBreakdown = {
    promise: usScore.promisePoints,
    extras: usExtrasPoints,
    extrasPenalty: -usExtrasPenalty,
    extrasBank: usExtrasBankAfter,
    goZero: usScore.goZeroDelta,
    calls: state.challengeBonus.us,
    skill: skillBonus,
    total: usPoints,
  };
  deal.themBreakdown = {
    promise: themScore.promisePoints,
    extras: themScore.extrasPoints,
    extrasPenalty: -themScore.extrasPenalty,
    extrasBank: themScore.extrasBankAfter,
    goZero: themScore.goZeroDelta,
    calls: state.challengeBonus.them,
    skill: 0,
    total: themPoints,
  };
  const scores = { us: state.scores.us + usPoints, them: state.scores.them + themPoints };
  const winner = gameWinner(scores, state.target);
  const next: GameState = {
    ...state,
    secondWindUsed: state.secondWindUsed || secondWind,
    cherylPoiseUsed: state.cherylPoiseUsed || cherylPoise,
    nickGiftUsed: state.nickGiftUsed || nickGift,
    scores,
    extrasBank: { us: usExtrasBankAfter, them: themScore.extrasBankAfter },
    dealHistory: [...state.dealHistory, deal],
    lastDeal: deal,
    phase: winner ? 'gameOver' : 'dealScore',
    winner,
    playerWentZeroClean:
      state.playerWentZeroClean || (isGoZero(state, YOU) && state.wonRounds[YOU] === 0),
  };
  return next;
};

/** Solo deal scoring: each seat alone. Make your promise for 10 a round
 *  plus 1 per extra, miss it for -10 a round, go zero for +100/-100
 *  (blind zero per house rules). Extras bank per seat; every 10 costs
 *  the house-rule penalty. Call-it points land on your seat. The game
 *  ends at deal end when anyone reaches the target; ties share a place. */
const finishSoloDeal = (state: GameState): GameState => {
  const seatScores = [0, 1, 2, 3].map((seat) => {
    const promise = state.promises[seat] ?? 0;
    return scoreDeal({
      teamPromise: Math.max(0, promise),
      teamWon: promise === 0 ? 0 : state.wonRounds[seat],
      goZero: [{ attempted: promise === 0, won: state.wonRounds[seat], blind: isBlindZero(state, seat) }],
      extrasBankBefore: state.soloExtrasBank[seat],
      extrasMode: state.rules.extras,
    });
  });
  const seatPoints = seatScores.map((sc) => sc.points);
  seatPoints[YOU] += state.challengeBonus.us;
  const soloScores = state.soloScores.map((n, seat) => n + seatPoints[seat]);
  const soloExtrasBank = seatScores.map((sc) => sc.extrasBankAfter);
  const deal: DealResult = {
    deal: state.dealNumber,
    usPromise: Math.max(0, state.promises[YOU] ?? 0),
    usWon: state.wonRounds[YOU],
    themPromise: Math.max(...[LEFT, PARTNER, RIGHT].map((x) => Math.max(0, state.promises[x] ?? 0))),
    themWon: Math.max(...[LEFT, PARTNER, RIGHT].map((x) => state.wonRounds[x])),
    usPoints: seatPoints[YOU],
    themPoints: Math.max(...[LEFT, PARTNER, RIGHT].map((x) => seatPoints[x])),
    usExtras: seatScores[YOU].extrasThisDeal,
    themExtras: 0,
    goZeroDeltaUs: seatScores[YOU].goZeroDelta,
    goZeroDeltaThem: 0,
    seatWon: [...state.wonRounds],
    blindZeros: [...state.blindZeros],
    partnerPromise: state.promises[PARTNER] ?? 0,
    playerPromise: state.promises[YOU] ?? 0,
    partnerWon: state.wonRounds[PARTNER],
    seatPoints,
    seatExtras: seatScores.map((sc) => sc.extrasThisDeal),
    seatPromises: state.promises.map((n) => n ?? 0),
    seatBreakdown: seatScores.map((sc, seat) => ({
      promise: sc.promisePoints,
      extras: sc.extrasPoints,
      extrasPenalty: -sc.extrasPenalty,
      extrasBank: sc.extrasBankAfter,
      goZero: sc.goZeroDelta,
      calls: seat === YOU ? state.challengeBonus.us : 0,
      skill: 0,
      total: seatPoints[seat],
    })),
  };
  const gameOver = soloScores.some((n) => n >= state.target);
  const winner: GameState['winner'] = gameOver ? (soloPlaceOf(soloScores, YOU) === 1 ? 'us' : 'them') : null;
  return {
    ...state,
    soloScores,
    soloExtrasBank,
    scores: { us: soloScores[YOU], them: Math.max(soloScores[LEFT], soloScores[PARTNER], soloScores[RIGHT]) },
    extrasBank: { us: soloExtrasBank[YOU], them: 0 },
    dealHistory: [...state.dealHistory, deal],
    lastDeal: deal,
    phase: gameOver ? 'gameOver' : 'dealScore',
    winner,
    playerWentZeroClean:
      state.playerWentZeroClean || (isGoZero(state, YOU) && state.wonRounds[YOU] === 0),
  };
};

export const nextDeal = (state: GameState): GameState => {
  if (state.phase !== 'dealScore') return state;
  const fresh = createGame({
    partnerId: state.partnerId,
    solo: state.solo,
    soloOpponents: state.solo ? [state.opponents[0], state.partnerId, state.opponents[1]] : undefined,
    soloScores: state.soloScores,
    soloExtrasBank: state.soloExtrasBank,
    seePartnerPromise: state.seePartnerPromise,
    target: state.target,
    dealerSeat: (state.dealerSeat + 1) % 4,
    difficulty: state.difficulty,
    liesEnabled: state.liesEnabled,
    playerRank: state.playerRank,
    rules: state.rules,
    partnerTraits: state.partnerTraits,
    partnerSkill: state.partnerSkill,
    chemistryLevel: state.chemistryLevel,
    scoutReads: state.scoutReads,
    bluffStats: state.bluffStats,
    seed: state.seed,
    dealNumber: state.dealNumber + 1,
    opponents: state.opponents,
    oppLieBanned: state.oppLieBanned,
    kayLieBanned: state.kayLieBanned,
    cherylLieUsed: state.cherylLieUsed,
    challenge: state.challenge ?? undefined,
    cloverDeals: state.cloverDeals,
  });
  return replayCloverIfNeeded({
    ...fresh,
    dealNumber: state.dealNumber + 1,
    scores: state.scores,
    extrasBank: state.extrasBank,
    soloScores: state.soloScores,
    soloExtrasBank: state.soloExtrasBank,
    dealHistory: state.dealHistory,
    playerWentZeroClean: state.playerWentZeroClean,
    partnerStats: carryPartnerCounters(fresh, state.partnerStats),
    liesCaught: state.liesCaught,
    secondWindUsed: state.secondWindUsed,
    cherylPoiseUsed: state.cherylPoiseUsed,
    nickGiftUsed: state.nickGiftUsed,
  });
};

/** Fixed tutorial deal — brief §13. Hands: [you, left, partner, right]. */
export const TUTORIAL_HANDS: Card[][] = [
  ['AS', 'KS', 'QH', 'QD', 'JH', '10H', '9C', '8C', '7D', '6D', '5C', '4S', '3H'],
  ['AD', 'KC', 'QS', 'JD', '10D', '9H', '8H', '7S', '6H', '5D', '4D', '3D', '2S'],
  ['AH', 'KH', 'KD', 'QC', 'JC', '10C', '9D', '8D', '7C', '6S', '5S', '4H', '3C'],
  ['AC', 'JS', '10S', '9S', '8S', '7H', '6C', '5H', '4C', '3S', '2H', '2D', '2C'],
].map((hand) => hand.map(parseCard));
