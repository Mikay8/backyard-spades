import { applyCloak, applyClover, applySunglasses, createGame, legalForTurn, playCard, playerCatchChance, setPlayerPromise, LEFT, RIGHT, YOU, type GameState } from '../game';
import { legalCards, parseCard } from '../cards';

// You lead; you hold spades, hearts and clubs; spades aren't open yet.
const start = (difficulty: 'normal' | 'hard' = 'hard'): GameState => {
  const hands = [
    ['AS', 'KS', '2H', '3H', '4H', '5H', '6H', '7H', '8H', '9H', '10H', 'JH', '2C'],
    ['3C', '4C', '5C', '6C', '7C', '8C', '9C', '10C', 'JC', 'QC', 'KC', 'AC', '2D'],
    ['3D', '4D', '5D', '6D', '7D', '8D', '9D', '10D', 'JD', 'QD', 'KD', 'AD', 'QH'],
    ['2S', '3S', '4S', '5S', '6S', '7S', '8S', '9S', '10S', 'JS', 'QS', 'KH', 'AH'],
  ].map((h) => h.map(parseCard));
  // Dealer on the right, so you lead the first round.
  return setPlayerPromise(createGame({ partnerId: 'oldman', seed: 7, fixedHands: hands, dealerSeat: 3, difficulty }), 3);
};

describe('Sneaky Sunglasses', () => {
  it('on Hard your cards are not locked: a spade lead before spades are open is accepted', () => {
    const g = start();
    expect(g.turnSeat).toBe(YOU);
    const AS = parseCard('AS');
    expect(legalForTurn(g)).toHaveLength(13);
    const played = playCard(g, YOU, AS);
    expect(played).not.toBe(g); // caught or played, never refused
  });

  it('on Normal the same lead stays locked, sunglasses or not', () => {
    const g = start('normal');
    const AS = parseCard('AS');
    expect(playCard(g, YOU, AS)).toBe(g);
    const on = applySunglasses(g);
    expect(playCard(on, YOU, AS)).toBe(on);
  });

  it('on Hard lets you play off-suit when you could follow suit', () => {
    // Hearts were led and it's your turn; you hold hearts but play a club.
    const g = start();
    const midRound = { ...g, turnSeat: YOU, currentPlays: [{ seat: RIGHT, card: parseCard('AH') }] };
    const club = parseCard('2C');
    const played = playCard(midRound, YOU, club);
    expect(played).not.toBe(midRound);
  });

  it('halves the catch risk for the deal', () => {
    const g = start();
    expect(playerCatchChance(g)).toBe(0.2);
    expect(playerCatchChance(applySunglasses(g))).toBe(0.1);
  });

  it('does not change the rules for the computer players', () => {
    const on = applySunglasses(start());
    const leftTurn = { ...on, turnSeat: LEFT, currentPlays: [{ seat: YOU, card: parseCard('2H') }] };
    expect(legalForTurn(leftTurn)).toEqual(legalCards(leftTurn.hands[LEFT], 'H', false));
  });

  it('Shadow Cloak: lies cannot be caught at all', () => {
    const g = start();
    const cloaked = applyCloak(g);
    expect(cloaked.cloak).toBe(true);
    expect(playerCatchChance(cloaked)).toBe(0);
    expect(applyCloak(cloaked)).toBe(cloaked); // once per deal
    const played = playCard(cloaked, YOU, parseCard('AS'));
    expect(played.caughtLie).toBeNull();
    expect(played.currentPlays[0].card).toEqual(parseCard('AS'));
    expect(applyClover(cloaked).cloak).toBe(true);
  });

  it('lasts the deal, survives a Lucky Clover, and starts off each deal', () => {
    const fresh = createGame({ partnerId: 'oldman', seed: 11 });
    expect(fresh.shades).toBe(false);
    const on = applySunglasses(fresh);
    expect(on.shades).toBe(true);
    expect(applySunglasses(on)).toBe(on); // once per deal
    expect(applyClover(on).shades).toBe(true);
  });
});
