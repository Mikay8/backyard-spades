// Game-table pieces — design canvas "The Card Table" / prototype table.
// Shared by the real game and the interactive tutorial.
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, ScrollView, View, type ImageStyle, type ScrollViewInstance, type StyleProp, type ViewStyle } from 'react-native';
import { Pressable } from './Pressable';
import { useApp } from '../state/store';
import { SpeechBubble, type BubblePlacement } from './SpeechBubble';
import { IMAGES } from '../assets/images';
import { COLORS } from '../constants/theme';
import { type Card, type Play } from '../engine/cards';
import { Scaled, useColumnWidth, useLayout } from './Scaled';
import { LARGE_HAND, SLOT_POS, handLayout, largeHandRow, youLineParts } from './geometry';
import { Bar, CardBacks, Frame, IconBtn, PixelCard, Pix, SuitImg, T, promiseDots, ItemIcon, usePalette, FitOne } from './ui';
import { SUIT_NAME } from '../engine/cards';

export const TopBar: React.FC<{
  us: number;
  them: number;
  deal: number;
  target: number;
  onPause?: () => void;
  onClose?: () => void;
  onSettings?: () => void;
  /** Short phone screens: same bar, less air (58px instead of 74). */
  compact?: boolean;
  /** Solo table: labels for the two stacks (you, and the current leader). */
  usLabel?: string;
  themLabel?: string;
}> = ({ us, them, deal, target, onPause, onClose, onSettings, compact, usLabel = 'YOU', themLabel = 'THEM' }) => (
  <View style={{ height: compact ? 58 : 74, paddingHorizontal: 12, paddingTop: compact ? 2 : 6, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
    {onPause ? <IconBtn icon="pause" label="Pause" onPress={onPause} /> : onClose ? <IconBtn icon="close" label="Leave tutorial" onPress={onClose} /> : <View style={{ width: 44 }} />}
    <View style={{ flex: 1 }}>
      {/* Two stacks, one per side: the score reads at pixel size 16 with
          its own progress bar, instead of one squeezed line. On narrow
          phones the pixel score wraps ("THEM 500" is wider than half
          the bar), so the compact bar sets scores in the body face. */}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1, gap: 3 }}>
          {compact ? (
            <T x size={15} numberOfLines={1}>
              {usLabel} {us}
            </T>
          ) : (
            <T px size={16} numberOfLines={1}>
              {usLabel} {us}
            </T>
          )}
          <Bar pct={(100 * us) / target} height={8} label={`You, toward ${target}`} />
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          {compact ? (
            <T x size={15} numberOfLines={1}>
              {themLabel} {them}
            </T>
          ) : (
            <T px size={16} numberOfLines={1}>
              {themLabel} {them}
            </T>
          )}
          <Bar pct={(100 * them) / target} kind="them" height={8} label={`Them, toward ${target}`} />
        </View>
      </View>
      <T size={11} center style={{ marginTop: 3 }}>
        Deal {deal} • to {target}
      </T>
    </View>
    {onSettings ? <IconBtn icon="gear" label="Settings" onPress={onSettings} /> : <View style={{ width: 44 }} />}
  </View>
);

export interface SoloBarRow {
  seat: number;
  name: string;
  points: number;
}

/** Solo table top bar: all four players, name, points, and a progress
 *  bar toward the target, reorganized by who is winning (leader first,
 *  ties keep seat order). Two columns of two keeps names whole at
 *  phone width. No place labels: position in the list says it. */
export const SoloTopBar: React.FC<{
  rows: SoloBarRow[];
  deal: number;
  target: number;
  onPause?: () => void;
  onSettings?: () => void;
}> = ({ rows, deal, target, onPause, onSettings }) => {
  const sorted = [...rows].sort((a, b) => b.points - a.points || a.seat - b.seat);
  const cell = (row: SoloBarRow) => (
    <View key={row.seat} testID={`solo-bar-${row.seat}`} style={{ flex: 1, gap: 2 }}>
      <T x={row.seat === 0} size={12} numberOfLines={1}>
        {row.name} {row.points}
      </T>
      <Bar pct={(100 * row.points) / target} kind={row.seat === 0 ? 'xp' : 'them'} height={7} label={`${row.name}, ${row.points} points toward ${target}`} />
    </View>
  );
  return (
    <View testID="solo-status-bars" style={{ paddingHorizontal: 12, paddingTop: 4, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      {onPause ? <IconBtn icon="pause" label="Pause" onPress={onPause} /> : <View style={{ width: 44 }} />}
      <View style={{ flex: 1, gap: 5 }}>
        <View style={{ flexDirection: 'row', gap: 10 }}>{sorted.slice(0, 2).map(cell)}</View>
        <View style={{ flexDirection: 'row', gap: 10 }}>{sorted.slice(2, 4).map(cell)}</View>
        <T size={11} center>
          Deal {deal} • first to {target} wins
        </T>
      </View>
      {onSettings ? <IconBtn icon="gear" label="Settings" onPress={onSettings} /> : <View style={{ width: 44 }} />}
    </View>
  );
};

export interface SeatInfo {
  promise: string;
  won: number;
  dots: string;
  cards: number;
  thinking: boolean;
}

export const seatInfo = (promise: number | null, won: number, cards: number, thinking: boolean, hidden = false): SeatInfo => ({
  promise: hidden ? '?' : promise === null ? '—' : promise === 0 ? 'Zero' : String(promise),
  won,
  dots: hidden || promise === 0 ? '' : promiseDots(promise, won),
  cards,
  thinking,
});

export const PartnerRow: React.FC<{
  name: string;
  stem: string;
  mood: 'happy' | 'neutral' | 'wince';
  item?: string | null;
  info: SeatInfo;
  compact?: boolean;
  /** Shortest phone screens: 64px row, smaller portrait. */
  tiny?: boolean;
  /** Table talk: the partner is yelling right now (portrait pops). */
  speaking?: boolean;
}> = ({ name, stem, mood, item, info, compact, tiny, speaking }) => (
  <View style={{ flexDirection: 'row', gap: 12, justifyContent: 'center', alignItems: 'center', height: tiny ? 64 : compact ? 84 : 100 }}>
    <Frame stem={stem} size={tiny ? 44 : compact ? 56 : 80} mood={mood} item={item} label={name} style={speaking ? { transform: [{ scale: 1.08 }] } : undefined} />
    <View style={{ width: 190 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <T x size={16}>
          {name}
        </T>
        {item ? <ItemIcon id={item} size={20} label="Equipped item" /> : null}
      </View>
      <T size={13} style={{ marginTop: 2 }}>
        Promised {info.promise} • Won {info.won}
      </T>
      {compact ? null : (
        <T size={14} style={{ letterSpacing: 2, minHeight: 18 }}>
          {info.dots}
        </T>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <CardBacks />
        <T size={12} style={{ marginLeft: 6 }}>
          {info.cards} cards
        </T>
        {info.thinking ? (
          <T x size={12} style={{ marginLeft: 6 }}>
            thinking…
          </T>
        ) : null}
      </View>
    </View>
  </View>
);

/**
 * Phone game table ("Table A"): your partner as one slim bar instead of
 * the tall row, so the table can grow. Same facts as PartnerRow: name,
 * promise, won, dots, cards left, thinking.
 */
export const PartnerBar: React.FC<{
  name: string;
  /** Shorter name for narrow bars, e.g. "Becky" for "Becky & Bronco". */
  short?: string;
  stem: string;
  mood: 'happy' | 'neutral' | 'wince';
  item?: string | null;
  info: SeatInfo;
  tiny?: boolean;
  speaking?: boolean;
  /** Solo table: across seat is an opponent, not your partner. */
  solo?: boolean;
}> = ({ name, short, stem, mood, item, info, tiny, speaking, solo }) => (
  <View
    style={{
      marginHorizontal: 12,
      height: tiny ? 50 : 58,
      backgroundColor: COLORS.paper,
      borderWidth: 3,
      borderColor: COLORS.ink,
      borderRadius: 10,
      paddingHorizontal: 8,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    }}
  >
    <Frame
      stem={stem}
      size={tiny ? 30 : 38}
      mood={mood}
      item={item}
      label={solo ? name : `${name}, your partner`}
      style={[{ margin: 4 }, speaking ? { transform: [{ scale: 1.08 }] } : null]}
    />
    <View style={{ flex: 1, minWidth: 0 }}>
      {/* Narrow bars step down (short name, then no "your partner", then
          no dots) rather than cutting words off with "…". */}
      <FitOne
        options={[
          [name, true],
          [short ?? name, true],
          [name, false],
          [short ?? name, false],
        ].map(([n, role], i) => (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <T x size={15} numberOfLines={1}>
              {n}
            </T>
            {item ? <ItemIcon id={item} size={16} label="Equipped item" /> : null}
            {role ? (
              <T size={11} numberOfLines={1}>
                {solo ? '· solo opponent' : '· your partner'}
              </T>
            ) : null}
          </View>
        ))}
      />
      <FitOne
        options={([[info.dots, 13], ['', 13], ['', 11], ['', 10]] as const).map(([d, size], i) => (
          <T key={i} size={size} numberOfLines={1}>
            Promised {info.promise} · Won {info.won}
            {d ? `  ${d}` : ''}
          </T>
        ))}
      />
    </View>
    <View style={{ alignItems: 'flex-end' }}>
      <T size={12}>{info.cards} cards</T>
      {info.thinking ? (
        <T x size={12}>
          thinking…
        </T>
      ) : null}
    </View>
  </View>
);

/** Who sits in an opponent seat. */
export interface SeatWho {
  /** Short name on the seat tag. */
  label: string;
  /** Full name for screen readers. */
  name: string;
  stem: string;
  mood?: 'happy' | 'neutral' | 'wince';
  /** Table talk: this opponent is yelling right now (portrait pops). */
  speaking?: boolean;
  /** Call it!: this opponent just played off-suit (frame glows). */
  suspect?: boolean;
}

const OppSeat: React.FC<{ who: SeatWho; info: SeatInfo; left: number }> = ({ who, info, left }) => (
  <View style={{ position: 'absolute', left, top: 18 }}>
    <Frame stem={who.stem} size={80} mood={who.mood} label={`${who.name}, the other side`} style={[
        who.speaking ? { transform: [{ scale: 1.08 }] } : null,
        who.suspect ? { boxShadow: `0 0 0 4px ${COLORS.tomato}, 0 0 0 8px ${COLORS.sun}, 0 0 0 11px ${COLORS.ink}` } : null,
      ]} />
    <View
      style={{
        marginTop: 10,
        marginHorizontal: 4,
        width: 84,
        backgroundColor: 'rgba(255,250,240,0.94)',
        borderWidth: 3,
        borderColor: COLORS.ink,
        borderRadius: 6,
        padding: 3,
      }}
    >
      <T size={11} fixed center style={{ lineHeight: 14 }}>
        <T x fixed size={11} numberOfLines={1}>
          {who.label}
        </T>
        {`\nPromised ${info.promise}\nWon ${info.won}\n${info.cards} cards`}
        {info.thinking ? '\nthinking…' : ''}
      </T>
    </View>
  </View>
);

// Card slots sit low on the checker so speech bubbles (top-anchored, see
// SpeechBubble) never cover a played card's rank corner. The numbers live
// in geometry.ts so a unit test can pin bubbles against rank zones.
export { SLOT_POS } from './geometry';

/** A table-talk yell to show over the scene. */
export interface SceneTalk {
  placement: BubblePlacement;
  text: string;
  speakerName: string;
  accent?: string;
  /** Changes per yell so the bubble pops again for a replacement yell. */
  id: string;
}

const LEFT_SEAT = 1;
const RIGHT_SEAT = 3;

const LedTab: React.FC = () => (
  <View
    accessibilityLabel="Led card"
    style={{ position: 'absolute', left: -3, top: -15, backgroundColor: COLORS.ink, borderTopLeftRadius: 5, borderTopRightRadius: 5, paddingHorizontal: 5, paddingVertical: 1 }}
  >
    <T x fixed size={10} color={COLORS.paper}>
      LED
    </T>
  </View>
);

const SuspectBadge: React.FC = () => (
  <View
    accessibilityLabel="Played off-suit"
    style={{
      position: 'absolute',
      right: -12,
      top: -12,
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: COLORS.tomato,
      borderWidth: 2,
      borderColor: COLORS.ink,
      alignItems: 'center',
      justifyContent: 'center',
    }}
  >
    <T px fixed size={8} color={COLORS.paper}>
      ?
    </T>
  </View>
);

/** A Call it! verdict on the board. */
export interface CallStampInfo {
  seat: number;
  card: Card;
  /** caught: the bluff card wears CAUGHT! and slides back to its owner.
   *  honest: they were telling the truth, the card stays, stamped HONEST. */
  kind: 'caught' | 'honest';
  id: number;
}

/** The stamp lands (big → card size, a little bounce), holds, and for a
 *  caught bluff the card then slides back toward the player who threw
 *  it and fades. Reduced motion: the end state, no movement. */
const CallStamp: React.FC<CallStampInfo & { reducedMotion?: boolean }> = ({ seat, card, kind, reducedMotion }) => {
  const [land] = useState(() => new Animated.Value(reducedMotion ? 1 : 0));
  const [away] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reducedMotion) return undefined;
    const seq = Animated.sequence([
      Animated.timing(land, { toValue: 1, duration: 320, easing: Easing.out(Easing.back(2.2)), useNativeDriver: true }),
      ...(kind === 'caught' ? [Animated.delay(1000), Animated.timing(away, { toValue: 1, duration: 600, easing: Easing.in(Easing.quad), useNativeDriver: true })] : []),
    ]);
    seq.start();
    return () => seq.stop();
  }, [land, away, kind, reducedMotion]);
  const pos = SLOT_POS[seat];
  const dx = seat === LEFT_SEAT ? -70 : seat === RIGHT_SEAT ? 70 : 0;
  const caught = kind === 'caught';
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        ...pos,
        zIndex: 3,
        opacity: away.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
        transform: [
          { translateX: away.interpolate({ inputRange: [0, 1], outputRange: [0, dx] }) },
          { translateY: away.interpolate({ inputRange: [0, 1], outputRange: [0, -60] }) },
          { scale: away.interpolate({ inputRange: [0, 1], outputRange: [1, 0.6] }) },
        ],
      }}
    >
      {/* A caught bluff left the table in the engine: draw it here so the
          stamp has something to land on. An honest card is still there. */}
      {caught ? <PixelCard card={card} size="sm" /> : null}
      <Animated.View
        testID={caught ? 'stamp-caught' : 'stamp-honest'}
        accessibilityLabel={caught ? 'Caught bluffing' : 'Honest play'}
        style={{
          position: 'absolute',
          left: -14,
          top: 26,
          backgroundColor: caught ? COLORS.tomato : COLORS.ink,
          borderWidth: 3,
          borderColor: caught ? COLORS.ink : COLORS.paper,
          paddingHorizontal: 5,
          paddingVertical: 4,
          opacity: land.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 1] }),
          transform: [
            { rotate: caught ? '-14deg' : '-10deg' },
            { scale: land.interpolate({ inputRange: [0, 1], outputRange: [2.4, 1] }) },
          ],
        }}
      >
        <T px fixed size={8} color={caught ? COLORS.paper : COLORS.sun} style={{ letterSpacing: 0 }}>
          {caught ? 'CAUGHT!' : 'HONEST'}
        </T>
      </Animated.View>
    </Animated.View>
  );
};

// ───────────── Card toss, round sweep, spades broken (scene coords)
/** Where a seat's card comes from: your hand below, your partner's bar
 *  above, an opponent's portrait. Measured from the card's slot centre. */
const CARD_W = 52;
const CARD_H = 74;
const slotCentre = (seat: number) => ({ x: SLOT_POS[seat].left + CARD_W / 2, y: SLOT_POS[seat].top + CARD_H / 2 });
const SEAT_POINT: Record<number, { x: number; y: number }> = {
  0: { x: 195, y: 330 },
  1: { x: 48, y: 58 },
  2: { x: 195, y: -40 },
  3: { x: 342, y: 58 },
};
const TOSS_ROT: Record<number, number> = { 0: -8, 1: -22, 2: 12, 3: 22 };
/** Cards that already landed this round, so a re-render (or the round's
 *  cards coming back for the win banner) never tosses them twice. */
const landed = new Set<string>();
const cardKey = (p: Play) => `${p.seat}:${p.card.suit}${p.card.rank}`;
/** When the round's winner shows, the sweep waits for the last card to
 *  land, gathers the cards under the winner, then sends the stack off. */
export const SWEEP_MS = { wait: 420, gather: 180, hold: 110, exit: 320 };

const PlayedCard: React.FC<{ play: Play; lead: boolean; winnerSeat: number | null; reducedMotion?: boolean; children: React.ReactNode }> = ({
  play,
  lead,
  winnerSeat,
  reducedMotion,
  children,
}) => {
  const key = cardKey(play);
  const [toss] = useState(() => new Animated.Value(reducedMotion || landed.has(key) ? 1 : 0));
  const [sweep] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (lead && !landed.has(key)) landed.clear();
    landed.add(key);
    if (reducedMotion) return undefined;
    const a = Animated.timing(toss, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [toss, key, lead, reducedMotion]);
  useEffect(() => {
    if (reducedMotion || winnerSeat === null) return undefined;
    const isWinner = winnerSeat === play.seat;
    const a = Animated.sequence([
      Animated.delay(SWEEP_MS.wait),
      Animated.timing(sweep, { toValue: 1, duration: isWinner ? 1 : SWEEP_MS.gather, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      Animated.delay(SWEEP_MS.hold),
      Animated.timing(sweep, { toValue: 2, duration: SWEEP_MS.exit, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
    ]);
    a.start();
    return () => a.stop();
  }, [sweep, winnerSeat, play.seat, reducedMotion]);
  const me = slotCentre(play.seat);
  const from = SEAT_POINT[play.seat];
  const fx = from.x - me.x;
  const fy = from.y - me.y;
  const rot = TOSS_ROT[play.seat];
  // Sweep: 0 → 1 gathers onto the winner's slot, 1 → 2 leaves for the
  // winner's seat, shrinking and fading.
  const win = winnerSeat === null ? me : slotCentre(winnerSeat);
  const dest = winnerSeat === null ? me : SEAT_POINT[winnerSeat];
  const gx = win.x - me.x;
  const gy = win.y - me.y;
  const ex = gx + (dest.x - win.x);
  const ey = gy + (dest.y - win.y);
  const exitRot = winnerSeat === 1 ? '-20deg' : '20deg';
  return (
    <Animated.View
      style={{
        opacity: sweep.interpolate({ inputRange: [0, 1, 1.6, 2], outputRange: [1, 1, 0.7, 0] }),
        transform: [
          { translateX: toss.interpolate({ inputRange: [0, 1], outputRange: [fx, 0] }) },
          { translateY: toss.interpolate({ inputRange: [0, 0.55, 1], outputRange: [fy, fy * 0.45 - 28, 0] }) },
          { translateX: sweep.interpolate({ inputRange: [0, 1, 2], outputRange: [0, gx, ex] }) },
          { translateY: sweep.interpolate({ inputRange: [0, 1, 2], outputRange: [0, gy, ey] }) },
          { rotate: toss.interpolate({ inputRange: [0, 1], outputRange: [`${rot}deg`, '0deg'] }) },
          { rotate: sweep.interpolate({ inputRange: [0, 1, 2], outputRange: ['0deg', '0deg', exitRot] }) },
          { scale: toss.interpolate({ inputRange: [0, 0.55, 0.85, 1], outputRange: [0.82, 1.08, 0.97, 1] }) },
          { scale: sweep.interpolate({ inputRange: [0, 1, 2], outputRange: [1, 1, 0.35] }) },
        ],
      }}
    >
      {children}
    </Animated.View>
  );
};

/** First spade of the deal: a SPADES BROKEN! stamp slams onto the table,
 *  holds, then drops toward the reminder pill under the scene. */
export const SpadesBrokenStamp: React.FC<{ reducedMotion?: boolean }> = ({ reducedMotion }) => {
  const [t] = useState(() => new Animated.Value(reducedMotion ? 1 : 0));
  const [away] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const a = Animated.sequence([
      reducedMotion ? Animated.delay(0) : Animated.timing(t, { toValue: 1, duration: 300, easing: Easing.out(Easing.back(2)), useNativeDriver: true }),
      Animated.delay(reducedMotion ? 1100 : 850),
      Animated.timing(away, { toValue: 1, duration: reducedMotion ? 200 : 360, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    ]);
    a.start();
    return () => a.stop();
  }, [t, away, reducedMotion]);
  return (
    <Animated.View
      pointerEvents="none"
      testID="spades-broken-stamp"
      accessibilityLabel="Spades broken"
      accessibilityLiveRegion="polite"
      style={{
        position: 'absolute',
        left: 105,
        top: 40,
        zIndex: 4,
        backgroundColor: COLORS.paper,
        borderWidth: 4,
        borderColor: COLORS.tomato,
        paddingHorizontal: 12,
        paddingVertical: 9,
        boxShadow: `0 0 0 3px ${COLORS.ink}`,
        opacity: Animated.multiply(
          t.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 1] }),
          away.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
        ),
        transform: [
          { translateY: away.interpolate({ inputRange: [0, 1], outputRange: [0, reducedMotion ? 0 : 150] }) },
          { rotate: '-7deg' },
          { scale: t.interpolate({ inputRange: [0, 1], outputRange: [2.6, 1] }) },
          { scale: away.interpolate({ inputRange: [0, 1], outputRange: [1, reducedMotion ? 1 : 0.3] }) },
        ],
      }}
    >
      <T px fixed size={14} color={COLORS.tomato} center style={{ lineHeight: 20 }}>
        {'SPADES\nBROKEN!'}
      </T>
    </Animated.View>
  );
};

/** Short sideways jolt of the table when a spade first slams down. */
const useJolt = (joltKey: number | undefined, reducedMotion?: boolean) => {
  const [x] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!joltKey || reducedMotion) return undefined;
    const a = Animated.sequence([7, -7, 4, -4, 0].map((v) => Animated.timing(x, { toValue: v, duration: 55, useNativeDriver: true })));
    a.start();
    return () => a.stop();
  }, [x, joltKey, reducedMotion]);
  return x;
};

/** The 390×252 backyard scene with both opponents and the cards in play. */
export const TableScene: React.FC<{
  left: SeatInfo;
  right: SeatInfo;
  plays: Play[];
  winnerSeat: number | null;
  maxH?: number;
  /** Opponents in the seats (default: the two neighbours, as in the tutorial). */
  leftWho?: SeatWho;
  rightWho?: SeatWho;
  /** Table talk: the yell on screen right now, if any. */
  talk?: SceneTalk | null;
  reducedMotion?: boolean;
  /** Scene height in scene units. 252 is the classic table; taller
   *  ("Table A" big board) crops the art at the sides and centres the
   *  seats, cards and bubbles — all still in their tested 390×252 layer. */
  sceneH?: number;
  /** Scene width in scene units. 390 is the classic table; wider
   *  (landscape phones) stretches the art and spreads the opponent
   *  seats to the edges, cards and bubbles centred in their layer. */
  sceneW?: number;
  /** Call it!: the off-suit card under suspicion (glows, "?"), and the
   *  led card gets a LED tab so the two read together. */
  suspect?: { seat: number; ledSeat: number } | null;
  /** Call it! verdict stamped on the board. */
  stamp?: CallStampInfo | null;
  /** Changes when the table should jolt (first spade of a deal). */
  joltKey?: number;
  /** Full-screen board (landscape): where the 390×252 layer sits, in scene
   *  units from the top (default: centred), and how far the opponent seats
   *  stay in from the scene's side edges (the notch insets). */
  layerTop?: number;
  edgeInset?: number;
  children?: React.ReactNode;
}> = ({ left, right, plays, winnerSeat, maxH, leftWho, rightWho, talk, reducedMotion, sceneH = 252, sceneW = 390, suspect, stamp, joltKey, layerTop, edgeInset = 0, children }) => {
  const jolt = useJolt(joltKey, reducedMotion);
  const spread = Math.max(0, Math.round((sceneW - 390) / 2 - edgeInset));
  return (
  <Scaled w={sceneW} h={sceneH} maxH={maxH}>
    {sceneH === 252 && sceneW === 390 ? (
      <Pix uri={IMAGES.scene} size={390} h={252} label="Backyard picnic table" />
    ) : (
      <Image
        source={{ uri: IMAGES.scene }}
        resizeMode="cover"
        accessibilityLabel="Backyard picnic table"
        style={[{ position: 'absolute', left: 0, top: 0, width: sceneW, height: sceneH }, { imageRendering: 'pixelated' } as unknown as ImageStyle]}
      />
    )}
    <Animated.View style={{ position: 'absolute', left: Math.round((sceneW - 390) / 2), top: Math.round(layerTop ?? (sceneH - 252) / 2), width: 390, height: 252, transform: [{ translateX: jolt }] }}>
    <OppSeat who={leftWho ?? { label: 'Left', name: 'Left neighbour', stem: 'jane' }} info={left} left={8 - spread} />
    <OppSeat who={rightWho ?? { label: 'Right', name: 'Right neighbour', stem: 'george' }} info={right} left={298 + spread} />
    {plays.map((p, i) => (
      <View key={cardKey(p)} style={{ position: 'absolute', ...SLOT_POS[p.seat], zIndex: winnerSeat === p.seat || suspect?.seat === p.seat ? 2 : 1 }}>
        <PlayedCard play={p} lead={i === 0} winnerSeat={winnerSeat} reducedMotion={reducedMotion}>
        <PixelCard
          card={p.card}
          size="sm"
          win={winnerSeat === p.seat}
          fade={winnerSeat !== null && winnerSeat !== p.seat}
          style={suspect?.seat === p.seat ? { boxShadow: `0 0 0 4px ${COLORS.sun}, 0 0 0 7px ${COLORS.ink}, 0 0 0 13px rgba(246,213,92,0.45)` } : undefined}
        />
        {suspect?.ledSeat === p.seat && suspect.seat !== p.seat ? <LedTab /> : null}
        {suspect?.seat === p.seat ? <SuspectBadge /> : null}
        </PlayedCard>
      </View>
    ))}
    {stamp ? <CallStamp key={stamp.id} {...stamp} reducedMotion={reducedMotion} /> : null}
    {talk ? (
      <SpeechBubble key={talk.id} text={talk.text} speakerName={talk.speakerName} placement={talk.placement} accent={talk.accent} reducedMotion={reducedMotion} />
    ) : null}
    {children}
    </Animated.View>
  </Scaled>
  );
};

/** Where each card of a hand sits (geometry in geometry.ts). */
export { handLayout } from './geometry';

/** Your hand (laid out by handLayout). */
export const Hand: React.FC<{
  cards: Card[];
  large?: boolean;
  /** One overlapped row (short screens, e.g. tutorial promise step). */
  singleRow?: boolean;
  /** Tall phone with spare height: bigger normal cards. */
  roomy?: boolean;
  isLegal: (c: Card) => boolean | null;
  pulse?: (c: Card) => boolean;
  onTap: (c: Card) => void;
  disabled?: boolean;
}> = ({ cards, large, singleRow, roomy, isLegal, pulse, onTap, disabled }) => {
  const col = useColumnWidth();
  const { wide } = useLayout();
  const { settings } = useApp();
  // The pointed-at card gently bounces so new players spot it.
  const [bounce] = useState(() => new Animated.Value(0));
  const anyPulse = pulse ? cards.some((c) => pulse(c)) : false;
  useEffect(() => {
    if (!anyPulse || settings.reducedMotion) {
      bounce.setValue(0);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bounce, { toValue: -9, duration: 480, useNativeDriver: true }),
        Animated.timing(bounce, { toValue: 0, duration: 480, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [anyPulse, bounce, settings.reducedMotion]);
  const lay = handLayout(cards.length, col, { large, singleRow, wide, roomy });
  return (
    <View style={{ height: lay.height, width: col, alignSelf: 'center' }}>
      {cards.map((c, i) => {
        const legal = isLegal(c);
        const pointed = pulse?.(c) ?? false;
        return (
          <Animated.View
            key={`${c.suit}${c.rank}`}
            style={{
              position: 'absolute',
              ...lay.pos(i),
              // Natural overlap order (later cards on top) for every card:
              // the pointed card lifts and rings instead of jumping the
              // stack, so no card's rank corner gets covered by a neighbour.
              zIndex: 1,
              transform: [{ translateY: pointed ? bounce : 0 }],
            }}
          >
            <PixelCard
              card={c}
              dims={{ w: lay.cw, h: lay.ch }}
              visibleWidth={lay.visible(i).w}
              visibleHeight={lay.visible(i).h}
              stripWidth={lay.visible(i).stripW}
              dim={legal === false}
              raised={pointed}
              win={pointed}
              onPress={() => onTap(c)}
              disabled={disabled}
            />
          </Animated.View>
        );
      })}
    </View>
  );
};

/**
 * Large cards on phones ("Table B"): one row that scrolls sideways,
 * grouped by suit. Playable cards sit higher; tapping one lifts it and
 * "Tap again to play" plays it, so a stray tap can't throw the wrong card.
 * A card you can't play still reports the tap (the game explains why).
 * Suit chips underneath jump the row to a suit; when your turn starts the
 * row scrolls to your first playable card.
 */
export const LargeHand: React.FC<{
  cards: Card[];
  isLegal: (c: Card) => boolean | null;
  onPlay: (c: Card) => void;
  disabled?: boolean;
}> = ({ cards, isLegal, onPlay, disabled }) => {
  const pal = usePalette();
  const scroll = useRef<ScrollViewInstance>(null);
  const [sel, setSel] = useState<string | null>(null);
  const id = (c: Card) => `${c.suit}${c.rank}`;
  const row = largeHandRow(cards.map((c) => c.suit));
  const myTurn = !disabled && cards.some((c) => isLegal(c) !== null);
  // A lifted card only counts while it's still in your hand on your turn.
  const picked = myTurn && cards.some((c) => id(c) === sel) ? sel : null;
  const firstLegal = myTurn ? cards.findIndex((c) => isLegal(c) === true) : -1;
  const handKey = cards.map(id).join(',');
  useEffect(() => {
    if (firstLegal >= 0) scroll.current?.scrollTo({ x: Math.max(0, row.xs[firstLegal] - LARGE_HAND.pad), animated: true });
    // Re-run when your turn starts or the hand changes, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myTurn, handKey]);

  const tap = (c: Card) => {
    const legal = isLegal(c);
    if (disabled || legal === null) return;
    if (legal === false) {
      onPlay(c); // the game shows why it can't be played
      return;
    }
    if (picked === id(c)) {
      setSel(null);
      onPlay(c);
    } else {
      setSel(id(c));
    }
  };

  const suits = (['S', 'H', 'C', 'D'] as Card['suit'][]).filter((s) => cards.some((c) => c.suit === s));
  const order = Array.from(new Set(cards.map((c) => c.suit)));
  const chipSuits = order.length ? order : suits;
  const pickedIdx = picked ? cards.findIndex((c) => id(c) === picked) : -1;

  return (
    <View testID="large-hand">
      <ScrollView
        ref={scroll}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ height: LARGE_HAND.rowH }}
        contentContainerStyle={{ width: row.width, height: LARGE_HAND.rowH }}
      >
        {cards.map((c, i) => {
          const legal = isLegal(c);
          const isPicked = picked === id(c);
          const top = isPicked ? LARGE_HAND.topPicked : legal === true ? LARGE_HAND.topLegal : LARGE_HAND.topOther;
          return (
            // Natural overlap order for every card (later cards on top), so
            // lifting a card never hides its neighbour; it rises and rings.
            <View key={id(c)} style={{ position: 'absolute', left: row.xs[i], top, zIndex: 1 }}>
              <PixelCard
                card={c}
                dims={{ w: LARGE_HAND.cw, h: LARGE_HAND.ch }}
                visibleWidth={row.visibleW(i)}
                stripWidth={LARGE_HAND.step}
                dim={legal === false}
                win={isPicked}
                onPress={() => tap(c)}
                disabled={disabled}
              />
            </View>
          );
        })}
        {pickedIdx >= 0 ? (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: Math.max(4, row.xs[pickedIdx] - 10),
              top: 0,
              zIndex: 3,
              backgroundColor: COLORS.ink,
              borderRadius: 12,
              paddingHorizontal: 8,
              paddingVertical: 1,
            }}
          >
            <T x fixed size={11} color={COLORS.paper}>
              Tap again to play
            </T>
          </View>
        ) : null}
      </ScrollView>
      <View style={{ flexDirection: 'row', gap: 6, marginHorizontal: 12, marginTop: 6 }} accessibilityLabel="Jump to a suit">
        {chipSuits.map((s) => {
          const first = cards.findIndex((c) => c.suit === s);
          const n = cards.filter((c) => c.suit === s).length;
          const playable = myTurn && cards.some((c) => c.suit === s && isLegal(c) === true);
          return (
            <Pressable
              key={s}
              onPress={() => scroll.current?.scrollTo({ x: Math.max(0, row.xs[first] - LARGE_HAND.pad), animated: true })}
              accessibilityRole="button"
              accessibilityLabel={`${SUIT_NAME[s]}, ${n} ${n === 1 ? 'card' : 'cards'}${playable ? ', playable' : ''}`}
              style={{
                flex: 1,
                minHeight: 44,
                borderWidth: 3,
                borderColor: COLORS.ink,
                borderRadius: 8,
                backgroundColor: playable ? COLORS.sun : COLORS.paper,
                boxShadow: playable ? `0 0 0 2px ${pal.tomato}` : undefined,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
            >
              <SuitImg suit={s} size={18} />
              <T x size={14}>
                {n}
              </T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

export const YouPanel: React.FC<{ info: SeatInfo; roundsLeft: number; compact?: boolean; chip?: React.ReactNode; style?: StyleProp<ViewStyle> }> = ({ info, roundsLeft, compact, chip, style }) => (
  <View
    style={[
      {
        marginHorizontal: 16,
        backgroundColor: COLORS.paper,
        borderWidth: 4,
        borderColor: COLORS.ink,
        borderRadius: 10,
        paddingVertical: compact ? 5 : 10,
        paddingHorizontal: 14,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
      },
      style,
    ]}
  >
    <View style={{ flex: 1 }}>
      <T x size={12}>
        YOU
      </T>
      <T x size={15} numberOfLines={1}>
        Promised {info.promise} • Won {info.won}
      </T>
      <T size={compact ? 14 : 20} style={{ letterSpacing: 3, minHeight: compact ? 0 : 26 }}>
        {info.dots}
      </T>
    </View>
    {chip}
    <T fixed size={12} center numberOfLines={1} style={{ width: 100 }}>
      {roundsLeft} rounds left
    </T>
  </View>
);

/**
 * Phone version of your info: one slim line above the hand instead of
 * the panel below it, so the play screen fits without scrolling. Same
 * facts and words as YouPanel (promise, won, dots, rounds left); the
 * dots are the only part allowed to squeeze on the narrowest screens,
 * since the numbers beside them carry the same information.
 */
export const YouLine: React.FC<{ info: SeatInfo; roundsLeft: number; compact?: boolean; chip?: React.ReactNode; style?: StyleProp<ViewStyle> }> = ({ info, roundsLeft, compact, chip, style }) => {
  const parts = youLineParts(info.promise, info.won, info.dots, roundsLeft);
  return (
    <View
      style={[
        {
          marginHorizontal: 12,
          minHeight: compact ? 32 : 34,
          backgroundColor: COLORS.paper,
          borderWidth: 3,
          borderColor: COLORS.ink,
          borderRadius: 8,
          paddingVertical: compact ? 3 : 4,
          paddingHorizontal: 8,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
        },
        style,
      ]}
    >
      {chip ? (
        <>
          <T x size={11} numberOfLines={1} style={{ flexShrink: 1 }}>
            {parts.left}
          </T>
          <View style={{ flex: 1 }} />
          {chip}
        </>
      ) : (
        // Narrow lines step down: no dots, "7 left", no "YOU ·", then
        // no rounds left (your hand shows that too).
        <FitOne
          style={{ flex: 1 }}
          options={[
            [parts.left, parts.dots, parts.right],
            [parts.left, '', parts.right],
            [parts.left, '', parts.rightShort],
            [parts.leftShort, '', parts.rightShort],
            [parts.leftShort, '', ''],
            // A render function for FitOne, not a component.
            // eslint-disable-next-line react/display-name
          ].map(([left, dots, right]) => (measuring: boolean) => (
            <View style={{ flex: measuring ? undefined : 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <T x size={11} numberOfLines={1}>
                {left}
              </T>
              {dots ? (
                <T fixed size={9} numberOfLines={1}>
                  {dots}
                </T>
              ) : null}
              <View style={{ flex: 1, minWidth: 8 }} />
              {right ? (
                <T fixed size={10} numberOfLines={1}>
                  {right}
                </T>
              ) : null}
            </View>
          ))}
        />
      )}
    </View>
  );
};

export const Coach: React.FC<{ text: string; tut?: boolean; action?: React.ReactNode; compact?: boolean }> = ({ text, tut, action, compact }) => (
  <View style={{ marginHorizontal: 12, minHeight: compact ? 56 : 64 }}>
    <View
      style={{
        backgroundColor: tut ? COLORS.note : COLORS.paper,
        borderWidth: 4,
        borderColor: COLORS.ink,
        borderRadius: 10,
        paddingVertical: compact ? 6 : 8,
        paddingHorizontal: 12,
        flexDirection: 'row',
        gap: 10,
        alignItems: 'center',
        minHeight: compact ? 48 : 56,
      }}
    >
      <T x size={15} style={{ flex: 1 }} accessibilityLiveRegion="polite">
        {text}
      </T>
      {action}
    </View>
  </View>
);
