// Pick Items — the step between Pick Your Partner and the game. Put one of
// your items on the partner you picked (or none), see how it changes their
// stats, then START GAME. Coins sit top right; more items are in the Shed.
import { router, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { ScrollView, View } from 'react-native';
import { useLayout } from '../components/Scaled';
import { Pressable } from '../components/Pressable';
import { goBack } from '../navigation';
import { BtnP, BtnS, Coin, CoinsPill, Frame, Header, ItemIcon, Screen, StatBars, T, Toast, coinsText, usePalette } from '../components/ui';
import { NotEnoughCoins } from '../components/sheets';
import { COLORS } from '../constants/theme';
import { ITEMS, SIGNATURE_ITEM, boostLabel, effectiveStats, itemById, itemPrice, partnerFirstName, type ItemDef } from '../constants/items';
import { partnerById } from '../constants/partners';
import { castById, pickSoloTable } from '../constants/cast';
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

/** A one-use item (Sunglasses, Clover, Mirror): stock count + red Buy Now. */
const OneUseRow: React.FC<{
  it: ItemDef;
  price: number;
  stock: number;
  onBuy: () => void;
}> = ({ it, price, stock, onBuy }) => {
  const pal = usePalette();
  const effect =
    it.id === 'shades'
      ? 'Halve your catch risk for one deal'
      : it.id === 'cloak'
        ? 'Your bluffs cannot be caught for one deal'
        : it.id === 'clover'
          ? 'Redeal a stronger hand, before you promise'
          : 'Look at every hand, one time';
  const stockLabel = `You have ${stock} ${it.id === 'shades' ? (stock === 1 ? 'pair' : 'pairs') : it.id === 'cloak' ? (stock === 1 ? 'cloak' : 'cloaks') : it.id === 'clover' ? (stock === 1 ? 'clover' : 'clovers') : stock === 1 ? 'peek' : 'peeks'}`;
  return (
    <View
      accessibilityLabel={`${it.name}. ${effect}. ${price} Coins. ${stockLabel}`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        padding: 10,
        minHeight: 64,
        borderWidth: 3,
        borderColor: COLORS.ink,
        borderRadius: 8,
        backgroundColor: stock > 0 ? COLORS.paper : '#ddd6c4',
        boxShadow: `0 3px 0 ${COLORS.ink}`,
      }}
    >
      <View style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', opacity: stock > 0 ? 1 : 0.55 }}>
        <ItemIcon id={it.id} size={40} />
      </View>
      <View style={{ flex: 1, minWidth: 0, opacity: stock > 0 ? 1 : 0.55 }}>
        <T x size={15}>
          {it.name} · {price} Coins
        </T>
        <T size={12}>{effect}</T>
        <T x size={11} style={{ marginTop: 2 }}>
          {stockLabel}
        </T>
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
  const { landscape } = useLayout();
  const { profile, rank, settings, equipItem, buyItem, buyAndEquipItem, startGame } = useApp();
  const params = useLocalSearchParams<{ solo?: string; table?: string }>();
  const solo = params.solo === '1';
  // Solo table: three random opponents drawn before items, shown here so
  // you know who sat down. Reshuffle redraws; Start seats exactly these.
  const [table, setTable] = React.useState<[string, string, string]>(() => {
    const ids = (params.table ?? '').split(',').filter(Boolean);
    return ids.length === 3 && new Set(ids).size === 3
      ? (ids as [string, string, string])
      : pickSoloTable(Math.random);
  });
  const partner = partnerById(profile.owned.includes(profile.picked) ? profile.picked : 'milo');
  const first = partnerFirstName(partner.id);
  const equipped = itemById(profile.equip[partner.id]);
  const level = effectiveDifficulty(settings.difficulty, rank);
  const owned = ITEMS.filter((it) => !it.once && profile.items[it.id]);
  const inShed = ITEMS.filter((it) => !it.once && !profile.items[it.id]);
  // Sunglasses and the Shadow Cloak only work where lying exists: hide
  // them below Hard instead of labelling the cards.
  const lyingLevel = level === 'hard' || level === 'expert';
  const oneUse = ITEMS.filter((it) => it.once && (lyingLevel || (it.id !== 'shades' && it.id !== 'cloak')));
  const stockOf = (it: ItemDef): number => (it.id === 'shades' ? profile.shades : it.id === 'cloak' ? profile.cloak : it.id === 'clover' ? profile.clover : profile.mirror);
  const buyOneUse = (it: ItemDef) => {
    if (buyItem(it.id)) {
      setToast(`${it.name} is yours. Use it during the game.`);
    } else {
      setShortItem(it);
    }
  };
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

  // The partner (or the solo table) and what the item does, then the
  // item lists. Landscape phones put them side by side.
  const partnerBlock = (
    <>
      {solo ? (
        <View style={{ gap: 8 }} testID="solo-table-summary">
          <T x size={15}>Your table</T>
          <T size={13}>
            {table.map((id) => castById(id).name).join('  ·  ')}
          </T>
          <T size={12}>Everyone for themselves. Partner items and chemistry do not apply. One-use items still work.</T>
          <BtnS label="New table" sub="Draw three different opponents" onPress={() => setTable(pickSoloTable(Math.random))} testID="solo-reshuffle" />
        </View>
      ) : null}
      {/* The partner, wearing the item, and what it does to their stats. */}
      {!solo ? (
      <>
      {landscape ? (
        // Landscape: the side column is narrow, so the stats get its full
        // width under the portrait instead of squeezing beside it.
        <>
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <Frame stem={partner.portrait} size={72} item={equipped?.id ?? null} label={`${partner.name} portrait`} />
            <T x size={16} style={{ flex: 1 }}>
              {partner.name}
            </T>
          </View>
          <StatBars stats={stats} base={partner.stats} large />
        </>
      ) : (
        <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
          <Frame stem={partner.portrait} size={112} item={equipped?.id ?? null} label={`${partner.name} portrait`} />
          <View style={{ flex: 1 }}>
            <T x size={16}>
              {partner.name}
            </T>
            <StatBars stats={stats} base={partner.stats} large />
          </View>
        </View>
      )}
      <T size={12} accessibilityLiveRegion="polite">
        {equipped
          ? `${equipped.name}: ${boostLabel(equipped)} — shown as ◆ and ▲. Stats top out at 5.`
          : `No item — ${first} plays from their own dots.`}
      </T>
      </>
      ) : null}
    </>
  );
  const itemsBlock = (
    <>
      {!solo ? (
      <>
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
      </>
      ) : null}
      <T px size={12} accessibilityRole="header" style={{ marginTop: 10 }}>
        ONE-USE ITEMS
      </T>
      <T size={12}>Stock up here, use them during the game. Each one works once, then it is gone.</T>
      <View style={{ gap: 8 }}>
        {oneUse.map((it) => (
          <OneUseRow key={it.id} it={it} price={itemPrice(it, profile.partnerStats)} stock={stockOf(it)} onBuy={() => buyOneUse(it)} />
        ))}
      </View>
      {/* Spare height pools above the Shed button, next to the footer. */}
      <View style={{ flex: 1 }} />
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
      <BtnS label="Get more items in the Shed" onPress={() => router.push('/shed')} testID="open-shed" style={{ marginTop: 4 }} />
    </>
  );

  return (
    <Screen
      header={<Header title="PICK ITEMS" subtitle={solo ? 'Solo table: everyone for themselves' : `for ${partner.name}`} onBack={() => goBack(solo ? '/' : '/pick')} right={<CoinsPill />} />}
      scroll={!landscape}
      contentStyle={landscape ? undefined : { paddingTop: 2, gap: 10, flexGrow: 1 }}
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
              startGame(partner.id, { solo, soloOpponents: solo ? table : undefined });
              router.push('/game');
            }}
            testID="start-game"
          />
        </>
      }
      overlay={
        <>
          <Toast text={toast} bottom={150} />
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
              startGame(partner.id, { solo, soloOpponents: solo ? table : undefined });
              router.push('/game');
            }}
          />
        </>
      }
    >
      {landscape ? (
        <View style={{ flex: 1, flexDirection: 'row', gap: 18, paddingHorizontal: 16 }}>
          <ScrollView style={{ width: '42%', flexGrow: 0 }} contentContainerStyle={{ gap: 10, paddingVertical: 10 }}>
            {partnerBlock}
          </ScrollView>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 10, paddingVertical: 10 }} testID="items-list">
            {itemsBlock}
          </ScrollView>
        </View>
      ) : (
        <>
          {partnerBlock}
          {itemsBlock}
        </>
      )}
    </Screen>
  );
}
