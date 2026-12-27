// Browser story TUT-FLY (TUT-RECUT 21, from gig-flyer and photos-images 21–23): the lesson "Make and share a gig flyer",
// on two phones, in template 2. It starts from the lesson band (lesson-band.mjs): Harbor Street Band with its history,
// and Pier Street Social on Saturday Dec 19 at Pier Street Hall, Harbor City, with no flyer yet.
// Trimmed for request 269 (Dec 15, the bandleader's outline). Pat: Calendar → Dec 19 → the card's Make flyer (ringed)
// → the gig's details → Make flyer → Use a photo → Choose a photo → a busy photo, swapped with Choose a different photo
// → Fill & reposition → Zoom → Use this image → Save flyer → Share → Band chat → Send (FLYER-ONE-SHARE, Dec 26); one line on
// Update flyer when the gig changes. Sam: Chat → Band Chat → the flyer, marked Current flyer; then the next lesson.
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/flyer/ and tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - SEEDED DATA: the bands' history (songs, gigs, setlists, pay, chat, contacts) is written straight to the emulator
//     database with admin access (lesson-band.mjs seedHistory); join stamps and colours rewritten (joinOrder);
//   - the invitation links are handed between phones by the test, off camera; Eli, Jo, Dana and Maya join on phones
//     that are closed straight after; the art and profile photos go to the app's pickers with setInputFiles;
//   - the flyer's photos: Choose a photo and Choose a different photo are tapped on camera, and Playwright hands the file
//     to the chooser each opens (fileChooser.setFiles; a person picks it from their phone). The two photos are tutorial
//     art Rich supplied (fixtures/media/flyer-stage-crowd-busy.jpg; flyer-harbor-stage-pat.jpg, a crop of the band's stage photo, overview/art/harbor-street-stage.jpg);
//   - the photo sheet is scrolled with scrollIntoView or scrollTop (a finger scroll);
//   - the phones' clock is set to Thursday Dec 10, 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast, gigMenu } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, BAND, trimNextTap } from './tutorial-kit.mjs';
import { lessonBand, PIER, CITY } from './lesson-band.mjs';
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
import { glide } from './tutorial-holddim.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('flyer', { v2: true });
// Review r1-D: the kit's toastsGone treats a fixed toast (offsetParent null) as gone, so it never waits; this waits for
// the app's toast to fade for real (display none or opacity 0). Recording only.
// Review r2-D: scroll the photo sheet to its end (a finger scroll; scrollTop on the sheet's own scroller), and check
// that an element lies wholly above the sticky Discard / Use this image bar (and inside the screen).
const sheetToEnd = async (pg) => {
  if (RECORD) { await glide(pg, pg.locator('#oot-flyer-import .fim-foot'), { to: 1e6, ms: 800 }); await pg.waitForTimeout(200); return; }
  await pg.locator('#oot-flyer-import .fim-foot').evaluate((f) => {
    for (let e = f.parentElement; e; e = e.parentElement) { const o = getComputedStyle(e).overflowY; if ((o === 'auto' || o === 'scroll') && e.scrollHeight > e.clientHeight) { e.scrollTop = e.scrollHeight; return; } }
  });
  await pg.waitForTimeout(RECORD ? 500 : 100);
};
const clearOfFoot = async (pg, sel) => {
  const [b, f] = await Promise.all([pg.locator(sel).boundingBox(), pg.locator('#oot-flyer-import .fim-foot').boundingBox()]);
  assert.ok(b && f && b.y >= 0 && b.y + b.height <= f.y + 1, sel + ' is above the sticky bar: ' + JSON.stringify({ b, f }));
};
// Flyer take-41 review: instant scrolls (scrollIntoView / scrollTop) jumped the photo sheet 140-300 px in a frame between
// lines. While recording, the sheet glides there instead (eased, as a thumb would); plain runs keep the instant scroll.
const centerIn = async (pg, loc) => {
  if (!RECORD) return loc.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  const by = await loc.evaluate((e) => { let sc = e.parentElement; for (; sc && sc !== document.body; sc = sc.parentElement) { const o = getComputedStyle(sc).overflowY; if ((o === 'auto' || o === 'scroll') && sc.scrollHeight > sc.clientHeight + 1) break; }
    if (!sc || sc === document.body) return 0; const v = sc.getBoundingClientRect(), r = e.getBoundingClientRect();
    return Math.round((r.top + r.height / 2) - (v.top + v.height / 2)); });
  if (Math.abs(by) > 2) await glide(pg, loc, { by, ms: 700 });
};
const toastFaded = (pg) => (RECORD ? pg.waitForFunction(() => { const t = document.getElementById('app-toast'); return !t || t.style.display === 'none' || getComputedStyle(t).opacity === '0'; }, null, { timeout: 12000 }).catch(() => {}) : Promise.resolve());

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

test('TUT-FLY Make and share a gig flyer: Pat makes one from the gig with a photo (swapping the first), saves it and sends it to band chat; Sam sees it there', { timeout: 480000 }, async () => {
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
  // Request 480 (F6): Change or cancel a gig comes before this lesson in Help, so the gig's latest change is its load-in
  // moving from 6:00 to 5:30 PM, as there: booked at 6:00, then moved off camera through Send a gig change, and Sam
  // says Got it, as in that lesson.
  const { bands } = await lessonBand(J, testEnv, { pat, sam }, { gigs: { pier: { loadin: PIER.bookedLoadin } } });
  await J.openGig(p, { months: 0, day: PIER.day });
  await gigMenu(p, 'Send a gig change');
  await p.fill('#oot-gc .gc-f[data-k="loadin"]', '5:30');
  await p.locator('#oot-gc .gc-f[data-k="loadin"]').blur();
  await p.click('#oot-gc .gc-save');
  await waitForToast(p, (t) => /^Change saved — notice sent to 4/.test(t.text));
  await J.closeOverlays(p);
  await J.openTab(sp, 'home', '#home-menu-btn');
  await sp.locator('#oot-home-notices').click({ timeout: 20000 });
  await sp.click('#oot-notice-sheet .ns-open');
  await sp.click('#oot-gc-box .gc-ack');
  await waitForToast(sp, (t) => /^Acknowledged/.test(t.text));
  await J.closeOverlays(sp);
  // TRUTH: no flyer yet for the gig, and the gig is in Harbor City (content audit: "Port Fiction" on the old flyer).
  assert.equal(Object.keys(await listDocs(testEnv, `bands/${bands.harbor}/flyers`)).length, 0);
  assert.equal(PIER.city, CITY);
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
  if (RECORD) { await R.spot(pat, p.locator('#oot-twin .oot-pill-gig')); await R.until(0.5, 0); await R.unspot(pat); }   // review r7: Calendar's ring waits for its words
  await R.quick(pat, p.locator('#tb-cal'));   // rule 18: the button the opening line names
  await p.waitForSelector('#sc-cal.on .dc');
  // Review r9: no separate hold here; the Calendar settles under the end of the opening line and the date's ring (which
  // starts a beat before its short line). Holding as well left 3.9 s of still Calendar.
  await R.until(1, 0.3);   // review r5: the date's ring starts with its own line, not in the gap before it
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
  // MIG3-FLYER-FLAKE (Dec 27): the button reads "Flyer" until the app knows whether one is saved; nothing is said or
  // tapped on it before then.
  await p.waitForFunction(() => { const b = document.querySelector('#gig-detail-modal.on #r366-gig-flyer'); return b && b.getAttribute('data-flyer-state') === 'make'; }, null, { timeout: 15000 });
  R.say(pat, 'details');   // "This page has all the gig's details. Tap Make flyer." (Rich's review, Dec 14: one line)
  // Review r9: Make flyer is ringed from the line's start (the page is the whole screen), so its press lands on "Tap it".
  // Request 480 (S9, 0:26): the editor's blank first frames are cut; the film picks up on the drawn flyer.
  { const hold = { g }; trimNextTap(R, pat, hold, async () => { await p.waitForSelector('#oot-flyer .fly-piece[data-piece="details"]', { state: 'visible', timeout: 15000 }); await p.waitForFunction(() => [...document.querySelectorAll('#oot-flyer img')].every((i) => i.complete), null, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(400); });
    await R.tap(pat, make, 'Make flyer', 0.85, make.locator('b'));
    g = hold.g; }
  await p.waitForSelector('#oot-flyer .fly-canvas');
  await R.settle();
  R.say(pat, 'start');
  await flyShot(p, '1-start');
  // FLYER-B: the poster first; Size ▾ · Undo · ⋮ · × on it; Photo · status · Save at the foot.
  assert.equal(flat(await p.innerText('#oot-flyer .fly-edit-status')), 'Not saved yet');
  assert.equal(flat(await p.innerText('#oot-flyer .fly-size')), 'Story');
  // Review r3 (Dec 23): each named piece is ringed as it's said: the band's name, then the details block.
  // Review r6: each ring starts on its own words ("the band's name" a third in, "then the date…" halfway).
  if (RECORD) {
    // Review r11: each ring moves at the measured pause after its words, not a guessed fraction of the line.
    await R.untilPause(0, 0.32); await R.spot(pat, p.locator('#oot-flyer .fly-piece[data-piece="name"]'));
    await R.untilPause(1, 0.55); await R.spot(pat, p.locator('#oot-flyer .fly-piece[data-piece="details"]'));
    await R.until(1, 0.3); await R.unspot(pat);
  }
  await R.settle();
  // "In this example" (request 150): only the button tapped is ringed; the other choices aren't walked through.
  R.say(pat, 'photo');
  const usePhoto = p.locator('#oot-flyer .fly-photo');
  if (RECORD) { await R.spot(pat, p.locator('#oot-flyer .fly-canvas')); await p.waitForTimeout(1500); await R.unspot(pat); }   // review r4: "the band photo", ringed
  if (RECORD) R.afterNextTap(async () => { await p.locator('#oot-flyer-import[data-kind="photo"] .pc-rows').waitFor({ state: 'visible', timeout: 10000 }); await p.waitForTimeout(400); });
  await R.tap(pat, usePhoto, null, 0.95);   // FLYER-B: an icon button (aria-label Change photo); the line calls it the photo button
  await p.waitForSelector('#oot-flyer-import[data-kind="photo"]');
  await R.settle();
  // HARD RULE 1 (request 477): nothing is said over the open menu; the tap's own 2 s hold shows it, then the item is tapped.
  await R.until(1, 0.4);
  // Request 480 (T8): Choose a photo is tapped first; the tip is said once, over the note the tap shows ('fit').
  const choose = p.locator('#oot-flyer-import .pc-pick-choose');
  // The phone's own picker can't be filmed: Playwright takes the file chooser the tap opens (SHORTCUT: fileChooser.setFiles).
  assert.match(flat(await choose.innerText()), /Tap Files, then ☰ at the top left, then Gallery/);
  R.say(pat, 'pick2');
  let chooser = p.waitForEvent('filechooser');
  // Review r12: the hint hides itself 5 s after the tap, so its line starts as soon as it shows (no 2 s hold first).
  R.afterNextTap(() => p.locator('#oot-flyer-import .pc-hint').first().waitFor({ state: 'visible', timeout: 5000 }));
  await R.tap(pat, choose, 'Choose a photo', 0.95, choose.locator('.med-pick-t'));
  const firstPick = await chooser;   // SHORTCUT: the file is handed over after the hint is explained (a person picks it in Gallery)
  const hint = p.locator('#oot-flyer-import .pc-hint').first();
  await hint.waitFor({ state: 'visible', timeout: 5000 });
  assert.match(flat(await hint.innerText()), /Files → ☰ → Gallery/);
  await R.until(1, 0);   // the tap line's clip ends first (no two voices), still well inside the hint's 5 s
  R.say(pat, 'fit');   // review r5: the yellow note the tap shows is said and ringed
  if (RECORD) { await R.spot(pat, hint); await R.until(1, 0); assert.ok(await hint.isVisible(), 'HINT-HELD: the hint is still up when its line ends'); await R.unspot(pat); }
  R.say(pat, 'picked');
  await firstPick.setFiles(path.join(FIX, 'flyer-stage-crowd-busy.jpg'));
  const stage = p.locator('#oot-flyer-import .fim-stage');
  await stage.waitFor({ state: 'visible' });
  // SHORTCUT (a finger scroll): the preview in the middle of the sheet, so its ring clears the sticky Discard / Use this
  // image buttons (review r1-D: the ring ran through them).
  await centerIn(p, p.locator('#oot-flyer-import .fim-canvas'));
  if (RECORD) { await R.spot(pat, p.locator('#oot-flyer-import .fim-canvas')); }   // review r6: "it shows here", ringed
  await R.until(1, 0.8);   // the photo-library line ends, then the first photo is held (request 151: the swap must read)
  R.say(pat, 'rej');
  await R.show(pat, p.locator('#oot-flyer-import .fim-canvas'));   // review r3: ringed while it's called too busy
  await R.settle();
  // SWAP (request 151): the sheet's own pick row now reads Choose a different photo; nothing was applied or saved yet.
  const again = p.locator('#oot-flyer-import .pc-pick-choose');
  assert.equal(flat(await again.locator('.med-pick-t').innerText()), '🖼️ Choose a different photo');
  if (RECORD) await glide(p, again, { margin: 24, ms: 600 }); else await again.scrollIntoViewIfNeeded();   // SHORTCUT (a finger scroll)
  R.say(pat, 'swap');
  chooser = p.waitForEvent('filechooser');
  await R.tap(pat, again, 'Choose a different photo', 0.95, again.locator('.med-pick-t'));
  await (await chooser).setFiles(path.join(FIX, 'flyer-harbor-stage-pat.jpg'));   // a closer crop of the band's own stage photo (Dec 24)
  await p.waitForFunction(() => /1024×1536/.test((document.querySelector('#oot-flyer-import .fim-orient') || {}).textContent || ''), null, { timeout: 15000 });
  await flyShot(p, '2-photo');
  // Review r1-D: picking the closer photo is said, with the new photo ringed.
  await centerIn(p, p.locator('#oot-flyer-import .fim-canvas'));   // SHORTCUT (a finger scroll)
  R.say(pat, 'calm');
  await R.show(pat, p.locator('#oot-flyer-import .fim-canvas'));
  await R.settle();
  // Review r2-D: the sticky Discard / Use this image bar lay over the helper text under the fitting buttons, and at
  // "use Zoom" over the Zoom slider and its label. The sheet is scrolled to its end (SHORTCUT: a finger scroll), where
  // the bar sits below the last line, so the buttons, the helper text and then the slider are all clear of it.
  await sheetToEnd(p);
  await clearOfFoot(p, '#oot-flyer-import .fim-hint');
  R.say(pat, 'fit0');   // review r3: both buttons of the row are named, each ringed as it's said
  if (RECORD) { await R.spot(pat, p.locator('#oot-flyer-import .fim-fit[data-v="fit"]')); await R.untilPause(0, 0.55); await R.spot(pat, p.locator('#oot-flyer-import .fim-fit[data-v="fill"]')); await R.until(1, 0.2); await R.unspot(pat); }   // review r11: rings move at the pause
  R.say(pat, 'fit1');
  const fill = p.locator('#oot-flyer-import .fim-fit[data-v="fill"]');
  await R.tap(pat, fill, 'Fill & reposition');
  assert.equal(await p.getAttribute('#oot-flyer-import .fim-canvas', 'data-fit'), 'fill');
  const zoom = p.locator('#oot-flyer-import .fim-zoom-wrap');
  await zoom.waitFor({ state: 'visible', timeout: 10000 });
  // Review r6: the size row is named, each ringed in turn (SHORTCUT: a finger scroll brings it into view).
  const fmts = p.locator('#oot-flyer-import .fim-format');
  assert.deepEqual(await fmts.locator('.fly-flabel').evaluateAll((e) => e.map((x) => x.firstChild.textContent)), ['Social post', 'Full-screen story', 'Print poster']);
  await centerIn(p, fmts.first());
  if (RECORD) await p.waitForTimeout(300);
  // Request 480 (T8): the size isn't listed; the one it's set to is named and ringed (the flyer started as a Story).
  assert.equal(await fmts.nth(1).getAttribute('aria-pressed'), 'true', 'Full-screen story is the size chosen');
  R.say(pat, 'sizes');
  if (RECORD) { await R.spot(pat, fmts.nth(1)); await R.until(1, 0.2); await R.unspot(pat); }
  const fc = p.locator('#oot-flyer-import .fim-canvas');
  await centerIn(p, fc);   // SHORTCUT (a finger scroll), before the line: the picture clear of the sticky bar
  if (RECORD) await p.waitForTimeout(400);
  R.say(pat, 'zoom');   // review r3/r6: the picture ringed and really dragged (a mouse drag stands in for a finger), then Zoom ringed
  const pix = () => fc.evaluate((c) => c.toDataURL());   // SHORTCUT (a check only): the canvas's pixels; an element screenshot flashed the frame
  const before = await pix();
  { const b = await fc.boundingBox(); const x = b.x + b.width / 2, y = b.y + b.height / 2;
    // Review r11: a finger going down clears any ring (the tap mark's rule), so the picture is ringed once it's down.
    await p.mouse.move(x, y); await p.mouse.down(); if (RECORD) await R.spot(pat, fc);
    await p.mouse.move(x - b.width * 0.3, y, { steps: RECORD ? 16 : 4 }); await p.mouse.up(); }
  assert.notEqual(await pix(), before, 'the drag moved the picture');
  await R.untilPause(0, 0.5);   // review r13: the scroll happens in the pause after "frame it," so Zoom is ringed as it's said; "or use Zoom": the slider is brought up (SHORTCUT: a finger scroll) and ringed on its words
  await R.unspot(pat);   // review r12: the picture's ring was left behind where the picture had been
  await sheetToEnd(p); await clearOfFoot(p, '#oot-flyer-import .fim-zoom-wrap');
  await flyShot(p, '2b-zoom');
  { const [lb, sl] = await Promise.all([zoom.boundingBox(), p.locator('#oot-flyer-import .fim-zoom').boundingBox()]);
    assert.ok(sl.width >= lb.width * 0.7, 'the Zoom slider fills its row: ' + sl.width + ' of ' + lb.width); }
  await R.show(pat, zoom);
  R.say(pat, 'use');   // review r6: both buttons of the foot named: Discard ringed, then Use this image tapped
  if (RECORD) { await R.spot(pat, p.locator('#oot-flyer-import .fim-foot button').first()); await R.until(1, 0.2); await R.unspot(pat); }
  R.say(pat, 'use2');   // review r9: its own short line, so the press lands on its words
  // TOAST LINE: "Photo added to this flyer — Save flyer to keep it" is said while it is up.
  // Review r11: the note is ringed, then Save as "Save to keep it" names it (the note stays up through the line).
  { const t = p.locator('#app-toast').filter({ hasText: /^Photo added to this flyer/ });
    R.afterNextTap(() => t.waitFor({ state: 'visible', timeout: 10000 }));
    await P.tap(pat, '#oot-flyer-import .fim-use', 'Use this image');
    await t.waitFor({ state: 'visible', timeout: 10000 });
    R.say(pat, 'fit2');
    if (RECORD) {
      await R.spot(pat, t); await R.untilPause(0, 0.6);
      await R.spot(pat, p.locator('#oot-flyer .fly-save')); await R.until(1, 0); await p.waitForTimeout(300);
      assert.ok(await t.isVisible(), 'TOAST-HELD: the note is still up 0.3 s after "fit2" ends');
      await R.unspot(pat); await P.settle(pat);
    } }
  await p.waitForSelector('#oot-flyer-import', { state: 'detached' });
  assert.equal(await p.locator('#oot-flyer .fly-canvas').getAttribute('data-design'), 'band-photo');
  // Review r1-D: the toast lay over the flyer's show time and venue as the viewer was told to check the look. The look
  // is its own line, once the toast has faded.
  await toastFaded(p);
  R.say(pat, 'look');   // review r6: the words themselves ringed (the whole canvas ring sat off screen)
  await R.showEach(pat, [p.locator('#oot-flyer .fly-piece[data-piece="name"]'), p.locator('#oot-flyer .fly-piece[data-piece="details"]')], 650);   // review r7: both inside the voice
  // FLYER-B (review r3): the logo is really tapped and dragged on camera, then the A− A+ bar is ringed as it's named.
  assert.match(flat(await p.innerText('#oot-flyer .fly-hint')), /Tap a piece to move it · pinch to resize/);
  const logoPiece = p.locator('#oot-flyer .fly-piece[data-piece="logo"]');
  const logo0 = JSON.parse(await p.getAttribute('#oot-flyer .fly-canvas', 'data-pieces')).logo;
  R.say(pat, 'move');
  await R.quick(pat, logoPiece);
  await p.waitForSelector('#oot-flyer .fly-pbar');
  await R.until(1, 0.2);
  // Review r4: the drag happens inside its own line, up and to the right, clear of the words (it was dragged down onto
  // the band name); the "was here" outline it leaves is named.
  R.say(pat, 'move2');
  if (RECORD) { await R.spot(pat, logoPiece); await p.waitForTimeout(500); await R.unspot(pat); }   // the line starts with the drag, not mid-drag
  { const b = await logoPiece.boundingBox(), cv = await p.locator('#oot-flyer .fly-canvas').boundingBox();
    const x = b.x + b.width / 2, y = b.y + b.height / 2;
    // Review r6: up the middle, where heads are in a band photo; the app's note then offers Fix it (next line). The
    // outline is ringed while it's named.
    // Dec 24: onto Pat's face in the closer photo (zoomed as framed above, his face sits left of centre, under a third of
    // the way down), where the warning is true.
    const tx = cv.x + cv.width * 0.37, ty = cv.y + cv.height * 0.30;
    await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(tx, ty, { steps: RECORD ? 12 : 5 });
    // Review r8: the outline exists only while the finger is down; a slow drag used up the line and the ring flashed.
    // Now the drag is brisk and the outline is ringed, finger still down, through "An outline shows where it was".
    if (RECORD) { await R.spot(pat, p.locator('#oot-flyer .fly-ghost').first()); const t0 = Date.now(); await R.until(1, 0.2); const left = 1400 - (Date.now() - t0); if (left > 0) await p.waitForTimeout(left); await R.unspot(pat); }
    await p.mouse.up(); }
  await p.waitForFunction((w) => JSON.stringify(JSON.parse(document.querySelector('#oot-flyer .fly-canvas').getAttribute('data-pieces')).logo) !== JSON.stringify(w), logo0);
  { const P1 = JSON.parse(await p.getAttribute('#oot-flyer .fly-canvas', 'data-pieces')), o = (a, b) => !(a[0] + a[2] <= b[0] || b[0] + b[2] <= a[0] || a[1] + a[3] <= b[1] || b[1] + b[3] <= a[1]);
    for (const k of ['name', 'details']) assert.ok(!o(P1.logo, P1[k]), 'the moved logo is clear of the ' + k); }
  // Review r13: the drag drops the logo on Pat's face; the warning shows ~0.4 s later and is said at once.
  // Review r6: the "logo may cover someone" note is said while up, both its buttons named, and Fix it tapped: the app
  // moves the logo to the quietest free corner at the page's margin.
  const face = p.locator('#oot-flyer .fly-face');
  await face.waitFor({ state: 'visible', timeout: 5000 });
  assert.match(flat(await face.innerText()), /The logo may cover someone/);
  await R.until(1, 0.1);   // move2's last words, then the warning's line
  R.say(pat, 'face');
  if (RECORD) { await R.spot(pat, face.locator('.fly-face-t')); await R.until(0.55, 0); await R.spot(pat, face.locator('.fly-face-fix')); await R.until(0.78, 0); await R.spot(pat, face.locator('.fly-face-keep')); await R.until(1, 0.2); await R.unspot(pat); }
  R.say(pat, 'face2');   // review r7: its own short line, so the tap lands on the words
  // TOAST LINE: "Logo moved to the corner — Undo puts it back" is said while it is up.
  // Review r10: the note's Undo half is said too, with Undo (top bar) ringed as it's named.
  { const t = p.locator('#app-toast').filter({ hasText: /^Logo moved to the corner/ });
    R.afterNextTap(() => t.waitFor({ state: 'visible', timeout: 10000 }));
    await P.tap(pat, face.locator('.fly-face-fix'), 'Fix it');
    await t.waitFor({ state: 'visible', timeout: 10000 });
    R.say(pat, 'fixed');
    // Flyer take-41 review: the note sits over the top bar, so Undo was ringed under it, out of sight. The note is ringed
    // for its line; once it has gone, Undo gets a line of its own.
    if (RECORD) {
      await R.spot(pat, t); await R.until(1, 0); await p.waitForTimeout(300);
      assert.ok(await t.isVisible(), 'TOAST-HELD: the note is still up 0.3 s after "fixed" ends');
      await R.unspot(pat);
    }
    await t.waitFor({ state: 'hidden', timeout: 15000 });
    R.say(pat, 'undo');
    await P.show(pat, p.locator('#oot-flyer .fly-undo'));
    await P.settle(pat); }
  await face.waitFor({ state: 'hidden', timeout: 5000 });
  { const P2 = JSON.parse(await p.getAttribute('#oot-flyer .fly-canvas', 'data-pieces')), W = await p.$eval('#oot-flyer .fly-canvas', (c) => c.width);
    assert.ok(P2.logo[0] < W * 0.12 || P2.logo[0] + P2.logo[2] > W * 0.88, 'Fix it put the logo in a corner: ' + P2.logo); }

  await R.until(1, 0.3);
  // Review r5: one phrase per line, so each ring starts with its own words (a line starts with its first ring).
  assert.deepEqual(await p.$$eval('#oot-flyer .fly-pbar .fly-pa', (b) => b.map((x) => x.textContent)), ['A−', 'A+', 'Reset']);
  R.say(pat, 'size');   // "Pinch to resize it.": the logo, ringed
  if (RECORD) { await R.spot(pat, logoPiece); await R.until(1, 0.2); await R.unspot(pat); }
  R.say(pat, 'size2');   // "Or tap A minus or A plus. Here, A plus.": each ringed on its words, then A+ tapped
  // Review r12: A− is ringed as "A minus" starts, A+ at the pause before "or A plus".
  if (RECORD) { await R.until(0.13, 0); await R.spot(pat, p.locator('#oot-flyer .fly-pa-smaller')); await R.untilPause(0, 0.42); await R.spot(pat, p.locator('#oot-flyer .fly-pa-bigger')); await R.until(1, 0.2); await R.unspot(pat); }
  R.say(pat, 'size2b');   // review r9: its own short line, so the press lands on "A plus"
  await R.quick(pat, p.locator('#oot-flyer .fly-pa-bigger'));
  await p.waitForTimeout(RECORD ? 0 : 900);   // the note's own check runs 350 ms after a change (filming: the toast's hold already covers it; review r8 dead air)
  assert.ok(!(await p.locator('#oot-flyer .fly-face').isVisible()), 'no "logo may cover someone" note is left up unexplained');
  R.say(pat, 'size3');   // "Reset puts it back.": Reset ringed
  if (RECORD) { await R.spot(pat, p.locator('#oot-flyer .fly-pa-reset')); await R.until(1, 0.2); await R.unspot(pat); }
  R.say(pat, 'save');
  // TOAST LINE (review r3): "Flyer saved" is said while it's up, with the flyer page it opens onto.
  await tapToast(R, pat, '#oot-flyer .fly-save', 'Save', 'saved', /^Flyer saved$/, P);
  await p.waitForSelector('#oot-flyer[data-view="saved"] .fly-share');
  await flyShot(p, '3-saved');
  // FLYER-ONE-SHARE (Dec 26): one way to send it, the header's Share; the notice says so and no second Send button is shown.
  assert.match(flat(await p.innerText('#oot-flyer')), /✓ Saved · by Pat Rivera Tap Share to send it to the band chat or other apps\. This is the image bandmates get\./);
  assert.equal(await p.locator('#oot-flyer .fly-send-now, #oot-flyer .fly-send-offer').count(), 0, 'no Send to band chat button beside Share');
  // Review r1-D: the "Flyer saved" toast covered the date line; the status is said once it has faded (it comes after
  // the save's write, so it is waited for first).
  await toastFaded(p);
  R.say(pat, 'status');
  if (RECORD) { await R.spot(pat, p.locator('#oot-flyer .fly-status')); await R.untilPause(1, 0.55); await R.spot(pat, p.locator('#oot-flyer .fly-saved-img')); await R.until(1, 0.3); await R.unspot(pat); }   // review r11: "by Pat Rivera" ringed to its end
  // Share → Band chat → Send, and the flyer is followed to Sam's phone (review r1-D: the title promises sharing,
  // CLAUDE.md: finish at what bandmates see). The Share sheet's Band chat asks first (Send flyer to …?).
  const shareBtn = p.locator('#oot-flyer .fly-share');
  assert.match(flat(await shareBtn.innerText()), /Share/);
  R.say(pat, 'send');
  await R.tap(pat, shareBtn, 'Share', 0.3);
  const chatBtn = p.locator('#oot-flyer-share .fsh-chat');
  await chatBtn.waitFor({ state: 'visible', timeout: 10000 });
  assert.equal(flat(await chatBtn.innerText()), 'Band chat Everyone in Harbor Street Band sees it');
  // Take-2 TS-QUIET (4.9 s, then 3.7 s): the settles after Share and Band chat held a still screen on top of the taps'
  // own holds. The next line starts as the sheet (then the question) is up, and names it (FLYER-SHARE-SHEET-REFILM).
  R.say(pat, 'send2');
  await R.tap(pat, chatBtn, null);   // the tap lands on "tap Band chat", the line's end
  await p.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(flat(await p.innerText('#app-confirm')), /^Send flyer to Harbor Street Band\? This posts the saved flyer/);
  R.say(pat, 'send3');
  await tapToast(R, pat, '#app-confirm-ok', 'Send', 'sent', /^Flyer posted to band chat$/, P);
  if (!RECORD) await Pend.settle(pat);   // review r9: the toast line's own hold is enough
  R.seg.end(g, pat);

  // ── Sam: the flyer in Band Chat. ──
  await sp.waitForFunction(() => { const t = document.getElementById('app-toast'); return !t || t.style.display === 'none' || getComputedStyle(t).opacity === '0'; }, null, { timeout: 20000 });
  if (await sp.locator('#app-banner:visible').count()) await sp.click('#app-banner-close').catch(() => {});
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);   // the kit needs ~1.2 s on the new phone before its first line (VIDEO-DRIFT)
  R.say(sam, 'sam1');
  await P.quick(sam, sp.locator('#tb-chat'));
  const bandRow = sp.locator('#chat-threads .chat-band-row');
  await bandRow.waitFor({ state: 'visible', timeout: 15000 });
  R.say(sam, 'sam2');
  await P.quick(sam, bandRow.locator('.chat-thread-open'));
  await sp.waitForSelector('#cmsgs img[alt="Flyer"]', { timeout: 20000 });
  const cur = sp.locator('#cmsgs', { hasText: 'Current flyer' }).getByText(/^Current flyer/).last();
  await cur.waitFor({ state: 'visible', timeout: 15000 });
  const msg = sp.locator('#cmsgs [id^="msg-"]', { has: sp.locator('img[alt="Flyer"]') }).last();
  R.say(sam, 'sam3');
  await R.showEach(sam, [(await msg.count()) ? msg : sp.locator('#cmsgs img[alt="Flyer"]').last(), cur], 1800);   // review r3: the pill in its own line
  await R.closing(sam, 'next', null);   // review r5: nothing named, nothing ringed
  R.seg.end(g, sam);
  R.allQuotedChecked();

  // What it left behind: the gig's flyer, version 1, on Pat's photo, posted to band chat.
  const B = bands.harbor;
  const fl = Object.values(await listDocs(testEnv, `bands/${B}/flyers`));
  assert.deepEqual(fl.map((x) => [x.version, x.design, x.text && x.text.date, x.text && x.text.time, x.text && x.text.venue, !!x.archivedAt]), [[1, 'band-photo', LONG, 'Show 8:00 PM', VENUE, false]]);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  const closedAt = Date.now();
  await Promise.all([pat.ctx.close(), sam.ctx.close()]);   // together: a phone closed second would keep filming while the first one saves
  checkRoll(pat, vp, closedAt, { marked: true }); checkRoll(sam, vs, closedAt, { marked: true });   // the drift markers decide (an idle phone can lose its tail)
  if (RECORD) keepTake(L, { pat: vp, sam: vs }, R);
  if (RECORD) console.log('[TUT-FLY cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs, R.zooms)));
});
