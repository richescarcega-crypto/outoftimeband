// Browser tests: the simple Band logo and Band photo sheets (MEDIA-SHEET-SIMPLE, PHOTO-ZOOM-FROM-WHOLE,
// PHOTO-SCROLL-TRAP, REFRAME-LAG; the bandleader approved Dec 26). A fictional band, Harbor Lights Band, starts from an
// empty emulator; its leader signs up and makes the band through the screens, and a bandmate joins by invite link.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build;
//   - pictures are handed to the phone's picker with setInputFiles (a person picks them in the picker Chrome opens);
//   - a range slider is set with locator.fill (a person drags the thumb; the app sees the same `input` event);
//   - read-only probes with page.evaluate / locator.evaluate: pixels of screenshots and the preview canvas are decoded
//     in the page to compare them, and a few values are read (the sheet's scroll position, the open framing);
//   - touches are sent straight to Chrome over CDP (Input.dispatchTouchEvent), as a finger would;
//   - branding and media documents are read from the emulator with rules off, to check what was saved.
//
// Run with: npm run test:browser:some -- browser/mediasheet.browser.test.mjs

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, homeMenuImage, openHomeMenu, homeMenuItem } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const SHEET = require('../../js/oot-brand-sheet.js');
let testEnv, server, browser;
const J = journeys(() => server);
const FIX = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'media');
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const BAND = 'Harbor Lights Band';
let leader = null, B = null;

async function bandId(name) {
  let id = null;
  await testEnv.withSecurityRulesDisabled(async (ctx) => { const qs = await ctx.firestore().collection('bands').where('name', '==', name).get(); id = qs.docs[0] && qs.docs[0].id; });
  return id;
}
async function doc(p) { let d = null; await testEnv.withSecurityRulesDisabled(async (ctx) => { const s = await ctx.firestore().doc(p).get(); d = s.exists ? s.data() : null; }); return d; }
const rect = (page, sel) => page.locator(sel).first().evaluate((e) => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; });
async function openMenu(page) { await page.click('#oot-media .med2-change'); await page.waitForSelector('#oot-media .med2-menu:not([hidden])'); }
async function closeMenu(page) { await page.click('#oot-media .med2-scrim', { position: { x: 12, y: 12 } }); await page.waitForSelector('#oot-media .med2-menu', { state: 'hidden' }); }
async function menuLabels(page) { await page.waitForTimeout(50); return page.$$eval('#oot-media .med2-menu .med2-mrow .med-pick-t', (els) => els.filter((e) => e.getClientRects().length).map((e) => e.textContent.replace(/^\S+\s/, '').trim())); }
async function pick(page, file) { await openMenu(page); await page.setInputFiles('#oot-media .med-file-any', path.join(FIX, file)); await page.waitForSelector('#oot-media[data-ready]:not([data-loading])'); }   // SHORTCUT: setInputFiles
async function saved(page, text) { await page.click('#oot-media .med-save'); await waitForToast(page, (t) => t.text.startsWith(text)); await page.waitForSelector('#oot-media', { state: 'detached' }); }
/** Average colours of a grid of cells over a part of the screen (a screenshot decoded in the page: read-only). */
async function grid(page, r, n = 6) {
  const png = await page.screenshot({ clip: { x: r.x, y: r.y, width: r.w, height: r.h } });
  return page.evaluate(async ({ b64, n }) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = n; c.height = n; const x = c.getContext('2d');
    x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, n, n);
    const d = x.getImageData(0, 0, n, n).data, out = [];
    for (let i = 0; i < n * n; i++) out.push([d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]);
    return out;
  }, { b64: png.toString('base64'), n });
}
/** The preview and Home show the same picture: the inner cells of both grids match within tol per channel. */
function sameGrid(a, b, n, tol, label) {
  let worst = 0;
  for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) { const i = y * n + x; for (let k = 0; k < 3; k++) worst = Math.max(worst, Math.abs(a[i][k] - b[i][k])); }
  assert.ok(worst <= tol, `${label}: the preview and Home differ by up to ${worst} per channel (allowed ${tol})`);
}
/** Home, once it has settled, shows what the preview showed. A slow machine can still be laying Home out (or showing the
 *  saved message) at the first look, so it looks again for up to 8 s; a picture that is really different still fails. */
async function homeMatches(page, want, n, tol, label) {
  for (const end = Date.now() + 8000; ;) {
    const got = await grid(page, await homePhotoRect(page), n);
    try { sameGrid(want, got, n, tol, label); return; } catch (e) { if (Date.now() > end) throw e; console.log('[MS4 looks again]', e.message); await page.waitForTimeout(500); }
  }
}
const inset = (r, k) => ({ x: r.x + k, y: r.y + k, w: r.w - 2 * k, h: r.h - 2 * k });
async function homePhotoRect(page) { await dismissNewHere(page); await dismissSetup(page); return rect(page, '#oot-home-photo'); }
async function previewRect(page) { return inset(await rect(page, '#oot-media .med2-frame'), 2); }
/** Home's "New here?" line sits over the band photo: tap its ✕ (Not now), as a bandleader would, so Home's photo can be compared. */
async function dismissNewHere(page) { const x = page.locator('#oot-newhere .nh-x'); if (await x.count()) { await x.click(); await page.waitForSelector('#oot-newhere', { state: 'detached' }); await page.waitForTimeout(300); } }
/** "Set up your band" sits along the photo's bottom edge while a new leader sets up: its ✕ clears it too. */
async function dismissSetup(page) { const x = page.locator('#oot-setup .su-x'); if (await page.locator('#oot-setup').count()) { await x.waitFor({ state: 'visible' }); await x.click(); await page.waitForSelector('#oot-setup', { state: 'detached' }); await page.waitForTimeout(300); } }

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

test('MS1 Band logo: one preview, one Zoom, Change photo · Save; a round logo on white is cut out by itself; zoom and drag; Home and the top-bar icon follow', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  leader = await J.phone('MS-pat', [], null, PHONE);
  await J.startBand(leader, 'Pat Rivers', 'pat@example.test', BAND);
  B = await bandId(BAND);
  const P = leader.page;
  await J.openTab(P, 'home', '#oot-home-logo');
  await dismissNewHere(P);
  await homeMenuImage(P, 'logo');
  const text = await P.innerText('#oot-media');
  assert.match(text, /^Band logo/);
  assert.match(text, /Zoom\s+Smaller\s+Bigger/);
  for (const gone of [/Framing for/, /Original shape/, /\bCircle\b/, /How it looks in the app/, /Use this framing/, /Reframe/, /Tagline/i, /Support details/, /Band ID/, /Band bar icon/, /Size on Home/])
    assert.doesNotMatch(text, gone, 'not on the sheet any more: ' + gone);
  assert.deepEqual(await P.$$eval('#oot-media .med2-foot button', (bs) => bs.map((b) => b.textContent.trim())), ['Add photo', 'Save'], 'footer: the centred pair');
  assert.equal(await P.isDisabled('#oot-media .med-save'), true, 'nothing to save yet');
  // The footer is a real footer: the preview and slider sit above it, nothing under it.
  const foot = await rect(P, '#oot-media .med2-foot'), ends = await rect(P, '#oot-media .med2-ends');
  assert.ok(ends.y + ends.h <= foot.y + 0.5, 'the footer never covers the sheet');
  const btns = await P.$$eval('#oot-media .med2-foot button', (bs) => bs.map((b) => b.getBoundingClientRect().width));
  assert.ok(btns.every((w) => w < 250), 'no full-width buttons: ' + btns);
  await openMenu(P);
  assert.deepEqual(await menuLabels(P), ['Take a photo', 'Choose from phone', 'Recent photos', 'Band logos saved before'], 'before a picture: the ways to add one');
  await closeMenu(P);
  // A round logo on a white square: cut to a circle silently (no note, no Circle button).
  await pick(P, 'round-logo-white-bg.jpg');
  assert.equal(await P.isVisible('#oot-media .med-note'), false);
  await openMenu(P);
  assert.deepEqual(await menuLabels(P), ['Take a photo', 'Choose from phone', 'Recent photos', 'Band logos saved before', 'Undo round cut-out', 'Adjust small icon']);
  await closeMenu(P);
  const corner = await P.locator('#oot-media .med2-limg').evaluate(async (img) => {   // read-only: the cut-out's corner
    await img.decode(); const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    return [x.getImageData(2, 2, 1, 1).data[3], x.getImageData(c.width / 2, c.height / 2, 1, 1).data[3]];
  });
  assert.deepEqual(corner, [0, 255], 'outside the circle is see-through; the artwork is solid');
  assert.equal(await P.innerText('#oot-media .med2-hint'), 'Drag to move');
  // Zoom (the old Size on Home) and drag.
  const dragShot = async (n) => { if (process.env.DRAG_SHOTS) await P.screenshot({ path: `${process.env.DRAG_SHOTS}/${n}.png` }); };
  await dragShot('open');
  await P.locator('#oot-media .med-zoom').fill('300');
  assert.equal(await P.isVisible('#oot-media .med2-hint'), false, 'DRAG-HINT-COVERS: resized, so nothing covers the logo');
  await dragShot('resized');
  const frame = await previewRect(P);
  const before = await rect(P, '#oot-media .med2-limg');
  const cdp = await leader.ctx.newCDPSession(P);
  const cx = frame.x + frame.w / 2, cy = frame.y + frame.h / 2;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy }] });
  for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx - 4 * i, y: cy - 3 * i }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const after1 = await rect(P, '#oot-media .med2-limg');
  assert.ok(after1.x < before.x - 20 && after1.y < before.y - 15, 'dragging moves the logo: ' + JSON.stringify([before, after1]));
  const prevShare = { w: after1.w / frame.w, x: (after1.x - frame.x) / frame.w, y: (after1.y - frame.y) / frame.h };
  await saved(P, 'Band logo saved');
  const br = await doc(`bands/${B}/branding/current`);
  assert.equal(br.logo.shape, 'circle');
  assert.ok(Math.abs(br.logo.place.s - SHEET.sliderToZoom(300, SHEET.LOGO_MIN, SHEET.LOGO_MAX)) < 0.002, 'Zoom is the size on Home: ' + br.logo.place.s);
  // Home shows what the preview showed: the logo's size and place in the panel.
  await P.waitForSelector('#oot-home-logo[data-state="logo"] #oot-band-logo');
  await P.waitForTimeout(400);
  const hero = await rect(P, '#sc-home .hero'), hl = await rect(P, '#oot-band-logo');
  const homeShare = { w: hl.w / hero.w, x: (hl.x - hero.x) / hero.w, y: (hl.y - hero.y) / hero.h };
  for (const k of ['w', 'x', 'y']) assert.ok(Math.abs(homeShare[k] - prevShare[k]) < 0.02, `Home matches the preview (${k}): ${JSON.stringify({ homeShare, prevShare })}`);
  // The top-bar icon follows the Home framing: the same round cut-out, at 28 px.
  const icon = await P.locator('#oot-band-bar .bb-mark img').evaluate(async (img) => { await img.decode(); const b = img.getBoundingClientRect(); return { h: Math.round(b.height), w: Math.round(b.width), src: img.src.length }; });
  assert.deepEqual([icon.h, icon.w], [28, 28], 'a round icon, 28 px');
  const media = await doc(`bands/${B}/media/${br.logo.assetId}`);
  assert.equal(media.crops.icon.separate, false, 'the icon follows Home');
  assert.equal(media.crops.icon.shape, 'circle');
});

test('MS2 Adjust small icon changes only the icon; Match Home again brings it back', async () => {
  const P = leader.page;
  const homeSrc = await P.getAttribute('#oot-band-logo', 'src'), iconSrc = await P.getAttribute('#oot-band-bar .bb-mark img', 'src');
  await homeMenuImage(P, 'logo');
  await P.waitForSelector('#oot-media[data-ready]');
  assert.equal(await P.isDisabled('#oot-media .med-save'), true, 'reopened unchanged: Save waits for a change');
  await openMenu(P);
  await P.click('#oot-media .med2-m-icon');
  assert.equal((await P.innerText('#oot-media .med2-head')).trim(), 'Small icon');
  assert.deepEqual(await P.$$eval('#oot-media .med2-foot button', (bs) => bs.map((b) => b.textContent.trim())), ['Back', 'Done']);
  assert.match(await P.innerText('#oot-media .med2-bar'), new RegExp(BAND));
  assert.equal(await P.isVisible('#oot-media .med2-match'), false, 'it matches Home now');
  const bar = await rect(P, '#oot-media .med2-bar canvas');
  assert.deepEqual([Math.round(bar.w), Math.round(bar.h)], [28, 28], 'the top bar at its real size');
  await P.locator('#oot-media .med2-icon-zoom').fill('700');
  assert.equal(await P.isVisible('#oot-media .med2-match'), true);
  await P.click('#oot-media .med2-done');
  assert.equal(await P.isDisabled('#oot-media .med-save'), false);
  await saved(P, 'Band logo saved');
  await P.waitForFunction((s) => { const i = document.querySelector('#oot-band-bar .bb-mark img'); return i && i.getAttribute('src') !== s; }, iconSrc);
  const br = await doc(`bands/${B}/branding/current`), media = await doc(`bands/${B}/media/${br.logo.assetId}`);
  assert.equal(media.crops.icon.separate, true);
  assert.ok(media.crops.icon.zoom > 2, 'the icon is zoomed in: ' + media.crops.icon.zoom);
  assert.equal(await P.getAttribute('#oot-band-logo', 'src'), homeSrc, 'the Home logo is unchanged');
  const tabIcon = await P.getAttribute('#sc-cal .oot-hero-logo', 'src');
  assert.notEqual(tabIcon, iconSrc, 'the tab headers use the new icon too');
  // Match Home again.
  await homeMenuImage(P, 'logo'); await P.waitForSelector('#oot-media[data-ready]');
  await openMenu(P); await P.click('#oot-media .med2-m-icon');
  await P.click('#oot-media .med2-match');
  await P.click('#oot-media .med2-done');
  await saved(P, 'Band logo saved');
  const media2 = await doc(`bands/${B}/media/${br.logo.assetId}`);
  assert.equal(media2.crops.icon.separate, false, 'back to following Home');
});

test('MS3 Undo round cut-out: the whole square comes back, on Home too', async () => {
  const P = leader.page;
  await homeMenuImage(P, 'logo'); await P.waitForSelector('#oot-media[data-ready]');
  await openMenu(P);
  await P.click('#oot-media .med2-m-uncut');
  await openMenu(P);
  assert.equal(await P.innerText('#oot-media .med2-m-uncut'), '◯ Cut out round', 'undone: the same row puts the round cut-out back');
  await closeMenu(P);
  const cutSrc = await P.getAttribute('#oot-band-logo', 'src');
  await saved(P, 'Band logo saved');
  const br = await doc(`bands/${B}/branding/current`);
  assert.equal(br.logo.shape, 'original');
  await P.waitForFunction((s) => { const i = document.getElementById('oot-band-logo'); return i && i.getAttribute('src') !== s && i.complete; }, cutSrc, { timeout: 15000 });
  await P.waitForFunction(() => { const l = document.getElementById('oot-home-logo'); return l && l.getAttribute('data-backdrop') === '1'; });
  const corner = await P.locator('#oot-band-logo').evaluate(async (img) => { await img.decode(); const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; const x = c.getContext('2d'); x.drawImage(img, 0, 0); return x.getImageData(2, 2, 1, 1).data[3]; });
  assert.equal(corner, 255, 'the white corners are back');
});

test('MS4 Band photo opens whole; Zoom fills, then crops; Home shows what the preview showed at every zoom; Whole photo resets', async () => {
  const P = leader.page;
  await homeMenuImage(P, 'home');
  const text = await P.innerText('#oot-media');
  assert.match(text, /^Band photo/);
  assert.match(text, /Zoom\s+Whole photo\s+Close-up/);
  for (const gone of [/Fill the frame/, /Show the whole photo/, /Reframe/, /Choose from band images/, /Shows on everyone/, /Add a photo credit/]) assert.doesNotMatch(text, gone);
  await openMenu(P);
  assert.deepEqual(await menuLabels(P), ['Take a photo', 'Choose from phone', 'Recent photos', 'Band images', 'Photo credit']);
  assert.match(await P.innerText('#oot-media .med2-menu'), /Use photos the band is allowed to share/);
  // A credit typed before the photo is picked is saved with it.
  await P.click('#oot-media .med2-m-credit');
  await P.fill('#oot-media .med-credit', 'Jo Marsh Photography');
  await P.click('#oot-media .med2-done');
  await pick(P, 'group-six-landscape.jpg');
  // It opens whole: the smallest zoom, the soft blurred fill above and below, and the hint to slide.
  assert.equal(await P.inputValue('#oot-media .med-zoom'), '0');
  assert.equal(await P.innerText('#oot-media .med2-hint'), 'Slide Zoom to fill');
  assert.equal(await P.isVisible('#oot-media .med2-whole'), false, 'no reset chip at the whole photo');
  const fr = await previewRect(P), A = fr.w / fr.h, lo = SHEET.photoMinZoom(A, 3000, 1500);
  assert.ok(lo < 0.7, 'a wide photo in a near-square frame starts well below the fill point: ' + lo);
  // Fill the frame: slide to the fill point.
  await P.locator('#oot-media .med-zoom').fill(String(SHEET.zoomToSlider(1, lo, SHEET.PHOTO_MAX)));
  assert.equal(await P.innerText('#oot-media .med2-hint'), 'Drag to move');
  assert.equal(await P.isVisible('#oot-media .med2-whole'), true, 'the Whole photo chip appears once zoomed in');
  const gPrev = await grid(P, await previewRect(P));
  await saved(P, 'Band photo saved');
  const br = await doc(`bands/${B}/branding/current`), media = await doc(`bands/${B}/media/${br.homePhoto.assetId}`);
  assert.equal(br.homePhoto.fit, false); assert.equal(media.credit, 'Jo Marsh Photography');
  assert.equal(media.crops.home.wz, 1);
  await P.waitForSelector('#oot-home-photo[data-fit="fill"] img.oot-home-photo-img');
  await P.waitForTimeout(500);
  await homeMatches(P, gPrev, 6, 40, 'filled');
  // Between the two: wider than the frame, not yet filling it. Home keeps the whole-photo look with the blur.
  await homeMenuImage(P, 'home'); await P.waitForSelector('#oot-media[data-ready]');
  assert.equal(await P.inputValue('#oot-media .med-zoom'), String(SHEET.zoomToSlider(1, lo, SHEET.PHOTO_MAX)), 'reopens at its saved framing');
  const mid = Math.round(SHEET.zoomToSlider(1, lo, SHEET.PHOTO_MAX) / 2);
  await P.locator('#oot-media .med-zoom').fill(String(mid));
  assert.equal(await P.isVisible('#oot-media .med2-whole'), true);
  const gMid = await grid(P, await previewRect(P));
  await saved(P, 'Band photo saved');
  await P.waitForSelector('#oot-home-photo[data-fit="whole"] .oot-home-photo-backdrop');
  await P.waitForTimeout(500);
  await homeMatches(P, gMid, 6, 50, 'part-way');   // the soft blur differs a little between the canvas and Home's CSS
  const midRec = (await doc(`bands/${B}/media/${br.homePhoto.assetId}`)).crops.home;
  assert.equal(midRec.fit, true); assert.equal(midRec.h, 1); assert.ok(midRec.w < 1 && midRec.w > 0.5, 'the sides are trimmed, the height whole: ' + midRec.w);
  // Whole photo: one tap back to the start.
  await homeMenuImage(P, 'home'); await P.waitForSelector('#oot-media[data-ready]');
  await P.click('#oot-media .med2-whole');
  assert.equal(await P.inputValue('#oot-media .med-zoom'), '0');
  assert.equal(await P.innerText('#oot-media .med2-hint'), 'Slide Zoom to fill');
  const gWhole = await grid(P, await previewRect(P));
  await saved(P, 'Band photo saved');
  await P.waitForFunction(() => { const s = document.getElementById('oot-home-photo'); const i = s && s.querySelector('img'); return s && s.getAttribute('data-fit') === 'whole' && i && i.complete && i.naturalWidth === 1200; });
  await P.waitForTimeout(500);
  await homeMatches(P, gWhole, 6, 50, 'whole');
});

test('MS5 REFRAME-LAG and PHOTO-SCROLL-TRAP: the sheet opens at once and stays put; it fits the phone; on a short screen a swipe on the preview scrolls the sheet', async () => {
  const P = leader.page;
  // Opens at once with the saved photo, and nothing moves when its original arrives.
  await P.click('#home-menu-btn');
  const t0 = Date.now();
  await P.click('#home-menu-popup .hm-change-photo');
  await P.waitForSelector('#oot-media .med2-frame', { state: 'visible' });
  const shownIn = Date.now() - t0;
  assert.ok(shownIn < 700, 'the sheet shows at once: ' + shownIn + ' ms');
  const f0 = await rect(P, '#oot-media .med2-frame');
  await P.waitForSelector('#oot-media[data-ready]');
  const f1 = await rect(P, '#oot-media .med2-frame');
  assert.ok(Math.abs(f0.y - f1.y) < 1 && Math.abs(f0.h - f1.h) < 1, 'the preview does not jump: ' + JSON.stringify([f0, f1]));
  // On this phone the sheet fits: the preview takes every drag (up and down too).
  const fits = await P.locator('#oot-media .med2-main').evaluate((m) => m.scrollHeight <= m.clientHeight + 1);   // read-only
  assert.ok(fits, 'the sheet fits the screen');
  assert.equal(await P.locator('#oot-media .med2-frame').evaluate((e) => e.style.touchAction), 'none');
  await P.click('#oot-media .med-close');
  // A short screen (a phone turned sideways, or split screen): the sheet scrolls, and a swipe starting on the preview scrolls it.
  await P.setViewportSize({ width: 390, height: 340 });
  await homeMenuImage(P, 'home'); await P.waitForSelector('#oot-media[data-ready]');
  const main = P.locator('#oot-media .med2-main');
  assert.ok(await main.evaluate((m) => m.scrollHeight > m.clientHeight + 20), 'on a short screen the sheet scrolls');
  assert.equal(await P.locator('#oot-media .med2-frame').evaluate((e) => e.style.touchAction), 'pan-y', 'vertical swipes on the preview scroll the sheet');
  const fr = await previewRect(P), cdp = await leader.ctx.newCDPSession(P);
  const x = fr.x + fr.w / 2, y = Math.min(fr.y + fr.h - 10, 300);
  const top0 = await main.evaluate((m) => m.scrollTop);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= 12; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - 10 * i }] }); await P.waitForTimeout(16); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await P.waitForTimeout(400);
  const top1 = await main.evaluate((m) => m.scrollTop), max = await main.evaluate((m) => m.scrollHeight - m.clientHeight);
  assert.ok(top1 > top0 + Math.min(40, max - 2), 'a swipe up that starts on the preview scrolls the sheet: ' + top0 + ' → ' + top1 + ' of ' + max);
  await P.click('#oot-media .med-close');
  await P.setViewportSize(PHONE.viewport);
});

test('MS7 PHOTO-DISCARD: closing with an unsaved picture asks first; Keep editing keeps it, Discard changes leaves Home as it was; nothing changed just closes', async () => {
  const P = leader.page, before = await doc(`bands/${B}/branding/current`);
  const ask = async (msg) => {
    await P.waitForSelector('#app-confirm', { state: 'visible', timeout: 5000 });
    assert.equal(await P.innerText('#app-confirm-title'), 'Discard changes?');
    assert.equal(await P.innerText('#app-confirm-message'), msg);
  };
  // Changed: Zoom moved, then the X.
  await homeMenuImage(P, 'home'); await P.waitForSelector('#oot-media[data-ready]');
  await P.locator('#oot-media .med-zoom').fill('900');
  await P.click('#oot-media .med-close');
  await ask("You changed this photo but haven't saved it.");
  await P.screenshot({ path: path.join(process.env.TMPDIR || '/tmp', 'ms7-discard.png') });
  await P.click('#app-confirm-cancel');
  await P.waitForSelector('#app-confirm', { state: 'hidden' });
  assert.equal(await P.inputValue('#oot-media .med-zoom'), '900', 'Keep editing: the change is still there');
  assert.equal(await P.isDisabled('#oot-media .med-save'), false);
  // The phone's Back asks the same way.
  await P.goBack();
  await ask("You changed this photo but haven't saved it.");
  await P.click('#app-confirm-ok');
  await P.waitForSelector('#oot-media', { state: 'detached' });
  // A new logo picked, then a tap outside the sheet.
  await homeMenuImage(P, 'logo'); await P.waitForSelector('#oot-media[data-ready]');
  await pick(P, 'group-six-landscape.jpg');
  await P.waitForSelector('#oot-media .med-save:not([disabled])');
  await P.mouse.click(4, 4);
  await ask("You changed this logo but haven't saved it.");
  await P.click('#app-confirm-ok');
  await P.waitForSelector('#oot-media', { state: 'detached' });
  assert.deepEqual(await doc(`bands/${B}/branding/current`), before, 'nothing was saved');
  // Nothing changed: it just closes.
  await homeMenuImage(P, 'home'); await P.waitForSelector('#oot-media[data-ready]');
  await P.click('#oot-media .med-close');
  await P.waitForSelector('#oot-media', { state: 'detached' });
  assert.equal(await P.isVisible('#app-confirm'), false);
});

test('MS6 a bandmate\'s phone shows the new logo and photo; the words under the logo and the band ID have their own homes', async () => {
  const P = leader.page;
  // Words under the logo: Home ⋮ → Words under the logo.
  await openHomeMenu(P);
  await (await homeMenuItem(P, 'Words under the logo')).click();
  await P.waitForSelector('#app-prompt-input', { state: 'visible' });
  await P.fill('#app-prompt-input', 'Live on the Harbor');
  await P.click('#app-prompt-ok');
  await waitForToast(P, (t) => t.text.startsWith('Saved: the words under the logo'));
  await P.waitForFunction(() => { const t = document.getElementById('oot-home-tagline'); return t && t.textContent === 'Live on the Harbor'; });
  // Band ID: Home ⋮ → App version & updates → Support details.
  await openHomeMenu(P);
  await (await homeMenuItem(P, 'App version & updates')).click();
  await P.click('#version-modal .ver-support > summary');
  assert.equal(await P.innerText('#version-modal .ver-band-id'), 'Band ID, if support asks for it: ' + B);
  await P.click('#version-modal .moh button');
  // A bandmate joins and sees the same pictures.
  const link = await J.inviteLink(P);
  const sam = await J.phone('MS-sam', [], null, PHONE);
  await J.join(sam, link, 'Sam Lee', 'sam@example.test', BAND);
  const S = sam.page;
  await J.openTab(S, 'home', '#oot-home-logo');
  await S.waitForSelector('#oot-home-logo[data-state="logo"] #oot-band-logo');
  await S.waitForSelector('#oot-home-photo[data-state="photo"] img.oot-home-photo-img');
  assert.equal(await S.getAttribute('#oot-band-logo', 'src'), await P.getAttribute('#oot-band-logo', 'src'), 'the same logo');
  assert.equal(await S.getAttribute('#oot-home-photo img.oot-home-photo-img', 'src'), await P.getAttribute('#oot-home-photo img.oot-home-photo-img', 'src'), 'the same photo');
  assert.equal(await S.getAttribute('#oot-home-photo', 'data-fit'), 'whole');
  assert.equal(await S.getAttribute('#oot-band-bar .bb-mark img', 'src'), await P.getAttribute('#oot-band-bar .bb-mark img', 'src'), 'the same top-bar icon');
  assert.equal(await S.innerText('#oot-home-tagline'), 'Live on the Harbor');
  // A musician can't change them: no Change logo or Words under the logo in their Home ⋮.
  await openHomeMenu(S);
  assert.equal(await S.locator('#home-menu-popup .hm-change-logo, #home-menu-popup .hm-tagline').count(), 0);
});
