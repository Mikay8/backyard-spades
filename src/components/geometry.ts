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
  // Medium index suit: 24px baseline, up to 28px on big cards (the 0.36
  // factor lets phone large cards, 72px wide, reach 26 so large mode
  // reads bigger than normal, not just taller), capped so its right
  // edge keeps padding from the strip's right edge.
  let indexSuit = Math.min(28, Math.max(24, Math.round(cardW * 0.36)));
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
export const handLayout = (n: number, col: number, opts: { large?: boolean; singleRow?: boolean; wide?: boolean; roomy?: boolean }) => {
  // Phone large mode must LOOK larger, not just measure wider: with the
  // normal 32px side margins the visible strip (step) was identical in
  // both modes (52px at 430 wide, narrower in large at 390/375, and the
  // shrink floor made both modes 48px cards at 320), so the toggle
  // changed nothing the eye could see. Large phones therefore use
  // slimmer side margins and a taller card (1.62 ratio): the strip
  // widens or holds, the suits grow, and the second row runs longer.
  const phoneLarge = !!opts.large && !opts.wide;
  const avail = col - (phoneLarge ? 16 : 32);
  // Roomy: a tall phone with spare height gets bigger normal cards
  // (66px instead of 58) so the hand fills the space instead of beige.
  const roomy = !!opts.roomy && !opts.wide && !opts.large;
  const baseCw = opts.wide ? (opts.large ? 120 : 96) : opts.large ? 72 : roomy ? 66 : 58;
  // singleRow (landscape, short tutorial screens): there is no height for
  // a second row, so the strip may narrow to 36px before cards shrink.
  const MIN_PITCH = opts.singleRow ? 36 : 40;
  const oneRow = n <= 4 || !!opts.singleRow || avail >= baseCw + (n - 1) * MIN_PITCH;
  const cols = oneRow ? n : Math.ceil(n / 2);
  const maxStep = opts.wide ? Math.round(baseCw * 0.85) : phoneLarge || roomy ? 56 : 52;
  let cw = baseCw;
  let step = cols > 1 ? Math.min(maxStep, Math.floor((avail - cw) / (cols - 1))) : 0;
  if (cols > 1 && step < MIN_PITCH) {
    // Very narrow column: shrink the cards a touch rather than squeeze
    // the rank strip below readability.
    cw = Math.max(48, avail - (cols - 1) * MIN_PITCH);
    step = Math.min(maxStep, Math.floor((avail - cw) / (cols - 1)));
  }
  const ch = Math.round(cw * (phoneLarge ? 1.62 : 1.44));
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

/**
 * Play-screen height budget (game + tutorial). The column is a fixed
 * stack: top bar, partner row, table, pills, coach, your hand, and your
 * info. Everything except the table has a real rendered height; the
 * table takes what is left, and any spare splits above the table and
 * above the hand. The budget must count EVERY pixel the stack renders,
 * including the safe-area top inset and the scroll shell's top padding:
 * the old inline math skipped both, so on a real iPhone the column ran
 * ~100px taller than the screen and your info panel fell below the fold.
 *
 * Wide screens keep the pre-existing numbers exactly (iPad layout is
 * unchanged). Phones use the compact you-line above the hand instead of
 * the below-hand panel, tighter chrome on short screens, and a table
 * height derived from the window height, so the play screen fits
 * without scrolling at phone heights down to 568.
 */
export const PLAY_CHROME = {
  topBar: 74,
  topBarTiny: 58,
  partner: 100,
  partnerShort: 84,
  partnerTiny: 64,
  /** Phone game table ("Table A"): your partner as one slim bar. */
  partnerBar: 62,
  partnerBarTiny: 54,
  pills: 36,
  pillsTiny: 32,
  coach: 64,
  coachTiny: 56,
  youPanel: 86,
  youPanelShort: 64,
  youLine: 34,
  youLineTiny: 32,
  gap: 6,
  scrollTop: 10,
  scrollTopTiny: 6,
  bottomInner: 12,
  bottomInnerTiny: 8,
  /** Smallest table a phone may shrink to before the screen scrolls. */
  phoneTableMin: 84,
  tableSceneH: 252,
  tableSceneW: 390,
  /** Tallest the phone table scene may grow (scene units) when it takes
   *  the spare height ("Table A" big board). */
  tableSceneMaxH: 340,
  /** The game screen lets the board grow further on tall phones so no
   *  beige band is left over (the art crops more at the sides). */
  tableSceneMaxHRoomy: 420,
} as const;

export interface PlayBudgetInput {
  height: number;
  playW: number;
  handH: number;
  wide: boolean;
  insetsTop?: number;
  insetsBottom?: number;
  /** Rendered pills-row height (buttons and wrapping included). */
  pillsH?: number;
  /** Coach-line height; 0 when the screen has no coach bar (tutorial). */
  coachH?: number;
  /** Extra reserved height (tutorial coach-bubble float zone). */
  extra?: number;
  /** Narrow phone: the top bar uses its compact 58px form. */
  narrowTopBar?: boolean;
  /** Bottom padding under the hand block (tutorial keeps 36). */
  bottomPad?: number;
  /** Scroll-shell top padding counted in the stack. */
  scrollTopPad?: number;
  /** Wide path only: coach height inside the fixed sum (game 68). */
  wideCoachFixed?: number;
  /** Wide path only: coach height inside the table reserve (game 64). */
  wideCoachReserved?: number;
  /** Phone game table: your partner is the slim bar, not the tall row. */
  slimPartner?: boolean;
  /** Phone game table: the table grows taller (cropped art) to use spare
   *  height instead of leaving it as beige spacers. */
  tallTable?: boolean;
  /** Tallest the tall table may grow (scene units); default tableSceneMaxH. */
  maxSceneH?: number;
}

export interface PlayBudget {
  short: boolean;
  tiny: boolean;
  /** maxH to hand the table scene. */
  tableMaxH: number;
  /** Rendered table height the budget assumes. */
  tableH: number;
  /** Spare height placed above the table and again above the hand. */
  spacer: number;
  /** Scene height in scene units (252 unless tallTable grew it). */
  sceneH: number;
  /** Everything except the table and spacers. */
  chrome: number;
  /** Full column height including table and spacers. */
  total: number;
  /** True when the column fits the window without scrolling. */
  fits: boolean;
  topBarH: number;
  partnerH: number;
  pillsH: number;
  coachH: number;
  youH: number;
  bottomPad: number;
  scrollTopPad: number;
}

export const playBudget = (input: PlayBudgetInput): PlayBudget => {
  const { height, playW, handH, wide } = input;
  const insetsTop = input.insetsTop ?? 0;
  const insetsBottom = input.insetsBottom ?? 0;
  const short = height < 760;
  const tiny = height < 620;
  const partnerH = short ? PLAY_CHROME.partnerShort : PLAY_CHROME.partner;
  const youPanelH = short ? PLAY_CHROME.youPanelShort : PLAY_CHROME.youPanel;

  if (wide) {
    // The pre-existing wide math, preserved number for number.
    const reserved = PLAY_CHROME.topBar + partnerH + 36 + (input.wideCoachReserved ?? 0) + handH + youPanelH + (input.extra ?? 0);
    const tableMaxH = Math.max(160, height - reserved);
    const tableH = Math.round(Math.min(playW / PLAY_CHROME.tableSceneW, 2.4, tableMaxH / PLAY_CHROME.tableSceneH) * PLAY_CHROME.tableSceneH);
    const fixed = PLAY_CHROME.topBar + partnerH + tableH + 40 + (input.wideCoachFixed ?? 0) + handH + youPanelH + (input.bottomPad ?? PLAY_CHROME.bottomInner);
    const spacer = Math.max(0, Math.floor((height - fixed) / 2));
    const total = fixed + 2 * spacer;
    return {
      short,
      tiny,
      tableMaxH,
      tableH,
      spacer,
      sceneH: PLAY_CHROME.tableSceneH,
      chrome: fixed - tableH,
      total,
      fits: total <= height,
      topBarH: PLAY_CHROME.topBar,
      partnerH,
      pillsH: 40,
      coachH: input.wideCoachFixed ?? 0,
      youH: youPanelH,
      bottomPad: input.bottomPad ?? PLAY_CHROME.bottomInner,
      scrollTopPad: input.scrollTopPad ?? PLAY_CHROME.scrollTop,
    };
  }

  const topBarH = tiny || input.narrowTopBar ? PLAY_CHROME.topBarTiny : PLAY_CHROME.topBar;
  const phonePartnerH = input.slimPartner
    ? tiny
      ? PLAY_CHROME.partnerBarTiny
      : PLAY_CHROME.partnerBar
    : tiny
      ? PLAY_CHROME.partnerTiny
      : partnerH;
  const pillsH = input.pillsH ?? (tiny ? PLAY_CHROME.pillsTiny : PLAY_CHROME.pills);
  const coachH = input.coachH ?? (tiny ? PLAY_CHROME.coachTiny : PLAY_CHROME.coach);
  const youH = tiny ? PLAY_CHROME.youLineTiny : PLAY_CHROME.youLine;
  const scrollTopPad = input.scrollTopPad ?? (tiny ? PLAY_CHROME.scrollTopTiny : PLAY_CHROME.scrollTop);
  const bottomPad = input.bottomPad ?? Math.max(tiny ? PLAY_CHROME.bottomInnerTiny : PLAY_CHROME.bottomInner, insetsBottom + 4);
  const chrome = insetsTop + scrollTopPad + topBarH + phonePartnerH + pillsH + coachH + youH + PLAY_CHROME.gap + handH + bottomPad + (input.extra ?? 0);
  const avail = height - chrome;
  const scale = Math.min(playW / PLAY_CHROME.tableSceneW, 1.1);
  let tableH = Math.max(PLAY_CHROME.phoneTableMin, Math.round(Math.min(scale, avail / PLAY_CHROME.tableSceneH) * PLAY_CHROME.tableSceneH));
  let sceneH: number = PLAY_CHROME.tableSceneH;
  if (input.tallTable && avail > PLAY_CHROME.tableSceneH * scale) {
    // Big board: keep the scene's width scale and let it grow taller into
    // the spare height (art crops at the sides), up to tableSceneMaxH.
    sceneH = Math.min(input.maxSceneH ?? PLAY_CHROME.tableSceneMaxH, Math.floor(avail / scale));
    tableH = Math.round(sceneH * scale);
  }
  const spacer = Math.max(0, Math.floor((avail - tableH) / 2));
  const total = chrome + tableH + 2 * spacer;
  return {
    short,
    tiny,
    tableMaxH: tableH,
    tableH,
    spacer,
    sceneH,
    chrome,
    total,
    fits: total <= height,
    topBarH,
    partnerH: phonePartnerH,
    pillsH,
    coachH,
    youH,
    bottomPad,
    scrollTopPad,
  };
};

/**
 * The phone you-line's words: the same plain-language facts the wide
 * panel shows (promise, won, dots, rounds left), on one slim line.
 */
export const youLineParts = (promise: string, won: number, dots: string, roundsLeft: number) => ({
  left: `YOU · Promised ${promise} · Won ${won}`,
  leftShort: `Promised ${promise} · Won ${won}`,
  dots,
  right: `${roundsLeft} rounds left`,
  rightShort: `${roundsLeft} left`,
});

/**
 * Partner-card scroll contract (Pick carousel): the card body scrolls
 * internally when its content is taller than the card's allocated height
 * (on phones the card gets 575px at 932 tall, 487 at 844, 310 at 667,
 * while full card content runs 639–756px), and a "more below" cue shows
 * until the player reaches the bottom. The tolerance absorbs sub-pixel
 * rounding so the cue never flickers at rest.
 */
export const CARD_SCROLL_TOLERANCE = 4;
export const cardCanScroll = (contentH: number, viewportH: number): boolean =>
  contentH > viewportH + CARD_SCROLL_TOLERANCE;
export const cardScrollCue = (contentH: number, viewportH: number, scrollY: number): boolean =>
  cardCanScroll(contentH, viewportH) && scrollY < contentH - viewportH - CARD_SCROLL_TOLERANCE;

/**
 * Large-card hand on phones ("Table B"): one row that scrolls sideways,
 * cards grouped by suit with a small gap between suits. Playable cards sit
 * higher, the card you tapped lifts highest (tap it again to play), the
 * rest sit low and dim. Pure numbers so a test can pin the row.
 */
export const LARGE_HAND = {
  cw: 76,
  ch: 110,
  /** Pitch between cards of the same suit (their visible strip). */
  step: 46,
  /** Extra space between the last card of one suit and the next suit. */
  suitGap: 18,
  pad: 12,
  /** Card tops: the tapped card, other playable cards, everything else. */
  topPicked: 18,
  topLegal: 30,
  topOther: 40,
  /** Row height: lowest card top + card + shadow room. */
  rowH: 158,
  /** Suit-jump chips under the row (chips + gap). */
  chipsH: 50,
} as const;

export const largeHandRow = (suits: string[]) => {
  const xs: number[] = [];
  let x = LARGE_HAND.pad;
  suits.forEach((s, i) => {
    if (i > 0) x += LARGE_HAND.step + (s !== suits[i - 1] ? LARGE_HAND.suitGap : 0);
    xs.push(x);
  });
  const width = (xs.length ? xs[xs.length - 1] + LARGE_HAND.cw : 0) + LARGE_HAND.pad;
  /** Visible width of card i: up to the next card, or the whole card. */
  const visibleW = (i: number) => (i + 1 < xs.length ? xs[i + 1] - xs[i] : LARGE_HAND.cw);
  return { xs, width, visibleW, height: LARGE_HAND.rowH + LARGE_HAND.chipsH };
};
