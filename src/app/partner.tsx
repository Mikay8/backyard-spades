// Partner detail — design canvas "PARTNER". Big framed portrait, quirk,
// stats with plain-language lines, games together, Pick / Buy.
import { router, useLocalSearchParams } from 'expo-router';
import { goBack } from '../navigation';
import React, { useEffect, useRef, useState } from 'react';
import { PanResponder, ScrollView, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { ItemChips, LockBadge, MysteryRequirement, UnlockRequirements, partnerButtonLabel } from '../components/PartnerCard';
import { BuySheet, NotEnoughCoins } from '../components/sheets';
import { Avatar, Bar, BtnP, Divider, Frame, Header, Hearts, Note, Panel, PlayingLevelChip, Screen, T, statDots, ItemIcon, usePalette } from '../components/ui';
import { useLayout } from '../components/Scaled';
import { CHEMISTRY_LEVELS, EMPTY_PARTNER_STATS, chemistryLevelName, nextChemistryLevel } from '../constants/chemistry';
import { effectiveStats, itemById, partnerFirstName } from '../constants/items';
import { PARTNERS, PARTNER_ACCENT, STAT_LABELS, STAT_ORDER, STAT_TEXT, partnerById, playingLevelLabel, type PartnerDef } from '../constants/partners';
import { useApp } from '../state/store';
import { COLORS } from '../constants/theme';

/** One face in the crew strip, same design as Pick Your Partner. */
const CrewFace: React.FC<{ p: PartnerDef; selected: boolean; owned: boolean; rank: number; onPress: () => void }> = ({ p, selected, owned, rank, onPress }) => {
  const rankLocked = !owned && rank < p.unlockRank;
  const pal = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={rankLocked ? `New neighbor, moves in at Rank ${p.unlockRank}` : `${p.name}${owned ? '' : ', not unlocked yet'}`}
      accessibilityState={{ selected }}
      style={{ width: 56, alignItems: 'center', gap: 3 }}
    >
      <View
        style={{
          padding: 2,
          borderWidth: 3,
          borderRadius: 8,
          borderColor: selected ? pal.tomato : 'transparent',
          backgroundColor: selected ? '#FFF3C4' : 'transparent',
        }}
      >
        <View>
          <Avatar stem={p.portrait} size={44} />
          {rankLocked ? <LockBadge size={18} /> : null}
        </View>
      </View>
      <T x={selected} fixed size={10} numberOfLines={1} center>
        {owned ? (p.short ?? p.name) : rankLocked ? `Rank ${p.unlockRank}` : p.price === 0 ? 'Free' : `${p.price} Coins`}
      </T>
    </Pressable>
  );
};

export default function PartnerDetail() {
  const { id, single: singleParam } = useLocalSearchParams<{ id?: string; single?: string }>();
  // Opened from The Crew (single=1) or Home (single=home): just this
  // neighbor's page — no crew strip, arrows or swiping to the others.
  const single = singleParam === '1' || singleParam === 'home';
  const backTo = singleParam === 'home' ? '/' : single ? '/crew' : '/pick';
  const { profile, rank, setPicked, setFavourite, startGame } = useApp();
  const { wide } = useLayout();
  const [buyId, setBuyId] = useState<string | null>(null);
  const [shortId, setShortId] = useState<string | null>(null);
  // Browse the whole crew from the strip without leaving this screen.
  const [viewId, setViewId] = useState(id ?? 'milo');
  const stripRef = useRef<any>(null);
  useEffect(() => {
    const i = PARTNERS.findIndex((x) => x.id === viewId);
    if (i > 0) stripRef.current?.scrollTo({ x: Math.max(0, i * 58 - 120), animated: false });
  }, [viewId]);
  // Swipe left or right anywhere on the page to browse the crew (wraps
  // around). Only clearly-horizontal drags count, so vertical scrolling
  // and taps still work as before.
  const indexRef = useRef(0);
  indexRef.current = Math.max(0, PARTNERS.findIndex((x) => x.id === viewId));
  const stepPartner = (dir: 1 | -1) => {
    const n = PARTNERS.length;
    setViewId(PARTNERS[(indexRef.current + dir + n) % n].id);
  };
  const swipe = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_e, g) => Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.4,
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_e, g) => {
        if (g.dx <= -45) stepPartner(1);
        else if (g.dx >= 45) stepPartner(-1);
      },
    }),
  ).current;
  const p = partnerById(viewId);
  const owned = profile.owned.includes(p.id);
  const itemId = profile.equip[p.id] ?? null;
  const item = itemById(itemId);
  const stats = effectiveStats(p, item);
  const can = rank >= p.unlockRank;
  const enough = profile.coins >= p.price;
  const rec = profile.partnerStats[p.id] ?? EMPTY_PARTNER_STATS;
  const nextLvl = nextChemistryLevel(rec.chemistry);
  const fav = profile.favourite === p.id;
  const note = owned
    ? ''
    : can
      ? enough
        ? ''
        : `You have ${profile.coins} Coins — you need ${p.price}. Play more games to earn Coins.`
      : `Play more games to reach Rank ${p.unlockRank}.`;
  // Not met yet: keep them a "???" like the Crew screen.
  const mystery = !owned && !can;
  const label = partnerButtonLabel(p, owned, profile.picked === p.id, rank, profile.coins);

  return (
    <Screen
      key={p.id}
      header={<Header title="PARTNER" titleSize={12} subtitle={single ? undefined : 'Swipe, or tap a face, to browse the crew'} onBack={() => goBack(backTo)} />}
      contentStyle={{ paddingTop: 8 }}
      footer={
        owned ? (
          <BtnP
            label={label.toUpperCase()}
            onPress={() => {
              setPicked(p.id);
              goBack(backTo);
            }}
          />
        ) : (
          <BtnP label={label.toUpperCase()} size={12} disabled={!can} onPress={() => (enough ? setBuyId(p.id) : setShortId(p.id))} />
        )
      }
      overlay={
        <>
          <BuySheet partnerId={buyId} onClose={() => setBuyId(null)} onBought={(bid) => setPicked(bid)} />
          <NotEnoughCoins
            itemName={shortId ? p.name : null}
            subject={shortId ? p.name : undefined}
            price={p.price}
            coins={profile.coins}
            onClose={() => setShortId(null)}
            onBuyCoins={() => {
              setShortId(null);
              router.push('/coins');
            }}
            onEarn={() => {
              setShortId(null);
              startGame(profile.owned.includes(profile.picked) ? profile.picked : 'milo');
              router.push('/game');
            }}
          />
        </>
      }
    >
      {single ? null : (
      <ScrollView
        ref={stripRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 4, gap: 2 }}
        style={{ marginBottom: 10 }}
        testID="partner-crew-strip"
      >
        {PARTNERS.map((x) => (
          <CrewFace key={x.id} p={x} selected={x.id === viewId} owned={profile.owned.includes(x.id)} rank={rank} onPress={() => setViewId(x.id)} />
        ))}
      </ScrollView>
      )}
      <View {...(single ? {} : swipe.panHandlers)} testID="partner-swipe-area" style={{ userSelect: 'none' } as any}>
      <View style={{ height: 8, backgroundColor: mystery ? COLORS.woodDark : PARTNER_ACCENT[p.id] }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 2, paddingTop: wide ? 28 : 18, paddingBottom: wide ? 24 : 16 }}>
        {single ? <View /> : (
        <Pressable onPress={() => stepPartner(-1)} accessibilityRole="button" accessibilityLabel="Previous partner" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <T x size={22}>‹</T>
        </Pressable>
        )}
        {mystery ? (
          <View>
            <Frame stem={p.portrait} size={wide ? 220 : 160} />
            <LockBadge size={wide ? 44 : 36} />
          </View>
        ) : (
          <Frame stem={p.portrait} size={wide ? 220 : 160} item={itemId} label={`${p.name} portrait`} />
        )}
        {single ? <View /> : (
        <Pressable onPress={() => stepPartner(1)} accessibilityRole="button" accessibilityLabel="Next partner" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <T x size={22}>›</T>
        </Pressable>
        )}
      </View>
      {mystery ? (
        <View testID="partner-mystery">
          <T x size={24} accessibilityRole="header">
            ???
          </T>
          <T size={14} style={{ opacity: 0.85 }}>
            A new neighbor
          </T>
          <View style={{ marginTop: 10 }}>
            <MysteryRequirement p={p} rank={rank} xp={profile.xp} />
          </View>
          <Panel style={{ marginTop: 10, padding: 12 }}>
            <T size={14} style={{ lineHeight: 20 }}>
              Someone new is moving in. Keep playing to meet them — their name, story, clue, skill and stats show up when they arrive.
            </T>
          </Panel>
        </View>
      ) : (
      <>
      {owned ? <ItemChips partnerId={p.id} big /> : null}
      <T x size={24} accessibilityRole="header">
        {p.name}
      </T>
      <T size={14} style={{ opacity: 0.85 }}>
        {p.role}
      </T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
        <T size={13}>Playing level:</T>
        <PlayingLevelChip level={playingLevelLabel(p)} />
      </View>
      {!owned ? (
        <View style={{ marginTop: 10 }}>
          <UnlockRequirements p={p} rank={rank} coins={profile.coins} xp={profile.xp} />
        </View>
      ) : null}
      <Panel style={{ marginTop: 10, marginBottom: 14, padding: 12 }}>
        <T x size={11} style={{ letterSpacing: 2, opacity: 0.75 }}>
          BACKSTORY
        </T>
        <T size={14} style={{ marginTop: 6, lineHeight: 20 }}>
          {p.backstory}
        </T>
        <View style={{ marginTop: 10, borderWidth: 2, borderStyle: 'dashed', borderColor: '#3b3355', borderRadius: 8, paddingVertical: 5, paddingHorizontal: 8, backgroundColor: COLORS.cream }}>
          <T size={13}>
            <T x size={13}>Clue: </T>
            {p.clue}
          </T>
        </View>
      </Panel>
      {p.specialSkill ? (
        <Panel style={{ marginBottom: 14, padding: 12 }}>
          <T px size={11} style={{ marginBottom: 6 }}>
            SKILL: {p.specialSkill.name.toUpperCase()}
          </T>
          <T size={14} style={{ lineHeight: 20 }}>
            {p.specialSkill.text}
          </T>
        </Panel>
      ) : null}
      {item ? (
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', marginBottom: 6 }}>
          <ItemIcon id={item.id} size={28} />
          <T x size={14}>
            {item.name} equipped — ◆ marks the boost
          </T>
        </View>
      ) : null}
      <T size={13} style={{ marginBottom: 6 }}>
        These dots decide how {partnerFirstName(p.id)} plays — more dots, more often.{item ? ' The ◆ from the item counts too.' : ''}
      </T>
      {STAT_ORDER.map((k) => (
        <View key={k}>
          <Divider />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, paddingVertical: wide ? 9 : 6 }}>
            <View style={{ flex: 1 }}>
              <T x size={13}>
                {STAT_LABELS[k]}
                {stats[k] > p.stats[k] ? ' ▲' : ''}
              </T>
              <T size={12} style={{ opacity: 0.85 }}>
                {STAT_TEXT[k][stats[k] - 1]}
              </T>
            </View>
            <T size={16} style={{ letterSpacing: 2 }} accessibilityLabel={`${stats[k]} of 5`}>
              {statDots(p.stats[k], stats[k])}
            </T>
          </View>
        </View>
      ))}
      <Panel style={{ marginTop: 14, padding: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <T x size={13}>Chemistry</T>
          <T x size={13}>{chemistryLevelName(rec.chemistry)}</T>
        </View>
        <Hearts chemistry={rec.chemistry} size={16} />
        <Bar pct={rec.chemistry} kind="trust" height={14} label={`Chemistry ${rec.chemistry} of 100`} style={{ marginTop: 6 }} />
        <T size={12} style={{ marginTop: 4 }}>
          {rec.chemistry} / 100
          {nextLvl ? ` — ${nextLvl.at - rec.chemistry} points to ${nextLvl.name}` : ' — top level!'}
        </T>
        <T size={12} style={{ marginTop: 6, opacity: 0.9 }}>
          Chemistry grows when you finish games together, make your promises, save each other’s go-zeros, and win
          close ones. It never goes down: getting caught cheating costs points, not hearts.
        </T>
        {CHEMISTRY_LEVELS.slice(1).map((l) => (
          <T key={l.at} size={12} style={{ marginTop: 4, opacity: rec.chemistry >= l.at ? 1 : 0.55 }}>
            {rec.chemistry >= l.at ? '✓' : '○'} <T x size={12}>{l.name}</T> — {l.unlock}
          </T>
        ))}
      </Panel>
      <Panel style={{ marginTop: 10, padding: 12 }}>
        <T x size={13}>Together so far</T>
        {rec.games === 0 ? (
          <T size={13} style={{ marginTop: 6 }}>
            No games yet — your record together starts with your first game.
          </T>
        ) : (
          <>
            {[
              ['Games together', String(rec.games)],
              ['Wins', `${rec.wins} (${Math.round((100 * rec.wins) / rec.games)}%)`],
              ['Team promises made', `${rec.promisesMade} of ${rec.deals} deals`],
              ['Your go-zeros saved', String(rec.yourZerosSaved)],
              [`${partnerFirstName(p.id)}’s go-zeros saved by you`, String(rec.partnerZerosSaved)],
              ['Big saves', String(rec.bigSaves)],
              ['Best winning margin', `+${rec.bestMargin}`],
              ['Win streak together', String(rec.winStreak)],
            ].map(([label, value]) => (
              <View key={label} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 }}>
                <T size={13}>{label}</T>
                <T x size={13}>{value}</T>
              </View>
            ))}
          </>
        )}
      </Panel>
      {owned && rank >= 10 ? (
        <Pressable
          onPress={() => setFavourite(fav ? null : p.id)}
          accessibilityRole="button"
          accessibilityState={{ selected: fav }}
          style={{ marginTop: 12, minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}
        >
          <T x size={14} style={{ textDecorationLine: 'underline' }}>
            {fav ? '★ Favourite partner — tap to clear' : '☆ Save as favourite'}
          </T>
        </Pressable>
      ) : null}
      {note ? <Note style={{ marginTop: 12 }}>{note}</Note> : null}
      </>
      )}
      </View>
    </Screen>
  );
}
