// Table-talk detection — which big moment just happened, and who yells
// about it. Pure functions over the plays on the table so the triggers can
// be unit-tested without the UI. The words live in constants/tableTalk.ts;
// game.tsx owns showing, timing, and the one-yell-per-round cap.

import { PARTNER_ACCENT } from '../constants/partners';
import { chemistryLines, talkLines, type TalkTrigger } from '../constants/tableTalk';
import { roundWinner, type Play } from './cards';
import { LEFT, PARTNER, RIGHT, YOU, type DealResult, type GameState } from './game';
import { detectRoundEvents } from './roundEvents';

export interface TalkEvent {
  /** Seat doing the talking (never YOU — your partner speaks for your side). */
  seat: number;
  trigger: TalkTrigger;
  /** Bigger moments win when two triggers fire in the same round. */
  priority: number;
  /** 0-based round within the deal. */
  roundIndex: number;
}

export const talkRoundKey = (dealNumber: number, roundIndex: number): string => `${dealNumber}:${roundIndex}`;

/** One yell per round — unless a bigger moment replaces it (a busted zero
 *  outranks the danger yell that came before it in the same round). */
export const shouldShowTalk = (
  shown: { roundKey: string; priority: number } | null,
  candidate: TalkEvent,
  roundKey: string,
): boolean => !shown || shown.roundKey !== roundKey || candidate.priority > shown.priority;

const best = (candidates: TalkEvent[]): TalkEvent | null =>
  candidates.length === 0 ? null : candidates.reduce((a, b) => (b.priority > a.priority ? b : a));

export interface CompletedRoundContext {
  /** The four plays of the finished round, in play order. */
  plays: Play[];
  promises: (number | null)[];
  /** Hard/Expert: opponent seats stay quiet. Their yells ("uh oh, my
   *  zero") hand the player hints the difficulty is meant to withhold.
   *  Your partner still talks; the deal-sheet quotes are unaffected. */
  quietOpponents?: boolean;
  /** Solo table: the across seat is an opponent, not a partner, and says
   *  nothing. Partner-mapped yells (your zero, steal, save) die with it. */
  solo?: boolean;
  /** Seats that promised zero blind this deal (house rule). */
  blindZeros?: boolean[];
  /** Rounds won per seat AFTER this round. */
  wonRounds: number[];
  roundIndex: number;
}

/** The yell for a finished round — big events only. Routine rounds stay
 *  quiet: no first-spade chatter, no streak counts, no thank-yous. A yell
 *  means something actually happened: a save, a steal, a cut ace, the Ace
 *  of spades, or a zero saved or busted. */
export const analyzeCompletedRound = (ctx: CompletedRoundContext): TalkEvent | null => {
  const { plays, promises, wonRounds, roundIndex } = ctx;
  const blind = ctx.blindZeros ?? [];
  const out: TalkEvent[] = [];
  const add = (seat: number, trigger: TalkTrigger, priority: number) => {
    if (ctx.quietOpponents && (seat === LEFT || seat === RIGHT)) return;
    if (ctx.solo && seat === PARTNER) return;
    out.push({ seat, trigger, priority, roundIndex });
  };
  // The moments themselves live in roundEvents (shared with the chemistry
  // stats); here each one becomes a yell with its priority. A blind zero
  // (house rule) yells its own louder flavor of the zero moments.
  for (const e of detectRoundEvents(plays, promises, wonRounds)) {
    switch (e.kind) {
      case 'zeroBusted':
        if (blind[e.seat]) add(e.seat === YOU ? PARTNER : e.seat, e.seat === YOU ? 'blindZeroBustedYou' : 'blindZeroBusted', 102);
        else add(e.seat === YOU ? PARTNER : e.seat, e.seat === YOU ? 'zeroBustedYou' : 'zeroBusted', 100);
        break;
      case 'zeroSaved': {
        const z = e.zeroSeat ?? e.seat;
        if (blind[z]) add(z === YOU ? PARTNER : z, z === YOU ? 'blindZeroSavedYou' : 'blindZeroSaved', 92);
        else add(z === YOU ? PARTNER : z, z === YOU ? 'zeroSavedYou' : 'zeroSaved', 90);
        break;
      }
      case 'steal':
        add(PARTNER, 'steal', 80);
        break;
      case 'stealYou':
        add(PARTNER, 'stealYou', 75);
        break;
      case 'save':
        add(PARTNER, 'save', 70);
        break;
      case 'cutAce': {
        // The cutter celebrates ('cutAce'); the ace's owner protests.
        // Who yells:
        // - you cut: the owner (an opponent) protests at you ('cutAceYou');
        // - partner cuts: partner celebrates;
        // - opponent cuts partner's ace: partner protests at the cutter
        //   ('cutAcePartner' — never "you cut my ace"), and it outranks
        //   the cutter's celebration;
        // - opponent cuts your ace: the cutter celebrates.
        const cutter = e.seat;
        const victim = e.victimSeat;
        if (cutter === YOU && victim !== undefined) add(victim, 'cutAceYou', 72);
        else if (cutter === PARTNER) add(PARTNER, 'cutAce', 72);
        else if (victim === PARTNER) add(PARTNER, 'cutAcePartner', 73);
        else add(cutter, 'cutAce', 72);
        break;
      }
      case 'aceSpades':
        add(e.seat === YOU ? PARTNER : e.seat, e.seat === YOU ? 'aceSpadesYou' : 'aceSpades', 50);
        break;
    }
  }
  return best(out);
};

export interface LivePlaysContext {
  /** Cards on the table right now (1–3; the round is still going). */
  plays: Play[];
  promises: (number | null)[];
  /** Hard/Expert: opponent seats stay quiet (see CompletedRoundContext).
   *  The mid-round zero-danger yell is the actionable hint this removes. */
  quietOpponents?: boolean;
  /** Solo table: across seat says nothing (see CompletedRoundContext). */
  solo?: boolean;
  /** Seats that promised zero blind this deal (house rule). */
  blindZeros?: boolean[];
  wonRounds: number[];
  roundIndex: number;
}

/** The one mid-round yell: a go-zero player is winning the round. */
export const analyzeLivePlays = (ctx: LivePlaysContext): TalkEvent | null => {
  const { plays, promises, wonRounds, roundIndex } = ctx;
  if (plays.length === 0 || plays.length >= 4) return null;
  const out: TalkEvent[] = [];
  const winning = roundWinner(plays);
  if (ctx.quietOpponents && (winning === LEFT || winning === RIGHT)) return null;
  // Solo: across seat quiet, and your own zero danger is not theirs to call.
  if (ctx.solo && (winning === PARTNER || winning === YOU)) return null;
  if (promises[winning] === 0 && wonRounds[winning] === 0) {
    const isBlind = ctx.blindZeros?.[winning] === true;
    out.push({
      seat: winning === YOU ? PARTNER : winning,
      trigger: isBlind
        ? winning === YOU
          ? 'blindZeroDangerYou'
          : 'blindZeroDanger'
        : winning === YOU
          ? 'zeroDangerYou'
          : 'zeroDanger',
      priority: isBlind ? 87 : 85,
      roundIndex,
    });
  }
  return best(out);
};

export interface DealTalk {
  partnerTrigger: TalkTrigger;
  oppTrigger: TalkTrigger;
  oppSeat: number;
}

/** The two quote lines for the deal-score sheet. */
export const dealTalk = (deal: DealResult, wonRounds: number[]): DealTalk => {
  const partnerBlind = deal.blindZeros?.[PARTNER] === true;
  const partnerTrigger: TalkTrigger =
    deal.partnerPromise === 0
      ? deal.partnerWon === 0
        ? partnerBlind
          ? 'blindZeroMade'
          : 'zeroMade'
        : partnerBlind
          ? 'blindZeroBusted'
          : 'zeroBusted'
      : deal.usWon >= deal.usPromise
        ? 'dealMade'
        : deal.usPromise - deal.usWon === 1
          ? 'dealMissedClose'
          : 'dealMissed';
  return {
    partnerTrigger,
    oppTrigger: deal.themWon >= deal.themPromise ? 'oppDealMade' : 'oppDealMissed',
    oppSeat: wonRounds[LEFT] >= wonRounds[RIGHT] ? LEFT : RIGHT,
  };
};

/** Face to wear while yelling (null = keep the mood the game already chose). */
export const talkMood = (trigger: TalkTrigger): 'happy' | 'wince' | null => {
  switch (trigger) {
    case 'save':
    case 'cutAce':
    case 'aceSpades':
    case 'aceSpadesYou':
    case 'zeroSaved':
    case 'zeroSavedYou':
    case 'blindZeroSaved':
    case 'blindZeroSavedYou':
    case 'blindZeroMade':
    case 'dealMade':
    case 'zeroMade':
    case 'oppDealMade':
    case 'caughtYou':
    case 'redraw':
      return 'happy';
    case 'steal':
    case 'stealYou':
    case 'cutAceYou':
    case 'cutAcePartner':
    case 'zeroDanger':
    case 'zeroDangerYou':
    case 'zeroBusted':
    case 'zeroBustedYou':
    case 'blindZeroDanger':
    case 'blindZeroDangerYou':
    case 'blindZeroBusted':
    case 'blindZeroBustedYou':
    case 'dealMissedClose':
    case 'dealMissed':
    case 'oppDealMissed':
    case 'caughtYell':
      return 'wince';
    default:
      return null;
  }
};

export const castIdForSeat = (state: GameState, seat: number): string =>
  seat === PARTNER ? state.partnerId : seat === LEFT ? state.opponents[0] : state.opponents[1];

/** Bubble accent colour for a seat's speaker (neighbours use the default). */
export const accentForSeat = (state: GameState, seat: number): string | undefined =>
  PARTNER_ACCENT[castIdForSeat(state, seat)];

/** Lines for a seat: at Getting Along or better, your partner's pool grows
 *  personal lines that nod to your history together. */
const linesFor = (state: GameState, seat: number, trigger: TalkTrigger): string[] => {
  const id = castIdForSeat(state, seat);
  const base = talkLines(id, trigger);
  if (seat !== PARTNER || state.chemistryLevel < 1) return base;
  return [...base, ...chemistryLines(id, trigger)];
};

/** The exact words for an event, picked steadily from the game's seed so a
 *  replayed deal yells the same lines. */
export const lineForTalk = (state: GameState, event: TalkEvent): string => {
  const lines = linesFor(state, event.seat, event.trigger);
  const pick = Math.abs(state.seed + state.dealNumber * 131 + event.roundIndex * 17 + event.seat * 7 + event.trigger.length * 3);
  return lines[pick % lines.length];
};

/** Words for a deal-score quote (partner or opponent seat). */
export const lineForDealTalk = (state: GameState, seat: number, trigger: TalkTrigger): string => {
  const lines = linesFor(state, seat, trigger);
  const pick = Math.abs(state.seed + state.dealNumber * 131 + seat * 7 + trigger.length * 3);
  return lines[pick % lines.length];
};
