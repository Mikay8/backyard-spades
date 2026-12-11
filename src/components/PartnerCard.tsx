// Partner card — design canvas "Pick Your Partner" grid card. Accent strip,
// framed portrait, name/role/quirk, item chips, stat dots, good-if / watch-out,
// and Pick / Buy / View action.
import React, { useState } from 'react';
import { ScrollView, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Pressable } from './Pressable';
import { cardScrollCue } from './geometry';
import { COLORS } from '../constants/theme';
import { ITEMS, effectiveStats, itemById } from '../constants/items';
import { PARTNER_ACCENT, STAT_LABELS, STAT_ORDER, stripLead, xpForRank, type PartnerDef } from '../constants/partners';
import { useApp } from '../state/store';
import { BtnS, Frame, Hearts, Panel, T, statDots, usePalette, ItemIcon } from './ui';
import { useLayout } from './Scaled';
import { chemistryLevelName } from '../constants/chemistry';

/** Small padlock drawn with Views (no icon font needed). */
export const Lock: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <View style={{ width: size, height: size, alignItems: 'center' }} accessibilityElementsHidden importantForAccessibility="no">
    <View style={{ width: size * 0.5, height: size * 0.45, borderWidth: 2, borderBottomWidth: 0, borderColor: COLORS.ink, borderTopLeftRadius: size, borderTopRightRadius: size }} />
    <View style={{ width: size * 0.75, height: size * 0.45, borderWidth: 2, borderColor: COLORS.ink }} />
  </View>
);

export const partnerButtonLabel = (p: PartnerDef, owned: boolean, picked: boolean, rank: number, coins: number) =>
  owned ? (picked ? 'Picked ✓' : 'Pick') : rank >= p.unlockRank ? (coins >= p.price ? 'Buy' : `Need ${p.price} Coins`) : `Reach Rank ${p.unlockRank}`;

/** Padlock chip pinned to a locked face's corner, so the roster strip
 *  reads as locked at a glance (tester feedback 2026-12-10). */
export const LockBadge: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <View
    accessibilityElementsHidden
    importantForAccessibility="no-hide-descendants"
    style={{
      position: 'absolute',
      right: -4,
      bottom: -4,
      width: size,
      height: size,
      borderRadius: size / 2,
      borderWidth: 2,
      borderColor: COLORS.ink,
      backgroundColor: COLORS.sun,
      alignItems: 'center',
      justifyContent: 'center',
    }}
  >
    <Lock size={size * 0.62} />
  </View>
);

/** What a locked partner needs, gate by gate: rank (with your progress
 *  toward it) and Coins, each marked met or not. Shared by Pick Your
 *  Partner and the partner page so the two never disagree. */
export const UnlockRequirements: React.FC<{ p: PartnerDef; rank: number; coins: number; xp: number }> = ({ p, rank, coins, xp }) => {
  const rankMet = rank >= p.unlockRank;
  const coinsMet = coins >= p.price;
  const target = xpForRank(p.unlockRank);
  const frac = rankMet ? 1 : Math.min(1, Math.max(0, xp / Math.max(1, target)));
  return (
    <View
      accessibilityLabel={`Locked. ${rankMet ? `Rank ${p.unlockRank} reached.` : `Reach Rank ${p.unlockRank}; you are Rank ${rank}.`} ${p.price === 0 ? 'Joins free.' : coinsMet ? `${p.price} Coins, you have enough.` : `${p.price} Coins; you have ${coins}.`}`}
      style={{
        backgroundColor: COLORS.note,
        borderWidth: 3,
        borderColor: COLORS.ink,
        borderRadius: 8,
        paddingVertical: 8,
        paddingHorizontal: 10,
        gap: 6,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Lock size={15} />
        <T px size={11}>LOCKED</T>
      </View>
      <T size={13}>
        {rankMet ? '✓ ' : '✗ '}
        Rank {p.unlockRank}
        {rankMet ? ' reached' : ` — you're Rank ${rank}`}
      </T>
      {!rankMet ? (
        <View style={{ height: 10, borderWidth: 2, borderColor: COLORS.ink, borderRadius: 5, backgroundColor: COLORS.paper, overflow: 'hidden' }}>
          <View style={{ height: '100%', width: `${Math.round(frac * 100)}%`, backgroundColor: COLORS.sun }} />
        </View>
      ) : null}
      <T size={13}>
        {p.price === 0 ? '✓ Joins free' : `${coinsMet ? '✓ ' : '✗ '}${p.price} Coins${coinsMet ? '' : ` — you have ${coins}, need ${p.price - coins} more`}`}
      </T>
    </View>
  );
};

/** A neighbor you haven't met yet: a dark "?" box in place of the portrait,
 *  same as the Crew screen, so locked partners stay a surprise. */
export const MysteryFace: React.FC<{ size: number; border?: number }> = ({ size, border = 3 }) => (
  <View
    accessibilityElementsHidden
    importantForAccessibility="no-hide-descendants"
    style={{
      width: size,
      height: size,
      borderWidth: border,
      borderColor: COLORS.ink,
      backgroundColor: COLORS.woodDark,
      alignItems: 'center',
      justifyContent: 'center',
    }}
  >
    <T px size={Math.max(12, Math.round(size * 0.34))} color={COLORS.paper}>
      ?
    </T>
  </View>
);

/** What a not-yet-met neighbor needs: just the rank, with progress. */
export const MysteryRequirement: React.FC<{ p: PartnerDef; rank: number; xp: number }> = ({ p, rank, xp }) => {
  const frac = Math.min(1, Math.max(0, xp / Math.max(1, xpForRank(p.unlockRank))));
  return (
    <View
      accessibilityLabel={`Moves in at Rank ${p.unlockRank}; you are Rank ${rank}.`}
      style={{ backgroundColor: COLORS.note, borderWidth: 3, borderColor: COLORS.ink, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 10, gap: 6 }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Lock size={15} />
        <T px size={11}>NOT MET YET</T>
      </View>
      <T size={13}>
        Moves in at Rank {p.unlockRank} — you’re Rank {rank}
      </T>
      <View style={{ height: 10, borderWidth: 2, borderColor: COLORS.ink, borderRadius: 5, backgroundColor: COLORS.paper, overflow: 'hidden' }}>
        <View style={{ height: '100%', width: `${Math.round(frac * 100)}%`, backgroundColor: COLORS.sun }} />
      </View>
    </View>
  );
};

/** Item chips — tap to equip/take off an owned item on this partner. */
export const ItemChips: React.FC<{ partnerId: string; big?: boolean }> = ({ partnerId, big }) => {
  const { profile, equipItem } = useApp();
  const pal = usePalette();
  const owned = ITEMS.filter((it) => !it.once && profile.items[it.id]);
  if (owned.length === 0) return null;
  return (
    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 }}>
      <T x size={big ? 13 : 11}>
        Items
      </T>
      {owned.map((it) => {
        const on = profile.equip[partnerId] === it.id;
        return (
          <Pressable
            key={it.id}
            onPress={() => equipItem(it.id, partnerId)}
            accessibilityRole="button"
            accessibilityLabel={`${on ? 'Take off' : 'Equip'} ${it.name}`}
            accessibilityState={{ selected: on }}
            style={{
              width: 38,
              height: 38,
              borderWidth: 3,
              borderColor: COLORS.ink,
              borderRadius: 6,
              backgroundColor: on ? COLORS.sun : COLORS.paper,
              boxShadow: on ? `0 0 0 3px ${pal.tomato}` : undefined,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <ItemIcon id={it.id} size={24} />
          </Pressable>
        );
      })}
    </View>
  );
};

/** Down chevron drawn with Views (matches the carousel arrows' style). */
const DownChevron: React.FC = () => (
  <View style={{ width: 16, height: 10 }} accessibilityElementsHidden importantForAccessibility="no">
    <View style={{ position: 'absolute', left: 1, top: 2, width: 9, height: 4, backgroundColor: COLORS.ink, transform: [{ rotate: '45deg' }] }} />
    <View style={{ position: 'absolute', right: 1, top: 2, width: 9, height: 4, backgroundColor: COLORS.ink, transform: [{ rotate: '-45deg' }] }} />
  </View>
);

export const PartnerCard: React.FC<{
  partner: PartnerDef;
  picked: boolean;
  onTap: () => void;
  onAction: () => void;
  onView: () => void;
  /** Full-width single card (Pick carousel): bigger portrait and type. */
  wide?: boolean;
}> = ({ partner: p, picked, onTap, onAction, onView, wide }) => {
  const { wide: screenWide, height: winH } = useLayout();
  const short = winH < 760;
  const z = wide ? 1.3 : 1; // type scale for the wide card
  const portraitSize = screenWide ? 200 : wide ? (short ? 88 : 112) : 80;
  const { profile, rank } = useApp();
  const owned = profile.owned.includes(p.id);
  const itemId = profile.equip[p.id] ?? null;
  const item = itemById(itemId);
  const stats = effectiveStats(p, item);
  // The carousel card gets a fixed slice of the screen (575px at 932 tall,
  // 310 at 667) while full card content runs 639–756px, so the body scrolls
  // inside the card and the action stays pinned at the card's bottom edge.
  const [contentH, setContentH] = useState(0);
  const [viewportH, setViewportH] = useState(0);
  const [scrollY, setScrollY] = useState(0);
  const showCue = wide === true && cardScrollCue(contentH, viewportH, scrollY);
  const onCardScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => setScrollY(e.nativeEvent.contentOffset.y);

  const body = (
    <View style={owned ? undefined : { opacity: 0.8 }}>
      <Pressable onPress={onTap} accessibilityRole="button" accessibilityLabel={p.name} style={{ paddingHorizontal: wide ? 14 : 8, paddingTop: 8 }}>
        <View style={{ alignItems: 'center', paddingTop: screenWide ? 14 : 4, paddingBottom: screenWide ? 12 : 6 }}>
          <Frame stem={p.portrait} size={portraitSize} item={itemId} grey={!owned} label={`${p.name} portrait`} />
        </View>
        <T x size={15 * z} center={wide}>
          {p.name}
        </T>
        <T size={12 * z} center={wide} style={{ opacity: 0.85 }}>
          {p.role}
        </T>
        <T size={12 * z} center={wide} style={{ marginTop: 4, marginBottom: 6, minHeight: wide ? 0 : 48 }}>
          {p.quirk}
        </T>
        {owned ? (
          <View style={{ alignItems: wide ? 'center' : 'flex-start', marginBottom: 6 }}>
            <Hearts chemistry={profile.partnerStats[p.id]?.chemistry ?? 0} size={13 * z} />
            <T size={11 * z} style={{ marginTop: 2 }}>
              {(profile.partnerStats[p.id]?.games ?? 0) > 0
                ? `${profile.partnerStats[p.id].games} games together • ${Math.round((100 * profile.partnerStats[p.id].wins) / profile.partnerStats[p.id].games)}% wins • ${chemistryLevelName(profile.partnerStats[p.id].chemistry)}`
                : 'New at the table — play together to build chemistry'}
            </T>
          </View>
        ) : null}
      </Pressable>
      <View style={{ paddingHorizontal: wide ? 14 : 8, width: '100%', maxWidth: screenWide ? 460 : undefined, alignSelf: 'center' }}>
        {item ? (
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', marginBottom: 6 }}>
            <ItemIcon id={item.id} size={20} />
            <T x size={11}>
              {item.name}
            </T>
          </View>
        ) : null}
        {STAT_ORDER.map((k) => (
          <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: screenWide ? 6 : wide ? (short ? 1 : 2) : 0 }}>
            <T size={11 * z} style={{ flex: 1 }}>
              {STAT_LABELS[k]}
              {stats[k] > p.stats[k] ? ' ▲' : ''}
            </T>
            <T size={13 * z} style={{ letterSpacing: 2 }} accessibilityLabel={`${stats[k]} of 5`}>
              {statDots(p.stats[k], stats[k])}
            </T>
          </View>
        ))}
        <T size={11 * z} style={{ marginTop: 6 }}>
          <T x size={11 * z}>Good with you if… </T>
          {stripLead(p.goodWith)}
        </T>
        <T size={11 * z} style={{ marginTop: 4 }}>
          <T x size={11 * z}>Watch out… </T>
          {stripLead(p.watchOut)}
        </T>
      </View>
    </View>
  );

  return (
    <Panel picked={picked} style={{ flex: 1 }}>
      <View style={{ height: 8, backgroundColor: PARTNER_ACCENT[p.id] }} />
      {wide ? (
        <View style={{ flex: 1, position: 'relative' }}>
          <ScrollView
            testID="partner-card-scroll"
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingBottom: 10 }}
            showsVerticalScrollIndicator={false}
            nestedScrollEnabled
            scrollEventThrottle={16}
            onScroll={onCardScroll}
            onContentSizeChange={(_w, h) => setContentH(h)}
            onLayout={(e) => setViewportH(e.nativeEvent.layout.height)}
          >
            {body}
          </ScrollView>
          {showCue ? (
            <View
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{
                position: 'absolute',
                bottom: 8,
                alignSelf: 'center',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                backgroundColor: COLORS.paper,
                borderWidth: 3,
                borderColor: COLORS.ink,
                borderRadius: 999,
                paddingHorizontal: 12,
                paddingVertical: 5,
                boxShadow: `0 2px 0 ${COLORS.ink}`,
              }}
            >
              <T x size={11}>More below</T>
              <DownChevron />
            </View>
          ) : null}
        </View>
      ) : (
        body
      )}
      <View style={{ padding: wide ? (short ? 10 : 14) : 8, marginTop: wide ? 0 : 'auto' }}>
        {owned ? (
          <BtnS label={partnerButtonLabel(p, owned, picked, rank, profile.coins)} size={14} onPress={onAction} style={{ minHeight: 44 }} />
        ) : (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
              <Lock />
              <T x size={12}>
                {p.price === 0 ? `Joins free at Rank ${p.unlockRank}` : `Rank ${p.unlockRank} • ${p.price} Coins`}
              </T>
            </View>
            <BtnS label="View" size={14} onPress={onView} style={{ minHeight: 44 }} />
          </>
        )}
      </View>
    </Panel>
  );
};
