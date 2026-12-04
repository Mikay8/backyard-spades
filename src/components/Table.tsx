// Game-table pieces — design canvas "The Card Table" / prototype table.
// Shared by the real game and the interactive tutorial.
import React, { useEffect, useState } from 'react';
import { Animated, View } from 'react-native';
import { useApp } from '../state/store';
import { SpeechBubble, type BubblePlacement } from './SpeechBubble';
import { IMAGES } from '../assets/images';
import { COLORS } from '../constants/theme';
import { type Card, type Play } from '../engine/cards';
import { Scaled, useColumnWidth, useLayout } from './Scaled';
import { Bar, CardBacks, Frame, IconBtn, PixelCard, Pix, T, promiseDots, ItemIcon } from './ui';

export const TopBar: React.FC<{
  us: number;
  them: number;
  deal: number;
  target: number;
  onPause?: () => void;
  onClose?: () => void;
  onSettings?: () => void;
}> = ({ us, them, deal, target, onPause, onClose, onSettings }) => (
  <View style={{ height: 60, paddingHorizontal: 12, paddingTop: 8, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
    {onPause ? <IconBtn icon="pause" label="Pause" onPress={onPause} /> : onClose ? <IconBtn icon="close" label="Leave tutorial" onPress={onClose} /> : <View style={{ width: 44 }} />}
    <View style={{ flex: 1 }}>
      <T px size={11} center>
        YOU {us} • THEM {them}
      </T>
      <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>
        <Bar pct={(100 * us) / target} height={10} style={{ flex: 1 }} label={`You, toward ${target}`} />
        <Bar pct={(100 * them) / target} kind="them" height={10} style={{ flex: 1 }} label={`Them, toward ${target}`} />
      </View>
      <T size={10} center style={{ marginTop: 2 }}>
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
  /** Table talk: the partner is yelling right now (portrait pops). */
  speaking?: boolean;
}> = ({ name, stem, mood, item, info, compact, speaking }) => (
  <View style={{ flexDirection: 'row', gap: 12, justifyContent: 'center', alignItems: 'center', height: compact ? 84 : 100 }}>
    <Frame stem={stem} size={compact ? 56 : 80} mood={mood} item={item} label={name} style={speaking ? { transform: [{ scale: 1.08 }] } : undefined} />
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
}

const OppSeat: React.FC<{ who: SeatWho; info: SeatInfo; left: number }> = ({ who, info, left }) => (
  <View style={{ position: 'absolute', left, top: 18 }}>
    <Frame stem={who.stem} size={80} mood={who.mood} label={`${who.name}, the other side`} style={who.speaking ? { transform: [{ scale: 1.08 }] } : undefined} />
    <View
      style={{
        marginTop: 10,
        marginHorizontal: 4,
        width: 80,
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

const SLOT_POS: Record<number, { left: number; top: number }> = {
  0: { left: 169, top: 140 },
  1: { left: 100, top: 88 },
  2: { left: 169, top: 38 },
  3: { left: 238, top: 88 },
};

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
  children?: React.ReactNode;
}> = ({ left, right, plays, winnerSeat, maxH, leftWho, rightWho, talk, reducedMotion, children }) => (
  <Scaled w={390} h={252} maxH={maxH}>
    <Pix uri={IMAGES.scene} size={390} h={252} label="Backyard picnic table" />
    <OppSeat who={leftWho ?? { label: 'Left', name: 'Left neighbour', stem: 'walter' }} info={left} left={8} />
    <OppSeat who={rightWho ?? { label: 'Right', name: 'Right neighbour', stem: 'dottie' }} info={right} left={298} />
    {plays.map((p) => (
      <View key={`${p.seat}`} style={{ position: 'absolute', ...SLOT_POS[p.seat], zIndex: winnerSeat === p.seat ? 2 : 1 }}>
        <PixelCard card={p.card} size="sm" win={winnerSeat === p.seat} fade={winnerSeat !== null && winnerSeat !== p.seat} />
      </View>
    ))}
    {talk ? (
      <SpeechBubble key={talk.id} text={talk.text} speakerName={talk.speakerName} placement={talk.placement} accent={talk.accent} reducedMotion={reducedMotion} />
    ) : null}
    {children}
  </Scaled>
);

/** Where each card of a hand sits. On phones: one row up to 7 cards,
 *  otherwise two overlapping rows. On wide screens (tablet / desktop) cards
 *  are large and the whole hand fits on one row when the column allows. */
export const handLayout = (n: number, col: number, opts: { large?: boolean; singleRow?: boolean; wide?: boolean }) => {
  const big = opts.large || opts.wide;
  const cw = big ? 72 : 58;
  const ch = big ? 104 : 84;
  const avail = col - 32;
  const maxStep = opts.wide ? 60 : 52;
  // Wide: one row if every card still shows at least its corner (40px).
  const oneRow = opts.singleRow || n <= 7 || (opts.wide && avail >= cw + (n - 1) * 40);
  const cols = oneRow ? n : Math.ceil(n / 2);
  const step = cols > 1 ? Math.min(maxStep, Math.floor((avail - cw) / (cols - 1))) : 0;
  const rowW = cw + (cols - 1) * step;
  const x0 = Math.round((col - rowW) / 2);
  const rowH = big ? 70 : 58;
  const rows = n > cols ? 2 : 1;
  return {
    big,
    cw,
    ch,
    height: 6 + (rows - 1) * rowH + ch + 14,
    pos: (i: number) => ({ left: x0 + (i % Math.max(cols, 1)) * step, top: 6 + Math.floor(i / Math.max(cols, 1)) * rowH }),
  };
};

/** Your hand (laid out by handLayout). */
export const Hand: React.FC<{
  cards: Card[];
  large?: boolean;
  /** One overlapped row (short screens, e.g. tutorial promise step). */
  singleRow?: boolean;
  isLegal: (c: Card) => boolean | null;
  pulse?: (c: Card) => boolean;
  onTap: (c: Card) => void;
  disabled?: boolean;
}> = ({ cards, large, singleRow, isLegal, pulse, onTap, disabled }) => {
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
  const lay = handLayout(cards.length, col, { large, singleRow, wide });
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
              zIndex: pointed ? 2 : 1,
              transform: [{ translateY: pointed ? bounce : 0 }],
            }}
          >
            <PixelCard
              card={c}
              size={lay.big ? 'lg' : 'md'}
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
    <View>
      <T x size={12}>
        YOU
      </T>
      <T px fixed size={12}>
        Promised {info.promise} • Won {info.won}
      </T>
      <T size={compact ? 14 : 20} style={{ letterSpacing: 3, minHeight: compact ? 0 : 26 }}>
        {info.dots}
      </T>
    </View>
    <T fixed size={12} center style={{ width: 64 }}>
      {roundsLeft} rounds left
    </T>
  </View>
);

export const Coach: React.FC<{ text: string; tut?: boolean; action?: React.ReactNode }> = ({ text, tut, action }) => (
  <View style={{ marginHorizontal: 12, minHeight: 64 }}>
    <View
      style={{
        backgroundColor: tut ? COLORS.note : COLORS.paper,
        borderWidth: 4,
        borderColor: COLORS.ink,
        borderRadius: 10,
        paddingVertical: 8,
        paddingHorizontal: 12,
        flexDirection: 'row',
        gap: 10,
        alignItems: 'center',
        minHeight: 56,
      }}
    >
      <T x size={15} style={{ flex: 1 }} accessibilityLiveRegion="polite">
        {text}
      </T>
      {action}
    </View>
  </View>
);
