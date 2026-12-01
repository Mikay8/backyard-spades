#!/usr/bin/env python3
"""Cut the item icon sheets into one transparent PNG per item.

src/assets/images/icon1.png and icon2.png are grids of item art on a purple
background with light dividers. For each cell this script:
  - removes the purple background reachable from the cell's edge (so purple
    *inside* an item, like tinted lenses or the mirror glass, is kept),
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
OUT = 'src/assets/items'
SIZE = 256
TOL = 70        # colour distance from the cell's purple still counted as background
INSET = 8       # skip the divider lines around each cell
PAD = 0.06      # empty margin around the item, as a share of the square

# (sheet, (x0, y0, x1, y1)) for each item id. Cells come from the divider lines.
CELLS = {
    'nose':     ('icon1.png', (0, 0, 512, 512)),
    'glasses':  ('icon1.png', (512, 0, 1024, 512)),
    'stache':   ('icon1.png', (1024, 0, 1536, 512)),
    'lemonade': ('icon1.png', (0, 512, 768, 1024)),
    'notebook': ('icon1.png', (768, 512, 1536, 1024)),
    'chicken':  ('icon2.png', (0, 0, 512, 512)),
    'shades':   ('icon2.png', (512, 0, 1024, 512)),
    'tongs':    ('icon2.png', (1024, 0, 1536, 512)),
    # The sun hat has its own picture (front view, drawn to sit on a head).
    'sunhat':   ('sunhat.png', (0, 0, 1536, 1024)),
    'clover':   ('icon2.png', (512, 512, 1024, 1024)),
    'mirror':   ('icon2.png', (1024, 512, 1536, 1024)),
}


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


def clear_lenses(im: Image.Image) -> Image.Image:
    """Make the purple lens areas of the glasses transparent (frame, outline
    and flowers stay). Lenses are the big purple regions: blue well above
    green, which the brown/gold frame and black outline never are."""
    im = im.convert('RGBA')
    a = np.array(im).astype(int)
    r, g, b, al = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    purple = (al > 0) & (b > g + 15) & (b >= r - 10)
    # Label purple regions with flood fills; keep only the big ones (the lenses).
    lab = Image.fromarray((purple * 255).astype(np.uint8)).copy()
    lens = np.zeros(purple.shape, bool)
    for y, x in zip(*np.nonzero(purple)):
        if lab.getpixel((int(x), int(y))) != 255:
            continue
        ImageDraw.floodfill(lab, (int(x), int(y)), 100)
        region = np.array(lab) == 100
        if region.sum() > 400:
            lens |= region
        lab = Image.fromarray(np.where(region, 0, np.array(lab)).astype(np.uint8)).copy()
    # Soften the cut so the rim edge isn't jagged.
    cut_alpha = Image.fromarray((lens * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))
    a[..., 3] = np.clip(al - np.array(cut_alpha).astype(int), 0, 255)
    return Image.fromarray(a.astype(np.uint8))


def main() -> None:
    os.makedirs(OUT, exist_ok=True)
    sheets = {}
    for item_id, (sheet, (x0, y0, x1, y1)) in CELLS.items():
        if sheet not in sheets:
            sheets[sheet] = Image.open(os.path.join(SRC, sheet)).convert('RGBA')
        cell = sheets[sheet].crop((x0 + INSET, y0 + INSET, x1 - INSET, y1 - INSET))
        square(cut(cell)).save(os.path.join(OUT, f'{item_id}.png'), optimize=True)
        print('wrote', f'{OUT}/{item_id}.png')

    # Worn versions: how an item looks on a portrait, where that differs from
    # the shop icon. Glasses lose their tinted lenses so the eyes show through.
    worn = {'glasses': clear_lenses(Image.open(os.path.join(OUT, 'glasses.png')))}
    for item_id, im in worn.items():
        im.save(os.path.join(OUT, f'{item_id}-worn.png'), optimize=True)
        print('wrote', f'{OUT}/{item_id}-worn.png')

    lines = ['// Generated by scripts/cut-items.py - do not hand-edit.',
             '// Item art, one transparent 256x256 PNG per item id.',
             "import type { ImageSourcePropType } from 'react-native';",
             '',
             'export const ITEM_ART: Record<string, ImageSourcePropType> = {']
    for item_id in sorted(CELLS):
        lines.append(f"  {item_id}: require('./items/{item_id}.png'),")
    lines += ['};', '',
              '/** How an item looks worn on a portrait, where that differs from its icon. */',
              'export const ITEM_WORN: Record<string, ImageSourcePropType> = {']
    for item_id in sorted(worn):
        lines.append(f"  {item_id}: require('./items/{item_id}-worn.png'),")
    lines += ['};', '',
              '/** Where the item itself sits inside its square art: [x0, y0, x1, y1] as fractions. */',
              'export const ITEM_BOX: Record<string, [number, number, number, number]> = {']
    for item_id in sorted(CELLS):
        box = Image.open(os.path.join(OUT, f'{item_id}.png')).getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()
        lines.append(f"  {item_id}: [{', '.join(f'{v / SIZE:.3f}' for v in box)}],")
    lines += ['};', '']
    open('src/assets/items.ts', 'w').write('\n'.join(lines))
    print('wrote src/assets/items.ts')


if __name__ == '__main__':
    main()
