// Promise picker — design canvas floating promise sheet. 1–13 grid, a
// dashed "Go zero" bar, live help for the tapped number, team total.
import React, { useEffect, useState } from 'react';
import { Animated, View } from 'react-native';
import { Pressable } from './Pressable';
import { COLORS } from '../constants/theme';
import { likelyWinnersHint } from '../engine/ai';
import { type Card } from '../engine/cards';
import { BtnP, T, usePalette } from './ui';
import { useHaptics } from '../feedback/haptics';
import { useApp } from '../state/store';

const Num: React.FC<{ n: number; on: boolean; onPress: () => void; hint?: boolean; pulse?: boolean; size?: number }> = ({ n, on, onPress, hint, pulse, size = 48 }) => {
  const pal = usePalette();
  const [scale] = useState(() => new Animated.Value(1));
  const pulsing = !!pulse && !on;
  useEffect(() => {
    if (!pulsing) {
      scale.setValue(1);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(scale, { toValue: 1.18, duration: 550, useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1, duration: 550, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulsing, scale]);
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Promise ${n} rounds`}
      accessibilityState={{ selected: on }}
      style={{
        width: size,
        height: size,
        borderWidth: 3,
        borderColor: hint && !on ? pal.tomato : COLORS.ink,
        backgroundColor: on ? pal.tomato : COLORS.paper,
        borderRadius: 6,
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: on ? 'none' : `0 3px 0 ${COLORS.ink}`,
        transform: [{ translateY: on ? 3 : 0 }],
      }}
    >
      <T px size={16} color={on ? '#fff' : COLORS.ink}>
        {n}
      </T>
    </Pressable>
    </Animated.View>
  );
};

export const PromisePicker: React.FC<{
  hand: Card[];
  partnerPromise: number | null;
  partnerName: string;
  seePartnerPromise: boolean;
  opponentPromises: { name: string; promise: number }[];
  /** Solo table: list each opponent's own promise, no partner line. */
  solo?: boolean;
  onConfirm: (n: number) => void;
  /** Tutorial mode: only `suggested` is the right answer; other taps show hints. */
  suggested?: number;
  onWrongTap?: (n: number) => void;
  /** Guided tutorial: other taps still select (Milo reacts, then accepts). */
  guided?: boolean;
  /** Tutorial: pulse the suggested number so new players spot it. */
  pulseSuggested?: boolean;
  /** Tutorial coaching line shown in place of the computed help. */
  helpOverride?: string;
  /** Hard / Expert: no advice on how many rounds your hand will win. */
  noHints?: boolean;
  /** Tiny screens: smaller numbers and tighter spacing so the confirm
      button stays on screen. */
  compact?: boolean;
  /** Landscape phone side panel: everything fits the short panel with
      no scrolling — one-line title/lines, 38px numbers in two rows,
      Go zero and confirm side by side. */
  landscape?: boolean;
  /** Rendered at the right of the title row (the Bag button in game). */
  headerRight?: React.ReactNode;
  /** Rendered under the promise lines (the clover-ready hint in game). */
  banner?: React.ReactNode;
  /** Called after a number (or go zero) is picked, e.g. so a landscape
   *  side panel can scroll its confirm button into view. */
  onPick?: (n: number) => void;
}> = ({ hand, partnerPromise, partnerName, seePartnerPromise, opponentPromises, solo, onConfirm, suggested, onWrongTap, helpOverride, noHints, guided, pulseSuggested, compact, landscape, headerRight, banner, onPick }) => {
  const pal = usePalette();
  const { settings } = useApp();
  const [picked, setPicked] = useState<number | null>(null);
  const likely = likelyWinnersHint(hand);
  const buzz = useHaptics();
  const tap = (n: number) => {
    buzz('tick');
    if (suggested !== undefined && n !== suggested) {
      onWrongTap?.(n);
      if (!guided) return;
    }
    setPicked(n);
    onPick?.(n);
  };
  const help =
    helpOverride ??
    (picked === null
      ? 'Tap a number to see how it looks with your hand.'
      : picked === 0
        ? 'Go zero is +100 if you win none, -100 if you win even one.'
        : picked <= likely
          ? `${picked} is safe with this hand.`
          : `${picked} is bold — you have about ${likely} likely winners.`);
  const otherSide = opponentPromises.reduce((s, o) => s + o.promise, 0);
  const partnerKnown = seePartnerPromise && partnerPromise !== null;
  const team = picked !== null && partnerKnown ? picked + (partnerPromise ?? 0) : null;

  return (
    <View
      style={{
        backgroundColor: COLORS.paper,
        borderWidth: 4,
        borderColor: COLORS.ink,
        borderRadius: 18,
        paddingVertical: landscape ? 5 : compact ? 8 : 12,
        paddingHorizontal: landscape ? 10 : 14,
        boxShadow: '0 -6px 0 rgba(29,42,68,0.18)',
        gap: landscape ? 4 : compact ? 3 : 6,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
        <T x size={compact ? 16 : 18} accessibilityRole="header" style={{ flex: 1 }} numberOfLines={landscape ? 1 : undefined}>
          {landscape ? 'Promise?' : 'How many rounds will you win?'}
        </T>
        {headerRight}
      </View>
      {landscape ? (
        <T size={12} numberOfLines={1}>
          {picked !== null && !(noHints && helpOverride === undefined)
            ? help
            : solo
              ? opponentPromises.map((o) => `${o.name} ${o.promise}`).join(' · ')
              : `${partnerKnown ? `${partnerName} promised ${partnerPromise}` : `${partnerName} promises after you`} · They promised ${otherSide}${team !== null ? ` · Together ${team}` : ''}`}
        </T>
      ) : (
        <T size={compact ? 12 : 13}>
          {solo
            ? opponentPromises.map((o) => `${o.name} promised ${o.promise}`).join(' • ')
            : `${partnerKnown ? `${partnerName} promised ${partnerPromise}` : `${partnerName} will promise after you`}\nThe other side promised ${otherSide} together`}
        </T>
      )}
      {banner}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: landscape || compact ? 4 : 6, justifyContent: 'center' }}>
        {Array.from({ length: 13 }).map((_, i) => (
          <Num key={i + 1} n={i + 1} size={landscape ? 38 : compact ? 32 : 48} on={picked === i + 1} hint={suggested === i + 1} pulse={pulseSuggested && !settings.reducedMotion && suggested === i + 1} onPress={() => tap(i + 1)} />
        ))}
      </View>
      {landscape ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable
            onPress={() => tap(0)}
            accessibilityRole="button"
            accessibilityLabel="Go zero — win zero rounds"
            accessibilityState={{ selected: picked === 0 }}
            style={{
              flex: 1,
              height: 42,
              borderWidth: 3,
              borderStyle: 'dashed',
              borderColor: COLORS.ink,
              borderRadius: 6,
              backgroundColor: picked === 0 ? pal.tomato : COLORS.paper,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <T x size={13} color={picked === 0 ? '#fff' : COLORS.ink}>
              Go zero
            </T>
          </Pressable>
          <Pressable
            onPress={() => picked !== null && onConfirm(picked)}
            disabled={picked === null}
            accessibilityRole="button"
            accessibilityLabel={picked === null ? 'Pick a number' : picked === 0 ? 'Go zero' : `Promise ${picked}`}
            accessibilityState={{ disabled: picked === null }}
            testID="confirm-promise"
            style={{
              flex: 1.2,
              height: 42,
              borderWidth: 4,
              borderColor: picked === null ? COLORS.disabledLine : COLORS.ink,
              borderRadius: 6,
              backgroundColor: picked === null ? COLORS.disabled : pal.tomato,
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: `0 4px 0 ${picked === null ? COLORS.disabledLine : COLORS.ink}`,
            }}
          >
            <T px size={13} color={picked === null ? COLORS.disabledInk : '#fff'} center>
              {picked === null ? 'PICK ONE' : picked === 0 ? 'GO ZERO' : `PROMISE ${picked}`}
            </T>
          </Pressable>
        </View>
      ) : (
        <>
          <Pressable
            onPress={() => tap(0)}
            accessibilityRole="button"
            accessibilityLabel="Go zero — win zero rounds"
            accessibilityState={{ selected: picked === 0 }}
            style={{
              height: compact ? 34 : 40,
              borderWidth: 3,
              borderStyle: 'dashed',
              borderColor: COLORS.ink,
              borderRadius: 6,
              backgroundColor: picked === 0 ? pal.tomato : COLORS.paper,
              alignItems: 'center',
              justifyContent: 'center',
              marginTop: 2,
            }}
          >
            <T x size={compact ? 12 : 14} color={picked === 0 ? '#fff' : COLORS.ink}>
              Go zero — win zero rounds
            </T>
          </Pressable>
          {noHints && helpOverride === undefined ? null : (
            <T x size={compact ? 12 : 13} style={{ minHeight: compact ? 20 : 34 }}>
              {help}
            </T>
          )}
          {team !== null ? <T size={compact ? 12 : 13}>Together you promised {team}</T> : null}
          <BtnP
            label={picked === null ? 'Pick a number' : picked === 0 ? 'Go zero' : `Promise ${picked}`}
            size={13}
            disabled={picked === null}
            onPress={() => picked !== null && onConfirm(picked)}
            testID="confirm-promise"
          />
        </>
      )}
    </View>
  );
};
