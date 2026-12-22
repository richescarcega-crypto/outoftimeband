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
