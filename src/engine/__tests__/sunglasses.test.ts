import { applyClover, applySunglasses, createGame, legalForTurn, playCard, setPlayerPromise, LEFT, RIGHT, YOU, type GameState } from '../game';
import { legalCards, parseCard } from '../cards';

// You lead; you hold spades, hearts and clubs; spades aren't open yet.
const start = (): GameState => {
  const hands = [
    ['AS', 'KS', '2H', '3H', '4H', '5H', '6H', '7H', '8H', '9H', '10H', 'JH', '2C'],
    ['3C', '4C', '5C', '6C', '7C', '8C', '9C', '10C', 'JC', 'QC', 'KC', 'AC', '2D'],
    ['3D', '4D', '5D', '6D', '7D', '8D', '9D', '10D', 'JD', 'QD', 'KD', 'AD', 'QH'],
    ['2S', '3S', '4S', '5S', '6S', '7S', '8S', '9S', '10S', 'JS', 'QS', 'KH', 'AH'],
  ].map((h) => h.map(parseCard));
  // Dealer on the right, so you lead the first round.
  return setPlayerPromise(createGame({ partnerId: 'biscuit', seed: 7, fixedHands: hands, dealerSeat: 3 }), 3);
};

describe('Sneaky Sunglasses', () => {
  it('lets you lead a spade before spades are open', () => {
    const g = start();
    expect(g.turnSeat).toBe(YOU);
    const AS = parseCard('AS');
    expect(playCard(g, YOU, AS)).toBe(g); // not allowed normally
    const on = applySunglasses(g);
    expect(legalForTurn(on)).toHaveLength(13);
    const played = playCard(on, YOU, AS);
    expect(played).not.toBe(on);
    expect(played.currentPlays[0].card).toEqual(AS);
  });

  it('lets you play off-suit when you could follow suit', () => {
    // Hearts were led and it's your turn; you hold hearts but play a club.
    const g = start();
    const midRound = { ...g, turnSeat: YOU, currentPlays: [{ seat: RIGHT, card: parseCard('AH') }] };
    const club = parseCard('2C');
    expect(playCard(midRound, YOU, club)).toBe(midRound); // not allowed normally
    const on = applySunglasses(midRound);
    const played = playCard(on, YOU, club);
    expect(played).not.toBe(on);
    expect(played.currentPlays[1].card).toEqual(club);
  });

  it('does not change the rules for the computer players', () => {
    const on = applySunglasses(start());
    const leftTurn = { ...on, turnSeat: LEFT, currentPlays: [{ seat: YOU, card: parseCard('2H') }] };
    expect(legalForTurn(leftTurn)).toEqual(legalCards(leftTurn.hands[LEFT], 'H', false));
  });

  it('lasts the deal, survives a Lucky Clover, and starts off each deal', () => {
    const fresh = createGame({ partnerId: 'biscuit', seed: 11 });
    expect(fresh.shades).toBe(false);
    const on = applySunglasses(fresh);
    expect(on.shades).toBe(true);
    expect(applySunglasses(on)).toBe(on); // once per deal
    expect(applyClover(on).shades).toBe(true);
  });
});
