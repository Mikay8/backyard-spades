
// Where an equipped item sits on a partner's portrait. Positions are
// fractions of the (square) portrait: the item's art (a square with the item
// centred, src/assets/items) is drawn `size` wide, centred on (x, y).
//
// Face items follow each portrait's face, measured from the art: the reading
// glasses across the eyes, the mustache between nose and mouth, the top hat
// up on the head. Held items (cake, calculator, phone,
// carrot, newspaper) sit lower right.

interface Face {
  /** Centre line of the face. */
  cx: number;
  /** Eye line, and the distance between the two eye centres. */
  eyeY: number;
  eyeGap: number;
  noseY: number;
  /** Nose line, where it isn't the face's centre line (a turned head). The mustache centres on it. */
  noseX?: number;
  mouthY: number;
  /** Head width (hair aside), for the hat. */
  headW: number;
  /** Top hat size for this face (default 1); smaller where the hat would crowd the frame. */
  hatScale?: number;
  /** Where the top hat's brim sits (default: just above the eyes). People
   *  wear it up on the head, above the brow. */
  hatY?: number;
  /** Held items go on the left instead of the right (Becky: Bronco is on the right). */
  holdLeft?: boolean;
}

// The people cast (Dec 8 2026) is cut by scripts/cut-portraits.py with every
// face's eyes on the same line (0.46) and the heads the same size, so their
// faces differ only in eye gap (where eyes sit wide or close for the head),
// nose and mouth (measured from the art), and where the hat brim goes.
// Milo measured by hand.
const FACES: Record<string, Face> = {
  milo: { cx: 0.565, eyeY: 0.47, eyeGap: 0.24, noseY: 0.565, mouthY: 0.61, headW: 0.5, hatScale: 0.75 },
  oldman: { cx: 0.5, eyeY: 0.46, eyeGap: 0.213, noseY: 0.538, mouthY: 0.677, headW: 0.44, hatY: 0.31 },
  luchador: { cx: 0.5, eyeY: 0.46, eyeGap: 0.223, noseY: 0.574, mouthY: 0.646, headW: 0.46, hatY: 0.31 },
  sparrowman: { cx: 0.5, eyeY: 0.46, eyeGap: 0.209, noseY: 0.562, mouthY: 0.641, headW: 0.44, hatY: 0.31 },
  privateeye: { cx: 0.5, eyeY: 0.46, eyeGap: 0.2, noseY: 0.553, mouthY: 0.641, headW: 0.46, hatY: 0.31 },
  // Framed wider and higher so Bronco fits: a smaller face, eyes at 0.38.
  becky: { cx: 0.5, eyeY: 0.38, eyeGap: 0.165, noseY: 0.457, mouthY: 0.522, headW: 0.36, hatY: 0.24, holdLeft: true },
  kay: { cx: 0.5, eyeY: 0.46, eyeGap: 0.2, noseY: 0.536, mouthY: 0.61, headW: 0.42, hatY: 0.31 },
  cheryl: { cx: 0.5, eyeY: 0.46, eyeGap: 0.227, noseY: 0.532, mouthY: 0.641, headW: 0.48, hatY: 0.31 },
  monster: { cx: 0.5, eyeY: 0.46, eyeGap: 0.183, noseY: 0.53, mouthY: 0.593, headW: 0.48, hatY: 0.36 },
  nick: { cx: 0.5, eyeY: 0.46, eyeGap: 0.2, noseY: 0.588, mouthY: 0.636, headW: 0.46, hatY: 0.31 },
  // Neighbours never wear items today; measured so a future item render
  // on their portraits lands on the face instead of the average.
  mary: { cx: 0.5, eyeY: 0.46, eyeGap: 0.2, noseY: 0.56, mouthY: 0.63, headW: 0.42, hatY: 0.31 },
  sandra: { cx: 0.5, eyeY: 0.46, eyeGap: 0.2, noseY: 0.549, mouthY: 0.626, headW: 0.42, hatY: 0.31 },
  jane: { cx: 0.5, eyeY: 0.46, eyeGap: 0.207, noseY: 0.541, mouthY: 0.64, headW: 0.42, hatY: 0.31 },
  mailwoman: { cx: 0.5, eyeY: 0.46, eyeGap: 0.2, noseY: 0.571, mouthY: 0.632, headW: 0.42, hatY: 0.31 },
  ken: { cx: 0.5, eyeY: 0.46, eyeGap: 0.17, noseY: 0.545, mouthY: 0.62, headW: 0.42, hatY: 0.31 },
  george: { cx: 0.5, eyeY: 0.46, eyeGap: 0.17, noseY: 0.545, mouthY: 0.676, headW: 0.4, hatY: 0.31 },
};

/** Average face, for any portrait not measured above. */
const DEFAULT_FACE: Face = { cx: 0.5, eyeY: 0.41, eyeGap: 0.18, noseY: 0.47, mouthY: 0.53, headW: 0.38 };

// The glasses' two lens centres sit this far apart, as a share of the frame's
// width (measured from the art): the frame is sized so the lenses land on the eyes.
const LENS_SPACING = 0.35;
// The sparrow mask's eye holes sit 0.303 of its width apart (measured from the art).
const MASK_HOLE_SPACING = 0.303;

export interface Placement {
  /** Point the item is placed at, as fractions of the portrait. */
  x: number;
  y: number;
  /** Width of the item itself (not its square art), as a fraction of the portrait. */
  w: number;
  /** 'center': (x, y) is the item's centre. 'bottom': its bottom-centre. */
  anchor: 'center' | 'bottom';
}

export const placeItem = (stem: string, itemId: string): Placement => {
  const f = FACES[stem] ?? DEFAULT_FACE;
  const p = placeOnFace(f, itemId);
  // Held items (anchored at the bottom edge) mirror to the left when asked.
  return f.holdLeft && p.anchor === 'bottom' && p.y > 1 ? { ...p, x: 1 - p.x } : p;
};

const placeOnFace = (f: Face, itemId: string): Placement => {
  switch (itemId) {
    case 'goggles':
      return { x: f.cx, y: f.eyeY + 0.02, w: f.eyeGap / LENS_SPACING, anchor: 'center' };
    case 'mask':
      // Sized so the mask's eye holes land exactly on the wearer's eyes.
      return { x: f.cx, y: f.eyeY - 0.03, w: f.eyeGap / MASK_HOLE_SPACING, anchor: 'center' };
    case 'headphones':
      // Wide flat art: cups at the far edges land on the ears, band arcs over the head.
      return { x: f.cx, y: f.eyeY - 0.13, w: f.headW * 1.34, anchor: 'center' };
    case 'wizardhat':
      // The brim sits just above the eyes, a little wider than the head.
      return { x: f.cx, y: (f.hatY ?? f.eyeY - 0.06) + 0.05, w: f.headW * 1.5 * (f.hatScale ?? 1), anchor: 'bottom' };
    case 'belt':
      // Held small in the bottom right corner.
      return { x: 0.79, y: 1.02, w: 0.4, anchor: 'bottom' };
    case 'cookietin':
      return { x: 0.78, y: 1.02, w: 0.36, anchor: 'bottom' };
    case 'mouse':
      return { x: 0.76, y: 1.02, w: 0.34, anchor: 'bottom' };
    case 'nightlight':
      return { x: 0.82, y: 1.02, w: 0.26, anchor: 'bottom' };
    default:
      // Held items: magnifier.
      return { x: 0.8, y: 1.02, w: 0.28, anchor: 'bottom' };
  }
};
/** Where to draw an item's square art on a portrait, in fractions of the
 *  portrait: left, top and side length. `box` is the item's outline inside its
 *  art (ITEM_BOX); without it the whole square counts as the item. */
export const itemRect = (
  p: Placement,
  box: [number, number, number, number] = [0, 0, 1, 1],
): { left: number; top: number; size: number } => {
  const [x0, y0, x1, y1] = box;
  const size = p.w / (x1 - x0);
  const objH = (y1 - y0) * size;
  const cy = p.anchor === 'bottom' ? p.y - objH / 2 : p.y;
  return { left: p.x - ((x0 + x1) / 2) * size, top: cy - ((y0 + y1) / 2) * size, size };
};
