// Pick Your Partner — "Pick A / Profile card" from the redesign canvas.
// A roster strip of the whole crew sits on top (tap a face to see them;
// tapping one you own also picks them). Below it one compact profile: framed
// portrait, name, role, chemistry hearts, record, quote, equipped item, then
// all six stats as a 2×3 grid of tiles (dots + plain meaning) so nothing is
// cut off, and Good with you if / Watch out. Locked partners show how they
// unlock with Buy / View. The sticky footer says who you'll play with and
// NEXT goes to Pick Items. On a short phone the page scrolls as a whole.
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { goBack } from '../navigation';
import { Pressable } from '../components/Pressable';
import { useLayout } from '../components/Scaled';
import { LockBadge, MysteryRequirement, UnlockRequirements } from '../components/PartnerCard';
import { BuySheet, NotEnoughCoins } from '../components/sheets';
import { Avatar, BtnP, BtnS, Coin, DevBadge, Frame, Header, Hearts, ItemIcon, Panel, PlayingLevelChip, Screen, T, Toast, preloadPortraits, usePalette } from '../components/ui';
import { COLORS, PHONE_W } from '../constants/theme';
import { CAST, pickSoloTable } from '../constants/cast';
import { boostLabel, effectiveStats, itemById } from '../constants/items';
import { PARTNERS, PARTNER_ACCENT, STAT_LABELS, STAT_ORDER, STAT_TEXT, partnerById, playingLevelLabel, type PartnerDef } from '../constants/partners';
import { chemistryLevelName } from '../constants/chemistry';
import { difficultyDef, effectiveDifficulty } from '../constants/difficulty';
import { useApp } from '../state/store';
import { BluffIntroPopup } from '../components/LevelPopups';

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
const RosterFace: React.FC<{ p: PartnerDef; selected: boolean; owned: boolean; rank: number; onPress: () => void; size: number }> = ({ p, selected, owned, rank, onPress, size }) => {
  // Rank-locked faces grey out with a padlock. Rank reached but not bought
  // yet: full colour, no padlock, price underneath (her call 2026-12-10).
  const rankLocked = !owned && rank < p.unlockRank;
  const pal = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={rankLocked ? `New neighbor, moves in at Rank ${p.unlockRank}` : `${p.name}${owned ? '' : ', not unlocked yet'}`}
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
        <View>
          <Avatar stem={p.portrait} size={size} />
          {rankLocked ? <LockBadge size={Math.max(18, Math.round(size * 0.38))} /> : null}
        </View>
      </View>
      <T x={selected} fixed size={10} numberOfLines={1} center>
        {owned ? (p.short ?? p.name) : rankLocked ? `Rank ${p.unlockRank}` : p.price === 0 ? 'Free' : `${p.price} Coins`}
      </T>
    </Pressable>
  );
};

/** One partner's profile card in the swipe carousel: portrait, role, skill,
 *  equipped item, then the 2×3 stat tiles. */
const ProfileCard: React.FC<{
  p: PartnerDef;
  owned: boolean;
  isPicked: boolean;
  canBuy: boolean;
  itemId: string | null;
  chemistry: number;
  games: number;
  wins: number;
  portrait: number;
  wide: boolean;
  width: number;
  rank: number;
  coins: number;
  xp: number;
  onViewDetail: () => void;
  onBuy: () => void;
  onLockedTap: () => void;
}> = ({ p, owned, isPicked, canBuy, itemId, chemistry, games, wins, portrait, wide, width, rank, coins, xp, onViewDetail, onBuy, onLockedTap }) => {
  const pal = usePalette();
  const rankMet = rank >= p.unlockRank;
  const item = itemById(itemId);
  const stats = effectiveStats(p, item);
  // Not met yet (rank too low): a "???" card like the Crew screen — no
  // name, face, stats or skill until they move in.
  if (!owned && !rankMet) {
    return (
      <View style={{ width, gap: 8 }} testID={`mystery-${p.id}`}>
        <Panel style={{ padding: 0 }}>
          <View style={{ height: 8, backgroundColor: COLORS.woodDark }} />
          <View style={{ padding: 12, gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View>
                <Frame stem={p.portrait} size={portrait} />
                <LockBadge size={Math.max(22, Math.round(portrait * 0.26))} />
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <T x size={22} accessibilityRole="header">
                  ???
                </T>
                <T size={14} style={{ opacity: 0.85 }}>
                  A new neighbor
                </T>
              </View>
            </View>
            <MysteryRequirement p={p} rank={rank} xp={xp} />
            <T size={13}>Someone new is moving in. Keep playing to meet them — their name, story, skill and stats show up when they arrive.</T>
          </View>
        </Panel>
      </View>
    );
  }
  return (
    <View style={{ width, gap: 8 }}>
      <Panel picked={owned && isPicked} style={{ padding: 0 }}>
        <View style={{ height: 8, backgroundColor: PARTNER_ACCENT[p.id] }} />
        <View style={{ padding: 12, gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Pressable onPress={onViewDetail} accessibilityRole="button" accessibilityLabel={`${p.name} details`}>
              <Frame stem={p.portrait} size={portrait} item={itemId} grey={!owned && !rankMet} label={`${p.name} portrait`} />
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
                  <Hearts chemistry={chemistry} size={14} />
                  <T size={12}>
                    {games > 0 ? `${games} games • ${Math.round((100 * wins) / games)}% wins • ${chemistryLevelName(chemistry)}` : 'New at the table'}
                  </T>
                </>
              ) : (
                <View style={{ marginTop: 4 }}>
                  <UnlockRequirements p={p} rank={rank} coins={coins} xp={xp} />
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
                <T x size={13} numberOfLines={2}>
                  {item.name}
                </T>
                <T size={12}>{boostLabel(item, ' • ')}</T>
              </View>
            </View>
          ) : null}
        </View>
      </Panel>

      {/* Stats: 2 × 3 tiles */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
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
  );
};

export default function Pick() {
  const { profile, rank, setPicked, settings, loaded, markPickIntroSeen, markBluffIntroSeen, startGame } = useApp();
  const pal = usePalette();
  const { wide, height, readW } = useLayout();
  const short = height < 760;
  const level = effectiveDifficulty(settings.difficulty, rank);
  // First-pick intro popup, once per player, and only for brand-new
  // players: no games played and the interactive tutorial not done (its
  // end screen covers partners and items). Hard/Expert starters get the
  // "Spades, but different" version; Easy starters get "New to the
  // Backyard?". Normal starters know the basics: no popup. Switching
  // level in Settings later never fires it (her call 2026-12-10).
  const showIntro =
    loaded &&
    profile.gamesPlayed === 0 &&
    !profile.tutorialDone &&
    ((level === 'hard' || level === 'expert') ? !profile.seenHardIntro : !profile.seenPickIntro && level === 'easy');
  // Welcome to Hard: players who move up to Hard or Expert (in Settings,
  // or by rank without seeing the result popup) get the bluffing
  // explainer once here. First-game Hard starters see the intro above,
  // which covers Call it!, so dismissing that one counts too.
  const hardLevel = level === 'hard' || level === 'expert';
  // Only while Pick is on top: after a game it sits under the result
  // screen, which shows its own copy as step 2 of the rank-up popups.
  const focused = useIsFocused();
  const showBluffIntro = focused && loaded && !showIntro && hardLevel && settings.lying && !profile.seenBluffIntro;
  const dismissIntro = () => {
    markPickIntroSeen();
    if (hardLevel) markBluffIntroSeen();
  };
  const params = useLocalSearchParams<{ partner?: string; solo?: string }>();
  const [buyId, setBuyId] = useState<string | null>(null);
  const [shortId, setShortId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [solo, setSolo] = useState(params.solo === '1');

  useEffect(() => {
    if (params.partner) setPicked(params.partner);
  }, [params.partner, setPicked]);
  // Home Solo Table button lands here with solo preselected; the toggle
  // below still turns it off.
  useEffect(() => {
    if (params.solo === '1') setSolo(true);
  }, [params.solo]);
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
  // Mismatch warning: on Hard/Expert a lower-level partner is outmatched
  // by design. Say so before the deal, and name a sharper owned partner.
  const LEVEL_ORDER = { easy: 0, normal: 1, hard: 2, expert: 3 } as const;
  const mismatch = hardLevel && LEVEL_ORDER[picked.skill] < LEVEL_ORDER[level];
  const sharper = PARTNERS.find(
    (p) => p.id !== picked.id && profile.owned.includes(p.id) && LEVEL_ORDER[p.skill] >= LEVEL_ORDER[level],
  );
  // The partner on show: starts on the one you picked; swiping to or tapping
  // a locked partner shows them without changing your pick.
  const [viewId, setViewId] = useState(picked.id);
  const show = (id: string) => {
    setViewId(id);
    if (profile.owned.includes(id)) setPicked(id);
  };
  const viewDetail = (id: string) => router.push({ pathname: '/partner', params: { id } });
  // The footer follows the card on show: viewing a locked partner says so
  // at the bottom too, and NEXT stays locked with them (tester feedback).
  const viewed = partnerById(viewId);
  const viewingLocked = !profile.owned.includes(viewId);
  // Neighbors you haven't met keep their name a secret, like the Crew screen.
  const viewedName = rank < viewed.unlockRank && viewingLocked ? 'This neighbor' : viewed.name;
  const lockedReason =
    rank < viewed.unlockRank
      ? `Reach Rank ${viewed.unlockRank} to unlock — you're Rank ${rank}`
      : profile.coins < viewed.price
        ? `Need ${viewed.price - profile.coins} more Coins to unlock`
        : `Unlock below to play with ${viewed.name}`;

  // Swipe carousel: one card per partner, narrower than the column so the
  // neighbours peek in at the edges while you drag. Snaps card to card;
  // the roster strip highlights live during the drag, and the pick commits
  // when the swipe settles.
  const CARD_GAP = 12;
  const PEEK = 28;
  const cardW = Math.max(260, readW - PEEK * 2);
  const step = cardW + CARD_GAP;
  const startIndex = Math.max(0, PARTNERS.findIndex((x) => x.id === picked.id));
  const carouselRef = useRef<React.ElementRef<typeof ScrollView>>(null);
  const [liveIndex, setLiveIndex] = useState(startIndex);
  const settledRef = useRef(startIndex);
  useEffect(() => {
    carouselRef.current?.scrollTo({ x: startIndex * step, animated: false });
    // Only on mount: later moves come from the player's own swipes and taps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const indexFromOffset = (x: number) => Math.max(0, Math.min(PARTNERS.length - 1, Math.round(x / step)));
  // Snap hard onto the nearest card: the carousel may never rest between
  // partners. snapToOffsets handles the fling; a short settle timer after
  // the scroll stops catches slow drags that end mid-card (and web, where
  // momentum events are unreliable).
  const touchRef = useRef(false);
  const dragRef = useRef(false);
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settleAt = (x: number) => {
    const i = indexFromOffset(x);
    settledRef.current = i;
    setLiveIndex(i);
    show(PARTNERS[i].id);
    if (Math.abs(x - i * step) > 1) carouselRef.current?.scrollTo({ x: i * step, animated: true });
  };
  const scheduleSettle = (x: number) => {
    if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
    settleTimerRef.current = setTimeout(() => {
      if (!touchRef.current && !dragRef.current) settleAt(x);
    }, 120);
  };
  const goToPartner = (id: string) => {
    const i = PARTNERS.findIndex((x) => x.id === id);
    if (i < 0) return;
    setLiveIndex(i);
    carouselRef.current?.scrollTo({ x: i * step, animated: true });
    show(id);
  };

  const face = wide ? 56 : 44;
  const portrait = wide ? 140 : short ? 72 : 84;

  return (
    <Screen
      header={<Header title="PICK YOUR PARTNER" titleSize={13} subtitle="Swipe or tap a face to see them" onBack={() => goBack()} compact={short} />}
      contentStyle={{ paddingTop: 2, paddingHorizontal: 0, gap: short ? 8 : 10 }}
      footer={
        <>
          {viewingLocked && !solo ? (
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <View>
                <Avatar stem={viewed.portrait} size={32} />
                {rank < viewed.unlockRank ? <LockBadge size={16} /> : null}
              </View>
              <View style={{ flex: 1 }}>
                <T x size={13}>{viewedName} is locked</T>
                <T size={12}>{lockedReason}</T>
              </View>
            </View>
          ) : viewId !== picked.id ? (
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <Avatar stem={picked.portrait} size={32} item={profile.equip[picked.id]} />
              <T x size={13} style={{ flex: 1 }}>
                You’ll play with {picked.name}
              </T>
            </View>
          ) : null}
          {hardLevel ? (
            <Pressable
              testID="solo-toggle"
              accessibilityRole="switch"
              accessibilityState={{ checked: solo }}
              accessibilityLabel="Solo table. Everyone for themselves. Each player makes their own promise."
              onPress={() => setSolo(!solo)}
              style={{
                flexDirection: 'row', alignItems: 'center', gap: 10,
                backgroundColor: solo ? COLORS.sun : COLORS.paper,
                borderWidth: 3, borderColor: COLORS.ink, borderRadius: 10,
                paddingVertical: 8, paddingHorizontal: 10,
              }}
            >
              <View style={{ flex: 1 }}>
                <T x size={13}>Solo table</T>
                <T size={12}>Everyone for themselves. Three random opponents, no partner pick.</T>
              </View>
              <T x size={13}>{solo ? 'ON' : 'OFF'}</T>
            </Pressable>
          ) : null}
          {mismatch && !solo ? (
            <View
              testID="partner-mismatch"
              style={{ backgroundColor: COLORS.sun, borderWidth: 3, borderColor: COLORS.ink, borderRadius: 10, paddingVertical: 7, paddingHorizontal: 10 }}
            >
              <T size={12} center>
                {sharper
                  ? `${picked.name} plays ${playingLevelLabel(picked)}. ${sharper.name} plays ${playingLevelLabel(sharper)}.`
                  : `${picked.name} plays ${playingLevelLabel(picked)}. ${difficultyDef(level).name} will outmatch them.`}
              </T>
            </View>
          ) : null}
          <T size={12} center>
            {difficultyDef(level).name} opponents • a win pays {difficultyDef(level).winCoins} Coins
          </T>
          {viewingLocked && !solo ? (
            rank >= viewed.unlockRank ? (
              <BtnP
                label={viewed.price === 0 ? `JOIN FREE — ${viewed.name.toUpperCase()}` : `UNLOCK — ${viewed.price} COINS`}
                onPress={() => (profile.coins >= viewed.price ? setBuyId(viewed.id) : setShortId(viewed.id))}
                testID="unlock-bottom"
              />
            ) : (
              <View>
                <BtnP label={`LOCKED — REACH RANK ${viewed.unlockRank}`} onPress={() => {}} disabled testID="next-items" />
                <Pressable
                  style={StyleSheet.absoluteFill}
                  onPress={() => setToast(`${viewedName} is locked. ${lockedReason}. Swipe to a partner you own to keep going.`)}
                  accessibilityRole="button"
                  accessibilityLabel={`${viewedName} is locked. ${lockedReason}`}
                  testID="next-locked"
                />
              </View>
            )
          ) : (
            <BtnP label="NEXT — PICK ITEMS" onPress={() => router.push({ pathname: '/items', params: solo && hardLevel ? { solo: '1', table: pickSoloTable(Math.random).join(',') } : {} })} testID="next-items" />
          )}
        </>
      }
      overlay={
        <>
          <BuySheet
            partnerId={buyId}
            onClose={() => setBuyId(null)}
            onBought={(id) => {
              setToast(`${partnerById(id).name} joined the crew.`);
              // Buy just landed: pick them outright (show() would read the
              // pre-buy owned list and skip the pick).
              setPicked(id);
              setViewId(id);
            }}
          />
          <NotEnoughCoins
            itemName={shortId ? partnerById(shortId).name : null}
            subject={shortId ? partnerById(shortId).name : undefined}
            price={shortId ? partnerById(shortId).price : 0}
            coins={profile.coins}
            onClose={() => setShortId(null)}
            onBuyCoins={() => {
              setShortId(null);
              router.push('/coins');
            }}
            onEarn={() => {
              setShortId(null);
              startGame(picked.id);
              router.push('/game');
            }}
          />
          <Toast text={toast} bottom={150} />
          <BluffIntroPopup
            visible={showBluffIntro}
            onClose={markBluffIntroSeen}
            onSettings={() => {
              markBluffIntroSeen();
              router.push('/settings');
            }}
          />
          <Modal transparent visible={showIntro} animationType="fade" onRequestClose={dismissIntro}>
            <View
              style={{
                flex: 1,
                backgroundColor: COLORS.scrim,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 18,
              }}
            >
              <Pressable sound={false} style={StyleSheet.absoluteFill} onPress={dismissIntro} accessibilityLabel="Close" testID="pick-intro-backdrop" />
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
                          body: 'Opponents may cut or dump while holding the suit: Call it! to catch them, +10 if you are right, −10 if you are wrong. Your cards are not locked either: bluff if you dare, but they may catch you.',
                        },
                        { visual: <Avatar stem={partnerById('luchador').portrait} size={44} />, head: 'Some will cut you', body: "A partner or opponent can trump your winning card. Watch who's out of the suit." },
                        { visual: <Avatar stem={partnerById('milo').portrait} size={44} />, head: 'Your partner has a level', body: 'Partners play at their own level. A Normal partner on Expert will be outmatched. Bring a sharper partner, or carry the table yourself.' },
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
                <BtnP label="LET'S PLAY" size={12} onPress={dismissIntro} testID="pick-intro-play" />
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
          <RosterFace key={x.id} p={x} size={face} selected={x.id === PARTNERS[liveIndex].id} owned={profile.owned.includes(x.id)} rank={rank} onPress={() => goToPartner(x.id)} />
        ))}
      </ScrollView>

      {/* Swipe carousel — drag a card and the next partner peeks in */}
      <ScrollView
        ref={carouselRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToOffsets={PARTNERS.map((_, i) => i * step)}
        disableIntervalMomentum
        decelerationRate={0}
        scrollEventThrottle={16}
        onScroll={(e) => {
          const x = e.nativeEvent.contentOffset.x;
          const i = indexFromOffset(x);
          if (i !== liveIndex) setLiveIndex(i);
          if (!touchRef.current && !dragRef.current) scheduleSettle(x);
        }}
        onTouchStart={() => {
          touchRef.current = true;
          if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
        }}
        onTouchEnd={() => {
          touchRef.current = false;
        }}
        onTouchCancel={() => {
          touchRef.current = false;
        }}
        onScrollBeginDrag={() => {
          dragRef.current = true;
          if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
        }}
        onMomentumScrollEnd={(e) => settleAt(e.nativeEvent.contentOffset.x)}
        onScrollEndDrag={(e) => {
          dragRef.current = false;
          scheduleSettle(e.nativeEvent.contentOffset.x);
        }}
        contentContainerStyle={{ paddingHorizontal: PEEK, gap: CARD_GAP, alignItems: 'flex-start' }}
        testID="partner-carousel"
      >
        {PARTNERS.map((x) => {
          const xOwned = profile.owned.includes(x.id);
          const xPs = profile.partnerStats[x.id];
          return (
            <ProfileCard
              key={x.id}
              p={x}
              owned={xOwned}
              isPicked={picked.id === x.id}
              canBuy={rank >= x.unlockRank && profile.coins >= x.price}
              itemId={profile.equip[x.id] ?? null}
              chemistry={xPs?.chemistry ?? 0}
              games={xPs?.games ?? 0}
              wins={xPs?.wins ?? 0}
              portrait={portrait}
              wide={wide}
              width={cardW}
              rank={rank}
              coins={profile.coins}
              xp={profile.xp}
              onViewDetail={() => viewDetail(x.id)}
              onBuy={() => (profile.coins >= x.price ? setBuyId(x.id) : setShortId(x.id))}
              onLockedTap={() => setToast(`Reach Rank ${x.unlockRank} to meet this neighbor. You're Rank ${rank}.`)}
            />
          );
        })}
      </ScrollView>
      <T size={12} center style={{ opacity: 0.8 }}>
        Swipe to meet the crew
      </T>

    </Screen>
  );
}
