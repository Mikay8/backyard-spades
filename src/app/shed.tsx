// The Shed — the item shop. Buy items with Coins; your balance sits top right
// and opens the Coin Shop. Items you wear go on a partner from their card on
// Pick Your Partner; one-use items (Mirror, Clover, Sunglasses) stack up and
// are used during a game.
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { goBack } from '../navigation';
import { BtnS, CoinsPill, DevBadge, Frame, Header, ItemIcon, Panel, Screen, T, Toast } from '../components/ui';
import { useLayout } from '../components/Scaled';
import { ITEMS, boostLabel, itemPrice, partnerFirstName, type ItemDef } from '../constants/items';
import { useApp, type Profile } from '../state/store';

/** How many of a one-use item you have. */
const stockOf = (profile: Profile, it: ItemDef): number =>
  it.id === 'clover' ? profile.clover : it.id === 'shades' ? profile.shades : profile.mirror;

const effectOf = (it: ItemDef): string =>
  it.lucky
    ? 'A reshuffle that deals you a stronger hand — one deal'
    : it.id === 'shades'
      ? 'Play any card for one deal'
      : it.once
        ? 'Look at every hand — one time'
        : boostLabel(it, ' • ');

export default function Shed() {
  const { profile, buyItem } = useApp();
  const { wide } = useLayout();
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 1800);
    return () => clearTimeout(t);
  }, [toast]);

  const row = (it: ItemDef) => {
    const stock = stockOf(profile, it);
    const owned = !it.once && !!profile.items[it.id];
    const wornBy = Object.keys(profile.equip).find((k) => profile.equip[k] === it.id);
    const price = itemPrice(it, profile.partnerStats);
    // Best Friend chemistry halves a partner's signature item. The
    // button shows it (old price struck through) — no extra note on the card.
    const discounted = price < it.price;
    const canAfford = profile.coins >= price;
    const status = it.once
      ? `You have ${stock} ${it.lucky ? (stock === 1 ? 'clover' : 'clovers') : it.id === 'shades' ? (stock === 1 ? 'pair' : 'pairs') : stock === 1 ? 'peek' : 'peeks'}`
      : owned
        ? wornBy
          ? `Owned · on ${partnerFirstName(wornBy)}`
          : 'Owned · not on anyone yet'
        : '';
    const label = owned
      ? 'Owned'
      : canAfford
        ? discounted
          ? `Buy — ${price}, was ${it.price}`
          : `Buy — ${price}`
        : 'Get Coins';
    const buyBtn = (
      <BtnS
        label={label}
        size={13}
        disabled={owned}
        style={{ width: wide ? '100%' : 124, minHeight: 44, paddingHorizontal: 6 }}
        onPress={() => {
          if (!canAfford) router.push('/coins');
          else if (buyItem(it.id)) setToast(`${it.name} is yours.`);
        }}
      >
        {discounted && canAfford && !owned ? (
          <T x size={13} center numberOfLines={1}>
            Buy —{' '}
            <T x size={13} style={{ textDecorationLine: 'line-through', opacity: 0.55 }}>
              {it.price}
            </T>{' '}
            {price}
          </T>
        ) : (
          <T x size={13} center numberOfLines={1}>
            {label}
          </T>
        )}
      </BtnS>
    );
    const textCol = (
      <View style={{ flex: 1, minWidth: 0 }}>
        <T x size={15}>{it.name}</T>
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
    if (wide) {
      // Two-column grid cards: icon + text on top, full-width button below.
      return (
        <Panel key={it.id} style={{ width: '49%', padding: 12, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
            <Frame size={48}>
              <ItemIcon id={it.id} size={40} />
            </Frame>
            {textCol}
          </View>
          {buyBtn}
        </Panel>
      );
    }
    return (
      <Panel key={it.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, width: '100%' }}>
        <Frame size={48}>
          <ItemIcon id={it.id} size={40} />
        </Frame>
        {textCol}
        {buyBtn}
      </Panel>
    );
  };

  const wearable = ITEMS.filter((it) => !it.once);
  const oneUse = ITEMS.filter((it) => it.once);

  return (
    <Screen
      header={<Header title="THE SHED" subtitle="Items for your partners and your game" onBack={() => goBack('/pick')} right={<CoinsPill />} />}
      contentStyle={{ paddingTop: 2, gap: 10 }}
      overlay={<Toast text={toast} />}
    >
      <DevBadge />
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
