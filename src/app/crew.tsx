// The Crew — every neighbor, with their hearts and one-line quirk. Tap one
// for their page and backstory. Each backstory you have unlocked adds a
// clue to the neighborhood mystery (the laboratory at the end of the
// street); the bar at the top counts them. Neighbors you haven't reached
// yet show as a dark silhouette with the rank they move in at.
import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { goBack } from '../navigation';
import { Pressable } from '../components/Pressable';
import { LockBadge } from '../components/PartnerCard';
import { Avatar, Bar, Header, Hearts, Screen, T } from '../components/ui';
import { COLORS } from '../constants/theme';
import { PARTNERS, type PartnerDef } from '../constants/partners';
import { useApp } from '../state/store';
import { EMPTY_SCOUT, scoutLines } from '../engine/scout';

const CLOAK = '#3b3355';

export default function Crew() {
  const { profile, rank, settings } = useApp();
  const isMet = (p: PartnerDef) => rank >= p.unlockRank || profile.owned.includes(p.id);
  const met = PARTNERS.filter(isMet).length;
  return (
    <Screen header={<Header title="THE CREW" subtitle="Your neighbors, and what they know" onBack={() => goBack('/')} />} contentStyle={{ paddingTop: 4, gap: 8 }}>
      <View
        accessibilityLabel={`The laboratory at the end of the street. ${met} of ${PARTNERS.length} clues found.`}
        style={{ backgroundColor: CLOAK, borderWidth: 3, borderColor: COLORS.ink, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 10, marginBottom: 4 }}
      >
        <T x size={14} color={COLORS.paper}>
          The laboratory at the end of the street
        </T>
        <T size={12} color={COLORS.paper}>
          {met} of {PARTNERS.length} clues found{met < PARTNERS.length ? ' · rank up to meet more neighbors' : ' · you know everyone'}
        </T>
        <Bar pct={Math.round((met / PARTNERS.length) * 100)} style={{ marginTop: 6 }} />
      </View>
      <View
        testID="scout-report"
        style={{ backgroundColor: COLORS.sun, borderWidth: 3, borderColor: COLORS.ink, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 10, marginBottom: 4 }}
      >
        <T x size={14}>What the table has noticed about you</T>
        {scoutLines(profile.scout ?? EMPTY_SCOUT).map((line) => (
          <T key={line} size={12} style={{ marginTop: 2 }}>{line}</T>
        ))}
        <T size={11} style={{ marginTop: 4, opacity: 0.8 }}>
          {settings.difficulty === 'expert'
            ? 'On Expert, the table plays to this.'
            : 'Just between us for now. On Expert, the table plays to this.'}
        </T>
      </View>
      {PARTNERS.map((p) => {
        const known = isMet(p);
        const owned = profile.owned.includes(p.id);
        return (
          <Pressable
            key={p.id}
            onPress={() => router.push({ pathname: '/partner', params: { id: p.id, single: '1' } })}
            accessibilityRole="button"
            accessibilityLabel={known ? `${p.name}. ${p.quirk} Clue: ${p.clue}. Read their story` : `A neighbor who moves in at Rank ${p.unlockRank}`}
            testID={`crew-${p.id}`}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              padding: 8,
              backgroundColor: COLORS.paper,
              borderWidth: 3,
              borderColor: COLORS.ink,
              borderRadius: 10,
            }}
          >
            {/* Unmet neighbors still show their face (a preview), with a
                padlock; their name and story stay a secret. */}
            <View style={{ borderWidth: 3, borderColor: COLORS.ink, backgroundColor: COLORS.wood }}>
              <Avatar stem={p.portrait} size={48} />
              {known ? null : <LockBadge size={20} />}
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
              {known ? (
                <>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <T x size={15}>
                      {p.name}
                    </T>
                    {owned ? <Hearts chemistry={profile.partnerStats[p.id]?.chemistry ?? 0} size={12} /> : null}
                  </View>
                  <T size={12} numberOfLines={1}>
                    {p.quirk}
                  </T>
                  <T x size={11} color={CLOAK} numberOfLines={1}>
                    Clue: {p.clue}
                  </T>
                </>
              ) : (
                <>
                  <T x size={15}>
                    ???
                  </T>
                  <T size={12}>Moves in at Rank {p.unlockRank}</T>
                </>
              )}
            </View>
            <T x size={20}>
              ›
            </T>
          </Pressable>
        );
      })}
    </Screen>
  );
}
