// NEXT-WEEK-WRONG: Agenda's "how far away" words, for every weekday and distance (js/oot-app.js _ootAgendaRel).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const src = readFileSync(new URL('../../js/oot-app.js', import.meta.url), 'utf8').match(/function _ootAgendaRel\(iso\)\{[\s\S]*?\n\}/)[0];
const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
function rel(today, day) {
  class Clock extends Date { constructor(...a) { if (a.length) super(...a); else super(today.getTime()); } }
  return vm.runInNewContext('(' + src + ')', { Date: Clock, String, Math })(day);
}

test('Agenda says Next week only for the calendar week after this one', () => {
  for (let w = 0; w < 7; w++) for (let n = 2; n < 14; n++) {
    const today = new Date(2026, 11, 27 + w, 15, 30), day = new Date(2026, 11, 27 + w + n);
    const nextSunday = new Date(2026, 11, 27 + 7), after = new Date(2026, 11, 27 + 14);
    const said = rel(today, iso(day));
    if (said === 'Next week') assert.ok(day >= nextSunday && day < after, today.toDateString() + ' said Next week for ' + day.toDateString());
    else assert.equal(said, 'In ' + n + ' days');
    if (n >= 7 && day < after) assert.equal(said, 'Next week');
  }
  const wed = new Date(2026, 11, 30, 9);
  assert.equal(rel(wed, '2027-01-08'), 'Next week');
  assert.equal(rel(wed, '2027-01-10'), 'In 11 days');
  assert.equal(rel(wed, '2026-12-31'), 'Tomorrow');
  assert.equal(rel(wed, '2027-01-13'), '2027');
});
