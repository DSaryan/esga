"""
Decorate the real hotel photo "Ballroom - Cluster Setup (2)" with a theme:
recolour the table linen (keeping every fold and highlight from the photo) and
composite the theme's centrepieces, rendered in Blender from the photo's own
camera (scripts/blender/centrepieces_overlay.py).

  python scripts/photo_decor_cluster.py <photo.jpg> <centrepieces.png> <linen #hex> <fold floor> <out.jpg>

Chair covers stay white, as the hotel dresses them for every theme.
"""
import math
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, __file__.rsplit('/', 1)[0])
from photo_theme_recolor import recolor  # noqa: E402

# Round tables fitted on the photo: cx, top ellipse (cy, a, b), floor ellipse (cy, a, b).
# The cloth silhouette is the hull of the two ellipses.
TABLES = [
    (1267, (727, 150, 22), (893, 157, 26)),  # main table
    (857, (675, 88, 12), (762, 90, 13)),  # left
    (1671, (666, 100, 11), (737, 101, 12)),  # right back
    (1296, (667, 80, 9), (760, 82, 10)),  # middle back, behind the main table
]
# Chairs standing in front of a cloth (left out of the linen mask).
FRONT_CHAIRS = [
    [(1352, 702), (1540, 702), (1540, 995), (1352, 995)],  # main table, front right
    [(990, 670), (1114, 670), (1114, 885), (990, 885)],  # main table, front left
    [(852, 648), (952, 648), (952, 800), (852, 800)],  # left table, front
    [(1736, 636), (1830, 636), (1830, 760), (1736, 760)],  # right-back table, right
    [(1145, 630), (1219, 630), (1219, 704), (1145, 704)],  # middle-back table, left
]


def _hull(pts):
    pts = sorted(set(pts))
    cr = lambda o, a, b: (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lo, up = [], []
    for p in pts:
        while len(lo) >= 2 and cr(lo[-2], lo[-1], p) <= 0:
            lo.pop()
        lo.append(p)
    for p in reversed(pts):
        while len(up) >= 2 and cr(up[-2], up[-1], p) <= 0:
            up.pop()
        up.append(p)
    return lo[:-1] + up[:-1]


def table_outline(cx, top, bottom):
    pts = []
    for cy, a, b in (top, bottom):
        pts += [(round(cx + a * math.cos(t / 90 * math.pi), 1), round(cy + b * math.sin(t / 90 * math.pi), 1)) for t in range(180)]
    return _hull(pts)


def linen_mask(im):
    poly = Image.new('L', im.size, 0)
    d = ImageDraw.Draw(poly)
    for t in TABLES:
        d.polygon(table_outline(*t), fill=255)
    for c in FRONT_CHAIRS:
        d.polygon(c, fill=0)
    a = np.asarray(im, float) / 255
    mx, mn = a.max(2), a.min(2)
    sat = (mx - mn) / np.maximum(mx, 1e-3)
    cloth = (mx > 0.38) & (sat < 0.34)  # white linen, not bottles, labels or flowers
    m = np.asarray(poly, float) / 255 * cloth
    m = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(1.2))
    return np.asarray(m, float) / 255


def main():
    src, overlay, col, floor, out = sys.argv[1:6]
    im = Image.open(src).convert('RGB')
    themed = recolor(im, linen_mask(im), col, float(floor)) if col != 'none' else im
    cp = Image.open(overlay).convert('RGBA')
    Image.alpha_composite(themed.convert('RGBA'), cp).convert('RGB').save(out, quality=93)


if __name__ == '__main__':
    main()
