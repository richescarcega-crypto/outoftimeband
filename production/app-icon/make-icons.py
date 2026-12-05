#!/usr/bin/env python3
"""Make the phone home-screen icons from the round Out of Time logo (logo-source.webp).

The source image is the round logo on a light checkerboard (fake transparency). This cuts the
logo out on its circle, drops the light corners, and writes to the repository root:
  icon-192.png, icon-512.png   round logo, transparent corners      (manifest, purpose "any"; browser tab)
  icon-maskable-512.png        logo inside Android's 80% safe circle on the logo's own navy
                               (manifest, purpose "maskable": Android crops it to the phone's icon shape)
  apple-touch-icon.png         180x180, no transparency (iPhone/iPad "Add to Home Screen" rounds the corners)
The artwork shown inside the app (Logo.png, logo.jpg) is not touched.

Run:  python3 production/app-icon/make-icons.py      (needs Pillow)
"""
import os
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
NAVY = (1, 8, 36)      # the logo's own dark blue just inside its bright ring
SS = 4                 # supersampling for a smooth circle edge

def light(p):
    return min(p) > 200 and max(p) - min(p) < 25

def logo_disc():
    """The logo, square, with everything outside its circle transparent."""
    im = Image.open(os.path.join(HERE, 'logo-source.webp')).convert('RGB')
    w, h = im.size
    px = im.load()
    # The circle's extent: first/last non-light pixel along the middle row and column.
    row = [x for x in range(w) if not light(px[x, h // 2])]
    col = [y for y in range(h) if not light(px[w // 2, y])]
    box = (row[0], col[0], row[-1] + 1, col[-1] + 1)
    disc = im.crop(box)
    n = max(disc.size)
    disc = disc.resize((n, n), Image.LANCZOS).convert('RGBA')
    # Mask slightly inside the edge so none of the light fringe survives.
    inset = max(3, round(n * 0.006))
    mask = Image.new('L', (n * SS, n * SS), 0)
    ImageDraw.Draw(mask).ellipse((inset * SS, inset * SS, (n - inset) * SS - 1, (n - inset) * SS - 1), fill=255)
    disc.putalpha(mask.resize((n, n), Image.LANCZOS))
    return disc

def on_square(disc, size, fill, bg):
    """disc scaled to `fill` of a size x size canvas, centred on bg (None = transparent)."""
    canvas = Image.new('RGBA', (size, size), bg + (255,) if bg else (0, 0, 0, 0))
    d = round(size * fill)
    logo = disc.resize((d, d), Image.LANCZOS)
    off = (size - d) // 2
    canvas.alpha_composite(logo, (off, off))
    return canvas if bg is None else canvas.convert('RGB')

def main():
    disc = logo_disc()
    out = {
        'icon-192.png': on_square(disc, 192, 1.0, None),
        'icon-512.png': on_square(disc, 512, 1.0, None),
        'icon-maskable-512.png': on_square(disc, 512, 0.80, NAVY),
        'apple-touch-icon.png': on_square(disc, 180, 0.92, NAVY),
    }
    for name, img in out.items():
        img.save(os.path.join(ROOT, name), optimize=True)
        print('wrote', name, img.size, img.mode)

if __name__ == '__main__':
    main()
