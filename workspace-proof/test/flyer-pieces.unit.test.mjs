// FLYER-B step 1: the poster's pieces (logo, name, details, special message) can be moved and resized, per format.
// Pure layout tests on js/oot-band-flyer.js; no app, no shortcuts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const F = createRequire(import.meta.url)(path.join(__dirname, '../../js/oot-band-flyer.js'));
const measure = (t, size, weight) => String(t).length * size * (weight === 'heavy' ? 0.62 : 0.55);
const text = { band: 'Harbor Lights', catch: 'Soul and Motown', date: 'SAT · MAR 14', time: '8 PM', venue: 'Pier Forty-Two', address: '42 Fictional Wharf', message: 'Bring a can for the food drive' };
const base = { format: 'phone', design: 'band-photo', photoFull: true, text, hasLogo: true, logo: { aspect: 1 } };
const strip = (L) => JSON.stringify(L.items.map((i) => [i.key, i.y, i.size, i.cx ?? null])) + JSON.stringify(L.logoBox);

test('FP1 a flyer with no placement saved is laid out exactly as before', () => {
  for (const design of ['band-photo', 'venue-art', 'club', 'type']) for (const format of ['phone', 'feed', 'print']) {
    const a = F.layoutFlyer({ ...base, design, format }, measure);
    const b = F.layoutFlyer({ ...base, design, format, pieces: { [format]: {} } }, measure);
    assert.equal(strip(a), strip(b), design + '/' + format);
    assert.deepEqual(Object.keys(a.moved), []);
    for (const i of a.items) assert.equal(i.cx, undefined, 'unmoved text stays centred');
  }
});

test('FP2 every piece is found, and moving the logo up and left moves only the logo', () => {
  const a = F.layoutFlyer(base, measure);
  assert.deepEqual(Object.keys(a.pieces).sort(), ['details', 'logo', 'message', 'name']);
  const b = F.layoutFlyer({ ...base, pieces: { phone: { logo: { dx: -0.3, dy: -0.5 } } } }, measure);
  assert.ok(b.logoBox.x < a.logoBox.x - 200 && b.logoBox.y < a.logoBox.y - 500, 'logo moved');
  assert.ok(b.logoBox.x >= 0 && b.logoBox.y >= 0, 'kept on the page');
  assert.equal(JSON.stringify(a.items), JSON.stringify(b.items), 'text untouched');
});

test('FP3 the special message moves and grows as one piece; placement is per format', () => {
  const a = F.layoutFlyer(base, measure);
  const pl = { phone: { message: { dx: 0.2, dy: -0.6, s: 1.5 } } };
  const b = F.layoutFlyer({ ...base, pieces: pl }, measure);
  const ma = a.items.find((i) => i.key === 'message'), mb = b.items.find((i) => i.key === 'message');
  assert.ok(mb.y < ma.y - 600 && mb.cx > 540 && mb.size > ma.size * 1.4, 'moved up, right, bigger');
  assert.ok(b.moved.message && !b.moved.details);
  const feed = F.layoutFlyer({ ...base, format: 'feed', pieces: pl }, measure);
  assert.equal(strip(feed), strip(F.layoutFlyer({ ...base, format: 'feed' }, measure)), 'Story placement leaves Post alone');
});

test('FP4 a damaged or hostile saved placement is cleaned, never trusted', () => {
  const c = F.cleanPlacement({ logo: { dx: 9, dy: 'x', s: 99 }, evil: { dx: 1 }, name: null, details: { dx: 0, dy: 0, s: 1 } });
  assert.deepEqual(c, { logo: { dx: 1, dy: 0, s: 2 } });
  const L = F.layoutFlyer({ ...base, pieces: { phone: { logo: { dx: 9, dy: 9, s: 99 } } } }, measure);
  assert.ok(L.logoBox.x + L.logoBox.w <= L.W + 0.5 && L.logoBox.y + L.logoBox.h <= L.H + 0.5, 'still on the page');
});

// FLYER-B-LAYOUTS: ready-made layouts, worked out from this flyer's own unmoved pieces.
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
test('FP-LAYOUTS every offered layout keeps each piece on the page, clear of a Story\'s top and bottom bars, and apart; a photo is not covered', () => {
  const seen = new Set();
  for (const design of ['band-photo', 'venue-art', 'club', 'type']) for (const format of ['phone', 'feed', 'print']) for (const msg of ['', text.message]) {
    const model = { ...base, design, format, photoFull: design === 'band-photo', text: { ...text, message: msg } };
    const L0 = F.layoutFlyer(model, measure);
    const presets = F.layoutPresets(L0.base, L0.W, L0.H, { photo: design === 'band-photo' });
    assert.equal(presets[0].id, 'standard', 'As designed is always first');
    assert.deepEqual(presets[0].placement, {});
    if (design === 'band-photo') assert.ok(!presets.some((p) => p.id === 'big-logo' || p.id === 'name-top'), 'nothing big across a band photo: ' + presets.map((p) => p.id));
    const tall = L0.H / L0.W > 1.4, k = L0.W / 1080, top = (tall ? 250 : 70) * k, bot = L0.H - (tall ? 170 : 70) * k;
    for (const p of presets.slice(1)) {
      seen.add(p.id);
      const L = F.layoutFlyer({ ...model, pieces: { [format]: p.placement } }, measure);
      const boxes = Object.entries(L.pieces);
      for (const [name, b] of boxes) if (L.moved[name]) assert.ok(b.y >= top - 2 && b.y + b.h <= bot + 2 && b.x >= 0 && b.x + b.w <= L.W, `${design}/${format}/${p.id}: ${name} on the page and clear of the bars ${JSON.stringify(b)}`);
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) assert.ok(!overlaps(boxes[i][1], boxes[j][1]), `${design}/${format}/${p.id}: ${boxes[i][0]} and ${boxes[j][0]} overlap`);
      assert.ok(Object.keys(L.moved).length > 0, `${p.id} actually moves something`);
    }
  }
  for (const id of ['big-logo', 'corner', 'foot', 'name-top']) assert.ok(seen.has(id), id + ' is offered for some flyer: ' + [...seen]);
  // No logo: only layouts that don't need one.
  const nl = F.layoutFlyer({ ...base, design: 'type', hasLogo: false, logo: null }, measure);
  assert.ok(F.layoutPresets(nl.base, nl.W, nl.H).every((p) => ['standard', 'name-top'].includes(p.id)));
});

test('FP-QR the ticket QR code takes a free corner on every design and size, and moves like a piece', () => {
  const Q = createRequire(import.meta.url)(path.join(__dirname, '../../js/vendor/qrcode-generator.js'));
  const q = Q(0, 'M'); q.addData('https://tickets.example.com/harbor-lights'); q.make();
  const n = q.getModuleCount(); let dark = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) dark += q.isDark(r, c) ? '1' : '0';
  const qr = { n, dark };
  const overlap = (a, b) => !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
  for (const format of ['phone', 'feed', 'print']) for (const design of ['band-photo', 'club', 'type', 'venue-art']) {
    const L = F.layoutFlyer({ ...base, design, format, qr }, measure);
    const B = F.pieceBoxes(L), at = `${design}/${format}`;
    assert.ok(B.qr, 'QR card placed: ' + at);
    assert.ok(B.qr.x >= 0 && B.qr.y >= 0 && B.qr.x + B.qr.w <= L.W && B.qr.y + B.qr.h <= L.H, 'inside the page: ' + at);
    assert.ok(B.qr.w >= Math.min(L.W, L.H) * 0.19, 'big enough to scan from a phone: ' + at);
    for (const p of Object.keys(B)) if (p !== 'qr') assert.ok(!overlap(B.qr, B[p]), `QR clear of ${p}: ${at}`);
    assert.ok(!L.warnings.some((w) => /QR/.test(w)), 'no warning: ' + at);
  }
  // No link → no card, and the layout is the same as before.
  assert.equal(strip(F.layoutFlyer({ ...base, qr: null }, measure)), strip(F.layoutFlyer(base, measure)));
  // It can be moved and resized like any piece.
  const a = F.pieceBoxes(F.layoutFlyer({ ...base, qr }, measure)).qr;
  const b = F.pieceBoxes(F.layoutFlyer({ ...base, qr, pieces: { phone: { qr: { dx: -0.2, dy: 0.1, s: 1.3 } } } }, measure)).qr;
  assert.ok(b.x < a.x && b.w > a.w, 'moved left and grew');
  // Pinched to half size, it stays at the minimum, so it still scans from across a room.
  const c = F.pieceBoxes(F.layoutFlyer({ ...base, qr, pieces: { phone: { qr: { s: 0.5 } } } }, measure)).qr;
  assert.ok(Math.abs(c.w - a.w * F.QR_MIN) < 1, 'never below ' + F.QR_MIN + ' of its size: ' + c.w + ' vs ' + a.w);
});
