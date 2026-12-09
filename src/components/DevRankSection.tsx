// Development rank setter — web only. Rendered in Settings only on the
// Railway development build (EXPO_PUBLIC_DEV_UNLOCK_ALL=1), so each rank's
// unlocks can be play-tested without grinding. Native bundles resolve
// DevRankSection.native.tsx instead: no section, no rank controls, and
// none of this text ships in the iOS/Android binary.
import React from 'react';
import { View } from 'react-native';
import { BtnS, T } from './ui';
import { DevBadge } from './DevBadge';
import { useApp } from '../state/store';
import { MAX_RANK } from '../constants/partners';

export const DevRankSection: React.FC = () => {
  const { rank, isPlaytestSeed, setRank } = useApp();
  if (!isPlaytestSeed) return null;
  return (
    <>
      <DevBadge />
      <T px size={12} style={{ marginTop: 18, marginBottom: 6 }} accessibilityRole="header">
        Development
      </T>
      <T size={13} style={{ paddingBottom: 6 }}>
        Choose your rank to test what each rank unlocks. Only in the dev build.
      </T>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 72 }}>
          <BtnS label="−" size={18} disabled={rank <= 1} onPress={() => setRank(rank - 1)} />
        </View>
        <T x size={16} center style={{ minWidth: 72 }}>
          Rank {rank}
        </T>
        <View style={{ width: 72 }}>
          <BtnS label="+" size={18} disabled={rank >= MAX_RANK} onPress={() => setRank(rank + 1)} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
        {[1, 5, 10, 15].map((r) => (
          <View key={r} style={{ flex: 1 }}>
            <BtnS label={`Rank ${r}`} size={12} disabled={rank === r} onPress={() => setRank(r)} />
          </View>
        ))}
      </View>
      <T size={12} style={{ paddingTop: 6 }}>
        Rank 5: see your partner&apos;s promise. Rank 10: favourite partner + partner review. Rank 15:
        table themes + card backs.
      </T>
    </>
  );
};
