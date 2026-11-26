"""Apply theme colours to fabric in a real hotel photo while keeping the
photo's own folds, shading and highlights (luminance-preserving recolour)."""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

def build_mask(im):
    W, H = im.size
    a = np.asarray(im, float) / 255
    mx, mn = a.max(2), a.min(2)
    s = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    dark = (mx < 0.42) & (s < 0.38)
    region = Image.new('L', (W, H), 0); d = ImageDraw.Draw(region)
    d.rectangle([0, 742, W, H], fill=255)
    for poly in ([(790, 978), (1225, 978), (1400, 1205), (595, 1205)],
                 [(560, 1195), (1440, 1195), (1500, 1265), (500, 1265)],
                 [(900, 740), (1110, 740), (1225, 980), (790, 980)],
                 [(800, 738), (1210, 738), (1210, 800), (800, 800)],       # stage front
                 [(510, 1262), (1500, 1262), (1500, H), (510, H)]):         # rug in the foreground
        d.polygon(poly, fill=0)
    m = dark & (np.asarray(region) > 0)
    img = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.MaxFilter(3))
    return np.asarray(img.filter(ImageFilter.GaussianBlur(1.2)), float) / 255

def recolor(im, mask, hexcol, floor):
    """floor: how bright the deepest fold gets (0..1) relative to the target colour."""
    a = np.asarray(im, float) / 255
    Y = a @ np.array([0.2126, 0.7152, 0.0722])
    sel = mask > 0.5
    lo, hi = np.percentile(Y[sel], 2), np.percentile(Y[sel], 99.5)
    n = np.clip((Y - lo) / (hi - lo), 0, 1)
    shade = floor + (1 - floor) * n ** 0.8           # keep folds and highlights
    t = np.array([int(hexcol[i:i + 2], 16) for i in (1, 3, 5)], float) / 255
    out = shade[..., None] * t[None, None, :]
    out = np.clip(out + (a - Y[..., None]) * 0.0, 0, 1)
    blend = a * (1 - mask[..., None]) + out * mask[..., None]
    return Image.fromarray((blend * 255 + 0.5).astype(np.uint8))

if __name__ == '__main__':
    src = sys.argv[1]
    im = Image.open(src).convert('RGB')
    mask = build_mask(im)
    themes = [('Ivory Classic', '#f4efe6', 0.55), ('Royal Maroon', '#7c1e2e', 0.32),
              ('Champagne Gold', '#d8bd84', 0.5), ('Midnight Navy', '#22335a', 0.3)]
    tiles = [('Hotel photo (original)', im)] + [(n, recolor(im, mask, c, f)) for n, c, f in themes]
    for n, t in tiles[1:]:
        t.save('themes/theatre-%s.jpg' % n.lower().replace(' ', '-'), quality=92)
    tw, th = 760, 507
    sheet = Image.new('RGB', (tw * 2 + 30, th * 3 + 90), (245, 242, 236)); d = ImageDraw.Draw(sheet)
    for i, (n, t) in enumerate(tiles):
        x = 10 + (i % 2) * (tw + 10); y = 10 + (i // 2) * (th + 30)
        sheet.paste(t.resize((tw, th)), (x, y + 18)); d.text((x, y + 2), n, fill=(40, 30, 30))
    sheet.save('themes/sheet.jpg', quality=88)
    print('ok')
