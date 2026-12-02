// Interactive Tutorial — play a full practice deal on the real engine
// while Grandma coaches: she walks the promise, suggests a card every
// round and says why, teaches each term as it first matters, and walks
// the scoring at the end. Practice only — no Coins or XP are saved.
import { router } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, View, useWindowDimensions } from 'react-native';
import { PromisePicker } from '../components/PromisePicker';
import { Hand, PartnerRow, TableScene, TopBar, YouPanel, seatInfo } from '../components/Table';
import { BtnP, BtnS, Panel, Pill, Screen, T } from '../components/ui';
import { COLORS } from '../constants/theme';
import { useApp } from '../state/store';
import { useSfx } from '../audio/AudioProvider';
import { useHaptics } from '../feedback/haptics';
import { sortHand, SUIT_NAME, type Card } from '../engine/cards';
import {
  TERM_TEXT,
  cardName,
  coachHint,
  coachPromiseLine,
  coachPromiseReaction,
  coachRecap,
  coachScoring,
  coachTracker,
  type CoachTerm,
} from '../engine/coach';
import {
  LEFT,
  PARTNER,
  RIGHT,
  TUTORIAL_HANDS,
  YOU,
  createGame,
  legalForTurn,
  playAiTurn,
  playCard,
  setPlayerPromise,
  teamPromise,
  type GameState,
} from '../engine/game';

const AI_DELAY_MS = 650;
const ROUND_PAUSE_MS = 4600;

/** Grandma's Continue button — gently pulses so new players spot it. */
const AnimatedContinue: React.FC<{ onPress: () => void; reducedMotion: boolean }> = ({ onPress, reducedMotion }) => {
  const [scale] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (reducedMotion) return undefined;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(scale, { toValue: 1.07, duration: 650, useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1, duration: 650, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [scale, reducedMotion]);
  return (
    <Animated.View style={{ alignSelf: 'flex-start', marginTop: 4, transform: [{ scale }] }}>
      <BtnP label="Continue" size={13} style={{ minHeight: 44, paddingHorizontal: 18 }} onPress={onPress} testID="coach-continue" />
    </Animated.View>
  );
};

const createTutorialGame = (): GameState => {
  const g = createGame({
    partnerId: 'grandma',
    fixedHands: TUTORIAL_HANDS,
    seed: 7,
    target: 250,
    difficulty: 'easy',
    seePartnerPromise: true,
    chemistryLevel: 1,
  });
  // Fixed teaching promises: Grandma 4, the other side 2 and 2.
  return { ...g, promises: [null, 2, 4, 2] };
};

type Stage = 'intro' | 'promise' | 'play' | 'scoring';

export default function Tutorial() {
  const { markTutorialDone, settings } = useApp();
  const playSfx = useSfx();
  const buzz = useHaptics();
  const short = useWindowDimensions().height < 760;

  const [game, setGame] = useState<GameState>(createTutorialGame);
  const [stage, setStage] = useState<Stage>('intro');
  const [coachLine, setCoachLine] = useState(
    'Welcome to the table, dear. You and I are partners — we win and lose together. First side to 250 takes the game, one deal at a time. I’ll teach you as we play.',
  );
  const [coachTerm, setCoachTerm] = useState<CoachTerm | null>('partner');
  const [taught, setTaught] = useState<ReadonlySet<CoachTerm>>(new Set(['partner']));
  const [pausing, setPausing] = useState(false);
  const [pauseCount, setPauseCount] = useState(0);
  const [reactionShown, setReactionShown] = useState(false);
  const [bottomH, setBottomH] = useState(280);
  const [bubbleH, setBubbleH] = useState(170);
  const winH = useWindowDimensions().height;
  const pauseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pauseGameRef = useRef<GameState | null>(null);

  /** End the round-recap pause (Continue tap or the timer). */
  const endPause = () => {
    if (pauseTimerRef.current) clearTimeout(pauseTimerRef.current);
    const next = pauseGameRef.current;
    setPausing(false);
    if (!next) return;
    if (next.phase !== 'play') {
      setCoachLine('That’s the deal, dear — let’s count it up together.');
      setStage('scoring');
      return;
    }
    const h = coachHint(next, taught);
    if (h) {
      setCoachLine(h.line);
      setCoachTerm(h.term);
      if (h.term) {
        setTaught(new Set(taught).add(h.term));
      }
    }
  };

  const hint = useMemo(
    () => (stage === 'play' && !pausing ? coachHint(game, taught) : null),
    [game, stage, pausing, taught],
  );

  /** Every game change goes through here: Grandma recaps finished rounds,
   *  holds the winning card on screen a moment, then speaks on your turn. */
  const applyGame = (next: GameState, overrideLine?: string, learnTerms: CoachTerm[] = []) => {
    const prev = game;
    setGame(next);
    const nextTaught = new Set(taught);
    const teach = (term: CoachTerm | null) => {
      if (!term) return;
      nextTaught.add(term);
      setCoachTerm(term);
    };
    for (const t of learnTerms) teach(t);
    const roundDone = next.rounds.length > prev.rounds.length || (next.phase !== 'play' && prev.phase === 'play');
    if (roundDone) {
      const recap = coachRecap(prev, next, nextTaught);
      if (recap) {
        setCoachLine(recap.line);
        teach(recap.term);
        if (!recap.term) setCoachTerm(null);
      }
      setTaught(nextTaught);
      setPauseCount((n) => n + 1);
      setPausing(true);
      pauseGameRef.current = next;
      if (pauseTimerRef.current) clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = setTimeout(() => {
        setPausing(false);
        if (next.phase !== 'play') {
          setCoachLine('That’s the deal, dear — let’s count it up together.');
          setStage('scoring');
          return;
        }
        const h = coachHint(next, nextTaught);
        if (h) {
          setCoachLine(h.line);
          setCoachTerm(h.term);
          if (h.term) {
            nextTaught.add(h.term);
            setTaught(new Set(nextTaught));
          }
        }
      }, ROUND_PAUSE_MS);
      return;
    }
    if (next.phase === 'play' && next.turnSeat === YOU) {
      const h = coachHint(next, nextTaught);
      if (h) {
        setCoachLine(overrideLine ?? h.line);
        teach(h.term);
        if (!h.term) setCoachTerm(null);
      } else if (overrideLine) {
        setCoachLine(overrideLine);
      }
    } else if (overrideLine) {
      setCoachLine(overrideLine);
    }
    setTaught(nextTaught);
  };

  // Grandma's bubble always arrives a beat after the cards do, so the
  // player can look at the table first: the seats on the intro, their
  // hand at the promise step, the cards that just landed on their turn,
  // and the winning card at a recap.
  const bubbleDelay = ((): { key: string; delay: number } | null => {
    if (stage === 'intro') return { key: 'intro', delay: 1700 };
    if (stage === 'promise') return { key: 'promise', delay: 2100 };
    if (stage !== 'play') return null;
    if (pausing) return { key: `recap-${pauseCount}`, delay: 2100 };
    if (reactionShown) return { key: 'reaction', delay: 0 };
    if (game.turnSeat === YOU) return { key: `hint-${game.rounds.length}-${game.currentPlays.length}`, delay: 1500 };
    return null;
  })();
  const [shownBubbleKey, setShownBubbleKey] = useState<string | null>(null);
  useEffect(() => {
    if (!bubbleDelay) return undefined;
    const { key, delay } = bubbleDelay;
    const t = setTimeout(() => setShownBubbleKey(key), delay);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bubbleDelay?.key]);

  // AI turns, one at a time, held while the round recap is on screen.
  useEffect(() => {
    if (stage !== 'play' || game.phase !== 'play' || game.turnSeat === YOU || pausing) return undefined;
    const t = setTimeout(() => applyGame(playAiTurn(game)), AI_DELAY_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, stage, pausing]);

  useEffect(
    () => () => {
      if (pauseTimerRef.current) clearTimeout(pauseTimerRef.current);
    },
    [],
  );

  // Card sound whenever anyone plays.
  const cardsInHands = game.hands.reduce((n, h) => n + h.length, 0);
  const prevCardsRef = useRef(cardsInHands);
  useEffect(() => {
    if (cardsInHands < prevCardsRef.current) playSfx('card');
    prevCardsRef.current = cardsInHands;
  }, [cardsInHands, playSfx]);

  const onTapCard = (c: Card) => {
    if (stage !== 'play' || pausing || game.turnSeat !== YOU) return;
    const legal = legalForTurn(game);
    const isLegal = legal.some((x) => x.suit === c.suit && x.rank === c.rank);
    if (!isLegal) {
      buzz('tick');
      const ledSuit = game.currentPlays.length > 0 ? game.currentPlays[0].card.suit : null;
      if (ledSuit && game.hands[YOU].some((x) => x.suit === ledSuit)) {
        setCoachLine(`You have ${SUIT_NAME[ledSuit]} — you have to play one. ${hint ? `Try the ${cardName(hint.card)}.` : ''}`);
      } else if (c.suit === 'S' && !game.spadesBroken) {
        setCoachLine('Not yet, dear — no spade has been played, so a spade can’t start the round. Pick another suit.');
      } else {
        setCoachLine('That one can’t go there. Try the card Grandma is pointing at.');
      }
      return;
    }
    buzz('card');
    const deviates = hint && (hint.card.suit !== c.suit || hint.card.rank !== c.rank);
    const next = playCard(game, YOU, c);
    if (next === game) return;
    const override =
      deviates && game.rounds.length < 4 && next.rounds.length === game.rounds.length
        ? `You played the ${cardName(c)} — I was thinking the ${cardName(hint.card)}, but let’s see how it goes.`
        : undefined;
    applyGame(next, override);
  };

  const promiseInfo = useMemo(() => coachPromiseLine(game.hands[YOU]), [game.hands]);

  const onPromise = (n: number) => {
    const next = setPlayerPromise(game, n);
    setStage('play');
    setReactionShown(true);
    setTimeout(() => setReactionShown(false), 1400);
    applyGame(
      next,
      `${coachPromiseReaction(n, promiseInfo.suggested)} Together we promised ${teamPromise(next, 'us')}. Left starts — watch the first round.`,
      n === 0 ? ['promise', 'goZero'] : ['promise'],
    );
  };

  const myHand = sortHand(game.hands[YOU]);
  const displayPlays = pausing ? game.lastRoundPlays : game.currentPlays;
  const winnerSeat = pausing ? game.lastRoundWinner : null;
  const mood = game.lastRoundWinner === YOU || game.lastRoundWinner === PARTNER ? 'happy' : game.lastRoundWinner !== null && pausing ? 'wince' : 'neutral';
  const roundsLeft = game.hands[YOU].length;
  const scoringLines = stage === 'scoring' ? coachScoring(game) : [];
  const learnedTerms = [...taught];

  const PILL_POS = [
    { label: 'Grandma — your partner', left: 120, top: 4, open: false },
    { label: 'First to 250 wins', left: 125, top: 100, open: true },
    { label: 'Left — other side', left: 10, top: 150, open: false },
    { label: 'Right — other side', left: 236, top: 150, open: false },
    { label: 'You', left: 168, top: 206, open: true },
  ];

  // On short screens the promise step scrolls, so the bubble sits in the
  // flow (above the hand) instead of floating over the cards.
  const bubbleInFlow = stage === 'promise' && winH < 760;
  const bubbleBox = (
      <View
        style={{
          backgroundColor: COLORS.note,
          borderWidth: 4,
          borderColor: COLORS.ink,
          borderRadius: 10,
          paddingVertical: 8,
          paddingHorizontal: 12,
          gap: 4,
          boxShadow: `0 4px 0 ${COLORS.ink}`,
        }}
      >
        <T px size={10}>
          GRANDMA
        </T>
        <T x size={14} accessibilityLiveRegion="polite">
          {coachLine}
        </T>
        {coachTerm ? (
          <View style={{ alignSelf: 'flex-start', backgroundColor: COLORS.sun, borderWidth: 2, borderColor: COLORS.ink, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 2 }}>
            <T x size={11}>{TERM_TEXT[coachTerm]}</T>
          </View>
        ) : null}
        {stage === 'intro' ? (
          <AnimatedContinue
            reducedMotion={settings.reducedMotion}
            onPress={() => {
              setCoachLine(promiseInfo.line);
              setTaught(new Set(taught).add('promise'));
              setCoachTerm('promise');
              setStage('promise');
            }}
          />
        ) : null}
        {pausing ? <AnimatedContinue reducedMotion={settings.reducedMotion} onPress={endPause} /> : null}
      </View>
  );
  // The bubble steps aside while the other players' cards land, so the
  // table stays visible; it returns for your turn and for recaps.
  const bubbleVisible = bubbleDelay !== null && shownBubbleKey === bubbleDelay.key;
  const [bubbleAnim] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(bubbleAnim, {
      toValue: bubbleVisible ? 1 : 0,
      duration: settings.reducedMotion ? 0 : 220,
      useNativeDriver: true,
    }).start();
  }, [bubbleVisible, bubbleAnim, settings.reducedMotion]);
  const coachBubble = stage !== 'scoring' && !bubbleInFlow ? (
    <Animated.View
      pointerEvents={bubbleVisible ? 'box-none' : 'none'}
      onLayout={(e) => setBubbleH(e.nativeEvent.layout.height)}
      style={{
        position: 'absolute',
        left: 12,
        right: 12,
        opacity: bubbleAnim,
        transform: [{ translateY: bubbleAnim.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
        // Float above the hand, but never slide off the top on short screens.
        // During a recap, sit low so the table's cards stay visible.
        bottom: Math.min(bottomH + (stage === 'promise' || pausing ? 8 : 100), Math.max(8, winH - bubbleH - 64)),
      }}
    >
      {bubbleBox}
    </Animated.View>
  ) : null;
  const tiny = winH < 620;

  return (
    <Screen scroll={stage === 'promise' || stage === 'scoring'} contentStyle={{ paddingHorizontal: 0, paddingBottom: 0, flexGrow: 1 }} overlay={coachBubble}>
      <TopBar us={game.scores.us} them={game.scores.them} deal={1} target={250} onClose={() => router.replace('/')} />
      {stage !== 'promise' ? (
        <PartnerRow
          name="Grandma"
          stem="grandma"
          mood={mood}
          compact={short}
          info={seatInfo(game.promises[PARTNER], game.wonRounds[PARTNER], game.hands[PARTNER].length, stage === 'play' && game.turnSeat === PARTNER && !pausing)}
        />
      ) : null}
      <TableScene
        left={seatInfo(game.promises[LEFT], game.wonRounds[LEFT], game.hands[LEFT].length, stage === 'play' && game.turnSeat === LEFT && !pausing)}
        right={seatInfo(game.promises[RIGHT], game.wonRounds[RIGHT], game.hands[RIGHT].length, stage === 'play' && game.turnSeat === RIGHT && !pausing)}
        plays={displayPlays}
        winnerSeat={winnerSeat}
        maxH={stage === 'promise' ? 90 : tiny ? 110 : short ? 150 : undefined}
      >
        {stage === 'intro' ? (
          <>
            <View style={{ position: 'absolute', left: 0, top: 0, width: 390, height: 252, backgroundColor: 'rgba(29,42,68,0.35)' }} />
            {PILL_POS.map((p) => (
              <Pill key={p.label} label={p.label} open={p.open} style={{ position: 'absolute', left: p.left, top: p.top }} />
            ))}
          </>
        ) : null}
      </TableScene>

      {bubbleInFlow ? (
        <Animated.View
          pointerEvents={bubbleVisible ? 'auto' : 'none'}
          style={{ marginHorizontal: 12, marginTop: 8, opacity: bubbleAnim }}
        >
          {bubbleBox}
        </Animated.View>
      ) : null}
      <View style={{ flex: 1 }} />
      {stage !== 'promise' ? (
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8, paddingVertical: 4, flexWrap: 'wrap', paddingHorizontal: 12 }}>
          <Pill label={stage === 'play' || stage === 'scoring' ? coachTracker(game) : 'Spades beat everything'} />
          {!tiny ? <Pill label={game.spadesBroken ? 'Spades are open now' : 'No spade has been played yet'} open={game.spadesBroken} /> : null}
        </View>
      ) : null}
      <View
        onLayout={(e) => setBottomH(e.nativeEvent.layout.height)}
        style={{ justifyContent: 'flex-end', paddingBottom: 36, gap: 6 }}
      >
        {stage === 'promise' ? (
          <View>
            <Hand cards={myHand} large={settings.cardSize === 'large'} singleRow={short} isLegal={() => null} onTap={() => {}} disabled />
            <View style={{ marginHorizontal: 12, marginTop: 2 }}>
              <PromisePicker
                hand={myHand}
                partnerPromise={4}
                partnerName="Grandma"
                seePartnerPromise
                opponentPromises={[
                  { name: 'Left', promise: 2 },
                  { name: 'Right', promise: 2 },
                ]}
                suggested={promiseInfo.suggested}
                guided
                pulseSuggested
                onWrongTap={(n) => setCoachLine(coachPromiseReaction(n, promiseInfo.suggested))}
                onConfirm={onPromise}
              />
            </View>
          </View>
        ) : null}
        {stage === 'scoring' ? (
          <View style={{ marginHorizontal: 16, gap: 8 }}>
            <Panel style={{ gap: 6 }}>
              <T x size={15}>How the deal scored</T>
              {scoringLines.map((l) => (
                <T key={l} size={13}>
                  {l}
                </T>
              ))}
            </Panel>
            <Panel style={{ gap: 4 }}>
              <T x size={15}>Words you learned</T>
              {learnedTerms.map((t) => (
                <T key={t} size={12}>
                  • {TERM_TEXT[t]}
                </T>
              ))}
            </Panel>
            <BtnP
              label="PLAY A REAL GAME"
              size={12}
              onPress={() => {
                markTutorialDone();
                router.push('/pick');
              }}
            />
            <BtnS
              label="Back to Home"
              onPress={() => {
                markTutorialDone();
                router.replace('/');
              }}
            />
            <T size={12} center>
              Practice only — no Coins for this one.
            </T>
          </View>
        ) : (
          <>
            {stage === 'play' ? (
              <Hand
                cards={myHand}
                large={settings.cardSize === 'large'}
                isLegal={(c) => {
                  if (stage !== 'play' || game.turnSeat !== YOU || pausing) return null;
                  return legalForTurn(game).some((x) => x.suit === c.suit && x.rank === c.rank);
                }}
                pulse={(c) => !!hint && hint.card.suit === c.suit && hint.card.rank === c.rank && game.rounds.length < 4}
                onTap={onTapCard}
                disabled={stage !== 'play' || pausing || game.turnSeat !== YOU}
              />
            ) : null}
            {stage !== 'promise' ? (
              <YouPanel compact={short} info={seatInfo(game.promises[YOU], game.wonRounds[YOU], myHand.length, false)} roundsLeft={roundsLeft} />
            ) : null}
          </>
        )}
      </View>
    </Screen>
  );
}
