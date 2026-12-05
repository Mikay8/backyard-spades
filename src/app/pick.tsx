// Pick Your Partner — one full-width partner card at a time in a swipeable
// carousel (‹ › arrows, "2 of 8", dots). Swiping onto a partner you own picks
// them; the sticky footer shows who you'll play with and NEXT (Pick Items).
import { router, useLocalSearchParams } from 'expo-router';
import { goBack } from '../navigation';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import { Pressable } from '../components/Pressable';
import { useColumnWidth, useLayout } from '../components/Scaled';
import { PartnerCard } from '../components/PartnerCard';
import { BuySheet } from '../components/sheets';
import { Avatar, BtnP, DevBadge, Header, Screen, T, Toast, preloadPortraits, usePalette } from '../components/ui';
import { COLORS } from '../constants/theme';
import { CAST } from '../constants/cast';
import { PARTNERS, partnerById } from '../constants/partners';
import { useApp } from '../state/store';
import { difficultyDef, effectiveDifficulty } from '../constants/difficulty';

/** Chevron drawn with Views — the pixel font's ‹ › glyphs render as specks. */
const Chevron: React.FC<{ dir: -1 | 1 }> = ({ dir }) => (
  <View style={{ width: 18, height: 22, transform: [{ scaleX: -dir }] }} accessibilityElementsHidden importantForAccessibility="no">
    <View style={{ position: 'absolute', left: 3, top: 1, width: 5, height: 12, backgroundColor: COLORS.ink, transform: [{ rotate: '45deg' }] }} />
    <View style={{ position: 'absolute', left: 3, bottom: 1, width: 5, height: 12, backgroundColor: COLORS.ink, transform: [{ rotate: '-45deg' }] }} />
  </View>
);

const Arrow: React.FC<{ dir: -1 | 1; off: boolean; onPress: () => void; size?: number }> = ({ dir, off, onPress, size = 52 }) => (
  <Pressable
    onPress={onPress}
    disabled={off}
    accessibilityRole="button"
    accessibilityLabel={dir < 0 ? 'Previous partner' : 'Next partner'}
    style={{
      width: size,
      height: size,
      borderWidth: 3,
      borderColor: COLORS.ink,
      borderRadius: 8,
      backgroundColor: COLORS.paper,
      alignItems: 'center',
      justifyContent: 'center',
      opacity: off ? 0.35 : 1,
      boxShadow: `0 3px 0 ${COLORS.ink}`,
    }}
  >
    <Chevron dir={dir} />
  </Pressable>
);

export default function Pick() {
  const { profile, rank, setPicked, settings } = useApp();
  const level = effectiveDifficulty(settings.difficulty, rank);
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
  const view = (id: string) => router.push({ pathname: '/partner', params: { id } });

  const pal = usePalette();
  const pageW = useColumnWidth();
  // Short screens (same threshold as the game screen): tighten the chrome
  // so the card's scroll window keeps usable height.
  const short = useLayout().height < 760;
  const pager = useRef<ScrollViewInstance>(null);
  const [pageH, setPageH] = useState(0);
  const [index, setIndex] = useState(() => Math.max(0, PARTNERS.findIndex((p) => p.id === picked.id)));
  const current = PARTNERS[index];

  // Open on the picked partner (and stay on it if the screen width changes).
  const placed = useRef(false);
  const onPagerLayout = (e: { nativeEvent: { layout: { height: number } } }) => {
    setPageH(e.nativeEvent.layout.height);
    pager.current?.scrollTo({ x: index * pageW, animated: false });
    placed.current = true;
  };

  const indexRef = useRef(index);
  useEffect(() => {
    indexRef.current = index;
  }, [index]);
  const settle = (i: number) => {
    const n = Math.max(0, Math.min(PARTNERS.length - 1, i));
    if (n === indexRef.current) return;
    indexRef.current = n;
    setIndex(n);
    if (profile.owned.includes(PARTNERS[n].id)) setPicked(PARTNERS[n].id);
  };
  // While an arrow or dot tap is scrolling the pager, its scroll events still
  // report the pages it passes (starting with the old one). Ignore them until
  // the scroll lands, or the title and dots flick back before moving on.
  const target = useRef<number | null>(null);
  const targetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (targetTimer.current) clearTimeout(targetTimer.current);
  }, []);
  const lastX = useRef(0);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!placed.current) return;
    const x = e.nativeEvent.contentOffset.x;
    lastX.current = x;
    if (target.current !== null) {
      if (Math.abs(x - target.current * pageW) < 2) target.current = null;
      return;
    }
    settle(Math.round(x / pageW));
  };
  // A finger on the pager takes over from any arrow scroll still in flight.
  const onDrag = () => {
    target.current = null;
  };
  const goTo = (i: number) => {
    const n = Math.max(0, Math.min(PARTNERS.length - 1, i));
    if (n === index) return;
    target.current = n;
    // Safety net in case the scroll stops a hair off the exact page.
    if (targetTimer.current) clearTimeout(targetTimer.current);
    targetTimer.current = setTimeout(() => {
      if (target.current === null) return;
      target.current = null;
      // If the player swiped meanwhile, catch up with where the pager is.
      // Browsers can skip the last scroll event, so read the real position there.
      const node = Platform.OS === 'web' ? (pager.current as unknown as { getScrollableNode?: () => HTMLElement })?.getScrollableNode?.() : null;
      settle(Math.round((node ? node.scrollLeft : lastX.current) / pageW));
    }, 700);
    settle(n);
    pager.current?.scrollTo({ x: n * pageW, animated: true });
  };



  return (
    <Screen
      scroll={false}
      header={<Header title="PICK YOUR PARTNER" titleSize={13} subtitle="Who’s sitting across from you?" onBack={() => goBack()} compact={short} />}
      contentStyle={{ paddingTop: 2, paddingHorizontal: 0, gap: short ? 6 : 10 }}
      footer={
        <>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <Avatar stem={picked.portrait} size={short ? 32 : 40} item={profile.equip[picked.id]} />
            <T x size={13} style={{ flex: 1 }}>
              {picked.name} — {picked.quirk}
            </T>
          </View>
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
              setPicked(id);
            }}
          />
          <Toast text={toast} bottom={150} />
        </>
      }
    >
      <View style={{ paddingHorizontal: 16 }}>
        <DevBadge />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 }}>
        <Arrow dir={-1} off={index === 0} onPress={() => goTo(index - 1)} size={short ? 44 : 52} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <T x size={15} center numberOfLines={1}>
            {current.name}
          </T>
          <T size={12} center>
            {index + 1} of {PARTNERS.length}
            {profile.owned.includes(current.id) ? '' : ' • locked'}
          </T>
        </View>
        <Arrow dir={1} off={index === PARTNERS.length - 1} onPress={() => goTo(index + 1)} size={short ? 44 : 52} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {PARTNERS.map((p, i) => (
          <Pressable key={p.id} onPress={() => goTo(i)} hitSlop={6}>
            <View
              style={{
                width: i === index ? 22 : 10,
                height: 10,
                borderRadius: 5,
                borderWidth: 2,
                borderColor: COLORS.ink,
                backgroundColor: i === index ? pal.tomato : profile.owned.includes(p.id) ? COLORS.paper : COLORS.toggleOff,
              }}
            />
          </Pressable>
        ))}
      </View>

      <ScrollView
        ref={pager}
        testID="partner-pager"
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onLayout={onPagerLayout}
        onScroll={onScroll}
        onScrollBeginDrag={onDrag}
        scrollEventThrottle={16}
        style={{ width: pageW, flex: 1 }}
      >
        {PARTNERS.map((p) => {
          const owned = profile.owned.includes(p.id);
          const canBuy = rank >= p.unlockRank && profile.coins >= p.price;
          return (
            <View key={p.id} style={{ width: pageW, height: pageH || undefined, paddingHorizontal: 16, paddingBottom: short ? 4 : 8 }}>
              <PartnerCard
                wide
                partner={p}
                picked={picked.id === p.id}
                onTap={() => (owned ? setPicked(p.id) : view(p.id))}
                onAction={() => (owned ? setPicked(p.id) : canBuy ? setBuyId(p.id) : view(p.id))}
                onView={() => view(p.id)}
              />
            </View>
          );
        })}
      </ScrollView>

    </Screen>
  );
}
