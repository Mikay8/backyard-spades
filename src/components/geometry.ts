// Pure layout geometry for the game table — no React Native imports, so
// the numbers can be unit-tested directly. Table.tsx, SpeechBubble.tsx,
// and ui.tsx render from these.

/**
 * Press Start 2P is drawn on an 8px grid: at non-multiple sizes the
 * rasterizer resamples glyphs and strokes merge — "10" reads as "0", Q
 * loses its tail, headings smear. Snap every pixel-font size to the grid:
 * below 12 → 8, 12–19 → 16, then the nearest multiple of 8.
 */
export const snapPx = (size: number): number => {
  if (size < 12) return 8;
  if (size < 20) return 16;
  return Math.max(24, Math.round(size / 8) * 8);
};

/**
 * Card slots on the 390×252 scene (cards are 52×74). Slots sit low on the
 * checker so speech bubbles (top-anchored) never cover a played card's
 * rank corner: bubble bottoms stay above y≈81 and rank glyphs start at
 * y≥83.
 */
export const SLOT_POS: Record<number, { left: number; top: number }> = {
  0: { left: 169, top: 162 },
  1: { left: 100, top: 120 },
  2: { left: 169, top: 80 },
  3: { left: 238, top: 120 },
};

/**
 * Worst-case speech-bubble rectangles in scene coordinates (name line +
 * up to three text lines + padding + border).
 */
export const BUBBLE_RECT: Record<'partner' | 'left' | 'right', { x: number; y: number; w: number; maxH: number }> = {
  partner: { x: 95, y: 2, w: 200, maxH: 66 },
  left: { x: 92, y: 2, w: 168, maxH: 79 },
  right: { x: 130, y: 2, w: 168, maxH: 79 },
};

/**
 * Card index geometry (inner coordinates, inside the 3px border). The
 * rank renders at 16px on the pixel grid; the index suit under it is a
 * small pip at rank scale — never a second big suit. The 34px column
 * (left 4 + width 34) keeps the whole index inside the 40px minimum
 * hand strip, so an overlapped card still reads as rank + small suit
 * with clear padding from both borders.
 */
export const CARD_INDEX = { left: 4, top: 4, width: 34, rankLineHeight: 18, gap: 1, suit: 14 };

/** Bottom of the index (rank + pip) in inner card coordinates. */
export const CARD_INDEX_BOTTOM = CARD_INDEX.top + CARD_INDEX.rankLineHeight + CARD_INDEX.gap + CARD_INDEX.suit;

/** The card's main pip, bottom-right, inset from the inner border edge.
 *  Sized so its ink clears the index pip's ink by a visible gap even on
 *  the 52×74 table card, where the two suits otherwise read as merged. */
export const BIG_SUIT_INSET = 6;
export const bigSuitSize = (cardW: number): number => Math.round(cardW * 0.44);

/** Where each card of a hand sits. Card size follows the screen: phones
 *  58px (72 large), wide screens 96px (120 large) so large-card mode is
 *  genuinely bigger on a tablet. One row whenever every card keeps at
 *  least a 40px visible strip (its rank corner stays readable); otherwise
 *  two overlapping rows. Tap pitch stays ≥40px, ≥44px on wide screens. */
export const handLayout = (n: number, col: number, opts: { large?: boolean; singleRow?: boolean; wide?: boolean }) => {
  const avail = col - 32;
  const baseCw = opts.wide ? (opts.large ? 120 : 96) : opts.large ? 72 : 58;
  const MIN_PITCH = 40;
  const oneRow = n <= 4 || avail >= baseCw + (n - 1) * MIN_PITCH;
  const cols = oneRow ? n : Math.ceil(n / 2);
  const maxStep = opts.wide ? Math.round(baseCw * 0.85) : 52;
  let cw = baseCw;
  let step = cols > 1 ? Math.min(maxStep, Math.floor((avail - cw) / (cols - 1))) : 0;
  if (cols > 1 && step < MIN_PITCH) {
    // Very narrow column: shrink the cards a touch rather than squeeze
    // the rank strip below readability.
    cw = Math.max(48, avail - (cols - 1) * MIN_PITCH);
    step = Math.min(maxStep, Math.floor((avail - cw) / (cols - 1)));
  }
  const ch = Math.round(cw * 1.44);
  const rowW = cw + (cols - 1) * step;
  const x0 = Math.round((col - rowW) / 2);
  const rowH = Math.round(ch * 0.66);
  const rows = n > cols ? 2 : 1;
  return {
    big: !!opts.large,
    cw,
    ch,
    step,
    height: 6 + (rows - 1) * rowH + ch + 14,
    pos: (i: number) => ({ left: x0 + (i % Math.max(cols, 1)) * step, top: 6 + Math.floor(i / Math.max(cols, 1)) * rowH }),
  };
};
