// Milo the coach — pure helpers behind the interactive tutorial.
// He suggests a card every round and explains why in plain words,
// teaching each term (promise, round, follow suit, spades beat
// everything, extra, go zero) the first time it matters.
import { chooseCard, makeRand, type AiPlayer } from './ai';
import { rankLabel, roundWinner, SUIT_NAME, type Card } from './cards';
import {
  LEFT,
  PARTNER,
  RIGHT,
  YOU,
  isGoZero,
  legalForTurn,
  teamPromise,
  teamWon,
  type GameState,
} from './game';
import { detectRoundEvents } from './roundEvents';

export type CoachTerm = 'promise' | 'round' | 'followSuit' | 'spades' | 'extra' | 'goZero' | 'partner';

export const TERM_TEXT: Record<CoachTerm, string> = {
  promise: 'promise = rounds you say you’ll win',
  round: 'round = one card from everyone',
  followSuit: 'follow suit = play the suit that was led',
  spades: 'spades beat everything',
  extra: 'extra = a round over your promise (+1)',
  goZero: 'go zero = win no rounds (+100 / −100)',
  partner: 'your partner sits across from you',
};

/** "Queen of hearts", "Ace of spades", "9 of clubs". */
export const cardName = (c: Card): string => {
  const r = rankLabel(c.rank);
  const rank = r === 'A' ? 'Ace' : r === 'K' ? 'King' : r === 'Q' ? 'Queen' : r === 'J' ? 'Jack' : r;
  return `${rank} of ${SUIT_NAME[c.suit]}`;
};

const has = (hand: Card[], suit: Card['suit'], rank: number) => hand.some((c) => c.suit === suit && c.rank === rank);

/** Rough count of likely round-winners, the way Milo counts them. */
export const countWinners = (hand: Card[]): { score: number; sure: Card[] } => {
  let score = 0;
  const sure: Card[] = [];
  for (const c of hand) {
    if (c.rank === 14) {
      score += 1;
      sure.push(c);
    } else if (c.rank === 13) {
      score += has(hand, c.suit, 14) ? 1 : 0.5;
      if (has(hand, c.suit, 14)) sure.push(c);
    } else if (c.rank === 12) {
      score += 0.5;
    }
  }
  return { score, sure };
};

/** The promise Milo suggests for a hand (never zero in the tutorial). */
export const suggestedPromise = (hand: Card[]): number =>
  Math.max(1, Math.min(7, Math.round(countWinners(hand).score)));

/** Milo talks you through the promise. */
export const coachPromiseLine = (hand: Card[]): { suggested: number; line: string } => {
  const { sure } = countWinners(hand);
  const suggested = suggestedPromise(hand);
  const names = sure.map(cardName);
  const counted =
    names.length > 0
      ? `Count your likely winners: ${names.join(', ')}${names.length > 1 ? ' — those usually take a round each' : ''}.`
      : 'No Aces or Kings to count on — promise small.';
  return {
    suggested,
    line: `${counted} I’d promise ${suggested}.`,
  };
};

/** Milo reacts to the promise you picked (any pick is accepted). */
export const coachPromiseReaction = (picked: number, suggested: number): string => {
  if (picked === 0) {
    return 'Going zero! Win no rounds at all and it’s +100 — win even one and it’s −100. With Aces in your hand that’s brave. I’ll cover you when I can.';
  }
  if (picked === suggested) return `${picked} — just what I’d have said. Let’s make it together.`;
  if (picked < suggested) return `${picked} is careful. This hand could do ${suggested}, but a promise kept beats a promise stretched.`;
  return `${picked}? Bold! Fine — I’ll do my best to cover the difference.`;
};

export interface CoachHint {
  card: Card;
  line: string;
  /** Term to teach with this hint, if it's new. */
  term: CoachTerm | null;
}

const cleanZero = (g: GameState, seat: number) => isGoZero(g, seat) && g.wonRounds[seat] === 0;

/** The partner's suggested card for your turn, and why. The tutorial uses
 *  Milo with balanced play; Easy games pass the actual partner so the
 *  suggestion plays like them. */
export const coachHint = (
  g: GameState,
  taught: ReadonlySet<CoachTerm>,
  opts: { player?: AiPlayer; partnerName?: string } = {},
): CoachHint | null => {
  if (g.phase !== 'play' || g.turnSeat !== YOU) return null;
  const legal = legalForTurn(g);
  if (legal.length === 0) return null;
  const partnerName = opts.partnerName ?? 'Milo';
  const ledSuit = g.currentPlays.length > 0 ? g.currentPlays[0].card.suit : null;
  const currentWinnerSeat = g.currentPlays.length > 0 ? roundWinner(g.currentPlays) : null;
  const rand = makeRand(g.seed + g.dealNumber * 1009 + g.playedCards.length * 31 + YOU * 7);
  const choice = chooseCard(
    opts.player ?? 'balanced',
    {
      hand: g.hands[YOU],
      ledSuit,
      plays: g.currentPlays,
      spadesBroken: g.spadesBroken,
      mySeat: YOU,
      partnerSeat: PARTNER,
      currentWinnerSeat,
      goingZero: isGoZero(g, YOU),
      teamMadePromise: teamWon(g, 'us') >= teamPromise(g, 'us'),
      roundsLeft: g.hands[YOU].length,
      played: g.playedCards,
      rounds: g.rounds,
      partnerGoingZero: cleanZero(g, PARTNER),
      zeroTargets: [LEFT, RIGHT].filter((s) => cleanZero(g, s)),
    },
    rand,
  );
  const card = legal.some((c) => c.suit === choice.card.suit && c.rank === choice.card.rank) ? choice.card : legal[0];
  const name = cardName(card);
  const teach = (t: CoachTerm): CoachTerm | null => (taught.has(t) ? null : t);
  const winsRound = roundWinner([...g.currentPlays, { seat: YOU, card }]) === YOU;

  // Leading the round.
  if (ledSuit === null) {
    if (isGoZero(g, YOU)) {
      return { card, line: `Your lead, and you’re going zero — start low with the ${name} and hope someone tops it.`, term: teach('goZero') };
    }
    if (!g.spadesBroken && g.hands[YOU].some((c) => c.suit === 'S')) {
      return {
        card,
        line: `Your lead. No spade has been played yet, so spades can’t start a round. Lead a strong suit — the ${name}.`,
        term: teach('spades'),
      };
    }
    return {
      card,
      line: card.rank === 14 ? `Your lead — the ${name} can’t be beaten in its suit. Play it.` : `Your lead. Start with the ${name} and give ${partnerName} a chance to help.`,
      term: teach('round'),
    };
  }

  const suitName = SUIT_NAME[ledSuit];
  // Milo is winning this round.
  if (currentWinnerSeat === PARTNER) {
    if (cleanZero(g, PARTNER)) {
      return {
        card,
        line: `${partnerName} promised zero and is winning this round — top it with the ${name} to save that zero.`,
        term: teach('goZero'),
      };
    }
    return {
      card,
      line: `${partnerName}’s winning this round — play low and let ${partnerName} have it. The ${name} will do.`,
      term: teach('partner'),
    };
  }
  // You are going zero.
  if (isGoZero(g, YOU)) {
    return {
      card,
      line: winsRound
        ? `Careful — the ${name} might take this round, and one round busts a go-zero. Play it only if you must.`
        : `You’re going zero — the ${name} loses quietly. Perfect.`,
      term: teach('goZero'),
    };
  }
  // Following suit.
  if (g.hands[YOU].some((c) => c.suit === ledSuit)) {
    return {
      card,
      line: winsRound
        ? `Play a ${suitName.slice(0, -1)} — following suit. The ${name} wins this round.`
        : `Play a ${suitName.slice(0, -1)} — following suit. The ${name} keeps your big cards for later.`,
      term: teach('followSuit'),
    };
  }
  // No card of the led suit.
  if (card.suit === 'S') {
    return {
      card,
      line: `No ${suitName} left — a spade takes the round. Play the ${name}.`,
      term: teach('spades'),
    };
  }
  return {
    card,
    line: `No ${suitName} left. Throw away the ${name} and save your spades for a round you can win.`,
    term: teach('spades'),
  };
};

/** "Team promise 7 · won 3 · need 4 more" — or the made-it line. */
export const coachTracker = (g: GameState): string => {
  const tp = teamPromise(g, 'us');
  const tw = teamWon(g, 'us');
  if (isGoZero(g, YOU)) {
    return g.wonRounds[YOU] === 0
      ? `Going zero: win no rounds · Milo needs ${tp} more`
      : `Go-zero busted — now just help Milo reach ${tp}`;
  }
  const need = tp - tw;
  return need > 0 ? `Team promise ${tp} · won ${tw} · need ${need} more` : `Promise made! Every extra round is +1`;
};

export interface CoachRecap {
  line: string;
  term: CoachTerm | null;
}

/** Milo sums up a finished round (call after playCard completes it). */
export const coachRecap = (prev: GameState, next: GameState, taught: ReadonlySet<CoachTerm>): CoachRecap | null => {
  if (next.lastRoundPlays.length !== 4 || next.lastRoundWinner === null) return null;
  if (prev.rounds.length === next.rounds.length && next.phase === 'play') return null;
  const plays = next.lastRoundPlays;
  const winner = next.lastRoundWinner;
  const winCard = plays.find((p) => p.seat === winner)?.card;
  const events = detectRoundEvents(plays, next.promises, next.wonRounds);
  const teach = (t: CoachTerm): CoachTerm | null => (taught.has(t) ? null : t);
  const tracker = coachTracker(next);

  const zeroSaved = events.find((e) => e.kind === 'zeroSaved');
  if (zeroSaved?.zeroSeat === YOU) return { line: `Milo covered your go-zero — that’s what partners are for. ${tracker}.`, term: teach('goZero') };
  if (zeroSaved?.zeroSeat === PARTNER) return { line: `You saved Milo’s go-zero. That won’t be forgotten. ${tracker}.`, term: teach('goZero') };
  if (events.some((e) => e.kind === 'zeroBusted')) {
    const busted = events.find((e) => e.kind === 'zeroBusted');
    return {
      line: busted?.seat === YOU ? `That round busts your go-zero — −100, but the game goes on. ${tracker}.` : `Their go-zero just busted. That’s −100 for them. ${tracker}.`,
      term: teach('goZero'),
    };
  }
  const madeNow = teamWon(prev, 'us') < teamPromise(prev, 'us') && teamWon(next, 'us') >= teamPromise(next, 'us') && !isGoZero(next, YOU);
  if (madeNow) return { line: `That’s our promise made! Every round from here is an extra — +1 point each.`, term: teach('extra') };
  if (!prev.spadesBroken && next.spadesBroken) {
    return {
      line: winner === YOU || winner === PARTNER ? `A spade took that round — spades beat everything. They’re open now, so anyone can lead one. ${tracker}.` : `Their spade took that round — spades beat everything. They’re open now. ${tracker}.`,
      term: teach('spades'),
    };
  }
  if (events.some((e) => e.kind === 'save')) {
    return { line: `Milo saved that round — that ${winCard ? cardName(winCard) : 'card'} topped theirs. ${tracker}.`, term: teach('partner') };
  }
  if (winner === YOU) return { line: `Your ${winCard ? cardName(winCard) : 'card'} took that round. ${tracker}.`, term: teach('round') };
  if (winner === PARTNER) return { line: `Milo’s ${winCard ? cardName(winCard) : 'card'} wins it — that’s ours. ${tracker}.`, term: teach('round') };
  const side = winner === LEFT ? 'Left' : 'Right';
  return { line: `${side}’s ${winCard ? cardName(winCard) : 'card'} takes it. ${tracker}.`, term: teach('round') };
};

/** Milo walks the deal scoring, line by line. */
export const coachScoring = (g: GameState): string[] => {
  const d = g.lastDeal;
  if (!d) return [];
  const lines: string[] = [];
  lines.push(`You promised ${d.usPromise} together and won ${d.usWon}.`);
  if (d.usWon >= d.usPromise) {
    lines.push(`Promise made: ${d.usPromise} × 10 = ${d.usPromise * 10} points${d.usExtras > 0 ? `, plus ${d.usExtras} for the extra round${d.usExtras === 1 ? '' : 's'}` : ''}.`);
  } else {
    lines.push(`Short of the promise — that’s −${d.usPromise * 10} points. It happens to everyone.`);
  }
  if (d.goZeroDeltaUs !== 0) {
    lines.push(d.goZeroDeltaUs > 0 ? `And the go-zero paid off: +100.` : `The go-zero busted: −100.`);
  }
  lines.push(`The other side promised ${d.themPromise}, won ${d.themWon} — ${d.themPoints >= 0 ? '+' : ''}${d.themPoints} points.`);
  lines.push(`That’s one deal. A game keeps dealing until one side reaches ${g.target} — then Coins and rank are on the line.`);
  return lines;
};
