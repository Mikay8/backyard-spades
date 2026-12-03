#!/usr/bin/env python3
"""Cut character art into one square portrait per expression.

Each picture in src/assets/images/ holds four busts of one character:
  - 'strip': four side by side, in the order happy, neutral, sad, angry
  - 'grid':  a 2x2 grid — neutral, happy (top row), sad, angry (bottom row)
For each bust this script removes the background (real transparency, or a
white / checkerboard background), crops all four the same way, and places
them bottom-aligned on that character's striped backdrop. It writes
src/assets/portraits/<stem>-<happy|neutral|wince|angry>.png ('wince' is the
sad face), then regenerates src/assets/portraits.ts from every portrait in
that folder (so the neighbours' portraits, whose source art is gone, stay).

To add or redraw a character: put the picture in src/assets/images/, add it
to CAST, then run from the repo root:  python3 scripts/cut-portraits.py
Needs Pillow and numpy.
"""
import os
import re
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SRC = 'src/assets/images'
OUT = 'src/assets/portraits'
SIZE = 256

# file -> (portrait stem, layout, backdrop). The backdrop is the stripe
# colours, (dark, light): each character keeps the colours of the partner slot
# they took over. A single colour gets a lighter stripe made from it.
CAST = {
    'grandma2.png': ('grandma', 'strip', ((59, 122, 106), (72, 131, 116))),
    'mikayla.png': ('mikayla', 'strip', ((138, 59, 59), (146, 72, 72))),
    'derek.png': ('derek', 'strip', ((47, 111, 138), (61, 121, 146))),
    'kendall.png': ('kendall', 'strip', ((106, 122, 47), (116, 131, 61))),
    'milo.png': ('milo', 'grid', ((90, 59, 138), (101, 72, 146))),
    'sandra.png': ('sandra', 'strip', ((59, 91, 140), (72, 102, 148))),
    'carol2.png': ('carol', 'strip', ((122, 59, 92), (131, 72, 103))),
    'mae.png': ('mae', 'grid', ((176, 112, 47), (181, 122, 61))),
    'grandpa.png': ('grandpa', 'strip', ((58, 90, 122), (71, 101, 131))),
    # Neighbours (opponents): Gus, Rita, Bea, Ray. Backdrop given as a colour
    # (their old painted background), drawn in the same stripes.
    'gus.png': ('gus', 'strip', (45, 65, 92)),
    'rita.png': ('rita', 'strip', (94, 65, 97)),
    'bea.png': ('bea', 'strip', (103, 42, 53)),
    'ray.png': ('ray', 'strip', (57, 72, 97)),
}
LAYOUTS = {
    'strip': [((0, 0), 'happy'), ((1, 0), 'neutral'), ((2, 0), 'wince'), ((3, 0), 'angry')],
    'grid': [((0, 0), 'neutral'), ((1, 0), 'happy'), ((0, 1), 'wince'), ((1, 1), 'angry')],
}
GRID_SIZE = {'strip': (4, 1), 'grid': (2, 2)}

# Background showing through closed shapes (the fill from the edges can't
# reach it): points inside each hole, in the source picture's per-bust cell.
HOLES = {
    'grandma': [(136, 453), (411, 453)],  # inside her hoop earrings
}

def require_sources(files):
    missing = [f for f in files if not os.path.exists(os.path.join(SRC, f))]
    if missing:
        print(f"Source art missing from {SRC}/: {', '.join(missing)}", file=sys.stderr)
        sys.exit(1)


def backdrop(colour):
    """Vertical stripes at SIZE: 2 light columns then 6 dark, repeated (in the
    40px grid the old pixel-art portraits used). `colour` is (dark, light), or
    one colour that gets a lighter stripe made from it."""
    if isinstance(colour[0], int):
        dark, light = colour, tuple(min(255, v + 12) for v in colour)
    else:
        dark, light = colour
    row = Image.new('RGBA', (40, 1))
    for x in range(40):
        row.putpixel((x, 0), (light if x % 8 < 2 else dark) + (255,))
    return row.resize((40, 40), Image.NEAREST).resize((SIZE, SIZE), Image.NEAREST)


def clear_bg(im, holes=()):
    """Transparent background. Keeps the picture's own transparency; otherwise
    clears a white / light-grey checkerboard (or black) background reachable from the
    top and the upper sides. (Not from the bottom: white shirts run off the
    bottom edge and would be eaten.) Thin light gaps can't leak the fill into
    a figure: candidates are eroded before the fill and grown back after."""
    im = im.convert('RGBA')
    a = np.array(im)
    if (a[..., 3] < 10).mean() > 0.05:
        return im  # already transparent
    rgb = a[..., :3].astype(int)
    if rgb[:4, :4].max() < 40:
        # Black background: near-black only, and a wider guard, because dark
        # hair and outlines run right up to it.
        cand = rgb.max(axis=2) <= 12
        k = 9
    else:
        cand = (rgb.min(axis=2) > 175) & (rgb.max(axis=2) - rgb.min(axis=2) < 30)
        k = 5
    mask = Image.fromarray((cand * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(k)).copy()
    w, h = mask.size
    seeds = [(x, 0) for x in range(w)] + [(x, y) for y in range(int(h * 0.6)) for x in (0, w - 1)] + list(holes)
    for pt in seeds:
        if mask.getpixel(pt) == 255:
            ImageDraw.floodfill(mask, pt, 128)
    core = Image.fromarray(((np.array(mask) == 128) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(k))
    bg = (np.array(core) == 255) & cand
    a[bg, 3] = 0
    out = Image.fromarray(a)
    # Soften the cut edge a touch.
    alpha = out.getchannel('A').filter(ImageFilter.GaussianBlur(0.6))
    out.putalpha(alpha)
    return out


def trim_bottom(cell):
    """Drop empty rows (all background) off the bottom of a cell, so a bust
    whose bottom edge has no outline ends at the cell's edge and the
    background fill can't come up into it from below."""
    a = np.array(cell.convert('RGBA')).astype(int)
    rgb, al = a[..., :3], a[..., 3]
    light = (rgb.min(axis=2) > 175) & (rgb.max(axis=2) - rgb.min(axis=2) < 30)
    # Treat black as empty only when the background itself is black.
    black_bg = al[:4, :4].min() > 200 and rgb[:4, :4].max() < 40
    empty = (al < 10) | (rgb.max(axis=2) <= 12 if black_bg else light)
    rows = np.nonzero(~empty.all(axis=1))[0]
    return cell.crop((0, 0, cell.width, int(rows.max()) + 1)) if len(rows) else cell


def cut_character(file, stem, layout, colour):
    src = Image.open(os.path.join(SRC, file)).convert('RGBA')
    cols, rows = GRID_SIZE[layout]
    W, H = src.size
    cw, ch = W // cols, H // rows
    figs = []
    for (cx, cy), mood in LAYOUTS[layout]:
        # Each bust on its own: trim the empty bottom, then clear the background.
        cell = clear_bg(trim_bottom(src.crop((cx * cw, cy * ch, (cx + 1) * cw, (cy + 1) * ch))), HOLES.get(stem, ()))
        box = cell.getchannel('A').point(lambda v: 255 if v > 40 else 0).getbbox()
        figs.append((mood, cell.crop(box)))
    fw = max(f.width for _, f in figs)
    fh = max(f.height for _, f in figs)
    # Same scale for all four, so the face doesn't jump between moods.
    scale = min(SIZE * 0.92 / fh, SIZE * 0.96 / fw)
    for mood, fig in figs:
        fig = fig.resize((round(fig.width * scale), round(fig.height * scale)), Image.LANCZOS)
        canvas = backdrop(colour).copy()
        canvas.alpha_composite(fig, ((SIZE - fig.width) // 2, SIZE - fig.height))
        canvas.convert('RGB').save(os.path.join(OUT, f'{stem}-{mood}.png'), optimize=True)
    print(f'{stem}: {len(figs)} expressions, scale {scale:.3f}')


def write_index():
    """portraits.ts: every <stem>-<mood>.png in the portraits folder."""
    names = sorted(f[:-4] for f in os.listdir(OUT) if re.fullmatch(r'[\w-]+-(happy|neutral|wince|angry)\.png', f))
    lines = ['// Generated by scripts/cut-portraits.py - do not hand-edit.',
             '// Character portraits, one per expression (wince = sad, angry). Characters',
             '// not listed here fall back to Biscuit (see Avatar in components/ui.tsx).',
             "import type { ImageSourcePropType } from 'react-native';",
             '',
             'export const PORTRAITS: Record<string, ImageSourcePropType> = {']
    for n in names:
        lines.append(f"  '{n}': require('./portraits/{n}.png'),")
    lines += ['};', '']
    open('src/assets/portraits.ts', 'w').write('\n'.join(lines))
    print(f'wrote src/assets/portraits.ts ({len(names)} portraits)')


if __name__ == '__main__':
    require_sources(list(CAST))
    os.makedirs(OUT, exist_ok=True)
    for file, (stem, layout, colour) in CAST.items():
        cut_character(file, stem, layout, colour)
    write_index()
