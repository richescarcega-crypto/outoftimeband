// Browser story TUT-LOOK (Dec 12; Dec 13, Rich's request 129: one video for adding and for changing): the lesson "Make it
// your band: logo and band photo", on two phones, in template 2, paced by tutorial-paced.mjs. Harbor Street Band has its
// five people and no logo or band photo yet, so Pat's Home shows "+ Add your logo" and "Add a band photo". It ends
// "Next: Invite your musicians."
// Pat (MEDIA-SHEET-SIMPLE, Dec 26; re-filmed Dec 27, a3fa0f9: CHECKLIST LESSON-REFILM-MEDIA-SHEETS): both Add buttons named and
// ringed → + Add your logo → Add picture → Choose from phone → an iPhone HEIC photo is turned away with the app's own
// how-to → Add picture → Choose from phone → the PNG logo, cut out round by the app (Undo round cut-out is under Change
// picture) → the preview is the Home logo → slide Zoom down → Save; the Add button is gone and the logo is in its place.
// Add a band photo → Add picture → Choose from phone → it opens whole (slide Zoom up to fill) → Save; its Add button is
// gone too. Home ⋮ (the menu line over the open menu, request 317) → Change band photo ringed (it works the same way) →
// Change logo → its current logo, ready to move and zoom, with Change picture → the X. Sam: their Home shows it.
//
// It also proves what the app accepts and says: a HEIC file gets "This photo is in HEIC format, which the app can't read
// yet." with how to convert it; the logo is saved cut round at the size dragged; the photo is saved whole; the sheet fits
// the phone (nothing to scroll).
// What the app does not say (CHECKLIST BAND-IMG-SIZE): how many pixels a picture needs, or that one is too small.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation links are handed between phones by the test, off camera; Ed, Jo and Dana join on phones that are
//     closed straight after;
//   - each Choose from phone tap opens the phone's picker, which the test answers (fileChooser.setFiles; a person picks from Files or Gallery): the bandleader's
//     Harbor Street Band art and a HEIC test fixture;
//   - the fictional band starts with no logo or photo (harborStreet noArt): made off camera through the app's sign-up;
//   - Zoom is dragged with the mouse (a finger on a phone);
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples, badges in the cut (toasts are never hidden: the kit waits for them to fade);
//     the dim held from the Change logo tap through its sheet's opening until the logo is ringed (tutorial-holddim.mjs;
//     the plain run proves the held dim with the kit's ring put up by the test); after each Choose from phone tap, a
//     plain dim held until the next ring with the sheet settled (CHECKLIST PICKER-HINT-BLIP);
//   - Zoom's drag is marked a gesture (tutorial-action.mjs gesture()): the ring and dim stay, the finger dot follows;
//   - a plain dim held from each Save tap until Home's new picture has loaded (the app shows its Add button for ~0.2 s
//     first: CHECKLIST HOME-IMAGE-SAVE-LAG);
//   - MEDIA-SWAP / MEDIA-OPEN-FULL (plain run only): a requestAnimationFrame log of the sheet is put in the page and read
//     back (page.evaluate) around the second Choose from phone and the Change logo tap; the taps themselves are real;
//     whether the sheet fits the screen is read the same way.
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
import { inView, holdDim, holdDimPrep, holdDimProof, xStill, stillFor } from './tutorial-holddim.mjs';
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
    log.push({ shown: vis(ov) && vis(card), err: vis(ov && ov.querySelector('.med-error')), stage: vis(ov && ov.querySelector('.med-stage')) || !!(ov && ov.hasAttribute('data-has-cur') && vis(ov.querySelector('.med2-frame'))), h: card ? card.scrollHeight : 0 });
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

test('TUT-LOOK Make it your band: Pat adds the logo (HEIC turned away, cut out round, Zoom) and the band photo (whole) from a new band\'s Home, then finds Change logo and Change band photo; Sam\'s Home shows it', { timeout: 480000 }, async () => {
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
  // MEDIA-SHEET-SIMPLE (Dec 26): the sheet is one preview, one Zoom slider, and Change picture · Save at the foot. With
  // no picture yet the foot's left button reads Add picture; it opens the short menu (Take a photo, Choose from phone, …).
  const addPic = p.locator('#oot-media .med2-change'), choose = p.locator('#oot-media label.pc-pick-choose');
  await addPic.waitFor({ state: 'visible' });
  assert.equal(flat(await addPic.innerText()), 'Add picture');
  if (!RECORD) await p.addScriptTag({ content: FOOTAGE2 });
  // Take-2 frame review (CHECKLIST HOME-IMAGE-SAVE-LAG): after each Save, Home showed its Add button for ~0.2 s before
  // the picture came in. Footage only: a plain dim is held from the Save tap until the picture is loaded and the toast
  // is up; then the toast is ringed and its line said (toastTap's TOAST-HELD check, via toastLine). The app is unchanged.
  const savedTap = async (id, re, imgSel) => {
    const t = p.locator('#app-toast').filter({ hasText: re });
    if (RECORD) {
      await holdDim(p, imgSel, '#sc-home');
      R.afterNextTap(async () => {
        await t.waitFor({ state: 'visible', timeout: 10000 });
        await p.waitForFunction((sel) => { const i = document.querySelector(sel); return !!i && i.complete && i.naturalWidth > 0; }, imgSel, { timeout: 15000 });
        await p.waitForTimeout(100);   // a frame or two with the picture in, under the dim
      });
    }
    await P.tap(pat, '#oot-media .med-save', 'Save');
    await toastLine(R, P, pat, id, re);
  };
  // Add picture, on its own line: the menu opens over the sheet's foot.
  const openMenu = async (id) => {
    R.say(pat, id);
    await P.tap(pat, addPic, 'Add picture');
    await choose.waitFor({ state: 'visible' });
    assert.match(flat(await choose.innerText()), /^🖼️ Choose from phone/);
    // Re-film Dec 27 (TS-QUIET 3.55 s after "tap Add picture"): the kit's tap already holds the open menu 2 s; a
    // settle on top doubled it, so the next line ("tap Choose from phone") now follows the tap's own hold.
    await R.until(1, 0);
  };
  // Review Dec 14: every Choose from phone is tapped on its own line. The phone's own photo picker can't be filmed:
  // Playwright takes the chooser the tap opens (SHORTCUT: fileChooser.setFiles). A plain dim is held from the tap until
  // the next line's first ring (the picker hint and the menu closing settle under it: CHECKLIST PICKER-HINT-BLIP).
  const pick = async (id, file, settle = null) => {
    R.say(pat, id);
    const picked = p.waitForEvent('filechooser').then((c) => c.setFiles(file));   // loads during the tap's hold
    if (!RECORD && id === 'choose2') await holdDimPrep(p, choose);   // the plain run proves the held dim on this one
    await holdDim(p, '#oot-media .med-close', '#oot-media');
    if (RECORD && settle) R.afterNextTap(settle);
    await P.tap(pat, choose, 'Choose from phone', choose.locator('.med-pick-t'));
    await picked;
  };
  await openMenu('addpic');
  await pick('choose', path.join(FIX, 'phone-photo.heic'), async () => { await stillFor(p, p.locator('#oot-media .med-error'), 150, 15000); });
  await p.waitForSelector('#oot-media .med-error', { state: 'visible' });
  if (!RECORD) await stillFor(p, p.locator('#oot-media .med-error'));
  R.say(pat, 'heic');
  await P.show(pat, p.locator('#oot-media .med-error'));
  await P.settle(pat);
  assert.equal(flat(await p.innerText('#oot-media .med-error')), 'This photo is in HEIC format, which the app can\'t read yet.');
  assert.match(flat(await p.innerText('#oot-media .med-help-format')), /^On iPhone, go to Settings → Camera → Formats, choose Most Compatible/);
  R.say(pat, 'heichelp');
  await P.show(pat, p.locator('#oot-media .med-help-format'), 2500);
  await P.settle(pat);
  await openMenu('addpic2');
  // MEDIA-SWAP (take-4 frame review): the error is swapped for the decoded picture in one render; no frame has neither.
  if (!RECORD) await sheetFrames(p);
  await pick('choose2', HARBOR_ART.logo, () => p.waitForTimeout(1700));
  await p.waitForSelector('#oot-media[data-ready]:not([data-loading]) .med-stage', { state: 'visible' });
  if (!RECORD) {
    const log = await sheetFramesStop(p);
    console.log('[TUT-LOOK MEDIA-SWAP frames]', log.length, JSON.stringify(log.filter((f, i) => i === 0 || f.err !== log[i - 1].err || f.stage !== log[i - 1].stage)));
    assert.ok(log.length > 5 && log[0].err && !log[0].stage, 'MEDIA-SWAP: the log starts with the HEIC error up');
    assert.ok(log[log.length - 1].stage && !log[log.length - 1].err, 'MEDIA-SWAP: it ends with the logo up and the error gone');
    log.forEach((f, i) => assert.ok(f.err || f.stage, `MEDIA-SWAP: frame ${i} has neither the error nor the logo (the sheet collapsed): ${JSON.stringify(log.slice(Math.max(0, i - 2), i + 2))}`));
  }
  // The round cut-out is the app's own (silent: no note, no shape buttons); Undo round cut-out is under Change picture.
  const frame = p.locator('#oot-media .med2-frame'), change = p.locator('#oot-media .med2-change'), zoomRow = p.locator('#oot-media .med2-zoomrow');
  assert.equal(flat(await change.innerText()), 'Change picture');
  assert.equal(await p.getAttribute('#oot-media .med2-m-uncut', 'data-cut'), '1', 'the round logo is cut out round');
  await stillFor(p, frame);
  if (!RECORD) await holdDimProof(p, '#oot-media .med2-frame', 'Choose from phone', 'TUT-LOOK');
  R.say(pat, 'shape');
  await P.show(pat, frame);
  await P.settle(pat);
  // TUT-BANDLOOK-UNDO-LINE (say it = show it): the Change picture menu is opened on camera so Undo round cut-out is seen and
  // ringed as it is named; a tap on the dimmed top of the sheet closes the menu again (no line of its own, as an X).
  R.say(pat, 'circle');
  await P.tap(pat, change, 'Change picture');
  const uncut = p.locator('#oot-media .med2-m-uncut');
  await uncut.waitFor({ state: 'visible', timeout: 10000 });
  assert.match(flat(await uncut.innerText()), /Undo round cut-out$/);
  R.say(pat, 'uncut');
  await P.show(pat, uncut);
  { const sb = await p.locator('#oot-media .med2-scrim').boundingBox(); await p.mouse.click(sb.x + sb.width / 2, sb.y + 30); }
  await p.locator('#oot-media .med2-menu').waitFor({ state: 'hidden', timeout: 5000 });
  await P.settle(pat);
  R.say(pat, 'preview');
  await P.show(pat, frame);
  await P.settle(pat);
  // Size on Home is the Zoom slider now: dragged down while "slide Zoom down" is said (a finger on a phone; the mouse
  // here), with the ring kept and the finger dot following (gesture()).
  R.say(pat, 'size');
  const slider = p.locator('#oot-media .med-zoom');
  if (RECORD) await R.spot(pat, zoomRow);
  const b = await slider.boundingBox(), at = (v) => b.x + 10 + (b.width - 20) * v / 1000;
  const v0 = Number(await slider.inputValue()), target = Math.round(1000 * Math.log(0.7 / 0.25) / Math.log(2.5 / 0.25));
  assert.ok(v0 > target + 60, 'the logo starts bigger than 0.7 of the panel: ' + v0);
  await RR.untilWord(pat, 'size', ' slide');
  const y0 = b.y + b.height / 2, x0 = at(v0);
  await p.mouse.move(x0, y0);
  if (RECORD) await gesture(p, true);
  await p.mouse.down();
  for (let k = 1; k <= 16; k++) { await p.mouse.move(x0 + (at(target) - x0) * k / 16, y0); if (RECORD) await p.waitForTimeout(35); }
  await p.mouse.up();
  if (RECORD) { await gesture(p, false); await R.until(1, 0); await R.unspot(pat); }
  const size = Number(await slider.inputValue());
  assert.ok(Math.abs(size - target) < 40, 'dragged to about 0.7 of the panel: ' + size + ' (aimed at ' + target + ')');
  await P.settle(pat);
  R.say(pat, 'save');   // review Dec 14: Save itself is ringed while "tap Save" is said
  await savedTap('logosaved', /^Band logo saved$/, '#oot-band-logo');
  await p.waitForSelector('#oot-media', { state: 'detached' });
  await p.waitForSelector('#oot-band-logo');
  assert.equal(await p.locator('#oot-home-logo .oot-logo-add').count(), 0, 'the Add button is gone once the logo is saved');
  R.say(pat, 'logohome');
  await P.show(pat, p.locator('#sc-home #oot-home-logo'));
  await P.settle(pat);

  // ── The band photo, added the same way. It opens whole (PHOTO-ZOOM-FROM-WHOLE). ──
  R.say(pat, 'addphoto');
  await P.tap(pat, addPhoto, 'Add a band photo', '#oot-home-photo .oot-home-photo-add b');
  await p.waitForSelector('#oot-media[data-slot="home"]');
  await addPic.waitFor({ state: 'visible' });
  await openMenu('addpic3');
  await pick('choose3', HARBOR_ART.photo, () => p.waitForTimeout(1700));   // SHORTCUT: fileChooser.setFiles
  await p.waitForSelector('#oot-media[data-ready]:not([data-loading]) .med-stage', { state: 'visible' });
  await stillFor(p, frame);
  assert.equal(await slider.inputValue(), '0', 'the whole photo: the smallest zoom');
  assert.equal(flat(await p.innerText('#oot-media .med2-hint')), 'Slide Zoom to fill');
  R.say(pat, 'whole');
  await RR.along(pat, 'whole', [[frame, 'It opens'], [zoomRow, 'To fill']]);
  R.say(pat, 'photosave');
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
  // HARD RULE 1 (request 477): nothing is said over the open menu; the tap's own 2 s hold shows it, then the item is tapped.
  R.say(pat, 'changelogo');
  const chPhoto = p.locator('#home-menu-popup .hm-change-photo');
  await R.sameLabel(pat, chPhoto.locator('.songs-sheet-btn-label'), 'Change band photo');
  assert.ok(await inView(chPhoto) && await inView(chLogo), 'both menu items are in view before their rings');
  if (RECORD) await R.spot(pat, chPhoto);
  await RR.untilWord(pat, 'changelogo', ' To resize');
  // The dim is held from the tap, through the logo sheet's opening, until the next line rings the logo.
  if (!RECORD) await holdDimPrep(p, chLogo);
  await holdDim(p, '#oot-media .med2-frame', '#oot-media');
  if (RECORD) R.afterNextTap(() => p.waitForSelector('#oot-media[data-slot="logo"][data-ready]:not([data-loading]) .med-stage', { state: 'visible', timeout: 15000 }));
  // MEDIA-OPEN-FULL (take-4 frame review): the sheet is never seen without its logo, and opens at its full height.
  if (!RECORD) await sheetFrames(p);
  await P.tap(pat, chLogo, 'Change logo', chLogo.locator('.songs-sheet-btn-label'));
  await p.waitForSelector('#oot-media[data-slot="logo"][data-ready]:not([data-loading]) .med-stage', { state: 'visible', timeout: 15000 });
  if (!RECORD) {
    await p.waitForTimeout(500);
    const log = await sheetFramesStop(p), up = log.filter((f) => f.shown);
    console.log('[TUT-LOOK MEDIA-OPEN-FULL frames]', log.length, 'shown', up.length, JSON.stringify(up.slice(0, 3)));
    assert.ok(up.length > 3, 'MEDIA-OPEN-FULL: the sheet was seen opening');
    up.forEach((f, i) => assert.ok(f.stage, `MEDIA-OPEN-FULL: shown frame ${i} has no logo in the sheet: ${JSON.stringify(up.slice(Math.max(0, i - 2), i + 2))}`));
    assert.ok(Math.abs(up[up.length - 1].h - up[0].h) <= 40, `MEDIA-OPEN-FULL: the sheet opens at its full height (first ${up[0].h} px, last ${up[up.length - 1].h} px)`);
  }
  if (!RECORD) await holdDimProof(p, '#oot-media .med2-frame', 'Change logo', 'TUT-LOOK');
  // The whole sheet fits the phone: the logo, Zoom, and Change picture · Save, nothing to scroll.
  assert.ok(await p.locator('#oot-media .med2-main').evaluate((m) => m.scrollHeight <= m.clientHeight + 1), 'the sheet fits the screen');   // read-only
  assert.ok(await inView(frame) && await inView(change), 'the logo and Change picture are in view');
  await stillFor(p, frame);
  R.say(pat, 'changephoto');
  if (RECORD) await R.spot(pat, frame);
  await RR.untilWord(pat, 'changephoto', ' Change picture');
  if (RECORD) { await R.spot(pat, change); await R.until(1, 0); await p.waitForTimeout(300); }
  const medX = p.locator('#oot-media .med-close');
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

  // What it left behind: a round logo at the dragged size, the whole band photo.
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
