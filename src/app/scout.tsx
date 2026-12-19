// What the table has noticed about you: your personality dots, as the
// neighborhood reads them from how you play. View-only below Expert;
// on Expert the opponents somewhat play to it. On-device only.
import React from 'react';
import { View } from 'react-native';
import { goBack } from '../navigation';
import { Header, Panel, Screen, StatBars, T } from '../components/ui';
import { COLORS } from '../constants/theme';
import { EMPTY_SCOUT, scoutDots, scoutLines } from '../engine/scout';
import { useApp } from '../state/store';

export default function Scout() {
  const { profile, settings } = useApp();
  const scout = profile.scout ?? EMPTY_SCOUT;
  const dots = scoutDots(scout);
  const expert = settings.difficulty === 'expert';
  return (
    <Screen
      header={<Header title="YOUR TABLE READ" subtitle="What the neighborhood has noticed about you" onBack={() => goBack('/')} />}
      contentStyle={{ paddingTop: 4, gap: 10 }}
    >
      <Panel style={{ padding: 12 }}>
        <T x size={15}>Your dots, as the table sees them</T>
        {dots ? (
          <StatBars stats={dots} large />
        ) : (
          <T size={13} style={{ marginTop: 6 }}>
            Not enough games yet. The table needs a few deals before it can read you.
          </T>
        )}
        <T size={11} style={{ marginTop: 8, opacity: 0.8 }}>
          Same six dots as the crew, figured from how you promise and play. They shift as your habits do.
        </T>
      </Panel>
      <View
        testID="scout-report"
        style={{ backgroundColor: COLORS.sun, borderWidth: 3, borderColor: COLORS.ink, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 12 }}
      >
        <T x size={15}>The word around the table</T>
        {scoutLines(scout).map((line) => (
          <T key={line} size={13} style={{ marginTop: 4 }}>{line}</T>
        ))}
        <T size={12} style={{ marginTop: 8, opacity: 0.85 }}>
          {expert
            ? 'On Expert, the table plays to this.'
            : 'Just between us for now. On Expert, the table plays to this.'}
        </T>
      </View>
      <T size={11} style={{ opacity: 0.75 }}>
        This read lives on your phone only. Nobody else sees it, and it fades as your play changes.
      </T>
    </Screen>
  );
}
