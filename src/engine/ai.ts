// Card-playing AI.
//
// Two layers:
//  1. Personality — the six stat dots (1–5) decide each choice as a chance.
//     A partner plays from their own dots (plus any item boost); opponents
//     play from their cast dots (neighbours near balanced, George the gambler).
//     Same dots, same tendencies, every game.
//  2. Skill — how well the seat plays the cards (Easy / Normal / Hard /
//     Expert). Opponents use the difficulty level; crew partners play at
//     Normal so a partner always feels like themselves.
//
// Randomness comes only from the `rand` function passed in. The game seeds it
// per game so a game is reproducible; when omitted, rand is a constant 0.5,
// so every chance resolves the "median" way (p > 0.5 → yes) — fully
// deterministic, used by the tutorial and tests.
import { cardBeats, legalCards, newDeck, roundWinner, type Card, type Play, type Suit } from './cards';
import { PARTNERS, type Stats } from '../constants/partners';
import { type Difficulty } from '../constants/difficulty';
import { type ExtrasMode } from '../constants/houseRules';

export type Skill = Difficulty;
export type Rand = () => number;

export interface AiPlayer {
  traits: Stats;
  skill: Skill;
}

/** Opponents' personality: middle-of-the-road, never undercut their partner. */
export const BALANCED: Stats = { bidsBig: 3, savesSpades: 3, wontSteal: 5, avoidsExtras: 3, lovesZero: 2, leadsStrong: 3 };
/** Easy opponents also trip over their own partner now and then. */
const BALANCED_EASY: Stats = { ...BALANCED, wontSteal: 3 };

/** An opponent: their own dots if they have a personality, else balanced; skill from the difficulty. */
export const opponentPlayer = (skill: Skill, traits?: Stats | null): AiPlayer => {
  const base = traits ?? (skill === 'easy' ? BALANCED_EASY : BALANCED);
  // Expert opponents execute one dot sharper still (resolve adds its own
  // boost): pair coordination made visible as execution.
  if (skill !== 'expert') return { traits: base, skill };
  const up = (n: number) => Math.min(5, n + 1);
  return {
    skill,
    traits: { ...base, savesSpades: up(base.savesSpades), wontSteal: up(base.wontSteal), avoidsExtras: up(base.avoidsExtras), leadsStrong: up(base.leadsStrong) },
  };
};

/** Accepts an AiPlayer or a legacy id ('balanced' or a partner id). */
const resolve = (who: AiPlayer | string): AiPlayer => {
  if (typeof who !== 'string') {
    // Expert seats play every trait one dot stronger (capped at 5): the
    // same personality, executed at a higher level. Measured: heuristic
    // gates alone left Expert winning the same rounds as Hard.
    if (who.skill === 'expert') {
      const t = who.traits;
      const up = (n: number) => Math.min(5, n + 1);
      return {
        skill: 'expert',
        traits: {
          // Bids Big stays: boosting it overpromised Expert into sets.
          bidsBig: t.bidsBig,
          savesSpades: up(t.savesSpades),
          wontSteal: up(t.wontSteal),
          avoidsExtras: up(t.avoidsExtras),
          lovesZero: t.lovesZero,
          leadsStrong: up(t.leadsStrong),
        },
      };
    }
    return who;
  }
  const p = PARTNERS.find((x) => x.id === who);
  return { traits: p ? p.stats : BALANCED, skill: 'normal' };
};

const MEDIAN: Rand = () => 0.5;
const chance = (p: number, rand: Rand) => rand() < p;
/** 1..5 dot value → 0..1. */
const u = (dots: number) => (Math.max(1, Math.min(5, dots)) - 1) / 4;

/** Small seeded PRNG (mulberry32). */
export const makeRand = (seed: number): Rand => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export interface AiContext {
  hand: Card[];
  ledSuit: Suit | null;
  plays: Play[];
  spadesBroken: boolean;
  /** House rule: spades may start a round any time. */
  leadAnytime?: boolean;
  /** House rule: what extras cost (drives how hard Precise seats duck). */
  extrasMode?: ExtrasMode;
  mySeat: number;
  partnerSeat: number;
  /** Current winner of the round so far (null when leading). */
  currentWinnerSeat: number | null;
  goingZero: boolean;
  /** Solo table: no partner. Every seat plays its own promise. */
  solo?: boolean;
  /** Team has already won at least its promise this deal. */
  teamMadePromise: boolean;
  /** Rounds left in this deal including this one. */
  roundsLeft: number;
  /** Every card played earlier this deal (not counting `plays`). For card counting. */
  played?: Card[];
  /** My partner promised zero and hasn't won a round yet. */
  partnerGoingZero?: boolean;
  /** Seats on the other team still on track for a go-zero (Expert hunts them). */
  zeroTargets?: number[];
  /** Finished rounds this deal (Expert reads who has run out of a suit). */
  rounds?: Play[][];
  /** Chemistry level with the human partner, 0–3 (partner seat only).
   *  1+ reads signals; 2+ covers go-zeros and never steals a covered card. */
  chemistryLevel?: number;
  /** Rounds this seat still needs to reach its own promise (partner seat). */
  partnerNeedsRounds?: number;
  /** Rounds my team still needs to make its promise (0 when made). */
  teamNeeds?: number;
  /** Rounds the other team still needs to make its promise (0 when made). */
  enemyNeeds?: number;
  /** The other team has already made its promise: extra rounds hurt them. */
  enemyMadePromise?: boolean;
  /** Deal scoreboard for Expert's deal-level simulation. */
  dealState?: {
    teamPromise: number;
    enemyPromise: number;
    teamWon: number;
    enemyWon: number;
    myZeroClean: boolean;
    partnerZeroClean: boolean;
    enemyZeroClean: boolean;
    /** Per-seat promises and rounds won, for Monte Carlo deal simulation. */
    promises?: (number | null)[];
    wonRounds?: number[];
    solo?: boolean;
  };
  /** Monte Carlo samples for endgame lookahead (opponents on Hard/Expert).
   *  0 or absent = heuristic play only. Partners never deep-think: their
   *  playing level is the ladder the player climbs. */
  deepThink?: number;
  /** Suit the human showed strength in (won a round with a King/Ace). */
  signalSuit?: Suit | null;
  /** Expert opponents only: what the table has noticed about the human. */
  scout?: import('./scout').ScoutReads;
}

/** Suits each seat has shown out of (didn't follow when it was led). */
export const knownVoids = (rounds: Play[][]): Record<number, Set<Suit>> => {
  const v: Record<number, Set<Suit>> = { 0: new Set(), 1: new Set(), 2: new Set(), 3: new Set() };
  for (const r of rounds) {
    const led = r[0].card.suit;
    for (const p of r) if (p.card.suit !== led) v[p.seat].add(led);
  }
  return v;
};

export interface AiChoice {
  card: Card;
  /** True when the card played is the lowest card in the hand. */
  ledLow: boolean;
  /** True when the card takes a round the partner already had covered. */
  stole: boolean;
}

const lowest = (cards: Card[]): Card => [...cards].sort((a, b) => a.rank - b.rank)[0];
const highest = (cards: Card[]): Card => [...cards].sort((a, b) => b.rank - a.rank)[0];
const same = (a: Card, b: Card) => a.suit === b.suit && a.rank === b.rank;

const winnerIndex = (plays: Play[]): number => {
  const led = plays[0].card.suit;
  let best = 0;
  for (let i = 1; i < plays.length; i++) if (cardBeats(plays[i].card, plays[best].card, led)) best = i;
  return best;
};
const winningCards = (legal: Card[], plays: Play[]): Card[] => {
  if (plays.length === 0) return legal;
  const led = plays[0].card.suit;
  const cur = plays[winnerIndex(plays)].card;
  return legal.filter((c) => cardBeats(c, cur, led));
};
const losingCards = (legal: Card[], plays: Play[]): Card[] => {
  const wins = winningCards(legal, plays);
  return legal.filter((c) => !wins.some((w) => same(w, c)));
};

/** Cards still unseen by this seat (not in my hand, not played). */
const unseen = (hand: Card[], played: Card[]): Card[] =>
  newDeck().filter((c) => !hand.some((h) => same(h, c)) && !played.some((p) => same(p, c)));

/** A "boss" card is the highest card left in its suit — it wins if followed. */
const isBoss = (card: Card, hand: Card[], played: Card[]): boolean =>
  !unseen(hand, played).some((c) => c.suit === card.suit && c.rank > card.rank);

// ───────────────────────────── Promise

/** Likely winners in a hand.
 *  Normal and up: weights fitted from ~11,600 simulated hands (each card's
 *  real worth in rounds won) — e.g. ace 0.8, A♠ 1.1, guarded king 0.5,
 *  every spade 0.3 plus 0.4 for each spade past 3.
 *  Easy: the old rough count (aces + high spades), which underbids by about
 *  1.6 rounds — one of the ways Easy opponents are weaker. */
export const estimateFor = (hand: Card[], skill: Skill): number => Math.max(0, Math.min(13, Math.round(estimateRaw(hand, skill))));

/** Unrounded estimate (see estimateFor). */
export const estimateRaw = (hand: Card[], skill: Skill): number => {
  const has = (s: Suit, r: number) => hand.some((c) => c.suit === s && c.rank === r);
  const len = (s: Suit) => hand.filter((c) => c.suit === s).length;
  const spades = len('S');
  if (skill === 'easy') {
    let n = 0;
    for (const c of hand) if (c.rank === 14 || (c.suit === 'S' && c.rank >= 12)) n += 1;
    if (spades >= 5) n += 1;
    return n;
  }
  let n = 0.1;
  for (const s of ['H', 'D', 'C'] as Suit[]) {
    if (has(s, 14)) n += 0.83;
    if (has(s, 13)) n += len(s) >= 2 ? 0.5 : 0.41;
    if (has(s, 12) && len(s) >= 3) n += 0.32;
    if (len(s) === 0) n += 0.11;
  }
  if (has('S', 14)) n += 1.08;
  if (has('S', 13)) n += 0.8;
  if (has('S', 12)) n += 0.65;
  if (has('S', 11)) n += 0.35;
  n += 0.3 * spades + 0.42 * Math.max(0, spades - 3);
  return n;
};

/** How far under the estimate a good promise sits. A missed promise costs
 *  10 per round promised while an extra round only adds 1, so promising a
 *  little low pays. Simulated: with everyone shading 0.5, a team gains
 *  nothing by bidding further under or over — the stable point. */
export const BID_SHADE = 0.5;

/** The promise a sensible player would make: estimate shaded down (≥ 1).
 *  Used as the human hint and as what 3 Bids Big dots promise. */
export const suggestedPromise = (hand: Card[]): number =>
  Math.max(1, Math.min(13, Math.round(estimateRaw(hand, 'normal') - BID_SHADE)));

/** Promise for an AI seat. 0 = go zero. */
export const choosePromise = (hand: Card[], who: AiPlayer | string, rand: Rand = MEDIAN, opts: { promiseUp?: boolean } = {}): number => {
  const { traits, skill } = resolve(who);
  const est = estimateFor(hand, skill);
  // Easy keeps its rough count as-is; everyone else starts from the shaded "good promise".
  // Expert opponents promise UP toward their expected wins: measured, the
  // old extra shade left them winning ~1.9 extras a deal, and every ten
  // extras costs 100 points. Expert partners keep the normal shade: their
  // promise must leave room for the human's.
  const base = skill === 'easy' ? est : estimateRaw(hand, skill) - BID_SHADE + (opts.promiseUp ? 0.3 : 0);
  const clamp = (n: number) => Math.max(1, Math.min(13, n));

  // Loves Going Zero: the more dots, the stronger a hand they'll go zero on.
  // Expert seats still go zero, but only on genuinely safe hands (below).
  const zeroMax = [-1, 0, 1, 2, 2][traits.lovesZero - 1];
  const zeroChance = [0, 0.35, 0.5, 0.75, 1][traits.lovesZero - 1];
  const spades = hand.filter((c) => c.suit === 'S');
  const safeForZero = !spades.some((c) => c.rank >= 13) && spades.length <= 3;
  if (est <= zeroMax && safeForZero && chance(zeroChance, rand)) return 0;

  // Bids Big: 3 dots → the good promise, 1 → a round under it, 5 → a round over.
  // Fractions resolve by chance (Bids Big 4 is half a round over: +1 half the time).
  const target = base + (traits.bidsBig - 3) / 2;
  let promise = Math.floor(target);
  if (chance(target - promise, rand)) promise += 1;

  // Easy seats misjudge their hand.
  if (skill === 'easy' && chance(0.5, rand)) promise += chance(0.5, rand) ? 1 : -1;
  return clamp(promise);
};

/**
 * House rule: would this seat promise zero WITHOUT looking at its cards?
 * Decided from Daredevil + skill only — never from the hand (that is the
 * point of going blind). Only Daredevil 4–5 seats roll; better players
 * know the odds and blind a little less, Easy seats a little more.
 */
export const chooseBlindZero = (who: AiPlayer | string, rand: Rand = MEDIAN): boolean => {
  const { traits, skill } = resolve(who);
  if (traits.lovesZero < 4) return false;
  const base = traits.lovesZero === 5 ? 0.25 : 0.12;
  const skillScale = skill === 'expert' ? 0.7 : skill === 'hard' ? 0.85 : skill === 'easy' ? 1.2 : 1;
  return chance(base * skillScale, rand);
};

/** How hard a seat ducks extra rounds once its team has made its promise.
 *  Precise (avoidsExtras) dots set the base; the house rule scales it:
 *  double cost makes everyone careful, extras off means nobody ducks. */
const extrasUrgency = (traits: Stats, mode: ExtrasMode | undefined): number => {
  if (mode === 'off') return 0;
  const base = u(traits.avoidsExtras);
  return mode === 'double' ? Math.min(1, base + 0.35) : base;
};

// ───────────────────────────── Play

const chooseLead = (p: AiPlayer, ctx: AiContext, legal: Card[], rand: Rand): Card => {
  const { traits, skill } = p;
  const played = ctx.played ?? [];
  const smart = skill === 'hard' || skill === 'expert';
  const spades = legal.filter((c) => c.suit === 'S');
  const nonSpades = legal.filter((c) => c.suit !== 'S');
  const side = nonSpades.length > 0 ? nonSpades : legal;

  // Hard+: an opponent is going zero — lead low to make them take a round.
  // Expert leads low in a suit the zero player still holds, so they are
  // forced to follow with a card that can take the round.
  if (smart && (ctx.zeroTargets?.length ?? 0) > 0) {
    if (skill === 'expert' && ctx.rounds && ctx.rounds.length > 0) {
      const voids = knownVoids(ctx.rounds);
      const forced = side.filter((c) => ctx.zeroTargets!.some((z) => !voids[z].has(c.suit)));
      if (forced.length > 0) return lowest(forced);
    }
    return lowest(side);
  }
  // Expert endgame: three or fewer rounds left and the team still needs
  // rounds: lead strength, not low cards.
  if (skill === 'expert' && ctx.roundsLeft <= 3 && (ctx.teamNeeds ?? 0) >= 2) {
    const bosses = legal.filter((c) => isBoss(c, ctx.hand, played));
    return bosses.length > 0 ? highest(bosses) : highest(legal);
  }
  // Expert set hunt: the other team needs two or fewer rounds. Lead
  // strength to deny them the round that makes their promise.
  if (skill === 'expert' && (ctx.enemyNeeds ?? 99) <= 2 && (ctx.enemyNeeds ?? 0) > 0 && ctx.roundsLeft >= 2) {
    const bosses = legal.filter((c) => isBoss(c, ctx.hand, played));
    return bosses.length > 0 ? highest(bosses) : highest(side);
  }
  // Hard+: set pressure. The other team is close to its promise with few
  // rounds left (or we must win out): cash winners now.
  const setThreat = (ctx.enemyNeeds ?? 0) > 0 && ctx.roundsLeft <= (ctx.enemyNeeds ?? 0) + 1;
  const mustWinOut = (ctx.teamNeeds ?? 0) > 0 && ctx.roundsLeft <= (ctx.teamNeeds ?? 0);
  if (smart && (setThreat || mustWinOut)) {
    const bosses = legal.filter((c) => isBoss(c, ctx.hand, played));
    return bosses.length > 0 ? highest(bosses) : highest(legal);
  }
  // Expert: the other team already made its promise — lead winners and
  // force extra rounds onto them.
  if (skill === 'expert' && ctx.enemyMadePromise) {
    const bosses = legal.filter((c) => isBoss(c, ctx.hand, played));
    return bosses.length > 0 ? highest(bosses) : highest(side);
  }
  // Expert: draw spades. Holding spade strength while enemy trump is
  // still out, lead spades to pull theirs before cashing side winners.
  if (
    skill === 'expert' &&
    spades.length > 0 &&
    (ctx.spadesBroken || ctx.leadAnytime) &&
    (ctx.teamNeeds ?? 0) > 0 &&
    (spades.some((c) => c.rank >= 12) || spades.length >= 3) &&
    unseen(ctx.hand, played).some((c) => c.suit === 'S')
  ) {
    return highest(spades);
  }
  // Expert pair signals: partner showed strength in a suit (won a round
  // with a King or Ace). Lead low there so partner can take it.
  if (!ctx.solo && skill === 'expert' && ctx.signalSuit) {
    const signalled = side.filter((c) => c.suit === ctx.signalSuit);
    if (signalled.length > 0) return lowest(signalled);
  }
  // Expert card counting: lead low from the suit with the most cards
  // still unseen (the other team likely still holds it, so nobody can
  // trump in), keeping short suits for later cuts.
  if (skill === 'expert' && side.length > 0 && played.length >= 8) {
    const unseenBySuit = (s: Suit) => unseen(ctx.hand, played).filter((c) => c.suit === s).length;
    const suits = [...new Set(side.map((c) => c.suit))].sort((a, b) => unseenBySuit(b) - unseenBySuit(a));
    const best = side.filter((c) => c.suit === suits[0]);
    if (best.length > 0 && !best.some((c) => isBoss(c, ctx.hand, played))) return lowest(best);
  }
  // Team already made its promise and this seat avoids extras: lead low.
  // Expert seats always lead low once their promise is made.
  if (ctx.teamMadePromise && (skill === 'expert' || chance(extrasUrgency(traits, ctx.extrasMode), rand))) return lowest(legal);

  // In Sync: your partner is going zero — lead a sure winner yourself so
  // they can duck under it instead of being forced to take the round.
  if (!ctx.solo && (ctx.chemistryLevel ?? 0) >= 2 && ctx.partnerGoingZero) {
    const bosses = side.filter((c) => isBoss(c, ctx.hand, played));
    return bosses.length > 0 ? highest(bosses) : highest(side);
  }

  // Low Saves Spades → leads spades as soon as they're allowed.
  if (spades.length > 0 && chance(1 - u(traits.savesSpades), rand)) return highest(spades);

  // Expert: read who has run out of what. Lead low into a suit your partner
  // can trump; steer clear of suits an opponent can trump.
  if (skill === 'expert' && ctx.rounds && ctx.rounds.length > 0) {
    const voids = knownVoids(ctx.rounds);
    const opps = [0, 1, 2, 3].filter((x) => x !== ctx.mySeat && (ctx.solo || x !== ctx.partnerSeat));
    const spadesLeft = unseen(ctx.hand, played).some((c) => c.suit === 'S');
    const oppCanTrump = (s: Suit) => s !== 'S' && spadesLeft && opps.some((o) => voids[o].has(s));
    const partnerCanTrump = (s: Suit) => !ctx.solo && s !== 'S' && voids[ctx.partnerSeat].has(s) && !oppCanTrump(s);
    const feed = side.filter((c) => partnerCanTrump(c.suit));
    if (feed.length > 0) return lowest(feed);
    const safe = side.filter((c) => !oppCanTrump(c.suit));
    const safeBosses = safe.filter((c) => isBoss(c, ctx.hand, played));
    if (safeBosses.length > 0) return highest(safeBosses);
    if (safe.length > 0 && safe.length < side.length) return lowest(safe);
  }

  // Hard+: cash a sure winner first.
  if (smart) {
    const bosses = side.filter((c) => isBoss(c, ctx.hand, played));
    // Hard cashes them often (more with Leads Strong); Expert always does.
    if (bosses.length > 0 && (skill === 'expert' || chance(0.5 + u(traits.leadsStrong) / 2, rand))) return highest(bosses);
  }
  // Getting Along: lead low in the suit your partner signalled strength
  // in, so they can win it with the big card they showed you.
  if (!ctx.solo && (ctx.chemistryLevel ?? 0) >= 1 && ctx.signalSuit) {
    const signalled = side.filter((c) => c.suit === ctx.signalSuit);
    if (signalled.length > 0) return lowest(signalled);
  }
  // Expert leads with tempo while the team needs rounds: high cards force
  // the other team's winners out early and keep the lead.
  if (skill === 'expert' && (ctx.teamNeeds ?? 0) > 0) return highest(side);
  // Leads Strong → high card, otherwise low.
  if (chance(u(traits.leadsStrong), rand)) return highest(side);
  if (smart) {
    // Lead low from the longest side suit (keeps short suits for trumping later).
    const bySuit = (s: Suit) => side.filter((c) => c.suit === s);
    const longest = (['H', 'D', 'C', 'S'] as Suit[]).map(bySuit).sort((a, b) => b.length - a.length)[0];
    if (longest.length > 0) return lowest(longest);
  }
  return lowest(side);
};

const chooseFollow = (p: AiPlayer, ctx: AiContext, legal: Card[], rand: Rand): Card => {
  const { traits, skill } = p;
  const played = ctx.played ?? [];
  const smart = skill === 'hard' || skill === 'expert';
  const ledSuit = ctx.ledSuit as Suit;
  const wins = winningCards(legal, ctx.plays);
  const loses = losingCards(legal, ctx.plays);
  const lowestWin = wins.length > 0 ? lowest(wins) : null;
  // Easy seats throw away their biggest losing card; better seats keep it.
  const discard = loses.length > 0 ? (skill === 'easy' ? highest(loses) : lowest(loses)) : lowest(legal);
  const partnerWinning = !ctx.solo && ctx.currentWinnerSeat === ctx.partnerSeat;
  const last = ctx.plays.length === 3;
  const hasLed = ctx.hand.some((c) => c.suit === ledSuit);

  // Going zero: highest card that still loses, else the lowest card.
  if (ctx.goingZero) return loses.length > 0 ? highest(loses) : lowest(legal);

  // Hard+ (or In Sync chemistry): partner went zero and is winning this
  // round — take it off them.
  if (!ctx.solo && (smart || (ctx.chemistryLevel ?? 0) >= 2) && ctx.partnerGoingZero && partnerWinning && lowestWin) return lowestWin;

  // Hard+: a go-zero opponent is winning this round — leave it with them.
  if (smart && ctx.currentWinnerSeat !== null && ctx.zeroTargets?.includes(ctx.currentWinnerSeat)) {
    return loses.length > 0 ? highest(loses) : lowest(legal);
  }

  // Hard+: no waste. Partner is winning with a sure winner: never trump
  // or overtake it, whatever the traits say.
  if (smart && partnerWinning && isBoss(ctx.plays[winnerIndex(ctx.plays)].card, ctx.hand, played)) return discard;

  // Hard+: set pressure. Win this round if we can: trump in, overtake,
  // whatever it takes. Setting the other team beats saving a card.
  // Expert smells the set one round earlier.
  const setThreat = (ctx.enemyNeeds ?? 0) > 0 && ctx.roundsLeft <= (ctx.enemyNeeds ?? 0) + (skill === 'expert' ? 3 : 0) + (ctx.scout?.overpromiser ? 1 : 0);
  const mustWinOut = (ctx.teamNeeds ?? 0) > 0 && ctx.roundsLeft <= (ctx.teamNeeds ?? 0);
  if (smart && (setThreat || mustWinOut) && lowestWin && !partnerWinning) return lowestWin;

  // Expert: the other team made its promise. Feed them rounds: duck with
  // the highest card that still loses so they keep collecting extras.
  // Only when our own team no longer needs rounds: feeding while short
  // hands away rounds worth 10 points each.
  if (skill === 'expert' && (ctx.enemyMadePromise || (ctx.scout?.bagProne && (ctx.enemyNeeds ?? 99) <= 1)) && !partnerWinning && (ctx.teamNeeds ?? 0) <= 0) {
    return loses.length > 0 ? highest(loses) : lowest(legal);
  }

  // Avoids Extras: team promise made → duck (harder when extras cost double).
  // Expert seats always duck once their promise is made (set pressure above
  // still wins rounds when a set is on the table).
  if (ctx.teamMadePromise && (skill === 'expert' || chance(extrasUrgency(traits, ctx.extrasMode), rand))) return discard;

  // Expert contests rounds: second to play, win with the cheapest winner
  // even when it can still be beaten. Measured: ducking beatable winners
  // (an expected-value variant) conceded far more rounds than it saved.
  if (skill === 'expert' && lowestWin && !partnerWinning && ctx.plays.length === 1) return lowestWin;


  // Smart seats secure a round the partner is winning with a beatable card
  // when an opponent still has to play: lock it with a sure winner.
  if (
    smart &&
    partnerWinning &&
    lowestWin &&
    ctx.plays.length < 3 &&
    isBoss(lowestWin, ctx.hand, played) &&
    !isBoss(ctx.plays[winnerIndex(ctx.plays)].card, ctx.hand, played)
  ) {
    return lowestWin;
  }

  // Won't Steal Your Win: partner has it covered → usually play low.
  if (partnerWinning) {
    // In Sync: never take a round your partner has covered — unless you
    // still need rounds for your own promise and time is running out.
    if ((ctx.chemistryLevel ?? 0) >= 2) {
      const needs = ctx.partnerNeedsRounds ?? 0;
      if (lowestWin && needs > 0 && ctx.roundsLeft <= needs + 1) return lowestWin;
      return discard;
    }
    if (lowestWin && chance(1 - u(traits.wontSteal), rand)) return lowestWin;
    return discard;
  }

  if (!lowestWin) return discard;

  // Out of the led suit: winning means trumping. Saves Spades → often holds them back.
  if (!hasLed && lowestWin.suit === 'S' && ledSuit !== 'S') {
    // Expert always trumps while the team needs rounds: measured, holding
    // the spade back conceded more rounds than it saved.
    const trump = skill === 'expert' || chance(1 - 0.8 * u(traits.savesSpades), rand) || (smart && last);
    return trump ? lowestWin : discard;
  }

  // Hard+: second to play, can't win for sure → keep the big card for later.
  if (smart && ctx.plays.length === 1 && !isBoss(lowestWin, ctx.hand, played) && loses.length > 0) return lowest(loses);

  // Expert pair play: partner already played low this round (ducked or
  // signalled weakness) and is not winning → take the round for the team
  // instead of ducking too and handing it over.
  if (!ctx.solo && skill === 'expert' && !partnerWinning) {
    const partnerPlay = ctx.plays.find((p) => p.seat === ctx.partnerSeat);
    if (partnerPlay && partnerPlay.card.rank <= 6) return lowestWin;
  }

  return lowestWin;
};


// ───────────────────────────── Monte Carlo endgame lookahead
//
// Hard and Expert opponents think ahead in the last rounds of a deal:
// sample possible layouts of the unseen cards (respecting known voids),
// play each layout out with the heuristic brains, and pick the card with
// the best average deal outcome. Only legitimately seen information is
// used: own hand, cards played, voids shown, promises made. No peeking
// at the real hands, no stacked deals.

const teamOfSeat = (seat: number) => seat % 2; // YOU/PARTNER vs LEFT/RIGHT

/** Deal points from `team`'s side, extras priced at their long-run cost. */
const dealValue = (promise: number, won: number): number => {
  if (promise <= 0) return 0;
  if (won < promise) return -10 * promise;
  // Extra round: +1 now, about -9 later when ten extras cost 100.
  return 10 * promise - 8 * (won - promise);
};

interface SimState {
  hands: Card[][];
  plays: Play[];
  leader: number;
  spadesBroken: boolean;
  won: number[]; // rounds won per seat, including before simulation
  played: Card[];
  rounds: Play[][];
}

const simCtx = (p: AiPlayer, ctx: AiContext, sim: SimState, seat: number): AiContext => {
  const partnerSeat = (seat + 2) % 4;
  const ds = ctx.dealState!;
  const solo = !!ds.solo;
  const myTeam = teamOfSeat(seat) === teamOfSeat(ctx.mySeat);
  const teamPromise = solo ? Math.max(0, ds.promises?.[seat] ?? 0) : myTeam ? ds.teamPromise : ds.enemyPromise;
  const enemyPromise = myTeam ? ds.enemyPromise : ds.teamPromise;
  const teamWon = solo ? ((ds.promises?.[seat] ?? 1) === 0 ? 0 : sim.won[seat]) : sim.won[seat] + sim.won[partnerSeat];
  const enemyWon = sim.won[(seat + 1) % 4] + sim.won[(seat + 3) % 4];
  const otherNeeds = [0, 1, 2, 3]
    .filter((x) => x !== seat)
    .map((x) => Math.max(0, Math.max(0, ds.promises?.[x] ?? 0) - ((ds.promises?.[x] ?? 1) === 0 ? 0 : sim.won[x])))
    .filter((n) => n > 0);
  const zeroClean = (s: number) => (ds.promises?.[s] ?? 1) === 0 && sim.won[s] === 0;
  return {
    hand: sim.hands[seat],
    ledSuit: sim.plays.length ? sim.plays[0].card.suit : null,
    plays: sim.plays,
    spadesBroken: sim.spadesBroken,
    leadAnytime: ctx.leadAnytime,
    extrasMode: ctx.extrasMode,
    mySeat: seat,
    partnerSeat,
    currentWinnerSeat: sim.plays.length ? roundWinner(sim.plays) : null,
    goingZero: zeroClean(seat),
    solo,
    teamMadePromise: teamPromise > 0 && teamWon >= teamPromise,
    teamNeeds: Math.max(0, teamPromise - teamWon),
    enemyNeeds: solo ? (otherNeeds.length ? Math.min(...otherNeeds) : 0) : Math.max(0, enemyPromise - enemyWon),
    enemyMadePromise: solo
      ? [0, 1, 2, 3].some((x) => x !== seat && (ds.promises?.[x] ?? 0) > 0 && sim.won[x] >= (ds.promises?.[x] ?? 0))
      : enemyWon >= enemyPromise,
    roundsLeft: sim.hands[seat].length,
    played: sim.played,
    rounds: sim.rounds,
    partnerGoingZero: solo ? false : zeroClean(partnerSeat),
    zeroTargets: (solo ? [0, 1, 2, 3].filter((x) => x !== seat) : [(seat + 1) % 4, (seat + 3) % 4]).filter(zeroClean),
    chemistryLevel: 0,
    // No deepThink inside the simulation: heuristic brains play it out.
  };
};

/** Play a sampled layout to the end of the deal; return my team's value. */
const simulateLayout = (p: AiPlayer, ctx: AiContext, hands: Card[][], firstCard: Card): number => {
  const ds = ctx.dealState!;
  const sim: SimState = {
    hands: hands.map((h) => [...h]),
    plays: [...ctx.plays],
    leader: ctx.plays.length ? ctx.plays[0].seat : ctx.mySeat,
    spadesBroken: ctx.spadesBroken,
    won: [...(ds.wonRounds ?? [0, 0, 0, 0])],
    played: [...(ctx.played ?? [])],
    rounds: [...(ctx.rounds ?? [])],
  };
  const brains: AiPlayer[] = [0, 1, 2, 3].map((seat) =>
    ds.solo
      ? seat === ctx.mySeat
        ? p
        : { traits: BALANCED, skill: p.skill }
      : teamOfSeat(seat) === teamOfSeat(ctx.mySeat)
        ? seat === ctx.mySeat
          ? p
          : { traits: BALANCED, skill: 'normal' as Skill }
        : { traits: BALANCED, skill: p.skill },
  );
  let turn = ctx.mySeat;
  let forced: Card | null = firstCard;
  let guard = 0;
  while (guard++ < 60) {
    if (sim.plays.length === 4) {
      const winner = roundWinner(sim.plays);
      sim.won[winner] += 1;
      sim.played.push(...sim.plays.map((x) => x.card));
      sim.rounds.push(sim.plays);
      sim.plays = [];
      sim.leader = winner;
      turn = winner;
      if (sim.hands.every((h) => h.length === 0)) break;
      continue;
    }
    if (sim.hands[turn].length === 0 && sim.plays.length === 0) break;
    const card =
      forced ??
      chooseCard(brains[turn], simCtx(brains[turn], ctx, sim, turn), MEDIAN).card;
    forced = null;
    sim.hands[turn] = sim.hands[turn].filter((c) => !same(c, card));
    if (card.suit === 'S') sim.spadesBroken = true;
    sim.plays.push({ seat: turn, card });
    turn = (turn + 1) % 4;
  }
  const partnerSeat = (ctx.mySeat + 2) % 4;
  const e1 = (ctx.mySeat + 1) % 4;
  const e2 = (ctx.mySeat + 3) % 4;
  const zeroValue = (seat: number) =>
    (ds.promises?.[seat] ?? 1) === 0 ? (sim.won[seat] === 0 ? 100 : -100) : 0;
  if (ds.solo) {
    // Solo value: my deal points minus the best other seat's. Placement
    // is what counts, so the leader across the table is the one to beat,
    // not the average of three.
    const seatValue = (seat: number) =>
      dealValue(Math.max(0, ds.promises?.[seat] ?? 0), (ds.promises?.[seat] ?? 1) === 0 ? 0 : sim.won[seat]) + zeroValue(seat);
    const bestOther = Math.max(...[0, 1, 2, 3].filter((x) => x !== ctx.mySeat).map(seatValue));
    return seatValue(ctx.mySeat) - bestOther;
  }
  return (
    dealValue(ds.teamPromise, sim.won[ctx.mySeat] + sim.won[partnerSeat]) +
    zeroValue(ctx.mySeat) +
    zeroValue(partnerSeat) -
    dealValue(ds.enemyPromise, sim.won[e1] + sim.won[e2]) -
    zeroValue(e1) -
    zeroValue(e2)
  );
};

/** Sample one layout of the unseen cards into the other seats' hands. */
export const sampleLayout = (ctx: AiContext, rand: Rand): Card[][] | null => {
  const seen = new Set<string>();
  for (const c of [...ctx.hand, ...(ctx.played ?? []), ...ctx.plays.map((x) => x.card)])
    seen.add(`${c.suit}${c.rank}`);
  const unseenCards = newDeck().filter((c) => !seen.has(`${c.suit}${c.rank}`));
  const playedThisRound = new Set(ctx.plays.map((x) => x.seat));
  const sizes = [0, 1, 2, 3].map((seat) =>
    seat === ctx.mySeat ? ctx.hand.length : ctx.roundsLeft - (playedThisRound.has(seat) ? 1 : 0),
  );
  if (unseenCards.length !== sizes.reduce((a, b) => a + b, 0) - ctx.hand.length) return null;
  const voids = knownVoids(ctx.rounds ?? []);
  if (ctx.plays.length) {
    const led = ctx.plays[0].card.suit;
    for (const x of ctx.plays) if (x.card.suit !== led) voids[x.seat].add(led);
  }
  for (let attempt = 0; attempt < 40; attempt++) {
    const pool = [...unseenCards];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const hands: Card[][] = [[], [], [], []];
    hands[ctx.mySeat] = [...ctx.hand];
    let ok = true;
    // Most-constrained seats first: fewest suits they can still hold.
    const seats = [0, 1, 2, 3]
      .filter((s) => s !== ctx.mySeat)
      .sort((a, b) => voids[b].size - voids[a].size);
    for (const seat of seats) {
      const allowed = pool.filter((c) => !voids[seat].has(c.suit));
      if (allowed.length < sizes[seat]) { ok = false; break; }
      const take = allowed.slice(0, sizes[seat]);
      hands[seat] = take;
      for (const c of take) pool.splice(pool.indexOf(c), 1);
    }
    if (ok && pool.length === 0) return hands;
  }
  return null;
};

/** Monte Carlo pick among legal cards; null when sampling is impossible. */
const monteCarloCard = (p: AiPlayer, ctx: AiContext, legal: Card[], heuristic: Card): Card | null => {
  const samples = ctx.deepThink ?? 0;
  if (!samples || legal.length < 2 || !ctx.dealState) return null;
  // Deterministic stream from the visible state: same table, same think.
  let hash = 2166136261;
  const mix = (n: number) => { hash = Math.imul(hash ^ n, 16777619); };
  for (const c of [...ctx.hand, ...(ctx.played ?? [])]) mix(c.rank * 4 + 'SHDC'.indexOf(c.suit));
  mix(ctx.mySeat * 31 + ctx.roundsLeft);
  const rand = makeRand(hash >>> 0);
  const totals = new Map<string, number>();
  let used = 0;
  for (let i = 0; i < samples; i++) {
    const layout = sampleLayout(ctx, rand);
    if (!layout) continue;
    used++;
    for (const card of legal) {
      const key = `${card.suit}${card.rank}`;
      // Small tie-break toward the heuristic pick: personality still shows
      // when the simulation sees no real difference.
      const bonus = same(card, heuristic) ? 0.5 : 0;
      totals.set(key, (totals.get(key) ?? 0) + simulateLayout(p, ctx, layout, card) + bonus);
    }
  }
  if (!used) return null;
  let best = heuristic;
  let bestAvg = -Infinity;
  let heuristicAvg = -Infinity;
  for (const card of legal) {
    const avg = (totals.get(`${card.suit}${card.rank}`) ?? 0) / used;
    if (same(card, heuristic)) heuristicAvg = avg;
    if (avg > bestAvg) { bestAvg = avg; best = card; }
  }
  // Only override the heuristic line when simulation sees a clear gain.
  // Measured: overriding on any edge made Hard/Expert far too strong
  // (player wins fell to ~15%); a clear-gain gate keeps opponents sharp
  // in the spots that matter without playing the endgame perfectly.
  return bestAvg - heuristicAvg >= (p.skill === 'expert' ? 5 : 8) ? best : heuristic;
};

export const chooseCard = (who: AiPlayer | string, ctx: AiContext, randIn: Rand = MEDIAN): AiChoice => {
  const p = resolve(who);
  // Expert seats play the same strong line every time: no coin-flip
  // mistakes. The median stream makes every trait chance resolve the
  // same way, so Expert is deterministic.
  const rand: Rand = p.skill === 'expert' ? MEDIAN : randIn;
  const legal = legalCards(ctx.hand, ctx.ledSuit, ctx.spadesBroken, ctx.leadAnytime ?? false);
  const leading = ctx.ledSuit === null || ctx.plays.length === 0;
  let card: Card;
  if (p.skill === 'easy' && !ctx.goingZero && chance(0.25, rand)) {
    // Easy: a quarter of plays are a careless pick.
    card = legal[Math.floor(rand() * legal.length) % legal.length];
  } else if (leading) {
    card = ctx.goingZero ? lowest(legal) : chooseLead(p, ctx, legal, rand);
  } else {
    card = chooseFollow(p, ctx, legal, rand);
  }
  if (ctx.deepThink && p.skill !== 'easy' && p.skill !== 'normal') {
    card = monteCarloCard(p, ctx, legal, card) ?? card;
  }
  const ledLow = ctx.hand.every((c) => c.rank >= card.rank);
  const stole =
    ctx.currentWinnerSeat === ctx.partnerSeat &&
    ctx.plays.length > 0 &&
    roundWinner([...ctx.plays, { seat: ctx.mySeat, card }]) === ctx.mySeat;
  return { card, ledLow, stole };
};

/** Human hint for the promise picker: a plain count of likely winners. */
export const likelyWinnersHint = (hand: Card[]): number => suggestedPromise(hand);
