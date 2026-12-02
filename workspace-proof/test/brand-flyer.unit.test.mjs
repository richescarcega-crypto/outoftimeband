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
  assert.equal(F.initials('The Quinn Quartet'), 'TQ');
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
