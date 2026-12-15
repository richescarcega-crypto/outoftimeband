// Browser story TUT-FLY (TUT-RECUT 21, from gig-flyer and photos-images 21–23): the lesson "Make and share a gig flyer",
// on two phones, in template 2. Harbor Street Band has its five people, its logo and band photo, the profile photos,
// and a gig on Saturday Dec 19 (booked off camera).
// Trimmed for request 269 (Dec 15, the bandleader's outline). Pat: Calendar → Dec 19 → the card's Make flyer (ringed)
// → the gig's details → Make flyer → Use a photo → Choose a photo → a busy photo, swapped with Choose a different photo
// → Fill & reposition → Use this image → Save flyer. Sharing is described, not tapped (Share and Send to band chat are
// ringed); one line on Update flyer when the gig changes; then the next lesson. Sam's phone is in the band, off camera.
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/flyer/ and tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation links are handed between phones by the test, off camera; Ed, Jo and Dana join on phones that are
//     closed straight after (harborStreet); the art and profile photos go to the app's pickers with setInputFiles;
//   - the gig is added off camera through Calendar (the lesson "Book a gig" shows that);
//   - the flyer's photos: Choose a photo and Choose a different photo are tapped on camera, and Playwright hands the file
//     to the chooser each opens (fileChooser.setFiles; a person picks it from their phone). The two photos are tutorial
//     art Rich supplied (fixtures/media/flyer-stage-crowd-busy.jpg, flyer-waterfront-mic.jpg);
//   - the photo sheet is scrolled with scrollIntoView (a finger scroll);
//   - the phones' clock is set to Thursday Dec 10, 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, harborStreet, clockScript, CLOCK, BAND } from './tutorial-kit.mjs';
import { editFromCard } from './journeys.mjs';

// FLYSHOTS=<dir> (plain runs only): dark and light screenshots of the flyer screens, for the text-size before/after.
// SHORTCUT a customer can't take: the theme is flipped with page.evaluate (body.light) for the light picture.
const FLYSHOTS = process.env.FLYSHOTS;
async function flyShot(pg, name) {
  if (!FLYSHOTS || RECORD) return;
  const fs = await import('node:fs'); fs.mkdirSync(FLYSHOTS, { recursive: true });
  const was = await pg.evaluate(() => document.body.classList.contains('light'));
  for (const light of [false, true]) {
    await pg.evaluate((l) => document.body.classList.toggle('light', l), light);
    await pg.waitForTimeout(250);
    await pg.screenshot({ path: path.join(FLYSHOTS, name + (light ? '-light' : '-dark') + '.png') });
  }
  await pg.evaluate((l) => document.body.classList.toggle('light', l), was);
}
import { rollCamera, checkRoll, keepTake } from './tutorial-roll.mjs';
import { tapToast } from './tutorial-calfind.mjs';
import { artShows, FIX, paced } from './tutorial-paced.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('flyer', { v2: true });
const GIG = 'Pier Street Social', VENUE = 'Pier Street Hall', DAY = 19;
const LONG = 'Saturday, December 19';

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

test('TUT-FLY Make and share a gig flyer: Pat makes one from the gig with a photo (swapping the first), saves it; sharing and Update flyer are described', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R);
  // A short settle where a segment ends (silence gate 3.5 s): the line, then 0.8 s on screen instead of 2 s, before the
  // next phone's or scene's 1.2 s opening hold (as in tutorial-settleup).
  const Pend = Object.assign({}, P, { settle: async (s) => { await R.until(1, 0); if (RECORD) await s.page.waitForTimeout(800); } });
  const pat = await J.phone('TUTFLY-pat', [], L.INIT, L.VCTX);
  await rollCamera(pat);   // its clock starts at its first frame (tutorial-roll.mjs)
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTFLY-sam', [], L.INIT, L.VCTX);
  await rollCamera(sam);   // its clock starts at its first frame (tutorial-roll.mjs)
  const sp = sam.page;
  await harborStreet(J, pat, sam, { init: clockScript(CLOCK) });
  await J.addGig(p, { months: 0, day: DAY, name: GIG, venue: VENUE, settime: '8:00 PM' });
  await J.closeOverlays(p);
  await J.openTab(sp, 'home', '#home-menu-btn');
  await artShows(sp);
  await J.openTab(p, 'home', '#home-menu-btn');
  await artShows(p);   // rule 10: every lesson starts on Home, with the band's logo and photo
  if (RECORD) await p.waitForTimeout(6500);   // the "saved" toasts have gone

  // ── Pat makes the flyer. ──
  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);   // the screen is up before its line is said
  R.say(pat, 'hook');
  await R.until(1, 0.3);
  R.say(pat, 'hook2');   // both routes to the gig, each ringed as it's named; Calendar is the one tapped
  assert.match(flat(await p.locator('#oot-twin .oot-pill-gig').innerText()), /next gig/i, 'Home has the Next gig shortcut it names');
  if (RECORD) { await R.spot(pat, p.locator('#oot-twin .oot-pill-gig')); await p.waitForTimeout(1500); await R.unspot(pat); }
  await R.quick(pat, p.locator('#tb-cal'));   // rule 18: the button the opening line names
  await p.waitForSelector('#sc-cal.on .dc');
  await R.settle();
  R.say(pat, 'date');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' }); await p.waitForTimeout(600); });
  await R.quick(pat, p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + DAY + '$') }) }).first());
  const card = p.locator('#cal-drawer .cal-event-detail-card').first();
  await card.waitFor({ state: 'visible' });
  // Rich's flyer review (Dec 14): no "Either way" line; the Next gig shortcut still leads to this gig.
  const nextGig = p.locator('#cal-next-gig-widget');
  assert.equal(flat(await nextGig.innerText()), 'Next gig Dec ' + DAY, 'the shortcut is honest: this gig is the next gig');
  // TWO WAYS IN (request 150): the card's own Make flyer, ringed (not tapped); then the gig's details, where it's tapped.
  const pill = card.locator('.r633-flyer-pill');
  await p.waitForFunction(() => (document.querySelector('#cal-drawer .r633-flyer-pill') || {}).getAttribute && document.querySelector('#cal-drawer .r633-flyer-pill').getAttribute('data-flyer-state') === 'make', null, { timeout: 15000 });
  assert.equal(flat(await pill.innerText()), 'Make flyer');
  R.say(pat, 'ways');
  await R.showEach(pat, [pill], 1500);
  R.say(pat, 'ways2');
  const make = p.locator('#gig-detail-modal.on #r366-gig-flyer');
  if (RECORD) R.afterNextTap(async () => { await make.waitFor({ state: 'visible', timeout: 10000 }); await p.waitForTimeout(400); });
  await R.quick(pat, card.locator('.cal-event-title'));
  await make.waitFor({ state: 'visible', timeout: 10000 });
  R.say(pat, 'details');   // "This page has all the gig's details. Tap Make flyer." (Rich's review, Dec 14: one line)
  if (RECORD) { await R.spot(pat, p.locator('#gig-detail-modal.on #gd-body')); await p.waitForTimeout(1000); await R.unspot(pat); }
  await R.tap(pat, make, 'Make flyer', 0.85, make.locator('b'));
  await p.waitForSelector('#oot-flyer .fly-canvas');
  await R.settle();
  R.say(pat, 'start');
  await flyShot(p, '1-start');
  assert.match(flat(await p.innerText('#oot-flyer')), new RegExp('^Flyer ' + GIG + ' · Sat, Dec ' + DAY + ' Not saved yet Use a design Made from the gig Use a photo Your photo \\+ the details Use a finished poster Kept exactly as it is'));
  await R.show(pat, p.locator('#oot-flyer .fly-canvas'));
  await R.settle();
  // "In this example" (request 150): only the button tapped is ringed; the other choices aren't walked through.
  R.say(pat, 'photo');
  const usePhoto = p.locator('#oot-flyer .fly-start[data-start="photo"]');
  if (RECORD) R.afterNextTap(async () => { await p.locator('#oot-flyer-import[data-kind="photo"] .pc-rows').waitFor({ state: 'visible', timeout: 10000 }); await p.waitForTimeout(400); });
  await R.tap(pat, usePhoto, 'Use a photo', 0.95, usePhoto.locator('b'));
  await p.waitForSelector('#oot-flyer-import[data-kind="photo"]');
  R.say(pat, 'pick');
  const choose = p.locator('#oot-flyer-import .pc-pick-choose');
  // The phone's own picker can't be filmed: Playwright takes the file chooser the tap opens (SHORTCUT: fileChooser.setFiles).
  let chooser = p.waitForEvent('filechooser');
  await R.tap(pat, choose, 'Choose a photo', 0.95, choose.locator('.med-pick-t'));
  R.say(pat, 'fit');
  await (await chooser).setFiles(path.join(FIX, 'flyer-stage-crowd-busy.jpg'));
  const stage = p.locator('#oot-flyer-import .fim-stage');
  await stage.waitFor({ state: 'visible' });
  await p.locator('#oot-flyer-import .fim-canvas').scrollIntoViewIfNeeded();   // SHORTCUT (a finger scroll): the preview in view
  await R.showEach(pat, [p.locator('#oot-flyer-import .fim-canvas')]);   // the first photo, held (request 151: the swap must read)
  R.say(pat, 'rej');
  if (RECORD) await p.waitForTimeout(600);
  await R.settle();
  // SWAP (request 151): the sheet's own pick row now reads Choose a different photo; nothing was applied or saved yet.
  const again = p.locator('#oot-flyer-import .pc-pick-choose');
  assert.equal(flat(await again.locator('.med-pick-t').innerText()), '🖼️ Choose a different photo');
  await again.scrollIntoViewIfNeeded();   // SHORTCUT (a finger scroll)
  R.say(pat, 'swap');
  chooser = p.waitForEvent('filechooser');
  await R.tap(pat, again, 'Choose a different photo', 0.95, again.locator('.med-pick-t'));
  await (await chooser).setFiles(path.join(FIX, 'flyer-waterfront-mic.jpg'));
  await p.waitForFunction(() => /1024×1536/.test((document.querySelector('#oot-flyer-import .fim-orient') || {}).textContent || ''), null, { timeout: 15000 });
  await flyShot(p, '2-photo');
  await p.locator('#oot-flyer-import .fim-fitseg').scrollIntoViewIfNeeded();   // SHORTCUT (a finger scroll)
  await R.settle();
  R.say(pat, 'fit1');
  const fill = p.locator('#oot-flyer-import .fim-fit[data-v="fill"]');
  await R.tap(pat, fill, 'Fill & reposition');
  assert.equal(await p.getAttribute('#oot-flyer-import .fim-canvas', 'data-fit'), 'fill');   // (the tap's own 2 s hold shows it; no second settle: take 8 had 3.5 s here)
  R.say(pat, 'use');
  // TOAST LINE: "Photo added to this flyer — Save flyer to keep it" is said while it is up.
  await tapToast(R, pat, '#oot-flyer-import .fim-use', 'Use this image', 'fit2', /^Photo added to this flyer/, P);
  await p.waitForSelector('#oot-flyer-import', { state: 'detached' });
  assert.equal(await p.locator('#oot-flyer .fly-canvas').getAttribute('data-design'), 'band-photo');
  R.say(pat, 'save');
  await R.showEach(pat, [p.locator('#oot-flyer .fly-canvas')]);   // before Save: what it saves
  await tapToast(R, pat, '#oot-flyer .fly-save', 'Save flyer', 'saved', /^Flyer saved$/);
  await p.waitForSelector('#oot-flyer[data-view="saved"] .fly-share');
  await flyShot(p, '3-saved');
  assert.match(flat(await p.innerText('#oot-flyer')), /✓ Saved · by Pat Rivera 💬 Send to band chat Posts it to Harbor Street Band's chat for everyone\. This is the image bandmates get\./);
  // TRIM (request 269, Dec 15, the bandleader's outline): sharing is talked about, not shown. Share and Send to band
  // chat are ringed, not tapped; one line says the app asks for an updated flyer when the gig changes (the button
  // becomes Update flyer: proven in tutorial-flyer's older takes and flyer-state tests). Then the next lesson.
  const shareBtn = p.locator('#oot-flyer .fly-share');
  assert.match(flat(await shareBtn.innerText()), /Share/);
  R.say(pat, 'share');
  await R.showEach(pat, [shareBtn], 1500);
  const sendNow = p.locator('#oot-flyer .fly-send-now');
  assert.match(flat(await sendNow.innerText()), /^💬 Send to band chat/);
  R.say(pat, 'share2');
  await R.showEach(pat, [sendNow], 1500);
  R.say(pat, 'update');
  await R.until(1, 0);
  await R.closing(pat, 'next', p.locator('#oot-flyer .fly-saved-img, #oot-flyer .fly-canvas'));
  R.seg.end(g, pat);
  R.allQuotedChecked();

  // What it left behind: the gig's flyer, version 1, on Pat's photo (nothing posted to chat: sharing was only described).
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const fl = Object.values(await listDocs(testEnv, `bands/${B}/flyers`));
  assert.deepEqual(fl.map((x) => [x.version, x.design, x.text && x.text.date, x.text && x.text.time, x.text && x.text.venue, !!x.archivedAt]), [[1, 'band-photo', LONG, 'Show 8:00 PM', VENUE, false]]);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null;
  const closedAt = Date.now();
  await Promise.all([pat.ctx.close(), sam.ctx.close()]);   // together: a phone closed second would keep filming while the first one saves
  checkRoll(pat, vp, closedAt);   // Sam's phone is off camera (request 269): its recording isn't used, so it isn't checked
  if (RECORD) keepTake(L, { pat: vp }, R);
  if (RECORD) console.log('[TUT-FLY cut]', JSON.stringify(cut2(L, { pat: vp }, R.cues, R.segs, R.zooms)));
});
