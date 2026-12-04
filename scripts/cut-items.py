#!/usr/bin/env python3
"""Cut the item sheets into one transparent PNG per item.

src/assets/images/items.png and items2.png hold the item art loose on a
light background (a baked-in "transparent" checkerboard). Each item's box
below was found from the gaps between items. For each box this script:
  - removes the light background reachable from the box's edge (so light
    parts *inside* an item, like lenses or the mirror glass, are kept),
  - softens the cut edge by a pixel, trims to the item, and centres it on a
    transparent square,
  - writes src/assets/items/<item id>.png (256x256),
and regenerates src/assets/items.ts.

To add or replace an item: update the sheet and the CELLS table below, then
run from the repo root:  python3 scripts/cut-items.py   (needs Pillow + numpy)
"""
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SRC = 'src/assets/images'

# The source art isn't kept in the repo (it was ~22 MB and the app never
# loads it). To regenerate, put the strips/sheets back in src/assets/images/,
# for example restore the last committed copies with:
#   git checkout 7e01a3b -- src/assets/images
def require_sources(files):
    import sys as _sys
    missing = [f for f in files if not os.path.exists(os.path.join(SRC, f))]
    if missing:
        print(f"Source art missing from {SRC}/: {', '.join(missing)}", file=_sys.stderr)
        print('Restore it with:  git checkout 7e01a3b -- src/assets/images', file=_sys.stderr)
        _sys.exit(1)
OUT = 'src/assets/items'
SIZE = 256
TOL = 70        # colour distance from the cell's purple still counted as background
INSET = 8       # skip the divider lines around each cell
PAD = 0.06      # empty margin around the item, as a share of the square

# (sheet, (x0, y0, x1, y1)) for each item id: the item's box on its sheet,
# with a margin (INSET is taken back off each side before cutting).
# Dec 2026 item refresh: specs (was the clown nose), tophat (cold lemonade),
# calculator (score notebook), phone (rubber chicken), carrot (BBQ tongs),
# newspaper (sun hat); cake, stache, shades, clover, mirror redrawn.
CELLS = {
    'tophat':     ('items.png', (56, 16, 552, 404)),
    'stache':     ('items.png', (572, 112, 1164, 336)),
    'specs':      ('items.png', (36, 448, 664, 720)),
    'calculator': ('items.png', (680, 348, 1108, 812)),
    'cake':       ('items.png', (16, 788, 452, 1276)),
    'carrot':     ('items.png', (440, 780, 828, 1280)),
    'phone':      ('items.png', (812, 808, 1180, 1292)),
    'shades':     ('items2.png', (124, 112, 792, 412)),
    'clover':     ('items2.png', (848, 8, 1344, 532)),
    'mirror':     ('items2.png', (212, 416, 628, 1020)),
    'newspaper':  ('items2.png', (696, 492, 1404, 996)),
}
# Worn versions: the glasses' lenses go see-through so the eyes show.
SEE_THROUGH = {'specs': 70}


def cut(cell: Image.Image) -> Image.Image:
    rgb = np.array(cell.convert('RGB')).astype(int)
    h, w, _ = rgb.shape
    edge = np.concatenate([rgb[0], rgb[-1], rgb[:, 0], rgb[:, -1]])
    bg = np.median(edge, axis=0)
    near = np.sqrt(((rgb - bg) ** 2).sum(axis=2)) < TOL
    # Background = near-purple pixels connected to the cell edge.
    # .copy(): an image made from a numpy array can share its (read-only) memory,
    # which makes floodfill silently do nothing.
    mask = Image.fromarray((near * 255).astype(np.uint8)).copy()
    for x in range(w):
        for y in (0, h - 1):
            if mask.getpixel((x, y)) == 255:
                ImageDraw.floodfill(mask, (x, y), 128)
    for y in range(h):
        for x in (0, w - 1):
            if mask.getpixel((x, y)) == 255:
                ImageDraw.floodfill(mask, (x, y), 128)
    bgmask = np.array(mask) == 128
    alpha = Image.fromarray(((~bgmask) * 255).astype(np.uint8))
    # Pull the edge in a pixel (drops the purple fringe), then soften it.
    alpha = alpha.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
    out = cell.convert('RGBA')
    out.putalpha(alpha)
    box = alpha.point(lambda v: 255 if v > 24 else 0).getbbox()
    return out.crop(box)


def square(item: Image.Image) -> Image.Image:
    side = round(max(item.size) / (1 - 2 * PAD))
    sq = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    sq.alpha_composite(item, ((side - item.width) // 2, (side - item.height) // 2))
    return sq.resize((SIZE, SIZE), Image.LANCZOS)


def main() -> None:
    os.makedirs(OUT, exist_ok=True)
    sheets = {}
    for item_id, (sheet, box) in CELLS.items():
        path = os.path.join(SRC, sheet)
        if not os.path.exists(path):
            # Its art isn't on this machine: keep the existing item image.
            print(f'skip {item_id}: {sheet} not in {SRC}/ (kept {OUT}/{item_id}.png)')
            continue
        if sheet not in sheets:
            sheets[sheet] = Image.open(path).convert('RGBA')
        im = sheets[sheet]
        if box is None:
            item = im if (np.array(im)[..., 3] < 10).mean() > 0.05 else cut(im)  # own transparency, or cut
            item = item.crop(item.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox())
        else:
            x0, y0, x1, y1 = box
            item = cut(im.crop((x0 + INSET, y0 + INSET, x1 - INSET, y1 - INSET)))
        sq = square(item)
        sq.save(os.path.join(OUT, f'{item_id}.png'), optimize=True)
        print('wrote', f'{OUT}/{item_id}.png')
        if item_id in SEE_THROUGH:
            # Light pixels (lens tint and glare) keep only a little opacity.
            a = np.array(sq)
            light = (a[..., :3].min(axis=2) > 150) & (a[..., 3] > 0)
            a[light, 3] = np.minimum(a[light, 3], SEE_THROUGH[item_id])
            Image.fromarray(a).save(os.path.join(OUT, f'{item_id}-worn.png'), optimize=True)
            print('wrote', f'{OUT}/{item_id}-worn.png')

    # Index every item image in the folder (art for items cut earlier stays).
    ids = sorted(f[:-4] for f in os.listdir(OUT) if f.endswith('.png') and not f.endswith('-worn.png'))
    worn = sorted(f[:-9] for f in os.listdir(OUT) if f.endswith('-worn.png'))
    lines = ['// Generated by scripts/cut-items.py - do not hand-edit.',
             '// Item art, one transparent 256x256 PNG per item id.',
             "import type { ImageSourcePropType } from 'react-native';",
             '',
             'export const ITEM_ART: Record<string, ImageSourcePropType> = {']
    for item_id in ids:
        lines.append(f"  {item_id}: require('./items/{item_id}.png'),")
    lines += ['};', '',
              '/** How an item looks worn on a portrait, where that differs from its icon. */',
              'export const ITEM_WORN: Record<string, ImageSourcePropType> = {']
    for item_id in worn:
        lines.append(f"  {item_id}: require('./items/{item_id}-worn.png'),")
    lines += ['};', '',
              '/** Where the item itself sits inside its square art: [x0, y0, x1, y1] as fractions. */',
              'export const ITEM_BOX: Record<string, [number, number, number, number]> = {']
    for item_id in ids:
        bb = Image.open(os.path.join(OUT, f'{item_id}.png')).getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()
        lines.append(f"  {item_id}: [{', '.join(f'{v / SIZE:.3f}' for v in bb)}],")
    lines += ['};', '']
    open('src/assets/items.ts', 'w').write('\n'.join(lines))
    print('wrote src/assets/items.ts')


if __name__ == '__main__':
    main()
