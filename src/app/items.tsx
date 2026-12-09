// Pick Items — the step between Pick Your Partner and the game. Put one of
// your items on the partner you picked (or none), see how it changes their
// stats, then START GAME. Coins sit top right; more items are in the Shed.
import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { goBack } from '../navigation';
import { BtnP, BtnS, CoinsPill, Frame, Header, ItemIcon, Screen, StatBars, T, usePalette } from '../components/ui';
import { COLORS } from '../constants/theme';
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

export default function PickItems() {
  const { profile, rank, settings, equipItem, startGame } = useApp();
  const partner = partnerById(profile.owned.includes(profile.picked) ? profile.picked : 'milo');
  const first = partnerFirstName(partner.id);
  const equipped = itemById(profile.equip[partner.id]);
  const level = effectiveDifficulty(settings.difficulty, rank);
  const owned = ITEMS.filter((it) => !it.once && profile.items[it.id]);
  const inShed = ITEMS.filter((it) => !it.once && !profile.items[it.id]);
  // Tapping a Shed item previews it on the portrait without equipping it.
  const [previewId, setPreviewId] = React.useState<string | null>(null);
  const preview = itemById(previewId);
  const shown = preview ?? equipped;
  const stats = effectiveStats(partner, shown);

  const wear = (it: ItemDef | null) => {
    setPreviewId(null);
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
    >
      {/* The partner, wearing the item, and what it does to their stats. */}
      <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
        <Frame stem={partner.portrait} size={112} item={shown?.id ?? null} label={`${partner.name} portrait`} />
        <View style={{ flex: 1 }}>
          <T x size={16}>
            {partner.name}
          </T>
          <StatBars stats={stats} base={partner.stats} large />
        </View>
      </View>
      <T size={12} accessibilityLiveRegion="polite">
        {preview
          ? `Preview: ${preview.name} — ${boostLabel(preview)}. It is in the Shed for ${itemPrice(preview, profile.partnerStats)} Coins.`
          : equipped
            ? `${equipped.name}: ${boostLabel(equipped)} — shown as ◆ and ▲. Stats top out at 5.`
            : `No item — ${first} plays from their own dots.`}
      </T>

      <T px size={12} accessibilityRole="header" style={{ marginTop: 6 }}>
        YOUR ITEMS
      </T>
      <View style={{ gap: 8 }} accessibilityRole="radiogroup">
        <ItemOption selected={!equipped && !preview} onPress={() => wear(null)} title="No item" sub={`${first} plays as they are.`} />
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
          <T size={12}>Tap one to preview it on {first}.</T>
          <View style={{ gap: 8 }} accessibilityRole="radiogroup">
            {inShed.map((it) => {
              const price = itemPrice(it, profile.partnerStats);
              const sig = Object.keys(SIGNATURE_ITEM).find((k) => SIGNATURE_ITEM[k] === it.id);
              return (
                <ItemOption
                  key={it.id}
                  selected={previewId === it.id}
                  onPress={() => setPreviewId(previewId === it.id ? null : it.id)}
                  icon={it.id}
                  title={`${it.name} · ${price} Coins`}
                  sub={boostLabel(it)}
                  note={sig ? `${partnerFirstName(sig)}’s signature item.` : undefined}
                />
              );
            })}
          </View>
        </>
      ) : null}
      {/* Spare height pools above the Shed button, next to the footer. */}
      <View style={{ flex: 1 }} />
      <BtnS
        label={preview ? `Get the ${preview.name} in the Shed` : 'Get more items in the Shed'}
        onPress={() => router.push('/shed')}
        testID="open-shed"
        style={{ marginTop: 4 }}
      />
    </Screen>
  );
}
