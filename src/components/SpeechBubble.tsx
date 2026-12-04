// Speech bubble for table talk — pops beside whoever is yelling, never
// over the cards in play, and never blocks a tap. Placements are in the
// TableScene's 390×252 coordinates; 'inline' is for the promise phase,
// where the scene is not on screen.
import React, { useEffect, useState } from 'react';
import { Animated, View, type ViewStyle } from 'react-native';
import { COLORS } from '../constants/theme';
import { T } from './ui';

export type BubblePlacement = 'partner' | 'left' | 'right' | 'inline';

const PLACEMENT: Record<BubblePlacement, ViewStyle> = {
  // Top-center of the scene, above the partner's card slot, tail pointing
  // up toward the partner row.
  partner: { position: 'absolute', left: 95, top: 2, width: 200, zIndex: 10 },
  // Beside the left opponent's portrait, tail pointing left at them.
  left: { position: 'absolute', left: 92, top: 2, width: 168, zIndex: 10 },
  // Beside the right opponent's portrait, tail pointing right at them.
  right: { position: 'absolute', right: 92, top: 2, width: 168, zIndex: 10 },
  inline: { position: 'relative', alignSelf: 'stretch', zIndex: 10 },
};

// Worst-case bubble rectangles live in geometry.ts so a unit test can pin
// them against the card slots' rank zones.
export { BUBBLE_RECT } from './geometry';

const TAIL: Record<BubblePlacement, ViewStyle> = {
  partner: { top: -8, left: 96, transform: [{ rotate: '225deg' }] },
  left: { left: -8, top: 30, transform: [{ rotate: '135deg' }] },
  right: { right: -8, top: 30, transform: [{ rotate: '-45deg' }] },
  inline: { top: -8, left: 36, transform: [{ rotate: '225deg' }] },
};

export const SpeechBubble: React.FC<{
  text: string;
  speakerName: string;
  placement: BubblePlacement;
  accent?: string;
  reducedMotion?: boolean;
}> = ({ text, speakerName, placement, accent, reducedMotion }) => {
  const [pop] = useState(() => new Animated.Value(reducedMotion ? 1 : 0));
  useEffect(() => {
    if (reducedMotion) {
      pop.setValue(1);
      return undefined;
    }
    const anim = Animated.timing(pop, { toValue: 1, duration: 180, useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [pop, reducedMotion]);
  const scale = pop.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.8, 1.06, 1] });
  return (
    <Animated.View
      pointerEvents="none"
      accessible
      accessibilityLabel={`${speakerName} says: ${text}`}
      style={[
        PLACEMENT[placement],
        {
          opacity: pop,
          transform: reducedMotion ? [] : [{ scale }],
          backgroundColor: COLORS.paper,
          borderWidth: 3,
          borderColor: COLORS.ink,
          borderRadius: 12,
          paddingVertical: 7,
          paddingHorizontal: 10,
          boxShadow: `3px 3px 0 ${COLORS.ink}`,
        },
      ]}
    >
      <View
        style={[
          {
            position: 'absolute',
            width: 12,
            height: 12,
            backgroundColor: COLORS.paper,
            borderRightWidth: 3,
            borderBottomWidth: 3,
            borderColor: COLORS.ink,
          },
          TAIL[placement],
        ]}
      />
      <T px fixed size={8} color={accent ?? COLORS.inkSoft} style={{ marginBottom: 2 }}>
        {speakerName.toUpperCase()}
      </T>
      <T x fixed size={12} style={{ lineHeight: 15 }} accessibilityLiveRegion="polite">
        {text}
      </T>
    </Animated.View>
  );
};
