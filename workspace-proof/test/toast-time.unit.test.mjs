// TOAST-READ-TIME unit test: how long a confirmation note stays up (js/oot-toast-time.js, the module the app loads).
// No shortcuts: pure function, no browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const T = require('../../js/oot-toast-time.js');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const chars = (n) => 'x'.repeat(n);

test('TT-U1 reading time: max(4000, 1500 + 60 ms a character), capped at 8000', () => {
  assert.equal(T.ms('Role updated'), 4000);                    // 12 chars → 2220, raised to the 4 s floor
  assert.equal(T.ms(chars(41)), 4000);                         // 1500 + 2460 = 3960 → 4000
  assert.equal(T.ms(chars(42)), 4020);                         // first length above the floor
  assert.equal(T.ms('Blue Note logged. Tap it to mark people paid.'), 1500 + 60 * 45);
  assert.equal(T.ms(chars(108)), 7980);
  assert.equal(T.ms(chars(109)), 8000);                        // 8040 → cap
  assert.equal(T.ms(chars(400)), 8000);
  assert.equal(T.ms(''), 4000);
  assert.equal(T.ms(null), 4000);
});

test('TT-U2 a caller\'s duration: kept when longer, raised when shorter, exact only when asked', () => {
  assert.equal(T.ms('Role updated', { duration: 6000 }), 6000);       // longer than 4000: kept
  assert.equal(T.ms(chars(200), { duration: 10000 }), 10000);         // longer than the cap: still kept
  assert.equal(T.ms('Role updated', { duration: 2500 }), 4000);       // shorter: raised
  assert.equal(T.ms(chars(100), { duration: 5000 }), 7500);           // shorter than this note's reading time
  assert.equal(T.ms('One moment — opening your band…', { duration: 1500, exact: true }), 1500);
  assert.equal(T.ms('x', { exact: true }), 4000);                     // exact with no duration: the rule
  assert.equal(T.ms('x', { duration: 0 }), 4000);
  assert.equal(T.HOLD_AFTER_MS, 1500);
});

test('TT-U3 index.html: toast() goes through the rule, and only the "One moment" note is exact', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(html, /<script src="js\/oot-toast-time\.js"><\/script>/);
  const body = html.slice(html.indexOf('function toast(message, opts){'), html.indexOf('function appPrompt('));
  assert.match(body, /OOT_TOAST_TIME/);
  assert.doesNotMatch(body, /opts\.duration \|\| 2500/);
  const all = [html, ...fs.readdirSync(path.join(ROOT, 'js')).filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(path.join(ROOT, 'js', f), 'utf8'))].join('\n');
  assert.deepEqual(all.match(/toast\('[^']*'[^;]*exact:\s*true/g).map((s) => s.slice(7, 18)), ['One moment ']);
  // The pay-edit wrapper hands every note to toast(), so it gets the same rule.
  assert.match(fs.readFileSync(path.join(ROOT, 'js/oot-pay-edit.js'), 'utf8'), /function toast_\(m, tone\) \{ try \{ toast\(m,/);
});
