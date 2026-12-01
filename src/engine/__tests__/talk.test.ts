// Table talk — trigger detection + line banks. The family yells on big
// moments only, one yell per round unless a bigger moment replaces it.
import { PARTNERS } from '../../constants/partners';
import { TALK_TRIGGERS, talkLines } from '../../constants/tableTalk';
import { parseCard, type Play } from '../cards';
import { LEFT, PARTNER, RIGHT, YOU, createGame, type DealResult } from '../game';
import {
  analyzeCompletedRound,
  analyzeLivePlays,
  dealTalk,
  lineForTalk,
  promiseTalk,
  shouldShowTalk,
  talkMood,
  talkRoundKey,
} from '../talk';

const play = (seat: number, code: string): Play => ({ seat, card: parseCard(code) });
const P3 = [3, 3, 3, 3];

const completed = (plays: Play[], over: Partial<Parameters<typeof analyzeCompletedRound>[0]> = {}) =>
  analyzeCompletedRound({
    plays,
    promises: P3,
    wonRounds: [0, 0, 0, 0],
    prevSpadesBroken: true,
    roundWinners: [plays[0].seat],
    roundIndex: 0,
    ...over,
  });

describe('completed-round yells', () => {
  it('partner cuts your winning card: steal', () => {
    const ev = completed([play(YOU, 'KH'), play(LEFT, '3H'), play(PARTNER, '2S'), play(RIGHT, '5H')], {
      wonRounds: [0, 0, 1, 0],
      roundWinners: [PARTNER],
    });
    expect(ev).toMatchObject({ seat: PARTNER, trigger: 'steal' });
  });

  it('partner tops a round the other side was winning: save', () => {
    const ev = completed([play(RIGHT, 'KD'), play(YOU, '4D'), play(LEFT, '7D'), play(PARTNER, 'AD')], {
      wonRounds: [0, 0, 1, 0],
      roundWinners: [PARTNER],
    });
    expect(ev).toMatchObject({ seat: PARTNER, trigger: 'save' });
  });

  it('topping a small card is just playing cards: no save yell', () => {
    const ev = completed([play(RIGHT, '7D'), play(YOU, '4D'), play(LEFT, '5D'), play(PARTNER, 'AD')], {
      wonRounds: [0, 0, 1, 0],
      roundWinners: [PARTNER],
    });
    expect(ev).toBeNull();
  });

  it('you top a round the other side was winning: partner thanks you', () => {
    const ev = completed([play(LEFT, 'KH'), play(PARTNER, '3H'), play(RIGHT, '5H'), play(YOU, 'AH')], {
      wonRounds: [1, 0, 0, 0],
      roundWinners: [YOU],
    });
    expect(ev).toMatchObject({ seat: PARTNER, trigger: 'thankSave' });
  });

  it('you take a round your partner had covered: stealYou', () => {
    const ev = completed([play(PARTNER, 'KH'), play(RIGHT, '3H'), play(YOU, 'AH'), play(LEFT, '5H')], {
      wonRounds: [1, 0, 0, 0],
      roundWinners: [YOU],
    });
    expect(ev).toMatchObject({ seat: PARTNER, trigger: 'stealYou' });
  });

  it('a go-zero player wins a round: zero busted, and it outranks cutting an ace', () => {
    const ev = completed([play(YOU, 'AH'), play(LEFT, '2S'), play(PARTNER, '3H'), play(RIGHT, '5H')], {
      promises: [3, 0, 3, 3],
      wonRounds: [0, 1, 0, 0],
      roundWinners: [LEFT],
    });
    expect(ev).toMatchObject({ seat: LEFT, trigger: 'zeroBusted', priority: 100 });
  });

  it('a go-zero player was winning and their partner topped it: zero saved', () => {
    const ev = completed([play(LEFT, '9C'), play(PARTNER, '6C'), play(RIGHT, 'AC'), play(YOU, '3C')], {
      promises: [3, 0, 3, 3],
      wonRounds: [0, 0, 0, 1],
      roundWinners: [RIGHT],
    });
    expect(ev).toMatchObject({ seat: LEFT, trigger: 'zeroSaved' });
  });

  it('a spade cuts the other side’s ace: cutAce', () => {
    const ev = completed([play(YOU, 'AH'), play(LEFT, '2S'), play(PARTNER, '3H'), play(RIGHT, '5H')], {
      wonRounds: [0, 1, 0, 0],
      roundWinners: [LEFT],
    });
    expect(ev).toMatchObject({ seat: LEFT, trigger: 'cutAce' });
  });

  it('the Ace of spades lands: aceSpades', () => {
    const ev = completed([play(PARTNER, 'AS'), play(RIGHT, 'KS'), play(YOU, '3S'), play(LEFT, '9S')], {
      wonRounds: [0, 0, 1, 0],
      roundWinners: [PARTNER],
    });
    expect(ev).toMatchObject({ seat: PARTNER, trigger: 'aceSpades' });
  });

  it('the first spade of the deal lands in this round: firstSpade', () => {
    const ev = completed([play(LEFT, '9H'), play(PARTNER, '3H'), play(RIGHT, '2S'), play(YOU, '5H')], {
      wonRounds: [0, 0, 0, 1],
      prevSpadesBroken: false,
      roundWinners: [RIGHT],
    });
    expect(ev).toMatchObject({ seat: RIGHT, trigger: 'firstSpade' });
  });

  it('a first spade that also steals your round yells the steal', () => {
    const ev = completed([play(YOU, '9H'), play(LEFT, '3H'), play(PARTNER, '2S'), play(RIGHT, '5H')], {
      wonRounds: [0, 0, 1, 0],
      prevSpadesBroken: false,
      roundWinners: [PARTNER],
    });
    // You were winning with the 9: the steal is the bigger yell and wins
    // the round's one bubble.
    expect(ev).toMatchObject({ seat: PARTNER, trigger: 'steal' });
  });

  it('three rounds in a row: streak, on the third only', () => {
    const plays = [play(YOU, 'AH'), play(LEFT, '3H'), play(PARTNER, '5H'), play(RIGHT, '7H')];
    const third = completed(plays, { wonRounds: [2, 0, 1, 0], roundWinners: [YOU, PARTNER, YOU], roundIndex: 2 });
    expect(third).toMatchObject({ seat: PARTNER, trigger: 'streak' });
    const fourth = completed(plays, { wonRounds: [3, 0, 1, 0], roundWinners: [YOU, PARTNER, YOU, YOU], roundIndex: 3 });
    expect(fourth).toBeNull();
  });

  it('a quiet round yells nothing', () => {
    const ev = completed([play(YOU, '9H'), play(LEFT, '3H'), play(PARTNER, '5H'), play(RIGHT, '7H')], {
      wonRounds: [1, 0, 0, 0],
      roundWinners: [YOU],
    });
    expect(ev).toBeNull();
  });
});

describe('mid-round yells', () => {
  const live = (plays: Play[], over: Partial<Parameters<typeof analyzeLivePlays>[0]> = {}) =>
    analyzeLivePlays({
      plays,
      promises: P3,
      wonRounds: [0, 0, 0, 0],
      prevSpadesBroken: true,
      spadesBroken: true,
      roundIndex: 0,
      ...over,
    });

  it('a go-zero player is winning the round: zero danger', () => {
    const ev = live([play(YOU, '2C'), play(LEFT, '9C')], { promises: [3, 0, 3, 3] });
    expect(ev).toMatchObject({ seat: LEFT, trigger: 'zeroDanger' });
  });

  it('you are winning while on zero: partner warns you', () => {
    const ev = live([play(RIGHT, '5C'), play(YOU, '9C')], { promises: [0, 3, 3, 3] });
    expect(ev).toMatchObject({ seat: PARTNER, trigger: 'zeroDangerYou' });
  });

  it('the first spade slams down mid-round', () => {
    const ev = live([play(YOU, 'AH'), play(LEFT, '2S')], { prevSpadesBroken: false });
    expect(ev).toMatchObject({ seat: LEFT, trigger: 'firstSpade' });
  });

  it('you break spades: partner reacts', () => {
    const ev = live([play(RIGHT, 'AH'), play(YOU, '2S')], { prevSpadesBroken: false });
    expect(ev).toMatchObject({ seat: PARTNER, trigger: 'firstSpadeYou' });
  });

  it('nothing mid-round on an ordinary round', () => {
    expect(live([play(YOU, '9H'), play(LEFT, '3H')])).toBeNull();
  });
});

describe('one yell per round', () => {
  const ev = (priority: number) => ({ seat: PARTNER, trigger: 'save' as const, priority, roundIndex: 0 });
  it('shows the first yell of a round', () => {
    expect(shouldShowTalk(null, ev(70), talkRoundKey(1, 0))).toBe(true);
  });
  it('blocks a second, smaller yell in the same round', () => {
    expect(shouldShowTalk({ roundKey: '1:0', priority: 85 }, ev(55), talkRoundKey(1, 0))).toBe(false);
  });
  it('lets a bigger moment replace the yell in the same round', () => {
    expect(shouldShowTalk({ roundKey: '1:0', priority: 85 }, ev(100), talkRoundKey(1, 0))).toBe(true);
  });
  it('shows again next round', () => {
    expect(shouldShowTalk({ roundKey: '1:0', priority: 100 }, ev(40), talkRoundKey(1, 1))).toBe(true);
  });
});

describe('promise and deal yells', () => {
  it('partner going zero yells the zero line', () => {
    const g = { ...createGame({ partnerId: 'june', seed: 7, seePartnerPromise: true }), promises: [null, 3, 0, 3] };
    expect(promiseTalk(g)).toMatchObject({ seat: PARTNER, trigger: 'promiseZero' });
  });
  it('a big partner promise yells the big line', () => {
    const g = { ...createGame({ partnerId: 'dre', seed: 7, seePartnerPromise: true }), promises: [null, 3, 5, 3] };
    expect(promiseTalk(g)).toMatchObject({ trigger: 'promiseBig' });
  });
  it('below Rank 5 the yell never gives the promise away', () => {
    // Zero, big, and ordinary promises all yell the hidden line when the
    // player can't see the partner's promise yet.
    for (const promise of [0, 2, 5, 8]) {
      const g = { ...createGame({ partnerId: 'dre', seed: 7 }), promises: [null, 3, promise, 3] };
      expect(g.seePartnerPromise).toBe(false);
      expect(promiseTalk(g)).toMatchObject({ seat: PARTNER, trigger: 'promiseHidden' });
    }
  });
  it('hidden promise lines mention no number, zero, or size', () => {
    for (const p of PARTNERS) {
      for (const line of talkLines(p.id, 'promiseHidden')) {
        expect(line).not.toMatch(/\b(zero|big|one|two|three|four|five|six|seven|eight|\d)\b/i);
      }
    }
  });
  it('a close game yells match point instead', () => {
    const g = {
      ...createGame({ partnerId: 'dre', seed: 7 }),
      promises: [null, 3, 5, 3],
      scores: { us: 230, them: 100 },
      target: 250,
      dealNumber: 3,
    };
    expect(promiseTalk(g)).toMatchObject({ trigger: 'matchPoint' });
  });

  const deal = (over: Partial<DealResult>): DealResult => ({
    deal: 1,
    usPromise: 7,
    usWon: 7,
    themPromise: 4,
    themWon: 4,
    usPoints: 70,
    themPoints: 40,
    usExtras: 0,
    themExtras: 0,
    goZeroDeltaUs: 0,
    goZeroDeltaThem: 0,
    partnerPromise: 3,
    partnerWon: 3,
    ...over,
  });

  it('deal quotes follow the result', () => {
    expect(dealTalk(deal({}), [4, 2, 3, 2]).partnerTrigger).toBe('dealMade');
    expect(dealTalk(deal({ usWon: 6 }), [3, 2, 3, 2]).partnerTrigger).toBe('dealMissedClose');
    expect(dealTalk(deal({ usWon: 4 }), [1, 2, 3, 2]).partnerTrigger).toBe('dealMissed');
    expect(dealTalk(deal({ partnerPromise: 0, partnerWon: 0 }), [7, 2, 0, 2]).partnerTrigger).toBe('zeroMade');
    expect(dealTalk(deal({ partnerPromise: 0, partnerWon: 1 }), [6, 2, 1, 2]).partnerTrigger).toBe('zeroBusted');
  });

  it('the opponent quote comes from whoever won more rounds', () => {
    const dt = dealTalk(deal({ themWon: 3 }), [4, 1, 3, 2]);
    expect(dt).toMatchObject({ oppTrigger: 'oppDealMissed', oppSeat: RIGHT });
  });
});

describe('line banks', () => {
  const castIds = [...PARTNERS.map((p) => p.id), 'nbrL', 'nbrR', 'nbr3', 'nbr4', 'nobody'];
  it('every trigger has words for every cast member', () => {
    for (const id of castIds) {
      for (const trigger of TALK_TRIGGERS) {
        expect(talkLines(id, trigger).length).toBeGreaterThan(0);
      }
    }
  });
  it('lines fit a bubble and stay in plain language', () => {
    for (const id of castIds) {
      for (const trigger of TALK_TRIGGERS) {
        for (const line of talkLines(id, trigger)) {
          expect(line.length).toBeLessThanOrEqual(64);
          expect(line).not.toMatch(/\b(bid|trick|trump|bag|nil)\b/i);
        }
      }
    }
  });
  it('each partner has their own voice on the core triggers', () => {
    const core = ['promise', 'promiseHidden', 'firstSpade', 'save', 'steal', 'zeroDanger', 'streak', 'dealMade'] as const;
    for (const p of PARTNERS) {
      for (const trigger of core) {
        expect(talkLines(p.id, trigger)).not.toEqual(talkLines('nobody', trigger));
      }
    }
  });
  it('the same moment yells the same line on a replay', () => {
    const g = createGame({ partnerId: 'theo', seed: 42 });
    const ev = { seat: PARTNER, trigger: 'firstSpade' as const, priority: 55, roundIndex: 2 };
    expect(lineForTalk(g, ev)).toBe(lineForTalk(g, ev));
    expect(talkLines('theo', 'firstSpade')).toContain(lineForTalk(g, ev));
  });
  it('moods match the moment', () => {
    expect(talkMood('save')).toBe('happy');
    expect(talkMood('zeroDanger')).toBe('wince');
    expect(talkMood('promise')).toBeNull();
  });
});
