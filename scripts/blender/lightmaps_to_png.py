"""Convert baked float lightmaps (.npy) to web PNGs.

Each PNG stores irradiance / SCALE, sRGB-encoded, so values up to SCALE fit in
8 bits; the app sets lightMapIntensity = SCALE. A light edge-aware blur removes
bake noise (lighting is low-frequency; the bake margin keeps islands apart).
Usage: python lightmaps_to_png.py public/models [SCALE]
"""
import sys

import numpy as np
from PIL import Image, ImageFilter

out = sys.argv[1]
SCALE = float(sys.argv[2]) if len(sys.argv) > 2 else 4.0
src = sys.argv[3] if len(sys.argv) > 3 else out  # folder holding the .npy files
for g in ('floor', 'walls', 'ceiling'):
    a = np.load(f'{src}/br1-lm-{g}.npy').astype(np.float32)
    print(g, 'p50 %.3f p99 %.3f max %.3f' % (np.percentile(a, 50), np.percentile(a, 99), a.max()))
    a = np.clip(a / SCALE, 0, 1)
    srgb = np.where(a <= 0.0031308, a * 12.92, 1.055 * np.power(a, 1 / 2.4) - 0.055)
    im = Image.fromarray((srgb * 255 + 0.5).astype(np.uint8))
    im = im.filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.GaussianBlur(1.2))
    im.save(f'{out}/br1-lm-{g}.png', optimize=True)
