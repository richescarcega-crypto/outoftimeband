// TABLET-APP unit test: the one rule that decides "tablet layout" (js/oot-tablet.js, the module the app loads in <head>).
// No shortcuts: a pure function, no browser. What the page does with the answer: browser/tabletapp.browser.test.mjs;
// that a phone looks exactly as before: browser/phonesame.browser.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const { decide } = require('../../js/oot-tablet.js');
const OFF = { on: false, side: false }, UP = { on: true, side: false }, SIDE = { on: true, side: true };
/** A window w × h on a screen sw × sh. */
const at = (w, h, sw = w, sh = h, more = {}) => decide({ w, h, sw, sh, touch: true, typing: false, was: null, ...more });

test('TR-U1 phones never get it: upright, sideways, keyboard open, in either direction', () => {
  for (const [w, h] of [[360, 640], [360, 740], [375, 667], [390, 844], [412, 915], [430, 932], [440, 956], [480, 1040]]) {
    assert.deepEqual(at(w, h), OFF, w + ' x ' + h);
    assert.deepEqual(at(h, w), OFF, 'sideways ' + h + ' x ' + w);
    assert.deepEqual(at(w, h - 330, w, h, { typing: true }), OFF, 'keyboard ' + w + ' x ' + h);
    assert.deepEqual(at(h, w - 200, h, w, { typing: true }), OFF, 'keyboard, sideways ' + h + ' x ' + w);
    assert.deepEqual(at(980, 2100, w, h), OFF, 'a page laid out wide (980) on a ' + w + ' px phone');
  }
});
test('TR-U2 tablets: tabs along the bottom upright, down the left sideways', () => {
  for (const [w, h] of [[744, 1133], [768, 1024], [810, 1080], [834, 1194], [1024, 1366], [712, 1138], [800, 1280]]) {
    assert.deepEqual(at(w, h), UP, w + ' x ' + h);
    assert.deepEqual(at(h, w), SIDE, 'sideways ' + h + ' x ' + w);
  }
  assert.deepEqual(at(1194, 700, 1194, 834), SIDE);   // Safari's own bars take some of the height
});
test('TR-U3 the keyboard never turns it: upright or sideways, however little height is left', () => {
  assert.deepEqual(at(834, 600, 834, 1194, { typing: true, was: { on: true, side: false, w: 834 } }), UP);
  assert.deepEqual(at(1024, 700, 1024, 1366, { typing: true, was: { on: true, side: false, w: 1024 } }), UP);   // now wider than tall
  assert.deepEqual(at(1194, 340, 1194, 834, { typing: true, was: { on: true, side: true, w: 1194 } }), SIDE);
  // iPadOS always reports its screen upright, whichever way it is held.
  assert.deepEqual(at(1194, 834, 834, 1194), SIDE);
  assert.deepEqual(at(1194, 340, 834, 1194, { typing: true }), SIDE);
  assert.deepEqual(at(834, 1194, 834, 1194), UP);
  // Split screen on a big tablet, 950 of 1366: nothing says which side it is, so the answer before the keyboard stands.
  assert.deepEqual(at(950, 1000, 1366, 1024), UP);
  assert.deepEqual(at(950, 600, 1366, 1024, { typing: true, was: { on: true, side: false, w: 950 } }), UP);
});
test('TR-U4 split screen: a narrow window on a tablet gets the phone layout, a wide one the tablet layout', () => {
  assert.deepEqual(at(320, 834, 1194, 834), OFF);
  assert.deepEqual(at(507, 768, 1024, 768), OFF);
  assert.deepEqual(at(592, 834, 1194, 834), OFF);
  assert.deepEqual(at(699, 1024, 1366, 1024), OFF);
  assert.deepEqual(at(700, 1024, 1366, 1024), UP);
  assert.deepEqual(at(860, 834, 1194, 834), UP);      // wider than tall, but too narrow for tabs, a list and a page side by side
  assert.deepEqual(at(980, 834, 1366, 1024), SIDE);
});
test('TR-U6 a computer without touch keeps what it has today, at any size', () => {
  for (const [w, h] of [[1280, 800], [1440, 900], [1920, 1080], [900, 700]]) {
    assert.deepEqual(at(w, h, 1920, 1080, { touch: false }), OFF, w + ' x ' + h);
    assert.equal(at(w, h, 1920, 1080).on, true, 'the same window on a touch screen');
  }
});
test('TR-U5 one switch: only js/oot-tablet.js sets the classes, and every tablet style is under them', () => {
  const css = fs.readFileSync(path.join(ROOT, 'css/oot-tablet.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const body = css.slice(css.indexOf('{') + 1, css.lastIndexOf('}'));
  assert.match(css.trim(), /^@layer oot-tablet \{/, 'all of it is in the layer');
  const flat = body.replace(/@media [^{]+\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g, '$1');
  let n = 0;
  for (const [, sel, decl] of flat.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    // Split at the commas between selectors, not the ones inside :is(…).
    let depth = 0, one = ''; const all = [];
    for (const c of sel.trim()) { if (c === '(') depth++; if (c === ')') depth--; if (c === ',' && !depth) { all.push(one); one = ''; } else one += c; }
    all.push(one);
    for (const s of all) { n++; assert.match(s.trim(), /^html\.oot-tablet\b/, 'not under the class: ' + s.trim()); }
    // Inside a layer a plain declaration loses to everything; only the custom properties this file owns can go without.
    for (const d of decl.split(';').map((x) => x.trim()).filter(Boolean)) if (!/^--(tab|len)/.test(d)) assert.match(d, /!important$/, sel.trim() + ' { ' + d + ' }');
  }
  assert.ok(n > 60, 'read ' + n + ' selectors');
  for (const f of fs.readdirSync(path.join(ROOT, 'js')).filter((x) => x.endsWith('.js'))) {
    if (f === 'oot-tablet.js') continue;
    assert.doesNotMatch(fs.readFileSync(path.join(ROOT, 'js', f), 'utf8'), /classList\.(add|toggle|remove)\(['"]oot-(tablet|side)['"]/, f);
  }
});
