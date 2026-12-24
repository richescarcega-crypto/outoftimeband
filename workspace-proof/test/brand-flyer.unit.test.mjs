// Unit tests for js/oot-media.js (pure parts) and js/oot-band-flyer.js (layout and gig text).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const M = require(path.join(__dirname, '../../js/oot-media.js'));
const F = require(path.join(__dirname, '../../js/oot-band-flyer.js'));
// A deterministic measure: 0.6 em per character (bold a little wider).
const measure = (t, size, weight) => String(t).length * size * (weight === 'heavy' ? 0.62 : 0.55);
const aspectPx = (c, w, h) => (c.w * w) / (c.h * h);

test('BM1 file check: JPEG, PNG and WebP accepted; HEIC and others explained; size limit', () => {
  assert.equal(M.checkFile({ name: 'a.jpg', type: 'image/jpeg', size: 10 }).ok, true);
  assert.equal(M.checkFile({ name: 'logo.png', type: 'image/png', size: 10 }).ok, true);
  assert.equal(M.checkFile({ name: 'art.webp', type: 'image/webp', size: 10 }).ok, true);
  assert.equal(M.checkFile({ name: 'art.WEBP', type: '', size: 10 }).ok, true, 'extension when the type is missing');
  const heic = M.checkFile({ name: 'IMG_0001.HEIC', type: 'image/heic', size: 10 });
  assert.equal(heic.ok, false); assert.match(heic.message, /HEIC/); assert.match(heic.help, /Most Compatible/);
  const pdf = M.checkFile({ name: 'poster.pdf', type: 'application/pdf', size: 10 });
  assert.equal(pdf.ok, false); assert.match(pdf.help, /JPEG, PNG or WebP/);
  assert.equal(M.checkFile({ name: 'big.jpg', type: 'image/jpeg', size: 30 * 1024 * 1024 }).ok, false);
  assert.equal(M.checkFile(null).ok, false);
});

test('BM2 crops keep the slot\'s shape, stay inside the image and follow zoom/centre', () => {
  const W = 3000, H = 2000;
  const d = M.defaultCrop(4 / 3, W, H);
  assert.ok(Math.abs(aspectPx(d, W, H) - 4 / 3) < 1e-9);
  assert.equal(d.h, 1);
  const z = M.cropFromZoom(4 / 3, W, H, 2, 1, 1);
  assert.ok(Math.abs(aspectPx(z, W, H) - 4 / 3) < 1e-9, 'aspect kept when zoomed');
  assert.ok(z.x + z.w <= 1 + 1e-9 && z.y + z.h <= 1 + 1e-9, 'clamped to the corner');
  assert.ok(Math.abs(z.w - d.w / 2) < 1e-9);
  const sq = M.cropFromZoom(1, 1600, 2400, 1, 0.5, 0.2);
  assert.ok(Math.abs(aspectPx(sq, 1600, 2400) - 1) < 1e-9);
  assert.equal(sq.y, 0, 'pulled up as far as the image allows');
  assert.deepEqual(M.defaultCrop(null, 10, 10), { x: 0, y: 0, w: 1, h: 1 }, 'logos are never cropped');
});

test('BM3 originals split into parts that fit a database record, and join back exactly', () => {
  const big = 'data:image/jpeg;base64,' + 'A'.repeat(1_600_000);
  const parts = M.splitParts(big);
  assert.equal(parts.length, 3);
  assert.ok(parts.every((p) => p.length <= M.PART_CHARS));
  assert.equal(parts.join(''), big);
});

test('BF-U1 gig text: band, date, show time, venue and public address; never the booking contact', () => {
  const t = F.gigText({ id: 'g1', date: '2027-01-16', note: 'Hall' }, { venue: 'Harbor Lights', street: '200 Pier Rd', city: 'Port Fiction', settime: '8:00 PM', contact: 'Morgan 555-0142', notes: 'Load in alley' }, 'ALPHA Crew');
  assert.deepEqual(t, { band: 'ALPHA Crew', date: 'Saturday, January 16', time: 'Show 8:00 PM', venue: 'Harbor Lights', address: '200 Pier Rd, Port Fiction', message: '' });
  assert.ok(!JSON.stringify(t).includes('Morgan') && !JSON.stringify(t).includes('alley'));
  const remembered = F.gigText({ date: '2027-01-30' }, { venue: 'harbor lights' }, 'ALPHA Crew', { name: 'Harbor Lights Supper Club', street: '200 Pier Road', city: 'Port Fiction, CA' });
  assert.equal(remembered.venue, 'Harbor Lights Supper Club');
  assert.equal(remembered.address, '200 Pier Road, Port Fiction, CA', 'saved venue details fill the address');
  assert.equal(F.gigText({ date: 'TBD' }, {}, 'X').date, '');
});

test('BF-U2 layout: every line fits the page, phone and print; long names shrink then wrap; dates stay on one line', () => {
  const text = { band: 'ALPHA Crew', date: 'Saturday, January 16', time: 'Show 8:00 PM', venue: 'Harbor Lights Supper Club', address: '200 Pier Road, Port Fiction', message: 'Doors at 6 · Reservations recommended' };
  for (const format of ['phone', 'print']) {
    for (const design of ['band-photo', 'venue-art', 'custom']) {
      const L = F.layoutFlyer({ format, design, text, hasLogo: true }, measure);
      for (const it of L.items) for (const ln of it.lines) assert.ok(measure(ln, it.size, it.weight) <= it.w, `${format}/${design}/${it.key} fits`);
      const bottom = Math.max(...L.items.map((i) => i.y + i.lines.length * i.lineH));
      assert.ok(bottom <= L.H - L.margin + 1, 'inside the bottom margin');
      assert.ok(L.items.every((i) => i.x >= L.margin));
      assert.equal(L.items.find((i) => i.key === 'date').lines.length, 1, 'date on one line');
      assert.deepEqual(L.warnings, []);
      if (design === 'venue-art') assert.ok(L.imageBox.h > L.H * 0.15, 'room for the venue artwork');
    }
  }
  const long = F.layoutFlyer({ format: 'phone', design: 'custom', text: { ...text, venue: 'The Extraordinarily Long-Named Harbor Lights Supper Club and Oyster Bar at Fictional Pier Forty-Two' } }, measure);
  const v = long.items.find((i) => i.key === 'venue');
  assert.ok(v.lines.length >= 2 && v.lines.length <= 3);
  assert.ok(v.size >= 34, 'still legible');
  assert.equal(v.lines.join(' '), 'The Extraordinarily Long-Named Harbor Lights Supper Club and Oyster Bar at Fictional Pier Forty-Two', 'nothing dropped');
});

test('BF-U3 text that can\'t fit is shortened with an ellipsis and a warning, never clipped', () => {
  const huge = Array(40).fill('Wonderful').join(' ');
  const L = F.layoutFlyer({ format: 'phone', design: 'custom', text: { band: 'B', venue: huge } }, measure);
  const v = L.items.find((i) => i.key === 'venue');
  assert.equal(v.lines.length, 3);
  assert.ok(v.lines[2].endsWith('…'));
  for (const ln of v.lines) assert.ok(measure(ln, v.size, v.weight) <= v.w);
  assert.match(L.warnings.join(' '), /venue was shortened/);
});

test('BF-U4 initials monogram for a band with no photo', () => {
  // BAND-MARK-THE (Dec 24): a leading The/A/An and small joining words are skipped ("TL" for The Low Tide Trio read wrong).
  assert.equal(F.initials('The Quinn Quartet'), 'QQ');
  assert.equal(F.initials('The Low Tide Trio'), 'LT');
  assert.equal(F.initials('Mary and the Mavericks'), 'MM');
  assert.equal(F.initials('A Night of Strings'), 'NS');
  assert.equal(F.initials('An Evening & Co'), 'EC');
  assert.equal(F.initials('Simon & Garfunkel'), 'SG');
  assert.equal(F.initials('Guns N\' Roses'), 'GR');
  assert.equal(F.initials('Harbor Street Band'), 'HS');
  assert.equal(F.initials('Of Monsters and Men'), 'OM', 'only a leading The/A/An is skipped');
  assert.equal(F.initials('The'), 'T', 'a one-word name keeps its word');
  assert.equal(F.initials('  night   owls '), 'NO');
  assert.equal(F.initials('Saxton Six'), 'SS');
  assert.equal(F.initials(''), '♪');
});

test('BF-U5 three designs × Story, Feed and Print: every line fits; Venue marquee leaves room for its art; the band line can be hidden', () => {
  const text = { band: 'Fictional Fridays Practice', catch: 'Where the Practice Pays Off', date: 'Tuesday, January 12', time: 'Show 8:00 PM', venue: 'The Lantern Room at Harbor & Vine', address: '418 Marigold Street, Fairview', details: 'Doors 7 PM · Free admission', message: '' };
  for (const format of ['phone', 'feed', 'print']) {
    for (const design of ['band-photo', 'venue-art', 'type']) {
      const L = F.layoutFlyer({ format, design, text, hasLogo: true }, measure);
      for (const it of L.items) for (const ln of it.lines) assert.ok(measure(ln, it.size, it.weight) <= it.w, `${format}/${design}/${it.key} fits`);
      assert.deepEqual(L.warnings, [], `${format}/${design}: ${L.warnings.join('; ')}`);
      assert.equal(L.items.find((i) => i.key === 'date').lines.length, 1, 'date on one line');
      if (design === 'venue-art') { assert.ok(L.imageBox.h > L.H * 0.12, `${format}: room for the venue artwork`); assert.equal(L.items.find((i) => i.key === 'kicker').lines[0], 'LIVE AT'); }
    }
  }
  const hidden = F.layoutFlyer({ format: 'phone', design: 'band-photo', text, hasLogo: true, hideBand: true }, measure);
  assert.ok(!hidden.items.some((i) => i.key === 'band'), 'no band-name line when the logo spells it');
  assert.equal(F.designOf('custom'), 'band-photo', 'older saved flyers draw as Band spotlight');
});

test('BF-U6 the caption and details line carry public details only', () => {
  const det = { venue: 'Harbor Lights', street: '200 Pier Rd', city: 'Port Fiction', settime: '8:00 PM', loadin: '5:30 PM', sc: '6:45 PM', contact: 'Morgan 555-0142', notes: 'Load in alley' };
  const t = Object.assign(F.gigText({ date: '2027-01-16' }, det, 'ALPHA Crew'), { catch: 'Rock & roll for the dance floor', message: 'Reservations recommended' });
  const extras = { doors: '7 PM', cover: '$10 cover', tickets: 'harborlights.example' };
  assert.equal(F.detailsLine(extras), 'Doors 7 PM · $10 cover · Tickets: harborlights.example');
  const c = F.caption(t, extras);
  assert.equal(c, 'ALPHA Crew at Harbor Lights — Rock & roll for the dance floor\nSaturday, January 16 · Show 8:00 PM\n200 Pier Rd, Port Fiction\nDoors 7 PM · $10 cover · Tickets: harborlights.example\nReservations recommended');
  for (const secret of ['5:30', '6:45', 'Morgan', 'alley']) assert.ok(!c.includes(secret), 'never: ' + secret);
});

// A synthetic logo image: RGBA pixels, background painted by `bg(x, y)`, artwork by `art(x, y)` (null = background).
function logoPixels(w, h, bg, art) {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = art(x, y) || bg(x, y); d.set(c, (y * w + x) * 4); }
  return d;
}
const disc = (w, h, r, color) => (x, y) => ((x + 0.5 - w / 2) ** 2 + (y + 0.5 - h / 2) ** 2 <= r * r ? color : null);
const BLUE = [18, 40, 160, 255];

test('BF-U7 logo artwork: a round emblem on white, on a dark checkerboard or transparent reads as a circle; a wordmark keeps its shape; empty is empty', () => {
  const N = 160;
  const white = F.logoArtwork(logoPixels(N, N, () => [255, 255, 255, 255], disc(N, N, 70, BLUE)), N, N);
  assert.equal(white.background, true); assert.equal(white.round, true, 'white corners: a clean circle');
  assert.ok(Math.abs(white.w - 140 / N) < 0.03 && Math.abs(white.cx - 0.5) < 0.02, 'traced to the disc, not the square');
  const checker = (x, y) => (((x >> 3) + (y >> 3)) % 2 ? [40, 40, 40, 255] : [22, 22, 22, 255]);
  const dark = F.logoArtwork(logoPixels(N, N, checker, disc(N, N, 80, BLUE)), N, N);
  assert.equal(dark.round, true, 'a dark checkerboard and a disc touching the edges');
  const clear = F.logoArtwork(logoPixels(N, N, () => [0, 0, 0, 0], disc(N, N, 60, BLUE)), N, N);
  assert.equal(clear.round, true, 'transparent artwork');
  const W = 400, H = 100;
  const word = F.logoArtwork(logoPixels(W, H, () => [0, 0, 0, 0], (x, y) => (x > 20 && x < 380 && y > 25 && y < 75 ? BLUE : null)), W, H);
  assert.equal(word.round, false, 'a wide wordmark is not a circle');
  assert.ok(word.w / word.h * (W / H) > 6, 'trimmed to its own wide shape');
  const square = F.logoArtwork(logoPixels(N, N, () => [255, 255, 255, 255], (x, y) => (x > 20 && x < 140 && y > 20 && y < 140 ? BLUE : null)), N, N);
  assert.equal(square.round, false, 'a square badge is not cut into a circle');
  // Rich's staging logo: the round emblem cropped a little into its circle, so the circle runs off all four edges
  // and only the corners are white. Still a clean circle (white corners were showing on the dark flyer styles).
  const tight = F.logoArtwork(logoPixels(N, N, () => [255, 255, 255, 255], disc(N, N, 86, BLUE)), N, N);
  assert.equal(tight.round, true, 'a circle cropped past the edges, white corners: a clean circle');
  assert.ok(Math.abs(tight.cx - 0.5) < 0.02 && Math.abs(tight.w - 1) < 0.02, 'the image\'s inscribed circle');
  const tightClear = F.logoArtwork(logoPixels(N, N, () => [0, 0, 0, 0], disc(N, N, 86, BLUE)), N, N);
  assert.equal(tightClear.round, true, 'the same with clear corners');
  const fullSquare = F.logoArtwork(logoPixels(N, N, () => [255, 255, 255, 255], (x, y) => BLUE), N, N);
  assert.ok(!fullSquare.round, 'a square that fills its image is not cut into a circle');
  const none = F.logoArtwork(logoPixels(N, N, () => [0, 0, 0, 0], () => null), N, N);
  assert.equal(none.empty, true);
  const photo = F.logoArtwork(logoPixels(N, N, (x, y) => [x, y, (x * y) % 255, 255], () => null), N, N);
  assert.equal(photo.background, false, 'a busy image has no plain background to trim');
});

test('BF-U8 the three looks × Story, Feed and Letter: every line fits, a round logo reads at phone size, Club stage and the poster keep their zones', () => {
  const text = { band: 'Out of Time', catch: 'Where Rock & Roll Meets the Dance Floor', date: 'Monday, December 7', time: 'Show 8:00 PM', venue: 'The Test Venue', address: '418 Marigold Street, Fairview, CA', details: 'Doors 7 PM · $10 cover · 21+', message: 'The November Party' };
  const round = { round: true, aspect: 1 }, wide = { round: false, aspect: 4.8 };
  for (const format of ['phone', 'feed', 'print']) {
    for (const design of ['venue-art', 'club', 'band-photo', 'type']) {
      for (const logo of [round, wide, null]) {
        const L = F.layoutFlyer({ format, design, text, hasLogo: !!logo, logo }, measure);
        const tag = `${format}/${design}/${logo ? (logo.round ? 'round' : 'wide') : 'none'}`;
        assert.deepEqual(L.warnings, [], `${tag}: ${L.warnings.join('; ')}`);
        for (const it of L.items) for (const ln of it.lines) assert.ok(measure(ln, it.size, it.weight) <= it.w + 0.5, `${tag}/${it.key} fits`);
        const bottom = Math.max(...L.items.map((i) => i.y + i.lines.length * i.lineH));
        assert.ok(bottom <= L.H - L.margin + 1, `${tag}: inside the bottom margin`);
        for (const it of L.items) assert.ok(it.x >= L.margin - 1 && it.x + it.w <= L.W - L.margin + 1, `${tag}/${it.key}: inside the side margins`);
        if (format === 'print') assert.ok(L.margin >= L.W * 0.05, 'Letter keeps a print margin');
        if (logo && logo.round) {
          assert.equal(L.logoRound, true);
          assert.ok(Math.abs(L.logoBox.w - L.logoBox.h) < 1, `${tag}: a circle box`);
          assert.ok(L.logoBox.w >= L.W * 0.18, `${tag}: logo ${Math.round(L.logoBox.w)} px is readable`);
        }
        if (logo && !logo.round) assert.ok(L.logoBox.w / L.logoBox.h > 3, `${tag}: a wide logo keeps its shape`);
        if (!logo) assert.equal(L.logoBox, null);
        const date = L.items.find((i) => i.key === 'date');
        if (design === 'club') {
          assert.ok(L.floorY > 0 && date.y >= L.floorY, `${tag}: the gig details sit below the stage floor`);
          if (L.neonBox) assert.ok(L.neonBox.y + L.neonBox.h <= L.floorY, `${tag}: the neon sign stays above the floor`);
          assert.ok(L.items.some((i) => i.key === 'venue'), `${tag}: the venue is named`);
        }
        if (design === 'venue-art') {
          assert.ok(L.imageBox.h >= L.H * 0.3, `${tag}: room for the venue image`);
          assert.ok(L.marqueeBox && L.marqueeBox.y < L.imageBox.y + L.imageBox.h, `${tag}: the marquee straddles the image`);
          if (L.logoBox) assert.ok(L.logoBox.y >= L.marqueeBox.y + L.marqueeBox.h, `${tag}: the logo under the marquee`);
        }
      }
    }
  }
  // Band spotlight on the band's own poster art: the details stay in the art's empty panel and off its divider.
  const art = { poster: true, panelTop: 0.705, ruleAt: 0.826 };
  const story = F.layoutFlyer({ format: 'phone', design: 'band-photo', text, hasLogo: true, logo: round, art: { ...art } }, measure);
  assert.deepEqual(story.warnings, []); assert.equal(story.poster, true);
  const rule = 1920 * art.ruleAt;
  for (const it of story.items) {
    const top = it.y, bot = it.y + it.lines.length * it.lineH;
    assert.ok(top >= 1920 * art.panelTop - 1, `${it.key} in the panel`);
    assert.ok(bot <= rule || top >= rule, `${it.key} doesn't cross the divider`);
  }
  for (const format of ['feed', 'print']) {
    const L = F.layoutFlyer({ format, design: 'band-photo', text, hasLogo: true, logo: round, art: { poster: true, panelTop: 0.735 } }, measure);
    assert.deepEqual(L.warnings, [], format); assert.ok(L.panelBox, `${format}: a details panel under the square art`);
    for (const it of L.items) assert.ok(it.y >= L.panelBox.y, `${format}/${it.key} in the panel`);
  }
});

test('BF-U8 Band spotlight over a full photo: the logo and name sit with the details at the foot (not over faces); a finished poster lays out nothing; the Format names', () => {
  const text = { band: 'Fictional Harbor Five', date: 'Sunday, December 7', time: 'Show 8:00 PM', venue: 'The Test Venue', address: '12 Pier Road, Port Ellis' };
  for (const format of ['phone', 'feed', 'print']) {
    for (const round of [true, false]) {
      const L = F.layoutFlyer({ format, design: 'band-photo', text, hasLogo: true, logo: { round, aspect: round ? 1 : 3.8 }, photoFull: true }, measure);
      assert.ok(L.logoBox.y > L.H * 0.45, `${format}/${round ? 'round' : 'wordmark'}: the logo is in the lower half (${Math.round(L.logoBox.y)} of ${L.H})`);
      const band = L.items.find((i) => i.key === 'band');
      assert.ok(band.y >= L.logoBox.y + L.logoBox.h - 1, 'the name sits under the logo');
      assert.ok(L.items.every((i) => i.y >= L.logoBox.y), 'every line is below the logo: the top of the photo stays clear');
      assert.equal(L.warnings.length, 0, format + ': ' + L.warnings.join('; '));
      for (const it of L.items) for (const ln of it.lines) assert.ok(measure(ln, it.size, it.weight) <= it.w, `${format}/${it.key} fits`);
    }
    // With the whole photo fitted (or no photo), the logo leads at the top as before.
    assert.ok(F.layoutFlyer({ format, design: 'band-photo', text, hasLogo: true, logo: { round: true, aspect: 1 } }, measure).logoBox.y < 300 * (F.FORMATS[format].w / 1080));
    const fin = F.layoutFlyer({ format, design: 'finished', text, hasLogo: true }, measure);
    assert.deepEqual([fin.items.length, fin.logoBox, fin.finished], [0, null, true], 'a finished poster: nothing drawn over it');
  }
  assert.equal(F.designOf('finished'), 'finished');
  assert.deepEqual(F.FORMAT_ORDER.map((k) => F.FORMATS[k].label), ['Social post', 'Full-screen story', 'Print poster']);
  assert.deepEqual(F.FORMAT_ORDER.map((k) => [F.FORMATS[k].w, F.FORMATS[k].h]), [[1080, 1350], [1080, 1920], [2550, 3300]], 'the export sizes are unchanged');
});
