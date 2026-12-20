// Table geometry — speech bubbles must never cover a played card's rank
// corner, and hand layouts must keep every rank readable with a usable
// tap pitch at phone and tablet widths.
import { BIG_SUIT_INSET, BUBBLE_RECT, CARD_BORDER, CARD_INDEX, CARD_SCROLL_TOLERANCE, LARGE_HAND, PLAY_CHROME, SLOT_POS, SUIT_CLEARANCE, cardCanScroll, cardFace, cardScrollCue, handLayout, largeHandRow, playBudget, snapPx, youLineParts } from '../geometry';

describe('speech bubbles vs card ranks', () => {
  // Full index zone of a table card (52×74): border 3 + CARD_INDEX box
  // (left 4, width 34, rank + medium suit down to the face's
  // indexBottom). A bubble must cover neither the rank glyphs nor the
  // suit under them.
  const tableFace = cardFace(52, 74);
  const rankZones = Object.values(SLOT_POS).map((s) => ({
    x: s.left,
    y: s.top + CARD_BORDER + CARD_INDEX.top,
    w: CARD_BORDER + CARD_INDEX.left + CARD_INDEX.width,
    h: tableFace.indexBottom - CARD_INDEX.top,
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

describe('card face geometry (reference look)', () => {
  // Every card size the app renders: table sm, hand phone/tablet normal
  // and large, and the narrow-column shrink floor.
  const SIZES = [
    { w: 48, h: 69 },
    { w: 52, h: 74 },
    { w: 58, h: 84 },
    { w: 64, h: 104 },
    { w: 72, h: 117 },
    { w: 96, h: 138 },
    { w: 120, h: 173 },
  ];

  it('the index suit is medium: 24–28px on real cards, always under the big suit', () => {
    // Rank glyphs ink at ~12px inside the 16px font, so 24–28px is the
    // reference's 1.5–2× rank height. Short cards (table, shrink floor)
    // trade a few px to keep both suits clear. Phone large cards reach
    // 26px so large mode reads bigger than normal.
    expect(cardFace(58, 84).indexSuit).toBe(25);
    expect(cardFace(64, 104).indexSuit).toBe(24);
    expect(cardFace(72, 117).indexSuit).toBe(26);
    expect(cardFace(96, 138).indexSuit).toBe(28);
    expect(cardFace(120, 173).indexSuit).toBe(28);
    for (const { w, h } of SIZES) {
      const f = cardFace(w, h);
      expect(f.indexSuit).toBeGreaterThanOrEqual(18);
      expect(f.indexSuit).toBeLessThanOrEqual(28);
      expect(f.bigSuit).toBeGreaterThan(f.indexSuit);
    }
  });

  it('both suits keep clear space and border padding on a full card', () => {
    for (const { w, h } of SIZES) {
      const f = cardFace(w, h);
      // Vertical clearance between the two suit boxes.
      expect(f.bigTop - f.indexBottom).toBeGreaterThanOrEqual(SUIT_CLEARANCE);
      // Big suit inside the inner box with inset padding.
      expect(f.bigLeft).toBeGreaterThanOrEqual(3);
      expect(f.bigLeft + f.bigSuit).toBeLessThanOrEqual(f.visW - BIG_SUIT_INSET + 0.001);
      expect(f.bigTop + f.bigSuit).toBeLessThanOrEqual(f.visH - BIG_SUIT_INSET + 0.001);
      // Index suit inside its column, padded from the left border.
      const suitLeft = CARD_INDEX.left + (CARD_INDEX.width - f.indexSuit) / 2;
      expect(suitLeft).toBeGreaterThanOrEqual(3);
    }
  });

  it('in an overlapped hand every big suit is fully inside its visible strip', () => {
    for (const col of [320, 360, 390, 430, 600, 772, 860, 1032]) {
      for (const large of [false, true]) {
        for (let n = 2; n <= 13; n++) {
          const lay = handLayout(n, col, { large, wide: col > 600 });
          for (let i = 0; i < n; i++) {
            const v = lay.visible(i);
            const f = cardFace(lay.cw, lay.ch, v.w, v.h, v.stripW);
            // Fully visible: the big suit's box ends inside the strip.
            expect(f.bigLeft + f.bigSuit).toBeLessThanOrEqual(f.visW - BIG_SUIT_INSET + 0.001);
            expect(f.bigTop + f.bigSuit).toBeLessThanOrEqual(f.visH - BIG_SUIT_INSET + 0.001);
            expect(f.bigLeft).toBeGreaterThanOrEqual(3);
            // Medium index suit, clear of the big suit.
            expect(f.indexSuit).toBeGreaterThanOrEqual(18);
            expect(f.bigSuit).toBeGreaterThan(f.indexSuit);
            expect(f.bigTop - f.indexBottom).toBeGreaterThanOrEqual(SUIT_CLEARANCE);
            // Index suit padded from the strip's right edge.
            const suitRight = CARD_INDEX.left + (CARD_INDEX.width + f.indexSuit) / 2;
            expect(suitRight).toBeLessThanOrEqual(f.visW - 2 + 0.001);
          }
        }
      }
    }
  });

  it('the big suit is the same size across a hand row', () => {
    for (const [col, large, wide] of [
      [430, false, false],
      [430, true, false],
      [860, false, true],
      [860, true, true],
    ] as const) {
      const lay = handLayout(13, col, { large, wide });
      const sizes = new Set<number>();
      for (let i = 0; i < 13; i++) {
        const v = lay.visible(i);
        sizes.add(cardFace(lay.cw, lay.ch, v.w, v.h, v.stripW).bigSuit);
      }
      expect(sizes.size).toBe(1);
    }
  });

  it('two-row hands leave the first row face fully visible', () => {
    const lay = handLayout(13, 430, {});
    // Row pitch covers the whole face zone of a first-row card.
    const v = lay.visible(0);
    const f = cardFace(lay.cw, lay.ch, v.w, v.h, v.stripW);
    expect(f.bigTop + f.bigSuit).toBeLessThanOrEqual(f.visH - BIG_SUIT_INSET + 0.001);
    expect(lay.rowH).toBeGreaterThan(Math.round(lay.ch * 0.66));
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

describe('phone large cards are visibly larger', () => {
  // Mikayla's build-7 smoke test: on iPhone the large toggle changed
  // nothing she could see. The visible strip was the same in both modes
  // (narrower in large at 390/375, identical 48px cards at 320), and
  // the face is fitted to the strip, so the suits matched too.
  it('13 cards: large beats normal on card size, suits, and hand height at every phone width', () => {
    for (const col of [430, 390, 375, 320]) {
      const normal = handLayout(13, col, {});
      const large = handLayout(13, col, { large: true });
      expect(large.cw).toBeGreaterThan(normal.cw);
      expect(large.ch).toBeGreaterThan(normal.ch);
      expect(large.height).toBeGreaterThan(normal.height);
      // The visible strip never narrows in large mode.
      expect(large.step).toBeGreaterThanOrEqual(normal.step);
      expect(large.step).toBeGreaterThanOrEqual(40);
      const nv = normal.visible(0);
      const lv = large.visible(0);
      const nf = cardFace(normal.cw, normal.ch, nv.w, nv.h, nv.stripW);
      const lf = cardFace(large.cw, large.ch, lv.w, lv.h, lv.stripW);
      expect(lf.bigSuit).toBeGreaterThan(nf.bigSuit);
      expect(lf.indexSuit).toBeGreaterThanOrEqual(nf.indexSuit);
    }
  });

  it('tablet sizing is unchanged', () => {
    expect(handLayout(13, 860, { wide: true }).cw).toBe(96);
    expect(handLayout(13, 860, { wide: true }).ch).toBe(138);
    expect(handLayout(13, 860, { wide: true, large: true }).cw).toBe(120);
    expect(handLayout(13, 860, { wide: true, large: true }).ch).toBe(173);
  });
});

describe('play screen height budget', () => {
  const SIZES = [
    { w: 430, h: 932 },
    { w: 390, h: 844 },
    { w: 375, h: 667 },
    { w: 320, h: 568 },
  ];

  it('phone play column fits without scrolling at every size, both card modes', () => {
    for (const { w, h } of SIZES) {
      for (const large of [false, true]) {
        const handH = handLayout(13, w, { large }).height;
        const b = playBudget({ height: h, playW: w, handH, wide: false, narrowTopBar: w < 390 });
        expect({ w, h, large, fits: b.fits }).toEqual({ w, h, large, fits: true });
        expect(b.total).toBeLessThanOrEqual(h);
        expect(b.tableH).toBeGreaterThanOrEqual(PLAY_CHROME.phoneTableMin);
        expect(b.youH).toBeLessThanOrEqual(PLAY_CHROME.youLine);
      }
    }
  });

  it('phone play column still fits with iPhone safe-area insets', () => {
    for (const { w, h } of SIZES.slice(0, 2)) {
      for (const large of [false, true]) {
        const handH = handLayout(13, w, { large }).height;
        const b = playBudget({ height: h, playW: w, handH, wide: false, insetsTop: 59, insetsBottom: 34 });
        expect(b.fits).toBe(true);
        expect(b.total).toBeLessThanOrEqual(h);
      }
    }
  });

  it('the table takes the spare height on tall phones instead of scrolling', () => {
    const handH = handLayout(13, 430, {}).height;
    const b = playBudget({ height: 932, playW: 430, handH, wide: false });
    // Width-capped table (430/390 capped at 1.1) with breathing room.
    expect(b.tableH).toBe(277);
    expect(b.spacer).toBeGreaterThan(0);
    const small = playBudget({ height: 568, playW: 320, handH: handLayout(13, 320, { large: true }).height, wide: false });
    expect(small.spacer).toBe(0);
    expect(small.fits).toBe(true);
  });

  it('wide screens keep the pre-existing numbers (iPad unchanged)', () => {
    const handH = handLayout(13, 860, { wide: true }).height;
    const b = playBudget({ height: 1180, playW: 860, handH, wide: true, wideCoachReserved: 64, wideCoachFixed: 68, extra: 24, bottomPad: 12 });
    // Old inline math: reserved 74+100+36+64+handH+86+24.
    const oldTableH = Math.round(Math.min(860 / 390, 2.4, Math.max(160, 1180 - (74 + 100 + 36 + 64 + handH + 86 + 24)) / 252) * 252);
    const oldFixed = 74 + 100 + oldTableH + 40 + 68 + handH + 86 + 12;
    expect(b.tableH).toBe(oldTableH);
    expect(b.spacer).toBe(Math.max(0, Math.floor((1180 - oldFixed) / 2)));
    expect(b.youH).toBe(86);
  });

  it('the you-line carries promise, won, dots, and rounds left', () => {
    expect(youLineParts('3', 1, '●○○', 9)).toEqual({ left: 'YOU · Promised 3 · Won 1', leftShort: 'Promised 3 · Won 1', dots: '●○○', right: '9 rounds left', rightShort: '9 left' });
    expect(youLineParts('Zero', 0, '', 13)).toEqual({ left: 'YOU · Promised Zero · Won 0', leftShort: 'Promised Zero · Won 0', dots: '', right: '13 rounds left', rightShort: '13 left' });
    expect(youLineParts('—', 0, '', 13).left).toContain('Promised —');
  });
});

describe('partner card internal scroll (Pick carousel)', () => {
  // Measured on the build-7 layout: full card content runs 639–756px while
  // the carousel allocates 575px at 932 tall, 487 at 844, 310 at 667, ~163
  // at 568. The card body must scroll internally at every phone size, the
  // cue must show until the bottom is reached, and iPad (content fits)
  // must show no cue.
  const PHONE_CASES: [number, number][] = [
    // [contentH, viewportH] per phone size (viewport = panel minus accent
    // strip and the pinned action block).
    [712, 575 - 8 - 72],
    [734, 487 - 8 - 72],
    [734, 310 - 8 - 72],
    [756, 163 - 8 - 72],
  ];

  it('every phone size needs the internal scroll (content taller than allocation)', () => {
    for (const [contentH, viewportH] of PHONE_CASES) {
      expect(cardCanScroll(contentH, viewportH)).toBe(true);
    }
  });

  it('cue shows at the top and mid-scroll, hides at the bottom', () => {
    for (const [contentH, viewportH] of PHONE_CASES) {
      const maxY = contentH - viewportH;
      expect(cardScrollCue(contentH, viewportH, 0)).toBe(true);
      expect(cardScrollCue(contentH, viewportH, maxY / 2)).toBe(true);
      expect(cardScrollCue(contentH, viewportH, maxY)).toBe(false);
      expect(cardScrollCue(contentH, viewportH, maxY - CARD_SCROLL_TOLERANCE)).toBe(false);
      expect(cardScrollCue(contentH, viewportH, maxY - CARD_SCROLL_TOLERANCE - 1)).toBe(true);
    }
  });

  it('no cue and no scroll need when content fits (iPad)', () => {
    expect(cardCanScroll(1019, 1019)).toBe(false);
    expect(cardScrollCue(1019, 1019, 0)).toBe(false);
    expect(cardCanScroll(800, 823)).toBe(false);
    expect(cardScrollCue(800, 823, 0)).toBe(false);
  });

  it('sub-pixel overflow within tolerance does not flicker the cue', () => {
    expect(cardCanScroll(500 + CARD_SCROLL_TOLERANCE, 500)).toBe(false);
    expect(cardCanScroll(500 + CARD_SCROLL_TOLERANCE + 1, 500)).toBe(true);
    expect(cardScrollCue(0, 0, 0)).toBe(false);
  });
});

describe('Table A — phone big board', () => {
  const base = { playW: 390, handH: 220, wide: false, pillsH: 36 };
  it('the slim partner bar is shorter than the old partner row', () => {
    const old = playBudget({ ...base, height: 844 });
    const slim = playBudget({ ...base, height: 844, slimPartner: true });
    expect(slim.partnerH).toBeLessThan(old.partnerH);
  });
  it('the table grows taller into spare height, capped, and still fits', () => {
    for (const height of [667, 740, 844, 932]) {
      const b = playBudget({ ...base, height, slimPartner: true, tallTable: true });
      expect(b.sceneH).toBeGreaterThanOrEqual(252);
      expect(b.sceneH).toBeLessThanOrEqual(PLAY_CHROME.tableSceneMaxH);
      expect(b.fits).toBe(true);
    }
    const tall = playBudget({ ...base, height: 844, slimPartner: true, tallTable: true });
    const old = playBudget({ ...base, height: 844 });
    expect(tall.tableH).toBeGreaterThan(old.tableH);
  });
  it('a very short phone keeps the classic scene (no crop) and still fits', () => {
    const b = playBudget({ ...base, height: 568, slimPartner: true, tallTable: true });
    expect(b.sceneH).toBe(252);
  });
  it('wide screens are unchanged by the phone flags', () => {
    const a = playBudget({ height: 1024, playW: 700, handH: 200, wide: true });
    const b = playBudget({ height: 1024, playW: 700, handH: 200, wide: true, slimPartner: true, tallTable: true });
    expect(b).toEqual(a);
  });
});

describe('Table B — large-card row', () => {
  const suits = ['D', 'D', 'D', 'C', 'C', 'C', 'H', 'H', 'H', 'H', 'S', 'S', 'S'];
  const row = largeHandRow(suits);
  it('same-suit cards sit one step apart; a new suit adds a gap', () => {
    expect(row.xs[1] - row.xs[0]).toBe(LARGE_HAND.step);
    expect(row.xs[3] - row.xs[2]).toBe(LARGE_HAND.step + LARGE_HAND.suitGap);
  });
  it('every card keeps a visible strip at least as wide as a tap target', () => {
    for (let i = 0; i < suits.length; i++) expect(row.visibleW(i)).toBeGreaterThanOrEqual(44);
    expect(row.visibleW(suits.length - 1)).toBe(LARGE_HAND.cw);
  });
  it('the row is wider than a phone, so it scrolls; lifted cards stay inside the row height', () => {
    expect(row.width).toBeGreaterThan(390);
    expect(LARGE_HAND.topOther + LARGE_HAND.ch).toBeLessThanOrEqual(LARGE_HAND.rowH);
  });
});

describe('Hard / Expert — no turn line', () => {
  it('dropping the coach line and rule pills gives the table more height', () => {
    const base = { height: 844, playW: 390, handH: 220, wide: false, slimPartner: true, tallTable: true };
    const guided = playBudget({ ...base, pillsH: 36 });
    const bare = playBudget({ ...base, pillsH: 8, coachH: 0 });
    expect(bare.coachH).toBe(0);
    expect(bare.tableH).toBeGreaterThanOrEqual(guided.tableH);
    expect(bare.fits).toBe(true);
  });
});

describe('Roomy phones — bigger cards and board when there is spare height', () => {
  it('roomy normal cards are bigger, fit the column and keep a readable strip', () => {
    for (const col of [375, 390, 430]) {
      const normal = handLayout(13, col, {});
      const roomy = handLayout(13, col, { roomy: true });
      expect(roomy.cw).toBeGreaterThanOrEqual(normal.cw);
      expect(roomy.ch).toBeGreaterThanOrEqual(normal.ch);
      const rowW = roomy.pos(6).left + roomy.cw - roomy.pos(0).left;
      expect(rowW).toBeLessThanOrEqual(col - 16);
      expect(roomy.step).toBeGreaterThanOrEqual(40);
    }
  });
  it('roomy never changes large cards or wide screens', () => {
    expect(handLayout(13, 390, { large: true, roomy: true })).toMatchObject({ cw: handLayout(13, 390, { large: true }).cw });
    expect(handLayout(13, 900, { wide: true, roomy: true }).cw).toBe(handLayout(13, 900, { wide: true }).cw);
  });
  it('the board can grow past the old cap on a tall phone, never past the roomy cap, and still fits', () => {
    const b = playBudget({ height: 932, playW: 430, handH: 240, wide: false, pillsH: 8, coachH: 0, slimPartner: true, tallTable: true, maxSceneH: PLAY_CHROME.tableSceneMaxHRoomy });
    expect(b.sceneH).toBeGreaterThan(PLAY_CHROME.tableSceneMaxH);
    expect(b.sceneH).toBeLessThanOrEqual(PLAY_CHROME.tableSceneMaxHRoomy);
    expect(b.fits).toBe(true);
  });
});
