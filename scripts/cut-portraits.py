#!/usr/bin/env python3
"""Cut character art into one square portrait per expression.

Each picture in src/assets/images/ holds four busts of one character:
  - 'strip': four side by side, in the order happy, neutral, sad, angry
  - 'grid':  a 2x2 grid — neutral, happy (top row), sad, angry (bottom row)
  - 'grid-hn': a 2x2 grid — happy, neutral (top row), sad, angry (bottom row)
A sheet (SHEETS below) holds many characters, one row each: four framed
panels, already on their own painted backdrop, in the order neutral, happy,
sad, angry. Panels are found by the sheet's plain border colour and are only
cropped and scaled to SIZE (no background removal).
For each bust this script removes the background (real transparency, or a
white / checkerboard background), crops all four the same way, and places
them bottom-aligned on that character's striped backdrop. It writes
src/assets/portraits/<stem>-<happy|neutral|wince|angry>.png ('wince' is the
sad face), then regenerates src/assets/portraits.ts from every portrait in
that folder (so the neighbours' portraits, whose source art is gone, stay).

To add or redraw a character: put the picture in src/assets/images/, add it
to CAST (or SHEETS), then run from the repo root:  python3 scripts/cut-portraits.py
Pictures not in src/assets/images/ are skipped; their portraits stay as cut.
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

# file -> (portrait stem, layout, backdrop[, eyes]). The backdrop is the
# stripe colours, (dark, light): each character keeps the colours of the
# partner slot they took over. A single colour gets a lighter stripe made from it.
# `eyes` is (centre x, eye line y, distance between the eyes) on the neutral
# bust, in pixels of its cell: with it, every bust is scaled and placed so the
# eyes land on EYE_LINE at EYE_GAP apart — the same head size and position in
# every portrait. Where eyes sit unusually wide or close for the head, the
# gap given is the one that makes the head the same size as everyone else's
# (src/constants/itemPlacement.ts has each face's real eye gap). An optional
# fourth value moves that bust's eye line (default EYE_LINE).
CAST = {
    # The people cast (Dec 8 2026): everyone but Milo. The eight partners keep
    # the slots (stats, rank, price) of the animals they replaced; Mary, who
    # first took Biscuit's slot, moved over to the neighbours for the Old Man.
    'nick.png': ('nick', 'strip-n', (34, 92, 62), (282, 275, 125)),
    'OldMan.png': ('oldman', 'strip-n', (19, 119, 105), (270, 323, 108)),
    'theluchador.png': ('luchador', 'strip-n', (47, 111, 138), (260, 282, 111)),  # the mask's eye holes sit wide: sized as if 111
    'SparrowMan.png': ('sparrowman', 'strip-n', (106, 122, 47), (269, 290, 108)),
    'PrivateEye.png': ('privateeye', 'strip-n', (138, 59, 59), (271, 300, 97)),
    # Framed wider and higher than the rest so Bronco, in her arms, isn't cut off.
    'Becky&Bronco.png': ('becky', 'strip-n', (59, 91, 140), (268, 300, 130, 0.38)),
    'littleKay.png': ('kay', 'strip-n', (214, 162, 58), (272, 343, 123)),
    'MsCheryl.png': ('cheryl', 'strip-n', (88, 60, 135), (292, 289, 128)),
    # The Monster (Dec 8 2026): the rank-50 partner, every stat maxed.
    'theMonster.png': ('monster', 'strip-n', (120, 150, 96), (270, 355, 120)),
    # Neighbours. Sandra (the prosecutor art) was a partner until Dec 8.
    'TheProsecutor.png': ('sandra', 'strip-n', (196, 118, 44), (272, 308, 117)),
    'Mary.png': ('mary', 'strip-n', (150, 78, 98), (264, 329, 118)),
    'jane.png': ('jane', 'strip-n', (109, 165, 210), (262, 320, 111)),
    'MailWoman.png': ('mailwoman', 'strip-n', (40, 110, 70), (273, 280, 99)),
    'ken.png': ('ken', 'strip-n', (196, 92, 78), (190, 452, 94)),
    'george.png': ('george', 'strip-n', (149, 168, 125), (276, 238, 99)),  # close-set eyes: sized as if 99
}
# Where the eyes go in a portrait cut with `eyes`, as fractions of its side.
EYE_LINE = 0.46
EYE_GAP = 0.2
# Sheets of several characters: file -> portrait stems, one per row, top down.
SHEETS = {}
SHEET_ORDER = ['neutral', 'happy', 'wince', 'angry']
LAYOUTS = {
    'strip': [((0, 0), 'happy'), ((1, 0), 'neutral'), ((2, 0), 'wince'), ((3, 0), 'angry')],
    'grid': [((0, 0), 'neutral'), ((1, 0), 'happy'), ((0, 1), 'wince'), ((1, 1), 'angry')],
    'grid-hn': [((0, 0), 'happy'), ((1, 0), 'neutral'), ((0, 1), 'wince'), ((1, 1), 'angry')],
    'strip-n': [((0, 0), 'neutral'), ((1, 0), 'happy'), ((2, 0), 'wince'), ((3, 0), 'angry')],
}
GRID_SIZE = {'strip': (4, 1), 'grid': (2, 2), 'grid-hn': (2, 2), 'strip-n': (4, 1)}

# Background showing through closed shapes (the fill from the edges can't
# reach it): points inside each hole, in the source picture's per-bust cell.
HOLES = {
    'grandma': [(136, 453), (411, 453)],  # inside her hoop earrings
    'kay': [(441, 290)],  # between her right braid and her face
}

def present(files):
    """The files found in SRC; the rest are reported and skipped."""
    missing = [f for f in files if not os.path.exists(os.path.join(SRC, f))]
    if missing:
        print(f"Skipping (not in {SRC}/): {', '.join(missing)}", file=sys.stderr)
    return [f for f in files if f not in missing]


def runs(flags):
    """(start, end) of each run of True values."""
    out, start = [], None
    for i, f in enumerate(list(flags) + [False]):
        if f and start is None:
            start = i
        elif not f and start is not None:
            out.append((start, i))
            start = None
    return out


def cut_sheet(file, stems):
    """One row of framed panels per character, found against the border colour."""
    src = Image.open(os.path.join(SRC, file)).convert('RGB')
    a = np.array(src).astype(int)
    art = np.abs(a - a[0, 0]).sum(axis=2) > 30  # anything not the border colour
    cols = runs(art.mean(axis=0) > 0.5)
    rows = runs(art.mean(axis=1) > 0.5)
    if len(cols) != len(SHEET_ORDER) or len(rows) != len(stems):
        sys.exit(f'{file}: found {len(rows)}x{len(cols)} panels, expected {len(stems)}x{len(SHEET_ORDER)}')
    for stem, (y0, y1) in zip(stems, rows):
        for mood, (x0, x1) in zip(SHEET_ORDER, cols):
            panel = src.crop((x0, y0, x1, y1)).resize((SIZE, SIZE), Image.LANCZOS)
            panel.save(os.path.join(OUT, f'{stem}-{mood}.png'), optimize=True)
        print(f'{stem}: {len(cols)} expressions from {file}')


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


def cell_edges(src, n, axis):
    """Edges of n equal-ish cells along x (axis 0) or y (axis 1). Each split
    goes in the middle of the empty band (all background colour) nearest the
    equal split, so a bust that pokes over the halfway line (ear tips) stays
    in its own cell. Falls back to the equal split when there is no gap."""
    a = np.array(src.convert('RGB')).astype(int)
    bg = np.abs(a - a[2, 2]).max(axis=2) <= 12
    empty = bg.all(axis=0) if axis == 0 else bg.all(axis=1)
    size = len(empty)
    edges = [0]
    for k in range(1, n):
        mid = size * k // n
        gaps = [(s0, e0) for s0, e0 in runs(empty) if 0 < s0 and e0 < size]
        if gaps:
            s0, e0 = min(gaps, key=lambda g: abs((g[0] + g[1]) // 2 - mid))
            if abs((s0 + e0) // 2 - mid) < size // (2 * n):
                mid = (s0 + e0) // 2
        edges.append(mid)
    return edges + [size]


def cut_character(file, stem, layout, colour, eyes=None):
    src = Image.open(os.path.join(SRC, file)).convert('RGBA')
    cols, rows = GRID_SIZE[layout]
    W, H = src.size
    xs = cell_edges(src, cols, axis=0)
    ys = cell_edges(src, rows, axis=1)
    cells = []
    for (cx, cy), mood in LAYOUTS[layout]:
        # Each bust on its own: trim the empty bottom, then clear the background.
        cells.append((mood, clear_bg(trim_bottom(src.crop((xs[cx], ys[cy], xs[cx + 1], ys[cy + 1]))), HOLES.get(stem, ()))))
    if eyes:
        # Eyes on EYE_LINE, EYE_GAP apart; the same move for all four busts
        # (they share one pose, so the face doesn't jump between moods).
        ex, ey, gap = eyes[:3]
        line = eyes[3] if len(eyes) > 3 else EYE_LINE
        scale = SIZE * EYE_GAP / gap
        for mood, cell in cells:
            fig = cell.resize((round(cell.width * scale), round(cell.height * scale)), Image.LANCZOS)
            canvas = backdrop(colour).copy()
            layer = Image.new('RGBA', (SIZE, SIZE))
            layer.paste(fig, (round(SIZE / 2 - ex * scale), round(SIZE * line - ey * scale)))
            canvas.alpha_composite(layer)
            canvas.convert('RGB').save(os.path.join(OUT, f'{stem}-{mood}.png'), optimize=True)
        print(f'{stem}: {len(cells)} expressions, scale {scale:.3f}')
        return
    figs = []
    for mood, cell in cells:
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
             '// not listed here fall back to Mary (see Avatar in components/ui.tsx).',
             "import type { ImageSourcePropType } from 'react-native';",
             '',
             'export const PORTRAITS: Record<string, ImageSourcePropType> = {']
    for n in names:
        lines.append(f"  '{n}': require('./portraits/{n}.png'),")
    lines += ['};', '']
    open('src/assets/portraits.ts', 'w').write('\n'.join(lines))
    print(f'wrote src/assets/portraits.ts ({len(names)} portraits)')


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for file in present(list(CAST)):
        cut_character(file, *CAST[file])
    for file in present(list(SHEETS)):
        cut_sheet(file, SHEETS[file])
    write_index()
