// Welcome — first run only. Meet the family, set your experience level
// (it picks your starting difficulty), then choose the tutorial or a game.
import { router } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { BtnP, BtnS, DevBadge, Screen, T, Wordmark, usePalette } from '../components/ui';
import { COLORS } from '../constants/theme';
import { EXPERIENCE_LEVELS, experienceDef, type ExperienceLevel } from '../constants/experience';
import { useApp } from '../state/store';

export default function Welcome() {
  const { completeWelcome } = useApp();
  const pal = usePalette();
  const [experience, setExperience] = useState<ExperienceLevel>('new');
  const def = experienceDef(experience);

  const choose = (dest: 'tutorial' | 'game') => {
    completeWelcome(experience);
    router.replace(dest === 'tutorial' ? '/tutorial' : '/pick');
  };

  return (
    <Screen contentStyle={{ paddingTop: 96, gap: 10 }}>
      <View style={{ alignItems: 'center', gap: 2 }}>
        <T px size={34} center color={pal.tomato}>
          WELCOME!
        </T>
        <Wordmark size={36} />
      </View>
      <DevBadge />
      <T size={14} center>
        Spades with the family — pick a partner and play.
      </T>
      <T size={13} center>
        9 family members. Everyone plays their own way.
      </T>

      <T x size={15} style={{ marginTop: 4 }}>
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
                paddingVertical: 10,
                paddingHorizontal: 12,
                boxShadow: sel ? `0 3px 0 ${COLORS.ink}` : undefined,
              }}
            >
              <T x size={14}>
                {e.label}
              </T>
              <T size={13}>{e.blurb}</T>
            </Pressable>
          );
        })}
      </View>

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
