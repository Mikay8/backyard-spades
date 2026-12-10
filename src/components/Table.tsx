// Game-table pieces — design canvas "The Card Table" / prototype table.
// Shared by the real game and the interactive tutorial.
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Image, ScrollView, View, type ImageStyle, type ScrollViewInstance } from 'react-native';
import { Pressable } from './Pressable';
import { useApp } from '../state/store';
import { SpeechBubble, type BubblePlacement } from './SpeechBubble';
import { IMAGES } from '../assets/images';
import { COLORS } from '../constants/theme';
import { type Card, type Play } from '../engine/cards';
import { Scaled, useColumnWidth, useLayout } from './Scaled';
import { LARGE_HAND, SLOT_POS, handLayout, largeHandRow, youLineParts } from './geometry';
import { Bar, CardBacks, Frame, IconBtn, PixelCard, Pix, SuitImg, T, promiseDots, ItemIcon, usePalette } from './ui';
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
}> = ({ us, them, deal, target, onPause, onClose, onSettings, compact }) => (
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
              YOU {us}
            </T>
          ) : (
            <T px size={16} numberOfLines={1}>
              YOU {us}
            </T>
          )}
          <Bar pct={(100 * us) / target} height={8} label={`You, toward ${target}`} />
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          {compact ? (
            <T x size={15} numberOfLines={1}>
              THEM {them}
            </T>
          ) : (
            <T px size={16} numberOfLines={1}>
              THEM {them}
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
  stem: string;
  mood: 'happy' | 'neutral' | 'wince';
  item?: string | null;
  info: SeatInfo;
  tiny?: boolean;
  speaking?: boolean;
}> = ({ name, stem, mood, item, info, tiny, speaking }) => (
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
      label={`${name}, your partner`}
      style={[{ margin: 4 }, speaking ? { transform: [{ scale: 1.08 }] } : null]}
    />
    <View style={{ flex: 1, minWidth: 0 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <T x size={15} numberOfLines={1} style={{ flexShrink: 1 }}>
          {name}
        </T>
        {item ? <ItemIcon id={item} size={16} label="Equipped item" /> : null}
        <T size={11} numberOfLines={1}>
          · your partner
        </T>
      </View>
      <T size={13} numberOfLines={1}>
        Promised {info.promise} · Won {info.won}
        {info.dots ? `  ${info.dots}` : ''}
      </T>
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
  /** The Tell: suits this opponent is proven out of (suit letters), shown
   *  as small badges under the seat tag. Only with the Private Eye as
   *  your partner. */
  voids?: string[];
  /** Caught-lie fallout: this seat just lost a heart. */
  heartLost?: boolean;
}

const OppSeat: React.FC<{ who: SeatWho; info: SeatInfo; left: number }> = ({ who, info, left }) => (
  <View style={{ position: 'absolute', left, top: 18 }}>
    <Frame stem={who.stem} size={80} mood={who.mood} label={`${who.name}, the other side`} style={who.speaking ? { transform: [{ scale: 1.08 }] } : undefined} />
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
    {who.heartLost ? (
      <View
        style={{
          marginTop: 4,
          marginHorizontal: 4,
          width: 84,
          backgroundColor: '#F6C6C6',
          borderWidth: 3,
          borderColor: COLORS.ink,
          borderRadius: 6,
          padding: 3,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 4,
        }}
        accessibilityLabel={`${who.name} lost a heart`}
      >
        <Pix uri={IMAGES['s-H']} size={13} />
        <T x size={10} fixed>
          −1 heart
        </T>
      </View>
    ) : null}
    {who.voids && who.voids.length > 0 ? (
      <View
        style={{
          marginTop: 4,
          marginHorizontal: 4,
          width: 84,
          backgroundColor: COLORS.sun,
          borderWidth: 3,
          borderColor: COLORS.ink,
          borderRadius: 6,
          padding: 3,
        }}
        accessibilityLabel={`The Private Eye noticed: ${who.name} has no ${who.voids.map((s) => SUIT_NAME[s as keyof typeof SUIT_NAME]).join(', no ')}`}
      >
        <T x size={10} fixed center style={{ lineHeight: 13 }}>
          {who.voids.map((s) => `No ${SUIT_NAME[s as keyof typeof SUIT_NAME]}`).join('\n')}
        </T>
      </View>
    ) : null}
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
  children?: React.ReactNode;
}> = ({ left, right, plays, winnerSeat, maxH, leftWho, rightWho, talk, reducedMotion, sceneH = 252, children }) => (
  <Scaled w={390} h={sceneH} maxH={maxH}>
    {sceneH === 252 ? (
      <Pix uri={IMAGES.scene} size={390} h={252} label="Backyard picnic table" />
    ) : (
      <Image
        source={{ uri: IMAGES.scene }}
        resizeMode="cover"
        accessibilityLabel="Backyard picnic table"
        style={[{ position: 'absolute', left: 0, top: 0, width: 390, height: sceneH }, { imageRendering: 'pixelated' } as unknown as ImageStyle]}
      />
    )}
    <View style={{ position: 'absolute', left: 0, top: Math.round((sceneH - 252) / 2), width: 390, height: 252 }}>
    <OppSeat who={leftWho ?? { label: 'Left', name: 'Left neighbour', stem: 'jane' }} info={left} left={8} />
    <OppSeat who={rightWho ?? { label: 'Right', name: 'Right neighbour', stem: 'george' }} info={right} left={298} />
    {plays.map((p) => (
      <View key={`${p.seat}`} style={{ position: 'absolute', ...SLOT_POS[p.seat], zIndex: winnerSeat === p.seat ? 2 : 1 }}>
        <PixelCard card={p.card} size="sm" win={winnerSeat === p.seat} fade={winnerSeat !== null && winnerSeat !== p.seat} />
      </View>
    ))}
    {talk ? (
      <SpeechBubble key={talk.id} text={talk.text} speakerName={talk.speakerName} placement={talk.placement} accent={talk.accent} reducedMotion={reducedMotion} />
    ) : null}
    {children}
    </View>
  </Scaled>
);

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

export const YouPanel: React.FC<{ info: SeatInfo; roundsLeft: number; compact?: boolean }> = ({ info, roundsLeft, compact }) => (
  <View
    style={{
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
    }}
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
export const YouLine: React.FC<{ info: SeatInfo; roundsLeft: number; compact?: boolean }> = ({ info, roundsLeft, compact }) => {
  const parts = youLineParts(info.promise, info.won, info.dots, roundsLeft);
  return (
    <View
      style={{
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
      }}
    >
      <T x size={11} numberOfLines={1} style={{ flexShrink: 0 }}>
        {parts.left}
      </T>
      {parts.dots ? (
        <T fixed size={9} numberOfLines={1} style={{ flexShrink: 1 }}>
          {parts.dots}
        </T>
      ) : null}
      <View style={{ flex: 1 }} />
      <T fixed size={10} numberOfLines={1} style={{ flexShrink: 0 }}>
        {parts.right}
      </T>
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
