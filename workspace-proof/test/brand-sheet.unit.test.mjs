// MEDIA-SHEET-SIMPLE / PHOTO-ZOOM-FROM-WHOLE unit test (Dec 26): the Band photo sheet's one Zoom slider, from the whole
// photo to a close-up (js/oot-brand-sheet.js, the module the app loads). No shortcuts: plain math, no browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const S = require('../../js/oot-brand-sheet.js');
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;

test('BS-U1 cover crop and the smallest zoom: a wide photo in a near-square frame starts whole', () => {
  const A = 386 / 373;   // the Home photo panel on a 390×844 phone
  assert.deepEqual(S.coverCrop(A, 3000, 1500).h, 1);
  assert.ok(near(S.coverCrop(A, 3000, 1500).w, A / 2));
  assert.ok(near(S.photoMinZoom(A, 3000, 1500), A / 2), 'the whole width fits at zoom A/2');
  assert.ok(near(S.photoMinZoom(A, 1500, 3000), 0.5 / A), 'a tall photo: the whole height fits');
  assert.equal(S.photoMinZoom(4 / 3, 1200, 900), 1, 'a photo of the frame\'s shape fills it at once');
});

test('BS-U2 zooming in shows less, continuously: whole → fill → close-up', () => {
  const A = 1, iw = 2000, ih = 1000, lo = S.photoMinZoom(A, iw, ih);
  const whole = S.photoCrop(A, iw, ih, lo), fill = S.photoCrop(A, iw, ih, 1), close = S.photoCrop(A, iw, ih, 2);
  assert.deepEqual([whole.w, whole.h], [1, 1], 'the whole photo');
  assert.ok(near(fill.w, 0.5) && fill.h === 1, 'fill: the frame\'s shape out of the middle');
  assert.ok(near(close.w, 0.25) && near(close.h, 0.5), 'close-up: half of that');
  const mid = S.photoCrop(A, iw, ih, 0.75);
  assert.ok(near(mid.w, 2 / 3) && mid.h === 1, 'part-way: the height whole, the sides trimmed');
  assert.equal(S.photoIsWhole(lo), true); assert.equal(S.photoIsWhole(0.75), true); assert.equal(S.photoIsWhole(1), false);
  // Moving stays inside the photo.
  const moved = S.photoCrop(A, iw, ih, 2, 0.99, 0.01);
  assert.ok(near(moved.x, 0.75) && moved.y === 0, 'dragged to the corner, the crop stops at the edges');
});

test('BS-U3 what is saved, and how old framings reopen', () => {
  const A = 1, iw = 2000, ih = 1000, lo = S.photoMinZoom(A, iw, ih);
  const r = S.photoRecord(A, iw, ih, 0.75, 0.5, 0.5);
  assert.equal(r.fit, true, 'below the fill point Home shows it over its blur');
  assert.equal(r.wz, 1); assert.equal(r.zoom, 0.75); assert.equal(r.aspect, A);
  assert.equal(S.photoZoomFromRecord(r, A, iw, ih), 0.75, 'a new framing reopens where it was');
  assert.equal(S.photoZoomFromRecord({ fit: true, zoom: 1 }, A, iw, ih), lo, 'an old Show the whole photo framing opens whole');
  assert.equal(S.photoZoomFromRecord({ fit: false, zoom: 1.6 }, A, iw, ih), 1.6, 'an old Fill the frame framing keeps its zoom');
  assert.equal(S.photoZoomFromRecord({ fit: false }, A, iw, ih), 1, 'an old fill with no zoom: the fill point');
  assert.equal(S.photoZoomFromRecord(null, A, iw, ih), lo, 'nothing saved: the whole photo');
  assert.equal(S.photoRecord(A, iw, ih, 1, 0.5, 0.5).fit, false);
  // A photo with the frame's own shape: the Whole photo end (zoom 1) is still saved whole, so a phone with a taller
  // Home shows all of it rather than cutting its sides; zoomed in, it fills.
  assert.equal(S.photoRecord(2, 2000, 1000, 1, 0.5, 0.5).fit, true);
  assert.equal(S.photoRecord(2, 2000, 1000, 1.2, 0.5, 0.5).fit, false);
});

test('BS-U4 the slider: a log scale from the smallest zoom to the largest, there and back', () => {
  const lo = 0.5;
  assert.equal(S.sliderToZoom(0, lo, S.PHOTO_MAX), lo);
  assert.ok(near(S.sliderToZoom(1000, lo, S.PHOTO_MAX), S.PHOTO_MAX));
  for (const z of [0.5, 0.7, 1, 1.3, 2, 4]) assert.ok(Math.abs(S.sliderToZoom(S.zoomToSlider(z, lo, S.PHOTO_MAX), lo, S.PHOTO_MAX) - z) / z < 0.003, 'round trip ' + z);
  assert.ok(near(S.sliderToZoom(500, 1, 4), 2), 'each step feels the same: half way is ×2 of ×4');
  assert.equal(S.zoomToSlider(1, 1, 1), 0, 'no room to zoom: the slider rests at 0');
  // The logo's Zoom is its size on Home, a share of the panel's width.
  assert.equal(S.zoomToSlider(S.LOGO_MIN, S.LOGO_MIN, S.LOGO_MAX), 0);
  assert.equal(S.zoomToSlider(S.LOGO_MAX, S.LOGO_MIN, S.LOGO_MAX), 1000);
});
