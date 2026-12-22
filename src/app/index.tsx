// Home — wordmark with the Settings gear top-right, rank + Coins (Coins
// opens the Coin Shop), backyard scene with your partner framed at the table
// (tap for their story), PLAY, then one tile each for The Crew (stories) and
// The Shed (items), Shared Game, How to Play.
// No accounts, no sign-in.
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { Pressable } from '../components/Pressable';
import { useColumnWidth, useLayout } from '../components/Scaled';
import { IMAGES } from '../assets/images';
import { RankSheet, rankLine } from '../components/sheets';
import { Avatar, Bar, BtnP, BtnS, Coin, DevBadge, Frame, Hearts, IconBtn, ItemIcon, LinkBtn, Pix, Screen, T, Wordmark, coinsText } from '../components/ui';
import { SCOUT_MIN_DEALS } from '../engine/scout';
import { COLORS } from '../constants/theme';
import { PARTNERS, partnerById, xpProgressPct } from '../constants/partners';
import { partnerFirstName } from '../constants/items';
import { useApp } from '../state/store';
import { effectiveDifficulty } from '../constants/difficulty';
import { pickSoloTable } from '../constants/cast';

const HomeTile: React.FC<{ title: string; sub: string; label: string; art: React.ReactNode; onPress: () => void; testID: string }> = ({ title, sub, label, art, onPress, testID }) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="button"
    accessibilityLabel={label}
    testID={testID}
    style={{ flex: 1, backgroundColor: COLORS.paper, borderWidth: 4, borderColor: COLORS.ink, borderRadius: 10, boxShadow: `0 4px 0 ${COLORS.ink}`, padding: 10, gap: 8 }}
  >
    {art}
    <View>
      <T x size={16}>
        {title}
      </T>
      <T size={12}>{sub}</T>
    </View>
  </Pressable>
);

export default function Home() {
  const { profile, rank, loaded, settings, updateSettings } = useApp();
  const { wide } = useLayout();
  const colW = useColumnWidth();
  const { height: winH } = useWindowDimensions();
  const [showRank, setShowRank] = useState(false);
  // First run: the welcome screen comes before everything.
  useEffect(() => {
    if (loaded && !profile.welcomed) router.replace('/welcome');
  }, [loaded, profile.welcomed]);
  const firstRun = profile.gamesPlayed === 0;
  const scoutReady = (profile.scout?.deals ?? 0) >= SCOUT_MIN_DEALS;
  const last = profile.lastGame;
  const picked = partnerById(profile.picked);
  // Hero band: the scene spans the full column width; the visible slice
  // keeps the string lights, table, and grill in frame at any width.
  const sceneH = Math.round((colW * 252) / 390);
  // Tall enough for the framed partner plus the name-and-hearts chip.
  // Taller phones give the scene more of the spare height.
  const heroH = Math.max(Math.round(sceneH * 0.7), (wide ? 104 : 96) + 76, Math.min(Math.round(winH * 0.3), Math.round(sceneH * 0.95)));
  const heroTop = -Math.round((sceneH - heroH) / 2);
  const frameSize = wide ? 104 : 96;
  // Neighbors met: everyone whose rank you have reached (owned or not).
  const met = PARTNERS.filter((p) => rank >= p.unlockRank || profile.owned.includes(p.id)).length;
  const crewFaces = PARTNERS.filter((p) => profile.owned.includes(p.id) && p.id !== picked.id).slice(-3);
  const oneUse = profile.clover + profile.shades + profile.mirror + profile.cloak;

  return (
    <Screen contentStyle={{ paddingTop: 22, gap: 10, flexGrow: 1 }} overlay={<RankSheet visible={showRank} onClose={() => setShowRank(false)} />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Wordmark size={wide ? 44 : 36} />
        <IconBtn icon="gear" label="Settings" onPress={() => router.push('/settings')} />
      </View>
      <DevBadge />
      {firstRun && !last ? <T size={14}>Pick a partner from the crew. Promise rounds. Win the game.</T> : null}

      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'stretch' }}>
        <Pressable
          onPress={() => setShowRank(true)}
          accessibilityRole="button"
          accessibilityLabel="Rank details"
          style={{ flex: 1, backgroundColor: COLORS.paper, borderWidth: 3, borderColor: COLORS.ink, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 10, minHeight: 52 }}
        >
          <T x size={13}>
            {rankLine(rank, profile.xp)}
          </T>
          <Bar pct={xpProgressPct(profile.xp)} style={{ marginTop: 6 }} />
        </Pressable>
        <Pressable
          onPress={() => router.push('/coins')}
          accessibilityRole="button"
          accessibilityLabel={`${coinsText(profile.coins)} Coins, open the Coin Shop`}
          testID="coins-button"
          style={{ width: 124, backgroundColor: COLORS.paper, borderWidth: 3, borderColor: COLORS.ink, borderRadius: 8, padding: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}
        >
          <Coin />
          <T x size={14}>
            {coinsText(profile.coins)} Coins
          </T>
        </Pressable>
      </View>

      {/* Backyard scene, your partner framed at the table. Tap them for
          their story. */}
      <View style={{ marginHorizontal: -16, height: heroH, overflow: 'hidden', borderTopWidth: 4, borderBottomWidth: 4, borderColor: COLORS.ink, alignItems: 'center' }}>
        <Pix uri={IMAGES.scene} size={colW} h={sceneH} style={{ position: 'absolute', top: heroTop }} label="Backyard picnic table with string lights" />
        <Pressable
          onPress={() => router.push({ pathname: '/partner', params: { id: picked.id, single: 'home' } })}
          accessibilityRole="button"
          accessibilityLabel={`${picked.name}, your partner. Read their story`}
          testID="home-partner"
          style={{ marginTop: Math.round((heroH - frameSize - 52) / 2), alignItems: 'center', gap: 8 }}
        >
          <Frame stem={picked.portrait} size={frameSize} item={profile.equip[picked.id]} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: COLORS.paper, borderWidth: 3, borderColor: COLORS.ink, borderRadius: 14, paddingVertical: 2, paddingHorizontal: 10 }}>
            <T x size={13}>{partnerFirstName(picked.id)} · your partner</T>
            <Hearts chemistry={profile.partnerStats[picked.id]?.chemistry ?? 0} size={13} />
          </View>
        </Pressable>
      </View>

      <View style={{ flex: 1 }} />
      <BtnP label="PLAY" onPress={() => router.push('/pick')} pulse={firstRun} testID="play-button" style={{ marginTop: 6 }} />
      <BtnS
        label="Solo Table"
        sub="Everyone for themselves. Hard and Expert."
        onPress={() => {
          // Solo is Hard/Expert only: entering from Home on Easy or
          // Normal moves the table up to Hard. No partner pick: three
          // random opponents, straight to items.
          const level = effectiveDifficulty(settings.difficulty, rank);
          if (level !== 'hard' && level !== 'expert') updateSettings({ difficulty: 'hard' });
          router.push({ pathname: '/items', params: { solo: '1', table: pickSoloTable(Math.random).join(',') } });
        }}
        testID="solo-button"
      />
      {firstRun ? (
        <BtnS label="Interactive Tutorial" sub="Learn by playing — 5 minutes" onPress={() => router.push('/tutorial')} testID="tutorial-button" />
      ) : null}

      {/* The crew and the Shed, one tile each: their stories and the items
          live on their own screens instead of two long icon rows here. */}
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <HomeTile
          title="The Crew"
          sub={`Their stories · ${met} of ${PARTNERS.length}`}
          label={`The Crew. ${met} of ${PARTNERS.length} neighbors met. Read their stories`}
          testID="crew-tile"
          onPress={() => router.push('/crew')}
          art={
            <View style={{ flexDirection: 'row' }}>
              {crewFaces.map((p, i) => (
                <View key={p.id} style={{ marginLeft: i === 0 ? 0 : -12, borderWidth: 3, borderColor: COLORS.ink, backgroundColor: COLORS.wood }}>
                  <Avatar stem={p.portrait} size={34} />
                </View>
              ))}
            </View>
          }
        />
        <HomeTile
          title="The Shed"
          sub={oneUse > 0 ? `Items · ${oneUse} one-use ready` : 'Items for your partners'}
          label={`The Shed. Items for your partners.${oneUse > 0 ? ` ${oneUse} one-use items ready.` : ''}`}
          testID="shed-tile"
          onPress={() => router.push('/shed')}
          art={
            <View style={{ flexDirection: 'row', gap: 4 }}>
              {(['clover', 'shades', 'cloak'] as const).map((id) => (
                <ItemIcon key={id} id={id} size={34} />
              ))}
            </View>
          }
        />
      </View>
      <BtnS label="Play a Shared Game" onPress={() => router.push('/challenge')} testID="shared-game-button" />
      <BtnS
        label="What the Table Has Noticed"
        sub={scoutReady ? 'Your dots, as the neighborhood reads you' : 'Play a few games. The table is still getting to know you'}
        onPress={() => router.push('/scout')}
        disabled={!scoutReady}
        testID="scout-button"
      />
      <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap', columnGap: 24 }}>
        <LinkBtn label="How to Play" onPress={() => router.push('/howto')} />
        {!firstRun ? <LinkBtn label="Tutorial" onPress={() => router.push('/tutorial')} /> : null}
      </View>
      <View style={{ flex: 1 }} />
    </Screen>
  );
}
