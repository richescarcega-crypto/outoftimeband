// HOME-FIT unit test: Home's sizing (js/oot-home-fit.js, the file as the app loads it) runs to its end and swallows no error.
// Why: a helper named like a variable inside fit() stopped it halfway on every phone with a band photo. The app's own catch
// hid the error, the logo was cut, and sideways the next rehearsal and gig were pushed off the screen.
// Shortcut a customer can't take: a stand-in page with given sizes, no browser. The real page: browser/phonesame.browser.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';

const FILE = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../js/oot-home-fit.js');
const SRC = fs.readFileSync(FILE, 'utf8');
const cls = (...n) => ({ contains: (c) => n.includes(c) });

/** Home on a screen vw x vh: its photo row's size, the pills' height, and a photo (null: none; drawn: false: still on its way). */
function home({ vw, vh, row, pills = 64, photo, over = 0, tablet = false, src = SRC }) {
  const el = (w, h, more = {}) => {
    const props = {}, attrs = {};
    return Object.assign({ props, attrs, offsetParent: {}, clientWidth: w, clientHeight: h, scrollHeight: h,
      style: { setProperty: (k, v) => { props[k] = v; }, getPropertyValue: (k) => props[k] || '' },
      getBoundingClientRect: () => ({ width: w, height: h }), querySelector: () => null, remove() {}, insertBefore(n) { this.backdrop = n; },
      getAttribute: (k) => (k in attrs ? attrs[k] : null), hasAttribute: (k) => k in attrs, setAttribute: (k, v) => { attrs[k] = v; }, removeAttribute: (k) => { delete attrs[k]; } }, more);
  };
  const sc = el(vw, vh - 90, { scrollHeight: vh - 90 + over }), ids = { 'sc-home': sc, 'home-social-row': el(...row), 'oot-twin': el(vw, pills) };
  if (photo) {
    const img = el(row[0] - 4, row[1] - 4, { complete: photo.drawn !== false, naturalWidth: photo.w, naturalHeight: photo.h }); img.attrs.src = 'p.jpg';
    const slot = ids['oot-home-photo'] = el(row[0] - 4, row[1] - 4, { querySelector: (q) => (/img/.test(q) && photo.drawn !== false ? img : null) });
    slot.attrs['data-fit'] = 'fill'; slot.attrs['data-shape'] = String(photo.h / photo.w);
  }
  const frames = [], win = { innerHeight: vh, addEventListener() {}, requestAnimationFrame: (f) => frames.push(f), _ootTab: () => tablet };
  const document = { readyState: 'complete', body: { classList: cls('oot-band-mode', 'oot-twin') }, head: { appendChild() {} }, documentElement: { clientHeight: vh },
    getElementById: (i) => ids[i] || null, createElement: () => el(0, 0), addEventListener() {} };
  vm.runInNewContext(src, { window: win, document, MutationObserver: class { observe() {} }, setTimeout: () => 0 }, { filename: FILE });
  assert.ok(frames.length, 'Home asked to be sized'); while (frames.length) frames.shift()();      // as the page does it: inside the app's own catch
  return { grow: parseFloat(sc.props['--oot-hero-grow']), k: sc.props['--oot-logo-k'], room: ids['oot-home-photo'] && ids['oot-home-photo'].attrs['data-room'], failed: win._ootHomeFitError, done: win._ootHomeFitDone };
}
const PHONES = { '390 x 844': { vw: 390, vh: 844, row: [386, 384] }, '412 x 915': { vw: 412, vh: 915, row: [408, 455] }, '360 x 740': { vw: 360, vh: 740, row: [356, 280] }, '844 x 390': { vw: 480, vh: 390, row: [476, 0.5], over: 90 } };
const PHOTOS = { 'a photo': { w: 772, h: 740 }, 'a wide strip': { w: 1600, h: 500 }, 'a tall photo': { w: 600, h: 1200 }, 'a photo on its way': { w: 772, h: 740, drawn: false }, 'no photo': null };

test('HF1 on every phone size, with every kind of band photo, Home is sized to the end and no error is swallowed', () => {
  for (const [size, at] of Object.entries(PHONES)) for (const [what, photo] of Object.entries(PHOTOS)) {
    const r = home({ ...at, photo }), name = size + ', ' + what;
    assert.equal(r.failed, undefined, name + ': ' + (r.failed && r.failed.stack));
    assert.equal(r.done, 1, name + ': fit() reached its end'); assert.ok(Number.isFinite(r.grow), name);
  }
});
test('HF2 the sizes themselves: spare height goes to the logo; a strip shows whole; a crowded Home shrinks the logo', () => {
  const spare = home({ ...PHONES['390 x 844'], photo: PHOTOS['a photo'] }); assert.ok(spare.grow > 6, 'the logo panel grew: ' + spare.grow);
  assert.equal(home({ ...PHONES['390 x 844'], photo: PHOTOS['a wide strip'] }).room, 'whole');
  const side = home({ ...PHONES['844 x 390'], photo: PHOTOS['a photo'] }); assert.equal(side.grow, 130 - 277, 'sideways the logo panel is at its smallest'); assert.ok(Number(side.k) < 1);
});
test('HF3 a tablet: sized to the end too', () => {
  for (const photo of Object.values(PHOTOS)) { const r = home({ vw: 1194, vh: 834, row: [560, 500], photo, tablet: true }); assert.equal(r.failed, undefined, r.failed && r.failed.stack); assert.equal(r.done, 1); }
});
test('HF4 this check catches the fault it was written for: a helper hidden by a variable inside fit()', () => {
  const bad = SRC.replace(/\bshowWhole\(/g, 'whole('); assert.notEqual(bad, SRC);
  const r = home({ ...PHONES['390 x 844'], photo: PHOTOS['a photo'], src: bad });
  assert.match(String(r.failed), /whole is not a function/); assert.equal(r.done, undefined);
});
