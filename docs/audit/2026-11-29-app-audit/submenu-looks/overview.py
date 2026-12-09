"""Side-by-side pictures from shots.mjs output: one per sheet (today | A | B | C, plus A light and today light),
and one combined overview (the four sheets the bandleader sent, every direction).
usage: python3 overview.py <shots-dir>    (writes overview-*.png into the same folder; needs Pillow)"""
import os, sys
from PIL import Image, ImageDraw, ImageFont

D = sys.argv[1]
SHEETS = ['gig-details', 'rehearsal-details', 'song-editor', 'show-view', 'edit-gig', 'add-event', 'details-menu',
          'add-to-rehearsal', 'member-contact', 'suggest-song']
NAMES = {'gig-details': 'Gig Details pop-up', 'rehearsal-details': 'Rehearsal Details pop-up', 'song-editor': 'Song editor',
         'show-view': 'Gig page (from Home)', 'edit-gig': 'Edit gig', 'add-event': 'What kind of event?',
         'details-menu': 'Gig options (⋮)', 'add-to-rehearsal': 'Add song to a rehearsal',
         'member-contact': 'Member phone & email', 'suggest-song': 'Suggest a song'}
COLS = [('dark-today', 'Today'), ('dark-stage-blue', 'A  Stage Blue (recommended)'), ('dark-night-set', 'B  Night Set'),
        ('dark-daylight', 'C  Daylight'), ('light-stage-blue', 'A  Stage Blue, light'), ('light-today', 'Today, light')]
SCALE = 0.5
try:
    FONT = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 26)
    SMALL = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 20)
except OSError:
    FONT = SMALL = ImageFont.load_default()

def img(tag, key, second=False):
    p = os.path.join(D, f'{tag}-{key}{"-2" if second else ""}.png')
    if not os.path.exists(p):
        return None
    i = Image.open(p).convert('RGB')
    return i.resize((int(i.width * SCALE), int(i.height * SCALE)))

def strip(key, cols, second=False, title=True):
    ims = [(lab, img(tag, key, second)) for tag, lab in cols]
    ims = [(l, i) for l, i in ims if i]
    if not ims:
        return None
    w = max(i.width for _, i in ims); h = max(i.height for _, i in ims)
    head = 44
    top = 46 if title else 0
    out = Image.new('RGB', (len(ims) * (w + 16) + 16, h + head + top + 16), (24, 26, 32))
    d = ImageDraw.Draw(out)
    if title:
        d.text((16, 10), NAMES[key] + (' (scrolled)' if second else ''), fill=(255, 255, 255), font=FONT)
    for n, (lab, i) in enumerate(ims):
        x = 16 + n * (w + 16)
        d.text((x, top + 10), lab, fill=(245, 197, 24) if 'recommended' in lab else (220, 226, 236), font=SMALL)
        out.paste(i, (x, top + head))
    return out

def stack(parts, path):
    parts = [p for p in parts if p]
    if not parts:
        return
    W = max(p.width for p in parts); H = sum(p.height for p in parts)
    out = Image.new('RGB', (W, H), (24, 26, 32)); y = 0
    for p in parts:
        out.paste(p, (0, y)); y += p.height
    out.save(path, optimize=True)
    print(path)

for k in SHEETS:
    stack([strip(k, COLS), strip(k, COLS, second=True)], os.path.join(D, f'overview-{k}.png'))
# The combined overview: his four sheets, today and the three directions (dark), then A in light mode.
stack([strip(k, COLS[:4]) for k in SHEETS[:4]], os.path.join(D, 'overview-all.png'))
stack([strip(k, COLS[:4]) for k in SHEETS[4:]], os.path.join(D, 'overview-more-sheets.png'))
stack([strip(k, [COLS[5], COLS[4]]) for k in SHEETS], os.path.join(D, 'overview-light.png'))
