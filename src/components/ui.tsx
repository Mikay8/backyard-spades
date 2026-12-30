// Shared UI kit — "Family Card Night — 16-bit Pixel Art" design.
// Ink outlines with hard drop shadows, cream/paper surfaces, wood-framed
// pixel portraits, Press Start 2P display type over Nunito body copy.
// Pixel-art images render from base64 data URIs (src/assets).
import { router } from 'expo-router';
import { Asset } from 'expo-asset';
import React, { useEffect, useState } from 'react';
import {
  Animated,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ImageStyle,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { Modal } from './Modal';
import { Pressable } from './Pressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IMAGES } from '../assets/images';
import { PORTRAITS } from '../assets/portraits';
import { ITEM_ART, ITEM_BOX, ITEM_WORN } from '../assets/items';
import { itemRect, placeItem } from '../constants/itemPlacement';
import { COLORS, CVM, FONT, PHONE_W } from '../constants/theme';
import { coinsDisplay } from '../constants/devmode';
import { STAT_LABELS, STAT_ORDER, type PartnerDef, type Stats } from '../constants/partners';
import { isRed, rankLabel, SUIT_NAME, type Card } from '../engine/cards';
import { useApp } from '../state/store';
import { ColumnWidthProvider, useLayout } from './Scaled';
import { CARD_INDEX, cardFace, snapPx } from './geometry';

const PIX = { imageRendering: 'pixelated' } as unknown as ImageStyle;

/** Palette that respects colour-vision mode. */
export const usePalette = () => {
  const { settings } = useApp();
  return settings.colourVision
    ? { ...COLORS, tomato: CVM.tomato, accent: CVM.tomato, ok: CVM.ok, bad: CVM.bad, cvm: true }
    : { ...COLORS, cvm: false };
};

// ───────────────────────────── Text

/** App-wide text size boost (sizes in code are the design's; this scales them up). */
export const TEXT_SCALE = 1.12;

// Pixel-font sizes snap to the 8px grid (see geometry.ts snapPx) so glyphs
// never resample into merged strokes.
export { snapPx } from './geometry';

export const T: React.FC<
  TextProps & {
    px?: boolean;
    size?: number;
    x?: boolean;
    color?: string;
    center?: boolean;
    /** Keep the exact size (text inside cards and other fixed-size boxes). */
    fixed?: boolean;
    style?: StyleProp<TextStyle>;
  }
> = ({ px, size, x, color, center, fixed, style, children, ...rest }) => {
  const base = size ?? (px ? 12 : 14);
  // Pixel text always lands on the 8px grid (fixed or scaled); body text
  // keeps the design scale.
  const fs = px ? snapPx(base) : fixed ? base : Math.round(base * TEXT_SCALE);
  return (
    <Text
      {...rest}
      style={[
        {
          fontFamily: px ? FONT.px : x ? FONT.bodyX : FONT.body,
          fontSize: fs,
          lineHeight: Math.round(fs * (px ? 1.5 : 1.35)),
          color: color ?? COLORS.ink,
          textAlign: center ? 'center' : undefined,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
};

// ───────────────────────────── Layout

/** Screen shell: cream ground, a centred column — phone width on phones,
 *  wider on tablets / desktop (`play` screens wider still; see Scaled.tsx). */
/** Widest content column a landscape phone gives a screen with a footer:
 *  wider than the reading column, short of stretching rows across the
 *  whole phone. */
const LANDSCAPE_CONTENT_W = 720;

/** The content column width a Screen will give its children, for screens
 *  that size things before rendering Screen (Pick's carousel cards). */
export const useScreenColumnW = (hasFooter: boolean) => {
  const insets = useSafeAreaInsets();
  const { readW, landscape, width } = useLayout();
  if (!landscape) return readW;
  const avail = width - insets.left - insets.right;
  return Math.min(avail, hasFooter ? LANDSCAPE_CONTENT_W : readW);
};

/** Footer children with fragments opened up, so the landscape bar can
 *  split the notes from the action button. */
const flatChildren = (n: React.ReactNode): React.ReactNode[] =>
  React.Children.toArray(n).flatMap((c) =>
    React.isValidElement<{ children?: React.ReactNode }>(c) && c.type === React.Fragment ? flatChildren(c.props.children) : [c],
  );

/**
 * Landscape footer: one slim bar instead of a stack. The notes (difficulty,
 * house rules, warnings) sit on the left and the action button (from the
 * first BtnP on, or the last child) on the right, so the content above
 * keeps the height.
 */
const LandscapeFooter: React.FC<{ children: React.ReactNode; insetBottom: number }> = ({ children, insetBottom }) => {
  const items = flatChildren(children);
  const btn = items.findIndex((c) => React.isValidElement(c) && c.type === BtnP);
  const split = btn >= 0 ? btn : items.length - 1;
  const notes = items.slice(0, split);
  const actions = items.slice(split);
  return (
    <View
      style={{
        borderTopWidth: 4,
        borderColor: COLORS.ink,
        backgroundColor: COLORS.paper,
        boxShadow: '0 -3px 0 rgba(29,42,68,0.12)',
        paddingHorizontal: 16,
        paddingTop: 8,
        paddingBottom: 8 + Math.min(insetBottom, 12),
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
      }}
    >
      <View style={{ flex: 1, gap: 4 }}>{notes}</View>
      <ColumnWidthProvider value={320}>
        <View style={{ width: 320, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {actions.map((a, i) => (
            <View key={i} style={i === 0 ? { flex: 1 } : undefined}>
              {a}
            </View>
          ))}
        </View>
      </ColumnWidthProvider>
    </View>
  );
};

export const Screen: React.FC<{
  children: React.ReactNode;
  header?: React.ReactNode;
  footer?: React.ReactNode;
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  overlay?: React.ReactNode;
  /** Game / tutorial: the wide play column (bigger table, one-row hand). */
  play?: boolean;
  /** Landscape phones: the screen lays out its own columns across the full
   *  width (Home), instead of one reading column. */
  fill?: boolean;
}> = ({ children, header, footer, scroll = true, contentStyle, overlay, play, fill }) => {
  const insets = useSafeAreaInsets();
  const { readW, playW, landscape, width } = useLayout();
  const headerEl = header ? (
    <View
      style={{
        backgroundColor: COLORS.cream,
        borderBottomWidth: 3,
        borderColor: COLORS.ink,
        boxShadow: '0 3px 0 rgba(29,42,68,0.12)',
        zIndex: 2,
      }}
    >
      {header}
    </View>
  ) : null;
  // Landscape phone (reading screens): the full width between the notch
  // insets. A footer (NEXT, START GAME…) moves to a column on the right,
  // so the content keeps the whole height instead of a thin strip
  // between header and footer.
  if (landscape && !play) {
    const avail = width - insets.left - insets.right;
    const colW = fill ? avail : Math.min(avail, footer ? LANDSCAPE_CONTENT_W : readW);
    const body = scroll ? (
      <ScrollView style={{ flex: 1 }} contentContainerStyle={[{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 24 + insets.bottom }, contentStyle]}>
        {children}
      </ScrollView>
    ) : (
      <View style={[{ flex: 1 }, contentStyle]}>{children}</View>
    );
    return (
      <View style={{ flex: 1, backgroundColor: COLORS.cream, paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }}>
        <View style={{ width: footer || fill ? avail : colW, alignSelf: 'center', zIndex: 3 }}>{headerEl}</View>
        <ColumnWidthProvider value={colW}>
          <View style={{ flex: 1, width: colW, alignSelf: 'center' }}>{body}</View>
        </ColumnWidthProvider>
        {footer ? <LandscapeFooter insetBottom={insets.bottom}>{footer}</LandscapeFooter> : null}
        {overlay}
      </View>
    );
  }
  const colW = play ? playW : readW;
  return (
    <ColumnWidthProvider value={colW}>
    <View style={{ flex: 1, backgroundColor: COLORS.cream }}>
      <View
        style={{
          flex: 1,
          width: '100%',
          maxWidth: colW,
          alignSelf: 'center',
          paddingTop: insets.top,
        }}
      >
        {headerEl}
        {scroll ? (
          <ScrollView style={{ flex: 1 }} contentContainerStyle={[{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 32 }, contentStyle]}>
            {children}
          </ScrollView>
        ) : (
          <View style={[{ flex: 1 }, contentStyle]}>{children}</View>
        )}
        {footer ? (
          <View
            style={{
              borderTopWidth: 4,
              borderColor: COLORS.ink,
              backgroundColor: COLORS.paper,
              boxShadow: '0 -3px 0 rgba(29,42,68,0.12)',
              paddingHorizontal: 16,
              paddingTop: 12,
              paddingBottom: 16 + insets.bottom,
              gap: 10,
            }}
          >
            {footer}
          </View>
        ) : null}
        {overlay}
      </View>
    </View>
    </ColumnWidthProvider>
  );
};

/** Top bar: back/close icon button, pixel title, optional subtitle + right slot. */
export const Header: React.FC<{
  title: string;
  subtitle?: string;
  onBack?: () => void;
  icon?: 'back' | 'close';
  right?: React.ReactNode;
  titleSize?: number;
  iconRight?: boolean;
  /** Short screens: tighter vertical padding so content keeps the height. */
  compact?: boolean;
}> = ({ title, subtitle, onBack, icon = 'back', right, titleSize = 14, iconRight, compact }) => (
  <View style={{ paddingHorizontal: 16, paddingTop: compact ? 8 : 16, paddingBottom: compact ? 4 : 8, flexDirection: 'row', gap: 10, alignItems: 'center' }}>
    {onBack && !iconRight ? <IconBtn icon={icon} onPress={onBack} label={icon === 'close' ? 'Close' : 'Back'} /> : null}
    <View style={{ flex: 1 }}>
      <T px size={titleSize} accessibilityRole="header">
        {title}
      </T>
      {subtitle ? <T size={13}>{subtitle}</T> : null}
    </View>
    {right}
    {onBack && iconRight ? <IconBtn icon={icon} onPress={onBack} label={icon === 'close' ? 'Close' : 'Back'} /> : null}
  </View>
);

// ───────────────────────────── Buttons

const usePress = () => {
  const { settings } = useApp();
  return settings.reducedMotion ? 0 : 1;
};

export const BtnP: React.FC<{
  label: string;
  onPress: () => void;
  disabled?: boolean;
  size?: number;
  pulse?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}> = ({ label, onPress, disabled, size = 14, pulse, testID, style }) => {
  const pal = usePalette();
  const motion = usePress();
  const [y] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!pulse || !motion) return undefined;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(y, { toValue: -4, duration: 550, useNativeDriver: false }),
        Animated.timing(y, { toValue: 0, duration: 550, useNativeDriver: false }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, motion, y]);
  return (
    <Animated.View style={[{ transform: [{ translateY: y }] }, style]}>
      <Pressable
        testID={testID}
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: !!disabled }}
        style={({ pressed }) => ({
          backgroundColor: disabled ? COLORS.disabled : pal.tomato,
          borderWidth: 4,
          borderColor: disabled ? COLORS.disabledLine : COLORS.ink,
          boxShadow: `0 ${pressed && motion ? 2 : 6}px 0 ${disabled ? COLORS.disabledLine : COLORS.ink}`,
          transform: [{ translateY: pressed && motion ? 4 : 0 }],
          minHeight: 56,
          paddingVertical: 14,
          paddingHorizontal: 10,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 6,
        })}
      >
        <T px size={size} color={disabled ? COLORS.disabledInk : '#fff'} center>
          {label}
        </T>
      </Pressable>
    </Animated.View>
  );
};

export const BtnS: React.FC<{
  label?: string;
  sub?: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
  size?: number;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}> = ({ label, sub, onPress, disabled, danger, size = 15, testID, style, children }) => {
  const pal = usePalette();
  const motion = usePress();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [
        {
          backgroundColor: COLORS.paper,
          borderWidth: 4,
          borderColor: danger ? pal.bad : COLORS.ink,
          boxShadow: `0 ${pressed && motion ? 1 : 4}px 0 ${disabled ? COLORS.disabledLine : COLORS.ink}`,
          transform: [{ translateY: pressed && motion ? 3 : 0 }],
          minHeight: 48,
          paddingVertical: 10,
          paddingHorizontal: 12,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: disabled ? 0.55 : 1,
          marginBottom: 4,
        },
        style,
      ]}
    >
      {children ?? (
        <>
          <T x size={size} center color={danger ? pal.bad : COLORS.ink}>
            {label}
          </T>
          {sub ? (
            <T size={12} center>
              {sub}
            </T>
          ) : null}
        </>
      )}
    </Pressable>
  );
};

export const LinkBtn: React.FC<{ label: string; onPress: () => void }> = ({ label, onPress }) => (
  <Pressable onPress={onPress} accessibilityRole="link" style={{ paddingVertical: 10, paddingHorizontal: 6, minHeight: 44, justifyContent: 'center' }}>
    <T x size={14} style={{ textDecorationLine: 'underline' }}>
      {label}
    </T>
  </Pressable>
);

/** 44×44 outlined icon button with hand-drawn (View-built) glyphs. */
/** Pixel-style cog: eight square teeth around a ring. */
const GearGlyph: React.FC = () => (
  <View style={{ width: 24, height: 24, alignItems: 'center', justifyContent: 'center' }}>
    {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
      <View key={a} style={{ position: 'absolute', width: 24, height: 24, alignItems: 'center', transform: [{ rotate: `${a}deg` }] }}>
        <View style={{ width: 6, height: 6, backgroundColor: COLORS.ink }} />
      </View>
    ))}
    <View style={{ width: 17, height: 17, borderRadius: 9, backgroundColor: COLORS.ink, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: COLORS.paper }} />
    </View>
  </View>
);

export const IconBtn: React.FC<{ icon: 'back' | 'close' | 'pause' | 'gear'; onPress: () => void; label: string }> = ({
  icon,
  onPress,
  label,
}) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="button"
    accessibilityLabel={label}
    style={{
      width: 44,
      height: 44,
      borderWidth: 3,
      borderColor: COLORS.ink,
      backgroundColor: COLORS.paper,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
    }}
  >
    {icon === 'gear' ? (
      <GearGlyph />
    ) : icon === 'back' ? (
      <View
        style={{
          width: 13,
          height: 13,
          borderLeftWidth: 3,
          borderBottomWidth: 3,
          borderColor: COLORS.ink,
          transform: [{ translateX: 3 }, { rotate: '45deg' }],
        }}
      />
    ) : icon === 'close' ? (
      <View style={{ width: 18, height: 18 }}>
        {[45, -45].map((r) => (
          <View
            key={r}
            style={{ position: 'absolute', left: -1, top: 7.5, width: 20, height: 3, backgroundColor: COLORS.ink, transform: [{ rotate: `${r}deg` }] }}
          />
        ))}
      </View>
    ) : (
      <View style={{ flexDirection: 'row', gap: 4 }}>
        <View style={{ width: 4, height: 14, backgroundColor: COLORS.ink }} />
        <View style={{ width: 4, height: 14, backgroundColor: COLORS.ink }} />
      </View>
    )}
  </Pressable>
);

// ───────────────────────────── Pixel images

export const Pix: React.FC<{ uri: string | undefined; size: number; h?: number; style?: StyleProp<ImageStyle>; label?: string }> = ({
  uri,
  size,
  h,
  style,
  label,
}) => (
  <Image
    source={{ uri }}
    style={[{ width: size, height: h ?? size }, PIX, style]}
    resizeMode="stretch"
    accessibilityLabel={label}
    accessible={!!label}
  />
);

/** Faded look for locked partners. A cream wash drawn over the image —
 *  CSS filter: grayscale() makes iOS Safari drop pixel-art images entirely. */
export const LockedWash: React.FC = () => (
  <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: 'rgba(232,224,206,0.62)' }} />
);

/** An item's art (src/assets/items). */
export const ItemIcon: React.FC<{ id: string; size: number; label?: string }> = ({ id, size, label }) =>
  ITEM_ART[id] ? (
    <Image source={ITEM_ART[id]} style={{ width: size, height: size }} resizeMode="contain" accessibilityLabel={label} accessible={!!label} />
  ) : (
    <View style={{ width: size, height: size }} />
  );

/** Warm the image cache for these portrait stems, so mood switches and
 *  first paints never show the empty frame. Best effort: a failed preload
 *  must never break a screen, so every step is guarded. */
const EMPTY_MOODS: ReadonlySet<string> = new Set();
export const preloadPortraits = (stems: string[], moods: ('neutral' | 'happy' | 'wince')[] = ['neutral', 'happy', 'wince']): void => {
  try {
    for (const stem of stems) {
      for (const mood of moods) {
        const src = PORTRAITS[`${stem}-${mood}`];
        if (!src) continue;
        // Bundled assets are numeric module ids: Asset.fromModule
        // resolves them on every platform and downloadAsync fetches and
        // decodes them into the cache. URI-shaped sources prefetch.
        if (typeof src === 'number') {
          Asset.fromModule(src)
            .downloadAsync()
            .catch(() => {});
        } else if (typeof src === 'object' && 'uri' in src && typeof src.uri === 'string') {
          Image.prefetch(src.uri).catch(() => {});
        }
      }
    }
  } catch {
    // Preloading is an optimisation only; Avatar holds the last loaded
    // mood until the next one decodes, so switches never flash.
  }
};

/** Portrait (src/assets/portraits) with an optional item drawn on top.
 *  All three moods stay mounted (only the active one visible), and the
 *  shown mood only switches once that portrait has loaded: until then
 *  the last loaded mood stays up, so a switch never flashes the empty
 *  frame on a slow connection. */
export const Avatar: React.FC<{
  stem: string;
  size: number;
  mood?: 'happy' | 'neutral' | 'wince';
  item?: string | null;
  grey?: boolean;
  label?: string;
}> = ({ stem, size, mood = 'neutral', item, grey, label }) => {
  const artFor = (m: 'happy' | 'neutral' | 'wince') => PORTRAITS[`${stem}-${m}`] ?? PORTRAITS[`${stem}-neutral`] ?? PORTRAITS['mary-neutral'];
  const place = item && ITEM_ART[item] ? itemRect(placeItem(stem, item), ITEM_BOX[item]) : null;
  // Which of this stem's moods have decoded. Derived during render (no
  // effects): the shown mood is the requested one once it has loaded,
  // otherwise the neutral resting face, otherwise the requested mood
  // (first paint, before anything has decoded).
  const [loadedState, setLoadedState] = useState<{ stem: string; moods: ReadonlySet<string> }>({ stem, moods: new Set() });
  const loaded = loadedState.stem === stem ? loadedState.moods : EMPTY_MOODS;
  const shown = loaded.has(mood) ? mood : loaded.has('neutral') ? 'neutral' : mood;
  const markLoaded = (m: string) =>
    setLoadedState((prev) => {
      const base = prev.stem === stem ? prev.moods : EMPTY_MOODS;
      return base.has(m) ? prev : { stem, moods: new Set(base).add(m) };
    });
  return (
    // overflow hidden: a hat brim or held item stays inside the portrait.
    <View style={{ width: size, height: size, overflow: 'hidden' }}>
      {(['neutral', 'happy', 'wince'] as const).map((m) => (
        <Image
          key={m}
          source={artFor(m)}
          onLoad={() => markLoaded(m)}
          style={{ position: 'absolute', left: 0, top: 0, width: size, height: size, opacity: m === shown ? 1 : 0 }}
          resizeMode="cover"
          accessibilityLabel={m === shown ? label : undefined}
          accessible={m === shown && !!label}
        />
      ))}
      {item && place ? (
        <Image
          source={ITEM_WORN[item] ?? ITEM_ART[item]}
          resizeMode="contain"
          style={{
            position: 'absolute',
            left: place.left * size,
            top: place.top * size,
            width: place.size * size,
            height: place.size * size,
          }}
        />
      ) : null}
      {grey ? <LockedWash /> : null}
    </View>
  );
};

/** Wood picture frame (4px wood + 3px ink ring) around a portrait. */
export const Frame: React.FC<{
  stem?: string;
  size: number;
  mood?: 'happy' | 'neutral' | 'wince';
  item?: string | null;
  grey?: boolean;
  label?: string;
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}> = ({ stem, size, mood, item, grey, label, children, style }) => (
  <View
    style={[
      {
        width: size,
        height: size,
        margin: 7,
        backgroundColor: COLORS.wood,
        boxShadow: `0 0 0 4px ${COLORS.woodDark}, 0 0 0 7px ${COLORS.ink}`,
        alignItems: 'center',
        justifyContent: 'center',
      },
      style,
    ]}
  >
    {stem ? <Avatar stem={stem} size={size} mood={mood} item={item} grey={grey} label={label} /> : children}
  </View>
);

export const Coin: React.FC<{ size?: number }> = ({ size = 18 }) => <Pix uri={IMAGES.coin} size={size} />;

/** Coins as the player sees them: ∞ in the dev build, the real count
 *  elsewhere (see coinsDisplay in devmode). */
export const coinsText = (coins: number): string => coinsDisplay(coins);

/** One small square in a TileRow. */
export interface Tile {
  key: string;
  /** Draws the tile's picture at the given size. */
  art: (size: number) => React.ReactNode;
  /** Faded, for something you don't have yet. */
  dim?: boolean;
  /** Small caption under the tile ("R3", "40", "×2"). */
  caption?: string;
  label: string;
  onPress: () => void;
}

/** A titled row of small square tiles, as in "Your crew" on Home. On wide
 *  screens the tiles grow and spread across the full column width. */
export const TileRow: React.FC<{ title: string; tiles: Tile[]; size?: number }> = ({ title, tiles, size }) => {
  const { wide } = useLayout();
  const tileSize = size ?? (wide ? 52 : 36);
  return (
    <View>
      <T x size={13} style={{ marginBottom: 6 }}>
        {title}
      </T>
      <View style={{ flexDirection: 'row', gap: wide ? 6 : 4, flexWrap: 'wrap', justifyContent: wide ? 'space-between' : 'flex-start' }}>
        {tiles.map((t) => (
          <Pressable key={t.key} onPress={t.onPress} accessibilityRole="button" accessibilityLabel={t.label} style={{ width: tileSize, alignItems: 'center', minHeight: 44 }}>
            <View style={{ width: tileSize, height: tileSize }}>
              {t.art(tileSize)}
              {t.dim ? <LockedWash /> : null}
            </View>
            {t.caption ? (
              <T x size={10}>
                {t.caption}
              </T>
            ) : null}
          </Pressable>
        ))}
      </View>
    </View>
  );
};

/** Coin balance for a screen header; tap it to buy more Coins. */
export const CoinsPill: React.FC = () => {
  const { profile } = useApp();
  return (
    <Pressable
      onPress={() => router.push('/coins')}
      accessibilityRole="button"
      accessibilityLabel={`${coinsText(profile.coins)} Coins, buy more Coins`}
      testID="coins-pill"
      style={{ flexDirection: 'row', gap: 6, alignItems: 'center', backgroundColor: COLORS.paper, borderWidth: 3, borderColor: COLORS.ink, borderRadius: 8, paddingHorizontal: 10, minHeight: 44 }}
    >
      <Coin />
      <T x size={13}>
        {coinsText(profile.coins)}
      </T>
      <T x size={15} aria-hidden>
        +
      </T>
    </Pressable>
  );
};

/** Dev-build marker. Platform-split (DevBadge.tsx / DevBadge.native.tsx)
 *  so the native bundle carries no dev text at all. */
export { DevBadge } from './DevBadge';

export const SuitImg: React.FC<{ suit: Card['suit']; size?: number }> = ({ suit, size = 16 }) => (
  <Pix uri={IMAGES[`s-${suit}`]} size={size} label={SUIT_NAME[suit]} />
);


// ───────────────────────────── Bits

export const Bar: React.FC<{ pct: number; kind?: 'xp' | 'trust' | 'them'; height?: number; label?: string; style?: StyleProp<ViewStyle> }> = ({
  pct,
  kind = 'xp',
  height = 12,
  label,
  style,
}) => {
  const pal = usePalette();
  const fill = kind === 'xp' ? COLORS.ink : kind === 'trust' ? pal.ok : pal.tomato;
  return (
    <View
      accessibilityLabel={label}
      style={[{ height, borderWidth: 3, borderColor: COLORS.ink, backgroundColor: COLORS.paper, borderRadius: 6, overflow: 'hidden' }, style]}
    >
      <View style={{ height: '100%', width: `${Math.max(0, Math.min(100, pct))}%`, backgroundColor: fill }} />
    </View>
  );
};

/** Chemistry hearts: five pixel hearts (the cards' own heart suit art),
 *  filled by chemistry points (20 each). Unfilled hearts fade back but
 *  stay readable against the cream. */
export const Hearts: React.FC<{ chemistry: number; size?: number }> = ({ chemistry, size = 15 }) => {
  const filled = Math.max(0, Math.min(5, Math.round(chemistry / 20)));
  return (
    <View
      style={{ flexDirection: 'row', gap: 3, alignItems: 'center' }}
      accessibilityLabel={`Chemistry ${chemistry} of 100`}
    >
      {[0, 1, 2, 3, 4].map((i) => (
        <Pix
          key={i}
          uri={IMAGES['s-H']}
          size={size + 2}
          style={{ opacity: i < filled ? 1 : 0.35 }}
        />
      ))}
    </View>
  );
};

export const Pill: React.FC<{ label: string; open?: boolean; style?: StyleProp<ViewStyle> }> = ({ label, open, style }) => (
  <View
    style={[
      {
        paddingVertical: 3,
        paddingHorizontal: 10,
        borderWidth: 3,
        borderColor: COLORS.ink,
        backgroundColor: open ? COLORS.sun : COLORS.paper,
        borderRadius: 20,
        alignSelf: 'flex-start',
      },
      style,
    ]}
  >
    <T x fixed size={12} numberOfLines={1}>
      {label}
    </T>
  </View>
);

/** A partner's playing level as a colour chip: green Normal, sun Hard,
 *  tomato Expert. The word carries the meaning; colour just makes it pop. */
export const PlayingLevelChip: React.FC<{ level: string }> = ({ level }) => {
  const bg = level === 'Expert' ? COLORS.tomato : level === 'Hard' ? COLORS.sun : '#bfe3cd';
  return (
    <View
      accessibilityLabel={`Playing level: ${level}`}
      style={{
        paddingVertical: 2,
        paddingHorizontal: 9,
        borderWidth: 2.5,
        borderColor: COLORS.ink,
        backgroundColor: bg,
        borderRadius: 20,
        alignSelf: 'flex-start',
      }}
    >
      <T px fixed size={10} color={level === 'Expert' ? COLORS.paper : COLORS.ink}>
        {level.toUpperCase()}
      </T>
    </View>
  );
};

/** Yellow callout box. */
export const Note: React.FC<{ children: React.ReactNode; style?: StyleProp<ViewStyle> }> = ({ children, style }) => (
  <View style={[{ backgroundColor: COLORS.note, borderWidth: 3, borderColor: COLORS.ink, borderRadius: 6, paddingVertical: 8, paddingHorizontal: 10 }, style]}>
    {typeof children === 'string' ? (
      <T x size={13}>
        {children}
      </T>
    ) : (
      children
    )}
  </View>
);

/** Paper panel with ink outline. */
export const Panel: React.FC<{ children: React.ReactNode; style?: StyleProp<ViewStyle>; picked?: boolean; grey?: boolean }> = ({
  children,
  style,
  picked,
  grey,
}) => {
  const pal = usePalette();
  return (
    <View
      style={[
        {
          backgroundColor: COLORS.paper,
          borderWidth: 4,
          borderColor: COLORS.ink,
          borderRadius: 8,
          overflow: 'hidden',
          boxShadow: picked ? `0 0 0 4px ${pal.tomato}` : undefined,
        },
        grey ? { opacity: 0.75 } : null,
        style,
      ]}
    >
      {children}
    </View>
  );
};

/** Row divider used in lists. */
export const Divider: React.FC<{ style?: StyleProp<ViewStyle> }> = ({ style }) => (
  <View style={[{ height: 2, backgroundColor: COLORS.line }, style]} />
);

/** ●●●◆○ stat dots; ◆ = boost from an item. */
export const statDots = (base: number, val: number): string => {
  let s = '';
  for (let k = 0; k < 5; k++) s += k < base ? '●' : k < val ? '◆' : '○';
  return s;
};

/** Promise/won dots, e.g. ●●○ (won 2 of 3). */
export const promiseDots = (promised: number | null, won: number): string => {
  const n = Math.max(promised ?? 0, won);
  let s = '';
  for (let i = 0; i < n; i++) s += i < won ? '●' : '○';
  return s;
};

export const Toggle: React.FC<{ label: string; sub?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }> = ({
  label,
  sub,
  value,
  onChange,
  disabled,
}) => {
  const pal = usePalette();
  return (
    <Pressable
      onPress={() => !disabled && onChange(!value)}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled: !!disabled }}
      accessibilityLabel={label}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 2, borderColor: COLORS.line, minHeight: 52, opacity: disabled ? 0.5 : 1 }}
    >
      <View style={{ flex: 1 }}>
        <T x size={15}>
          {label}
        </T>
        {sub ? <T size={12}>{sub}</T> : null}
      </View>
      <View
        style={{
          width: 56,
          height: 32,
          borderWidth: 3,
          borderColor: COLORS.ink,
          borderRadius: 18,
          backgroundColor: value ? pal.ok : COLORS.toggleOff,
          justifyContent: 'center',
          alignItems: value ? 'flex-start' : 'flex-end',
          paddingHorizontal: 7,
        }}
      >
        <T x size={11} color={value ? '#fff' : COLORS.ink}>
          {value ? 'On' : 'Off'}
        </T>
      </View>
    </Pressable>
  );
};

/** Bottom sheet over a dimmed scrim, kept to the reading column width. */
export const Sheet: React.FC<{
  visible: boolean;
  onClose?: () => void;
  children: React.ReactNode;
  scrim?: boolean;
  style?: StyleProp<ViewStyle>;
}> = ({ visible, onClose, children, scrim = true, style }) => {
  const insets = useSafeAreaInsets();
  const { readW } = useLayout();
  return (
    <Modal transparent visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: scrim ? COLORS.scrim : 'transparent', alignItems: 'center', justifyContent: 'flex-end' }}>
        {onClose ? <Pressable sound={false} style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" /> : null}
        <View
          style={[
            {
              width: '100%',
              maxWidth: readW,
              maxHeight: '88%',
              backgroundColor: COLORS.paper,
              borderWidth: 4,
              borderBottomWidth: 0,
              borderColor: COLORS.ink,
              borderTopLeftRadius: 18,
              borderTopRightRadius: 18,
              boxShadow: '0 -6px 0 rgba(29,42,68,0.18)',
            },
            style,
          ]}
        >
          <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 20 + insets.bottom, gap: 12 }}>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
};

export const Toast: React.FC<{ text: string | null; bottom?: number }> = ({ text, bottom = 96 }) =>
  text ? (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom, alignItems: 'center', zIndex: 50 }}>
      <View style={{ backgroundColor: COLORS.ink, paddingVertical: 10, paddingHorizontal: 16, borderRadius: 20 }}>
        <T x size={14} color="#fff">
          {text}
        </T>
      </View>
    </View>
  ) : null;

// ───────────────────────────── Cards

const CARD_SIZES = {
  sm: { w: 52, h: 74 },
  md: { w: 58, h: 84 },
  lg: { w: 72, h: 104 },
};

/** Pixel playing card, matched to Mikayla's reference hand: rank
 *  top-left, a medium suit directly under it, and a big suit at
 *  bottom-right. The rank always renders at 16px on the pixel grid:
 *  two-digit ranks ("10") get a wide index box with no letter-spacing
 *  squeeze, so 10/Q/8/9 stay distinct at every card size. In an
 *  overlapped hand the caller passes the card's visible strip
 *  (visibleWidth/visibleHeight/stripWidth from handLayout): the big
 *  suit anchors inside that strip, sized to it, so it stays fully
 *  visible on every card and never collides with the index suit
 *  (geometry in cardFace, geometry.ts). */
export const PixelCard: React.FC<{
  card: Card;
  size?: 'sm' | 'md' | 'lg';
  /** Explicit pixel size (the hand layout sizes cards to the screen). */
  dims?: { w: number; h: number };
  /** Outer visible width when a neighbour overlaps this card. */
  visibleWidth?: number;
  /** Outer visible height when the row below overlaps this card. */
  visibleHeight?: number;
  /** Hand pitch used to size the big suit (uniform across the row). */
  stripWidth?: number;
  onPress?: () => void;
  dim?: boolean;
  win?: boolean;
  fade?: boolean;
  raised?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}> = ({ card, size = 'md', dims, visibleWidth, visibleHeight, stripWidth, onPress, dim, win, fade, raised, disabled, style }) => {
  const pal = usePalette();
  const { w, h } = dims ?? CARD_SIZES[size];
  const face = cardFace(w, h, visibleWidth ?? w, visibleHeight ?? h, stripWidth ?? visibleWidth ?? w);
  const label = `${rankLabel(card.rank) === 'A' ? 'Ace' : rankLabel(card.rank) === 'K' ? 'King' : rankLabel(card.rank) === 'Q' ? 'Queen' : rankLabel(card.rank) === 'J' ? 'Jack' : card.rank} of ${SUIT_NAME[card.suit]}`;
  const body = (
    <View
      style={[
        {
          width: w,
          height: h,
          backgroundColor: COLORS.paper,
          borderWidth: 3,
          borderColor: COLORS.ink,
          borderRadius: 5,
          overflow: 'hidden',
          opacity: dim ? 0.4 : fade ? 0.45 : 1,
          // Winner: yellow ring with a dark outline so it reads on any
          // background. Lifted, not scaled: iOS scales a view's existing
          // bitmap, so scale > 1 made the winning card's text look soft.
          boxShadow: win
            ? `0 0 0 4px ${COLORS.sun}, 0 0 0 7px ${COLORS.ink}, 0 9px 0 4px ${COLORS.ink}`
            : `0 3px 0 ${COLORS.ink}`,
          borderStyle: win && pal.cvm ? 'dashed' : 'solid',
          transform: [{ translateY: raised ? -10 : win ? -6 : 0 }],
        },
        style,
      ]}
    >
      <View
        style={{
          position: 'absolute',
          left: CARD_INDEX.left,
          top: CARD_INDEX.top,
          width: CARD_INDEX.width,
          alignItems: 'center',
          gap: CARD_INDEX.gap,
        }}
      >
        <T px fixed size={16} color={isRed(card) ? COLORS.cardRed : COLORS.ink} style={{ lineHeight: CARD_INDEX.rankLineHeight }}>
          {rankLabel(card.rank)}
        </T>
        <SuitImg suit={card.suit} size={face.indexSuit} />
      </View>
      <View style={{ position: 'absolute', left: face.bigLeft, top: face.bigTop }}>
        <SuitImg suit={card.suit} size={face.bigSuit} />
      </View>
    </View>
  );
  if (!onPress) return <View accessibilityLabel={label}>{body}</View>;
  // Cards have their own sound when played, so no button click.
  return (
    <Pressable sound={false} onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}>
      {body}
    </Pressable>
  );
};

/** Little example card used in How to Play / peeks. */
export const MiniCard: React.FC<{ card: Card; win?: boolean; tiny?: boolean }> = ({ card, win, tiny }) => (
  <View
    style={{
      width: tiny ? 25 : 38,
      height: tiny ? 36 : 54,
      backgroundColor: COLORS.paper,
      borderWidth: tiny ? 2 : 3,
      borderColor: COLORS.ink,
      borderRadius: 5,
      boxShadow: win ? `0 0 0 4px ${COLORS.sun}, 0 3px 0 4px ${COLORS.ink}` : `0 ${tiny ? 2 : 3}px 0 ${COLORS.ink}`,
      alignItems: 'center',
      justifyContent: 'center',
      gap: tiny ? 1 : 3,
    }}
    accessibilityLabel={`${rankLabel(card.rank)} of ${SUIT_NAME[card.suit]}`}
  >
    <T px fixed size={tiny ? 8 : 16} color={isRed(card) ? COLORS.cardRed : COLORS.ink}>
      {rankLabel(card.rank)}
    </T>
    <SuitImg suit={card.suit} size={tiny ? 12 : 20} />
  </View>
);

/** Face-down card back: red/cream stripes. Shown fanned in threes. */
export const CardBacks: React.FC<{ count?: number }> = ({ count = 3 }) => (
  <View style={{ flexDirection: 'row', paddingLeft: 8 }}>
    {Array.from({ length: count }).map((_, i) => (
      <View
        key={i}
        style={{
          width: 16,
          height: 22,
          marginLeft: -8,
          borderWidth: 2,
          borderColor: COLORS.ink,
          borderRadius: 2,
          backgroundColor: '#fff4e2',
          overflow: 'hidden',
        }}
      >
        {[0, 1].map((r) => (
          <View key={r} style={{ height: 4, marginTop: r === 0 ? 0 : 4, backgroundColor: '#d9483b' }} />
        ))}
      </View>
    ))}
  </View>
);

// ───────────────────────────── Legacy kit (tutorial + older call sites)

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.cream },
  inner: { width: '100%', maxWidth: PHONE_W, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 16, paddingBottom: 32 },
  title: { fontFamily: FONT.px, fontSize: 16, lineHeight: 24, color: COLORS.ink },
  subtitle: { fontFamily: FONT.body, fontSize: 14, color: COLORS.ink, marginTop: 4 },
  sectionTitle: { fontFamily: FONT.px, fontSize: 16, lineHeight: 24, color: COLORS.ink, marginTop: 20, marginBottom: 8 },
  body: { fontFamily: FONT.body, fontSize: 14, lineHeight: 20, color: COLORS.ink },
  card: { backgroundColor: COLORS.paper, borderRadius: 10, borderWidth: 4, borderColor: COLORS.ink, padding: 12 },
  small: { fontFamily: FONT.body, fontSize: 12, lineHeight: 16, color: COLORS.ink },
  pill: { backgroundColor: COLORS.paper, borderRadius: 20, borderWidth: 3, borderColor: COLORS.ink, paddingHorizontal: 10, paddingVertical: 3 },
  pillText: { fontFamily: FONT.bodyX, color: COLORS.ink, fontSize: 12 },
});

export const Btn: React.FC<{ label: string; onPress: () => void; primary?: boolean; disabled?: boolean; testID?: string }> = ({
  label,
  onPress,
  primary,
  disabled,
  testID,
}) => (
  <View style={{ marginTop: 12 }}>
    {primary ? (
      <BtnP label={label.length > 18 ? label : label.toUpperCase()} size={label.length > 18 ? 12 : 13} onPress={onPress} disabled={disabled} testID={testID} />
    ) : (
      <BtnS label={label} onPress={onPress} disabled={disabled} testID={testID} />
    )}
  </View>
);

export const ToggleRow = Toggle;

export const Portrait: React.FC<{ stem: string; mood?: 'happy' | 'neutral' | 'wince'; size?: number; grey?: boolean; item?: string | null }> = ({
  stem,
  mood = 'neutral',
  size = 48,
  grey,
  item,
}) => <Avatar stem={stem} mood={mood} size={size} grey={grey} item={item} />;

/** App wordmark: the pixel spade beside the two-line pixel name. */
export const Wordmark: React.FC<{ size?: number }> = ({ size = 36 }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
    <Pix uri={IMAGES['s-S']} size={size} />
    <T px size={Math.round(size * 0.45)} accessibilityRole="header">
      {'BACKYARD\nSPADES'}
    </T>
  </View>
);

export const StatBars: React.FC<{ stats: Stats; base?: Stats; large?: boolean }> = ({ stats, base, large }) => (
  <View style={{ marginTop: 6 }}>
    {STAT_ORDER.map((key) => {
      const b = base ? base[key] : stats[key];
      return (
        <View key={key} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <T size={large ? 13 : 11} style={{ flex: 1 }}>
            {STAT_LABELS[key]}
            {stats[key] > b ? ' ▲' : ''}
          </T>
          <T size={large ? 16 : 12} style={{ letterSpacing: 2 }} accessibilityLabel={`${stats[key]} of 5`}>
            {statDots(b, stats[key])}
          </T>
        </View>
      );
    })}
  </View>
);

export const PromiseDots: React.FC<{ promised: number; won: number; label?: string }> = ({ promised, won, label }) => (
  <View>
    {label ? (
      <T x size={12}>
        {label}
      </T>
    ) : null}
    <T x size={13}>
      Promised {promised} • Won {won}
    </T>
    <T size={14} style={{ letterSpacing: 2 }}>
      {promiseDots(promised, won)}
    </T>
  </View>
);

export const PlayingCard: React.FC<{
  card: Card;
  onPress?: () => void;
  disabled?: boolean;
  highlighted?: boolean;
  large?: boolean;
  dimmed?: boolean;
}> = ({ card, onPress, disabled, highlighted, large, dimmed }) => (
  <View style={{ margin: 3 }}>
    <PixelCard card={card} size={large ? 'lg' : 'sm'} onPress={onPress} disabled={disabled} win={highlighted} dim={dimmed} />
  </View>
);

export const CardBack: React.FC<{ small?: boolean }> = () => <CardBacks count={3} />;

export const PartnerBlurb: React.FC<{ partner: PartnerDef }> = ({ partner }) => (
  <View>
    <T size={13}>{partner.goodWith}</T>
    <T size={13} style={{ marginTop: 4 }}>
      {partner.watchOut}
    </T>
  </View>
);

/**
 * Shows the first of `options` that fits on one line in the space it has,
 * so a long label can step down to a shorter wording instead of being cut
 * off with "…". Every option is measured once, off screen and hidden from
 * screen readers; the last option is used when none fits. In a row,
 * give it flex: 1 so it takes the space left over. An option can be a
 * function of `measuring`, to stretch only when it is the one shown.
 */
export const FitOne: React.FC<{ options: (React.ReactNode | ((measuring: boolean) => React.ReactNode))[]; style?: StyleProp<ViewStyle> }> = ({ options, style }) => {
  const [avail, setAvail] = useState(0);
  const [widths, setWidths] = useState<number[]>([]);
  const measured = avail > 0 && options.every((_, i) => widths[i] != null);
  const fit = measured ? widths.findIndex((w) => w <= avail + 0.5) : 0;
  const pick = fit < 0 ? options.length - 1 : fit;
  const draw = (i: number, measuring: boolean) => {
    const o = options[i];
    return typeof o === 'function' ? o(measuring) : o;
  };
  return (
    <View style={[{ minWidth: 0, flexDirection: 'row', alignItems: 'center', overflow: 'hidden' }, style]} onLayout={(e) => setAvail(e.nativeEvent.layout.width)}>
      {draw(pick, false)}
      <View
        pointerEvents="none"
        aria-hidden
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ position: 'absolute', left: 0, top: 0, width: 4000, opacity: 0 }}
      >
        {options.map((_, i) => (
          <View
            key={i}
            style={{ flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center' }}
            onLayout={(e) => {
              const w = e.nativeEvent.layout.width;
              setWidths((p) => (p[i] === w ? p : Object.assign([...p], { [i]: w })));
            }}
          >
            {draw(i, true)}
          </View>
        ))}
      </View>
    </View>
  );
};
