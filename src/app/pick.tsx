// Pick Your Partner — "Pick A / Profile card" from the redesign canvas.
// A roster strip of the whole crew sits on top (tap a face to see them;
// tapping one you own also picks them). Below it one compact profile: framed
// portrait, name, role, chemistry hearts, record, quote, equipped item, then
// all six stats as a 2×3 grid of tiles (dots + plain meaning) so nothing is
// cut off, and Good with you if / Watch out. Locked partners show how they
// unlock with Buy / View. The sticky footer says who you'll play with and
// NEXT goes to Pick Items. On a short phone the page scrolls as a whole.
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { goBack } from '../navigation';
import { Pressable } from '../components/Pressable';
import { useLayout } from '../components/Scaled';
import { Lock } from '../components/PartnerCard';
import { BuySheet } from '../components/sheets';
import { Avatar, BtnP, BtnS, Coin, DevBadge, Frame, Header, Hearts, ItemIcon, Panel, PlayingLevelChip, Screen, T, Toast, preloadPortraits, usePalette } from '../components/ui';
import { COLORS, PHONE_W } from '../constants/theme';
import { CAST } from '../constants/cast';
import { boostLabel, effectiveStats, itemById } from '../constants/items';
import { PARTNERS, PARTNER_ACCENT, STAT_LABELS, STAT_ORDER, STAT_TEXT, partnerById, playingLevelLabel, type PartnerDef } from '../constants/partners';
import { chemistryLevelName } from '../constants/chemistry';
import { difficultyDef, effectiveDifficulty } from '../constants/difficulty';
import { useApp } from '../state/store';

/** Five round pips: filled = the partner's own dots, yellow = an item's boost. */
const Pips: React.FC<{ base: number; val: number; size: number }> = ({ base, val, size }) => (
  <View style={{ flexDirection: 'row', gap: 4 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    {[0, 1, 2, 3, 4].map((i) => (
      <View
        key={i}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: 2,
          borderColor: COLORS.ink,
          backgroundColor: i < base ? COLORS.ink : i < val ? COLORS.sun : COLORS.paper,
        }}
      />
    ))}
  </View>
);

/** One face in the roster strip. */
const RosterFace: React.FC<{ p: PartnerDef; selected: boolean; owned: boolean; onPress: () => void; size: number }> = ({ p, selected, owned, onPress, size }) => {
  const pal = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${p.name}${owned ? '' : `, locked until Rank ${p.unlockRank}`}`}
      accessibilityState={{ selected }}
      style={{ width: size + 12, alignItems: 'center', gap: 3 }}
    >
      <View
        style={{
          padding: 2,
          borderWidth: 3,
          borderRadius: 8,
          borderColor: selected ? pal.tomato : 'transparent',
          backgroundColor: selected ? COLORS.note : 'transparent',
        }}
      >
        <Avatar stem={p.portrait} size={size} grey={!owned} />
      </View>
      <T x={selected} fixed size={10} numberOfLines={1} center>
        {owned ? p.name : `R${p.unlockRank}`}
      </T>
    </Pressable>
  );
};

export default function Pick() {
  const { profile, rank, setPicked, settings, loaded, markPickIntroSeen } = useApp();
  const pal = usePalette();
  const { wide, height } = useLayout();
  const short = height < 760;
  const level = effectiveDifficulty(settings.difficulty, rank);
  // First-pick intro popup, once per player, and only for players who
  // skipped the interactive tutorial (its end screen covers partners and
  // items). Hard/Expert starters get the "Spades, but different" version;
  // Easy starters get "New to the Backyard?". Normal starters know the
  // basics: no popup. Anyone with a past save skips it via the migration.
  const showIntro =
    loaded &&
    ((level === 'hard' || level === 'expert')
      ? !profile.seenHardIntro && (!profile.tutorialDone || profile.gamesPlayed > 0)
      : !profile.seenPickIntro && !profile.tutorialDone && profile.gamesPlayed === 0 && level === 'easy');
  const params = useLocalSearchParams<{ partner?: string }>();
  const [buyId, setBuyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (params.partner) setPicked(params.partner);
  }, [params.partner, setPicked]);
  // Warm every cast portrait's neutral while the player chooses, so the
  // game table's first paint never shows an empty frame.
  useEffect(() => {
    preloadPortraits(CAST.map((c) => c.portrait), ['neutral']);
  }, []);
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 1800);
    return () => clearTimeout(t);
  }, [toast]);

  const picked = partnerById(profile.owned.includes(profile.picked) ? profile.picked : 'milo');
  // The partner on show: starts on the one you picked; tapping a locked face
  // shows them without changing your pick.
  const [viewId, setViewId] = useState(picked.id);
  const p = partnerById(viewId);
  const owned = profile.owned.includes(p.id);
  const canBuy = rank >= p.unlockRank && profile.coins >= p.price;
  const itemId = profile.equip[p.id] ?? null;
  const item = itemById(itemId);
  const stats = effectiveStats(p, item);
  const ps = profile.partnerStats[p.id];
  const show = (id: string) => {
    setViewId(id);
    if (profile.owned.includes(id)) setPicked(id);
  };
  const viewDetail = () => router.push({ pathname: '/partner', params: { id: p.id } });

  const face = wide ? 56 : 44;
  const portrait = wide ? 140 : short ? 72 : 84;

  return (
    <Screen
      header={<Header title="PICK YOUR PARTNER" titleSize={13} subtitle="Tap a face to see them" onBack={() => goBack()} compact={short} />}
      contentStyle={{ paddingTop: 2, paddingHorizontal: 0, gap: short ? 8 : 10 }}
      footer={
        <>
          {viewId !== picked.id ? (
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <Avatar stem={picked.portrait} size={32} item={profile.equip[picked.id]} />
              <T x size={13} style={{ flex: 1 }}>
                You’ll play with {picked.name}
              </T>
            </View>
          ) : null}
          <T size={12} center>
            {difficultyDef(level).name} opponents • a win pays {difficultyDef(level).winCoins} Coins
          </T>
          <BtnP label="NEXT — PICK ITEMS" onPress={() => router.push('/items')} testID="next-items" />
        </>
      }
      overlay={
        <>
          <BuySheet
            partnerId={buyId}
            onClose={() => setBuyId(null)}
            onBought={(id) => {
              setToast(`${partnerById(id).name} joined the crew.`);
              show(id);
            }}
          />
          <Toast text={toast} bottom={150} />
          <Modal transparent visible={showIntro} animationType="fade" onRequestClose={markPickIntroSeen}>
            <View
              style={{
                flex: 1,
                backgroundColor: COLORS.scrim,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 18,
              }}
            >
              <Pressable sound={false} style={StyleSheet.absoluteFill} onPress={markPickIntroSeen} accessibilityLabel="Close" testID="pick-intro-backdrop" />
              <View
                style={{
                  width: '100%',
                  maxWidth: PHONE_W - 36,
                  backgroundColor: COLORS.paper,
                  borderWidth: 4,
                  borderColor: COLORS.ink,
                  borderRadius: 14,
                  boxShadow: `0 6px 0 ${COLORS.ink}`,
                  padding: 18,
                  gap: 10,
                }}
                accessibilityViewIsModal
              >
                <T px size={16} center accessibilityRole="header">
                  {level === 'hard' || level === 'expert' ? 'SPADES, BUT DIFFERENT' : 'NEW TO THE BACKYARD?'}
                </T>
                <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
                  {['milo', 'kay', 'cheryl', 'monster'].map((id) => (
                    <Avatar key={id} stem={partnerById(id).portrait} size={62} label={partnerById(id).name} />
                  ))}
                </View>
                <T size={15} center>
                  {level === 'hard' || level === 'expert'
                    ? 'Your partner is crew. Each plays their own way. Pick wisely.'
                    : 'Spades with the neighborhood crew. Pick your partner.'}
                </T>
                <View style={{ gap: 10 }}>
                  {(level === 'hard' || level === 'expert'
                    ? [
                        { visual: <Avatar stem={partnerById('kay').portrait} size={44} />, head: 'Styles + skills', body: 'Some promise big. Some chase zero.' },
                        { visual: <ItemIcon id="goggles" size={44} />, head: 'Items change play', body: "Boost a partner's weak spots in the Shed." },
                        {
                          visual: (
                            <View
                              style={{
                                backgroundColor: COLORS.sun,
                                borderWidth: 3,
                                borderColor: COLORS.ink,
                                borderRadius: 10,
                                paddingVertical: 5,
                                paddingHorizontal: 7,
                              }}
                            >
                              <T x size={11} center>
                                Call it!
                              </T>
                            </View>
                          ),
                          head: 'Call it!',
                          body: 'Opponents may cut or dump while holding the suit. Tap Call it! to catch them: +10 if you are right, −10 if you are wrong.',
                        },
                        { visual: <Avatar stem={partnerById('luchador').portrait} size={44} />, head: 'Some will cut you', body: "A partner or opponent can trump your winning card. Watch who's out of the suit." },
                      ]
                    : [
                        { visual: <Avatar stem={partnerById('milo').portrait} size={44} />, head: 'Promise your rounds', body: "Say how many you'll win. Spades beat everything." },
                        {
                          visual: (
                            <T x size={30} center>
                              ♠
                            </T>
                          ),
                          head: 'Extras cost you',
                          body: 'Win too many and it counts against you.',
                        },
                        { visual: <Avatar stem={partnerById('kay').portrait} size={44} />, head: 'Go zero for +100', body: 'Win none and pull it off. Win one: −100.' },
                        { visual: <Coin size={40} />, head: 'Grow the crew', body: 'Win Coins. Unlock new partners.' },
                      ]
                  ).map((row) => (
                    <View key={row.head} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                      <View style={{ width: 48, alignItems: 'center' }}>{row.visual}</View>
                      <View style={{ flex: 1 }}>
                        <T x size={14}>{row.head}</T>
                        <T size={13}>{row.body}</T>
                      </View>
                    </View>
                  ))}
                </View>
                <BtnP label="LET'S PLAY" size={12} onPress={markPickIntroSeen} testID="pick-intro-play" />
              </View>
            </View>
          </Modal>
        </>
      }
    >
      <View style={{ paddingHorizontal: 16 }}>
        <DevBadge />
      </View>

      {/* Roster strip — the whole crew, scrolls sideways if it doesn't fit */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, gap: 2 }} testID="partner-roster">
        {PARTNERS.map((x) => (
          <RosterFace key={x.id} p={x} size={face} selected={x.id === viewId} owned={profile.owned.includes(x.id)} onPress={() => show(x.id)} />
        ))}
      </ScrollView>

      <View style={{ paddingHorizontal: 16, gap: short ? 8 : 10 }}>
        {/* Profile */}
        <Panel picked={owned && picked.id === p.id} style={{ padding: 0 }}>
          <View style={{ height: 8, backgroundColor: PARTNER_ACCENT[p.id] }} />
          <View style={{ padding: 12, gap: 8 }} testID="partner-profile">
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Pressable onPress={viewDetail} accessibilityRole="button" accessibilityLabel={`${p.name} details`}>
                <Frame stem={p.portrait} size={portrait} item={itemId} grey={!owned} label={`${p.name} portrait`} />
              </Pressable>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <T x size={22} accessibilityRole="header">
                  {p.name}
                </T>
                <T size={14} style={{ opacity: 0.85 }}>
                  {p.role}
                </T>
                {owned ? (
                  <>
                    <Hearts chemistry={ps?.chemistry ?? 0} size={14} />
                    <T size={12}>
                      {(ps?.games ?? 0) > 0
                        ? `${ps.games} games • ${Math.round((100 * ps.wins) / ps.games)}% wins • ${chemistryLevelName(ps.chemistry)}`
                        : 'New at the table'}
                    </T>
                  </>
                ) : (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
                    <Lock />
                    <T x size={12} style={{ flex: 1 }}>
                      {p.price === 0 ? `Joins free at Rank ${p.unlockRank}` : `Rank ${p.unlockRank} • ${p.price} Coins`}
                    </T>
                  </View>
                )}
              </View>
            </View>
            <T size={14}>“{p.quirk}”</T>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <T size={12} style={{ opacity: 0.85 }}>
                Playing level:
              </T>
              <PlayingLevelChip level={playingLevelLabel(p)} />
            </View>
            {p.specialSkill ? (
              <View
                style={{
                  backgroundColor: COLORS.sun,
                  borderWidth: 3,
                  borderColor: COLORS.ink,
                  borderRadius: 8,
                  paddingVertical: 6,
                  paddingHorizontal: 10,
                  gap: 2,
                }}
                accessibilityLabel={`Skill: ${p.specialSkill.name}. ${p.specialSkill.short}`}
              >
                <T px size={10}>
                  SKILL: {p.specialSkill.name.toUpperCase()}
                </T>
                <T size={13}>{p.specialSkill.short}</T>
              </View>
            ) : null}
            {item ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  backgroundColor: COLORS.note,
                  borderWidth: 3,
                  borderColor: COLORS.ink,
                  borderRadius: 8,
                  paddingVertical: 4,
                  paddingHorizontal: 8,
                }}
              >
                <ItemIcon id={item.id} size={28} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T x size={13} numberOfLines={1}>
                    {item.name}
                  </T>
                  <T size={12}>{boostLabel(item, ' • ')}</T>
                </View>
              </View>
            ) : null}
            {!owned ? (
              <BtnS
                label={canBuy ? `Buy — ${p.price} Coins` : 'View'}
                size={14}
                style={{ minHeight: 44, marginBottom: 0 }}
                onPress={() => (canBuy ? setBuyId(p.id) : viewDetail())}
              />
            ) : null}
          </View>
        </Panel>

        {/* Stats: 2 × 3 tiles */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }} testID="partner-stats">
          {STAT_ORDER.map((k) => (
            <View
              key={k}
              accessibilityLabel={`${STAT_LABELS[k]}, ${stats[k]} of 5: ${STAT_TEXT[k][stats[k] - 1]}`}
              style={{
                width: '48.5%',
                flexGrow: 1,
                backgroundColor: COLORS.paper,
                borderWidth: 3,
                borderColor: COLORS.ink,
                borderRadius: 8,
                paddingVertical: 6,
                paddingHorizontal: 9,
                gap: 4,
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <T x size={14} numberOfLines={1} style={{ flexShrink: 1 }}>
                  {STAT_LABELS[k]}
                  {stats[k] > p.stats[k] ? ' ▲' : ''}
                </T>
                <T size={11}>{stats[k]}/5</T>
              </View>
              <Pips base={p.stats[k]} val={stats[k]} size={wide ? 16 : 13} />
              <T size={11}>{STAT_TEXT[k][stats[k] - 1]}</T>
            </View>
          ))}
        </View>
        {item ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: COLORS.ink, backgroundColor: COLORS.sun }} />
            <T size={11}>Yellow = boost from {item.name}</T>
          </View>
        ) : null}

      </View>
    </Screen>
  );
}
