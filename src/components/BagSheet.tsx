// Your Bag: the one-use items live behind one Bag button instead of a
// row of buttons on the table. The sheet lists each item with its
// stock, what it does, and one action button; items that cannot be
// used right now say why. Active items (shades, cloak) read "On this
// deal" so the state is visible without leaving the sheet.
import React from 'react';
import { View } from 'react-native';
import { Pressable } from './Pressable';
import { COLORS } from '../constants/theme';
import { IconBtn, ItemIcon, Sheet, T, usePalette } from './ui';

export const BagGlyph: React.FC<{ size?: number; color?: string }> = ({ size = 18, color = COLORS.ink }) => (
  <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'flex-end' }}>
    <View
      style={{
        position: 'absolute',
        top: 0,
        width: size * 0.5,
        height: size * 0.42,
        borderWidth: 2.5,
        borderBottomWidth: 0,
        borderColor: color,
        borderTopLeftRadius: size * 0.25,
        borderTopRightRadius: size * 0.25,
      }}
    />
    <View
      style={{
        width: size * 0.94,
        height: size * 0.72,
        borderWidth: 2.5,
        borderColor: color,
        borderRadius: 3,
        backgroundColor: 'transparent',
      }}
    />
  </View>
);

/** The Bag button beside your info: badge counts items usable right now. */
export const BagButton: React.FC<{ usable: number; onPress: () => void }> = ({ usable, onPress }) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="button"
    accessibilityLabel={usable > 0 ? `Open your bag. ${usable} one-use ${usable === 1 ? 'item' : 'items'} ready.` : 'Open your bag of one-use items.'}
    testID="bag-button"
    style={{
      height: 40,
      paddingHorizontal: 10,
      borderRadius: 10,
      borderWidth: 3,
      borderColor: COLORS.ink,
      backgroundColor: COLORS.paper,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      boxShadow: `0 3px 0 ${COLORS.ink}`,
    }}
  >
    <BagGlyph size={18} />
    <T x size={13}>
      Bag
    </T>
    {usable > 0 ? (
      <View
        style={{
          position: 'absolute',
          top: -9,
          right: -9,
          minWidth: 22,
          height: 22,
          borderRadius: 11,
          borderWidth: 2,
          borderColor: COLORS.ink,
          backgroundColor: COLORS.sun,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 4,
        }}
      >
        <T x size={11}>{usable}</T>
      </View>
    ) : null}
  </Pressable>
);

export type BagRow = {
  id: string;
  name: string;
  effect: string;
  count: number;
  state: 'usable' | 'on' | 'blocked';
  /** Why a blocked item cannot be used right now. */
  reason?: string;
  actionLabel: string;
  onUse?: () => void;
  testID?: string;
};

const BagRowView: React.FC<{ row: BagRow }> = ({ row }) => {
  const pal = usePalette();
  const on = row.state === 'on';
  const usable = row.state === 'usable';
  const dim = row.state === 'blocked';
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        borderWidth: 3,
        borderColor: COLORS.ink,
        borderRadius: 12,
        backgroundColor: on ? '#3B3355' : COLORS.paper,
        padding: 10,
      }}
    >
      <View style={{ opacity: dim ? 0.5 : 1 }}>
        <View
          style={{
            width: 52,
            height: 52,
            borderWidth: 3,
            borderColor: COLORS.ink,
            borderRadius: 8,
            backgroundColor: '#E9D9B8',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <ItemIcon id={row.id} size={38} />
        </View>
        {row.count > 0 ? (
          <View
            style={{
              position: 'absolute',
              top: -8,
              right: -8,
              minWidth: 22,
              height: 22,
              borderRadius: 11,
              borderWidth: 2,
              borderColor: COLORS.ink,
              backgroundColor: COLORS.sun,
              alignItems: 'center',
              justifyContent: 'center',
              paddingHorizontal: 4,
            }}
          >
            <T x size={11}>{row.count}</T>
          </View>
        ) : null}
      </View>
      <View style={{ flex: 1, gap: 1, opacity: dim ? 0.55 : 1 }}>
        <T x size={14} style={on ? { color: COLORS.paper } : undefined}>
          {row.name}
        </T>
        <T size={12} style={on ? { color: COLORS.paper } : undefined}>
          {row.effect}
        </T>
        {row.reason ? (
          <T x size={11} style={on ? { color: COLORS.paper } : undefined}>
            {row.reason}
          </T>
        ) : null}
      </View>
      <Pressable
        onPress={usable ? row.onUse : undefined}
        disabled={!usable}
        accessibilityRole="button"
        accessibilityLabel={usable ? `${row.actionLabel}: ${row.name}` : `${row.name}: ${on ? 'on this deal' : (row.reason ?? 'not available')}`}
        testID={row.testID}
        style={{
          minWidth: 86,
          minHeight: 44,
          paddingHorizontal: 10,
          borderRadius: 10,
          borderWidth: 3,
          borderColor: COLORS.ink,
          backgroundColor: on ? COLORS.sun : usable ? pal.tomato : '#E8E0CC',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: usable ? `0 3px 0 ${COLORS.ink}` : undefined,
        }}
      >
        <T x size={12} center style={usable ? { color: '#fff' } : dim ? { color: '#8A8272' } : undefined}>
          {row.actionLabel}
        </T>
      </Pressable>
    </View>
  );
};

export const BagSheet: React.FC<{
  visible: boolean;
  onClose: () => void;
  rows: BagRow[];
  /** Footer status: your lie risk this deal, in words. */
  lieLine: { text: string; dark?: boolean };
  onShed: () => void;
}> = ({ visible, onClose, rows, lieLine, onShed }) => (
  <Sheet visible={visible} onClose={onClose}>
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
      <View style={{ paddingTop: 2 }}>
        <BagGlyph size={26} />
      </View>
      <View style={{ flex: 1 }}>
        <T px size={17} accessibilityRole="header">
          YOUR BAG
        </T>
        <T size={12}>One-use items · each lasts one deal</T>
      </View>
      <IconBtn icon="close" onPress={onClose} label="Close your bag" />
    </View>
    {rows.length === 0 ? (
      <T size={13}>No one-use items yet. Win Coins and stock up in the Shed.</T>
    ) : (
      rows.map((row) => <BagRowView key={row.id} row={row} />)
    )}
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 11, height: 11, borderRadius: 6, borderWidth: 2, borderColor: COLORS.ink, backgroundColor: lieLine.dark ? '#3B3355' : '#F6C6C6' }} />
      <T x size={12} style={{ flex: 1 }}>
        {lieLine.text}
      </T>
      <Pressable onPress={onShed} accessibilityRole="button" accessibilityLabel="Get more one-use items in the Shed" testID="bag-shed-link">
        <T x size={12} style={{ textDecorationLine: 'underline' }}>
          Get more in the Shed ›
        </T>
      </Pressable>
    </View>
  </Sheet>
);
