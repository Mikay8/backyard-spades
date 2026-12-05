// Coin Shop — buy Coin packs through the App Store / Google Play
// (RevenueCat; see src/services/purchases.ts). In dev builds without store
// keys the shop runs as a preview that grants Coins with no payment; on
// the production web it explains that the shop opens in the phone app.
import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Pressable } from '../components/Pressable';
import { goBack } from '../navigation';
import { BtnP, BtnS, Coin, Header, Note, Panel, Screen, Sheet, T, Toast, coinsText, usePalette } from '../components/ui';
import { COLORS } from '../constants/theme';
import { COIN_PACKS, formatUsd, packCoins, type CoinPack } from '../constants/shop';
import { earnCoinRows, type EarnRow } from '../constants/earnCoins';
import { surveyCompleted } from '../constants/survey';
import { shareRewardDay } from '../services/shareResult';
import { getPurchases } from '../services/purchases';
import { useApp } from '../state/store';

/** Completed-row colours: muted but legible (muted ink on warm paper,
 *  AA contrast without leaning on opacity). */
const DONE_BG = '#f3ecdc';
const MUTED_TEXT = '#556070';

const DoneCheck: React.FC = () => {
  const pal = usePalette();
  return (
    <View
      style={{
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: pal.ok,
        borderWidth: 3,
        borderColor: COLORS.ink,
        alignItems: 'center',
        justifyContent: 'center',
      }}
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <T x size={14} color="#fff" aria-hidden>
        ✓
      </T>
    </View>
  );
};

const EarnRowView: React.FC<{ row: EarnRow; onPress?: () => void }> = ({ row, onPress }) => {
  const body = (
    <Panel
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        padding: 12,
        ...(row.done ? { backgroundColor: DONE_BG } : null),
      }}
    >
      {row.done ? <DoneCheck /> : <Coin size={30} />}
      {/* Label and reward split the row by flex share with minWidth 0,
          so the pixel-font reward wraps inside its own column instead
          of squeezing the label to one letter per line (RN Text does
          not shrink by default, so an unbounded reward takes its full
          intrinsic width first). */}
      <View style={{ flex: 1.15, minWidth: 0 }}>
        <T x size={15} color={row.done ? MUTED_TEXT : undefined}>
          {row.title}
        </T>
        {row.note ? (
          <T size={12} color={MUTED_TEXT} style={{ marginTop: 2 }}>
            {row.note}
          </T>
        ) : null}
      </View>
      <View style={{ flex: 1, minWidth: 0, alignItems: 'flex-end' }}>
        <T px size={10} color={row.done ? MUTED_TEXT : undefined} style={{ textAlign: 'right' }}>
          {row.reward}
        </T>
      </View>
    </Panel>
  );
  if (!onPress) return body;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${row.title}, ${row.reward}${row.done ? ', done' : ''}`}
      testID={`earn-${row.id}`}
    >
      {body}
    </Pressable>
  );
};

const CoinStack: React.FC<{ n: number }> = ({ n }) => (
  <View style={{ width: 56, height: 44, alignItems: 'center', justifyContent: 'flex-end' }}>
    {Array.from({ length: n }).map((_, i) => (
      <View key={i} style={{ position: 'absolute', bottom: i * 6, left: 12 + (i % 2) * 6 }}>
        <Coin size={26} />
      </View>
    ))}
  </View>
);

export default function CoinShop() {
  const { profile, addCoins, surveyState, result, lastResult } = useApp();
  const pal = usePalette();
  const purchases = getPurchases();
  const mode = purchases.mode();
  const [pending, setPending] = useState<CoinPack | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const addCoinsRef = useRef(addCoins);
  useEffect(() => {
    addCoinsRef.current = addCoins;
  }, [addCoins]);
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    let live = true;
    void (async () => {
      const recovered = await purchases.recoverGrants((n) => addCoinsRef.current(n));
      if (live && recovered > 0) setToast(`+${recovered} Coins from your last purchase`);
      const loaded = await purchases.loadPrices();
      if (live) setPrices(loaded);
    })();
    return () => {
      live = false;
    };
    // purchases is a singleton; run once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const priceLabel = (pack: CoinPack) => prices[pack.productId] ?? formatUsd(pack.usd);

  const buy = async (pack: CoinPack) => {
    if (busy) return;
    setBusy(true);
    const result = await purchases.buy(pack, addCoins);
    setBusy(false);
    if (result.status === 'purchased') {
      setToast(`+${result.coins} Coins`);
      setPending(null);
    } else if (result.status === 'cancelled') {
      setPending(null);
    } else if (result.status === 'unavailable') {
      setToast('The Coin Shop opens in the phone app.');
      setPending(null);
    } else {
      setToast(result.message);
    }
  };

  return (
    <Screen
      header={
        <Header
          title="COIN SHOP"
          onBack={() => goBack()}
          right={
            <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
              <Coin />
              <T x size={13}>
                {coinsText(profile.coins)} Coins
              </T>
            </View>
          }
        />
      }
      contentStyle={{ paddingTop: 6, gap: 12 }}
      overlay={
        <>
          <Sheet visible={!!pending} onClose={() => setPending(null)}>
            {pending ? (
              <>
                <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                  <CoinStack n={pending.stack} />
                  <View style={{ flex: 1 }}>
                    <T x size={18}>
                      {pending.name}: {packCoins(pending)} Coins
                    </T>
                    <T size={14}>{priceLabel(pending)}</T>
                  </View>
                </View>
                {mode === 'store' ? (
                  <Note>Payment is handled by the App Store or Google Play. Your Coins are added as soon as the purchase goes through.</Note>
                ) : mode === 'preview' ? (
                  <Note>Preview only — no real payment is taken. Your Coins are added straight away.</Note>
                ) : (
                  <Note>The Coin Shop opens in the phone app, where payment is handled by the App Store or Google Play.</Note>
                )}
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <BtnS label="Cancel" onPress={() => setPending(null)} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <BtnP
                      label={busy ? 'BUYING…' : 'BUY'}
                      size={12}
                      testID="confirm-coin-pack"
                      disabled={busy || mode === 'unavailable'}
                      onPress={() => void buy(pending)}
                    />
                  </View>
                </View>
              </>
            ) : null}
          </Sheet>
          <Toast text={toast} />
        </>
      }
    >
      <T size={14}>Coins buy partners and Shed items. You also earn them by playing.</T>
      {COIN_PACKS.map((pack) => (
        <Pressable
          key={pack.id}
          onPress={() => setPending(pack)}
          accessibilityRole="button"
          accessibilityLabel={`${pack.name}, ${packCoins(pack)} Coins for ${priceLabel(pack)}`}
        >
          <Panel style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }} picked={pack.tag === 'Best value'}>
            <CoinStack n={pack.stack} />
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <T x size={16}>
                  {pack.name}
                </T>
                {pack.tag ? (
                  <View style={{ backgroundColor: COLORS.sun, borderWidth: 2, borderColor: COLORS.ink, borderRadius: 10, paddingHorizontal: 6 }}>
                    <T x fixed size={11}>
                      {pack.tag}
                    </T>
                  </View>
                ) : null}
              </View>
              <T px size={12} style={{ marginTop: 2 }}>
                {pack.coins} Coins
              </T>
              {pack.bonus > 0 ? (
                <T x size={12} color={pal.ok}>
                  +{pack.bonus} bonus
                </T>
              ) : null}
            </View>
            <View
              style={{
                backgroundColor: pal.tomato,
                borderWidth: 3,
                borderColor: COLORS.ink,
                borderRadius: 6,
                paddingVertical: 8,
                paddingHorizontal: 10,
                boxShadow: `0 3px 0 ${COLORS.ink}`,
              }}
            >
              <T px fixed size={11} color="#fff">
                {priceLabel(pack)}
              </T>
            </View>
          </Panel>
        </Pressable>
      ))}
      <T x size={16} style={{ marginTop: 6 }}>
        Ways to earn Coins
      </T>
      {earnCoinRows({
        surveyCompleted: surveyCompleted(surveyState),
        lastShareRewardDate: profile.lastShareRewardDate ?? null,
        today: shareRewardDay(new Date()),
      }).map((row) => (
        <EarnRowView
          key={row.id}
          row={row}
          onPress={
            row.action === 'survey'
              ? () => router.push('/survey')
              : row.action === 'share' && !row.done
                ? () => router.push(result ?? lastResult ? '/result' : '/')
                : undefined
          }
        />
      ))}
      <T size={12} center style={{ opacity: 0.85 }}>
        {mode === 'preview'
          ? 'Prices are a preview. Coins never turn back into money, and you can’t win money in Backyard Spades.'
          : 'Coins never turn back into money, and you can’t win money in Backyard Spades.'}
      </T>
    </Screen>
  );
}
