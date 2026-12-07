// Dev-build marker — web only. Only the Railway development build sets
// EXPO_PUBLIC_DEV_UNLOCK_ALL=1, so this pill proves at a glance which
// build you are looking at. Native bundles resolve DevBadge.native.tsx
// instead, which renders nothing and carries no dev text at all.
import React from 'react';
import { Text, View } from 'react-native';
import { COLORS, FONT } from '../constants/theme';
import { DEV_UNLOCK_ALL } from '../constants/devmode';
import { snapPx } from './geometry';

export const DevBadge: React.FC = () => {
  if (!DEV_UNLOCK_ALL) return null;
  const fs = snapPx(10);
  return (
    <View
      style={{
        backgroundColor: '#7C3AED',
        borderWidth: 3,
        borderColor: COLORS.ink,
        borderRadius: 6,
        paddingVertical: 6,
        paddingHorizontal: 10,
        alignSelf: 'flex-start',
      }}
    >
      <Text style={{ fontFamily: FONT.px, fontSize: fs, lineHeight: Math.round(fs * 1.5), color: '#fff' }}>
        DEV BUILD - UNLIMITED COINS, ALL PARTNERS UNLOCKED
      </Text>
    </View>
  );
};
