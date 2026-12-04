import { ITEM_BOX } from '../assets/items';

// Where an equipped item sits on a partner's portrait. Positions are
// fractions of the (square) portrait: the item's art (a square with the item
// centred, src/assets/items) is drawn `size` wide, centred on (x, y).
//
// Face items follow each portrait's face, measured from the art: the clown
// nose on the nose, the mustache between nose and mouth, the sun hat with its
// brim just above the eyes. Held items (cake, lemonade, notebook, tongs,
// chicken) sit lower right.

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

// New cast (Dec 2026): eyes found from the whites of the eyes on the 256px
// neutral portraits (Milo measured by hand); nose, mouth
// and head width estimated from the eyes. Half-animals cast (Dec 3): the
// eight animals measured from their neutrals on a 5% grid, and the
// all-animals cast (Clover, Rocco, Pip, Inkwell) the same way.
const FACES: Record<string, Face> = {
  biscuit: { cx: 0.5, eyeY: 0.37, eyeGap: 0.24, noseY: 0.47, mouthY: 0.6, headW: 0.52, hatScale: 0.8 },
  clover: { cx: 0.51, eyeY: 0.555, eyeGap: 0.22, noseY: 0.67, mouthY: 0.74, headW: 0.4, hatScale: 0.8 },
  rocco: { cx: 0.55, eyeY: 0.37, eyeGap: 0.19, noseY: 0.43, mouthY: 0.48, headW: 0.36, hatScale: 0.75 },
  pip: { cx: 0.47, eyeY: 0.51, eyeGap: 0.26, noseY: 0.6, mouthY: 0.67, headW: 0.5, hatScale: 0.8 },
  milo: { cx: 0.55, eyeY: 0.465, eyeGap: 0.24, noseY: 0.565, mouthY: 0.61, headW: 0.5, hatScale: 0.75 },
  inkwell: { cx: 0.55, eyeY: 0.27, eyeGap: 0.2, noseY: 0.35, mouthY: 0.4, headW: 0.44, hatScale: 0.75 },
  hazel: { cx: 0.5, eyeY: 0.42, eyeGap: 0.2, noseY: 0.55, mouthY: 0.58, headW: 0.36 },
  gertie: { cx: 0.5, eyeY: 0.45, eyeGap: 0.22, noseY: 0.57, mouthY: 0.63, headW: 0.38, hatScale: 0.8 },
  hoot: { cx: 0.5, eyeY: 0.43, eyeGap: 0.22, noseY: 0.55, mouthY: 0.58, headW: 0.46, hatScale: 0.85 },
  // Neighbours never wear items today; measured so a future item render
  // on their portraits lands on the face instead of the average.
  walter: { cx: 0.5, eyeY: 0.4, eyeGap: 0.18, noseY: 0.47, mouthY: 0.54, headW: 0.36 },
  dottie: { cx: 0.5, eyeY: 0.38, eyeGap: 0.28, noseY: 0.46, mouthY: 0.5, headW: 0.44 },
  faye: { cx: 0.5, eyeY: 0.45, eyeGap: 0.2, noseY: 0.57, mouthY: 0.62, headW: 0.42 },
  bandit: { cx: 0.5, eyeY: 0.47, eyeGap: 0.2, noseY: 0.6, mouthY: 0.66, headW: 0.44 },
};

/** Average face, for any portrait not measured above. */
const DEFAULT_FACE: Face = { cx: 0.5, eyeY: 0.41, eyeGap: 0.18, noseY: 0.47, mouthY: 0.53, headW: 0.38 };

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
    case 'cake':
      // A slice held low on the right, like the lemonade.
      return { x: 0.78, y: 1.02, w: 0.36, anchor: 'bottom' };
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
