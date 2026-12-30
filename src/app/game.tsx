// The Game Table — design canvas. Score bar, partner across, the backyard
// table with both opponents and the cards in play, rule pills, a status
// coach line, your fanned hand and your promise panel. Sheets: promise,
// deal score, pause, quit, peek (Cheater's Mirror).
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, ScrollView, StyleSheet, View, useWindowDimensions, type ScrollViewInstance } from 'react-native';
import { Modal } from '../components/Modal';
import { Pressable } from '../components/Pressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSfx } from '../audio/AudioProvider';
import { useHaptics } from '../feedback/haptics';
import { PromisePicker } from '../components/PromisePicker';
import { BagButton, BagSheet, type BagRow } from '../components/BagSheet';
import { Coach, Hand, LargeHand, PartnerBar, PartnerRow, SWEEP_MS, SpadesBrokenStamp, TableScene, SoloTopBar, TopBar, YouLine, YouPanel, handLayout, seatInfo, type CallStampInfo } from '../components/Table';
import { CallPrompt, CallVerdict } from '../components/CallBar';
import { BreakdownLines } from '../components/ScoreBreakdown';
import { ColumnWidthProvider, useColumnWidth, useLayout } from '../components/Scaled';
import { PLAY_CHROME, largeHandRow, playBudget } from '../components/geometry';
import { InkLine } from '../components/sheets';
import { Avatar, Bar, BtnP, BtnS, MiniCard, Pill, Pix, Screen, Sheet, T, Toast, ItemIcon, preloadPortraits } from '../components/ui';
import { IMAGES } from '../assets/images';
import { partnerById } from '../constants/partners';
import { effectiveStats, itemById, partnerFirstName } from '../constants/items';
import { coachHint } from '../engine/coach';
import { castById } from '../constants/cast';
import { COLORS } from '../constants/theme';
import { useApp } from '../state/store';
import { LEFT, PARTNER, RIGHT, YOU, applyClover, applyCloak, applySunglasses, challengeLie, legalForTurn, nextDeal, playAiTurn, playCard, playerCatchChance, setPlayerPromise, soloStandings, strictLegalForTurn, type GameState } from '../engine/game';
import { extrasCostPer10, houseRulesSummary, isStandardRules } from '../constants/houseRules';
import { SUIT_NAME, rankLabel, sortHand, type Card, type Suit } from '../engine/cards';
import {
  accentForSeat,
  analyzeCompletedRound,
  analyzeLivePlays,
  castIdForSeat,
  dealTalk,
  lineForDealTalk,
  lineForTalk,
  shouldShowTalk,
  talkMood,
  talkRoundKey,
  type TalkEvent,
} from '../engine/talk';
import type { TalkTrigger } from '../constants/tableTalk';
import { loseFloor } from '../engine/scoring';

// Pause before each computer player's card — short enough to keep games moving,
// long enough to see who played what.
const AI_DELAY_MS = 450;
// How long a table-talk yell stays up: long enough to read at a glance
// without the next round playing under it for long.
const TALK_MS = 2400;
// How long the bluff verdict banner stays up before play resumes. The
// caught-you banner gets longer: it has to land while you pick a fair card.
const CALL_RESULT_MS = 2800;
const CAUGHT_RESULT_MS = 4200;
const fmt = (n: number) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);

/** "7 of clubs", "Ace of spades" — a card in plain words. */
const cardWords = (c: Card): string => {
  const r = rankLabel(c.rank);
  const word = r === 'A' ? 'Ace' : r === 'K' ? 'King' : r === 'Q' ? 'Queen' : r === 'J' ? 'Jack' : r;
  return `${word} of ${SUIT_NAME[c.suit]}`;
};

/** Your hand face down, for the blind go-zero choice. Same layout as Hand. */
const FaceDownHand: React.FC<{ count: number; large?: boolean; singleRow?: boolean }> = ({ count, large, singleRow }) => {
  const col = useColumnWidth();
  const { wide } = useLayout();
  const lay = handLayout(count, col, { large, wide, singleRow });
  return (
    <View style={{ height: lay.height, width: col, alignSelf: 'center' }} accessibilityLabel="Your cards are face down">
      {Array.from({ length: count }).map((_, i) => {
        return (
          <View
            key={i}
            style={{
              position: 'absolute',
              ...lay.pos(i),
              width: lay.cw,
              height: lay.ch,
              borderWidth: 3,
              borderColor: COLORS.ink,
              borderRadius: 5,
              backgroundColor: '#fff4e2',
              overflow: 'hidden',
              boxShadow: `0 3px 0 ${COLORS.ink}`,
            }}
          >
            {[0, 1, 2, 3].map((r) => (
              <View key={r} style={{ height: 10, marginTop: r === 0 ? 8 : 10, backgroundColor: '#d9483b' }} />
            ))}
          </View>
        );
      })}
    </View>
  );
};

/** The reminder pill pops when spades open, as the stamp drops into it. */
const PopIn: React.FC<{ delay: number; reducedMotion: boolean; children: React.ReactNode }> = ({ delay, reducedMotion, children }) => {
  const [v] = useState(() => new Animated.Value(reducedMotion || delay === 0 ? 1 : 0));
  useEffect(() => {
    if (reducedMotion || delay === 0) return undefined;
    const a = Animated.sequence([Animated.delay(delay), Animated.timing(v, { toValue: 1, duration: 260, easing: Easing.out(Easing.back(2.4)), useNativeDriver: true })]);
    a.start();
    return () => a.stop();
    // Only on mount: the pop is for the moment spades open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Animated.View style={{ opacity: v.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }}>
      {children}
    </Animated.View>
  );
};

export default function Game() {
  const { game, setGame, finishGame, profile, settings, spendMirror, spendClover, spendShades, spendCloak } = useApp();
  // Short screens (phone browsers with their toolbars) get a tighter table.
  const winH = useWindowDimensions().height;
  const insets = useSafeAreaInsets();
  const { wide, playW, landscape, width: winW } = useLayout();
  const short = winH < 760;
  const tiny = winH < 620;
  const [hint, setHint] = useState<string | null>(null);
  // Easy games: "Ask your partner" suggestion popup.
  const [askOpen, setAskOpen] = useState(false);
  const [sheet, setSheet] = useState<null | 'pause' | 'quit' | 'peek' | 'bag'>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const sideScrollRef = useRef<ScrollViewInstance>(null);
  // Landscape: the tallest bottom-corner box (coach line, or pills and
  // your line), so the board scales to clear it.
  const [landCorners, setLandCorners] = useState({ left: 56, right: 66 });
  const landCornerH = Math.max(landCorners.left, landCorners.right);
  const cornerLayout = (side: 'left' | 'right', h: number) => {
    const r = Math.ceil(h / 4) * 4;
    setLandCorners((c) => (c[side] === r ? c : { ...c, [side]: r }));
  };
  const [dismissedChallengeId, setDismissedChallengeId] = useState(0);
  // Blind go zero (house rule): each deal starts with your hand face down
  // until you look at your cards or promise zero blind.
  const [looked, setLooked] = useState(false);
  const lookedDealRef = useRef<string | null>(null);
  useEffect(() => {
    if (!game) return;
    const key = `${game.seed}:${game.dealNumber}`;
    if (lookedDealRef.current !== key) {
      lookedDealRef.current = key;
      setLooked(false);
    }
  }, [game]);
  const playSfx = useSfx();
  const buzz = useHaptics();
  const finishedRef = useRef(false);
  const lastRoundRef = useRef<string | null>(null);
  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearBannerTimer = useCallback(() => {
    if (bannerTimerRef.current) {
      clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = null;
    }
  }, []);
  const clearBanner = useCallback(() => {
    clearBannerTimer();
    setBanner(null);
  }, [clearBannerTimer]);
  const scheduleBannerClear = useCallback(() => {
    clearBannerTimer();
    bannerTimerRef.current = setTimeout(() => {
      bannerTimerRef.current = null;
      setBanner(null);
    }, 0);
  }, [clearBannerTimer]);
  useEffect(() => clearBannerTimer, [clearBannerTimer]);

  // Warm this game's portraits (all moods) so mood switches never flash
  // the empty frame while a portrait loads.
  const preloadedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!game) return;
    const key = `${game.partnerId}:${game.opponents.join(',')}`;
    if (preloadedRef.current === key) return;
    preloadedRef.current = key;
    preloadPortraits([
      castById(game.partnerId).portrait,
      castById(game.opponents[0]).portrait,
      castById(game.opponents[1]).portrait,
    ]);
  }, [game]);

  // Show the won round briefly after each round completes. The timer lives
  // in a ref (like table talk) so a game-state change cannot cancel it and
  // strand the banner into the next deal.
  useEffect(() => {
    if (!game) {
      lastRoundRef.current = null;
      scheduleBannerClear();
      return;
    }
    const key = game.lastRoundPlays.length > 0 ? `${game.dealNumber}-${game.wonRounds.join('')}` : null;
    if (!key) {
      lastRoundRef.current = null;
      scheduleBannerClear();
      return;
    }
    const callPromptOpen =
      !!game.challengeable && game.challengeable.id !== dismissedChallengeId;
    if (key === lastRoundRef.current && banner && !callPromptOpen && !bannerTimerRef.current) {
      // The call was answered or let go: now the round can clear.
      bannerTimerRef.current = setTimeout(() => {
        bannerTimerRef.current = null;
        setBanner(null);
      }, 1100);
    }
    if (key !== lastRoundRef.current) {
      lastRoundRef.current = key;
      const w = game.lastRoundWinner;
      if (w === YOU || w === PARTNER) buzz('round');
      setBanner(
        w === YOU
          ? 'You took the round.'
          : w === PARTNER
            ? `${partnerFirstName(game.partnerId)} takes it.`
            : `${castById(game.opponents[w === LEFT ? 0 : 1]).short} took the round.`,
      );
      clearBannerTimer();
      // A bluff on the last card of the round: hold the finished round on
      // the table until the player calls it or lets it go. Clearing on the
      // sweep timer took the cards away before they could answer.
      if (!callPromptOpen) {
        bannerTimerRef.current = setTimeout(() => {
          bannerTimerRef.current = null;
          setBanner(null);
        }, settings.reducedMotion ? 600 : SWEEP_MS.wait + SWEEP_MS.gather + SWEEP_MS.hold + SWEEP_MS.exit + 60);
      }
    }
  }, [game, banner, dismissedChallengeId, settings.reducedMotion, buzz, scheduleBannerClear, clearBannerTimer]);

  // Spades broken: the first spade of a deal slams down with a stamp and
  // a jolt of the table. Not under Lead spades anytime (no such moment).
  const [spadeStamp, setSpadeStamp] = useState(0);
  // undefined until the screen first sees the game, so resuming a deal
  // where spades are already open doesn't stamp it again.
  const brokenRef = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (!game || game.rules.leadSpadesAnytime) return undefined;
    const key = game.spadesBroken ? `${game.dealNumber}` : null;
    if (brokenRef.current === undefined) {
      brokenRef.current = key;
      return undefined;
    }
    if (!key) {
      brokenRef.current = null;
      return undefined;
    }
    if (brokenRef.current === key) return undefined;
    const fresh = brokenRef.current === null && game.phase === 'play';
    brokenRef.current = key;
    if (!fresh) return undefined;
    setSpadeStamp((n) => n + 1);
    return undefined;
  }, [game]);
  useEffect(() => {
    if (!spadeStamp) return undefined;
    const t = setTimeout(() => setSpadeStamp(0), 1500);
    return () => clearTimeout(t);
  }, [spadeStamp]);

  // The Private Eye caught a lie: the card came back. The moment plays
  // out at the table (overlay, long haptic, bubbles); the sequence is
  // scheduled after showTalk below.
  const lastCaughtRef = useRef(0);
  const caughtTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  // Table talk: the crew yells on big moments (first spade, a save, a
  // steal, go-zero danger, a streak). One yell per round unless a bigger
  // moment replaces it. Detection is pure (engine/talk.ts); this owns the
  // showing, the timing, and the cap.
  const [talk, setTalk] = useState<{
    seat: number;
    trigger: TalkTrigger;
    text: string;
    speakerName: string;
    accent?: string;
    id: string;
  } | null>(null);
  const prevGameRef = useRef<GameState | null>(null);
  const shownTalkRef = useRef<{ roundKey: string; priority: number } | null>(null);
  const talkTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearTalkTimer = useCallback(() => {
    if (talkTimerRef.current) {
      clearTimeout(talkTimerRef.current);
      talkTimerRef.current = null;
    }
  }, []);
  const showTalk = useCallback(
    (g: GameState, ev: TalkEvent, durationMs: number) => {
      const roundKey = talkRoundKey(g.dealNumber, ev.roundIndex);
      if (!shouldShowTalk(shownTalkRef.current, ev, roundKey)) return;
      shownTalkRef.current = { roundKey, priority: ev.priority };
      const cast = castById(castIdForSeat(g, ev.seat));
      setTalk({
        seat: ev.seat,
        trigger: ev.trigger,
        text: lineForTalk(g, ev),
        speakerName: cast.name,
        accent: accentForSeat(g, ev.seat),
        id: `${roundKey}-${ev.trigger}-${ev.priority}`,
      });
      clearTalkTimer();
      talkTimerRef.current = setTimeout(() => setTalk(null), durationMs);
    },
    [clearTalkTimer],
  );

  // Opponent-lie moments: the Eye's auto-catch, a retroactive exposure,
  // and Kay getting caught. Each fires once per id.
  const lastPeCatchRef = useRef(0);
  const lastExposedRef = useRef(0);
  const lastKayCaughtRef = useRef(0);
  const lastCherylCaughtRef = useRef(0);
  const [callResult, setCallResult] = useState<{ good: boolean; title: string; text: string; card: Card | null; ledSuit: Suit | null; points: string | null; stamp?: CallStampInfo | null } | null>(null);
  const [callBarH, setCallBarH] = useState(50);
  const lastCaughtLieIdRef = useRef(0);
  const callResultTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!game) return;
    const suitName = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' } as const;
    const show = (text: string, good: boolean, card: Card | null = null, ledSuit: Suit | null = null) => {
      setCallResult({ good, title: text, text: '', card, ledSuit, points: good ? '+10' : '-10' });
      if (callResultTimerRef.current) clearTimeout(callResultTimerRef.current);
      callResultTimerRef.current = setTimeout(() => setCallResult(null), CALL_RESULT_MS);
    };
    if (game.peCatch && game.peCatch.id !== lastPeCatchRef.current) {
      lastPeCatchRef.current = game.peCatch.id;
      const bluffer = castById(castIdForSeat(game, game.peCatch.seat));
      buzz('round');
      show(`Private Eye caught ${bluffer.short}!`, true, game.peCatch.card, game.peCatch.card.suit === 'S' ? null : game.peCatch.card.suit);
    } else if (game.exposedLie && game.exposedLie.id !== lastExposedRef.current) {
      lastExposedRef.current = game.exposedLie.id;
      const bluffer = castById(castIdForSeat(game, game.exposedLie.seat));
      buzz('round');
      show(`Proved: ${bluffer.short} bluffed ${suitName[game.exposedLie.suit]}!`, true);
    } else if (game.kayCaught && game.kayCaught.id !== lastKayCaughtRef.current) {
      lastKayCaughtRef.current = game.kayCaught.id;
      buzz('nope');
      show('They caught Little Kay!', false, game.kayCaught.card, null);
    } else if (game.cherylCaught && game.cherylCaught.id !== lastCherylCaughtRef.current) {
      lastCherylCaughtRef.current = game.cherylCaught.id;
      buzz('nope');
      show('They caught Ms. Cheryl!', false, game.cherylCaught.card, null);
    } else if (game.caughtLie && game.caughtLie.id !== lastCaughtLieIdRef.current) {
      lastCaughtLieIdRef.current = game.caughtLie.id;
      buzz('caught');
      setCallResult({
        good: false,
        title: 'Caught bluffing! Play a fair card.',
        text: `${game.partnerId === 'privateeye' || game.opponents.includes('privateeye') ? 'The Private Eye caught you bluffing.' : 'They caught you bluffing.'} The card goes back: play a fair one.`,
        card: game.caughtLie.card,
        ledSuit: null,
        points: '-10',
      });
      if (callResultTimerRef.current) clearTimeout(callResultTimerRef.current);
      callResultTimerRef.current = setTimeout(() => setCallResult(null), CAUGHT_RESULT_MS);
    }
  }, [game, clearBannerTimer]);

  // Caught-lie sequence: the Eye yells "Caught you!", then "Redraw".
  useEffect(() => {
    if (!game?.caughtLie || game.caughtLie.id === lastCaughtRef.current) return;
    lastCaughtRef.current = game.caughtLie.id;
    const g = game;
    const cl = g.caughtLie;
    if (!cl) return;
    const catchId = cl.id;
    const peSeat = cl.byPartner ? PARTNER : g.opponents[0] === 'privateeye' ? LEFT : g.opponents[1] === 'privateeye' ? RIGHT : null;
    if (peSeat === null) return;
    // Solo: the across opponent makes no comments, caught-lie lines included.
    if (g.solo && peSeat === PARTNER) return;
    const say = (seat: number, trigger: TalkTrigger, text: string, dur: number) => {
      const cast = castById(castIdForSeat(g, seat));
      setTalk({ seat, trigger, text, speakerName: cast.name, accent: accentForSeat(g, seat), id: `caught-${catchId}-${trigger}-${seat}` });
      clearTalkTimer();
      talkTimerRef.current = setTimeout(() => setTalk(null), dur);
    };
    const timers: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms));
    at(0, () => say(peSeat, 'caughtYou', lineForTalk(g, { seat: peSeat, trigger: 'caughtYou', priority: 99, roundIndex: 0 }), 1700));
    at(1800, () =>
      say(peSeat, 'redraw', `The ${cardWords(cl.card)} goes back. Redraw, fair this time.`, 2000),
    );
    caughtTimersRef.current = timers;
    return () => {
      timers.forEach(clearTimeout);
    };
  }, [game, clearTalkTimer]);

  useEffect(() => {
    const prev = prevGameRef.current;
    prevGameRef.current = game;
    if (!game) {
      shownTalkRef.current = null;
      clearTalkTimer();
      return;
    }
    if (!settings.tableTalk) {
      clearTalkTimer();
      return;
    }
    if (game.phase === 'promise') {
      // Nobody talks while promises are being made.
      clearTalkTimer();
      return;
    }
    if (game.phase !== 'play') {
      clearTalkTimer();
      return;
    }
    if (!prev || prev.dealNumber !== game.dealNumber) return;
    if (game.rounds.length > prev.rounds.length) {
      const ev = analyzeCompletedRound({
        plays: game.lastRoundPlays,
        promises: game.promises,
        quietOpponents: game.difficulty === 'hard' || game.difficulty === 'expert',
        solo: game.solo,
        blindZeros: game.blindZeros,
        wonRounds: game.wonRounds,
        roundIndex: game.rounds.length - 1,
      });
      if (ev) showTalk(game, ev, TALK_MS);
    } else if (game.currentPlays.length > prev.currentPlays.length) {
      const ev = analyzeLivePlays({
        plays: game.currentPlays,
        promises: game.promises,
        quietOpponents: game.difficulty === 'hard' || game.difficulty === 'expert',
        solo: game.solo,
        blindZeros: game.blindZeros,
        wonRounds: game.wonRounds,
        roundIndex: game.rounds.length,
      });
      if (ev) showTalk(game, ev, TALK_MS);
    }
  }, [game, settings.tableTalk, showTalk, clearTalkTimer]);

  useEffect(() => clearTalkTimer, [clearTalkTimer]);

  // End of a deal (and of the game): success if your side made its promise
  // or won the game, error if not. Once per deal.
  const dealBuzzRef = useRef<string | null>(null);
  useEffect(() => {
    if (!game || (game.phase !== 'dealScore' && game.phase !== 'gameOver') || !game.lastDeal) return;
    const key = `${game.dealNumber}-${game.phase}`;
    if (dealBuzzRef.current === key) return;
    dealBuzzRef.current = key;
    if (game.phase === 'gameOver') buzz(game.winner === 'us' ? 'won' : 'lost');
    else buzz(game.lastDeal.usWon >= game.lastDeal.usPromise ? 'made' : 'missed');
  }, [game, buzz]);

  // Settings opens on top of the table; the game waits until you come back.
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  // AI turns, one at a time, paused while the round banner or a sheet shows.
  // While an opponent's off-suit play can be challenged, the next AI play
  // waits 2.6s so the Call it! button is actually tappable. The pause
  // applies to honest off-suit plays too, so it never leaks whether the
  // play was a lie.
  useEffect(() => {
    const promptOpen = !!game?.challengeable && game.challengeable.id !== dismissedChallengeId;
    if (!game || game.phase !== 'play' || game.turnSeat === YOU || banner || sheet || callResult || promptOpen || !focused) return undefined;
    const t = setTimeout(() => setGame(playAiTurn(game)), AI_DELAY_MS);
    return () => clearTimeout(t);
  }, [game, banner, sheet, callResult, dismissedChallengeId, focused, setGame]);

  // Card sound whenever anyone plays a card (a hand gets smaller).
  const cardsInHands = game ? game.hands.reduce((n, h) => n + h.length, 0) : 0;
  const prevCardsRef = useRef(cardsInHands);
  useEffect(() => {
    if (cardsInHands < prevCardsRef.current) playSfx('card');
    prevCardsRef.current = cardsInHands;
  }, [cardsInHands, playSfx]);

  useEffect(() => {
    if (!hint) return undefined;
    const t = setTimeout(() => setHint(null), 2200);
    return () => clearTimeout(t);
  }, [hint]);

  if (!game) {
    return (
      <Screen contentStyle={{ paddingTop: 40, gap: 12 }}>
        <T x size={15}>
          No game in progress.
        </T>
        <BtnP label="BACK TO HOME" size={12} onPress={() => router.replace('/')} />
      </Screen>
    );
  }

  const partner = partnerById(game.partnerId);
  // Solo across seat can be a neighbour: name/portrait from the full cast.
  const across = castById(game.partnerId);
  const first = game.solo ? across.short : partnerFirstName(partner.id);
  const soloName = (seat: number) =>
    seat === YOU ? 'You' : seat === PARTNER ? across.name : castById(game.opponents[seat === LEFT ? 0 : 1]).name;
  const standings = game.solo ? soloStandings(game.soloScores) : [];
  const placeWord = (n: number) => (n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : '4th');
  // A yell shows only while the table is up: not under a sheet, not on the
  // deal-score sheet, and never when table talk is switched off.
  const visibleTalk =
    talk && settings.tableTalk && !sheet && !(game.solo && talk.seat === PARTNER) && (game.phase === 'play' || game.phase === 'promise') ? talk : null;
  const myHand = sortHand(game.hands[YOU]);
  const myTurn = game.phase === 'play' && game.turnSeat === YOU && !banner;
  // Caught lying: the card came back and only a card that follows the
  // plain rules may be played now. The hand lights those cards up; the
  // sunglasses stay on for later rounds.
  const caughtFresh = myTurn && game.caughtLie !== null;
  const legal = myTurn ? (caughtFresh ? strictLegalForTurn(game) : legalForTurn(game)) : [];
  const isLegal = (c: Card) => (myTurn ? legal.some((l) => l.suit === c.suit && l.rank === c.rank) : null);
  const ledSuit = game.currentPlays.length > 0 ? game.currentPlays[0].card.suit : null;
  const plays = banner && game.lastRoundPlays.length > 0 ? game.lastRoundPlays : game.currentPlays;
  // While a last-card bluff waits on your call, hold the finished round
  // on the table: no sweep until you answer.
  const callHoldingRound =
    !!banner && !!game.challengeable && game.challengeable.id !== dismissedChallengeId;
  const winnerSeat = banner && !callHoldingRound ? game.lastRoundWinner : null;
  const dealDone = game.phase === 'dealScore' || game.phase === 'gameOver';
  const thinking = (s: number) => game.phase === 'play' && !banner && game.turnSeat === s;
  const d = game.lastDeal;
  const usMade = d ? d.usWon >= d.usPromise : false;
  const partnerMoodBase: 'happy' | 'neutral' | 'wince' = dealDone && d ? (usMade ? 'happy' : 'wince') : winnerSeat === PARTNER || winnerSeat === YOU ? 'happy' : 'neutral';
  // While someone yells, their face matches the yell.
  const talkMoodFor = (seat: number): 'happy' | 'wince' | null => (visibleTalk && visibleTalk.seat === seat && !dealDone ? talkMood(visibleTalk.trigger) : null);
  const partnerMood: 'happy' | 'neutral' | 'wince' =
    talkMoodFor(PARTNER) ?? partnerMoodBase;
  const roundsPlayed = game.wonRounds.reduce((a, b) => a + b, 0);
  // Shared-game challenges lock the Shed: one-use items would change the
  // cards or the information mid-game, and the cards are the promise.
  const inChallenge = !!game.challenge;
  const canPeek = !inChallenge && profile.mirror > 0 && game.phase === 'play' && !banner;
  // Lucky Clover: before you promise, once per deal; redeals you a stronger hand.
  const canClover = !inChallenge && profile.clover > 0 && game.phase === 'promise' && !game.cloverUsed && game.promises[YOU] === null;
  const playClover = () => {
    const next = applyClover(game);
    if (next === game) return;
    // Reshuffled and redealt; the new hand just appears (no "what changed").
    // The partner's promise may have changed with the new hands: let them
    // yell their new promise.
    spendClover();
    playSfx('card');
    buzz('made');
    setGame(next);
  };
  // Sneaky Sunglasses: once per deal, any time before the deal ends.
  const canShades = !inChallenge && profile.shades > 0 && !game.shades && !game.cloak && game.liesEnabled && (game.difficulty === 'hard' || game.difficulty === 'expert') && (game.phase === 'promise' || game.phase === 'play');
  const putOnShades = () => {
    const next = applySunglasses(game);
    if (next === game) return;
    spendShades();
    buzz('made');
    setHint(null);
    setGame(next);
  };
  // Shadow Cloak: once per deal, your lies cannot be caught at all.
  const canCloak = !inChallenge && profile.cloak > 0 && !game.cloak && game.liesEnabled && (game.difficulty === 'hard' || game.difficulty === 'expert') && (game.phase === 'promise' || game.phase === 'play');
  const putOnCloak = () => {
    const next = applyCloak(game);
    if (next === game) return;
    spendCloak();
    buzz('made');
    setHint(null);
    setGame(next);
  };
  // On Hard/Expert your cards are not locked: an off-suit lie risks the
  // catch. The risk is stated on the sunglasses button before you commit;
  // once the shades are on, a small icon chip carries the state (the
  // words live in its accessibility label, not on screen).
  const catchPct = Math.round(playerCatchChance(game) * 100);
  // One-use items live in the Bag: one button beside your info opens a
  // sheet listing each item, its stock, and one action.
  const lieGame = game.liesEnabled && (game.difficulty === 'hard' || game.difficulty === 'expert');
  const bagRows: BagRow[] = [
    ...(lieGame
      ? [
          {
            id: 'cloak',
            name: 'Shadow Cloak',
            effect: "Your bluffs can't be caught this deal.",
            count: profile.cloak,
            state: game.cloak ? ('on' as const) : canCloak ? ('usable' as const) : ('blocked' as const),
            reason: game.cloak || canCloak ? undefined : profile.cloak === 0 ? 'None left' : 'Next deal',
            actionLabel: game.cloak ? 'On this deal' : 'Put on',
            onUse: putOnCloak,
            testID: 'bag-use-cloak',
          },
        ]
      : []),
    {
      id: 'mirror',
      name: "Cheater's Mirror",
      effect: "One look at everyone's cards.",
      count: profile.mirror,
      state: canPeek ? ('usable' as const) : ('blocked' as const),
      reason: canPeek ? undefined : profile.mirror === 0 ? 'None left' : banner ? 'Wait for the next round' : 'During play only',
      actionLabel: 'Peek',
      onUse: () => {
        // Spend now so the stock is settled, then close the bag and open
        // the peek sheet a beat later: swapping two Modals in one commit
        // can drop the second on iOS.
        spendMirror();
        setSheet(null);
        setTimeout(() => setSheet('peek'), 320);
      },
      testID: 'bag-use-peek',
    },
    ...(lieGame
      ? [
          {
            id: 'shades',
            name: 'Sneaky Sunglasses',
            effect: 'Half as likely to be caught bluffing.',
            count: profile.shades,
            state: game.shades ? ('on' as const) : canShades ? ('usable' as const) : ('blocked' as const),
            reason: game.shades || canShades ? undefined : game.cloak ? 'Not with the Cloak on' : profile.shades === 0 ? 'None left' : 'Next deal',
            actionLabel: game.shades ? 'On this deal' : 'Put on',
            onUse: putOnShades,
            testID: 'bag-use-shades',
          },
        ]
      : []),
    {
      id: 'clover',
      name: 'Lucky Clover',
      effect: 'Redeal for a stronger hand.',
      count: profile.clover,
      state: canClover ? ('usable' as const) : ('blocked' as const),
      reason: canClover ? undefined : profile.clover === 0 ? 'None left' : game.cloverUsed ? 'Used this deal' : 'Only before you promise',
      actionLabel: 'Redeal',
      onUse: () => {
        playClover();
        setSheet(null);
      },
      testID: 'bag-use-clover',
    },
  ];
  // Call it!: an opponent's off-suit play waits on your answer. The
  // question docks where your YOU line sits, so the board stays in view.
  const ch = game.challengeable;
  const callOpen = !!ch && game.phase === 'play' && ch.id !== dismissedChallengeId;
  const callWho = ch ? castById(castIdForSeat(game, ch.seat)) : null;
  const callLedSeat = ch ? (game.currentPlays.length > 0 ? game.currentPlays[0].seat : game.lastRoundPlays[0]?.seat ?? ch.seat) : 0;
  const onCallIt = () => {
    if (!ch || !callWho) return;
    const next = challengeLie(game);
    const suitWord = SUIT_NAME[ch.ledSuit];
    const stamp: CallStampInfo = { seat: ch.seat, card: ch.card, kind: 'caught', id: ch.id };
    if (next.challengeBonus.us > game.challengeBonus.us) {
      buzz('round');
      setCallResult({ good: true, title: `Caught! ${callWho.short} had ${suitWord}`, text: 'The card goes back and they play again.', card: ch.card, ledSuit: ch.ledSuit, points: '+10', stamp });
    } else {
      buzz('nope');
      setCallResult({ good: false, title: `Honest! ${callWho.short} had no ${suitWord}`, text: 'No bluff. That one was honest.', card: ch.card, ledSuit: ch.ledSuit, points: '-10', stamp: { ...stamp, kind: 'honest' } });
    }
    if (callResultTimerRef.current) clearTimeout(callResultTimerRef.current);
    callResultTimerRef.current = setTimeout(() => setCallResult(null), CALL_RESULT_MS);
    setGame(next);
  };
  const callBar = callOpen && ch && callWho ? (
    <CallPrompt
      name={callWho.short}
      stem={callWho.portrait}
      played={ch.card.suit}
      led={ch.ledSuit}
      onCall={onCallIt}
      onLetGo={() => setDismissedChallengeId(ch.id)}
    />
  ) : callResult ? (
    <CallVerdict good={callResult.good} points={callResult.points} title={callResult.title} text={callResult.text} onDismiss={() => setCallResult(null)} />
  ) : null;
  const bagUsable = bagRows.filter((r) => r.state === 'usable').length;
  const bagButton = !inChallenge && (game.phase === 'promise' || game.phase === 'play') ? <BagButton usable={bagUsable} onPress={() => setSheet('bag')} /> : null;
  const bagLieLine = game.cloak
    ? { text: 'Your bluffs: uncatchable this deal', dark: true }
    : lieGame
      ? { text: `Your bluffs: catch risk ${catchPct}%${game.shades ? ' (sunglasses on)' : ''}` }
      : { text: 'Straight game: your cards follow the rules' };

  // Height budget for the play screen: every bar gets its real height
  // first (safe-area inset and scroll padding included), the table
  // takes what is left, and spare height splits above the table and
  // above the hand. Phones get the compact you-line above the hand so
  // the whole column fits without scrolling; wide screens keep the
  // panel below the hand and the exact pre-existing numbers.
  // Phones: "Table A" (slim partner bar, taller board) always; "Table B"
  // (one scrolling row of large cards, tap-again-to-play) when Large cards
  // is on. Wide screens keep their own layout. Landscape phones have no
  // height for Table B's suit tabs, so Large cards there is the one-row
  // hand with bigger cards.
  const largePhone = settings.cardSize === 'large' && !wide && !landscape;
  const handHeight = (roomy: boolean) =>
    largePhone
      ? largeHandRow(Array.from({ length: 13 }, () => 'S')).height
      : handLayout(13, playW, { large: settings.cardSize === 'large', wide, roomy }).height;
  // Hard and Expert: no training wheels. The rule pills ("Spades beat
  // everything", "No spade has been played yet") and the turn line
  // ("Your turn — play a club") are hidden, and their height goes to the
  // table. Action buttons (Sunglasses, Peek) stay. A refused card still
  // gets its reason, as a short toast.
  const hideGuides = game.difficulty === 'hard' || game.difficulty === 'expert';
  const pillItems = (!hideGuides && profile.gamesPlayed < 3 ? 1 : 0) + (!hideGuides && !game.rules.leadSpadesAnytime ? 1 : 0);
  const pillsBase = tiny ? 32 : 36;
  // The caught-lie callout takes room from the table, not from the hand.
  // (Measured at 390 wide: three text blocks plus padding run ~160.)
  const calloutH = 0;
  const pillsH = (pillItems === 0 ? 8 : pillsBase + (pillItems >= 3 && playW < 430 ? 32 : 0)) + calloutH;
  const budgetFor = (handH: number) =>
    playBudget({
    height: winH,
    playW,
    handH,
    wide,
    insetsTop: insets.top,
    insetsBottom: insets.bottom,
    pillsH,
    narrowTopBar: playW < 390,
    wideCoachReserved: hideGuides ? 0 : 64,
    wideCoachFixed: hideGuides ? 0 : 68,
    coachH: hideGuides ? 0 : undefined,
    extra: wide ? 24 : 0,
    bottomPad: wide ? 12 : undefined,
    slimPartner: !wide,
    tallTable: !wide,
    // Tall phones: let the board keep growing so no beige band is left.
    maxSceneH: PLAY_CHROME.tableSceneMaxHRoomy,
  });
  // Tall phone with spare height: bigger normal cards, as long as the
  // board still stays big (≥ 330 scene units) and everything fits.
  // Otherwise the classic card size, and the board takes the spare.
  const roomyBudget = !wide && !largePhone ? budgetFor(handHeight(true)) : null;
  const roomyHand = !!roomyBudget && roomyBudget.fits && roomyBudget.sceneH >= 330;
  const handH = handHeight(roomyHand);
  const budget = roomyHand && roomyBudget ? roomyBudget : budgetFor(handH);
  const playSpacer = budget.spacer;
  // Spare height normally splits above the table and above the hand. With
  // the guides hidden (Hard / Expert) the table stays snug under your
  // partner and all the spare goes above the hand, so no empty band opens
  // over the board.
  const spacerAboveTable = hideGuides ? Math.min(playSpacer, 6) : playSpacer;
  const spacerAboveHand = 2 * playSpacer - spacerAboveTable;

  // Free height between the bottom of the played cards and the YOU line:
  // spare spacer, the pills row, and the board's art below the card slots
  // (your card's slot ends at 240 in the 252-unit layer).
  const sceneScale = budget.tableH / budget.sceneH;
  const belowCards = budget.tableH - ((budget.sceneH - 252) / 2 + 240) * sceneScale;
  const callBarUp = spacerAboveHand + pillsH + belowCards >= callBarH - 40;

  const onTapCard = (card: Card) => {
    if (!myTurn) return;
    if (!isLegal(card)) {
      buzz('nope');
      if (caughtFresh) {
        setHint(`${game.partnerId === 'privateeye' || game.opponents.includes('privateeye') ? 'The Private Eye is watching.' : 'They are watching.'} Play a card that follows the rules.`);
      } else if (ledSuit && game.hands[YOU].some((c) => c.suit === ledSuit)) {
        setHint(`You have a ${SUIT_NAME[ledSuit].slice(0, -1)} — play a ${SUIT_NAME[ledSuit].slice(0, -1)} first.`);
      } else if (ledSuit === null && card.suit === 'S' && !game.spadesBroken) {
        setHint('You can’t start with a spade yet — no spade has been played.');
      } else {
        setHint('That card can’t be played right now.');
      }
      return;
    }
    setHint(null);
    buzz('card');
    setGame(playCard(game, YOU, card));
  };

  const leftCast = castById(game.opponents[0]);
  const rightCast = castById(game.opponents[1]);
  const seatName = (s: number) => (s === YOU ? 'You' : s === LEFT ? leftCast.short : s === PARTNER ? first : rightCast.short);
  // Opponents smile when their side takes the round or makes its promise.
  const oppMood = (s: number): 'happy' | 'neutral' | 'wince' =>
    talkMoodFor(s) ??
    (dealDone && d ? (d.themWon >= d.themPromise ? 'happy' : 'wince') : winnerSeat === s || winnerSeat === (s === LEFT ? RIGHT : LEFT) ? 'happy' : 'neutral');
  // Deal-score quotes: your partner and one opponent react to the deal.
  const dealQuotes =
    settings.tableTalk && d
      ? (() => {
          const dt = dealTalk(d, game.wonRounds);
          const oppCast = castById(castIdForSeat(game, dt.oppSeat));
          return {
            partnerText: lineForDealTalk(game, PARTNER, dt.partnerTrigger),
            oppText: lineForDealTalk(game, dt.oppSeat, dt.oppTrigger),
            oppName: oppCast.name,
            oppAccent: accentForSeat(game, dt.oppSeat),
          };
        })()
      : null;
  let status = '';
  if (game.phase === 'promise') status = game.rules.blindGoZero && !looked ? 'Go zero blind, or look at your cards' : 'Make your promise';
  else if (banner) status = banner;
  else if (dealDone) status = `Deal ${game.dealNumber} done`;
  else if (game.turnSeat === YOU)
    status =
      game.currentPlays.length === 0
        ? 'You start the round — play a card'
        : ledSuit && game.hands[YOU].some((c) => c.suit === ledSuit) && !game.shades
          ? `Your turn — play a ${SUIT_NAME[ledSuit].slice(0, -1)}`
          : 'Your turn — play a card';
  else status = `${seatName(game.turnSeat)} is thinking…`;
  if (caughtFresh) status = 'Play a card that follows the rules.';
  if (hint) status = hint;

  const seeResult = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    finishGame(game);
    router.replace('/result');
  };

  const onNextDeal = () => {
    clearBanner();
    setGame(nextDeal(game));
  };

  // Landscape phone sizes: the hand runs one row across the whole width,
  // and the table takes the height above it (the classic 390×252 board).
  const rowW = winW - insets.left - insets.right;
  // Large cards sideways only when the table still gets 150px above them;
  // on the shortest phones (320 tall) the hand stays normal size.
  const landLarge = settings.cardSize === 'large' && winH - insets.top - insets.bottom - handLayout(13, rowW, { large: true, singleRow: true }).height - 68 >= 150;
  const landHandH = handLayout(13, rowW, { large: landLarge, singleRow: true }).height;
  // Full-screen board (landscape): the scene art runs edge to edge behind
  // everything. The score bar and your partner float in a row across the
  // top, your hand along the bottom, and the 390×252 layer (opponents,
  // cards in play, speech bubbles) scales to the band between them, with
  // the opponents pushed out to the screen's sides.
  const LAND_HUD_H = 60;
  const landBottomPad = Math.max(4, insets.bottom);
  // Layer rows that must clear the floating bars: the opponents' frames
  // start at y 18 (just under the top row), their name tags end near 174
  // (above the coach line and your line in the bottom corners, ~70 tall),
  // and your played card ends at 236 (above the hand).
  const landHudBottom = insets.top + LAND_HUD_H + 4;
  const landHandTop = winH - landBottomPad - landHandH - 4;
  // The corner boxes measure themselves (the coach line can wrap).
  const landCorner = Math.max(56, landCornerH) + 8;
  const fitTags = (landHandTop - landCorner - landHudBottom) / (174 - 16);
  const fitCards = (landHandTop - 4 - landHudBottom) / (236 - 16);
  const landScale = Math.max(0.55, Math.min(Platform.OS === 'web' ? 1.2 : 1.15, fitTags, fitCards));
  // Any height left over is split above and below the layer.
  const landSlack = Math.max(0, Math.min(landHandTop - landCorner - landHudBottom - 158 * landScale, landHandTop - 4 - landHudBottom - 220 * landScale));
  const landLayerTop = (landHudBottom + landSlack / 2) / landScale - 16;
  const landBandTop = landHudBottom;
  const landBandH = landHandTop - landHudBottom;
  const landEdge = (Math.max(insets.left, insets.right) + 4) / landScale;
  // The bottom corners of the board, either side of the cards in play.
  const landCornerW = Math.max(236, Math.round(rowW / 2 - 100 * landScale - 14));
  // The play screen's pieces, shared by the portrait column and the
  // landscape layout (table left, side panel right, hand along the bottom).
  const screenOverlay = (
            <>
          {/* Hard / Expert: no turn line, so a refused card's reason pops up here. */}
          {hideGuides ? <Toast text={hint} bottom={handH + 64} /> : null}
          {/* Easy: ask your partner which card to play, and why. */}
          <Modal transparent visible={askOpen && game.phase === 'play' && game.turnSeat === YOU} animationType="fade" onRequestClose={() => setAskOpen(false)}>
            <View style={{ flex: 1, backgroundColor: COLORS.scrim, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 }}>
              <Pressable sound={false} style={StyleSheet.absoluteFill} onPress={() => setAskOpen(false)} accessibilityLabel="Close" testID="ask-backdrop" />
              {(() => {
                const suggestion = coachHint(game, new Set(['promise', 'round', 'followSuit', 'spades', 'extra', 'goZero', 'partner'] as const), {
                  player: { traits: effectiveStats(partner, itemById(profile.equip[partner.id] ?? '') ?? null), skill: partner.skill },
                  partnerName: first,
                });
                return (
                  <View
                    style={{
                      width: '100%',
                      maxWidth: 394,
                      backgroundColor: COLORS.paper,
                      borderWidth: 4,
                      borderColor: COLORS.ink,
                      borderRadius: 14,
                      boxShadow: `0 6px 0 ${COLORS.ink}`,
                      padding: 18,
                      gap: 10,
                      alignItems: 'center',
                    }}
                    accessibilityViewIsModal
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Avatar stem={partner.portrait} size={52} label={partner.name} />
                      <T px size={13} accessibilityRole="header">
                        {first.toUpperCase()} SAYS
                      </T>
                    </View>
                    {suggestion ? (
                      <>
                        <MiniCard card={suggestion.card} />
                        <T size={14} center>
                          {suggestion.line}
                        </T>
                        <BtnP
                          label="PLAY IT"
                          size={12}
                          onPress={() => {
                            setAskOpen(false);
                            onTapCard(suggestion.card);
                          }}
                          testID="ask-play-it"
                        />
                      </>
                    ) : (
                      <T size={14} center>
                        No strong pick here. Play what feels right.
                      </T>
                    )}
                    <BtnS label="I'll choose" onPress={() => setAskOpen(false)} testID="ask-choose" />
                  </View>
                );
              })()}
            </View>
          </Modal>
          {/* Deal score */}
          <Sheet visible={dealDone && !!d}>
            {d ? (
              <>
                <T px size={14} accessibilityRole="header">
                  Deal {d.deal} done
                </T>
                {game.solo && d.seatPoints ? (
                  <View testID="solo-deal-standings" style={{ gap: 6 }}>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                    {[YOU, LEFT, PARTNER, RIGHT].map((seat) => {
                      const promised = d.seatPromises?.[seat] ?? 0;
                      const b = d.seatBreakdown?.[seat];
                      return (
                      <View key={seat} testID={`solo-breakdown-${seat}`} style={{ flexBasis: '46%', flexGrow: 1, gap: 1 }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 6 }}>
                          <T size={13} x={seat === YOU} style={{ flexShrink: 1 }}>
                            {soloName(seat)}
                          </T>
                          <T x size={13}>{fmt(d.seatPoints![seat])}</T>
                        </View>
                        <T size={12}>
                          Promised {promised === 0 ? 'zero' : promised}, won {d.seatWon[seat]}
                          {b && b.extrasBank > 0 ? ` · ${b.extrasBank} extras banked` : ''}
                        </T>
                        {b ? (
                          <BreakdownLines
                            b={b}
                            size={12}
                            labels={{
                              promise: promised > 0 && d.seatWon[seat] >= promised ? 'Promise made' : 'Promise missed',
                              goZeroBlind: !!d.blindZeros?.[seat],
                            }}
                          />
                        ) : null}
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 6 }}>
                          <T size={12}>Total</T>
                          <T x size={12}>{game.soloScores[seat]}</T>
                        </View>
                      </View>
                      );
                    })}
                    </View>
                    <InkLine />
                    {standings.map((row) => (
                      <View key={row.seat} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                        <T size={14} x={row.seat === YOU}>{placeWord(row.place)} {soloName(row.seat)}</T>
                        <T x size={14}>{row.points}</T>
                      </View>
                    ))}
                    {game.phase === 'gameOver' ? (
                      <T x size={14}>{standings[0]?.seat === YOU ? `You reached ${game.target} first.` : `${soloName(standings[0]?.seat ?? LEFT)} reached ${game.target}.`}</T>
                    ) : null}
                  </View>
                ) : null}
                {!game.solo ? (
                <>
                <T x size={17}>
                  You promised {d.usPromise}, won {d.usWon} — {fmt(d.usPoints)}
                </T>
                {d.usBreakdown ? (
                  <BreakdownLines
                    b={d.usBreakdown}
                    testID="us-breakdown"
                    labels={{ promise: usMade ? 'Promise made' : 'Promise missed', goZeroBlind: !!(d.blindZeros?.[YOU] || d.blindZeros?.[PARTNER]) }}
                  />
                ) : null}
                {d.usBreakdown && d.usBreakdown.extrasBank > 0 ? (
                  <T size={12}>{d.usBreakdown.extrasBank} extras banked. {10 - d.usBreakdown.extrasBank} more and it is −{extrasCostPer10(game.rules.extras)}.</T>
                ) : null}
                </>
                ) : null}
                {!game.solo && !usMade ? <T size={13}>Missed by {d.usPromise - d.usWon} — so close.</T> : null}
                {d.secondWind ? <T size={13}>Sparrow Man&rsquo;s Second Wind: the set penalty is cut in half (up to 20 points).</T> : null}
                {d.nickGift ? <T size={13}>Nick&rsquo;s Gift: one extra round is forgiven, off the pile.</T> : null}
                {d.crowdFavorite ? <T size={13}>Crowd Favorite: the Luchador&rsquo;s spade win scored 5 bonus points.</T> : null}
                {d.beckyExact ? <T size={13}>Right on the Nose: Bronco dug up 5 bonus points for the exact promise.</T> : null}
                {d.cherylPoise ? <T size={13}>Old Pro&rsquo;s Poise: Ms. Cheryl steadied the table, the set penalty drops by 30 points.</T> : null}
                {!game.solo ? (
                <>
                <T x size={17}>
                  They promised {d.themPromise}, won {d.themWon} — {fmt(d.themPoints)}
                </T>
                {d.themBreakdown ? (
                  <BreakdownLines
                    b={d.themBreakdown}
                    testID="them-breakdown"
                    labels={{ promise: d.themWon >= d.themPromise ? 'Promise made' : 'Promise missed', goZeroBlind: !!(d.blindZeros?.[LEFT] || d.blindZeros?.[RIGHT]) }}
                  />
                ) : null}
                </>
                ) : null}
                {!isStandardRules(game.rules) ? <T size={13}>House rules: {houseRulesSummary(game.rules)}.</T> : null}
                {dealQuotes ? (
                  <View style={{ gap: 6 }}>
                    {!game.solo ? (
                    <View style={{ borderLeftWidth: 4, borderColor: accentForSeat(game, PARTNER) ?? COLORS.ink, paddingLeft: 8 }}>
                      <T size={13}>
                        <T x size={13}>
                          {first}:{' '}
                        </T>
                        “{dealQuotes.partnerText}”
                      </T>
                    </View>
                    ) : null}
                    <View style={{ borderLeftWidth: 4, borderColor: dealQuotes.oppAccent ?? COLORS.inkSoft, paddingLeft: 8 }}>
                      <T size={13}>
                        <T x size={13}>
                          {dealQuotes.oppName}:{' '}
                        </T>
                        “{dealQuotes.oppText}”
                      </T>
                    </View>
                  </View>
                ) : null}
                {!game.solo ? (
                  <>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <T x size={12}>
                    You {game.scores.us}
                  </T>
                  <T x size={12}>
                    Them {game.scores.them}
                  </T>
                </View>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <Bar pct={(100 * game.scores.us) / game.target} style={{ flex: 1 }} />
                  <Bar pct={(100 * game.scores.them) / game.target} kind="them" style={{ flex: 1 }} />
                </View>
                  </>
                ) : null}
                {!game.solo && game.phase === 'gameOver' ? (
                  <T x size={14}>
                    {game.winner === 'us'
                      ? game.scores.us >= game.target
                        ? `You reached ${game.target}.`
                        : `They fell to ${loseFloor(game.target)}.`
                      : game.scores.them >= game.target
                        ? `They reached ${game.target}.`
                        : `You fell to ${loseFloor(game.target)}.`}
                  </T>
                ) : null}
                {game.phase === 'gameOver' ? (
                  <BtnP label="SEE RESULT" size={13} onPress={seeResult} testID="see-result" />
                ) : (
                  <BtnP label="NEXT DEAL" size={13} onPress={onNextDeal} testID="next-deal" />
                )}
              </>
            ) : null}
          </Sheet>

          {/* Pause */}
          <Sheet visible={sheet === 'pause'} onClose={() => setSheet(null)}>
            <T px size={14}>
              PAUSED
            </T>
            <BtnP label="RESUME" onPress={() => setSheet(null)} />
            <BtnS
              label="How to Play"
              onPress={() => {
                setSheet(null);
                router.push('/howto');
              }}
            />
            <BtnS label="Quit Game" onPress={() => setSheet('quit')} />
          </Sheet>

          {/* Quit */}
          <Sheet visible={sheet === 'quit'} onClose={() => setSheet('pause')}>
            <T x size={18}>
              Quit this game?
            </T>
            <T size={14}>You won’t earn Coins or XP for it.</T>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <BtnS label="Cancel" onPress={() => setSheet('pause')} />
              </View>
              <View style={{ flex: 1 }}>
                <BtnS
                  label="Quit"
                  danger
                  onPress={() => {
                    setSheet(null);
                    setGame(null);
                    router.replace('/');
                  }}
                />
              </View>
            </View>
          </Sheet>

          {/* Peek */}
          <BagSheet
            visible={sheet === 'bag'}
            onClose={() => setSheet(null)}
            rows={bagRows}
            lieLine={bagLieLine}
            onShed={() => {
              setSheet(null);
              router.push('/shed');
            }}
          />
          <Sheet visible={sheet === 'peek'} onClose={() => setSheet(null)}>
            <T x size={18}>
              Everyone’s cards
            </T>
            <T size={12}>Your Cheater’s Mirror is used up after this look.</T>
            {[LEFT, PARTNER, RIGHT].map((s) => (
              <View key={s}>
                <T x size={12} style={{ marginBottom: 3 }}>
                  {s === PARTNER ? (game.solo ? across.name : partner.name) : (s === LEFT ? leftCast : rightCast).name}
                </T>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 3 }}>
                  {sortHand(game.hands[s]).map((c) => (
                    <MiniCard key={`${c.suit}${c.rank}`} card={c} tiny />
                  ))}
                </View>
              </View>
            ))}
            <InkLine />
            <BtnP label="BACK TO THE GAME" size={12} onPress={() => setSheet(null)} />
          </Sheet>
        </>
  );
  const soloShort = (seat: number) =>
    seat === YOU ? 'You' : seat === PARTNER ? across.short : castById(game.opponents[seat === LEFT ? 0 : 1]).short;
  const topBarEl = game.solo ? (
    <SoloTopBar
      rows={[YOU, LEFT, PARTNER, RIGHT].map((seat) => ({
        seat,
        name: soloShort(seat),
        points: game.soloScores[seat],
      }))}
      deal={game.dealNumber} target={game.target} onPause={() => setSheet('pause')} onSettings={() => router.push('/settings')} />
  ) : (
    <TopBar
      us={game.scores.us + (game.phase === 'play' || game.phase === 'promise' ? game.challengeBonus.us : 0)}
      them={game.scores.them + (game.phase === 'play' || game.phase === 'promise' ? game.challengeBonus.them : 0)}
      deal={game.dealNumber} target={game.target} compact={landscape || (!wide && (tiny || playW < 390))} onPause={() => setSheet('pause')} onSettings={() => router.push('/settings')} />
  );
  const partnerBarEl = (
    <PartnerBar
              name={game.solo ? across.name : partner.name}
              short={game.solo ? across.short : partner.short}
              stem={game.solo ? across.portrait : partner.portrait}
              mood={partnerMood}
              item={game.solo ? null : profile.equip[partner.id]}
              tiny={tiny || landscape}
              speaking={visibleTalk?.seat === PARTNER}
              solo={game.solo}
              info={seatInfo(game.promises[PARTNER], game.wonRounds[PARTNER], game.hands[PARTNER].length, thinking(PARTNER))}
            />
  );
  const blindPanelEl = (
    <View style={{ marginHorizontal: 12, gap: 8 }}>
              <View
                style={{
                  backgroundColor: COLORS.paper,
                  borderWidth: 4,
                  borderColor: COLORS.ink,
                  borderRadius: 18,
                  paddingVertical: landscape ? 8 : 12,
                  paddingHorizontal: 14,
                  boxShadow: '0 -6px 0 rgba(29,42,68,0.18)',
                  gap: landscape ? 6 : 8,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                  <T x size={18} accessibilityRole="header" style={{ flex: 1 }}>
                    Go zero blind?
                  </T>
                  {bagButton}
                </View>
                <T size={13}>
                  Promise zero without looking at your cards. Win none: <T x size={13}>+200</T>. Win even one:{' '}
                  <T x size={13}>−200</T>.
                </T>
                <T size={12} numberOfLines={landscape && !game.solo ? 1 : undefined}>
                  {game.solo
                    ? `Solo table. ${leftCast.short} promised ${game.promises[LEFT]}, ${first} promised ${game.promises[PARTNER]}, ${rightCast.short} promised ${game.promises[RIGHT]}.`
                    : `${game.seePartnerPromise ? `${first} promised ${game.promises[PARTNER]}` : `${first} will promise after you`}${landscape ? ' · ' : '\n'}The other side promised ${(game.promises[LEFT] ?? 0) + (game.promises[RIGHT] ?? 0)} together`}
                </T>
                <View style={landscape ? { flexDirection: 'row', gap: 8, alignItems: 'stretch' } : undefined}>
                  <BtnP
                    label="GO ZERO BLIND"
                    size={13}
                    style={landscape ? { flex: 1 } : undefined}
                    onPress={() => {
                      buzz('made');
                      setGame(setPlayerPromise(game, 0, true));
                    }}
                    testID="go-zero-blind"
                  />
                  <BtnS label="Look at my cards" style={landscape ? { flex: 1 } : undefined} onPress={() => setLooked(true)} testID="look-at-cards" />
                </View>
              </View>
              </View>
  );
  // Landscape promise: the clover hint rides as a chip in the picker
  // title row instead of its own banner, so the whole picker fits the
  // short side panel without scrolling.
  const cloverChipEl = canClover ? (
    <Pressable
      onPress={() => setSheet('bag')}
      accessibilityRole="button"
      accessibilityLabel="Lucky Clover ready. Open your bag to redeal before you promise."
      testID="clover-banner"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        height: 40,
        backgroundColor: COLORS.note,
        borderWidth: 3,
        borderColor: COLORS.ink,
        borderRadius: 10,
        paddingHorizontal: 8,
        boxShadow: `0 3px 0 ${COLORS.ink}`,
      }}
    >
      <ItemIcon id="clover" size={18} />
      <T x size={12}>Clover ready</T>
    </Pressable>
  ) : null;
  const promisePanelEl = (
    <View style={{ marginHorizontal: 12, gap: 8 }}>
              {game.kayBadLuck ? (
                <Pill
                  label={`Little Kay's bad luck: her ${cardWords(game.kayBadLuck.gave)} wandered across the table, and a ${cardWords(game.kayBadLuck.got)} came back.${game.promises[PARTNER] === 0 ? ' She is going zero.' : ''}`}
                  open
                />
              ) : null}
              <PromisePicker
                hand={myHand}
                partnerPromise={game.promises[PARTNER]}
                partnerName={first}
                seePartnerPromise={game.solo ? false : game.seePartnerPromise}
                solo={game.solo}
                compact={tiny || landscape}
                landscape={landscape}
                noHints={hideGuides}
                headerRight={landscape ? (
                  <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                    {cloverChipEl}
                    {bagButton}
                  </View>
                ) : bagButton}
                banner={
                  canClover && !landscape ? (
                    <Pressable
                      onPress={() => setSheet('bag')}
                      accessibilityRole="button"
                      accessibilityLabel="Lucky Clover ready. Open your bag to redeal before you promise."
                      testID="clover-banner"
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 8,
                        backgroundColor: COLORS.note,
                        borderWidth: 3,
                        borderColor: COLORS.ink,
                        borderRadius: 10,
                        paddingVertical: 6,
                        paddingHorizontal: 10,
                      }}
                    >
                      <ItemIcon id="clover" size={22} />
                      <T x size={12} style={{ flex: 1 }}>
                        Lucky Clover ready: use it before you promise
                      </T>
                    </Pressable>
                  ) : null
                }
                opponentPromises={[
                  { name: leftCast.short, promise: game.promises[LEFT] ?? 0 },
                  ...(game.solo ? [{ name: first, promise: game.promises[PARTNER] ?? 0 }] : []),
                  { name: rightCast.short, promise: game.promises[RIGHT] ?? 0 },
                ]}
                onConfirm={(n) => setGame(setPlayerPromise(game, n))}
              />
              </View>
  );
  const tableEl = (
    <TableScene
            left={seatInfo(game.promises[LEFT], game.wonRounds[LEFT], game.hands[LEFT].length, thinking(LEFT))}
            right={seatInfo(game.promises[RIGHT], game.wonRounds[RIGHT], game.hands[RIGHT].length, thinking(RIGHT))}
            plays={plays}
            winnerSeat={winnerSeat}
            maxH={landscape ? winH : budget.tableMaxH}
            sceneH={landscape ? winH / landScale : wide ? undefined : budget.sceneH}
            sceneW={landscape ? winW / landScale : undefined}
            layerTop={landscape ? landLayerTop : undefined}
            edgeInset={landscape ? landEdge : 0}
            leftWho={{ label: leftCast.short, name: leftCast.name, stem: leftCast.portrait, mood: oppMood(LEFT), speaking: visibleTalk?.seat === LEFT, suspect: callOpen && ch?.seat === LEFT }}
            rightWho={{ label: rightCast.short, name: rightCast.name, stem: rightCast.portrait, mood: oppMood(RIGHT), speaking: visibleTalk?.seat === RIGHT, suspect: callOpen && ch?.seat === RIGHT }}
            suspect={callOpen && ch ? { seat: ch.seat, ledSeat: callLedSeat } : null}
            stamp={callResult?.stamp ?? null}
            talk={
              visibleTalk
                ? {
                    placement: visibleTalk.seat === PARTNER ? 'partner' : visibleTalk.seat === LEFT ? 'left' : 'right',
                    text: visibleTalk.text,
                    speakerName: visibleTalk.speakerName,
                    accent: visibleTalk.accent,
                    id: visibleTalk.id,
                  }
                : null
            }
            reducedMotion={settings.reducedMotion}
            joltKey={spadeStamp || undefined}
          >
            {spadeStamp ? <SpadesBrokenStamp key={spadeStamp} reducedMotion={settings.reducedMotion} /> : null}
          </TableScene>
  );
  const pillsEl = (
    <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8, alignItems: 'center', paddingVertical: !wide && tiny ? 2 : 4, flexWrap: 'wrap' }}>
            {!hideGuides && profile.gamesPlayed < 3 ? <Pill label="Spades beat everything" /> : null}
            {!hideGuides && !game.rules.leadSpadesAnytime ? (
              game.spadesBroken ? (
                <PopIn key={`open-${game.dealNumber}-${spadeStamp ? 'stamp' : ''}`} delay={spadeStamp ? 1100 : 0} reducedMotion={settings.reducedMotion}>
                  <Pill label="Spades are open now" open />
                </PopIn>
              ) : (
                <Pill label="No spade has been played yet" />
              )
            ) : null}
            {game.crowdFavoriteThisDeal ? (
              <Pill label="Crowd Favorite: +5 bonus points this deal" open />
            ) : null}
            {game.difficulty === 'easy' && game.phase === 'play' && game.turnSeat === YOU ? (
              <BtnS onPress={() => setAskOpen(true)} style={{ minHeight: 36, paddingVertical: 2, paddingHorizontal: 8, marginBottom: 0 }} testID="ask-partner">
                <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
                  <Avatar stem={partner.portrait} size={20} label={partner.name} />
                  <T x size={12}>
                    Ask {first}
                  </T>
                </View>
              </BtnS>
            ) : null}
          </View>
  );
  const coachEl = hideGuides ? null : <Coach text={status} compact={landscape || (!wide && tiny)} />;
  const youRowEl = (
    <View style={{ flexDirection: 'row', marginHorizontal: 12, gap: 8, alignItems: 'stretch', zIndex: callBar ? 5 : 0 }}>
                <YouLine
                  info={seatInfo(game.promises[YOU], game.wonRounds[YOU], game.hands[YOU].length, false)}
                  roundsLeft={Math.max(0, 13 - roundsPlayed)}
                  compact={tiny || landscape}
                  style={{ flex: 1, marginHorizontal: 0 }}
                />
                {bagButton}
                {/* Call it! docks over the YOU line. It grows upward into the
                    spare height when that clears the played cards; on short
                    phones it grows down over your (dimmed) hand instead, so
                    the board always stays in view. Nothing else moves. */}
                {callBar ? (
                  <View
                    onLayout={(e) => setCallBarH(Math.round(e.nativeEvent.layout.height))}
                    style={[{ position: 'absolute', left: 0, right: 0, zIndex: 5 }, callBarUp ? { bottom: 0 } : { top: 0 }]}
                  >
                    {callBar}
                  </View>
                ) : null}
              </View>
  );
  const playHandEl = (
    <View style={callOpen ? { opacity: 0.45 } : undefined} pointerEvents={callOpen ? 'none' : 'auto'} aria-hidden={callOpen || undefined}>
              {largePhone ? (
                <LargeHand cards={myHand} isLegal={isLegal} onPlay={onTapCard} />
              ) : (
                <Hand cards={myHand} large={landscape ? landLarge : settings.cardSize === 'large'} roomy={roomyHand} singleRow={landscape} isLegal={isLegal} onTap={onTapCard} />
              )}
            </View>
  );

  if (landscape) {
    // Landscape phone: the board fills the whole screen. The score bar
    // (top left) and your partner (top right) float over its top edge,
    // the rule pills and coach line sit in its bottom-left corner, your
    // line and the Bag in the bottom-right corner, and your hand runs in
    // one row along the bottom. While you promise, the picker floats as a
    // card over the middle of the board, your hand still in view below.
    const promising = game.phase === 'promise';
    const blind = promising && game.rules.blindGoZero && !looked;
    const topBarW = Math.min(300, Math.max(276, Math.round(rowW * 0.42)));
    const partnerW = Math.min(320, rowW - topBarW - 20);
    const pickerW = Math.min(460, rowW - 40);
    const cornerBottom = landHandH + landBottomPad + 8;
    // The pills ride in the top row when it has room between the bars.
    const pillsUp = rowW - topBarW - partnerW - 36 >= 240;
    return (
      <View style={{ flex: 1, backgroundColor: COLORS.cream, overflow: 'hidden' }} testID="landscape-play">
        <ColumnWidthProvider value={winW}>
          <View style={{ position: 'absolute', left: 0, top: 0 }}>{tableEl}</View>
        </ColumnWidthProvider>
        <View
          pointerEvents="box-none"
          style={{ position: 'absolute', top: insets.top + 4, left: insets.left + 6, right: insets.right + 6, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}
        >
          <ColumnWidthProvider value={topBarW}>
            <View style={{ width: topBarW, backgroundColor: 'rgba(255,250,240,0.92)', borderRadius: 12, borderWidth: 3, borderColor: COLORS.ink, paddingVertical: 2 }}>{topBarEl}</View>
          </ColumnWidthProvider>
          {pillsUp && !promising ? <View style={{ flex: 1, alignItems: 'center', paddingTop: 6 }}>{pillsEl}</View> : null}
          <ColumnWidthProvider value={partnerW}>
            <View style={{ width: partnerW, marginHorizontal: -12 }}>{partnerBarEl}</View>
          </ColumnWidthProvider>
        </View>
        {promising ? (
          <View
            pointerEvents="box-none"
            style={{ position: 'absolute', top: landBandTop - 4, height: landBandH + 8, left: 0, right: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(29,42,68,0.28)' }}
          >
            <ColumnWidthProvider value={pickerW}>
              <ScrollView
                ref={sideScrollRef}
                style={{ width: pickerW, maxHeight: landBandH + 8, flexGrow: 0 }}
                contentContainerStyle={{ paddingVertical: 4 }}
                testID="landscape-picker"
              >
                <View style={{ marginHorizontal: -12 }}>{blind ? blindPanelEl : promisePanelEl}</View>
              </ScrollView>
            </ColumnWidthProvider>
          </View>
        ) : (
          <>
            <ColumnWidthProvider value={landCornerW}>
              <View pointerEvents="box-none" onLayout={(e) => cornerLayout('left', e.nativeEvent.layout.height)} style={{ position: 'absolute', left: insets.left + 6, bottom: cornerBottom, width: landCornerW }}>
                {coachEl ? <View style={{ marginHorizontal: -12 }}>{coachEl}</View> : null}
              </View>
            </ColumnWidthProvider>
            <ColumnWidthProvider value={landCornerW}>
              {/* The pills sit over your line: the left corner's coach line is
                  taller, and a pill above it would reach the opponent's tag. */}
              <View pointerEvents="box-none" onLayout={(e) => cornerLayout('right', e.nativeEvent.layout.height)} style={{ position: 'absolute', right: insets.right + 6, bottom: cornerBottom, width: landCornerW, gap: 4, alignItems: 'flex-end', zIndex: callBar ? 5 : 0 }}>
                {pillsUp ? null : pillsEl}
                <View style={{ alignSelf: 'stretch', marginHorizontal: -12 }}>{youRowEl}</View>
              </View>
            </ColumnWidthProvider>
          </>
        )}
        {/* A cream tray under the hand: cards you can't play are faded, and
            faded over the wood they turned muddy. */}
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: landHandH + landBottomPad + 2, backgroundColor: 'rgba(251,241,222,0.9)', borderTopWidth: 3, borderColor: COLORS.ink }} />
        <View style={{ position: 'absolute', left: insets.left, right: insets.right, bottom: landBottomPad }}>
          <ColumnWidthProvider value={rowW}>
            {blind ? (
              <FaceDownHand count={myHand.length} large={landLarge} singleRow />
            ) : promising ? (
              <Hand cards={myHand} large={landLarge} singleRow isLegal={() => null} onTap={() => undefined} disabled />
            ) : (
              playHandEl
            )}
          </ColumnWidthProvider>
        </View>
        {screenOverlay}
      </View>
    );
  }

  return (
    <Screen
      play
      contentStyle={{ paddingHorizontal: 0, paddingTop: budget.scrollTopPad, paddingBottom: 0, flexGrow: 1 }}
      overlay={
        screenOverlay
      }
    >
      {/* Live score: call bonuses count the moment they happen, not at
          deal scoring. At dealScore the bonus is already inside scores,
          so it is only added while the deal is live. */}
      {topBarEl}
      {/* During the promise step the picker sheet covers the board at the
          top (it states the partner's promise itself), so the partner row
          steps aside and the hand stays on screen below the sheet. */}
      {game.phase !== 'promise' ? (
        wide ? (
          <PartnerRow
            name={game.solo ? across.name : partner.name}
            stem={game.solo ? across.portrait : partner.portrait}
            mood={partnerMood}
            item={game.solo ? null : profile.equip[partner.id]}
            compact={short}
            speaking={visibleTalk?.seat === PARTNER}
            info={seatInfo(game.promises[PARTNER], game.wonRounds[PARTNER], game.hands[PARTNER].length, thinking(PARTNER))}
          />
        ) : (
          <View style={{ marginTop: 4 }}>
            {partnerBarEl}
          </View>
        )
      ) : null}

      {game.phase === 'promise' ? (
        game.rules.blindGoZero && !looked ? (
          <>
            {/* Blind go zero: choose before you see your cards. The panel
                centres in the spare height; the hand stays at the bottom. */}
            <View style={{ flex: 1, justifyContent: 'center', paddingVertical: 8 }}>
              {blindPanelEl}
            </View>
            <FaceDownHand count={myHand.length} large={settings.cardSize === 'large'} />
            <View style={{ height: 14 }} />
          </>
        ) : (
          <>
            {/* Promise phase: the panel centres in the spare height above
                your hand (never on top of it); the hand pins to the bottom. */}
            <View style={{ flex: 1, justifyContent: 'center', paddingVertical: 8 }}>
              {promisePanelEl}
            </View>
            {largePhone ? (
              <LargeHand cards={myHand} isLegal={() => null} onPlay={() => undefined} disabled />
            ) : (
              <Hand cards={myHand} large={settings.cardSize === 'large'} roomy={roomyHand} isLegal={() => null} onTap={() => undefined} disabled />
            )}
            <View style={{ height: 14 }} />
          </>
        )
      ) : (
        <>
          {/* Spare height splits above the table and above the hand, so a
              tall screen breathes instead of pooling beige in one band. */}
          <View style={{ height: spacerAboveTable }} />
          {tableEl}
          {pillsEl}
          {coachEl}
          <View style={{ height: spacerAboveHand }} />
          <View style={{ justifyContent: 'flex-end', paddingBottom: budget.bottomPad, gap: 6 }}>
            {!wide ? (
              youRowEl
            ) : null}
            {playHandEl}
            {wide && callBar ? <View style={{ marginHorizontal: 16 }}>{callBar}</View> : null}
            {wide && !callBar ? (
              <View style={{ flexDirection: 'row', marginHorizontal: 16, gap: 8, alignItems: 'stretch' }}>
                <YouPanel
                  info={seatInfo(game.promises[YOU], game.wonRounds[YOU], game.hands[YOU].length, false)}
                  roundsLeft={Math.max(0, 13 - roundsPlayed)}
                  compact={short}
                  style={{ flex: 1, marginHorizontal: 0 }}
                />
                {bagButton}
              </View>
            ) : null}
          </View>
        </>
      )}
    </Screen>
  );
}
