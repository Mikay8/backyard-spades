// Table talk — trigger detection + line banks. The table yells on big
// events only, one yell per round unless a bigger moment replaces it.
// Nobody talks while promises are being made.
import { CAST } from '../../constants/cast';
import { PARTNERS } from '../../constants/partners';
import { CHEMISTRY_CAST_IDS, TALK_CAST_IDS, TALK_TRIGGERS, chemistryLines, talkLines } from '../../constants/tableTalk';
import { parseCard, type Play } from '../cards';
import { LEFT, PARTNER, RIGHT, YOU, createGame, type DealResult } from '../game';
import {
  analyzeCompletedRound,
  analyzeLivePlays,
  dealTalk,
  lineForTalk,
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
    roundIndex: 0,
    ...over,
  });

describe('completed-round yells', () => {
  it('partner cuts your winning card: steal', () => {
    const ev = completed([play(YOU, 'KH'), play(LEFT, '3H'), play(PARTNER, '2S'), play(RIGHT, '5H')], {
      wonRounds: [0, 0, 1, 0],
    });
    expect(ev).toMatchObject({ seat: PARTNER, trigger: 'steal' });
  });

  it('partner tops a round the other side was winning: save', () => {
    const ev = completed([play(RIGHT, 'KD'), play(YOU, '4D'), play(LEFT, '7D'), play(PARTNER, 'AD')], {
      wonRounds: [0, 0, 1, 0],
    });
    expect(ev).toMatchObject({ seat: PARTNER, trigger: 'save' });
  });

  it('topping a small card is just playing cards: no save yell', () => {
    const ev = completed([play(RIGHT, '7D'), play(YOU, '4D'), play(LEFT, '5D'), play(PARTNER, 'AD')], {
      wonRounds: [0, 0, 1, 0],
    });
    expect(ev).toBeNull();
  });

  it('you top a round the other side was winning: no yell, that is just your card', () => {
    const ev = completed([play(LEFT, 'KH'), play(PARTNER, '3H'), play(RIGHT, '5H'), play(YOU, 'AH')], {
      wonRounds: [1, 0, 0, 0],
    });
    expect(ev).toBeNull();
  });

  it('you take a round your partner had covered: stealYou', () => {
    const ev = completed([play(PARTNER, 'KH'), play(RIGHT, '3H'), play(YOU, 'AH'), play(LEFT, '5H')], {
      wonRounds: [1, 0, 0, 0],
    });
    expect(ev).toMatchObject({ seat: PARTNER, trigger: 'stealYou' });
  });

  it('a go-zero player wins a round: zero busted, and it outranks cutting an ace', () => {
    const ev = completed([play(YOU, 'AH'), play(LEFT, '2S'), play(PARTNER, '3H'), play(RIGHT, '5H')], {
      promises: [3, 0, 3, 3],
      wonRounds: [0, 1, 0, 0],
    });
    expect(ev).toMatchObject({ seat: LEFT, trigger: 'zeroBusted', priority: 100 });
  });

  it('a go-zero player was winning and their partner topped it: zero saved', () => {
    const ev = completed([play(LEFT, '9C'), play(PARTNER, '6C'), play(RIGHT, 'AC'), play(YOU, '3C')], {
      promises: [3, 0, 3, 3],
      wonRounds: [0, 0, 0, 1],
    });
    expect(ev).toMatchObject({ seat: LEFT, trigger: 'zeroSaved' });
  });

  it('a spade cuts the other side’s ace: cutAce', () => {
    const ev = completed([play(YOU, 'AH'), play(LEFT, '2S'), play(PARTNER, '3H'), play(RIGHT, '5H')], {
      wonRounds: [0, 1, 0, 0],
    });
    expect(ev).toMatchObject({ seat: LEFT, trigger: 'cutAce' });
  });

  it('you cut an opponent’s ace: the ace’s owner protests, not your partner', () => {
    // LEFT leads the ace, you cut it and take the round. The yell is
    // LEFT's "my ace" protest; the partner must not claim the ace.
    const ev = completed([play(LEFT, 'AH'), play(PARTNER, '3H'), play(RIGHT, '5H'), play(YOU, '2S')], {
      wonRounds: [1, 0, 0, 0],
    });
    expect(ev).toMatchObject({ seat: LEFT, trigger: 'cutAceYou' });
  });

  it('an opponent cuts your partner’s ace: your partner protests at the cutter, never at you', () => {
    const ev = completed([play(PARTNER, 'AH'), play(RIGHT, '3H'), play(YOU, '5H'), play(LEFT, '2S')], {
      wonRounds: [0, 1, 0, 0],
    });
    expect(ev).toMatchObject({ seat: PARTNER, trigger: 'cutAcePartner' });
    // The protest pool for this case must not blame you: no "you cut" lines.
    for (const id of TALK_CAST_IDS) {
      for (const line of talkLines(id, 'cutAcePartner')) {
        expect(line.toLowerCase()).not.toContain('you cut');
      }
    }
    expect(talkMood('cutAcePartner')).toBe('wince');
  });

  it('your partner cuts an opponent’s ace: your partner celebrates', () => {
    const ev = completed([play(RIGHT, 'AH'), play(YOU, '3H'), play(LEFT, '5H'), play(PARTNER, '2S')], {
      wonRounds: [0, 0, 1, 0],
    });
    expect(ev).toMatchObject({ seat: PARTNER, trigger: 'cutAce' });
  });

  it('the Ace of spades lands: aceSpades', () => {
    const ev = completed([play(PARTNER, 'AS'), play(RIGHT, 'KS'), play(YOU, '3S'), play(LEFT, '9S')], {
      wonRounds: [0, 0, 1, 0],
    });
    expect(ev).toMatchObject({ seat: PARTNER, trigger: 'aceSpades' });
  });

  it('the first spade of the deal is not a big event: no yell', () => {
    const ev = completed([play(LEFT, '9H'), play(PARTNER, '3H'), play(RIGHT, '2S'), play(YOU, '5H')], {
      wonRounds: [0, 0, 0, 1],
    });
    expect(ev).toBeNull();
  });

  it('topping a Queen with a King is just playing cards: no save yell', () => {
    const ev = completed([play(RIGHT, 'QD'), play(YOU, '4D'), play(LEFT, '7D'), play(PARTNER, 'KD')], {
      wonRounds: [0, 0, 1, 0],
    });
    expect(ev).toBeNull();
  });

  it('cutting a Queen with a spade is a big save', () => {
    const ev = completed([play(RIGHT, 'QD'), play(YOU, '4D'), play(LEFT, '7D'), play(PARTNER, '2S')], {
      wonRounds: [0, 0, 1, 0],
    });
    expect(ev).toMatchObject({ seat: PARTNER, trigger: 'save' });
  });

  it('winning rounds in a row is not a big event: no streak yell', () => {
    const ev = completed([play(YOU, 'AH'), play(LEFT, '3H'), play(PARTNER, '5H'), play(RIGHT, '7H')], {
      wonRounds: [3, 0, 1, 0],
      roundIndex: 3,
    });
    expect(ev).toBeNull();
  });

  it('a quiet round yells nothing', () => {
    const ev = completed([play(YOU, '9H'), play(LEFT, '3H'), play(PARTNER, '5H'), play(RIGHT, '7H')], {
      wonRounds: [1, 0, 0, 0],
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

  it('a spade cutting an ace mid-round waits for the round to finish', () => {
    // The cut-ace yell comes from the completed round, not mid-round.
    expect(live([play(YOU, 'AH'), play(LEFT, '2S')])).toBeNull();
  });

  it('nothing mid-round on an ordinary round', () => {
    expect(live([play(YOU, '9H'), play(LEFT, '3H')])).toBeNull();
  });

  it('Hard/Expert: an opponent zero in danger stays quiet', () => {
    const ev = live([play(YOU, '2C'), play(LEFT, '9C')], { promises: [3, 0, 3, 3], quietOpponents: true });
    expect(ev).toBeNull();
  });

  it('Hard/Expert: your partner still warns you about your zero', () => {
    const ev = live([play(RIGHT, '5C'), play(YOU, '9C')], { promises: [0, 3, 3, 3], quietOpponents: true });
    expect(ev).toMatchObject({ seat: PARTNER, trigger: 'zeroDangerYou' });
  });
});

describe('quiet opponents (Hard/Expert)', () => {
  const completed = (plays: Play[], over: Partial<Parameters<typeof analyzeCompletedRound>[0]> = {}) =>
    analyzeCompletedRound({
      plays,
      promises: P3,
      wonRounds: [0, 0, 0, 0],
      roundIndex: 0,
      ...over,
    });

  it('an opponent busting their zero does not yell', () => {
    const plays = [play(YOU, '2C'), play(LEFT, '9C'), play(PARTNER, '3C'), play(RIGHT, '4C')];
    const loud = completed(plays, { promises: [3, 0, 3, 3], wonRounds: [0, 1, 0, 0] });
    expect(loud).toMatchObject({ seat: LEFT, trigger: 'zeroBusted' });
    const quiet = completed(plays, { promises: [3, 0, 3, 3], wonRounds: [0, 1, 0, 0], quietOpponents: true });
    expect(quiet).toBeNull();
  });

  it('your partner still yells about your busted zero', () => {
    const plays = [play(RIGHT, '2C'), play(YOU, '9C'), play(LEFT, '3C'), play(PARTNER, '4C')];
    const ev = completed(plays, { promises: [0, 3, 3, 3], wonRounds: [1, 0, 0, 0], quietOpponents: true });
    expect(ev).toMatchObject({ seat: PARTNER, trigger: 'zeroBustedYou' });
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

describe('deal yells', () => {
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
    seatWon: [4, 2, 3, 2],
    blindZeros: [false, false, false, false],
    partnerPromise: 3,
  playerPromise: 3,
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
  const castIds = [...CAST.map((c) => c.id), 'nobody'];
  it('every cast member has a voice bank (16 at the table)', () => {
    expect(CAST).toHaveLength(16);
    expect(TALK_CAST_IDS.sort()).toEqual(CAST.map((c) => c.id).sort());
  });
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
    const core = ['save', 'steal', 'zeroDanger', 'dealMade'] as const;
    for (const p of PARTNERS) {
      for (const trigger of core) {
        expect(talkLines(p.id, trigger)).not.toEqual(talkLines('nobody', trigger));
      }
    }
  });
  it('chemistry lines obey the same bubble rules and join the pool at Getting Along', () => {
    for (const id of CHEMISTRY_CAST_IDS) {
      for (const trigger of TALK_TRIGGERS) {
        for (const line of chemistryLines(id, trigger)) {
          expect(line.length).toBeLessThanOrEqual(64);
          expect(line).not.toMatch(/\b(bid|trick|trump|bag|nil)\b/i);
        }
      }
    }
    // Every partner has personal lines for the core chemistry moments.
    for (const p of PARTNERS) {
      expect(chemistryLines(p.id, 'save').length).toBeGreaterThan(0);
      expect(chemistryLines(p.id, 'zeroSavedYou').length).toBeGreaterThan(0);
    }
    // At chemistry level 1+ the partner can yell a personal line; at 0, never.
    const ev = { seat: PARTNER, trigger: 'save' as const, priority: 70, roundIndex: 0 };
    const warm = createGame({ partnerId: 'privateeye', seed: 7, chemistryLevel: 1 });
    const pool = [...talkLines('privateeye', 'save'), ...chemistryLines('privateeye', 'save')];
    expect(pool).toContain(lineForTalk(warm, ev));
    const cold = createGame({ partnerId: 'privateeye', seed: 7, chemistryLevel: 0 });
    expect(talkLines('privateeye', 'save')).toContain(lineForTalk(cold, ev));
  });
  it('the same moment yells the same line on a replay', () => {
    const g = createGame({ partnerId: 'sparrowman', seed: 42 });
    const ev = { seat: PARTNER, trigger: 'save' as const, priority: 70, roundIndex: 2 };
    expect(lineForTalk(g, ev)).toBe(lineForTalk(g, ev));
    expect(talkLines('sparrowman', 'save')).toContain(lineForTalk(g, ev));
  });
  it('moods match the moment', () => {
    expect(talkMood('save')).toBe('happy');
    expect(talkMood('zeroDanger')).toBe('wince');
    expect(talkMood('cutAce')).toBe('happy');
    // cutAceYou is the ace owner's protest, so it winces.
    expect(talkMood('cutAceYou')).toBe('wince');
  });
});

describe('solo table: across seat says nothing', () => {
  it('partner-mapped yells (steal, save) do not fire in solo', () => {
    const steal = [play(YOU, 'KH'), play(LEFT, '3H'), play(PARTNER, '2S'), play(RIGHT, '5H')];
    expect(completed(steal, { wonRounds: [0, 0, 1, 0] })?.seat).toBe(PARTNER);
    expect(completed(steal, { wonRounds: [0, 0, 1, 0], solo: true, quietOpponents: true })).toBeNull();
  });
  it('across seat own moments (zero busted, ace of spades) stay quiet in solo', () => {
    const zero = [play(YOU, 'AH'), play(LEFT, '3H'), play(PARTNER, '2S'), play(RIGHT, '5H')];
    expect(completed(zero, { promises: [3, 3, 0, 3], wonRounds: [0, 0, 1, 0], solo: true, quietOpponents: true })).toBeNull();
    const ace = [play(LEFT, '3H'), play(PARTNER, 'AS'), play(RIGHT, '5H'), play(YOU, 'KH')];
    expect(completed(ace, { wonRounds: [0, 0, 1, 0], solo: true, quietOpponents: true })).toBeNull();
  });
  it('your zero danger is not called by the across seat in solo', () => {
    const live = (over: Partial<Parameters<typeof analyzeLivePlays>[0]>) =>
      analyzeLivePlays({ plays: [play(LEFT, '3H'), play(YOU, '9H')], promises: [0, 3, 3, 3], wonRounds: [0, 0, 0, 0], roundIndex: 0, ...over });
    expect(live({})?.seat).toBe(PARTNER);
    expect(live({ solo: true, quietOpponents: true })).toBeNull();
  });
});
