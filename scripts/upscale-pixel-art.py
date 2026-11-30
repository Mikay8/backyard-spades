#!/usr/bin/env python3
"""Pre-scale the small pixel-art images so they stay crisp on phones.

On web, Pix draws images with CSS `image-rendering: pixelated`, but iOS and
Android ignore that and smooth-scale a 9-40px image up to screen size, which
blurs it. This rewrites every embedded PNG in src/assets/images.ts and
src/assets/overlays.ts that is smaller than TARGET px with a nearest-neighbour
enlargement (whole-number factor), so phones only ever scale it down a little.
Already-large images (like the app icon) are left alone. Safe to re-run: an
image already at or above TARGET is skipped.

Run from the repo root:  python3 scripts/upscale-pixel-art.py   (needs Pillow)
"""
import base64, io, re
from PIL import Image

TARGET = 512
# Images drawn wide get more: the backyard scene fills the screen width
# (up to 432pt, about 1300px on a 3x phone).
TARGETS = {'IMG_scene': 1560}
FILES = ['src/assets/images.ts', 'src/assets/overlays.ts']
URI = re.compile(r"(\w+)?(: string = |': )?'data:image/png;base64,([A-Za-z0-9+/=]+)'")

def upscale(match):
    name, sep, b64 = match.group(1), match.group(2) or '', match.group(3)
    target = TARGETS.get(name, TARGET)
    raw = base64.b64decode(b64)
    im = Image.open(io.BytesIO(raw))
    w, h = im.size
    if max(w, h) >= target:
        return match.group(0)
    # Already-enlarged images are exact multiples of the original, so a
    # nearest-neighbour step up keeps every pixel block square.
    k = -(-target // max(w, h))  # ceil
    out = io.BytesIO()
    im.resize((w * k, h * k), Image.NEAREST).save(out, 'PNG', optimize=True)
    upscale.count += 1
    return (name or '') + sep + "'data:image/png;base64," + base64.b64encode(out.getvalue()).decode() + "'"

for path in FILES:
    upscale.count = 0
    src = open(path).read()
    open(path, 'w').write(URI.sub(upscale, src))
    print(f'{path}: enlarged {upscale.count} images')
