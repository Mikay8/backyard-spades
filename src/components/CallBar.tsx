// Call it! without a popup. When an opponent plays off-suit on Hard or
// Expert, the question docks where your YOU line sits, so the board —
// the suspect card, the led card and who played them — stays in view.
// After the call the same spot shows the verdict: green for a caught
// bluff, red when they were telling the truth.
import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { Pressable } from './Pressable';
import { COLORS } from '../constants/theme';
import type { Suit } from '../engine/cards';
import { Avatar, BtnS, T, usePalette } from './ui';

const GLYPH: Record<Suit, string> = { S: '♠', H: '♥', D: '♦', C: '♣' };
const NAME: Record<Suit, string> = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' };
const suitColor = (s: Suit) => (s === 'H' || s === 'D' ? COLORS.cardRed : COLORS.ink);

const box: ViewStyle = {
  borderWidth: 3,
  borderColor: COLORS.ink,
  borderRadius: 10,
  boxShadow: `0 4px 0 ${COLORS.ink}`,
  paddingVertical: 4,
  paddingHorizontal: 8,
};

/** The question, in one row about as tall as the YOU line it covers:
 *  who played what on which lead, and the two answers. */
export const CallPrompt: React.FC<{
  name: string;
  stem: string;
  played: Suit;
  led: Suit;
  onCall: () => void;
  onLetGo: () => void;
  style?: StyleProp<ViewStyle>;
}> = ({ name, stem, played, led, onCall, onLetGo, style }) => (
  <View
    testID="call-prompt"
    accessibilityRole="alert"
    accessibilityLabel={`${name} played ${NAME[played]} on a ${NAME[led]} lead. Bluffing? Right: plus 10 points. Wrong: minus 10 points.`}
    style={[box, { backgroundColor: COLORS.paper, flexDirection: 'row', alignItems: 'center', gap: 6 }, style]}
  >
    <View style={{ borderWidth: 2, borderColor: COLORS.tomato, backgroundColor: COLORS.wood }}>
      <Avatar stem={stem} size={26} label={name} />
    </View>
    <View style={{ flex: 1, minWidth: 0 }}>
      <T x size={13} numberOfLines={1}>
        {name} <T x size={13} color={suitColor(played)}>{GLYPH[played]}</T> on <T x size={13} color={suitColor(led)}>{GLYPH[led]}</T>
      </T>
      <T size={11} numberOfLines={1}>
        Bluff? ±10
      </T>
    </View>
    <BtnS onPress={onCall} testID="call-it" style={{ minHeight: 38, paddingVertical: 0, paddingHorizontal: 10, backgroundColor: COLORS.sun }}>
      <T x size={13}>Call it!</T>
    </BtnS>
    <BtnS onPress={onLetGo} testID="let-it-go" style={{ minHeight: 38, paddingVertical: 0, paddingHorizontal: 10 }}>
      <T x size={13}>Let go</T>
    </BtnS>
  </View>
);

/** The verdict, one line in the same spot. Tap to dismiss early. The
 *  longer explanation goes to screen readers only. */
export const CallVerdict: React.FC<{
  good: boolean;
  points: string | null;
  title: string;
  text: string;
  onDismiss: () => void;
  style?: StyleProp<ViewStyle>;
}> = ({ good, points, title, text, onDismiss, style }) => {
  const pal = usePalette();
  return (
    <Pressable
      onPress={onDismiss}
      testID="call-result"
      accessibilityRole="alert"
      accessibilityLabel={`${title}. ${text} ${points ?? ''}`.trim()}
      style={[box, { backgroundColor: good ? pal.ok : pal.bad, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40, paddingVertical: 4 }, style]}
    >
      {points ? (
        <T px fixed size={14} color={good ? COLORS.sun : COLORS.paper}>
          {points}
        </T>
      ) : null}
      <T x size={14} color={COLORS.paper} numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>
        {title}
      </T>
    </Pressable>
  );
};

export { GLYPH as SUIT_GLYPH, NAME as SUIT_WORD };
