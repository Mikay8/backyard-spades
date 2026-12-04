// Welcome — first run only. Meet the crew, set your experience level
// (it picks your starting difficulty), then choose the tutorial or a game.
import { router } from 'expo-router';
import React, { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { Pressable } from '../components/Pressable';
import { BtnP, BtnS, DevBadge, Screen, T, Wordmark, usePalette } from '../components/ui';
import { COLORS } from '../constants/theme';
import { EXPERIENCE_LEVELS, experienceDef, type ExperienceLevel } from '../constants/experience';
import { useApp } from '../state/store';

export default function Welcome() {
  const { completeWelcome } = useApp();
  const pal = usePalette();
  const height = useWindowDimensions().height;
  // Short screens (browser chrome eats height): tighter header, no big top gap.
  const compact = height < 720;
  const tiny = height < 600;
  const tall = height >= 1000;
  const topPad = height >= 840 ? 96 : height >= 720 ? 44 : 16;
  const [experience, setExperience] = useState<ExperienceLevel>('new');
  const def = experienceDef(experience);

  const choose = (dest: 'tutorial' | 'game') => {
    completeWelcome(experience);
    router.replace(dest === 'tutorial' ? '/tutorial' : '/pick');
  };

  return (
    <Screen contentStyle={{ paddingTop: topPad, paddingBottom: 56, flexGrow: 1, gap: tiny ? 6 : compact ? 8 : 10 }}>
      <View style={{ alignItems: 'center', gap: 2 }}>
        <T px size={tiny ? 24 : compact ? 28 : tall ? 40 : 34} center color={pal.tomato}>
          WELCOME!
        </T>
        <Wordmark size={tiny ? 26 : compact ? 30 : tall ? 48 : 36} />
      </View>
      <DevBadge />
      <T size={tiny ? 13 : 14} center>
        Spades with the backyard crew.
      </T>
      {/* Spare height splits above and below the picker so tall screens
          distribute instead of pooling empty space at the bottom. */}
      <View style={{ flex: 1 }} />
      <T x size={tiny ? 14 : 15} style={{ marginTop: 4 }}>
        How much Spades have you played?
      </T>
      <View style={{ gap: 8 }}>
        {EXPERIENCE_LEVELS.map((e) => {
          const sel = e.id === experience;
          return (
            <Pressable
              key={e.id}
              onPress={() => setExperience(e.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: sel }}
              accessibilityLabel={`${e.label}. ${e.blurb}`}
              testID={`experience-${e.id}`}
              style={{
                backgroundColor: sel ? COLORS.sun : COLORS.paper,
                borderWidth: 3,
                borderColor: COLORS.ink,
                borderRadius: 8,
                paddingVertical: compact ? 7 : 10,
                paddingHorizontal: 12,
                boxShadow: sel ? `0 3px 0 ${COLORS.ink}` : undefined,
              }}
            >
              <T x size={tiny ? 13 : 14}>
                {e.label}
              </T>
              <T size={tiny ? 12 : 13}>{e.blurb}</T>
            </Pressable>
          );
        })}
      </View>

      <View style={{ flex: 1 }} />
      <View style={{ gap: 8, marginTop: 6 }}>
        {def.recommendTutorial ? (
          <>
            <BtnP label="Interactive Tutorial" onPress={() => choose('tutorial')} testID="welcome-tutorial" />
            <BtnS label="Start a Game" onPress={() => choose('game')} testID="welcome-game" />
          </>
        ) : (
          <>
            <BtnP label="Start a Game" onPress={() => choose('game')} testID="welcome-game" />
            <BtnS label="Interactive Tutorial" onPress={() => choose('tutorial')} testID="welcome-tutorial" />
          </>
        )}
      </View>
      <T size={12} center>
        {def.note}
      </T>
    </Screen>
  );
}
