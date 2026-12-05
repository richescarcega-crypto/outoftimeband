// The rehearsal's saved-flyer comparison (fictional records only): what Rich's private flyers.html and report say per flyer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { flyerRows, flyersPage, r968Build } from '../migration/rehearse-offline.mjs';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const FLYER = require(path.join(ROOT, 'js', 'oot-band-flyer.js'));

const IMG = 'data:image/png;base64,FICTIONAL', B = 'band-x';
function setup(bandVenue, { export: exp = IMG, evDate = '2027-01-21' } = {}) {
  const ev = { title: 'Fictional gig', date: evDate, type: 'gig' }, det = { venue: 'FICTIONAL BEACH', street: '1 Shore Rd', city: 'Nowhere', settime: '20:00', flyerData: IMG };
  const C = { events: { 7: ev }, gigdetails: { 7: det } };
  const text = FLYER.gigText(ev, det, 'Out of Time', null);
  const bandEv = { ...ev, date: '2027-01-21' }, bandDet = { venue: bandVenue, street: '1 Shore Rd', city: 'Nowhere', settime: '20:00' };
  const t = { [`bands/${B}/events/7`]: bandEv, [`bands/${B}/gigdetails/7`]: bandDet, [`bands/${B}/flyers/gig-7`]: { design: 'r968', export: exp, text, source: text } };
  return flyerRows(C, t, B, 'Out of Time')[0];
}

test('FR1 a capitalization-only venue change is the same venue: VIEW FLYER, same image', () => {
  const r = setup('Fictional Beach');
  assert.deepEqual([r.identical, r.original, r.button, r.onOldCalendar, r.onNewCalendar], [true, true, 'VIEW FLYER', true, true]);
});
test('FR2 a real venue change says UPDATE FLYER and names the field without the private values', () => {
  const r = setup('Fictional Pier');
  assert.equal(r.button, 'UPDATE FLYER');
  assert.deepEqual(r.reasons, ['Venue changed']);
});
test('FR3 a different image is caught, and a gig without a text date is reported as missing from the original calendar', () => {
  assert.equal(setup('Fictional Beach', { export: 'data:image/png;base64,OTHER' }).identical, false);
  assert.equal(setup('Fictional Beach', { evDate: null }).onOldCalendar, false);
});
test('FR4 the private page shows backup and band copy side by side and escapes text', () => {
  const html = flyersPage([{ id: '7', date: '<x>', identical: true, button: 'VIEW FLYER', reasons: [], onOldCalendar: true, onNewCalendar: true, backup: IMG, copy: IMG }]);
  assert.equal((html.match(/<img /g) || []).length, 2);
  assert.ok(html.includes('&lt;x&gt;') && !html.includes('<x>'));
});
test('FR5 the old preview serves the original app with its own published scripts', () => {
  const b = r968Build();
  assert.ok(b.html.length > 100000);
  assert.deepEqual(Object.keys(b.files).sort(), ['/js/calendar-date-helpers.js', '/oot_home_band_image.js']);
});
