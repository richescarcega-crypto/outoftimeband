// Browser story TUT-LOOK (Dec 12; Dec 13, Rich's request 129: one video for adding and for changing): the lesson "Make it
// your band: logo and band photo", on two phones, in template 2, paced by tutorial-paced.mjs. Harbor Street Band has its
// five people and no logo or band photo yet, so Pat's Home shows "+ Add your logo" and "Add a band photo". It ends
// "Next: Roles: admins, guests, and removing someone." (TUT-RECUT lesson 5).
// Pat: both Add buttons named and ringed → + Add your logo → an iPhone HEIC photo is turned away with the app's own
// how-to → the PNG logo (what works best, said as it's picked) → Circle → How it looks in the app → drag Size on Home →
// Save; the Add button is gone and the logo is in its place. Add a band photo → the photo → Show the whole photo → Save;
// its Add button is gone too. Home ⋮ (the menu line over the open menu, request 317) → Change logo → its current logo
// with Reframe logo (Change band photo works the same way) → the X. Sam: their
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
//     kit's ring put up by the test).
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
import { glide, glideStep, inView, frameWatch, frameStop, holdDim, holdDimPrep, holdDimProof, xStill } from './tutorial-holddim.mjs';
import { paced, HARBOR_ART, FIX } from './tutorial-paced.mjs';
import { keepCut, held, toastTap } from './tutorial-recut.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('band-look', { v2: true });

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
  await P.settle(pat);
  R.say(pat, 'addlogo');
  await P.tap(pat, addLogo, 'Add your logo');
  await p.waitForSelector('#oot-media[data-slot="logo"]');
  const choose = p.locator('#oot-media label.pc-pick-choose');
  await choose.waitFor({ state: 'visible' });
  assert.match(flat(await choose.innerText()), /^🖼️ Choose a photo/);
  // Review Dec 14: every Choose a photo is tapped on its own line. The phone's own photo picker can't be filmed:
  // Playwright takes the chooser the tap opens (SHORTCUT: fileChooser.setFiles).
  const pick = async (id, file) => {
    R.say(pat, id);
    const picked = p.waitForEvent('filechooser').then((c) => c.setFiles(file));   // loads during the tap's hold
    await P.tap(pat, choose, 'Choose a photo', choose.locator('.med-pick-t'));
    await picked;
  };
  await pick('choose', path.join(FIX, 'phone-photo.heic'));
  await p.waitForSelector('#oot-media .med-error', { state: 'visible' });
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
  await pick('choose2', HARBOR_ART.logo);
  await p.waitForSelector('#oot-media .med-save', { state: 'visible' });
  await p.waitForFunction(() => /^Save$/.test((document.querySelector('#oot-media .med-save') || {}).textContent || ''));
  // Silence gate (Dec 14 take: 4.4 s here): the shape row is named as soon as the logo is up.
  // The shape row, left to right: Original shape, then Circle (the one tapped).
  assert.deepEqual(await p.$$eval('#oot-media .med-shape', (bs) => bs.filter((b) => b.offsetParent).map((b) => b.dataset.v)), ['original', 'circle'], 'the shape row is these two, both named');
  // Take-22 pattern: the editor is glided (eased, below its pinned header) until the shape row, its hint and Circle are
  // in view, so neither a ring nor the Circle tap scrolls it in one frame (a plain-run check found Circle 421 px off).
  const shapeHint = p.locator('#oot-media .med-shapeseg + .onb-muted'), circle = p.locator('#oot-media .med-shape[data-v="circle"]');
  console.log('[TUT-LOOK shape glide px]', await glide(p, shapeHint, { ms: RECORD ? 600 : 50 }));
  await glideStep(p, RECORD, 'TUT-LOOK', 'shape');
  for (const [n, l] of [['Original shape', p.locator('#oot-media .med-shape[data-v="original"]')], ['the hint', shapeHint], ['Circle', circle]]) assert.ok(await inView(l), n + ' is in view before its ring');
  R.say(pat, 'shape');
  await R.sameLabel(pat, '#oot-media .med-shape[data-v="original"]', 'Original shape');
  assert.match(flat(await shapeHint.innerText()), /A transparent PNG keeps its own shape\.$/);
  // Dec 24 wording pass: each ringed on its own words (Original shape held a fixed 1.9 s before), the hint's own
  // "A transparent PNG" said as it reads.
  await RR.along(pat, 'shape', [[p.locator('#oot-media .med-shape[data-v="original"]'), 'Original shape'], [shapeHint, 'A transparent PNG']]);
  R.say(pat, 'circle');
  await frameWatch(circle);   // take-22 pattern: no one-frame jump through the tap
  await P.tap(pat, circle, 'Circle');
  await frameStop(p, 'TUT-LOOK', 'Circle');
  assert.equal(await p.getAttribute('#oot-media .med-shape[data-v="circle"]', 'aria-pressed'), 'true');
  console.log('[TUT-LOOK preview glide px]', await glide(p, p.locator('#oot-media .med-sizes'), { ms: RECORD ? 600 : 50 }));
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
  await RR.untilWord(pat, 'size', ' lower');
  await p.mouse.down();
  await p.mouse.move(at(0.7), b.y + b.height / 2, { steps: RECORD ? 20 : 4 });
  await p.mouse.up();
  const size = Number(await slider.inputValue());
  assert.ok(size > 0.6 && size < 0.8, 'dragged to about 0.7: ' + size);
  if (RECORD) { await R.until(1, 0); await p.waitForTimeout(400); await R.unspot(pat); }
  await P.settle(pat);
  R.say(pat, 'save');   // review Dec 14: Save itself is ringed while "tap Save" is said (the preview was held by 'preview')
  // The "Band logo saved" toast is said while it's up and ringed (TOAST-HELD), then the logo itself.
  await toastTap(R, P, pat, '#oot-media .med-save', 'Save', 'logosaved', /^Band logo saved$/);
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
  R.say(pat, 'choose3');
  const picked3 = p.waitForEvent('filechooser').then((c) => c.setFiles(HARBOR_ART.photo));   // SHORTCUT: fileChooser.setFiles
  await P.tap(pat, choose3, 'Choose a photo', choose3.locator('.med-pick-t'));
  await picked3;
  await p.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  // Silence gate (Dec 14 take: 4.5 s here): the fit row is named as soon as the photo is up.
  // The fit row, left to right: Fill the frame (ringed while named), then Show the whole photo (tapped).
  R.say(pat, 'whole');
  await R.sameLabel(pat, '#oot-media .med-fit[data-v="fill"]', 'Fill the frame');
  // Dec 24 wording pass: Fill the frame is ringed until its sentence is said (a fixed 2.2 s before), then Show the whole photo.
  if (RECORD) await R.spot(pat, p.locator('#oot-media .med-fit[data-v="fill"]'));
  await RR.untilWord(pat, 'whole', ' To keep');
  await P.tap(pat, '#oot-media .med-fit[data-v="fit"]', 'Show the whole photo');
  R.say(pat, 'photosave');   // review Dec 14: Save itself is ringed while it's named
  await toastTap(R, P, pat, '#oot-media .med-save', 'Save', 'photosaved', /^Band photo saved/);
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
  // Frame review pattern (stage-setlist, take 21): the dim is held from the tap, through the logo sheet's opening and its
  // glides, until the next line rings the logo as it starts (no bright frame of Home, and no ring before its line).
  if (!RECORD) { await p.addScriptTag({ content: FOOTAGE2 }); await holdDimPrep(p, chLogo); }
  await holdDim(p, '#oot-media .med-preview', '#oot-media');
  await P.tap(pat, chLogo, 'Change logo', chLogo.locator('.songs-sheet-btn-label'));
  // Change logo opens straight into reframing the saved logo, with Use a different image under it.
  await p.waitForSelector('#oot-media[data-slot="logo"].med-reframing .med-stage', { state: 'visible', timeout: 15000 });
  if (!RECORD) await holdDimProof(p, '#oot-media .med-preview', 'Change logo', 'TUT-LOOK');
  const other = p.locator('#oot-media .med-other');
  assert.equal(flat(await other.innerText()), 'Use a different image');
  const pvw = p.locator('#oot-media .med-preview');
  // The sheet's top (Use a different image) and the logo both in view before the line: clear of the pinned header (the
  // kit's scrollIntoViewIfNeeded did this in one frame; take-22 glide measures below the header).
  console.log('[TUT-LOOK top glide px]', await glide(p, other, { ms: RECORD ? 500 : 50 }));
  await glideStep(p, RECORD, 'TUT-LOOK', 'top');
  if (RECORD) await p.waitForTimeout(300);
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
    if (RECORD) await p.waitForTimeout(500);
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
  R.say(pat, 'changephoto');
  // Rung directly as each is named (P.show waits out any toast first, which put this ring after the line, Dec 18 take).
  // Dec 24 wording pass: each on its own words (the logo held a fixed 1.5 s before).
  await RR.along(pat, 'changephoto', [[pvw, 'Your logo'], [other, 'Use a different image']]);
  // Review r2 (Dec 18): its own line, said over the same screen; nothing on it is the band photo, so nothing is ringed.
  R.say(pat, 'samephoto');
  // Take-21 pattern: the sheet glides back to its top while this line (with nothing ringed) is said, so the X is
  // ringed and tapped with the sheet still (the tap's own scroll-into-view snapped a scrolled sheet in one frame).
  const medX = p.locator('#oot-media .med-close');
  if (RECORD) await p.waitForTimeout(300);
  await glide(p, medX, { to: 0, ms: RECORD ? 650 : 100 });
  await glideStep(p, RECORD, 'TUT-LOOK', 'back to the top');
  await P.settle(pat);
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
  await P.hold(sam, 800);   // the screen is up before its line is said
  R.say(sam, 'sam');
  await P.show(sam, sp.locator('#sc-home #oot-home-logo'), 1200);
  await P.show(sam, sp.locator('#oot-home-photo'), 1200);
  await R.until(1, 0.3);   // silence gate (Dec 14 re-take: 4.0 s before Next)
  R.say(sam, 'next');   // TUT-RECUT: every video leads to the next lesson in Help
  await P.settle(sam);
  await P.hold(sam, 1500);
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
