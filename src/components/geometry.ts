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
 * Card face geometry (inner coordinates, inside the 3px border), matched
 * to Mikayla's reference hand: rank top-left, a MEDIUM suit directly
 * under it (24–28px, about 1.5–2× the rank glyph's ink height), and a
 * big suit at bottom-right that stays FULLY VISIBLE on every card of an
 * overlapped hand. The hand passes each card its visible strip (pitch to
 * the next card, row pitch to the card below); the big suit anchors to
 * the visible strip's right/bottom edges and sizes to the strip, so it
 * never hides behind a neighbour and never collides with the index suit.
 */
export const CARD_BORDER = 3;
export const CARD_INDEX = { left: 4, top: 1, width: 34, rankLineHeight: 18, gap: 0 };
export const BIG_SUIT_INSET = 3;
/** Clear space kept between the index suit's box and the big suit's box. */
export const SUIT_CLEARANCE = 2;

export interface CardFace {
  indexSuit: number;
  bigSuit: number;
  /** Index suit bottom edge (inner coords). */
  indexBottom: number;
  /** Big suit top-left (inner coords). */
  bigLeft: number;
  bigTop: number;
  /** Visible inner width/height the face was fitted to. */
  visW: number;
  visH: number;
}

/**
 * Fit a card face to its visible box. `visibleW`/`visibleH` are OUTER
 * visible sizes (pitch to the covering neighbour, or the full card size
 * when nothing covers it). `stripW` is the hand pitch used to size the
 * big suit, so the last card of a row (fully visible, wider) keeps the
 * same big-suit size as its overlapped neighbours.
 */
export const cardFace = (cardW: number, cardH: number, visibleW: number = cardW, visibleH: number = cardH, stripW: number = visibleW): CardFace => {
  const innerW = cardW - 2 * CARD_BORDER;
  const innerH = cardH - 2 * CARD_BORDER;
  const visW = Math.max(24, Math.min(innerW, visibleW - CARD_BORDER));
  const visH = Math.max(24, Math.min(innerH, visibleH - CARD_BORDER));
  const stripInnerW = Math.max(24, Math.min(visW, stripW - CARD_BORDER));
  // Medium index suit: 24px baseline, 28px on big cards, capped so its
  // right edge keeps padding from the strip's right edge.
  let indexSuit = Math.min(28, Math.max(24, Math.round(cardW * 0.32)));
  indexSuit = Math.min(indexSuit, Math.max(18, 2 * (visW - 2 - CARD_INDEX.left) - CARD_INDEX.width));
  // Big suit: larger than the index suit, sized to the strip and card.
  let bigSuit = Math.min(40, Math.max(indexSuit + 3, Math.round(stripInnerW * 0.62), Math.round(cardH * 0.3)));
  bigSuit = Math.min(bigSuit, stripInnerW - 6);
  // Vertical fit: index (top + rank + gap + suit) + clearance + big suit
  // + inset must fit the visible height. Shrink both, keeping the big
  // suit larger, when a short card (table 52×74, narrow shrink) demands.
  const indexTop = CARD_INDEX.top + CARD_INDEX.rankLineHeight + CARD_INDEX.gap;
  const maxSum = visH - BIG_SUIT_INSET - SUIT_CLEARANCE - indexTop;
  if (indexSuit + bigSuit > maxSum) {
    indexSuit = Math.max(16, Math.floor((maxSum - 3) / 2));
    bigSuit = maxSum - indexSuit;
  }
  const indexBottom = indexTop + indexSuit;
  return {
    indexSuit,
    bigSuit,
    indexBottom,
    bigLeft: visW - BIG_SUIT_INSET - bigSuit,
    bigTop: visH - BIG_SUIT_INSET - bigSuit,
    visW,
    visH,
  };
};

/** Inner height a face needs so both suits show with clearance. */
export const faceVisibleHeight = (cardW: number, cardH: number, stripW: number): number => {
  const f = cardFace(cardW, cardH, stripW, cardH, stripW);
  return f.indexBottom + SUIT_CLEARANCE + f.bigSuit + BIG_SUIT_INSET;
};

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
  const rows = n > cols ? 2 : 1;
  // Two-row hands: the row pitch must leave the first row's whole card
  // face visible (rank + medium suit + big suit), so the row below never
  // covers a big suit. The face needs faceVisibleHeight of inner height;
  // the outer row pitch adds the top border back.
  const stripW = step > 0 ? step : cw;
  const rowH = rows > 1 ? Math.max(Math.round(ch * 0.66), faceVisibleHeight(cw, ch, stripW) + CARD_BORDER) : Math.round(ch * 0.66);
  const pos = (i: number) => ({ left: x0 + (i % Math.max(cols, 1)) * step, top: 6 + Math.floor(i / Math.max(cols, 1)) * rowH });
  return {
    big: !!opts.large,
    cw,
    ch,
    step,
    rowH,
    height: 6 + (rows - 1) * rowH + ch + 14,
    pos,
    /** Outer visible box of card i: pitch to the covering neighbour on
     *  the right / below, or the full card where nothing covers it. */
    visible: (i: number) => {
      const colI = i % Math.max(cols, 1);
      const hasRight = colI < cols - 1 && i + 1 < n;
      const hasBelow = i + cols < n;
      return { w: hasRight ? step : cw, h: hasBelow ? rowH : ch, stripW };
    },
  };
};
