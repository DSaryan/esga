"""Cut real flower photos out of their backgrounds into one atlas for the 3D decor.

    python scripts/flower_atlas.py <photo-folder> public/tex/flowers.png

Each cell is one flower head, centred, in grey (luminance only) with a soft
alpha edge, so the app can tint it to any theme colour. Cells, left to right:
4 roses (photographed on dark backgrounds) then 3 marigolds (cut from foliage
by colour). See public/tex/SOURCES.md for where each photo comes from.
Needs numpy, pillow, scipy.
"""
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

CELL = 512
# file stem -> how to separate the flower from its background
ROSES = ['1ce336fe', 'dc3cb2d3', 'd50f4bdb', '8cf49a4e']
MARIGOLDS = ['4629d3f3', '7c519f8d', 'cc1a0b3a']


def srgb_to_lin(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def largest(mask):
    lab, n = ndimage.label(mask)
    if n == 0:
        return mask
    sizes = ndimage.sum(mask, lab, range(1, n + 1))
    return lab == (1 + int(np.argmax(sizes)))


def rose_mask(rgb):
    # Background: the median colour round the border. Flower: clearly different from it.
    h, w, _ = rgb.shape
    border = np.concatenate([rgb[:8].reshape(-1, 3), rgb[-8:].reshape(-1, 3), rgb[:, :8].reshape(-1, 3), rgb[:, -8:].reshape(-1, 3)])
    bg = np.median(border, axis=0)
    d = np.linalg.norm(rgb - bg, axis=2)
    soft = np.clip((d - 0.10) / 0.12, 0, 1)
    hard = largest(ndimage.binary_fill_holes(soft > 0.5))
    hard = ndimage.binary_opening(hard, iterations=2)
    return largest(hard), soft


def marigold_mask(rgb):
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx, mn = rgb.max(2), rgb.min(2)
    sat = (mx - mn) / np.maximum(mx, 1e-3)
    # warm (orange/yellow): red high, blue low, red >= green
    warm = (r > 0.45) & (b < 0.45 * r) & (r >= g * 0.95) & (sat > 0.45)
    hard = ndimage.binary_closing(warm, iterations=3)
    hard = ndimage.binary_fill_holes(hard)
    hard = ndimage.binary_opening(hard, iterations=3)
    # the biggest head nearest the middle of the photo
    lab, n = ndimage.label(hard)
    h, w = hard.shape
    best, score = None, -1
    for i in range(1, n + 1):
        m = lab == i
        a = m.sum()
        if a < 2000:
            continue
        cy, cx = ndimage.center_of_mass(m)
        s = a / (1 + ((cx - w / 2) ** 2 + (cy - h / 2) ** 2) / (w * h * 0.05))
        if s > score:
            best, score = m, s
    return best, best.astype(np.float32)


def cell(path, kind):
    rgb = np.asarray(Image.open(path).convert('RGB'), dtype=np.float32) / 255
    hard, soft = rose_mask(rgb) if kind == 'rose' else marigold_mask(rgb)
    # Soft edge: the filled outline feathered by ~2px (dark petals inside stay opaque: they are shadow).
    edge = ndimage.gaussian_filter(ndimage.binary_erosion(hard, iterations=1).astype(np.float32), 1.5)
    alpha = np.clip(edge, 0, 1)
    ys, xs = np.where(hard)
    cy, cx = (ys.min() + ys.max()) / 2, (xs.min() + xs.max()) / 2
    half = max(ys.max() - ys.min(), xs.max() - xs.min()) / 2 * 1.04
    lin = srgb_to_lin(rgb)
    lum = lin @ np.array([0.2126, 0.7152, 0.0722])
    # Normalise: the bright petals reach ~0.95 (linear), so the tint sets the colour.
    ref = np.percentile(lum[hard], 92)
    lum = np.clip(lum / max(ref, 1e-3) * 0.95, 0, 1)
    gray = (np.where(lum <= 0.0031308, lum * 12.92, 1.055 * lum ** (1 / 2.4) - 0.055) * 255).astype(np.uint8)
    rgba = np.dstack([gray, gray, gray, (alpha * 255).astype(np.uint8)])
    img = Image.fromarray(rgba, 'RGBA')
    box = (int(cx - half), int(cy - half), int(cx + half), int(cy + half))
    return img.crop(box).resize((CELL, CELL), Image.LANCZOS)


def main(folder, out):
    cells = [cell(f'{folder}/{s}.jpg', 'rose') for s in ROSES] + [cell(f'{folder}/{s}.jpg', 'marigold') for s in MARIGOLDS]
    atlas = Image.new('RGBA', (CELL * len(cells), CELL), (128, 128, 128, 0))
    for i, c in enumerate(cells):
        atlas.paste(c, (i * CELL, 0))
    atlas.save(out, optimize=True)
    print(f'{out}: {len(cells)} cells ({len(ROSES)} roses, {len(MARIGOLDS)} marigolds)')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
