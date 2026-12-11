// The Shed — the item shop. Buy items with Coins; your balance sits top right
// and opens the Coin Shop. Items you wear go on a partner from their card on
// Pick Your Partner; one-use items (Mirror, Clover, Sunglasses) stack up and
// are used during a game. Rows match Pick Items: unowned items greyed out
// with a red Buy Now, short on Coins opens the earn-or-buy popup.
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { goBack } from '../navigation';
import { Coin, CoinsPill, DevBadge, Header, ItemIcon, Screen, T, Toast, coinsText, usePalette } from '../components/ui';
import { NotEnoughCoins } from '../components/sheets';
import { useLayout } from '../components/Scaled';
import { COLORS } from '../constants/theme';
import { ITEMS, boostLabel, itemPrice, partnerFirstName, type ItemDef } from '../constants/items';
import { useApp, type Profile } from '../state/store';
import { effectiveDifficulty } from '../constants/difficulty';

/** How many of a one-use item you have. */
const stockOf = (profile: Profile, it: ItemDef): number =>
  it.id === 'clover' ? profile.clover : it.id === 'shades' ? profile.shades : it.id === 'cloak' ? profile.cloak : profile.mirror;

const effectOf = (it: ItemDef): string =>
  it.lucky
    ? 'A reshuffle that deals you a stronger hand — one deal'
    : it.id === 'shades'
      ? 'Halve your catch risk for one deal'
      : it.id === 'cloak'
        ? 'Your bluffs cannot be caught for one deal'
      : it.once
        ? 'Look at every hand — one time'
        : boostLabel(it, ' • ');

export default function Shed() {
  const { profile, settings, rank, buyItem, startGame } = useApp();
  const pal = usePalette();
  const { wide } = useLayout();
  const [toast, setToast] = useState<string | null>(null);
  const [shortItem, setShortItem] = useState<ItemDef | null>(null);
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 1800);
    return () => clearTimeout(t);
  }, [toast]);

  const buy = (it: ItemDef) => {
    if (buyItem(it.id)) setToast(`${it.name} is yours.`);
    else setShortItem(it);
  };

  const row = (it: ItemDef) => {
    const stock = stockOf(profile, it);
    const owned = !it.once && !!profile.items[it.id];
    const wornBy = Object.keys(profile.equip).find((k) => profile.equip[k] === it.id);
    const price = itemPrice(it, profile.partnerStats);
    // Best Friend chemistry halves a partner's signature item. The
    // price line shows it (old price struck through).
    const discounted = price < it.price;
    // Greyed until it is yours: unowned wearables, and one-use items with
    // none in stock.
    const grey = it.once ? stock === 0 : !owned;
    const status = it.once
      ? `You have ${stock} ${it.lucky ? (stock === 1 ? 'clover' : 'clovers') : it.id === 'shades' ? (stock === 1 ? 'pair' : 'pairs') : it.id === 'cloak' ? (stock === 1 ? 'cloak' : 'cloaks') : stock === 1 ? 'peek' : 'peeks'}`
      : owned
        ? wornBy
          ? `Owned · on ${partnerFirstName(wornBy)}`
          : 'Owned · not on anyone yet'
        : '';
    const buyBtn = owned ? (
      <View
        style={{
          borderWidth: 3,
          borderColor: COLORS.ink,
          borderRadius: 8,
          paddingVertical: 10,
          paddingHorizontal: 12,
          backgroundColor: COLORS.paper,
          alignItems: 'center',
        }}
      >
        <T px size={11}>
          OWNED
        </T>
      </View>
    ) : (
      <Pressable
        onPress={() => buy(it)}
        accessibilityRole="button"
        accessibilityLabel={`Buy ${it.name} now for ${price} Coins`}
        testID={`buy-${it.id}`}
        style={{
          backgroundColor: pal.tomato,
          borderWidth: 3,
          borderColor: COLORS.ink,
          borderRadius: 8,
          paddingVertical: 10,
          paddingHorizontal: 12,
          boxShadow: `0 3px 0 ${COLORS.ink}`,
          alignItems: 'center',
        }}
      >
        <T px size={11} color={COLORS.paper}>
          BUY NOW
        </T>
      </Pressable>
    );
    const textCol = (
      <View style={{ flex: 1, minWidth: 0, opacity: grey ? 0.55 : 1 }}>
        <T x size={15}>
          {it.name} ·{' '}
          {discounted && !owned ? (
            <>
              <T x size={15} style={{ textDecorationLine: 'line-through' }}>
                {it.price}
              </T>{' '}
              {price} Coins
            </>
          ) : (
            `${price} Coins`
          )}
        </T>
        <T size={12}>{effectOf(it)}</T>
        {it.note ? (
          <T size={11} style={{ marginTop: 2 }}>
            {it.note}
          </T>
        ) : null}
        {status ? (
          <T x size={11} style={{ marginTop: 2 }}>
            {status}
          </T>
        ) : null}
      </View>
    );
    const iconCol = (
      <View style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', opacity: grey ? 0.55 : 1 }}>
        <ItemIcon id={it.id} size={40} />
      </View>
    );
    const cardStyle = {
      borderWidth: 3,
      borderColor: COLORS.ink,
      borderRadius: 8,
      backgroundColor: grey ? '#ddd6c4' : COLORS.paper,
      boxShadow: `0 3px 0 ${COLORS.ink}`,
    } as const;
    if (wide) {
      // Two-column grid cards: icon + text on top, full-width button below.
      return (
        <View key={it.id} style={{ ...cardStyle, width: '49%', padding: 12, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
            {iconCol}
            {textCol}
          </View>
          {buyBtn}
        </View>
      );
    }
    return (
      <View key={it.id} style={{ ...cardStyle, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, width: '100%' }}>
        {iconCol}
        {textCol}
        {buyBtn}
      </View>
    );
  };

  const wearable = ITEMS.filter((it) => !it.once);
  // Sunglasses and the Shadow Cloak only work where lying exists: hide
  // them below Hard instead of labelling the cards.
  const lyingLevel = effectiveDifficulty(settings.difficulty, rank) === 'hard' || effectiveDifficulty(settings.difficulty, rank) === 'expert';
  const oneUse = ITEMS.filter((it) => it.once && (lyingLevel || (it.id !== 'shades' && it.id !== 'cloak')));
  const pickedId = profile.owned.includes(profile.picked) ? profile.picked : 'milo';

  return (
    <Screen
      header={<Header title="THE SHED" subtitle="Items for your partners and your game" onBack={() => goBack('/pick')} right={<CoinsPill />} />}
      contentStyle={{ paddingTop: 2, gap: 10 }}
      overlay={
        <>
          <Toast text={toast} />
          <NotEnoughCoins
            itemName={shortItem?.name ?? null}
            price={shortItem ? itemPrice(shortItem, profile.partnerStats) : 0}
            coins={profile.coins}
            onClose={() => setShortItem(null)}
            onBuyCoins={() => {
              setShortItem(null);
              router.push('/coins');
            }}
            onEarn={() => {
              setShortItem(null);
              startGame(pickedId);
              router.push('/game');
            }}
          />
        </>
      }
    >
      <DevBadge />
      {/* Big Coins draw, same as Pick Items. */}
      <Pressable
        onPress={() => router.push('/coins')}
        accessibilityRole="button"
        accessibilityLabel="Need more Coins? Open the Coin Shop"
        testID="coins-banner"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          padding: 14,
          borderWidth: 3,
          borderColor: COLORS.ink,
          borderRadius: 10,
          backgroundColor: COLORS.gold,
          boxShadow: `0 4px 0 ${COLORS.ink}`,
        }}
      >
        <Coin size={44} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T px size={14}>NEED MORE COINS?</T>
          <T size={13}>You have {coinsText(profile.coins)} Coins. Top up to unlock partners and items.</T>
        </View>
        <T x size={22}>›</T>
      </Pressable>
      <T px size={12} accessibilityRole="header" style={{ marginTop: 6 }}>
        FOR YOUR PARTNERS
      </T>
      <T size={12}>Each one changes how a partner plays. Put it on a partner from their card on Pick Your Partner — one item per partner.</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between' }}>{wearable.map(row)}</View>
      <T px size={12} accessibilityRole="header" style={{ marginTop: 12 }}>
        ONE-USE
      </T>
      <T size={12}>Buy as many as you like and use them during a game.</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between' }}>{oneUse.map(row)}</View>
    </Screen>
  );
}
