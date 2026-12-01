// Table-talk detection — which big moment just happened, and who yells
// about it. Pure functions over the plays on the table so the triggers can
// be unit-tested without the UI. The words live in constants/tableTalk.ts;
// game.tsx owns showing, timing, and the one-yell-per-round cap.

import { PARTNER_ACCENT } from '../constants/partners';
import { talkLines, type TalkTrigger } from '../constants/tableTalk';
import { roundWinner, type Play } from './cards';
import { LEFT, PARTNER, RIGHT, TEAM_OF, YOU, type DealResult, type GameState } from './game';

export interface TalkEvent {
  /** Seat doing the talking (never YOU — your partner speaks for your side). */
  seat: number;
  trigger: TalkTrigger;
  /** Bigger moments win when two triggers fire in the same round. */
  priority: number;
  /** 0-based round within the deal (-1 = promise phase). */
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

const partnerOf = (seat: number): number => (seat + 2) % 4;

/** Who was winning the round just before plays[idx] landed (null if first). */
const winnerBefore = (plays: Play[], idx: number): number | null =>
  idx <= 0 ? null : roundWinner(plays.slice(0, idx));

const best = (candidates: TalkEvent[]): TalkEvent | null =>
  candidates.length === 0 ? null : candidates.reduce((a, b) => (b.priority > a.priority ? b : a));

export interface CompletedRoundContext {
  /** The four plays of the finished round, in play order. */
  plays: Play[];
  promises: (number | null)[];
  /** Rounds won per seat AFTER this round. */
  wonRounds: number[];
  /** Was a spade already played before this round? */
  prevSpadesBroken: boolean;
  /** Winner of every finished round this deal, including this one. */
  roundWinners: number[];
  roundIndex: number;
}

/** The yell for a finished round, if the round had a big moment. */
export const analyzeCompletedRound = (ctx: CompletedRoundContext): TalkEvent | null => {
  const { plays, promises, wonRounds, prevSpadesBroken, roundWinners, roundIndex } = ctx;
  if (plays.length !== 4) return null;
  const winner = roundWinner(plays);
  const winnerIdx = plays.findIndex((p) => p.seat === winner);
  const before = winnerBefore(plays, winnerIdx);
  const beforePlay = before === null ? null : (plays.find((p) => p.seat === before) ?? null);
  const out: TalkEvent[] = [];
  const add = (seat: number, trigger: TalkTrigger, priority: number) => out.push({ seat, trigger, priority, roundIndex });

  // A go-zero player won a round: the zero is busted (only the first one yells).
  if (promises[winner] === 0 && wonRounds[winner] === 1) {
    add(winner === YOU ? PARTNER : winner, winner === YOU ? 'zeroBustedYou' : 'zeroBusted', 100);
  }
  // A go-zero player was winning, and their partner topped the round: saved.
  for (const z of [YOU, LEFT, PARTNER, RIGHT]) {
    if (promises[z] === 0 && wonRounds[z] === 0 && winner === partnerOf(z) && before === z) {
      add(z === YOU ? PARTNER : z, z === YOU ? 'zeroSavedYou' : 'zeroSaved', 90);
    }
  }
  // Your partner took a round you already had covered.
  if (winner === PARTNER && before === YOU) add(PARTNER, 'steal', 80);
  // You took a round your partner had covered.
  if (winner === YOU && before === PARTNER) add(PARTNER, 'stealYou', 75);
  // Your partner topped a round the other side was winning. Only a real
  // save yells: the other side was winning with a Queen or better, or the
  // save came from cutting with a spade. Topping a 7 with an Ace is just
  // playing cards, and yelling it every time would drown the big moments.
  const bigSave = beforePlay !== null && (beforePlay.card.rank >= 12 || plays[winnerIdx].card.suit === 'S');
  if (winner === PARTNER && before !== null && TEAM_OF[before] === 'them' && bigSave) add(PARTNER, 'save', 70);
  // You topped a round the other side was winning, after your partner played.
  if (
    winner === YOU &&
    before !== null &&
    TEAM_OF[before] === 'them' &&
    bigSave &&
    plays.slice(0, winnerIdx).some((p) => p.seat === PARTNER)
  ) {
    add(PARTNER, 'thankSave', 65);
  }
  // A spade cut the other side's ace.
  if (
    plays[winnerIdx].card.suit === 'S' &&
    before !== null &&
    TEAM_OF[before] !== TEAM_OF[winner] &&
    beforePlay !== null &&
    beforePlay.card.rank === 14 &&
    beforePlay.card.suit !== 'S'
  ) {
    add(winner === YOU ? PARTNER : winner, winner === YOU ? 'cutAceYou' : 'cutAce', 60);
  }
  // The first spade of the deal landed in this round.
  if (!prevSpadesBroken) {
    const first = plays.find((p) => p.card.suit === 'S');
    if (first) add(first.seat === YOU ? PARTNER : first.seat, first.seat === YOU ? 'firstSpadeYou' : 'firstSpade', 55);
  }
  // The Ace of spades hit the table.
  const ace = plays.find((p) => p.card.suit === 'S' && p.card.rank === 14);
  if (ace) add(ace.seat === YOU ? PARTNER : ace.seat, ace.seat === YOU ? 'aceSpadesYou' : 'aceSpades', 50);
  // Three rounds in a row for one side (yells on the third, not the fourth).
  if (roundWinners.length >= 3) {
    const team = TEAM_OF[winner];
    const last3 = roundWinners.slice(-3);
    const streakIsThree =
      last3.every((s) => TEAM_OF[s] === team) &&
      (roundWinners.length === 3 || TEAM_OF[roundWinners[roundWinners.length - 4]] !== team);
    if (streakIsThree) {
      add(winner === YOU ? PARTNER : winner, team === 'us' ? 'streak' : 'streakThem', 40);
    }
  }
  return best(out);
};

export interface LivePlaysContext {
  /** Cards on the table right now (1–3; the round is still going). */
  plays: Play[];
  promises: (number | null)[];
  wonRounds: number[];
  prevSpadesBroken: boolean;
  spadesBroken: boolean;
  roundIndex: number;
}

/** Mid-round yells: the first spade slamming down, a zero in danger. */
export const analyzeLivePlays = (ctx: LivePlaysContext): TalkEvent | null => {
  const { plays, promises, wonRounds, prevSpadesBroken, spadesBroken, roundIndex } = ctx;
  if (plays.length === 0 || plays.length >= 4) return null;
  const out: TalkEvent[] = [];
  if (!prevSpadesBroken && spadesBroken) {
    const first = plays.find((p) => p.card.suit === 'S');
    if (first) {
      out.push({
        seat: first.seat === YOU ? PARTNER : first.seat,
        trigger: first.seat === YOU ? 'firstSpadeYou' : 'firstSpade',
        priority: 55,
        roundIndex,
      });
    }
  }
  const winning = roundWinner(plays);
  if (promises[winning] === 0 && wonRounds[winning] === 0) {
    out.push({
      seat: winning === YOU ? PARTNER : winning,
      trigger: winning === YOU ? 'zeroDangerYou' : 'zeroDanger',
      priority: 85,
      roundIndex,
    });
  }
  return best(out);
};

/** Your partner's opening yell for a deal. Below Rank 5 the partner's
 *  promise is hidden from the player (seePartnerPromise), so the yell
 *  stays in character without giving it away — no number, no zero, no
 *  "big promise". The match-point yell reveals nothing and always plays. */
export const promiseTalk = (state: GameState): TalkEvent => {
  const close = state.dealNumber > 1 && Math.max(state.scores.us, state.scores.them) >= state.target - 30;
  const promise = state.promises[PARTNER] ?? 0;
  const trigger: TalkTrigger = close
    ? 'matchPoint'
    : !state.seePartnerPromise
      ? 'promiseHidden'
      : promise === 0
        ? 'promiseZero'
        : promise >= 5
          ? 'promiseBig'
          : 'promise';
  return { seat: PARTNER, trigger, priority: 30, roundIndex: -1 };
};

export interface DealTalk {
  partnerTrigger: TalkTrigger;
  oppTrigger: TalkTrigger;
  oppSeat: number;
}

/** The two quote lines for the deal-score sheet. */
export const dealTalk = (deal: DealResult, wonRounds: number[]): DealTalk => {
  const partnerTrigger: TalkTrigger =
    deal.partnerPromise === 0
      ? deal.partnerWon === 0
        ? 'zeroMade'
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
    case 'thankSave':
    case 'cutAce':
    case 'cutAceYou':
    case 'aceSpades':
    case 'aceSpadesYou':
    case 'zeroSaved':
    case 'zeroSavedYou':
    case 'streak':
    case 'streakThem':
    case 'dealMade':
    case 'zeroMade':
    case 'oppDealMade':
    case 'firstSpade':
    case 'firstSpadeYou':
    case 'promiseBig':
    case 'promiseZero':
      return 'happy';
    case 'steal':
    case 'stealYou':
    case 'zeroDanger':
    case 'zeroDangerYou':
    case 'zeroBusted':
    case 'zeroBustedYou':
    case 'dealMissedClose':
    case 'dealMissed':
    case 'oppDealMissed':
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

/** The exact words for an event, picked steadily from the game's seed so a
 *  replayed deal yells the same lines. */
export const lineForTalk = (state: GameState, event: TalkEvent): string => {
  const lines = talkLines(castIdForSeat(state, event.seat), event.trigger);
  const pick = Math.abs(state.seed + state.dealNumber * 131 + event.roundIndex * 17 + event.seat * 7 + event.trigger.length * 3);
  return lines[pick % lines.length];
};

/** Words for a deal-score quote (partner or opponent seat). */
export const lineForDealTalk = (state: GameState, seat: number, trigger: TalkTrigger): string => {
  const lines = talkLines(castIdForSeat(state, seat), trigger);
  const pick = Math.abs(state.seed + state.dealNumber * 131 + seat * 7 + trigger.length * 3);
  return lines[pick % lines.length];
};
