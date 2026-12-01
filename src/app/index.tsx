// Home — wordmark with the Settings gear top-right, rank + Coins (Coins
// opens the Coin Shop), backyard scene with your partner framed at the table,
// PLAY, tutorial, How to Play, family strip (tap a face for their page), last game.
// No accounts, no sign-in.
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { IMAGES } from '../assets/images';
import { RankSheet, rankLine } from '../components/sheets';
import { Avatar, Bar, BtnP, BtnS, Coin, DevBadge, Frame, Hearts, IconBtn, ItemIcon, LinkBtn, Pix, Screen, T, TileRow, Wordmark, coinsText } from '../components/ui';
import { COLORS } from '../constants/theme';
import { PARTNERS, partnerById, xpIntoRank } from '../constants/partners';
import { ITEMS } from '../constants/items';
import { useApp } from '../state/store';

export default function Home() {
  const { profile, rank, lastResult, loaded } = useApp();
  const [showRank, setShowRank] = useState(false);
  // First run: the welcome screen comes before everything.
  useEffect(() => {
    if (loaded && !profile.welcomed) router.replace('/welcome');
  }, [loaded, profile.welcomed]);
  const firstRun = profile.gamesPlayed === 0;
  const last = profile.lastGame;
  const picked = partnerById(profile.picked);

  return (
    <Screen contentStyle={{ paddingTop: 22, gap: 10 }} overlay={<RankSheet visible={showRank} onClose={() => setShowRank(false)} />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Wordmark size={36} />
        <IconBtn icon="gear" label="Settings" onPress={() => router.push('/settings')} />
      </View>
      <DevBadge />
      {firstRun && !last ? <T size={14}>Pick a partner from the family. Promise rounds. Win the game.</T> : null}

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
          <Bar pct={xpIntoRank(profile.xp)} style={{ marginTop: 6 }} />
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

      {/* Backyard scene, partner framed at the table */}
      <View style={{ marginHorizontal: -16, height: 142, overflow: 'hidden', borderTopWidth: 4, borderBottomWidth: 4, borderColor: COLORS.ink, alignItems: 'center' }}>
        <Pix uri={IMAGES.scene} size={432} h={279} style={{ position: 'absolute', top: -64 }} label="Backyard picnic table with string lights" />
        <View style={{ marginTop: 23, alignItems: 'center' }}>
          <Frame stem={picked.portrait} size={80} item={profile.equip[picked.id]} label={`Your partner, ${picked.name}`} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 }}>
        <T size={13}>Playing with {picked.name.split(' ')[0]}</T>
        <Hearts chemistry={profile.partnerStats[picked.id]?.chemistry ?? 0} />
      </View>

      <BtnP label="PLAY" onPress={() => router.push('/pick')} pulse={firstRun} testID="play-button" style={{ marginTop: 6 }} />
      <BtnS label="Interactive Tutorial" sub="Learn by playing — 5 minutes" onPress={() => router.push('/tutorial')} testID="tutorial-button" />

      <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap', columnGap: 4 }}>
        <LinkBtn label="How to Play" onPress={() => router.push('/howto')} />
      </View>

      <TileRow
        title="Your family"
        tiles={PARTNERS.map((p) => {
          const owned = profile.owned.includes(p.id);
          return {
            key: p.id,
            art: (size) => <Avatar stem={p.portrait} size={size} />,
            dim: !owned,
            caption: owned ? undefined : `R${p.unlockRank}`,
            label: p.name,
            onPress: () => router.push({ pathname: '/partner', params: { id: p.id } }),
          };
        })}
      />

      {/* The Shed: every item, owned ones in full colour. Tap to shop. */}
      <TileRow
        title="Your shed"
        tiles={ITEMS.map((it) => {
          const stock = it.id === 'clover' ? profile.clover : it.id === 'shades' ? profile.shades : it.id === 'mirror' ? profile.mirror : 0;
          const have = it.once ? stock > 0 : !!profile.items[it.id];
          return {
            key: it.id,
            art: (size) => (
              <View style={{ width: size, height: size, backgroundColor: COLORS.wood, alignItems: 'center', justifyContent: 'center' }}>
                <ItemIcon id={it.id} size={size - 6} />
              </View>
            ),
            dim: !have,
            caption: it.once ? (have ? `×${stock}` : String(it.price)) : have ? undefined : String(it.price),
            label: `${it.name}${have ? (it.once ? `, you have ${stock}` : ', owned') : `, ${it.price} Coins`}`,
            onPress: () => router.push('/shed'),
          };
        })}
      />

      {last && lastResult ? (
        <Pressable
          onPress={() => router.push('/result')}
          accessibilityRole="button"
          style={{ backgroundColor: COLORS.paper, borderWidth: 3, borderColor: COLORS.ink, borderRadius: 8, paddingVertical: 10, paddingHorizontal: 12 }}
        >
          <T size={13}>
            Last game: {last.won ? 'Won' : 'Lost'} with {partnerById(last.partnerId).name} — {last.finalUs} to {last.finalThem} — +{last.coinsEarned} Coins
          </T>
        </Pressable>
      ) : null}
    </Screen>
  );
}
