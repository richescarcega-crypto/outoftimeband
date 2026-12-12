// Unit tests: finding a logo's artwork inside a plain, checkerboard or transparent background.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const M = require('../../js/oot-media.js');

/** A w×h RGBA image: a disc of colour `ink` (radius r, centre cx, cy) on `bg(x, y)`. */
function disc(w, h, cx, cy, r, bg, ink = [20, 40, 200, 255], whiteDot = false) {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, inside = (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r;
    let p = inside ? ink : bg(x, y);
    if (inside && whiteDot && Math.abs(x - cx) < r * 0.3 && Math.abs(y - cy) < 3) p = [255, 255, 255, 255]; // white lettering
    d.set(p, i);
  }
  return d;
}
const white = () => [255, 255, 255, 255];
const checker = (x, y) => ((Math.floor(x / 8) + Math.floor(y / 8)) % 2 ? [204, 204, 204, 255] : [255, 255, 255, 255]);
const clear = () => [0, 0, 0, 0];

test('MD1 a round logo on white, on a baked-in checkerboard, or transparent: found, round, its box', () => {
  for (const [name, bg] of [['white', white], ['checker', checker], ['transparent', clear]]) {
    const a = M.findArtwork(disc(200, 200, 100, 100, 98, bg, undefined, true), 200, 200);
    assert.equal(a.background, true, name);
    assert.equal(a.round, true, name);
    assert.ok(Math.abs(a.w - 0.98) < 0.02 && Math.abs(a.h - 0.98) < 0.02, name + ' box ' + a.w + '×' + a.h);
    assert.ok(Math.abs(a.cx - 0.5) < 0.01 && Math.abs(a.cy - 0.5) < 0.01, name + ' centre');
  }
});
test('MD2 a small off-centre round logo with a wide margin: the box is the artwork, not the image', () => {
  const a = M.findArtwork(disc(300, 200, 120, 90, 60, checker), 300, 200);
  assert.equal(a.round, true);
  assert.ok(Math.abs(a.w * 300 - 120) <= 2 && Math.abs(a.h * 200 - 120) <= 2, a.w * 300 + '×' + a.h * 200);
  assert.ok(Math.abs(a.cx * 300 - 120) <= 1 && Math.abs(a.cy * 200 - 90) <= 1);
});
test('MD3 artwork running to the edges (a photo, a dark square logo) has no background; a square block is not round', () => {
  assert.equal(M.findArtwork(disc(100, 100, 50, 50, 200, white), 100, 100).background, false, 'ink to the edges');
  const dark = M.findArtwork(disc(100, 100, 50, 50, 45, () => [26, 26, 26, 255]), 100, 100);
  assert.equal(dark.background, false, 'a dark square behind the circle is part of the artwork (r968’s logo.jpg)');
  const block = new Uint8ClampedArray(100 * 100 * 4);
  for (let y = 0; y < 100; y++) for (let x = 0; x < 100; x++) block.set((x >= 10 && x < 90 && y >= 10 && y < 90) ? [200, 30, 30, 255] : [255, 255, 255, 255], (y * 100 + x) * 4);
  const b = M.findArtwork(block, 100, 100);
  assert.equal(b.background, true); assert.equal(b.round, false, 'a square block keeps its corners');
});
test('MD4 two lines of lettering in a square-ish box (corners empty) are not a round logo', () => {
  const w = 120, h = 100, d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const line = (y >= 12 && y < 40) || (y >= 60 && y < 88);
    const letter = line && x >= 10 && x < 110 && (Math.floor((x - 10) / 9) % 2 === 0);
    d.set(letter ? [240, 190, 30, 255] : [0, 0, 0, 0], (y * w + x) * 4);
  }
  const a = M.findArtwork(d, w, h);
  assert.equal(a.background, true);
  assert.equal(a.round, false);
});
test('MD5 on a transparent background, white lettering beside a disc is artwork: the box takes it in, not round', () => {
  const w = 280, h = 120, d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const inDisc = (x - 60) ** 2 + (y - 60) ** 2 <= 55 * 55;
    const white = !inDisc && x >= 130 && x < 270 && y >= 40 && y < 80 && (Math.floor(x / 10) % 2 === 0);
    d.set(inDisc ? [250, 180, 40, 255] : white ? [255, 255, 255, 255] : [0, 0, 0, 0], (y * w + x) * 4);
  }
  const a = M.findArtwork(d, w, h);
  assert.equal(a.background, true);
  assert.equal(a.round, false);
  assert.ok(a.w * w > 200, 'the white lettering is inside the box (' + Math.round(a.w * w) + ' px wide)');
});

test('MD6 a picture too small for where it goes gets a gentle size note; a big enough one gets none', () => {
  assert.equal(M.sizeAdvice('home', 1600, 1200), '');
  assert.match(M.sizeAdvice('home', 640, 480), /small \(640 × 480 pixels\).*at least 1200 pixels wide.*You can still save this one\./);
  assert.equal(M.sizeAdvice('logo', 800, 300), '', 'a wide logo is judged by its long side');
  assert.match(M.sizeAdvice('logo', 400, 400), /at least 1000 pixels across.*see-through background/);
  assert.match(M.sizeAdvice('portrait', 200, 260), /at least 500 pixels/);
  assert.equal(M.sizeAdvice('portrait', 600, 600), '');
  assert.equal(M.sizeAdvice('icon', 10, 10), '', 'no note for slots made by the app itself');
  assert.equal(M.sizeAdvice('home', 0, 0), '');
});
