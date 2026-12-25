// Browser story TUT-LOOK (Dec 12; Dec 13, Rich's request 129: one video for adding and for changing): the lesson "Make it
// your band: logo and band photo", on two phones, in template 2, paced by tutorial-paced.mjs. Harbor Street Band has its
// five people and no logo or band photo yet, so Pat's Home shows "+ Add your logo" and "Add a band photo". It ends
// "Next: Invite your musicians."
// Pat: both Add buttons named and ringed → + Add your logo → an iPhone HEIC photo is turned away with the app's own
// how-to → the PNG logo → the app's "Cleaned up for you" (it cut the round logo to a circle; Circle is on, Original shape
// keeps the square) → How it looks in the app → drag Size on Home →
// Save; the Add button is gone and the logo is in its place. Add a band photo → the photo → Show the whole photo → Save;
// its Add button is gone too. Home ⋮ (the menu line over the open menu, request 317) → Change band photo ringed (it works
// the same way) → Change logo → its current logo with Use a different image → the X. Sam: their
// Home shows it.
//
// It also proves what the app accepts and says: a HEIC file gets "This photo is in HEIC format, which the app can't read
// yet." with how to convert it; the logo is saved as Circle at the size dragged; the photo is saved whole.
// What the app does not say (CHECKLIST BAND-IMG-SIZE): how many pixels a picture needs, or that one is too small.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation links are handed between phones by the test, off camera; Ed, Jo and Dana join on phones that are
//     closed straight after;
//   - each Choose a photo tap opens the phone's picker, which the test answers (fileChooser.setFiles; a person picks from Files or Gallery): the bandleader's
//     Harbor Street Band art and a HEIC test fixture;
//   - the fictional band starts with no logo or photo (harborStreet noArt): made off camera through the app's sign-up;
//   - Size on Home is dragged with the mouse (a finger on a phone);
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples, badges in the cut (toasts are never hidden: the kit waits for them to fade);
//     the dim held from the Change logo tap through its sheet's opening and glides until the logo is ringed, that
//     sheet glided (not stepped by the wheel) until the shape row clears Use this framing, then back to its top before the X (tutorial-holddim.mjs; the plain run proves the held dim with the
//     kit's ring put up by the test); after each Choose a photo tap, a plain dim held until the next ring with the sheet
//     settled (the picker hint blinked and the sheet jumped: CHECKLIST PICKER-HINT-BLIP), and the app's own jump to the
//     photo (one scrollIntoView call on the editor's stage) let pass without moving, the sheet glided instead (page code);
//   - Size on Home's drag is marked a gesture (tutorial-action.mjs gesture()): the ring and dim stay, the finger dot follows;
//   - a plain dim held from the circle line's last ring through the glide to the preview, from the size line's ring
//     through the glide to the logo's Save, and from each Save tap until Home's new picture has loaded (the app shows
//     its Add button for ~0.2 s first: CHECKLIST HOME-IMAGE-SAVE-LAG);
//   - MEDIA-SWAP / MEDIA-OPEN-FULL (plain run only): a requestAnimationFrame log of the sheet is put in the page and read
//     back (page.evaluate) around the second Choose a photo and the Change logo tap; the taps themselves are real.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, harborStreet, clockScript, CLOCK, FOOTAGE2 } from './tutorial-kit.mjs';
import { richRules } from './tutorial-richrules.mjs';
import { glide, glideStep, inView, holdDim, holdDimPrep, holdDimProof, xStill, stillFor } from './tutorial-holddim.mjs';
import { paced, HARBOR_ART, FIX } from './tutorial-paced.mjs';
import { keepCut, held, toastTap, toastLine } from './tutorial-recut.mjs';
import { gesture } from './tutorial-action.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('band-look', { v2: true });
/** MEDIA-SWAP / MEDIA-OPEN-FULL (take-4 frame review): every frame, is the image sheet shown, is its error up, is its
 *  picture (stage) up, and how tall is its content. SHORTCUT (named): page.evaluate puts the log in the page and reads
 *  it back; plain run only. */
const sheetFrames = (p) => p.evaluate(() => {
  const log = window.__medFrames = [];
  const vis = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden' && !(el.closest && el.closest('[data-wait]'));
  requestAnimationFrame(function f() {
    if (window.__medFrames !== log) return;
    const ov = document.getElementById('oot-media'), card = ov && ov.querySelector('.oot-sheet-card');
    log.push({ shown: vis(ov) && vis(card), err: vis(ov && ov.querySelector('.med-error')), stage: vis(ov && ov.querySelector('.med-stage')), h: card ? card.scrollHeight : 0 });
    if (log.length < 1200) requestAnimationFrame(f);
  });
});
const sheetFramesStop = (p) => p.evaluate(() => { const l = window.__medFrames; window.__medFrames = null; return l; });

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

test('TUT-LOOK Make it your band: Pat adds the logo (HEIC turned away, Circle, size) and the band photo (whole) from a new band\'s Home, then finds Change logo and Change band photo; Sam\'s Home shows it', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const init = clockScript(CLOCK);
  const pat = await J.phone('TUTLK-pat', [], L.INIT, L.VCTX);
  pat.t0 = Date.now();
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTLK-sam', [], L.INIT, L.VCTX);
  sam.t0 = Date.now();
  const sp = sam.page;
  await harborStreet(J, pat, sam, { init, noArt: true });   // Rich (request 129): a brand-new band, no logo or photo yet
  await J.openTab(sp, 'home', '#home-menu-btn');
  await J.openTab(p, 'home', '#home-menu-btn');
  const addLogo = p.locator('#oot-home-logo .oot-logo-add'), addPhoto = p.locator('#oot-home-photo .oot-home-photo-add');
  await addLogo.waitFor({ state: 'visible', timeout: 20000 });
  await addPhoto.waitFor({ state: 'visible', timeout: 20000 });
  if (RECORD) await p.waitForTimeout(6500);   // the off-camera "Saved" toasts (instruments) have gone before the opener

  // ── The logo, added from the new band's Home. ──
  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);   // the screen is up before its line is said
  R.say(pat, 'hook');   // TUTORIAL-STYLE 7: open with what the lesson is for
  await P.settle(pat);
  R.say(pat, 'newhome');   // both Add buttons named and ringed
  await R.showEach(pat, [addLogo, addPhoto]);
  // Take-2 frame review: 3.44 s of quiet before "To add your logo" (trimmed ~0.25 s).
  await R.until(1, 0); if (RECORD) await p.waitForTimeout(1750);
  R.say(pat, 'addlogo');
  await P.tap(pat, addLogo, 'Add your logo');
  await p.waitForSelector('#oot-media[data-slot="logo"]');
  const choose = p.locator('#oot-media label.pc-pick-choose');
  await choose.waitFor({ state: 'visible' });
  assert.match(flat(await choose.innerText()), /^🖼️ Choose a photo/);
  // Review Dec 14: every Choose a photo is tapped on its own line. The phone's own photo picker can't be filmed:
  // Playwright takes the chooser the tap opens (SHORTCUT: fileChooser.setFiles).
  // Take-1 review: right after each Choose a photo tap the picker hint flashed for 1–2 frames and the sheet jumped
  // 120–150 px. A plain dim is held from the tap until the next line's first ring, which waits for the sheet to settle.
  if (!RECORD) await p.addScriptTag({ content: FOOTAGE2 });
  // Take-2 frame review (CHECKLIST HOME-IMAGE-SAVE-LAG): after each Save, Home showed its Add button for ~0.2 s before
  // the picture came in. Footage only: a plain dim is held from the Save tap until the picture is loaded and the toast
  // is up; then the toast is ringed and its line said (toastTap's TOAST-HELD check, via toastLine). The app is unchanged.
  const savedTap = async (id, re, imgSel, armAtRing = false) => {
    const t = p.locator('#app-toast').filter({ hasText: re });
    let armed = Promise.resolve();
    if (RECORD) {
      // armAtRing: a held dim is up until Save's ring; this hold is armed once that ring is up (arming it earlier would
      // drop that dim for the frames before the ring).
      if (armAtRing) armed = p.waitForSelector('#__spot', { state: 'attached', timeout: 15000 }).then(() => holdDim(p, imgSel, '#sc-home'));
      else await holdDim(p, imgSel, '#sc-home');
      R.afterNextTap(async () => {
        await t.waitFor({ state: 'visible', timeout: 10000 });
        await p.waitForFunction((sel) => { const i = document.querySelector(sel); return !!i && i.complete && i.naturalWidth > 0; }, imgSel, { timeout: 15000 });
        await p.waitForTimeout(100);   // a frame or two with the picture in, under the dim
      });
    }
    await P.tap(pat, '#oot-media .med-save', 'Save');
    await armed;
    await toastLine(R, P, pat, id, re);
  };
  // Take-2 frame review: `settle` replaces the kit's fixed 2 s after the tap (the HEIC line waited 2.4 s past its error;
  // the quiet after choose2 and choose3 ran ~3.5 s). The held dim covers the sheet until the next line's ring.
  const pick = async (id, file, loc = choose, settle = null) => {
    R.say(pat, id);
    const picked = p.waitForEvent('filechooser').then((c) => c.setFiles(file));   // loads during the tap's hold
    if (!RECORD && id === 'choose2') await holdDimPrep(p, loc);   // the plain run proves the held dim on this one
    await holdDim(p, '#oot-media .med-close', '#oot-media');
    if (RECORD && settle) R.afterNextTap(settle);
    await P.tap(pat, loc, 'Choose a photo', loc.locator('.med-pick-t'));
    await picked;
  };
  // Footage only (page code; take-1 review): the app's own jump to the picked photo (a scrollIntoView on the editor's
  // stage) is let pass without moving; the sheet is glided to what the next line rings instead.
  await p.evaluate(() => { const o = Element.prototype.scrollIntoView; window.__stageScroll = 0; Element.prototype.scrollIntoView = function (a) { if (this.classList && this.classList.contains('med-stage')) { window.__stageScroll++; return; } return o.call(this, a); }; });
  // Take-2 frame review: the HEIC error was up 2.4 s before its line; the line now starts as it settles.
  // Take-4 frame review: the error sat unringed 0.7 s (two 0.3 s still checks); the line now starts ~0.4 s sooner.
  await pick('choose', path.join(FIX, 'phone-photo.heic'), choose, async () => { await stillFor(p, p.locator('#oot-media .med-error'), 150, 15000); });
  await p.waitForSelector('#oot-media .med-error', { state: 'visible' });
  if (!RECORD) await stillFor(p, p.locator('#oot-media .med-error'));
  R.say(pat, 'heic');
  await P.show(pat, p.locator('#oot-media .med-error'));
  await P.settle(pat);
  assert.equal(flat(await p.innerText('#oot-media .med-error')), 'This photo is in HEIC format, which the app can\'t read yet.');
  assert.match(flat(await p.innerText('#oot-media .med-help-format')), /^On iPhone, open the photo, tap Share → Save to Files/);
  // Dec 13 silence gate: the help is read out while it's ringed, not held in silence (4.9 s).
  R.say(pat, 'heichelp');
  await P.show(pat, p.locator('#oot-media .med-help-format'), 2500);
  await P.settle(pat);
  // Review r1 (Dec 17): the PNG advice moved to 'shape', where the editor's own "A transparent PNG keeps its own
  // shape." is on screen and ringed.
  // MEDIA-SWAP (take-4 frame review, 34.93 s): the HEIC error was cleared a frame before the logo came in, so the sheet
  // dropped ~136 px for a frame, then grew ~150 px. The app now swaps the error for the decoded picture in one render.
  if (!RECORD) await sheetFrames(p);
  await pick('choose2', HARBOR_ART.logo, choose, () => p.waitForTimeout(1700));   // take-2: ~0.3 s less quiet
  await p.waitForSelector('#oot-media .med-save', { state: 'visible' });
  await p.waitForFunction(() => /^Save$/.test((document.querySelector('#oot-media .med-save') || {}).textContent || ''));
  if (!RECORD) {
    const log = await sheetFramesStop(p);
    console.log('[TUT-LOOK MEDIA-SWAP frames]', log.length, JSON.stringify(log.filter((f, i) => i === 0 || f.err !== log[i - 1].err || f.stage !== log[i - 1].stage)));
    assert.ok(log.length > 5 && log[0].err && !log[0].stage, 'MEDIA-SWAP: the log starts with the HEIC error up');
    assert.ok(log[log.length - 1].stage && !log[log.length - 1].err, 'MEDIA-SWAP: it ends with the logo up and the error gone');
    log.forEach((f, i) => assert.ok(f.err || f.stage, `MEDIA-SWAP: frame ${i} has neither the error nor the logo (the sheet collapsed): ${JSON.stringify(log.slice(Math.max(0, i - 2), i + 2))}`));
  }
  // Silence gate (Dec 14 take: 4.4 s here): the shape row is named as soon as the logo is up.
  // The shape row, left to right: Original shape, then Circle (the one tapped).
  assert.deepEqual(await p.$$eval('#oot-media .med-shape', (bs) => bs.filter((b) => b.offsetParent).map((b) => b.dataset.v)), ['original', 'circle'], 'the shape row is these two, both named');
  // Take-1 review (blocker): the app now cleans up a round logo itself: Circle is on, and its note says "Cleaned up for
  // you: … cut it to a circle … Choose Original shape." The note is ringed while the line says so (kept in view: it was
  // glided out of sight), then Circle (already on) and Original shape, which is not tapped.
  const note = p.locator('#oot-media .med-note', { hasText: /^Cleaned up for you/ }), circle = p.locator('#oot-media .med-shape[data-v="circle"]'), orig = p.locator('#oot-media .med-shape[data-v="original"]');
  await note.waitFor({ state: 'visible', timeout: 15000 });
  assert.match(flat(await note.innerText()), /^Cleaned up for you: your round logo came on a background .* so the app cut it to a circle\..* Want the square back\? Choose Original shape\.$/);
  assert.equal(await circle.getAttribute('aria-pressed'), 'true', 'Circle is already on before the line');
  await stillFor(p, note);
  // The shape row sits above the note: the sheet glides so the row is just under the pinned header, the note below it.
  const shapeRow = p.locator('#oot-media .med-shapeseg');
  const rowBox = await shapeRow.boundingBox(), noteBox = await note.boundingBox();
  console.log('[TUT-LOOK shape row and note]', JSON.stringify({ row: rowBox, note: noteBox }));
  console.log('[TUT-LOOK shape glide px]', await glide(p, (await inView(shapeRow)) ? note : shapeRow, { ms: RECORD ? 600 : 50 }));
  await glideStep(p, RECORD, 'TUT-LOOK', 'shape');
  await stillFor(p, note);
  for (const [n, l] of [['the note', note], ['Original shape', orig], ['Circle', circle]]) assert.ok(await inView(l), n + ' is in view before its ring');
  if (!RECORD) await holdDimProof(p, '#oot-media .med-note:has-text("Cleaned up for you")', 'Choose a photo', 'TUT-LOOK');
  R.say(pat, 'shape');
  await RR.along(pat, 'shape', [[note, 'Cleaned up for you']]);
  R.say(pat, 'circle');
  // Take-2 frame review: the dim lifted for 0.6 s during a ~900 px glide to the preview. The dim is held from the
  // circle line's last ring through the glide (holdDim, armed before that line's first ring) until the preview's ring.
  if (RECORD) await holdDim(p, '#oot-media .med-sizes', '#oot-media');
  await R.sameLabel(pat, orig, 'Original shape');
  await R.sameLabel(pat, circle, 'Circle');
  await RR.along(pat, 'circle', [[circle, 'Circle'], [orig, 'Original shape']]);
  assert.equal(await circle.getAttribute('aria-pressed'), 'true', 'Circle is still on (nothing tapped)');
  // Slowed so no film frame (30 fps) steps more than ~33 px: ~2 ms a px, up to 2 s. Take-4 review: one frame still hit
  // ~48 px (the recording drops frames), so it takes at least 2.3 s now.
  console.log('[TUT-LOOK preview glide px]', await glide(p, p.locator('#oot-media .med-sizes'), { ms: RECORD ? 2300 : 50, maxMs: 2500 }));
  await glideStep(p, RECORD, 'TUT-LOOK', 'preview');
  assert.ok(await inView(p.locator('#oot-media .med-sizes')), 'the preview is in view before its ring');
  R.say(pat, 'preview');
  await P.show(pat, p.locator('#oot-media .med-sizes'));
  await P.settle(pat);
  // logo-copy (Dec 14): the big, cropped Home logo is by design; the line says so, as the hint under Size on Home does.
  assert.match(flat(await p.innerText('#oot-media .med-place-hint')), /^Your logo starts big on Home, like a poster, so the panel trims whatever runs past its edges\. That's on purpose, not an error\./);
  R.say(pat, 'size');
  const slider = p.locator('#oot-media .med-place-size');
  // Take-22 pattern: glided, not jumped (scrollIntoViewIfNeeded), with Size on Home in view before its ring.
  console.log('[TUT-LOOK size glide px]', await glide(p, p.locator('#oot-media .med-place-wrap'), { ms: RECORD ? 600 : 50 }));
  await glideStep(p, RECORD, 'TUT-LOOK', 'size');
  assert.ok(await inView(p.locator('#oot-media .med-place-wrap')), 'Size on Home is in view before its ring');
  // Review r1: the label and the slider are ringed, so "Size on Home" reads whole. Dec 24 wording pass: the drag is made
  // while "lower Size on Home" is said (it came after the line, with the ring already gone).
  if (RECORD) await R.spot(pat, p.locator('#oot-media .med-place-wrap'));
  const b = await slider.boundingBox(), at = (v) => b.x + 8 + (b.width - 16) * (v - 0.4) / 1.2;
  await p.mouse.move(at(Number(await slider.inputValue())), b.y + b.height / 2);
  // Take-1 review: the ring dropped as the drag began (the tap mark takes it away on pointerdown) and the drag ended
  // ~0.7 s before "Size on Home". The press is pre-marked so the ring stays, and the drag runs from " Size" to "Home".
  await RR.untilWord(pat, 'size', ' Size');
  const y0 = b.y + b.height / 2, x0 = at(Number(await slider.inputValue()));
  // Take-2 frame review: no finger dot followed the drag. The kit's gesture() keeps the ring and dim, and the dot follows.
  if (RECORD) await gesture(p, true);
  await p.mouse.down();
  for (let k = 1; k <= 16; k++) { await p.mouse.move(x0 + (at(0.7) - x0) * k / 16, y0); if (RECORD) await p.waitForTimeout(35); }
  await p.mouse.up();
  if (RECORD) await gesture(p, false);
  const size = Number(await slider.inputValue());
  assert.ok(size > 0.6 && size < 0.8, 'dragged to about 0.7: ' + size);
  // Take-4 frame review (blocker, 60.97 s): Save's ring scrolled the sheet 393 px in one frame from Size on Home. A plain
  // dim is held from this ring's end (armed while it's up) through a glide to Save (no film frame over 40 px), as the
  // photo's Save glides; Save is in view and still before its line rings it.
  // Take 55 (Dec 25): 4.0 s from the end of the Size line to "tap Save" (HARD RULE 14); the 0.4 s wait is gone and the glide is shorter.
  if (RECORD) { await R.until(1, 0); await holdDim(p, '#oot-media .med-save', '#oot-media'); await R.unspot(pat); }
  await P.settle(pat);
  const logoSave = p.locator('#oot-media .med-save');
  console.log('[TUT-LOOK logo save glide px]', await glide(p, logoSave, { ms: RECORD ? 700 : 50, maxMs: 1100 }));
  await glideStep(p, RECORD, 'TUT-LOOK', 'logo save');
  await stillFor(p, logoSave);
  assert.ok(await inView(logoSave), 'the logo\'s Save is in view before its ring');
  R.say(pat, 'save');   // review Dec 14: Save itself is ringed while "tap Save" is said (the preview was held by 'preview')
  // The "Band logo saved" toast is said while it's up and ringed (TOAST-HELD), then the logo itself. The Home-image
  // hold is armed once Save's ring is up, so the glide's held dim isn't dropped before it.
  await savedTap('logosaved', /^Band logo saved$/, '#oot-band-logo', true);
  await p.waitForSelector('#oot-media', { state: 'detached' });
  await p.waitForSelector('#oot-band-logo');
  assert.equal(await p.locator('#oot-home-logo .oot-logo-add').count(), 0, 'the Add button is gone once the logo is saved');
  R.say(pat, 'logohome');
  // Review r2 (Dec 18): the poster-size logo reaches under "You: Pat Rivera", so a ring round the logo cut through it;
  // the whole logo panel is ringed instead.
  await P.show(pat, p.locator('#sc-home #oot-home-logo'));
  await P.settle(pat);

  // ── The band photo, added the same way. ──
  R.say(pat, 'addphoto');
  await P.tap(pat, addPhoto, 'Add a band photo', '#oot-home-photo .oot-home-photo-add b');
  await p.waitForSelector('#oot-media[data-slot="home"]');
  const choose3 = p.locator('#oot-media label.pc-pick-choose');
  await choose3.waitFor({ state: 'visible' });
  await pick('choose3', HARBOR_ART.photo, choose3, () => p.waitForTimeout(1700));   // take-2: ~0.3 s less quiet   // SHORTCUT: fileChooser.setFiles; the dim held (take-1 review)
  await p.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  // Under the held dim: the sheet settles, then glides to the fit row (the app's own jump to the photo is let pass).
  const fitRow = p.locator('#oot-media .med-fit[data-v="fill"]');
  await stillFor(p, p.locator('#oot-media .med-stage'));
  console.log('[TUT-LOOK fit glide px]', await glide(p, p.locator('#oot-media .med-fit[data-v="fit"]'), { ms: RECORD ? 600 : 50 }));
  await glideStep(p, RECORD, 'TUT-LOOK', 'fit row');
  await stillFor(p, fitRow);
  assert.ok(await inView(fitRow) && await inView(p.locator('#oot-media .med-fit[data-v="fit"]')), 'the fit row is in view before its ring');
  // Silence gate (Dec 14 take: 4.5 s here): the fit row is named as soon as the photo is up.
  // The fit row, left to right: Fill the frame (ringed while named), then Show the whole photo (tapped).
  R.say(pat, 'whole');
  await R.sameLabel(pat, '#oot-media .med-fit[data-v="fill"]', 'Fill the frame');
  // Dec 24 wording pass: Fill the frame is ringed until its sentence is said (a fixed 2.2 s before), then Show the whole photo.
  if (RECORD) await R.spot(pat, p.locator('#oot-media .med-fit[data-v="fill"]'));
  await RR.untilWord(pat, 'whole', ' To keep');
  // Take-2 frame review: the kit's ring scrolled the sheet ~440 px in one frame onto Save. The whole photo is seen for
  // 1.5 s, then the sheet glides to Save (no film frame over ~33 px), which is ringed and tapped on its line.
  if (RECORD) R.afterNextTap(() => p.waitForTimeout(1500));
  await P.tap(pat, '#oot-media .med-fit[data-v="fit"]', 'Show the whole photo');
  console.log('[TUT-LOOK save glide px]', await glide(p, p.locator('#oot-media .med-save'), { ms: RECORD ? 600 : 50 }));
  await glideStep(p, RECORD, 'TUT-LOOK', 'photo save');
  await stillFor(p, p.locator('#oot-media .med-save'));
  assert.ok(await inView(p.locator('#oot-media .med-save')), 'Save is in view before its ring');
  R.say(pat, 'photosave');   // review Dec 14: Save itself is ringed while it's named
  await savedTap('photosaved', /^Band photo saved/, '#oot-home-photo img.oot-home-photo-img');
  await p.waitForSelector('#oot-media', { state: 'detached' });
  await p.waitForSelector('#oot-home-photo img.oot-home-photo-img');
  assert.equal(await p.locator('#oot-home-photo .oot-home-photo-add').count(), 0, 'the Add button is gone once the photo is saved');
  R.say(pat, 'photohome');
  await P.show(pat, p.locator('#oot-home-photo'));
  await P.settle(pat);

  // ── Changing them later: Home ⋮, each row named and ringed (no change made: naming them reads better). ──
  R.say(pat, 'changedots');
  await P.quick(pat, p.locator('#home-menu-btn'));
  const chLogo = p.locator('#home-menu-popup .hm-change-logo');
  await chLogo.waitFor({ state: 'visible', timeout: 10000 });
  // HARD RULE (the bandleader, request 317): the open menu is seen while the menu line is said; nothing is ringed.
  R.say(pat, 'menu');
  await P.settle(pat);
  R.say(pat, 'changelogo');
  // Take-1 review: "The band photo works the same way" was said over the logo sheet. Now Change band photo is ringed
  // in the open menu as it's named, then Change logo is ringed and tapped on its words (menu rule: one menu line,
  // rings only on what's named).
  const chPhoto = p.locator('#home-menu-popup .hm-change-photo');
  await R.sameLabel(pat, chPhoto.locator('.songs-sheet-btn-label'), 'Change band photo');
  assert.ok(await inView(chPhoto) && await inView(chLogo), 'both menu items are in view before their rings');
  if (RECORD) await R.spot(pat, chPhoto);
  await RR.untilWord(pat, 'changelogo', ' To reframe');
  // Frame review pattern (stage-setlist, take 21): the dim is held from the tap, through the logo sheet's opening and its
  // glides, until the next line rings the logo as it starts (no bright frame of Home, and no ring before its line).
  if (!RECORD) await holdDimPrep(p, chLogo);
  await holdDim(p, '#oot-media .med-preview', '#oot-media');
  // Take-2 frame review: 4.55 s of quiet from this tap to "Your logo opens…", 2.6 s of it a still, dimmed sheet. The
  // kit's fixed 2 s after the tap is replaced by waiting for the sheet, and the extra waits around the glides are gone.
  if (RECORD) R.afterNextTap(() => p.waitForSelector('#oot-media[data-slot="logo"].med-reframing .med-stage', { state: 'visible', timeout: 15000 }));
  // MEDIA-OPEN-FULL (take-4 frame review, 126.20 s): the sheet opened short with no logo for 3 frames, then grew
  // ~240 px. The app now shows it once the saved logo is drawn: every frame it is shown, the logo is in it.
  if (!RECORD) await sheetFrames(p);
  await P.tap(pat, chLogo, 'Change logo', chLogo.locator('.songs-sheet-btn-label'));
  // Change logo opens straight into reframing the saved logo, with Use a different image under it.
  await p.waitForSelector('#oot-media[data-slot="logo"].med-reframing .med-stage', { state: 'visible', timeout: 15000 });
  if (!RECORD) {
    await p.waitForTimeout(500);
    const log = await sheetFramesStop(p), up = log.filter((f) => f.shown);
    console.log('[TUT-LOOK MEDIA-OPEN-FULL frames]', log.length, 'shown', up.length, JSON.stringify(up.slice(0, 3)));
    assert.ok(up.length > 3, 'MEDIA-OPEN-FULL: the sheet was seen opening');
    up.forEach((f, i) => assert.ok(f.stage, `MEDIA-OPEN-FULL: shown frame ${i} has no logo in the sheet: ${JSON.stringify(up.slice(Math.max(0, i - 2), i + 2))}`));
    assert.ok(Math.abs(up[up.length - 1].h - up[0].h) <= 40, `MEDIA-OPEN-FULL: the sheet opens at its full height (first ${up[0].h} px, last ${up[up.length - 1].h} px)`);
  }
  if (!RECORD) await holdDimProof(p, '#oot-media .med-preview', 'Change logo', 'TUT-LOOK');
  const other = p.locator('#oot-media .med-other');
  assert.equal(flat(await other.innerText()), 'Use a different image');
  const pvw = p.locator('#oot-media .med-preview');
  // Take-1 review: the sheet opened short, switched layout, then scrolled itself in 100+ px frames. Under the held dim
  // it settles first (no movement for 0.3 s; its own jump to the logo is let pass), then glides.
  console.log('[TUT-LOOK change logo settled ms]', await stillFor(p, other));
  // The sheet's top (Use a different image) and the logo both in view before the line: clear of the pinned header (the
  // kit's scrollIntoViewIfNeeded did this in one frame; take-22 glide measures below the header).
  console.log('[TUT-LOOK top glide px]', await glide(p, other, { ms: RECORD ? 500 : 50 }));
  await glideStep(p, RECORD, 'TUT-LOOK', 'top');
  // Review r2 (Dec 18): the sticky "Use this framing" button sat over the Original shape / Circle row, which peeked out
  // above and below it. The sheet is scrolled on a little (as a finger would) until that row is whole above the button,
  // with Use a different image still in view. Dec 24 (frame-review pattern): glided in one eased move under the held
  // dim (it was stepped 12 px a wheel turn). Read-only checks of where they sit.
  {
    const shapeRow = p.locator('#oot-media .med-shapeseg'), useBtn = p.locator('#oot-media .med-save');
    assert.equal(flat(await useBtn.innerText()), 'Use this framing');
    const [r0, b0] = [await shapeRow.boundingBox(), await useBtn.boundingBox()];
    const dy = Math.ceil(r0.y + r0.height + 8 - b0.y);
    if (dy > 0) { console.log('[TUT-LOOK reframe glide px]', await glide(p, shapeRow, { by: dy, ms: RECORD ? 600 : 50 })); await glideStep(p, RECORD, 'TUT-LOOK', 'reframe'); }
    const [r, b, o] = [await shapeRow.boundingBox(), await useBtn.boundingBox(), await other.boundingBox()];
    console.log('[TUT-LOOK reframe]', JSON.stringify({ shapeRow: r, useBtn: b, other: o }));
    assert.ok(r.y + r.height <= b.y, 'the Original shape / Circle row is whole above Use this framing');
    const hdr = await p.locator('#oot-media .med-close').boundingBox();
    assert.ok(o.y >= hdr.y + hdr.height - 2, 'Use a different image is still in view, under the sheet\'s header');
    // The logo's ring (the kit's R.spot) must find it whole in view, or it would scroll the sheet in one frame.
    const pv = await pvw.boundingBox();
    assert.ok(pv.y >= hdr.y + hdr.height - 2 && pv.y + pv.height <= b.y + 1, 'the logo is whole in view before its ring: ' + JSON.stringify(pv));
    assert.ok(await inView(pvw) && await inView(other), 'the logo and Use a different image are in view below the pinned header');
  }
  await stillFor(p, pvw);
  R.say(pat, 'changephoto');
  // Rung directly as each is named (P.show waits out any toast first, which put this ring after the line, Dec 18 take).
  // Dec 24 wording pass: each on its own words (the logo held a fixed 1.5 s before).
  // The ring stays on Use a different image and moves with the sheet as it glides back to its top (take-21: the X's
  // tap would otherwise snap a scrolled sheet in one frame), until the X is ringed (no dim pulse between the lines).
  if (RECORD) await R.spot(pat, pvw);
  await RR.untilWord(pat, 'changephoto', ' Use a');
  if (RECORD) { await R.spot(pat, other); await R.until(1, 0); await p.waitForTimeout(300); }
  const medX = p.locator('#oot-media .med-close');
  await glide(p, medX, { to: 0, ring: other, ms: RECORD ? 650 : 100 });
  await glideStep(p, RECORD, 'TUT-LOOK', 'back to the top');
  R.say(pat, 'closelogo');
  await xStill(p, medX, () => P.tap(pat, medX, null), { record: RECORD, tag: 'TUT-LOOK' });
  await p.waitForSelector('#oot-media', { state: 'detached', timeout: 10000 });
  await R.until(1, 0.3);   // silence gate (Dec 14 take: 4.0 s at the change to Sam's phone)
  R.seg.end(g, pat);

  // ── Sam's Home. ──
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  await sp.waitForSelector('#oot-home-photo[data-fit="whole"]', { timeout: 20000 });
  if (RECORD) await sp.waitForTimeout(1000);
  g = R.seg.start(sam, 'sam');
  // Take-3 film (NO-SPLASH abort, 7.3% "covered" 2.2 s into Sam's section): nothing was drawn over Sam's phone. The cut and
  // the raw recording were compared at the very frame the ring moved from the logo to the photo, and a one-frame
  // alignment difference counted the moving dim as cover. Held 0.3 s longer, so the logo's ring (~1.1 s) and the hand-off
  // to the photo (~2.5 s) fall clear of the check's samples (0.6, 1.4, 2.2 s).
  // Take-4 frame review: the hold showed only ~1.0 s (the segment starts once the start marker is gone, ~0.5 s in), so
  // it is 2.1 s: ~1.5 s of Sam's Home in the cut before the line and the logo's ring (which then falls ~0.15 s after
  // NO-SPLASH's 1.4 s sample, and the hand-off to the photo well after the 2.2 s one).
  await P.hold(sam, 2100);
  R.say(sam, 'sam');
  // Take-1 review: only the logo was ringed in the line, then the dim lifted and the photo was ringed in silence. Now
  // the logo, then the photo, each on its words, the ring handed straight from one to the other.
  await RR.along(sam, 'sam', [[sp.locator('#sc-home #oot-home-logo'), 'Everyone'], [sp.locator('#oot-home-photo'), 'Here they are']]);
  await R.until(1, 0.3);   // silence gate (Dec 14 re-take: 4.0 s before Next)
  R.say(sam, 'next');   // TUT-RECUT: every video leads to the next lesson in Help
  await P.settle(sam);
  await P.hold(sam, 1000);   // take-4 review: 3.55 s of quiet on the Up next card, ~0.5 s trimmed
  R.seg.end(g, sam);
  R.allQuotedChecked();
  console.log('[TUT-LOOK taps]', JSON.stringify(P.taps()));

  // What it left behind: a Circle logo at the dragged size, the whole band photo.
  const br = (await listDocs(testEnv, `bands/${B}/branding`)).current || {};
  assert.ok(br.logo && br.logo.assetId && br.homePhoto && br.homePhoto.assetId, 'logo and photo saved');
  assert.equal(br.homePhoto.fit, true, 'saved as Show the whole photo');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) keepCut(L, { pat: vp, sam: vs }, R);
  if (RECORD) console.log('[TUT-LOOK cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs)));
});
