#!/usr/bin/env python3
"""Cut character portrait strips into one portrait per expression.

Each strip in src/assets/images/<name>.png holds three busts side by side,
in the order happy, neutral, sad. For each one this script:
  - finds the three figures (they're separated by background),
  - removes the black background (or uses the strip's own transparency),
  - places the bust on that character's striped backdrop from the old 40px
    portrait, bottom-aligned, the same crop for all three expressions,
  - writes src/assets/portraits/<stem>-<happy|neutral|wince>.png,
and regenerates src/assets/portraits.ts.

To add a character: drop its strip in src/assets/images/, add it to STEMS
(file name -> portrait stem used in src/constants/partners.ts / cast.ts),
then run from the repo root:  python3 scripts/cut-portraits.py
Needs Pillow and numpy.
"""
import sys, os, re, io, base64
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SRC = 'src/assets/images'
OUT = sys.argv[1] if len(sys.argv) > 1 else 'src/assets/portraits'
SIZE = 256
THRESH = 6   # background is pure black (0-1 plus a little noise)
GAP = 4      # don't let the background seep through gaps narrower than ~2*GAP px
os.makedirs(OUT, exist_ok=True)

STEMS = {'grandma.png': 'grandma', 'grandpa.png': 'bill', 'dad.png': 'p-dad', 'mom.png': 'p-mom',
         'uncle-dre.png': 'p-dre', 'aunt-june.png': 'p-june', 'little-sister-mae.png': 'p-mae',
         'theo.png': 'p-theo', 'marcus.png': 'p-marcus',
         # Neighbours (opponents): Gus, Rita, Bea, Ray.
         'neighbor2.png': 'p-nbrL', 'neighbor3.png': 'p-nbrR', 'neighbor1.png': 'p-nbr3', 'neighbor4.png': 'p-nbr4'}
# Strips drawn on their own coloured background: keep it rather than swap in
# the striped backdrop (black or transparent strips get the backdrop).
KEEP_BG = {'uncle-dre.png', 'marcus.png', 'neighbor1.png', 'neighbor2.png', 'neighbor3.png', 'neighbor4.png'}
MOODS = ['happy', 'neutral', 'wince']
ts = open('src/assets/images.ts').read()

def old_portrait(stem):
    k = 'IMG_' + stem.replace('-', '_') + '_neutral'
    m = re.search(k + r": string = 'data:image/png;base64,([^']+)'", ts)
    im = Image.open(io.BytesIO(base64.b64decode(m.group(1)))).convert('RGBA')
    # images.ts stores the pixel art pre-enlarged (scripts/upscale-pixel-art.py);
    # shrink it back to its true 40px so the stripe pattern lines up.
    return im.resize((40, 40), Image.NEAREST) if im.size != (40, 40) else im

def backdrop(stem):
    # The old 40px portrait's top row is pure backdrop: vertical stripes.
    # Repeat the first 8 columns (2 light + 6 dark), which are always backdrop;
    # further along the top row a character's hair can touch the edge.
    old = old_portrait(stem)
    tile = old.crop((0, 0, 8, 1))
    row = Image.new('RGBA', (40, 1))
    for x in range(0, 40, 8):
        row.paste(tile, (x, 0))
    return row.resize((40, 40), Image.NEAREST).resize((SIZE, SIZE), Image.NEAREST)

def clear_bg(im):
    im = im.convert('RGBA')
    arr = np.array(im)
    if arr[0, 0, 3] == 0:
        return im  # already transparent
    cand = arr[:, :, :3].max(axis=2) <= THRESH
    # Erode, keep only what's connected to the border, then grow back inside
    # the candidate area. Thin dark paths (between braids, lashes, curls)
    # vanish on erosion, so the fill can't leak through them into the face.
    k = 2 * GAP + 1
    eroded = Image.fromarray((cand * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(k))
    w, h = eroded.size
    border = [(x, 0) for x in range(w)] + [(x, h - 1) for x in range(w)] + [(0, y) for y in range(h)] + [(w - 1, y) for y in range(h)]
    for pt in border:
        if eroded.getpixel(pt) == 255:
            ImageDraw.floodfill(eroded, pt, 128)
    core = Image.fromarray(((np.array(eroded) == 128) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(k))
    bg = (np.array(core) == 255) & cand
    arr[bg, 3] = 0
    return Image.fromarray(arr)

def figures(im):
    w, h = im.size; a = im.getchannel('A').load()
    cols = [any(a[x, y] > 20 for y in range(0, h, 2)) for x in range(w)]
    runs, start = [], None
    for x, c in enumerate(cols + [False]):
        if c and start is None: start = x
        if not c and start is not None:
            if x - start > 40: runs.append((start, x))
            start = None
    assert len(runs) == 3, runs
    boxes = []
    for x0, x1 in runs:
        box = im.crop((x0, 0, x1, h)).getbbox()
        boxes.append((x0 + box[0], box[1], x0 + box[2], box[3]))
    return boxes

def bg_colour(im):
    """Median colour of the strip's outer edge: its painted background."""
    a = np.array(im.convert('RGB'))
    edge = np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]])
    return tuple(int(v) for v in np.median(edge, axis=0))


def keep_bg_portraits(im, stem):
    """Cut a strip that has its own coloured background into 3 square busts,
    keeping that background. Each figure comes from its third of the strip,
    bottom-aligned with the same framing as the other portraits; any width
    the square needs beyond the third is filled with the background colour."""
    im = im.convert('RGB')
    w, h = im.size
    bg = bg_colour(im)
    a = np.array(im).astype(int)
    fg = (np.abs(a - np.array(bg)).sum(axis=2) > 60)
    third = w // 3
    boxes = []
    for k in range(3):
        cols = fg[:, k * third:(k + 1) * third]
        ys, xs = np.nonzero(cols)
        boxes.append((k * third + xs.min(), ys.min(), k * third + xs.max() + 1, ys.max() + 1))
    fh = max(b[3] - b[1] for b in boxes)
    side = min(h, max(third, round(fh / 0.92)))
    for mood, (x0, y0, x1, y1), k in zip(MOODS, boxes, range(3)):
        top = max(0, min(h - side, y1 - side))
        cx = (x0 + x1) // 2
        left = max(k * third, min((k + 1) * third - min(side, third), cx - side // 2))
        crop = im.crop((left, top, min(left + side, (k + 1) * third), top + side))
        sq = Image.new('RGB', (side, side), bg)
        sq.paste(crop, ((side - crop.width) // 2, 0))
        sq.resize((SIZE, SIZE), Image.LANCZOS).save(os.path.join(OUT, f'{stem}-{mood}.png'), optimize=True)
    print(stem, 'kept background', bg, 'boxes', boxes, 'side', side)


for f, stem in STEMS.items():
    if f in KEEP_BG:
        keep_bg_portraits(Image.open(os.path.join(SRC, f)), stem)
        continue
    im = clear_bg(Image.open(os.path.join(SRC, f)))
    boxes = figures(im)
    fw = max(b[2] - b[0] for b in boxes); fh = max(b[3] - b[1] for b in boxes)
    # Bust fills 92% of the height, sits on the bottom edge, centred.
    scale = min(SIZE * 0.92 / fh, SIZE * 0.96 / fw)
    for mood, (x0, y0, x1, y1) in zip(MOODS, boxes):
        cx = (x0 + x1) / 2
        crop = im.crop((int(cx - fw / 2), y1 - fh, int(cx + fw / 2), y1))
        fig = crop.resize((round(crop.width * scale), round(crop.height * scale)), Image.LANCZOS)
        canvas = backdrop(stem).copy()
        canvas.alpha_composite(fig, ((SIZE - fig.width) // 2, SIZE - fig.height))
        canvas.convert('RGB').save(os.path.join(OUT, f'{stem}-{mood}.png'), optimize=True)
    print(stem, 'boxes', boxes, 'scale %.3f' % scale)

# Generated module mapping '<stem>-<mood>' to the bundled image.
lines = ['// Generated by scripts/cut-portraits.py - do not hand-edit.',
         '// New character portraits, one per expression. Characters not listed here',
         '// still use the 40px portraits in images.ts.',
         "import type { ImageSourcePropType } from 'react-native';",
         '',
         'export const PORTRAITS: Record<string, ImageSourcePropType> = {']
for stem in sorted(STEMS.values()):
    for mood in MOODS:
        lines.append(f"  '{stem}-{mood}': require('./portraits/{stem}-{mood}.png'),")
lines += ['};', '']
if OUT == 'src/assets/portraits':
    open('src/assets/portraits.ts', 'w').write('\n'.join(lines))
    print('wrote src/assets/portraits.ts')
