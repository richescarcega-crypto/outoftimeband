// Browser story TUT-P (TUT-PHOTOS): the lesson "Adding photos and images", on Pat's phone. Every place a musician adds
// or changes a picture: Home ⋮ → Change logo (Choose a photo: Files → ☰ → Gallery or Dropbox, Circle, Save);
// Home ⋮ → Change band photo (Show the whole photo, Save; Reframe this photo and Choose from band images to undo);
// Mates ⋮ → My portrait (Save); Calendar → the gig → Make flyer → Use a photo → Use this image. The closing card says who
// can do each, and that song art and Chat pictures aren't uploaded by hand (song art comes from the song's recording;
// Chat shows the flyers a band shares). Each quoted label is checked against the screen as it is tapped.
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/photos-images/ and tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build stand in for staging; the phone is emulated (412×770, 2×);
//   - each picture is handed to the picker with setInputFiles (a person picks it from the gallery or Files): the
//     fictional Harbor Street Band art (docs/.../tutorials/overview/art) and test fixtures (a fictional portrait, a venue photo);
//   - off camera, through the app's own screens: Pat's account and band, and the gig (the lesson "Book or change a gig"
//     shows that); if the gig's date falls in next month, Calendar's month is changed with a drag (a swipe on a phone);
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - Size on Home for the logo is set by the test (a person drags the slider);
//   - footage only: tap rings, the gold outline and the name label (tutorial-kit.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, FOOTAGE, cut, flat, setInstruments } from './tutorial-kit.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('photos-images');
const BAND = 'Harbor Street Band';
const ART = path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'tutorials', 'overview', 'art');
const FIX = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'media');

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

test('TUT-P Adding photos and images: Pat changes the band logo and band photo from Home ⋮, sets a portrait from Mates ⋮ and puts a photo on a gig flyer', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L);
  const d = new Date(Date.now() + 9 * 864e5), now = new Date();
  const months = (d.getFullYear() - now.getFullYear()) * 12 + d.getMonth() - now.getMonth(), day = d.getDate();
  // Off camera: Pat's band and the gig, through the app's own screens.
  const pat = await J.phone('TUTP-pat', [], RECORD ? FOOTAGE : null, L.VCTX);
  pat.t0 = Date.now();   // its recording starts with its page
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  await J.addGig(p, { months, day, name: 'Pier Street Social', venue: 'Pier Street Hall', settime: '8:00 PM' });
  await setInstruments(J, p, ['Pat Rivera']);   // off camera: Mates ⋮ → Edit name & instrument
  await J.openTab(p, 'home', '#home-menu-btn');
  if (RECORD) await p.waitForTimeout(6500);   // the welcome toast from starting the band has finished
  // A new band: the empty logo and photo panels say what to add (the lesson goes through Home ⋮, as later changes do).
  assert.equal(flat(await p.innerText('#oot-home-logo .oot-logo-add')), '+ Add your logo');
  assert.match(flat(await p.innerText('#oot-home-photo .oot-home-photo-add')), /^📷 Add a band photo/);

  // ── Band logo: Home ⋮ → Change logo. ──
  const g = R.seg.start(pat, 'pat');
  R.say(pat, 'logo');
  await R.quick(pat, p.locator('#home-menu-btn'));
  await p.waitForSelector('#home-menu-popup .hm-change-logo', { state: 'visible' });
  await R.settle();
  R.say(pat, 'logo2');
  await R.tap(pat, '#home-menu-popup .hm-change-logo', 'Change logo', 0.9, '#home-menu-popup .hm-change-logo .songs-sheet-btn-label');
  await p.waitForSelector('#oot-media[data-slot="logo"]');
  await R.settle();
  R.say(pat, 'pick');
  assert.equal(flat(await p.innerText('#oot-media .med-pick .med-pick-t')), '🖼️ Choose a photo');
  assert.equal(flat(await p.innerText('#oot-media .pc-pick-camera .med-pick-t')), '📷 Take a new photo');
  assert.ok(L.LINE.pick.text.includes('Choose a photo') && L.LINE.pick.text.includes('Gallery') && L.LINE.pick.text.includes('Dropbox'), 'the line names the picker as it reads');
  await R.show(pat, p.locator('#oot-media .med-pick-row'), 0.9);
  await p.setInputFiles('#oot-media .med-file', path.join(ART, 'harbor-street-logo.png'));   // SHORTCUT: setInputFiles
  await p.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await R.settle();
  R.say(pat, 'frame');
  await R.show(pat, p.locator('#oot-media .med-preview'), 0.35);
  await R.tap(pat, '#oot-media .med-shape[data-v="circle"]', 'Circle', 0.65);
  await p.locator('#oot-media .med-place-size').fill('0.7');   // SHORTCUT: the test sets Size on Home (a person drags it) so the whole badge fits Home
  await R.settle();
  R.say(pat, 'frame2');
  await R.tap(pat, '#oot-media .med-save', 'Save', 0.95);
  await waitForToast(p, (t) => t.text === 'Band logo saved');
  await p.waitForSelector('#oot-band-logo');
  assert.equal(await p.locator('#oot-home-logo .oot-logo-btn').count(), 0, 'nothing drawn over the saved logo');
  await R.settle();

  // ── Band photo: Home ⋮ → Change band photo. ──
  R.say(pat, 'photo');
  await R.quick(pat, p.locator('#home-menu-btn'));
  await p.waitForSelector('#home-menu-popup .hm-change-photo', { state: 'visible' });
  await R.settle();
  R.say(pat, 'photo2');
  await R.tap(pat, '#home-menu-popup .hm-change-photo', 'Change band photo', 0.9, '#home-menu-popup .hm-change-photo .songs-sheet-btn-label');
  await p.waitForSelector('#oot-media[data-slot="home"]');
  await R.settle();
  R.say(pat, 'whole');
  await p.setInputFiles('#oot-media .med-file', path.join(ART, 'harbor-street-stage.jpg'));   // SHORTCUT: setInputFiles
  await p.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await R.tap(pat, '#oot-media .med-fit[data-v="fit"]', 'Show the whole photo', 0.55);
  await R.settle();
  R.say(pat, 'whole2');
  await R.tap(pat, '#oot-media .med-save', 'Save', 0.8);
  await waitForToast(p, (t) => t.text.startsWith('Band photo saved'));
  await p.waitForSelector('#oot-home-photo img.oot-home-photo-img');
  assert.equal(await p.locator('#oot-home-photo button').count(), 0, 'nothing drawn over the saved photo');
  await R.settle();
  R.say(pat, 'undo');
  await R.quick(pat, p.locator('#home-menu-btn'));
  await p.waitForSelector('#home-menu-popup .hm-change-photo', { state: 'visible' });
  await R.settle();
  R.say(pat, 'undo2');
  await R.quick(pat, p.locator('#home-menu-popup .hm-change-photo'));
  await p.waitForSelector('#oot-media[data-slot="home"] .med-current');
  assert.equal(flat(await p.innerText('#oot-media .med-reframe')), 'Reframe this photo');
  assert.equal(flat(await p.innerText('#oot-media .med-library')), 'Choose from band images');
  await R.settle();
  R.say(pat, 'undo3');
  await R.show(pat, p.locator('#oot-media .med-current .fly-row'), 0.9);
  await R.settle();
  R.say(pat, 'undo4');
  await R.quick(pat, p.locator('#oot-media .med-close'));
  await R.settle();

  // ── My profile photo: Mates ⋮ → My profile photo. ──
  R.say(pat, 'portrait');
  await R.quick(pat, p.locator('#tb-band'));
  await p.waitForSelector('#band-roster-menu-btn', { state: 'visible' });
  await R.settle();
  R.say(pat, 'portrait2');
  await R.quick(pat, p.locator('#band-roster-menu-btn'));
  const mine = p.locator('#band-roster-action-sheet .songs-sheet-btn', { hasText: 'My profile photo' });
  await mine.waitFor({ state: 'visible', timeout: 10000 });
  await R.settle();
  R.say(pat, 'portrait3');
  await R.tap(pat, mine, 'My profile photo', 0.9, mine.locator('.songs-sheet-btn-label'));
  await p.waitForSelector('#oot-media[data-slot="portrait"]');
  await R.settle();
  R.say(pat, 'face');
  await p.setInputFiles('#oot-media .med-file', path.join(FIX, 'portrait-avery.jpg'));   // SHORTCUT: setInputFiles
  await p.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await R.show(pat, p.locator('#oot-media .med-portrait-sizes'), 0.45);
  await R.tap(pat, '#oot-media .med-save', 'Save', 0.75);
  await p.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });
  await R.settle();

  // ── A photo on a gig flyer: Calendar → the gig → Make flyer → Use a photo. ──
  R.say(pat, 'flyer');
  await R.quick(pat, p.locator('#tb-cal'));
  await p.waitForSelector('#sc-cal .dc');
  await J.toMonth(p, months);
  await R.settle();
  R.say(pat, 'flyer2');
  await R.quick(pat, p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + day + '$') }) }).first());
  await p.locator('#cal-drawer .cal-event-detail-card .r633-flyer-pill').first().waitFor({ state: 'visible', timeout: 10000 });
  await R.settle();
  R.say(pat, 'flyer3');
  await R.tap(pat, p.locator('#cal-drawer .cal-event-detail-card .r633-flyer-pill').first(), 'Make flyer', 0.55);
  await p.waitForSelector('#oot-flyer .fly-canvas');
  const usePhoto = p.locator('#oot-flyer .fly-start[data-start="photo"]');
  await R.settle();
  R.say(pat, 'flyer4');
  await R.tap(pat, usePhoto, 'Use a photo', 0.95, usePhoto.locator('b'));
  await p.waitForSelector('#oot-flyer-import[data-kind="photo"]');
  await R.settle();
  R.say(pat, 'fit');
  await p.setInputFiles('#oot-flyer-import .fim-file', path.join(FIX, 'venue-harbor-lights.png'));   // SHORTCUT: setInputFiles
  await p.waitForSelector('#oot-flyer-import .fim-stage', { state: 'visible' });
  await R.show(pat, p.locator('#oot-flyer-import .fim-fitseg'), 0.6);
  await R.tap(pat, '#oot-flyer-import .fim-use', 'Use this image', 0.85);
  await p.waitForSelector('#oot-flyer-import', { state: 'detached' });
  await R.settle();
  R.say(pat, 'fit2');
  await R.show(pat, p.locator('#oot-flyer .fly-canvas'), 0.98);
  await R.settle();
  // The closing tip, over Home with the band's new logo and photo.
  R.say(pat, 'who0');
  await R.quick(pat, p.locator('#oot-flyer .fly-close').first());
  const discard = p.locator('#app-confirm-ok', { hasText: /discard changes/i });
  await discard.waitFor({ state: 'visible', timeout: 10000 });
  await R.settle();
  R.say(pat, 'who0b');
  await R.tap(pat, discard, 'Discard changes');
  await p.waitForSelector('#oot-flyer', { state: 'detached' });
  await R.settle();
  R.say(pat, 'who0c');
  await R.quick(pat, p.locator('#tb-home'));
  await p.waitForSelector('#oot-home-photo img.oot-home-photo-img');
  await R.closing(pat, 'who', p.locator('#sc-home .hero'));
  R.seg.end(g, pat);
  R.allQuotedChecked();

  // What it left behind: the band's logo and Home photo, and Pat's portrait (the flyer isn't saved in this lesson).
  const br = (await listDocs(testEnv, `bands/${B}/branding`)).current || {};
  assert.ok(br.logo && br.logo.assetId && br.homePhoto && br.homePhoto.assetId && br.homePhoto.fit, 'logo and whole band photo saved');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  const vp = RECORD ? await p.video().path() : null;
  await pat.ctx.close();
  if (RECORD) cut(L, { pat: vp }, R.cues, R.segs);
});
