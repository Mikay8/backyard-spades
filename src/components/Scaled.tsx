// Screen sizing. Phones get the design's phone column (PHONE_W). Tablets and
// desktop browsers ("wide") get a wider column: reading screens grow to
// READ_W, and the play screens (game, tutorial) to PLAY_W, where the table
// scales up and your hand fits on one row.
//
// Scaled renders a fixed-size design composition (e.g. the 390×252 table
// scene) scaled to fit the column width, keeping pixel positions from the design.
import React, { createContext, useContext } from 'react';
import { Platform, View, useWindowDimensions } from 'react-native';
import { PHONE_W } from '../constants/theme';

/** Narrowest window that counts as a tablet / desktop layout. */
export const WIDE_MIN_W = 700;
/** Shortest window that counts as wide (keeps landscape phones on the phone layout). */
export const WIDE_MIN_H = 600;
/** Column width for reading screens (menus, lists, sheets) on wide screens. */
export const READ_W = 600;
/** Column width for the play screens (game, tutorial) on wide screens. */
export const PLAY_W = 860;

export interface Layout {
  width: number;
  height: number;
  /** Tablet / desktop: wider columns, bigger table, one-row hand. */
  wide: boolean;
  /** Column width for reading screens. */
  readW: number;
  /** Column width for the play screens. */
  playW: number;
  /** A phone turned sideways (wider than tall, too short for the wide
   *  layout): the play screens put the table beside a side panel, with
   *  the hand in one row along the bottom. */
  landscape: boolean;
}

export const useLayout = (): Layout => {
  const { width, height } = useWindowDimensions();
  const wide = width >= WIDE_MIN_W && height >= WIDE_MIN_H;
  const landscape = !wide && width > height;
  const margin = 48;
  return {
    width,
    height,
    wide,
    landscape,
    // Landscape phones read in a wider column too (Screen trims it to the
    // space between the notch insets).
    readW: wide || landscape ? Math.min(width - margin, READ_W) : Math.min(width, PHONE_W),
    playW: wide ? Math.min(width - margin, PLAY_W) : landscape ? width : Math.min(width, PHONE_W),
  };
};

/** The width of the column the current screen lays out in (set by Screen). */
const ColumnWidth = createContext<number | null>(null);
export const ColumnWidthProvider = ColumnWidth.Provider;

export const useColumnWidth = () => {
  const fromScreen = useContext(ColumnWidth);
  const { readW } = useLayout();
  return fromScreen ?? readW;
};

/** How tall the play screens' table may grow on wide screens: whatever the
 *  window has left after the bars, coach line, hand and your panel. */
export const wideTableMaxH = (height: number, reserved: number) => Math.max(160, height - reserved);

export const Scaled: React.FC<{ w: number; h: number; maxH?: number; children: React.ReactNode }> = ({ w, h, maxH, children }) => {
  const col = useColumnWidth();
  const { wide, landscape } = useLayout();
  // Phones never scale up: iOS/Android stretch the already-drawn picture,
  // which blurs the cards and table. Browsers redraw sharply, so web may
  // grow — a little on phones, up to the wide column on tablets / desktop.
  // Native tablets scale too: every iPad is Retina, so the layer scale
  // lands near 1:1 device pixels, and a 390px table in an 860px column
  // would be unplayably small.
  // Landscape phones are the one phone exception: the board there is
  // composed wider (sceneW) and only needs a small push past 1 to fill
  // the height beside the side panel. 1.15 on a Retina phone still
  // lands above one device pixel per design pixel, so cards stay crisp
  // enough; portrait keeps the strict cap.
  const cap = wide ? 2.4 : landscape ? (Platform.OS === 'web' ? 1.2 : 1.15) : Platform.OS === 'web' ? 1.1 : 1;
  const s = Math.min(col / w, cap, maxH ? maxH / h : Infinity);
  return (
    <View style={{ width: w * s, height: h * s, alignSelf: 'center' }}>
      <View
        style={{
          position: 'absolute',
          width: w,
          height: h,
          left: (w * s - w) / 2,
          top: (h * s - h) / 2,
          transform: [{ scale: s }],
        }}
      >
        {children}
      </View>
    </View>
  );
};
