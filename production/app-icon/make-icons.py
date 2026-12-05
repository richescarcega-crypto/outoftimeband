#!/usr/bin/env python3
"""Make the phone home-screen icons from the round Out of Time logo (Logo.png, the original artwork).

Logo.png is the round logo on a light checkerboard (fake transparency). This cuts the logo out on its
circle, drops the light corners, and writes to the repository root:
  icon-192.png, icon-512.png   round logo, see-through corners  (manifest "any"; browser tab)
  icon-maskable-512.png        Android home screen (manifest "maskable"). Chrome on Android shows only the
                               middle VISIBLE share of this image (its WebappsIconUtils maps the 80% safe
                               circle onto Android's 66/108 safe zone, so 72/108 of the adaptive icon is
                               the middle 87.3%), then the phone crops it to its icon shape. The logo's
                               circle is drawn just larger than that, so on a round icon the blue reaches
                               the edge with no ring; anything outside the circle (seen only on squircle or
                               square shapes) continues the logo's own edge blue outwards, never white.
  apple-touch-icon.png         180x180, solid (iPhone/iPad round the corners themselves), same full-bleed look.
Logo.png itself and the other in-app artwork are only read, never changed.

Run:  python3 production/app-icon/make-icons.py      (needs Pillow and numpy)
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
VISIBLE = (72 / 108) * (0.8 / (66 / 108))   # 0.873: share of a maskable icon Android shows
LOGO_ON_ANDROID = 0.878                       # logo diameter / canvas: a hair beyond VISIBLE, so no gap
SS = 4                                        # supersampling for a smooth circle edge


def light(p):
    return min(p) > 200 and max(p) - min(p) < 25


def logo_square():
    """The logo cropped to its circle and made square (RGB), plus the inset used to drop the light fringe."""
    im = Image.open(os.path.join(ROOT, 'Logo.png')).convert('RGB')
    w, h = im.size
    px = im.load()
    row = [x for x in range(w) if not light(px[x, h // 2])]
    col = [y for y in range(h) if not light(px[w // 2, y])]
    sq = im.crop((row[0], col[0], row[-1] + 1, col[-1] + 1))
    n = max(sq.size)
    return sq.resize((n, n), Image.LANCZOS), max(3, round(n * 0.006))


def disc(size):
    """Round logo at size x size with see-through corners."""
    sq, inset = logo_square()
    n = sq.width
    mask = Image.new('L', (n * SS, n * SS), 0)
    ImageDraw.Draw(mask).ellipse((inset * SS, inset * SS, (n - inset) * SS - 1, (n - inset) * SS - 1), fill=255)
    d = sq.convert('RGBA')
    d.putalpha(mask.resize((n, n), Image.LANCZOS))
    return d.resize((size, size), Image.LANCZOS)


def full_bleed(size, logo_frac):
    """Solid square: the logo's circle at logo_frac of the width, centred; outside it, each pixel repeats the
    logo's edge colour along the same direction from the centre (so the blue simply carries on)."""
    sq, inset = logo_square()
    n = sq.width
    src = np.asarray(sq).astype(np.float32)
    c = (size - 1) / 2
    r_logo = size * logo_frac / 2                     # logo radius on the canvas
    scale = (n - 2 * inset) / (2 * r_logo)            # canvas px -> source px (inside the clean circle)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    dx, dy = xx - c, yy - c
    dist = np.hypot(dx, dy)
    # Beyond the logo's edge, sample a point 1.5 source px inside the edge (clear of the light fringe).
    edge = r_logo - 1.5 / scale
    k = np.where(dist > edge, edge / np.maximum(dist, 1e-6), 1.0)
    sx = (n - 1) / 2 + dx * k * scale
    sy = (n - 1) / 2 + dy * k * scale
    # Supersample-free bilinear lookup.
    x0 = np.clip(np.floor(sx).astype(int), 0, n - 2); y0 = np.clip(np.floor(sy).astype(int), 0, n - 2)
    fx = (sx - x0)[..., None]; fy = (sy - y0)[..., None]
    top = src[y0, x0] * (1 - fx) + src[y0, x0 + 1] * fx
    bot = src[y0 + 1, x0] * (1 - fx) + src[y0 + 1, x0 + 1] * fx
    out = top * (1 - fy) + bot * fy
    big = Image.fromarray(np.clip(out + 0.5, 0, 255).astype(np.uint8), 'RGB')
    # Inside the circle use a proper downscale of the artwork (sharper than point lookups).
    inner = sq.crop((inset, inset, n - inset, n - inset)).resize((round(2 * r_logo),) * 2, Image.LANCZOS).convert('RGBA')
    m = Image.new('L', (inner.width * SS,) * 2, 0)
    ImageDraw.Draw(m).ellipse((0, 0, inner.width * SS - 1, inner.width * SS - 1), fill=255)
    inner.putalpha(m.resize(inner.size, Image.LANCZOS))
    big = big.filter(ImageFilter.GaussianBlur(size / 60)).convert('RGBA')   # even blue in the corners, no streaks
    off = round(c - r_logo + 0.5)
    big.alpha_composite(inner, (off, off))
    return big.convert('RGB')


def main():
    out = {
        'icon-192.png': disc(192),
        'icon-512.png': disc(512),
        'icon-maskable-512.png': full_bleed(512, LOGO_ON_ANDROID),
        'apple-touch-icon.png': full_bleed(180, 1.0),
    }
    for name, img in out.items():
        img.save(os.path.join(ROOT, name), optimize=True)
        print('wrote', name, img.size, img.mode)


if __name__ == '__main__':
    main()
