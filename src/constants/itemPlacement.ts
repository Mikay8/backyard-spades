import { ITEM_BOX } from '../assets/items';

// Where an equipped item sits on a partner's portrait. Positions are
// fractions of the (square) portrait: the item's art (a square with the item
// centred, src/assets/items) is drawn `size` wide, centred on (x, y).
//
// Face items follow each portrait's face, measured from the art: glasses on
// the eyes, the clown nose on the nose, the mustache between nose and mouth,
// the sun hat with its brim just above the eyes. Held items sit lower right.

interface Face {
  /** Centre line of the face. */
  cx: number;
  /** Eye line, and the distance between the two eye centres. */
  eyeY: number;
  eyeGap: number;
  noseY: number;
  mouthY: number;
  /** Head width (hair aside), for the hat. */
  headW: number;
  /** Sun hat size for this face (default 1); smaller where the hat would crowd the frame. */
  hatScale?: number;
}

// Eyes found from the whites of the eyes on the 256px neutral portraits
// (src/assets/portraits); nose, mouth and head width measured by hand.
const FACES: Record<string, Face> = {
  grandma: { cx: 0.497, eyeY: 0.48, eyeGap: 0.169, noseY: 0.535, mouthY: 0.59, headW: 0.4, hatScale: 0.8 },
  bill: { cx: 0.501, eyeY: 0.381, eyeGap: 0.191, noseY: 0.446, mouthY: 0.496, headW: 0.46, hatScale: 0.8 },
  'p-dad': { cx: 0.498, eyeY: 0.344, eyeGap: 0.193, noseY: 0.424, mouthY: 0.494, headW: 0.4, hatScale: 0.8 },
  'p-mom': { cx: 0.49, eyeY: 0.432, eyeGap: 0.178, noseY: 0.492, mouthY: 0.542, headW: 0.36 },
  'p-dre': { cx: 0.497, eyeY: 0.399, eyeGap: 0.213, noseY: 0.469, mouthY: 0.544, headW: 0.42 },
  'p-june': { cx: 0.5, eyeY: 0.376, eyeGap: 0.18, noseY: 0.446, mouthY: 0.496, headW: 0.36 },
  'p-mae': { cx: 0.5, eyeY: 0.474, eyeGap: 0.173, noseY: 0.524, mouthY: 0.569, headW: 0.36 },
  'p-theo': { cx: 0.498, eyeY: 0.413, eyeGap: 0.171, noseY: 0.473, mouthY: 0.533, headW: 0.34, hatScale: 0.8 },
  'p-marcus': { cx: 0.504, eyeY: 0.356, eyeGap: 0.172, noseY: 0.411, mouthY: 0.461, headW: 0.32 },
};

/** Average face, for any portrait not measured above. */
const DEFAULT_FACE: Face = { cx: 0.5, eyeY: 0.41, eyeGap: 0.18, noseY: 0.47, mouthY: 0.53, headW: 0.38 };

// The worn glasses' lens centres, measured on src/assets/items/glasses-worn.png:
// 47.4% of the glasses' width apart, 55.3% of the way down.
const LENS_GAP = 0.474;
const LENS_Y = 0.553;
const GLASSES_ASPECT = 0.4376; // height / width of the glasses themselves
/** Glasses a little larger than an exact eye-to-lens fit, so they read big. */
const GLASSES_SCALE = 1.12;

// The sun hat's crown (at the band) spans 41% of its square art; the crown
// is drawn at 0.9 of the head's width.
const HAT_CROWN = 0.41;
const HAT_FIT = 0.9;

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
  switch (itemId) {
    case 'glasses': {
      // Each lens centred on an eye.
      const w = (f.eyeGap / LENS_GAP) * GLASSES_SCALE;
      return { x: f.cx, y: f.eyeY - (LENS_Y - 0.5) * GLASSES_ASPECT * w, w, anchor: 'center' };
    }
    case 'nose':
      return { x: f.cx, y: f.noseY, w: 0.12, anchor: 'center' };
    case 'stache':
      return { x: f.cx, y: (f.noseY + f.mouthY) / 2 + 0.005, w: f.eyeGap * 1.6, anchor: 'center' };
    case 'sunhat': {
      // Seen from slightly above, the brim's front edge sits just above the
      // eyes; the crown is a little narrower than the head.
      const [x0, , x1] = ITEM_BOX.sunhat;
      return { x: f.cx, y: f.eyeY - 0.05, w: f.headW * HAT_FIT * (f.hatScale ?? 1) * ((x1 - x0) / HAT_CROWN), anchor: 'bottom' };
    }
    case 'lemonade':
      // Held low, its base just below the frame.
      return { x: 0.8, y: 1.03, w: 0.325, anchor: 'bottom' };
    case 'chicken':
      return { x: 0.8, y: 1.0, w: 0.24, anchor: 'bottom' };
    default:
      // Held items: notebook, tongs.
      return { x: 0.8, y: 1.0, w: 0.32, anchor: 'bottom' };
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
