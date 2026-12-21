// CRASH-CAPTURE (js/oot-error-log.js): what the phone keeps about the app's own errors, and what Send feedback adds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const EL = require('../../js/oot-error-log.js');
const O = 'https://app.example.test';

test('EL-U1 keeps the app\'s own errors with file, line, screen and build; ignores other sites, extensions and browser notices', () => {
  const e = EL.entry({ message: 'TypeError: x is undefined', source: O + '/index.html?v=abc1234', line: 50231, screen: 'songs', at: 1, build: 'band-abc1234' }, O);
  assert.deepEqual(e, { m: 'TypeError: x is undefined', f: 'index.html:50231', s: 'songs', t: 1, b: 'band-abc1234', n: 1 });
  assert.equal(EL.entry({ message: 'Script error.', source: '' }, O), null);
  assert.equal(EL.entry({ message: 'boom', source: 'https://other.example/x.js', line: 3 }, O), null);
  assert.equal(EL.entry({ message: 'boom', source: 'chrome-extension://abc/x.js' }, O), null);
  assert.equal(EL.entry({ message: 'ResizeObserver loop completed with undelivered notifications.' }, O), null);
});

test('EL-U2 no personal details: e-mail addresses and long numbers are scrubbed; messages are cut to 160 characters', () => {
  const e = EL.entry({ message: 'Failed for pat@example.test at 5550142123 ' + 'x'.repeat(300), source: O + '/js/a.js', line: 2 }, O);
  assert.ok(!/pat@example/.test(e.m) && !/5550142123/.test(e.m), e.m);
  assert.match(e.m, /\[email\].*\[number\]/);
  assert.equal(e.m.length, 160);
});

test('EL-U3 a repeat counts up; only the last 8 are kept', () => {
  let l = [];
  const a = EL.entry({ message: 'A', source: O + '/a.js', line: 1, at: 1 }, O);
  l = EL.add(l, a); l = EL.add(l, Object.assign({}, a, { t: 2 }));
  assert.equal(l.length, 1); assert.equal(l[0].n, 2); assert.equal(l[0].t, 2);
  for (let i = 0; i < 12; i++) l = EL.add(l, EL.entry({ message: 'E' + i, source: O + '/a.js', line: i + 2, at: 10 + i }, O));
  assert.equal(l.length, EL.MAX); assert.equal(l[l.length - 1].m, 'E11');
});

test('EL-U4 Send feedback adds the problems after the tester\'s words, newest first, and never past the limit', () => {
  let l = [];
  for (let i = 0; i < 3; i++) l = EL.add(l, EL.entry({ message: 'E' + i, source: O + '/a.js', line: i, screen: 'home', at: Date.UTC(2026, 11, 21, 12, i) }, O));
  const out = EL.appendTo('The setlist froze', l, 2000);
  assert.match(out, /^The setlist froze\n\n— App problems this phone noticed —\n/);
  assert.ok(out.indexOf('E2') < out.indexOf('E0'), 'newest first');
  const tight = EL.appendTo('x'.repeat(1900), l, 2000);
  assert.ok(tight.length <= 2000);
  assert.equal(EL.appendTo('x'.repeat(1990), l, 2000), 'x'.repeat(1990), 'no room: the words alone');
});
