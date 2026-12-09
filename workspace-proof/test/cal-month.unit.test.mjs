// CGL-U: the Month view's Gold Leaf look (js/oot-cal-month.js): the classes rCal() writes on each date, and one
// block of styles that covers the heading, the weekday row and the day grid in dark and light mode.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const M = require('../../js/oot-cal-month.js');
const today = new Date(2026, 11, 9, 15, 0); // Wed 9 Dec 2026, mid-afternoon

test('CGL-U1 dayClasses: gig, rehearsal, past and weekend, in that order', () => {
  const c = (day, col, types, y = 2026, m = 11) => M.dayClasses({ year: y, month: m, day, col, today, types });
  assert.deepEqual(c(12, 6, ['gig']), ['has-gig', 'wkend']);
  assert.deepEqual(c(10, 4, ['rehearsal']), ['has-rehearsal']);
  assert.deepEqual(c(10, 4, ['gig', 'rehearsal', 'blackout']), ['has-gig', 'has-rehearsal'], 'unavailable keeps rCal()\'s has-blackout');
  assert.deepEqual(c(9, 3, []), [], 'today is not past');
  assert.deepEqual(c(8, 2, []), ['past']);
  assert.deepEqual(c(6, 0, ['rehearsal']), ['has-rehearsal', 'past', 'wkend']);
  // CAL-PAST-MONTHS (Rich, Dec 9): only the current month dims; earlier months show normally.
  assert.deepEqual(c(30, 3, [], 2026, 8), [], 'an earlier month is not dimmed');
  assert.deepEqual(c(8, 2, ['gig'], 2026, 10), ['has-gig'], 'a past gig in an earlier month stays at full brightness');
  assert.deepEqual(c(1, 5, [], 2027, 0), [], 'next year is not past');
  assert.deepEqual(c(31, 4, [], 2025, 11), [], 'last year is not dimmed');
  assert.deepEqual(c(8, 2, [], 2025, 11), [], 'the same month a year ago is not dimmed');
  assert.deepEqual(M.dayClasses({ year: 2026, month: 11, day: 1, col: 2 }), [], 'no today, no types: nothing');
});

test('CGL-U2 one block: heading, weekday row and grid, dark and light, the light event colours', () => {
  const css = M.CSS;
  for (const s of ['#mlbl{', ' .dhdr{', ' .dc{', ' .dc.td .dn{', ' .dc.has-gig{', ' .dc.has-rehearsal:not(.has-gig){', ' .dc.has-blackout .dn{', ' .dc.past .dn{', ' .dc.wkend .dn{', ' .cal-pad{'])
    assert.ok(css.includes(s), 'styles ' + s);
  // the fixed six-week height (r308) stays: one weekday row and six equal week rows inside the measured panel
  assert.match(css, /grid-template-rows:minmax\(58px,auto\) repeat\(6,minmax\(0,1fr\)\)/);
  assert.match(css, /height:var\(--oot-cal-grid-wrap-h/);
  // light mode: the app's light colours from js/oot-event-types.js
  const E = require('../../js/oot-event-types.js');
  for (const k of ['gig', 'rehearsal', 'blackout']) assert.ok(css.includes('svg.oot-evt-' + k + '{color:' + E.get(k).light), k + ' light colour');
  assert.ok(css.includes('.cal-pip-personal svg{color:' + E.get('personal').light), 'personal light colour');
  // nothing animates: today's pulse is off, and no keyframes here
  assert.match(css, /\.dc\.td\{[^}]*animation:none/);
  assert.doesNotMatch(css, /@keyframes/);
  // the agenda view hides the heading with display:none !important: the block must not force display back on
  assert.doesNotMatch(css, /calendar-hero-date-row\{[^}]*display:flex !important/);
});

test('CGL-U3 install() adds the styles once', () => {
  const added = [];
  const doc = { getElementById: (id) => added.find((e) => e.id === id) || null, createElement: () => ({}), head: { appendChild: (e) => added.push(e) } };
  M.install(doc); M.install(doc);
  assert.equal(added.length, 1);
  assert.equal(added[0].id, 'oot-cal-month-css');
  assert.equal(added[0].textContent, M.CSS);
});
