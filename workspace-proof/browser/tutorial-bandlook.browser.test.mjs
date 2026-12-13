// Browser story TUT-LOOK (Dec 12): the lesson "Make it your band: logo and band photo", on two phones, in template 2,
// paced by tutorial-paced.mjs. Harbor Street Band has its five people and already shows its logo (full size) and band
// photo (filling the frame), set off camera; the lesson changes both the way a bandleader would. It ends "Next: Roles:
// admins, guests, and removing someone." (TUT-RECUT lesson 5).
// Pat: Home ⋮ → Change logo (the current logo, ready to reframe) → Use a different image → an iPhone HEIC photo is
// turned away with the app's own how-to → the PNG logo (what works best, said as it's picked) → Circle → How it looks in the app → drag Size on Home → Save. Home ⋮ → Change band
// photo → the photo → Show the whole photo → Save. Sam: his Home shows it.
//
// It also proves what the app accepts and says: a HEIC file gets "This photo is in HEIC format, which the app can't read
// yet." with how to convert it; the logo is saved as Circle at the size dragged; the photo is saved whole.
// What the app does not say (CHECKLIST BAND-IMG-SIZE): how many pixels a picture needs, or that one is too small.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation links are handed between phones by the test, off camera; Ed, Jo and Dana join on phones that are
//     closed straight after;
//   - each picture is handed to the picker with setInputFiles (a person picks it from Files or Gallery): the bandleader's
//     Harbor Street Band art and a HEIC test fixture;
//   - the band's first logo and photo are set off camera the same way (tutorial-paced.mjs);
//   - Size on Home is dragged with the mouse (a finger on a phone);
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples, badges in the cut (toasts are never hidden: the kit waits for them to fade).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, harborStreet, clockScript, CLOCK } from './tutorial-kit.mjs';
import { bandArt, artShows, paced, HARBOR_ART, FIX } from './tutorial-paced.mjs';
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

test('TUT-LOOK Make it your band: Pat changes the logo (HEIC turned away, Circle, size) and the band photo (whole); Sam\'s Home shows it', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R);
  const init = clockScript(CLOCK);
  const pat = await J.phone('TUTLK-pat', [], L.INIT, L.VCTX);
  pat.t0 = Date.now();
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTLK-sam', [], L.INIT, L.VCTX);
  sam.t0 = Date.now();
  const sp = sam.page;
  await harborStreet(J, pat, sam, { init });
  await bandArt(J, p, Object.assign({}, HARBOR_ART, { size: '1', fit: 'fill' }));   // the look before the lesson
  await J.openTab(sp, 'home', '#home-menu-btn');
  await artShows(sp);
  await J.openTab(p, 'home', '#home-menu-btn');
  if (RECORD) await p.waitForTimeout(6500);   // the "saved" toasts have gone

  // ── The logo. ──
  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);   // the screen is up before its line is said
  R.say(pat, 'hook');   // rules 10, 16, 18: the logo and photo named and ringed, then the three dots, ringed before the tap
  await R.showEach(pat, [p.locator('#oot-band-logo'), p.locator('#oot-home-photo')]);
  await P.settle(pat);
  R.say(pat, 'dots');   // Home ⋮ is a long menu: the line names only the tap, and the next line names the row tapped (TUTORIAL-STYLE)
  await P.quick(pat, p.locator('#home-menu-btn'));
  R.say(pat, 'menu');
  await P.tap(pat, '#home-menu-popup .hm-change-logo', 'Change logo', '#home-menu-popup .hm-change-logo .songs-sheet-btn-label');
  await p.waitForSelector('#oot-media[data-slot="logo"]');
  // The editor's image row, left to right, each ringed as it's named (Rich, Dec 13); then the tap.
  R.say(pat, 'other');
  await R.sameLabel(pat, '#oot-media .med-other', 'Use a different image');
  await P.show(pat, p.locator('#oot-media .med-other'));
  R.say(pat, 'library');
  await R.sameLabel(pat, '#oot-media .med-logo-library', 'Choose from band logos');
  await P.show(pat, p.locator('#oot-media .med-logo-library'));
  R.say(pat, 'othertap');
  await P.tap(pat, '#oot-media .med-other', 'Use a different image');
  const choose = p.locator('#oot-media label.pc-pick-choose');
  assert.match(flat(await choose.innerText()), /^🖼️ Choose a photo/);
  R.say(pat, 'heic');
  await P.show(pat, choose, 900);
  await p.setInputFiles('#oot-media .med-file', path.join(FIX, 'phone-photo.heic'));   // SHORTCUT: setInputFiles
  await p.waitForSelector('#oot-media .med-error', { state: 'visible' });
  assert.equal(flat(await p.innerText('#oot-media .med-error')), 'This photo is in HEIC format, which the app can\'t read yet.');
  assert.match(flat(await p.innerText('#oot-media .med-help-format')), /^On iPhone, open the photo, tap Share → Save to Files/);
  // Dec 13 silence gate: the help is read out while it's ringed, not held in silence (4.9 s).
  R.say(pat, 'heichelp');
  await P.show(pat, p.locator('#oot-media .med-help-format'), 2500);
  await P.settle(pat);
  R.say(pat, 'best');
  await P.show(pat, choose, 900);
  await p.setInputFiles('#oot-media .med-file', HARBOR_ART.logo);   // SHORTCUT: setInputFiles
  await p.waitForSelector('#oot-media .med-save', { state: 'visible' });
  await p.waitForFunction(() => /^Save$/.test((document.querySelector('#oot-media .med-save') || {}).textContent || ''));
  await P.settle(pat);
  // The shape row, left to right: Original shape, then Circle (the one tapped).
  assert.deepEqual(await p.$$eval('#oot-media .med-shape', (bs) => bs.filter((b) => b.offsetParent).map((b) => b.dataset.v)), ['original', 'circle'], 'the shape row is these two, both named');
  R.say(pat, 'shape');
  await R.sameLabel(pat, '#oot-media .med-shape[data-v="original"]', 'Original shape');
  await P.show(pat, p.locator('#oot-media .med-shape[data-v="original"]'));
  R.say(pat, 'circle');
  await P.tap(pat, '#oot-media .med-shape[data-v="circle"]', 'Circle');
  assert.equal(await p.getAttribute('#oot-media .med-shape[data-v="circle"]', 'aria-pressed'), 'true');
  R.say(pat, 'preview');
  await P.show(pat, p.locator('#oot-media .med-sizes'));
  await P.settle(pat);
  R.say(pat, 'size');
  const slider = p.locator('#oot-media .med-place-size');
  await slider.scrollIntoViewIfNeeded();
  await P.show(pat, slider, 900);
  const b = await slider.boundingBox(), at = (v) => b.x + 8 + (b.width - 16) * (v - 0.4) / 1.2;
  await p.mouse.move(at(Number(await slider.inputValue())), b.y + b.height / 2);
  await p.mouse.down();
  await p.mouse.move(at(0.7), b.y + b.height / 2, { steps: RECORD ? 20 : 4 });
  await p.mouse.up();
  const size = Number(await slider.inputValue());
  assert.ok(size > 0.6 && size < 0.8, 'dragged to about 0.7: ' + size);
  await P.settle(pat);
  R.say(pat, 'save');   // Rich: before Save, ring what the preview shows and hold it
  await held(R, pat, '#oot-media .med-sizes');
  // The "Band logo saved" toast is said while it's up and ringed (TOAST-HELD), then the logo itself.
  await toastTap(R, P, pat, '#oot-media .med-save', 'Save', 'logosaved', /^Band logo saved$/);
  await p.waitForSelector('#oot-media', { state: 'detached' });
  R.say(pat, 'logohome');
  await P.show(pat, p.locator('#oot-band-logo'));
  await P.settle(pat);

  // ── The band photo. ──
  R.say(pat, 'photodots');
  await P.quick(pat, p.locator('#home-menu-btn'));
  R.say(pat, 'photo');
  await P.tap(pat, '#home-menu-popup .hm-change-photo', 'Change band photo', '#home-menu-popup .hm-change-photo .songs-sheet-btn-label');
  await p.waitForSelector('#oot-media[data-slot="home"]');
  R.say(pat, 'sharp');
  await P.show(pat, p.locator('#oot-media label.pc-pick-choose'), 900);
  await p.setInputFiles('#oot-media .med-file', HARBOR_ART.photo);   // SHORTCUT: setInputFiles
  await p.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await P.settle(pat);
  // The fit row, left to right: Fill the frame (ringed while named), then Show the whole photo (tapped).
  R.say(pat, 'whole');
  await R.sameLabel(pat, '#oot-media .med-fit[data-v="fill"]', 'Fill the frame');
  if (RECORD) { await R.spot(pat, p.locator('#oot-media .med-fit[data-v="fill"]')); await R.hold(pat, 2200); await R.unspot(pat); }
  await P.tap(pat, '#oot-media .med-fit[data-v="fit"]', 'Show the whole photo');
  R.say(pat, 'photosave');
  await held(R, pat, '#oot-media .med-stage');
  await toastTap(R, P, pat, '#oot-media .med-save', 'Save', 'photosaved', /^Band photo saved/);
  await p.waitForSelector('#oot-media', { state: 'detached' });
  R.say(pat, 'photohome');
  await P.show(pat, p.locator('#oot-home-photo'));
  await P.settle(pat);
  R.seg.end(g, pat);

  // ── Sam's Home. ──
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  await sp.waitForSelector('#oot-home-photo[data-fit="whole"]', { timeout: 20000 });
  if (RECORD) await sp.waitForTimeout(1000);
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);   // the screen is up before its line is said
  R.say(sam, 'sam');
  await P.show(sam, sp.locator('#sc-home #oot-home-logo'), 1200);
  await P.show(sam, sp.locator('#oot-home-photo'), 1200);
  await P.settle(sam);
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
