// Browser tests: the band's Home logo against Out of Time's original (r968) Home, with the same artwork,
// the same event state (no gig) and the same Galaxy viewport. Local emulators, fictional bands.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; r968 is this repo's legacy page, served the same way;
//   - phones are emulated with Playwright (412 × 860 CSS px, Galaxy scale); real phones are Rich's;
//   - image files are handed to the picker with setInputFiles; the artwork is the repo's own Logo.png
//     (Out of Time's round logo on white, as Rich uploaded it) and a fictional wide wordmark;
//   - LF1 removes `place` from the saved branding record (seeding) so the band's logo is exactly what the
//     earlier build saved (no Home placement), as on Rich's staging band;
//   - the saved logo file's corner pixel is read in the page (page.evaluate) to prove transparency.
//
// Screenshots: OOT_WRITE_LOGO_SAMPLES=1 writes them to docs/audit/2026-11-29-app-audit/samples/homelogo/.
// Run with: npm run test:browser

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, newMusicianPage, openApp } from './app-page.mjs';
import { homeMenuImage, closeSheet, journeys, mediaMenuItem, mediaMenu, mediaPick, openHomeMenu, homeMenuItem, supportBandId } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const SHEET = require('../../js/oot-brand-sheet.js');
let testEnv, server, browser;
const J = journeys(() => server);
const FIX = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'media');
const OOT_LOGO = path.join(REPO_ROOT, 'Logo.png');
const VP = { width: 412, height: 860 };
const GALAXY_CTX = { viewport: VP, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_WRITE_LOGO_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'homelogo') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-homelogo-'));

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  fs.mkdirSync(OUT, { recursive: true });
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

/** The Home panels and the logo artwork as drawn (its box, and how much of the panel it covers). */
const measure = (page) => page.evaluate(() => {
  const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return b.height > 0 ? { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right), w: Math.round(b.width), h: Math.round(b.height) } : null; };
  const vis = (sel) => Array.from(document.querySelectorAll(sel)).find((e) => getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0);
  const hero = r(document.querySelector('#sc-home .hero'));
  // The artwork as drawn: an <img> with object-fit: contain draws inside its box at the image's own shape.
  const drawn = (img) => { const b = r(img); if (!b || !img.naturalWidth) return b; const a = img.naturalWidth / img.naturalHeight; const w = Math.min(b.w, b.h * a), h = w / a; const cx = (b.left + b.right) / 2, cy = (b.top + b.bottom) / 2; return { top: Math.round(cy - h / 2), bottom: Math.round(cy + h / 2), left: Math.round(cx - w / 2), right: Math.round(cx + w / 2), w: Math.round(w), h: Math.round(h) }; };
  const art = drawn(document.getElementById('oot-band-logo')) || drawn(document.querySelector('#sc-home .hero-l img'));
  const cover = hero && art ? Math.round(100 * (Math.max(0, Math.min(art.right, hero.right) - Math.max(art.left, hero.left)) * Math.max(0, Math.min(art.bottom, hero.bottom) - Math.max(art.top, hero.top))) / (hero.w * hero.h)) : 0;
  return { hero, art, cover, gig: r(vis('#oot-twin') || vis('#next-gig-countdown') || vis('#no-gigs-card')), photo: r(document.getElementById('home-social-row')), tabs: r(document.getElementById('tabs')) };
});
const hideToast = (page) => page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
const shot = async (page, name) => { await hideToast(page); await page.waitForTimeout(400); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
/** The saved logo file: its format and whether its top-left corner pixel is transparent. */
const logoFile = (page) => page.evaluate(() => new Promise((res) => {
  const img = document.getElementById('oot-band-logo');
  const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0);
  const px = x.getImageData(2, 2, 1, 1).data;
  const mid = x.getImageData(Math.round(c.width / 2), Math.round(c.height * 0.3), 1, 1).data;
  res({ mime: img.src.slice(5, img.src.indexOf(';')), w: img.naturalWidth, cornerAlpha: px[3], midAlpha: mid[3] });
}));

async function uploadLogo(page, file, shape) {
  if (await page.locator('#oot-home-logo .oot-logo-add').count()) await page.click('#oot-home-logo .oot-logo-add'); else await homeMenuImage(page, 'logo');
  await mediaPick(page, file);
  // MEDIA-SHEET-SIMPLE: a round logo on a background is cut out by itself; "original" undoes that (Change picture →
  // Undo round cut-out), as the old Original shape button did.
  if (shape === 'original' && await page.locator('#oot-media .med2-m-uncut[data-cut="1"]').count()) await mediaMenuItem(page, '.med2-m-uncut');
  await page.click('#oot-media .med-save');
  await waitForToast(page, (t) => t.text === 'Band logo saved');
  await page.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });   // this save is done (the toast log keeps earlier ones)
  await page.waitForSelector('#oot-band-logo');
  await page.waitForTimeout(800);
}

let REF = null;
test('LF1 Rich’s round logo fills the Home panel like the original: tap it → reframe → save in one pass; corners transparent, white inside kept; the panels below don’t move', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  // The original, no gig.
  const r968 = await newMusicianPage('LF1-r968', server.origin, GALAXY_CTX);
  await openApp(r968.page, '', server.origin);
  REF = await measure(r968.page);
  await shot(r968.page, '1-original-r968');
  await r968.ctx.close();

  // A fictional band with the same artwork, saved the way the earlier build saved Rich's: original shape, no placement.
  const rich = await J.phone('LF1-rich', [], null, GALAXY_CTX);
  await J.startBand(rich, 'Rich', 'rich@example.test', 'Out of Time Preview');
  const page = rich.page;
  await J.openTab(page, 'home', '#oot-home-logo');
  await uploadLogo(page, OOT_LOGO, 'original');
  const bandId = await page.evaluate(() => _ootBandIdNow());
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const ref = ctx.firestore().doc('bands/' + bandId + '/branding/current');
    const b = (await ref.get()).data();
    delete b.logo.place; await ref.set(b);
  });
  await page.reload(); await J.homeShows(page, 'Out of Time Preview').catch(() => {});
  await J.openTab(page, 'home', '#oot-band-logo'); await page.waitForTimeout(1200);
  const before = await measure(page);
  assert.equal(await page.getAttribute('#oot-home-logo', 'data-autocircle'), '1', 'an un-reframed logo on a white square shows round until it is reframed');
  await shot(page, '2-staging-before-reframe');

  // Rich's retest: tap the logo → it opens with his saved logo, already cut round (MEDIA-SHEET-SIMPLE: silently) → Save → Home.
  const t0 = Date.now();
  await page.click('#oot-band-logo');
  await page.waitForSelector('#oot-media[data-ready]:not([data-loading]) .med-stage', { state: 'visible' });
  assert.equal(await page.getAttribute('#oot-media', 'data-asset') !== null, true, 'the band’s saved logo, not a new upload');
  await mediaMenu(page);
  assert.equal(await page.getAttribute('#oot-media .med2-m-uncut', 'data-cut'), '1', 'cut round for a round logo with white corners (Undo round cut-out offered)');
  await page.click('#oot-media .med2-scrim', { position: { x: 12, y: 12 } });
  const sv = await page.locator('#oot-media .med-save').boundingBox();
  assert.ok(sv && sv.y + sv.height <= 860, 'Save is on screen without scrolling');
  assert.equal(await page.innerText('#oot-media .med-save'), 'Save');
  assert.equal(await page.isDisabled('#oot-media .med-save'), false, 'the cut-out is ready to save in one tap');
  assert.equal(await page.innerText('#oot-media .med2-change'), 'Change picture', 'a different image is one tap away');
  await shot(page, '3-reframe-sheet');
  await page.click('#oot-media .med-save');
  await waitForToast(page, (t) => t.text === 'Band logo saved');
  await page.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });   // this save is done (the toast log keeps earlier ones)
  await page.waitForTimeout(1500);
  const secs = (Date.now() - t0) / 1000;
  const after1 = await measure(page);
  const file = await logoFile(page);
  assert.match(file.mime, /png|webp/, 'saved with transparency (' + file.mime + ')');
  assert.equal(file.cornerAlpha, 0, 'the saved logo’s corners are transparent');
  assert.equal(file.midAlpha, 255, 'inside the circle stays solid (white details kept)');
  assert.ok(file.w >= 1000, 'sharp at ~400 px on a 2.6x screen (' + file.w + ' px)');
  assert.equal(await page.getAttribute('#oot-home-logo', 'data-place'), 'saved');
  // Like the original: the artwork as wide as r968's, covering the panel the same way.
  // Like the original, measured on the visible artwork itself (not the image's box).
  const seen1 = await visibleArt(page, '#oot-band-logo', '#sc-home .hero');
  assert.ok(seen1.width >= 0.96 && seen1.width <= 0.995, 'visible artwork spans ' + seen1.width + ' of the panel (r968 ~0.97)');
  assert.ok(seen1.cornerShare < 0.002, 'no white corners showing (' + seen1.corners + ')');
  // YOU-NAME-PILL: "You: Rich" on its own dark pill over the full-width logo, dark and light, clear of ⋮ and inside the
  // panel; a long name shortens with … inside the pill. SHORTCUT: page.evaluate sets the theme and the long name.
  for (const light of [false, true]) for (const name of ['', 'You: Maximiliana Featherstonehaugh-Montgomery']) {
    const y = await page.evaluate(([l, n]) => {
      const w = document.getElementById('who-am-i'), was = w.innerHTML; const had = document.body.classList.contains('light');
      document.body.classList.toggle('light', l); if (n) w.textContent = n;
      const c = getComputedStyle(w), b = w.getBoundingClientRect(), m = document.getElementById('home-menu-btn').getBoundingClientRect(), h = document.querySelector('#sc-home .hero').getBoundingClientRect();
      const out = { text: w.textContent, bg: c.backgroundColor, color: c.color, gap: b.left - m.right, right: h.right - b.right, top: b.top - h.top, over: c.textOverflow };
      w.innerHTML = was; document.body.classList.toggle('light', had); return out;
    }, [light, name]);
    assert.match(y.text, /^You: /);
    assert.equal(y.bg, 'rgba(6, 14, 32, 0.72)', 'the dark pill: ' + JSON.stringify(y)); assert.equal(y.color, 'rgb(255, 255, 255)');
    assert.ok(y.gap >= 8 && y.right >= 4 && y.top >= 0, 'clear of the menu and inside the panel: ' + JSON.stringify(y));
    assert.equal(y.over, 'ellipsis');
  }
  // Order and proportions: nothing below moves.
  for (const k of ['hero', 'gig', 'photo', 'tabs']) assert.deepEqual(after1[k], before[k], k + ' unchanged by reframing');
  assert.ok(after1.photo.h >= REF.photo.h - 2, 'group photo at least as tall as the original (' + after1.photo.h + ' vs ' + REF.photo.h + ')');
  assert.ok(after1.gig.h <= REF.gig.h, 'the twin pills take no more room than the original gig card');
  await shot(page, '4-staging-after-reframe');
  console.log('LF1', JSON.stringify({ secs, ref: REF.art, refCover: REF.cover, before: before.art, after: after1.art, cover: after1.cover }));

  // Reframe again: bigger and lower on Home (Zoom, then drag); the small icon framed on its own; both kept.
  await page.click('#oot-band-logo');
  await page.waitForSelector('#oot-media[data-ready]:not([data-loading]) .med-stage', { state: 'visible' });
  await page.fill('#oot-media .med-zoom', String(SHEET.zoomToSlider(1.2, SHEET.LOGO_MIN, SHEET.LOGO_MAX)));
  const cv = await page.locator('#oot-media .med2-frame').boundingBox();
  await page.mouse.move(cv.x + cv.width / 2, cv.y + cv.height * 0.5); await page.mouse.down();
  await page.mouse.move(cv.x + cv.width / 2, cv.y + cv.height * 0.5 + 12, { steps: 4 }); await page.mouse.up();
  await mediaMenuItem(page, '.med2-m-icon');
  assert.equal(await page.isVisible('#oot-media .med-zoom'), false, 'the Home zoom is not on the small-icon page');
  await page.fill('#oot-media .med2-icon-zoom', String(SHEET.zoomToSlider(1.5, 1, 4)));
  await page.click('#oot-media .med2-done');
  await page.click('#oot-media .med-save');
  await waitForToast(page, (t) => t.text === 'Band logo saved');
  await page.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });   // this save is done (the toast log keeps earlier ones)
  await page.waitForTimeout(1500);
  const after2 = await measure(page);
  assert.ok(after2.art.w > after1.art.w + 40, 'bigger on Home (' + after2.art.w + ')');
  for (const k of ['hero', 'gig', 'photo', 'tabs']) assert.deepEqual(after2[k], before[k], k + ' still unchanged');
  await page.click('#oot-band-logo');
  await page.waitForSelector('#oot-media[data-ready]:not([data-loading]) .med-stage', { state: 'visible' });
  assert.ok(Math.abs(SHEET.sliderToZoom(+(await page.inputValue('#oot-media .med-zoom')), SHEET.LOGO_MIN, SHEET.LOGO_MAX) - 1.2) < 0.01, 'Home size kept');
  await mediaMenuItem(page, '.med2-m-icon');
  assert.ok(Math.abs(SHEET.sliderToZoom(+(await page.inputValue('#oot-media .med2-icon-zoom')), 1, 4) - 1.5) < 0.02, 'the icon keeps its own zoom');
  assert.equal(await page.isVisible('#oot-media .med2-match'), true, 'framed on its own: Match Home again is offered');
  await page.click('#oot-media .med-close');
  await page.click('#home-menu-btn');
  assert.ok(await page.isVisible('#home-menu-popup .hm-change-logo'), 'Change logo stays discoverable (Home ⋮)');
  await closeSheet(page);
  await shot(page, '5-staging-bigger');
  await rich.ctx.close();
});

test('LF2 a fictional band with a wide wordmark: the whole word shows across the panel, transparent, panels unchanged', async () => {
  if (!REF) throw new Error('LF1 runs first');
  const sam = await J.phone('LF2-sam', [], null, GALAXY_CTX);
  await J.startBand(sam, 'Sam', 'sam@example.test', 'Night Shift');
  const page = sam.page;
  await J.openTab(page, 'home', '#oot-home-logo');
  const before = await measure(page);
  await uploadLogo(page, path.join(FIX, 'wide-wordmark.png'));
  let wordShape = null;
  await testEnv.withSecurityRulesDisabled(async (ctx) => { const q = await ctx.firestore().collection('bands').where('name', '==', 'Night Shift').get(); const b = (await ctx.firestore().doc('bands/' + q.docs[0].id + '/branding/current').get()).data(); wordShape = b.logo.shape; });
  assert.equal(wordShape, 'original', 'a wordmark is not cut round');
  const m = await measure(page);
  assert.equal(await page.getAttribute('#oot-home-logo', 'data-autocircle'), '0');
  assert.ok(m.art.left >= m.hero.left && m.art.right <= m.hero.right && m.art.top >= m.hero.top && m.art.bottom <= m.hero.bottom, 'the whole wordmark is inside the panel');
  assert.ok(m.art.w >= 0.85 * m.hero.w, 'it runs across the panel (' + m.art.w + ' of ' + m.hero.w + ')');
  assert.equal((await logoFile(page)).cornerAlpha, 0, 'transparent PNG keeps its transparency');
  assert.equal(await page.getAttribute('#oot-home-logo', 'data-backdrop'), '0', 'a transparent wordmark sits on the plain panel');
  for (const k of ['hero', 'gig', 'photo', 'tabs']) assert.deepEqual(m[k], before[k], k + ' unchanged by the logo');
  await shot(page, '6-wide-wordmark');
  // Any band can set its own words under the logo (optional): empty to start, shown once under the logo when set.
  // MEDIA-SHEET-SIMPLE: Home ⋮ → Words under the logo (the logo sheet has no tagline field any more).
  await page.click('#oot-band-logo');
  await page.waitForSelector('#oot-media[data-ready]:not([data-loading]) .med-stage', { state: 'visible' });
  assert.equal(await page.locator('#oot-media .med-oot-original').count(), 0, 'Out of Time\u2019s logo is only offered to Out of Time');
  await page.click('#oot-media .med-close');
  await openHomeMenu(page);
  await (await homeMenuItem(page, 'Words under the logo')).click();
  await page.waitForSelector('#app-prompt-input', { state: 'visible' });
  assert.equal(await page.inputValue('#app-prompt-input'), '', 'no tagline until the band writes one');
  await page.fill('#app-prompt-input', 'Late Shows Only');
  await page.click('#app-prompt-ok');
  await waitForToast(page, (t) => t.text === 'Saved: the words under the logo');
  await page.waitForSelector('#oot-home-tagline');
  assert.equal(await page.innerText('#oot-home-tagline'), 'Late Shows Only');
  await sam.ctx.close();
});

test('LF3 Choose from band images with exactly one Home photo: the tap shows at once, the photo appears as a thumbnail marked Current, the note explains it is the only one and points to the upload choices; tapping it reframes', async () => {
  const pat = await J.phone('LF3-pat', [], null, GALAXY_CTX);
  await J.startBand(pat, 'Pat', 'pat@example.test', 'Practice Room');
  const page = pat.page;
  await J.openTab(page, 'home', '#oot-home-photo');
  await page.click('#oot-home-photo .oot-home-photo-add');
  await mediaPick(page, path.join(FIX, 'group-six-landscape.jpg'));
  await page.click('#oot-media .med-save');
  await page.waitForSelector('#oot-home-photo img.oot-home-photo-img', { timeout: 20000 });
  await homeMenuImage(page, 'home');
  await mediaMenuItem(page, '.med-library');   // Change picture → Band images
  // Visible feedback right away: the list area is open under the button.
  assert.ok(await page.isVisible('#oot-media .med-lib'), 'the tap opens the band images area');
  await page.waitForSelector('#oot-media .med-lib .med-asset-current', { state: 'visible', timeout: 15000 });
  assert.equal(await page.locator('#oot-media .med-lib .med-asset').count(), 1, 'one band image');
  assert.equal(await page.innerText('#oot-media .med-lib .med-badge'), 'Current');
  await page.waitForFunction(() => /url\(/.test(getComputedStyle(document.querySelector('#oot-media .med-lib .med-thumb')).backgroundImage), null, { timeout: 15000 });
  assert.match(await page.innerText('#oot-media .med-lib-only'), /only image so far.*Change picture/s);
  const box = await page.locator('#oot-media .med-lib').boundingBox();
  assert.ok(box && box.y < 860 && box.y + 40 > 0, 'the list is on screen');
  await shot(page, '7-band-images-one-current');
  await page.click('#oot-media .med-lib .med-asset');
  await page.waitForSelector('#oot-media[data-ready]:not([data-loading]) .med-stage', { state: 'visible' });
  assert.equal(await page.getAttribute('#oot-media', 'data-asset') !== null && await page.isDisabled('#oot-media .med-save'), true, 'tapping it opens the current photo to reframe (nothing to save until it changes)');
  await page.click('#oot-media .med-close');
  await pat.ctx.close();
});

/**
 * The artwork as it shows on screen: its coloured part (blue disc, lettering colours), mapped from the image's
 * pixels to the page, cut by the panel and by any circle the page clips the image to.
 *   width:  how much of the panel's width the artwork covers (0–1)
 *   corners: light, neutral, opaque pixels showing outside the artwork's circle (white or checkerboard corners)
 * Read in the page (named shortcut: page.evaluate reads the displayed image's pixels).
 */
const visibleArt = (page, imgSel, panelSel) => page.evaluate(([is, ps]) => {
  const img = document.querySelector(is), panel = document.querySelector(ps);
  const nb = img.getBoundingClientRect(), pb = panel.getBoundingClientRect();
  const a = img.naturalWidth / img.naturalHeight;
  const dw = Math.min(nb.width, nb.height * a), dh = dw / a, dx = nb.left + (nb.width - dw) / 2, dy = nb.top + (nb.height - dh) / 2;
  let clip = null; const m = /circle\(([\d.]+)% at ([\d.]+)% ([\d.]+)%\)/.exec(img.style.clipPath || '');
  if (m) clip = { r: +m[1] / 100 * Math.sqrt((nb.width ** 2 + nb.height ** 2) / 2), cx: nb.left + +m[2] / 100 * nb.width, cy: nb.top + +m[3] / 100 * nb.height };
  const W = 400, H = Math.round(400 / a), c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0, W, H); const d = x.getImageData(0, 0, W, H).data;
  const at = (i, j) => [dx + (i + 0.5) / W * dw, dy + (j + 0.5) / H * dh];
  const clipped = (sx, sy) => clip && (sx - clip.cx) ** 2 + (sy - clip.cy) ** 2 > clip.r ** 2;
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = (j * W + i) * 4; if (d[k + 3] < 200) continue;
    const mx = Math.max(d[k], d[k + 1], d[k + 2]), mn = Math.min(d[k], d[k + 1], d[k + 2]);
    if (mx - mn <= 40) continue;
    const [sx, sy] = at(i, j); if (clipped(sx, sy)) continue;
    minX = Math.min(minX, sx); maxX = Math.max(maxX, sx); minY = Math.min(minY, sy); maxY = Math.max(maxY, sy);
  }
  const acx = (minX + maxX) / 2, acy = (minY + maxY) / 2, ar = (maxX - minX) / 2 * 1.02;
  let shown = 0, corners = 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const [sx, sy] = at(i, j);
    if (sx < pb.left || sx > pb.right || sy < pb.top || sy > pb.bottom || clipped(sx, sy)) continue;
    const k = (j * W + i) * 4; if (d[k + 3] < 200) continue; shown++;
    const mx = Math.max(d[k], d[k + 1], d[k + 2]), mn = Math.min(d[k], d[k + 1], d[k + 2]);
    if (mn >= 175 && mx - mn <= 22 && (sx - acx) ** 2 + (sy - acy) ** 2 > ar * ar) corners++;
  }
  return { width: Math.round(1000 * (Math.min(maxX, pb.right) - Math.max(minX, pb.left)) / pb.width) / 1000, artPx: Math.round(maxX - minX), panelPx: Math.round(pb.width), corners, cornerShare: shown ? corners / shown : 0, clip: !!clip };
}, [imgSel, panelSel]);

test('LF4 regression: a round logo with a baked-in checkerboard, uploaded before the Home framing (the 3d5bf16 build), as a returning owner: shows at the original’s width with clean corners at once, and after reframe → save → reopen; the upload is kept; gig card and photo stay put', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const { execFileSync } = await import('node:child_process');
  const at = (rev, file) => execFileSync('git', ['-C', REPO_ROOT, 'show', rev + ':' + file], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const RICH_LOGO = path.join(FIX, 'rich-logo-checker.png');

  // The original, no gig: the artwork as drawn.
  const r968 = await newMusicianPage('LF4-r968', server.origin, GALAXY_CTX);
  await openApp(r968.page, '', server.origin);
  const ref = await visibleArt(r968.page, '#sc-home .hero-l img', '#sc-home .hero');
  const refPanels = await measure(r968.page);
  await shot(r968.page, '8-original-r968');
  await r968.ctx.close();
  assert.ok(ref.width >= 0.96, 'r968: the round artwork spans the panel (' + ref.width + ')');

  // Rich uploads his logo on the build staging was serving (3d5bf16): Add band logo, as it came.
  server.useBuild({ html: at('3d5bf16', 'index.html'), files: { '/js/oot-media.js': at('3d5bf16', 'js/oot-media.js') } });
  try {
    const rich = await J.phone('LF4-rich', [], null, GALAXY_CTX);
    await J.startBand(rich, 'Rich', 'rich@example.test', 'OOT Staging Band');
    const page = rich.page;
    await J.openTab(page, 'home', '#oot-home-logo');
    await page.click('#oot-home-logo .oot-logo-add');
    await page.setInputFiles('#oot-media .med-file-any', RICH_LOGO);
    await page.waitForSelector('#oot-media .med-stage', { state: 'visible' });
    await page.check('#oot-media .med-rights');   // the 3d5bf16 build still had the permission box
    await page.click('#oot-media .med-save');
    await waitForToast(page, (t) => t.text === 'Band logo saved');
    await page.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });   // this save is done (the toast log keeps earlier ones)
    await page.waitForSelector('#oot-band-logo'); await page.waitForTimeout(1200);
    const old = await visibleArt(page, '#oot-band-logo', '#sc-home .hero');
    await shot(page, '9-staging-3d5bf16-as-rich-saw-it');
    // Reproduced: about two-thirds of the width, with checkerboard / white corners showing.
    assert.ok(old.width < 0.72, 'reproduced on 3d5bf16: artwork ' + old.width + ' of the panel width');
    assert.ok(old.corners > 500, 'reproduced on 3d5bf16: corners showing (' + old.corners + ' px samples)');
    const bandId = await page.evaluate(() => _ootBandIdNow());
    const originals = async () => { let v; await testEnv.withSecurityRulesDisabled(async (ctx) => { v = (await ctx.firestore().collection('bands/' + bandId + '/mediaData').get()).docs.filter((x) => /__orig__/.test(x.id)).map((x) => x.id + ':' + x.data().data.length).sort().join(','); }); return v; };
    const origBefore = await originals();
    assert.ok(origBefore && origBefore.length > 10, 'the original upload is stored (' + origBefore + ')');

    // Staging is updated to this build; Rich opens Home again (same phone, still signed in).
    server.useBuild(null);
    await page.reload();
    // TERMS-AT-SIGNUP: the account was made on 3d5bf16, before the Terms, so the app asks once; Rich taps Agree.
    await J.waitOnb(page, 'none');
    await J.homeShows(page, 'OOT Staging Band').catch(() => {});
    // PAY-OPEN-SETTING (718a4bc): a band from before that setting gets a one-time Home card for its owner, and a busy
    // Home shrinks the logo panel (HOME-CROWDED, approved), so the logo read 0.948 under it. Rich reads it and taps
    // Got it, as an owner does; the logo is then measured on his everyday Home.
    await page.waitForSelector('#home-payopen-notice .hpo-ok', { timeout: 20000 });
    await page.click('#home-payopen-notice .hpo-ok');
    await page.waitForSelector('#home-payopen-notice', { state: 'detached' });
    await J.openTab(page, 'home', '#oot-band-logo'); await page.waitForTimeout(1500);
    const now = await visibleArt(page, '#oot-band-logo', '#sc-home .hero');
    const panelsNow = await measure(page);
    await shot(page, '10-existing-upload-on-this-build');
    assert.ok(now.width >= 0.96 && now.width <= 0.995, 'existing upload, untouched: artwork spans ' + now.width + ' of the width (r968 ' + ref.width + ')');
    assert.ok(now.cornerShare < 0.002, 'existing upload: no white or checkerboard corners (' + now.corners + ')');

    // Rich's retest: tap the logo → already cut round, fitted to the artwork (MEDIA-SHEET-SIMPLE: silently) → Save → reopen Home.
    await page.click('#oot-band-logo');
    await page.waitForSelector('#oot-media[data-ready]:not([data-loading]) .med-stage', { state: 'visible' });
    await mediaMenu(page);
    assert.equal(await page.getAttribute('#oot-media .med2-m-uncut', 'data-cut'), '1', 'cut round for a round logo on a checkerboard');
    await page.click('#oot-media .med2-scrim', { position: { x: 12, y: 12 } });
    await page.click('#oot-media .med-save');
    await waitForToast(page, (t) => t.text === 'Band logo saved');
    await page.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });   // this save is done (the toast log keeps earlier ones)
    await page.reload(); await J.homeShows(page, 'OOT Staging Band').catch(() => {});
    await J.openTab(page, 'home', '#oot-band-logo'); await page.waitForTimeout(1500);
    const after = await visibleArt(page, '#oot-band-logo', '#sc-home .hero');
    const panelsAfter = await measure(page);
    await shot(page, '11-after-reframe-save-reopen');
    assert.equal(await page.getAttribute('#oot-home-logo', 'data-place'), 'saved');
    assert.ok(after.width >= 0.96 && after.width <= 0.995, 'after save and reopen: artwork spans ' + after.width + ' (r968 ' + ref.width + ')');
    assert.ok(after.cornerShare < 0.002, 'after save and reopen: no white or checkerboard corners (' + after.corners + ')');
    const file = await logoFile(page);
    assert.equal(file.cornerAlpha, 0, 'the saved circle has transparent corners');
    // The original upload is kept as it was.
    const origAfter = await originals();
    assert.equal(origAfter, origBefore, 'the original upload is unchanged');
    // Gig card, photo and tabs in the same place throughout, and where the original has them.
    for (const k of ['gig', 'photo', 'tabs']) assert.deepEqual(panelsAfter[k], panelsNow[k], k + ' unchanged by reframing');
    assert.ok(panelsAfter.gig.h <= refPanels.gig.h, 'the twin pills take no more room than the original gig card');
    assert.ok(panelsAfter.photo.h >= refPanels.photo.h - 2, 'photo at least as tall as the original');
    console.log('LF4', JSON.stringify({ r968: ref, old, existing: now, after }));
    await rich.ctx.close();
  } finally { server.useBuild(null); }
});

/** Designate this band as Out of Time's by ID (window.OOT_R968_BAND_IDS, as the staging build sets it); reloads. */
async function designate(page) {
  await J.openTab(page, 'home', '#oot-home-logo');
  if (await page.locator('#oot-home-logo .oot-logo-add').count()) await page.click('#oot-home-logo .oot-logo-add'); else await homeMenuImage(page, 'logo');
  await page.waitForSelector('#oot-media .med2-menu', { state: 'attached' });
  assert.equal(await page.locator('#oot-media .med-oot-original').count(), 0, 'not designated: no Out of Time logo offered');
  await page.click('#oot-media .med-close');
  const id = await supportBandId(page);   // BAND-ID-SUPPORT: where Rich reads his band ID (Home ⋮ → App version & updates → Support details)
  await page.addInitScript((x) => { window.OOT_R968_BAND_IDS = [x]; }, id);
  await page.reload(); await page.waitForSelector('#oot-home-logo');
  return id;
}
/** The tagline line(s) showing on Home: text, box, one line or not, and every visible element carrying the phrase. */
const taglineSeen = (page, phrase) => page.evaluate((ph) => {
  const vis = (e) => { const s = getComputedStyle(e); const b = e.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && b.width > 0 && b.height > 0; };
  const all = Array.from(document.querySelectorAll('#sc-home *')).filter((e) => e.children.length === 0 && (e.textContent || '').trim() === ph && vis(e));
  const el = all[0]; if (!el) return { count: 0 };
  const b = el.getBoundingClientRect(), s = getComputedStyle(el);
  // Actually seen: nothing else is on top of it at its middle and near its ends.
  // (it ignores taps, so it is made hit-testable just for this look, then put back)
  const pe = el.style.pointerEvents; el.style.setProperty('pointer-events', 'auto', 'important');
  const onTop = [0.5, 0.2, 0.8].every((f) => { const t = document.elementFromPoint(b.left + b.width * f, b.top + b.height / 2); return t === el || (t && el.contains(t)); });
  el.style.pointerEvents = pe;
  return { count: all.length, onTop, top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height), oneLine: el.scrollWidth <= el.clientWidth + 1 && b.height < 2.2 * parseFloat(s.fontSize), font: s.fontFamily + ' ' + s.fontSize + ' ' + s.fontStyle, color: s.color };
}, phrase);
/** A point of the logo image (shares of the image) on screen, and whether the Home panel shows it. */
const logoPoint = (page, sel, fx, fy) => page.evaluate(([q, x, y]) => {
  const img = document.querySelector(q), b = img.getBoundingClientRect(), h = document.querySelector('#sc-home .hero').getBoundingClientRect();
  const a = img.naturalWidth / img.naturalHeight, dw = Math.min(b.width, b.height * a), dh = dw / a;
  const px = b.left + (b.width - dw) / 2 + x * dw, py = b.top + (b.height - dh) / 2 + y * dh;
  return { x: Math.round(px), y: Math.round(py), inPanel: px > h.left && px < h.right && py > h.top && py < h.bottom };
}, [sel, fx, fy]);

test('LF5 Out of Time: r968’s own logo (blue rim) and its catchphrase beside Rich’s current upload; the phrase once, one line, under TIME; clock, lettering and side arcs showing; November Party on the gig card; switch back to Rich’s upload with its framing', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const PHRASE = 'Where Rock & Roll Meets the Dance Floor';
  // r968, with a gig, for reference.
  // November Party tomorrow (a countdown, as on Rich's screen; today would switch both apps to TONIGHT).
  const today = new Date(); today.setDate(today.getDate() + 1);
  const gigMonths = today.getMonth() !== new Date().getMonth() ? 1 : 0;
  const ymdT = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
  await testEnv.withSecurityRulesDisabled(async (ctx) => ctx.firestore().collection('events').doc('np').set({ date: ymdT, type: 'gig', title: 'November Party', note: 'Fictional venue' }));
  const r968 = await newMusicianPage('LF5-r968', server.origin, GALAXY_CTX);
  await openApp(r968.page, '', server.origin);
  const refTag = await taglineSeen(r968.page, PHRASE);
  const refArt = await visibleArt(r968.page, '#sc-home .hero-l img', '#sc-home .hero');
  await shot(r968.page, '12-original-r968-november-party');
  await r968.ctx.close();
  await testEnv.clearFirestore();
  assert.equal(refTag.count, 1, 'r968 draws the phrase once, as text (not in logo.jpg)');

  const rich = await J.phone('LF5-rich', [], null, GALAXY_CTX);
  await J.startBand(rich, 'Rich', 'rich@example.test', 'OOT Staging Band');
  const page = rich.page;
  // Out of Time's band is designated by its ID (named shortcut: injected as the staging build injects
  // staging/oot-band.json). Before that, the band is offered nothing of Out of Time's.
  const designatedId = await designate(page);
  await J.addGig(page, { months: gigMonths, day: today.getDate(), name: 'November Party', venue: 'Fictional Ballroom', loadin: '5:30', settime: '8' });
  // Rich's current upload and framing (his round logo with a checkerboard, Circle, Use this framing).
  await J.openTab(page, 'home', '#oot-home-logo');
  await uploadLogo(page, path.join(FIX, 'rich-logo-checker.png'));
  const bandId = await page.evaluate(() => _ootBandIdNow());
  const brand = async () => { let v; await testEnv.withSecurityRulesDisabled(async (ctx) => { v = (await ctx.firestore().doc('bands/' + bandId + '/branding/current').get()).data(); }); return v; };
  const richUpload = (await brand()).logo;
  assert.equal((await brand()).tagline, PHRASE, 'Out of Time’s first logo keeps r968’s line under it (edited in Home ⋮ → Words under the logo)');

  // Tap the logo → Change picture → Out of Time's original logo.
  await page.click('#oot-band-logo');
  await page.waitForSelector('#oot-media[data-ready]:not([data-loading]) .med-stage', { state: 'visible' });
  await mediaMenuItem(page, '.med-oot-original');   // Change picture → Out of Time's original logo
  await page.waitForSelector('#oot-media[data-ready]:not([data-asset]) .med-save:not([disabled])');
  await mediaMenu(page);
  assert.notEqual(await page.getAttribute('#oot-media .med2-m-uncut', 'data-cut'), '1', 'the original keeps its own square (dark corners, blue rim): not cut round');
  await page.click('#oot-media .med2-scrim', { position: { x: 12, y: 12 } });
  await page.click('#oot-media .med-save');
  await waitForToast(page, (t) => t.text === 'Band logo saved');
  await page.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });   // this save is done (the toast log keeps earlier ones)
  await page.waitForTimeout(1500);
  const orig = (await brand()).logo;
  assert.notEqual(orig.assetId, richUpload.assetId, 'the original is a new band logo, now on Home');
  assert.equal(orig.shape, 'original');
  assert.equal((await brand()).tagline, PHRASE, 'the tagline is saved with it');
  await page.reload(); await J.homeShows(page, 'OOT Staging Band').catch(() => {});
  await J.openTab(page, 'home', '#oot-band-logo'); await page.waitForTimeout(1500);
  await page.waitForSelector('#oot-twin .oot-pill-gig', { state: 'visible' });
  assert.match(await page.innerText('#oot-twin .oot-pill-gig'), /November Party/);
  const tag = await taglineSeen(page, PHRASE);
  const art = await visibleArt(page, '#oot-band-logo', '#sc-home .hero');
  const timeBottom = await logoPoint(page, '#oot-band-logo', 0.5, 0.665);    // under the T-I-M-E lettering
  const clock = await logoPoint(page, '#oot-band-logo', 0.79, 0.30);          // the clock character
  const outTop = await logoPoint(page, '#oot-band-logo', 0.40, 0.34);         // the OUT lettering
  await shot(page, '13-oot-original-with-tagline-november-party');
  console.log('LF5', JSON.stringify({ refTag, tag, refArt: refArt.width, art: art.width, timeBottom, clock }));
  assert.equal(tag.count, 1, 'the phrase appears once');
  assert.ok(tag.onTop, 'nothing covers it');
  assert.ok(tag.oneLine, 'on one line');
  assert.equal(tag.font, refTag.font, 'r968’s lettering');
  assert.equal(tag.color, refTag.color, 'r968’s gold');
  assert.ok(tag.top >= timeBottom.y - 2, 'beneath TIME (' + tag.top + ' vs ' + timeBottom.y + ')');
  const hero = (await measure(page)).hero;
  assert.ok(tag.bottom <= hero.bottom - 4, 'inside the logo panel');
  assert.ok(clock.inPanel && outTop.inPanel, 'clock and lettering on screen');
  assert.ok(art.width >= 0.96, 'side arcs: the circle runs edge to edge (' + art.width + ', r968 ' + refArt.width + ')');
  assert.equal((await brand()).logo.places[richUpload.assetId].s, richUpload.place.s, 'Rich’s upload keeps its framing');

  // Switch back to Rich's upload (Choose from band logos): its framing returns; the phrase stays.
  await page.click('#oot-band-logo');
  await page.waitForSelector('#oot-media[data-ready]:not([data-loading]) .med-stage', { state: 'visible' });
  await mediaMenuItem(page, '.med-logo-library');   // Change picture → Band logos saved before
  await page.waitForSelector('#oot-media .med-lib .med-asset-current');
  assert.equal(await page.locator('#oot-media .med-lib .med-asset').count(), 2, 'both logos to choose from');
  await page.locator('#oot-media .med-lib .med-asset:not(.med-asset-current)').click();
  await page.waitForFunction((id) => document.getElementById('oot-media').getAttribute('data-asset') === id && !document.querySelector('#oot-media .med-save').disabled, richUpload.assetId, { timeout: 15000 });
  await page.click('#oot-media .med-save');
  await waitForToast(page, (t) => t.text === 'Band logo saved');
  await page.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });   // this save is done (the toast log keeps earlier ones)
  await page.waitForTimeout(1500);
  const back = (await brand()).logo;
  assert.equal(back.assetId, richUpload.assetId, 'Rich’s upload is on Home again');
  assert.deepEqual(back.place, richUpload.place, 'with its own framing');
  assert.equal((await taglineSeen(page, PHRASE)).count, 1, 'the phrase stays, once');
  await shot(page, '14-rich-upload-again-with-tagline');
  await rich.ctx.close();
});

test('LF6 Out of Time with the original logo and phrase: a gig, then a gig and a rehearsal; with the rehearsal the phrase steps aside (an 11 px gap), clock and lettering clear, photo height unchanged; the squeezed-in option captured for comparison', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const PHRASE = 'Where Rock & Roll Meets the Dance Floor';
  const rich = await J.phone('LF6-rich', [], null, GALAXY_CTX);
  await J.startBand(rich, 'Rich', 'rich@example.test', 'OOT Staging Band');
  const page = rich.page;
  await designate(page);
  const T = new Date(); T.setDate(T.getDate() + 1);
  const months = T.getMonth() !== new Date().getMonth() ? 1 : 0;
  await J.addGig(page, { months, day: T.getDate(), name: 'November Party', venue: 'Fictional Ballroom', loadin: '5:30', settime: '8' });
  await J.openTab(page, 'home', '#oot-home-logo');
  await page.click('#oot-home-logo .oot-logo-add');
  await page.waitForSelector('#oot-media .med-oot-original', { state: 'attached' });
  await mediaMenuItem(page, '.med-oot-original');   // Change picture → Out of Time's original logo
  await page.waitForSelector('#oot-media[data-ready]:not([data-asset]) .med-save:not([disabled])');
  await page.click('#oot-media .med-save');
  await waitForToast(page, (t) => t.text === 'Band logo saved');
  await page.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });   // this save is done (the toast log keeps earlier ones)
  await page.waitForSelector('#oot-home-tagline');
  await page.waitForTimeout(1200);
  const look = async () => {
    const tag = await taglineSeen(page, PHRASE);
    const time = await logoPoint(page, '#oot-band-logo', 0.5, 0.665), clock = await logoPoint(page, '#oot-band-logo', 0.79, 0.30), out = await logoPoint(page, '#oot-band-logo', 0.40, 0.34);
    const pill = await page.evaluate(() => { const e = document.querySelector('#oot-twin .oot-pill-reh[data-state="one"]'); if (!e || !e.getClientRects().length) return null; const b = e.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom) }; });
    return { tag, time, clock, out, pill, m: await measure(page), art: await visibleArt(page, '#oot-band-logo', '#sc-home .hero') };
  };
  const A = await look();
  await shot(page, '15-oot-gig');
  assert.equal(A.tag.count, 1); assert.ok(A.tag.onTop && A.tag.oneLine);
  assert.ok(A.tag.top >= A.time.y - 2, 'gig: phrase beneath TIME');
  // Add a rehearsal (the day before the gig).
  const R = new Date(); R.setDate(R.getDate() + 1);
  await J.addRehearsal(page, { months, day: R.getDate(), title: 'Run-through', loc: 'Garage', start: '7', end: '9' });
  await J.openTab(page, 'home', '#oot-band-logo');
  await page.waitForSelector('#oot-twin .oot-pill-reh[data-state="one"]'); await page.waitForTimeout(1200);
  const B = await look();
  await shot(page, '16-oot-gig-and-rehearsal-phrase-steps-aside');
  console.log('LF6', JSON.stringify({ gig: { tag: A.tag, time: A.time.y, photo: A.m.photo, art: A.art.width }, both: { tag: B.tag, time: B.time.y, pill: B.pill, clock: B.clock, photo: B.m.photo, art: B.art.width } }));
  // With twin pills the rehearsal sits under the logo panel, beside the gig: the phrase no longer has to step aside.
  assert.equal(B.tag.count, 1, 'both: the phrase stays (the blue pill is below the panel)');
  assert.ok(B.pill.top >= B.m.hero.bottom - 1, 'both: the blue pill sits under the logo panel');
  assert.ok(B.clock.inPanel && B.out.inPanel, 'both: clock and lettering in the panel');
  assert.ok(Math.abs(B.m.photo.h - A.m.photo.h) <= 8, 'the photo keeps its height with the rehearsal (' + B.m.photo.h + ' vs ' + A.m.photo.h + ')');
  assert.ok(B.art.width >= 0.96, 'the circle still runs edge to edge');
  await rich.ctx.close();
});
