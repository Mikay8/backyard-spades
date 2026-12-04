// Round events — the big moments inside a finished round, detected once
// and shared: table talk turns them into yells, and the game counts the
// partner moments live into PartnerGameStats as each round finishes.
// Pure functions over the plays on the table; seats are YOU=0, LEFT=1,
// PARTNER=2, RIGHT=3.

import { roundWinner, type Play } from './cards';

export type RoundEventKind =
  | 'zeroBusted' // a go-zero player won their first round
  | 'zeroSaved' // a go-zero player was winning and their partner topped it
  | 'steal' // partner took a round you had covered
  | 'stealYou' // you took a round your partner had covered
  | 'save' // partner topped a King/Ace the other side was winning with (or cut a Queen+)
  | 'cutAce' // a spade cut the other side's ace
  | 'aceSpades'; // the Ace of spades hit the table

export interface RoundEvent {
  kind: RoundEventKind;
  /** The seat the moment belongs to (the winner, except zeroSaved: the saved seat). */
  seat: number;
  /** For zeroSaved: the go-zero seat who was saved. */
  zeroSeat?: number;
  /** For cutAce: the seat whose ace was cut (seat is the cutter). */
  victimSeat?: number;
}

const YOU = 0;
const PARTNER = 2;
const teamOf = (seat: number): 'us' | 'them' => (seat === YOU || seat === PARTNER ? 'us' : 'them');
const partnerOf = (seat: number): number => (seat + 2) % 4;

/** Who was winning the round just before plays[idx] landed (null if first). */
const winnerBefore = (plays: Play[], idx: number): number | null =>
  idx <= 0 ? null : roundWinner(plays.slice(0, idx));

/** Every big moment in a finished round (plays in play order, wonRounds
 *  counted AFTER this round). Routine rounds return []. */
export const detectRoundEvents = (
  plays: Play[],
  promises: (number | null)[],
  wonRounds: number[],
): RoundEvent[] => {
  if (plays.length !== 4) return [];
  const winner = roundWinner(plays);
  const winnerIdx = plays.findIndex((p) => p.seat === winner);
  const before = winnerBefore(plays, winnerIdx);
  const beforePlay = before === null ? null : (plays.find((p) => p.seat === before) ?? null);
  const out: RoundEvent[] = [];

  // A go-zero player won a round: the zero is busted (only the first one counts).
  if (promises[winner] === 0 && wonRounds[winner] === 1) {
    out.push({ kind: 'zeroBusted', seat: winner });
  }
  // A go-zero player was winning, and their partner topped the round: saved.
  for (const z of [0, 1, 2, 3]) {
    if (promises[z] === 0 && wonRounds[z] === 0 && winner === partnerOf(z) && before === z) {
      out.push({ kind: 'zeroSaved', seat: z, zeroSeat: z });
    }
  }
  // Your partner took a round you already had covered.
  if (winner === PARTNER && before === YOU) out.push({ kind: 'steal', seat: PARTNER });
  // You took a round your partner had covered.
  if (winner === YOU && before === PARTNER) out.push({ kind: 'stealYou', seat: YOU });
  // Your partner topped a round the other side was winning. Only a big
  // save counts: the other side was winning with a King or Ace, or your
  // partner cut a Queen-or-better with a spade. Topping a Queen with a
  // King is just playing cards.
  const bigSave =
    beforePlay !== null &&
    (beforePlay.card.rank >= 13 || (plays[winnerIdx].card.suit === 'S' && beforePlay.card.rank >= 12));
  if (winner === PARTNER && before !== null && teamOf(before) === 'them' && bigSave) {
    out.push({ kind: 'save', seat: PARTNER });
  }
  // A spade cut the other side's ace. seat is the cutter; victimSeat is
  // whose ace it was, so table talk can give the yell to the right voice.
  if (
    plays[winnerIdx].card.suit === 'S' &&
    before !== null &&
    teamOf(before) !== teamOf(winner) &&
    beforePlay !== null &&
    beforePlay.card.rank === 14 &&
    beforePlay.card.suit !== 'S'
  ) {
    out.push({ kind: 'cutAce', seat: winner, victimSeat: before });
  }
  // The Ace of spades hit the table.
  const ace = plays.find((p) => p.card.suit === 'S' && p.card.rank === 14);
  if (ace) out.push({ kind: 'aceSpades', seat: ace.seat });
  return out;
};
