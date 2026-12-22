// Score breakdown lines: where the points came from, plain language.
// Only line items that apply are shown. Components sum to the total.
import React from 'react';
import { View } from 'react-native';
import { T } from './ui';
import type { ScoreBreakdown } from '../engine/game';

export const fmtPts = (n: number) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);

export interface BreakdownLabels {
  /** e.g. "Promise made" / "Promise missed" (deal) or "Promises" (game). */
  promise: string;
  goZeroBlind?: boolean;
}

export const BreakdownLines: React.FC<{
  b: ScoreBreakdown;
  labels: BreakdownLabels;
  size?: number;
  testID?: string;
}> = ({ b, labels, size = 12, testID }) => {
  const rows: { label: string; value: number }[] = [];
  if (b.promise !== 0) rows.push({ label: labels.promise, value: b.promise });
  if (b.extras !== 0) rows.push({ label: `Extras (${b.extras})`, value: b.extras });
  if (b.extrasPenalty !== 0) rows.push({ label: '10 extras penalty', value: b.extrasPenalty });
  if (b.goZero !== 0) rows.push({ label: labels.goZeroBlind ? 'Go zero blind' : 'Go zero', value: b.goZero });
  if (b.calls !== 0) rows.push({ label: 'Call it!', value: b.calls });
  if (b.skill !== 0) rows.push({ label: 'Partner skill', value: b.skill });
  if (!rows.length) return null;
  return (
    <View testID={testID} style={{ gap: 1 }}>
      {rows.map((r) => (
        <View key={r.label} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <T size={size} style={{ flexShrink: 1 }}>{r.label}</T>
          <T size={size}>{fmtPts(r.value)}</T>
        </View>
      ))}
    </View>
  );
};
