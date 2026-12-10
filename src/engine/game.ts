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
} from './cards';
import { chooseBlindZero, chooseCard, choosePromise, estimateRaw, makeRand, opponentPlayer, type AiPlayer } from './ai';
import { partnerById, type Stats } from '../constants/partners';
import { type Difficulty } from '../constants/difficulty';
import { DEFAULT_HOUSE_RULES, extrasCostPer10, type HouseRules } from '../constants/houseRules';
import { castById, pickOpponents } from '../constants/cast';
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
  partnerWon: number;
  /** Sparrow Man's Second Wind halved this deal's set penalty. */
  secondWind?: boolean;
  /** Nick's Gift forgave one extra this deal. */
  nickGift?: boolean;
  /** The Luchador's Crowd Favorite scored its 5 bonus points this deal. */
  crowdFavorite?: boolean;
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
  /** Sneaky Sunglasses on: you may play any card this deal (resets on the next). */
  shades: boolean;
  /** The Monster has used its one lie this deal. */
  monsterLieUsed: boolean;
  /** The player's latest caught lie: the card was handed back and a legal
   *  card must be played instead. `id` rises per catch so the store applies
   *  the heart loss exactly once. */
  caughtLie: { id: number; card: Card; byPartner: boolean } | null;
  /** How many of the player's lies have been caught this game. */
  liesCaught: number;
  /** Bronco's Nose (Becky's skill) has been used this game. */
  broncoNoseUsed: boolean;
  /** This deal's sniff: how many spades each opponent holds, once Bronco
   *  has been asked. Clears on the next deal. */
  broncoNose: { left: number; right: number } | null;
  /** Second Wind (Sparrow Man's skill) has been used this game. */
  secondWindUsed: boolean;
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
  seePartnerPromise?: boolean;
  /** Points to win (default 500). */
  target?: number;
  /** Opponent skill (default 'normal'). */
  difficulty?: Difficulty;
  /** House rules for this game (default: standard rules). */
  rules?: HouseRules;
  /** Partner dots incl. item boost (default: the partner's own dots). */
  partnerTraits?: Stats;
  /** Partner card skill (default: the partner's own). */
  partnerSkill?: Difficulty;
  /** Chemistry level with this partner, 0–3 (default 0). */
  chemistryLevel?: number;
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
}

const dealHands = (seed: number, deal: number, fixedHands?: Card[][]): Card[][] => {
  if (fixedHands) return fixedHands.map((h) => sortHand(h));
  // Seeded, like every other chance in the game: the same seed and deal
  // number always deal the same cards, which is what makes a shared game
  // (and the Daily Deal) possible. Same stream shape as the Clover redeal.
  const deck = seededShuffle(newDeck(), makeRand(seed + deal * 7919 + 3));
  return [0, 1, 2, 3].map((seat) => sortHand(deck.slice(seat * 13, seat * 13 + 13)));
};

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
    opponentPlayer(difficulty, castById(opponents[seat === LEFT ? 0 : 1]).stats),
    makeRand(seed + deal * 1009 + seat * 97 + 7),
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
  // Nothing beat your hand (very rare): keep it rather than make it worse.
  if (!best) return { ...state, cloverUsed: true };
  const fresh = createGame({
    partnerId: state.partnerId,
    seePartnerPromise: state.seePartnerPromise,
    target: state.target,
    dealerSeat: state.dealerSeat,
    difficulty: state.difficulty,
    rules: state.rules,
    partnerTraits: state.partnerTraits,
    partnerSkill: state.partnerSkill,
    chemistryLevel: state.chemistryLevel,
    seed: state.seed,
    dealNumber: state.dealNumber,
    opponents: state.opponents,
    fixedHands: best,
  });
  return {
    ...fresh,
    scores: state.scores,
    extrasBank: state.extrasBank,
    dealHistory: state.dealHistory,
    playerWentZeroClean: state.playerWentZeroClean,
    partnerStats: carryPartnerCounters(fresh, state.partnerStats),
    monsterLieUsed: state.monsterLieUsed,
    liesCaught: state.liesCaught,
    broncoNoseUsed: state.broncoNoseUsed,
    secondWindUsed: state.secondWindUsed,
    nickGiftUsed: state.nickGiftUsed,
    cloverUsed: true,
    shades: state.shades,
  };
};

/** Bronco's Nose (Becky & Bronco's skill): once a game, during the
 *  promise step, Bronco sniffs out how many spades each opponent holds. */
export const applyBroncoNose = (state: GameState): GameState => {
  if (state.partnerId !== 'becky' || state.broncoNoseUsed || state.phase !== 'promise') return state;
  const count = (seat: number) => state.hands[seat].filter((c) => c.suit === 'S').length;
  return { ...state, broncoNoseUsed: true, broncoNose: { left: count(LEFT), right: count(RIGHT) } };
};

/** Put on Sneaky Sunglasses: for the rest of this deal you may play any card
 *  on your turn (off-suit, or a spade before spades are open). The computer
 *  players still follow the rules. Once per deal. */
export const applySunglasses = (state: GameState): GameState => {
  if (state.shades || (state.phase !== 'promise' && state.phase !== 'play')) return state;
  return { ...state, shades: true };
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
  if (opts.partnerId === 'kay') {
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
  const partnerTraits = opts.partnerTraits ?? partnerById(opts.partnerId).stats;
  const partnerSkill = opts.partnerSkill ?? partnerById(opts.partnerId).skill;
  const opponents = opts.opponents ?? pickOpponents(opts.partnerId, makeRand(seed ^ 0x5eed));
  const promises: (number | null)[] = [null, null, null, null];
  const blindZeros = [false, false, false, false];
  const promiseRand = (seat: number) => makeRand(seed + deal * 1009 + seat * 97 + 7);
  // House rule: an AI seat may promise zero blind — decided from Daredevil
  // and skill before "seeing" its hand, on its own rand stream so the
  // normal promise streams never shift. Both sides roll the same way.
  const aiPromiseFor = (seat: number, player: AiPlayer, normal: () => number): number => {
    if (rules.blindGoZero && chooseBlindZero(player, makeRand(seed + deal * 1009 + seat * 97 + 31))) {
      blindZeros[seat] = true;
      return 0;
    }
    return normal();
  };
  promises[LEFT] = aiPromiseFor(
    LEFT,
    opponentPlayer(difficulty, castById(opponents[0]).stats),
    () => opponentPromise(hands[LEFT], LEFT, difficulty, opponents, seed, deal),
  );
  promises[PARTNER] = aiPromiseFor(PARTNER, { traits: partnerTraits, skill: partnerSkill }, () =>
    choosePromise(hands[PARTNER], { traits: partnerTraits, skill: partnerSkill }, promiseRand(PARTNER)),
  );
  promises[RIGHT] = aiPromiseFor(
    RIGHT,
    opponentPlayer(difficulty, castById(opponents[1]).stats),
    () => opponentPromise(hands[RIGHT], RIGHT, difficulty, opponents, seed, deal),
  );
  return {
    partnerId: opts.partnerId,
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
    monsterLieUsed: false,
    caughtLie: null,
    liesCaught: 0,
    broncoNoseUsed: false,
    broncoNose: null,
    secondWindUsed: false,
    kayBadLuck,
    nickGiftUsed: false,
    crowdFavoriteThisDeal: false,
    chemistryLevel: opts.chemistryLevel ?? 0,
    challenge: opts.challenge ?? null,
  };
};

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

export const isGoZero = (state: GameState, seat: number): boolean => state.promises[seat] === 0;

/** The seat promised zero without seeing its cards (house rule). */
export const isBlindZero = (state: GameState, seat: number): boolean =>
  isGoZero(state, seat) && state.blindZeros[seat] === true;

export const setPlayerPromise = (state: GameState, promise: number, blind = false): GameState => {
  if (state.phase !== 'promise') return state;
  const next: GameState = { ...state, promises: [...state.promises], blindZeros: [...state.blindZeros] };
  next.promises[YOU] = promise;
  // Blind only counts on a zero promise, and only with the house rule on.
  next.blindZeros[YOU] = blind && promise === 0 && state.rules.blindGoZero;
  next.phase = 'play';
  next.turnSeat = next.leaderSeat;
  return next;
};

/** AI promise for a seat (used by the UI to show the partner's promise early). */
export const aiPromise = (state: GameState, seat: number): number | null => state.promises[seat];

export const legalForTurn = (state: GameState): Card[] => {
  // Sneaky Sunglasses: anything in your hand goes.
  if (state.shades && state.turnSeat === YOU) return state.hands[YOU];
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

/** The Private Eye's chance of catching one of the player's lies. Against
 *  you he watches closely (20%). As your partner he mostly looks away,
 *  because he wants to win too (5%). He never catches The Monster. */
export const privateEyeCatchChance = (state: GameState): number =>
  state.partnerId === 'privateeye' ? 0.05 : state.opponents.includes('privateeye') ? 0.2 : 0;

/** Suits each seat is proven out of this deal (they played off-suit while
 *  the rules forced honesty). The Monster is never flagged: nobody can
 *  read it, and its one lie would poison the proof. The Tell only ever
 *  shows the two opponents, who cannot lie, so their flags are sound;
 *  your own seat can be poisoned by a sunglasses lie and is never shown. */
export const provenVoids = (state: GameState): Record<number, string[]> => {
  const voids: Record<number, Set<string>> = { [YOU]: new Set(), [LEFT]: new Set(), [PARTNER]: new Set(), [RIGHT]: new Set() };
  const monsterSeat = state.partnerId === 'monster' ? PARTNER : -1;
  const scan = (plays: Play[]) => {
    if (plays.length === 0) return;
    const led = plays[0].card.suit;
    for (const play of plays) {
      if (play.seat !== monsterSeat && play.card.suit !== led) voids[play.seat].add(led);
    }
  };
  for (const round of state.rounds) scan(round);
  scan(state.currentPlays);
  return {
    [YOU]: [...voids[YOU]],
    [LEFT]: [...voids[LEFT]],
    [PARTNER]: [...voids[PARTNER]],
    [RIGHT]: [...voids[RIGHT]],
  };
};

/** Seen It All (Ms. Cheryl's skill): the Aces and Kings still out there —
 *  not yet played this deal and not in your hand. Everything here is
 *  deducible from cards already seen, so it leaks nothing hidden. */
export const bigCardsOut = (state: GameState): Card[] => {
  const seen = new Set<string>();
  for (const c of state.playedCards) seen.add(`${c.suit}${c.rank}`);
  for (const c of state.hands[YOU]) seen.add(`${c.suit}${c.rank}`);
  const out: Card[] = [];
  for (const suit of ['S', 'H', 'D', 'C'] as const) {
    for (const rank of [14, 13]) {
      if (!seen.has(`${suit}${rank}`)) out.push({ suit, rank });
    }
  }
  return out;
};

/**
 * Play a card for the seat whose turn it is. Returns the next state, or the
 * same state if the play is illegal (wrong turn, card not in hand, not legal).
 */
export const playCard = (state: GameState, seat: number, card: Card): GameState => {
  if (state.phase !== 'play' || seat !== state.turnSeat) return state;
  const hand = state.hands[seat];
  if (!hand.some((c) => c.suit === card.suit && c.rank === card.rank)) return state;
  const legal = legalForTurn(state);
  if (!legal.some((c) => c.suit === card.suit && c.rank === card.rank)) return state;
  // A lie under the Sneaky Sunglasses: the Private Eye may catch it. Caught
  // means the card comes back and a legal card must be played instead —
  // while the catch is fresh, no second lie this turn (the Eye is watching).
  if (seat === YOU && isLie(state, card)) {
    if (state.caughtLie) return state;
    const chance = privateEyeCatchChance(state);
    const suitIdx = 'SHDC'.indexOf(card.suit);
    const roll = makeRand(
      state.seed + state.dealNumber * 1009 + state.playedCards.length * 31 + state.liesCaught * 7919 + card.rank * 13 + suitIdx * 101 + 4242,
    )();
    if (chance > 0 && roll < chance) {
      return {
        ...state,
        caughtLie: { id: state.liesCaught + 1, card, byPartner: state.partnerId === 'privateeye' },
        liesCaught: state.liesCaught + 1,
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
  };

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
    if (state.partnerId === 'luchador' && !state.crowdFavoriteThisDeal && winningCard?.suit === 'S') {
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
      : opponentPlayer(state.difficulty, castById(state.opponents[seat === LEFT ? 0 : 1]).stats);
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
    seat === PARTNER &&
    state.partnerId === 'monster' &&
    !state.monsterLieUsed &&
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
    if (follows.length > 0 && spades.length > 0 && TEAM_OF[winnerNow] === 'them' && !followWins && !monsterZeroClean && (!teamMade || protectsZero)) {
      const card = spades[0];
      // Only lie when the spade cannot be beaten back: last to play, or no
      // higher spade is still out. A low spade trumped in early just gets
      // overtrumped by the next seat and the spade is wasted.
      const seen = new Set([...state.playedCards, ...state.currentPlays.map((p) => p.card), ...hand].map((c) => `${c.suit}${c.rank}`));
      const bossSpade = !newDeck().some((c) => c.suit === 'S' && c.rank > card.rank && !seen.has(`S${c.rank}`));
      if (card.rank <= 10 && (state.currentPlays.length === 3 || bossSpade) && roundWinner([...state.currentPlays, { seat, card }]) === seat) {
        return { ...applyPlay(state, seat, card), monsterLieUsed: true };
      }
    }
  }
  const currentWinnerSeat =
    state.currentPlays.length > 0 ? roundWinner(state.currentPlays) : null;
  const team = TEAM_OF[seat];
  // Chemistry: your partner reads your signals — the last suit you won a
  // round with a King or Ace is the suit you showed strength in.
  let signalSuit: Card['suit'] | null = null;
  if (seat === PARTNER) {
    for (let i = state.rounds.length - 1; i >= 0; i--) {
      const r = state.rounds[i];
      if (roundWinner(r) === YOU) {
        const mine = r.find((p) => p.seat === YOU);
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
    teamMadePromise: teamWon(state, team) >= teamPromise(state, team),
    roundsLeft: state.hands[seat].length,
    played: state.playedCards,
    rounds: state.rounds,
    partnerGoingZero: cleanZero(partnerSeat),
    zeroTargets: otherTeam.filter(cleanZero),
    chemistryLevel: seat === PARTNER ? state.chemistryLevel : 0,
    partnerNeedsRounds:
      seat === PARTNER ? Math.max(0, (state.promises[PARTNER] ?? 0) - state.wonRounds[PARTNER]) : 0,
    signalSuit,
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
    partnerWon: state.wonRounds[PARTNER],
  };
  // Second Wind (Sparrow Man's skill): once a game, when your team is set,
  // he catches you and the set penalty is halved.
  const secondWind =
    state.partnerId === 'sparrowman' && !state.secondWindUsed && usPromise > 0 && !usScore.madePromise;
  let usPoints = secondWind ? usScore.points + Math.min((usPromise * 10) / 2, 20) : usScore.points;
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
    usExtrasBankAfter = bankTotal % 10;
    deal.nickGift = true;
  }
  // Crowd Favorite (the Luchador's skill): 5 bonus points for his first
  // spade win of the deal.
  if (state.partnerId === 'luchador' && state.crowdFavoriteThisDeal) {
    usPoints += 5;
    deal.crowdFavorite = true;
  }
  deal.usPoints = usPoints;
  const scores = { us: state.scores.us + usPoints, them: state.scores.them + themScore.points };
  const winner = gameWinner(scores, state.target);
  const next: GameState = {
    ...state,
    secondWindUsed: state.secondWindUsed || secondWind,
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

export const nextDeal = (state: GameState): GameState => {
  if (state.phase !== 'dealScore') return state;
  const fresh = createGame({
    partnerId: state.partnerId,
    seePartnerPromise: state.seePartnerPromise,
    target: state.target,
    dealerSeat: (state.dealerSeat + 1) % 4,
    difficulty: state.difficulty,
    rules: state.rules,
    partnerTraits: state.partnerTraits,
    partnerSkill: state.partnerSkill,
    chemistryLevel: state.chemistryLevel,
    seed: state.seed,
    dealNumber: state.dealNumber + 1,
    opponents: state.opponents,
    challenge: state.challenge ?? undefined,
  });
  return {
    ...fresh,
    dealNumber: state.dealNumber + 1,
    scores: state.scores,
    extrasBank: state.extrasBank,
    dealHistory: state.dealHistory,
    playerWentZeroClean: state.playerWentZeroClean,
    partnerStats: carryPartnerCounters(fresh, state.partnerStats),
    liesCaught: state.liesCaught,
    broncoNoseUsed: state.broncoNoseUsed,
    secondWindUsed: state.secondWindUsed,
    nickGiftUsed: state.nickGiftUsed,
  };
};

/** Fixed tutorial deal — brief §13. Hands: [you, left, partner, right]. */
export const TUTORIAL_HANDS: Card[][] = [
  ['AS', 'KS', 'QH', 'QD', 'JH', '10H', '9C', '8C', '7D', '6D', '5C', '4S', '3H'],
  ['AD', 'KC', 'QS', 'JD', '10D', '9H', '8H', '7S', '6H', '5D', '4D', '3D', '2S'],
  ['AH', 'KH', 'KD', 'QC', 'JC', '10C', '9D', '8D', '7C', '6S', '5S', '4H', '3C'],
  ['AC', 'JS', '10S', '9S', '8S', '7H', '6C', '5H', '4C', '3S', '2H', '2D', '2C'],
].map((hand) => hand.map(parseCard));
