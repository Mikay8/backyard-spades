// Table geometry — speech bubbles must never cover a played card's rank
// corner, and hand layouts must keep every rank readable with a usable
// tap pitch at phone and tablet widths.
import { BIG_SUIT_INSET, BUBBLE_RECT, CARD_INDEX, CARD_INDEX_BOTTOM, SLOT_POS, bigSuitSize, handLayout, snapPx } from '../geometry';

describe('speech bubbles vs card ranks', () => {
  // Full index zone of a table card (52×74): border 3 + CARD_INDEX box
  // (left 4, width 34, rank + pip down to CARD_INDEX_BOTTOM). A bubble
  // must cover neither the rank glyphs nor the pip under them.
  const rankZones = Object.values(SLOT_POS).map((s) => ({
    x: s.left,
    y: s.top + 3 + CARD_INDEX.top,
    w: 3 + CARD_INDEX.left + CARD_INDEX.width,
    h: CARD_INDEX_BOTTOM - CARD_INDEX.top,
  }));

  it('no bubble rectangle intersects any card rank zone', () => {
    for (const [name, b] of Object.entries(BUBBLE_RECT)) {
      for (const z of rankZones) {
        const overlapX = b.x < z.x + z.w && z.x < b.x + b.w;
        const overlapY = b.y < z.y + z.h && z.y < b.y + b.maxH;
        expect({ name, overlap: overlapX && overlapY }).toEqual({ name, overlap: false });
      }
    }
  });

  it('all four card slots fit inside the 390×252 scene', () => {
    for (const s of Object.values(SLOT_POS)) {
      expect(s.left).toBeGreaterThanOrEqual(0);
      expect(s.left + 52).toBeLessThanOrEqual(390);
      expect(s.top).toBeGreaterThanOrEqual(0);
      expect(s.top + 74).toBeLessThanOrEqual(252);
    }
  });
});

describe('hand layout', () => {
  const RANK_STRIP = 40; // rank box (left 4 + width 34) plus margin

  it('13 cards: one row on tablets, two readable rows on phones', () => {
    const ipad = handLayout(13, 860, { wide: true });
    expect(ipad.cw).toBe(96);
    expect(ipad.step).toBeGreaterThanOrEqual(44);
    expect(ipad.pos(12).top).toBe(ipad.pos(0).top); // single row

    const ipadLarge = handLayout(13, 860, { wide: true, large: true });
    expect(ipadLarge.cw).toBe(120);
    expect(ipadLarge.step).toBeGreaterThanOrEqual(44);
    expect(ipadLarge.pos(12).top).toBe(ipadLarge.pos(0).top);

    const phone = handLayout(13, 430, {});
    expect(phone.cw).toBe(58);
    expect(phone.step).toBeGreaterThanOrEqual(RANK_STRIP);
    expect(phone.pos(12).top).toBeGreaterThan(phone.pos(0).top); // two rows

    const phoneLarge = handLayout(13, 430, { large: true });
    expect(phoneLarge.cw).toBe(72);
    expect(phoneLarge.step).toBeGreaterThanOrEqual(RANK_STRIP);
  });

  it('large cards on a tablet are bigger than large cards on a phone', () => {
    expect(handLayout(13, 860, { wide: true, large: true }).cw).toBeGreaterThan(handLayout(13, 430, { large: true }).cw);
    expect(handLayout(13, 860, { wide: true }).cw).toBeGreaterThan(handLayout(13, 430, {}).cw);
  });

  it('every hand size keeps a readable rank strip at every width', () => {
    for (const col of [320, 360, 390, 430, 600, 772, 860]) {
      for (const large of [false, true]) {
        for (let n = 2; n <= 13; n++) {
          const lay = handLayout(n, col, { large, wide: col > 600 });
          expect(lay.step).toBeGreaterThanOrEqual(RANK_STRIP);
          // The whole hand fits the column.
          const right = lay.pos(n - 1).left + lay.cw;
          expect(right).toBeLessThanOrEqual(col);
        }
      }
    }
  });

  it('cards shrink rather than squeeze on a 320px column', () => {
    const lay = handLayout(13, 320, { large: true });
    expect(lay.step).toBeGreaterThanOrEqual(RANK_STRIP);
    expect(lay.cw).toBeLessThan(72);
  });
});

describe('card index geometry', () => {
  // Every card size the app renders: table sm, hand phone/tablet normal
  // and large, and the narrow-column shrink floor.
  const SIZES = [
    { w: 48, h: 69 },
    { w: 52, h: 74 },
    { w: 58, h: 84 },
    { w: 72, h: 104 },
    { w: 96, h: 138 },
    { w: 120, h: 173 },
  ];

  it('the index suit is a small pip at rank scale, not a second big suit', () => {
    expect(CARD_INDEX.suit).toBeLessThanOrEqual(16);
    for (const { w } of SIZES) {
      expect(CARD_INDEX.suit).toBeLessThan(bigSuitSize(w));
    }
  });

  it('the whole index fits the 40px minimum hand strip', () => {
    // Inner coords: the next card's border starts at pitch − border (3).
    expect(CARD_INDEX.left + CARD_INDEX.width).toBeLessThanOrEqual(40 - 3 + 1);
    // Pip ink sits inside the column with padding on both sides.
    const pipRight = CARD_INDEX.left + (CARD_INDEX.width + CARD_INDEX.suit) / 2;
    expect(pipRight).toBeLessThanOrEqual(38);
  });

  it('index and big suit never overlap at any card size', () => {
    for (const { w, h } of SIZES) {
      const bigTop = h - BIG_SUIT_INSET - bigSuitSize(w);
      // At least 4px of clear space between the boxes (sprite ink insets
      // add a little more), so the pip never reads as merged into the
      // big suit on the small table card.
      expect(CARD_INDEX_BOTTOM + 4).toBeLessThanOrEqual(bigTop);
    }
  });
});

describe('pixel font snapping', () => {
  it('snaps to the 8px grid', () => {
    expect(snapPx(8)).toBe(8);
    expect(snapPx(10)).toBe(8);
    expect(snapPx(11)).toBe(8);
    expect(snapPx(12)).toBe(16);
    expect(snapPx(13)).toBe(16);
    expect(snapPx(16)).toBe(16);
    expect(snapPx(18)).toBe(16);
    expect(snapPx(20)).toBe(24);
    expect(snapPx(24)).toBe(24);
    expect(snapPx(28)).toBe(32);
    expect(snapPx(34)).toBe(32);
    expect(snapPx(40)).toBe(40);
  });
});
