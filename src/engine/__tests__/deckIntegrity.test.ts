// Deck integrity — a deal must always be the 52 unique cards, split 13/13/13/13,
// and no card may ever be played twice in a deal. Written after a QA pass
// reported seeing the same card twice in one deal (8♥, J♥, 6♦); this suite
// separates an engine bug from a card-face misread by proving the engine side.
import { cardId, newDeck } from '../cards';
import {
  TUTORIAL_HANDS,
  applyClover,
  createGame,
  legalForTurn, strictLegalForTurn,
  nextDeal,
  playAiTurn,
  playCard,
  setPlayerPromise,
  YOU,
  type GameState,
} from '../game';

const ids = (cards: { suit: string; rank: number }[]) => cards.map((c) => cardId(c as never));
const ALL_IDS = ids(newDeck()).sort();

const expectFullDeck = (g: GameState) => {
  const inHands = g.hands.flat();
  expect(g.hands.map((h) => h.length)).toEqual([13, 13, 13, 13]);
  expect(ids(inHands).sort()).toEqual(ALL_IDS);
};

describe('deck integrity', () => {
  it('newDeck is exactly the 52 unique cards', () => {
    expect(newDeck()).toHaveLength(52);
    expect(new Set(ids(newDeck())).size).toBe(52);
  });

  it('tutorial hands hold the 52 unique cards', () => {
    expect(ids(TUTORIAL_HANDS.flat()).sort()).toEqual(ALL_IDS);
  });

  it('10,000 deals each split the 52 unique cards 13/13/13/13', () => {
    for (let seed = 1; seed <= 10000; seed++) {
      expectFullDeck(createGame({ partnerId: 'oldman', seed, difficulty: 'normal' }));
    }
  });

  it('clover redeals keep the 52 unique cards', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const g = applyClover(createGame({ partnerId: 'clover', seed, difficulty: 'normal' }));
      expectFullDeck(g);
    }
  });

  it('no card is ever played twice: hands + played always partition the deck', () => {
    for (let seed = 1; seed <= 150; seed++) {
      let g = createGame({ partnerId: 'oldman', seed, difficulty: 'hard' });
      let actions = 0;
      while (g.phase !== 'gameOver' && actions < 5000) {
        actions += 1;
        if (g.phase === 'promise') {
          g = setPlayerPromise(g, 3);
        } else if (g.phase === 'dealScore') {
          // Deal over: all 52 cards were played exactly once.
          expect(g.playedCards).toHaveLength(52);
          expect(new Set(ids(g.playedCards)).size).toBe(52);
          expect(ids(g.playedCards).sort()).toEqual(ALL_IDS);
          g = nextDeal(g);
          expectFullDeck(g);
        } else {
          g = g.turnSeat === YOU ? playCard(g, YOU, (g.caughtLie ? strictLegalForTurn(g) : legalForTurn(g))[0]) : playAiTurn(g);
          // After every play: played cards stay unique and hands shrink
          // by exactly the played count (full partition checked per deal).
          const played = ids(g.playedCards);
          expect(new Set(played).size).toBe(played.length);
          expect(g.hands.flat()).toHaveLength(52 - played.length);
        }
      }
      expect(g.phase).toBe('gameOver');
    }
  });
});
