// BDAY-MMDD (Dec 12, Home stress test): Mates saves a birthday as "MM-DD", but the helpers only read "YYYY-MM-DD", so
// no band member's birthday ever showed on Home or the Calendar. Both forms (and "M/D") now read the same.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
const require = createRequire(import.meta.url);
globalThis.window = globalThis;   // the helpers attach to window, as in the app
require(path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..', 'js', 'calendar-date-helpers.js'));
const H = globalThis.OOT_CALENDAR_HELPERS;
test('BDAY-U1 MM-DD, YYYY-MM-DD and M/D all read as the same birthday', () => {
  const t = new Date(), mm = String(t.getMonth() + 1).padStart(2, '0'), dd = String(t.getDate()).padStart(2, '0');
  for (const b of [mm + '-' + dd, '1990-' + mm + '-' + dd, (t.getMonth() + 1) + '/' + t.getDate()]) assert.equal(H.isBirthdayToday(b), true, b);
  assert.equal(H.isBirthdayOnDate('03-07', '2027-03-07'), true);
  assert.equal(H.isBirthdayOnDate('1985-03-07', '2027-03-07'), true);
  assert.equal(H.isBirthdayOnDate('03-08', '2027-03-07'), false);
  assert.deepEqual(H.bdayParts('12-25'), ['', 12, 25]);
  for (const bad of ['', 'soon', '13-01', '12', '00-10']) assert.equal(H.bdayParts(bad), null, bad);
});
