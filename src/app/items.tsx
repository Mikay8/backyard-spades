// Pick Items — the step between Pick Your Partner and the game. Put one of
// your items on the partner you picked (or none), see how it changes their
// stats, then START GAME. Coins sit top right; more items are in the Shed.
import { router } from 'expo-router';
import React from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { goBack } from '../navigation';
import { BtnP, BtnS, Coin, CoinsPill, Frame, Header, ItemIcon, LinkBtn, Screen, StatBars, T, Toast, coinsText, usePalette } from '../components/ui';
import { COLORS, PHONE_W } from '../constants/theme';
import { ITEMS, SIGNATURE_ITEM, boostLabel, effectiveStats, itemById, itemPrice, partnerFirstName, type ItemDef } from '../constants/items';
import { partnerById } from '../constants/partners';
import { difficultyDef, effectiveDifficulty } from '../constants/difficulty';
import { houseRulesSummary } from '../constants/houseRules';
import { useApp } from '../state/store';

const ItemOption: React.FC<{
  selected: boolean;
  onPress: () => void;
  icon?: string;
  title: string;
  sub: string;
  note?: string;
}> = ({ selected, onPress, icon, title, sub, note }) => {
  const pal = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={`${title}. ${sub}`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        padding: 10,
        minHeight: 64,
        borderWidth: 3,
        borderColor: COLORS.ink,
        borderRadius: 8,
        backgroundColor: selected ? COLORS.sun : COLORS.paper,
        boxShadow: selected ? `0 0 0 3px ${pal.tomato}` : `0 3px 0 ${COLORS.ink}`,
      }}
    >
      <View style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
        {icon ? <ItemIcon id={icon} size={40} /> : <T x size={20}>—</T>}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T x size={15}>
          {title}
          {selected ? ' ✓' : ''}
        </T>
        <T size={12}>{sub}</T>
        {note ? (
          <T x size={11} style={{ marginTop: 2 }}>
            {note}
          </T>
        ) : null}
      </View>
    </Pressable>
  );
};

/** A Shed item you do not own yet: greyed out, no preview, red Buy Now. */
const ShedItemRow: React.FC<{
  it: ItemDef;
  price: number;
  note?: string;
  onBuy: () => void;
}> = ({ it, price, note, onBuy }) => {
  const pal = usePalette();
  return (
    <View
      accessibilityLabel={`${it.name}. ${boostLabel(it)}. ${price} Coins. Not bought yet`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        padding: 10,
        minHeight: 64,
        borderWidth: 3,
        borderColor: COLORS.ink,
        borderRadius: 8,
        backgroundColor: '#ddd6c4',
        boxShadow: `0 3px 0 ${COLORS.ink}`,
      }}
    >
      <View style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', opacity: 0.55 }}>
        <ItemIcon id={it.id} size={40} />
      </View>
      <View style={{ flex: 1, minWidth: 0, opacity: 0.55 }}>
        <T x size={15}>
          {it.name} · {price} Coins
        </T>
        <T size={12}>{boostLabel(it)}</T>
        {note ? (
          <T x size={11} style={{ marginTop: 2 }}>
            {note}
          </T>
        ) : null}
      </View>
      <Pressable
        onPress={onBuy}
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
        }}
      >
        <T px size={11} color={COLORS.paper}>
          BUY NOW
        </T>
      </Pressable>
    </View>
  );
};

export default function PickItems() {
  const { profile, rank, settings, equipItem, buyAndEquipItem, startGame } = useApp();
  const partner = partnerById(profile.owned.includes(profile.picked) ? profile.picked : 'milo');
  const first = partnerFirstName(partner.id);
  const equipped = itemById(profile.equip[partner.id]);
  const level = effectiveDifficulty(settings.difficulty, rank);
  const owned = ITEMS.filter((it) => !it.once && profile.items[it.id]);
  const inShed = ITEMS.filter((it) => !it.once && !profile.items[it.id]);
  const stats = effectiveStats(partner, equipped);
  // Buy Now on a Shed item: enough Coins buys and wears it on the spot;
  // short on Coins opens the earn-or-buy popup. No previews of unowned items.
  const [shortItem, setShortItem] = React.useState<ItemDef | null>(null);
  const [toast, setToast] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(t);
  }, [toast]);
  const buyNow = (it: ItemDef) => {
    if (buyAndEquipItem(it.id, partner.id)) {
      setToast(`${it.name} is yours. ${first} is wearing it.`);
    } else {
      setShortItem(it);
    }
  };

  const wear = (it: ItemDef | null) => {
    if (it === null) {
      if (equipped) equipItem(equipped.id, partner.id); // taking it off
    } else if (equipped?.id !== it.id) {
      equipItem(it.id, partner.id);
    }
  };

  return (
    <Screen
      header={<Header title="PICK ITEMS" subtitle={`for ${partner.name}`} onBack={() => goBack('/pick')} right={<CoinsPill />} />}
      contentStyle={{ paddingTop: 2, gap: 10, flexGrow: 1 }}
      footer={
        <>
          <T size={12} center>
            {difficultyDef(level).name} opponents • a win pays {difficultyDef(level).winCoins} Coins
          </T>
          <T size={12} center>
            House rules: {houseRulesSummary(settings.houseRules)}
          </T>
          <BtnP
            label="START GAME"
            onPress={() => {
              startGame(partner.id);
              router.push('/game');
            }}
            testID="start-game"
          />
        </>
      }
      overlay={
        <>
          <Toast text={toast} bottom={150} />
          <Modal transparent visible={shortItem !== null} animationType="fade" onRequestClose={() => setShortItem(null)}>
            <View
              style={{
                flex: 1,
                backgroundColor: COLORS.scrim,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 18,
              }}
            >
              <Pressable sound={false} style={StyleSheet.absoluteFill} onPress={() => setShortItem(null)} accessibilityLabel="Close" testID="short-coins-backdrop" />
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
                <View style={{ flexDirection: 'row', justifyContent: 'center' }}>
                  <Coin size={48} />
                </View>
                <T px size={16} center accessibilityRole="header">
                  NOT ENOUGH COINS
                </T>
                <T size={15} center>
                  {shortItem
                    ? `The ${shortItem.name} costs ${itemPrice(shortItem, profile.partnerStats)} Coins. You have ${coinsText(profile.coins)}, so you need ${itemPrice(shortItem, profile.partnerStats) - profile.coins} more.`
                    : ''}
                </T>
                <T size={14} center>
                  Earn Coins by winning games, or top up in the Coin Shop.
                </T>
                <BtnP
                  label="BUY COINS"
                  size={12}
                  onPress={() => {
                    setShortItem(null);
                    router.push('/coins');
                  }}
                  testID="short-coins-buy"
                />
                <BtnS
                  label="Earn them: play a game"
                  onPress={() => {
                    setShortItem(null);
                    startGame(partner.id);
                    router.push('/game');
                  }}
                  testID="short-coins-earn"
                />
                <View style={{ flexDirection: 'row', justifyContent: 'center' }}>
                  <LinkBtn label="Not now" onPress={() => setShortItem(null)} />
                </View>
              </View>
            </View>
          </Modal>
        </>
      }
    >
      {/* The partner, wearing the item, and what it does to their stats. */}
      <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
        <Frame stem={partner.portrait} size={112} item={equipped?.id ?? null} label={`${partner.name} portrait`} />
        <View style={{ flex: 1 }}>
          <T x size={16}>
            {partner.name}
          </T>
          <StatBars stats={stats} base={partner.stats} large />
        </View>
      </View>
      <T size={12} accessibilityLiveRegion="polite">
        {equipped
          ? `${equipped.name}: ${boostLabel(equipped)} — shown as ◆ and ▲. Stats top out at 5.`
          : `No item — ${first} plays from their own dots.`}
      </T>

      {/* Big Coins draw: the Coin Shop is one tap away. */}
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
        YOUR ITEMS
      </T>
      <View style={{ gap: 8 }} accessibilityRole="radiogroup">
        <ItemOption selected={!equipped} onPress={() => wear(null)} title="No item" sub={`${first} plays as they are.`} />
        {owned.map((it) => {
          const wornBy = Object.keys(profile.equip).find((k) => profile.equip[k] === it.id && k !== partner.id);
          return (
            <ItemOption
              key={it.id}
              selected={equipped?.id === it.id}
              onPress={() => wear(it)}
              icon={it.id}
              title={it.name}
              sub={boostLabel(it)}
              note={wornBy ? `On ${partnerFirstName(wornBy)} now — picking it moves it to ${first}.` : undefined}
            />
          );
        })}
      </View>
      {owned.length === 0 ? <T size={12}>You don’t have any items yet.</T> : null}
      {inShed.length > 0 ? (
        <>
          <T px size={12} accessibilityRole="header" style={{ marginTop: 10 }}>
            IN THE SHED
          </T>
          <T size={12}>Greyed out until you buy one. Buy Now puts it on {first} right away.</T>
          <View style={{ gap: 8 }}>
            {inShed.map((it) => {
              const price = itemPrice(it, profile.partnerStats);
              const sig = Object.keys(SIGNATURE_ITEM).find((k) => SIGNATURE_ITEM[k] === it.id);
              return (
                <ShedItemRow
                  key={it.id}
                  it={it}
                  price={price}
                  note={sig ? `${partnerFirstName(sig)}’s signature item.` : undefined}
                  onBuy={() => buyNow(it)}
                />
              );
            })}
          </View>
        </>
      ) : null}
      {/* Spare height pools above the Shed button, next to the footer. */}
      <View style={{ flex: 1 }} />
      <BtnS label="Get more items in the Shed" onPress={() => router.push('/shed')} testID="open-shed" style={{ marginTop: 4 }} />
    </Screen>
  );
}
