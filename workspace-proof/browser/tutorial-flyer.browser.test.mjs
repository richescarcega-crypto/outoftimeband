// Browser story TUT-FLY (TUT-RECUT 21, from gig-flyer and photos-images 21–23): the lesson "Make and share a gig flyer",
// on two phones, in template 2. Harbor Street Band has its five people, its logo and band photo, the profile photos,
// and a gig on Saturday Dec 19 (booked off camera).
// Re-taken for requests 150–155 (Dec 13). Pat: Calendar → Dec 19 → two ways in (the card's Make flyer, ringed; the
// gig's details) → Make flyer → "In this example" Use a photo → Choose a photo → a busy photo, swapped with Choose a
// different photo (nothing applied yet) → Fill & reposition → Use this image → Save flyer → Share (sizes and actions,
// one sweep each) → Band chat → Send. Ending: View flyer on the card; the show time moves to 9:00 PM off camera (a cut);
// Update flyer → Use the new details → Save revised flyer → Send to band chat (one tap) → View flyer shows version 2.
// Sam: Chat → Band Chat → the new flyer marked current, the old one replaced → full size with Share and Download.
//
// It also proves CONFIRM-ICON (Send flyer? shows a check, not a bin) and FLY-DIMS (the size once, after the shape).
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
//   - the photo sheet and the Share sheet are scrolled with scrollIntoView (a finger scroll);
//   - the show-time change happens off camera, in a cut, through the gig's editor (the lesson on changing a gig shows it);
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

test('TUT-FLY Make and share a gig flyer: Pat makes one from the gig with his own photo (swapping the first), saves and sends it to band chat; the gig changes, he sends a revised flyer in one tap; Sam sees the new one current, the old one replaced', { timeout: 480000 }, async () => {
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
  // Request 175 follow-up (Dec 14): the "Bandmates get this image, even if the band photo changes" line is cut (it confused people).
  // SHARE (requests 152–154; Rich's review Dec 14): Share, what it's for with the sizes in one sweep, then Band chat and Send.
  R.say(pat, 'share');
  await R.tap(pat, '#oot-flyer .fly-share', 'Share');
  await p.waitForSelector('#oot-flyer-share .fsh-chat');
  await p.waitForFunction(() => /×/.test((document.querySelector('#oot-flyer-share .fsh-dims') || {}).textContent || ''), null, { timeout: 15000 });
  assert.equal(flat(await p.innerText('#oot-flyer-share .fsh-dims')), 'Full-screen story · 9:16 · 1080×1920', 'it opens on the story: no tap needed to show it');
  await flyShot(p, '4-share');
  // Rich's flyer review (Dec 14, request 152): why we're here, not a read-out of every option. His sentence is 18
  // words, so it is two cues (the 15-word rule): what Share does, then the three sizes, each ringed.
  R.say(pat, 'sizes');
  const fmts = p.locator('#oot-flyer-share .fsh-formats .fsh-format');
  assert.deepEqual(await fmts.evaluateAll((els) => els.map((e) => e.innerText.replace(/\s+/g, ' ').trim())), ['Social post', 'Full-screen story', 'Print poster 8½ × 11']);
  await R.until(1, 0);
  R.say(pat, 'sizes2');
  await R.showEach(pat, [fmts.nth(0), fmts.nth(1), fmts.nth(2)], 700);
  const sh = (c) => p.locator('#oot-flyer-share ' + c).first();
  assert.equal(flat(await sh('.fsh-apps').innerText()), '⇧ Other apps — Messages, WhatsApp, Instagram…');
  assert.equal(flat(await sh('.fsh-print').innerText()), '🖨 Print a poster (8½ × 11)');
  const chatBtn = sh('.fsh-chat');
  await chatBtn.evaluate((e) => e.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  if (RECORD) await p.waitForTimeout(500);
  assert.equal(flat(await chatBtn.innerText()), '💬 Band chat — send to ' + BAND);
  R.say(pat, 'share2');
  await R.quick(pat, chatBtn);   // its label runs on ("Band chat — send to …"): the line names its first words
  await p.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(flat(await p.innerText('#app-confirm')), new RegExp('^Send flyer to ' + BAND + '\\? This posts the saved flyer \\(' + VENUE + '\\) to ' + BAND + '\'s band chat\\.'));
  assert.equal(await p.getAttribute('#app-confirm-icon svg path', 'd'), 'M9 16.2l-3.5-3.5L4 14.2l5 5 11-11-1.5-1.5z', 'CONFIRM-ICON: a check, not a bin');
  R.say(pat, 'share3');
  await tapToast(R, pat, '#app-confirm-ok', 'Send', 'posted', /^Flyer posted to band chat$/, Pend);
  R.seg.end(g, pat);

  // ── Off camera: the flyer closes; the Calendar day stays open. ──
  await p.click('#oot-flyer .fly-close');
  await p.waitForSelector('#oot-flyer', { state: 'hidden' }).catch(() => {});
  const cardPill = () => p.locator('#cal-drawer .cal-event-detail-card').first().locator('.r633-flyer-pill');
  const pillState = (st) => p.waitForFunction((s) => { const b = document.querySelector('#cal-drawer .r633-flyer-pill'); return b && b.getAttribute('data-flyer-state') === s; }, st, { timeout: 15000 });
  const openDay = async () => {
    await J.closeOverlays(p);
    if (!(await p.locator('#cal-drawer .cal-event-detail-card').first().isVisible().catch(() => false))) {
      await J.openTab(p, 'cal', '#sc-cal .dc');
      await p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + DAY + '$') }) }).first().click();
      await p.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
    }
  };
  await openDay();
  await pillState('view');
  // VIDEO-DRIFT (flyer take, Dec 13): the last segment's end marker is painted 0.3 s after it ends; the next segment
  // starts after it (and after the posted toast has gone), never on top of it.
  if (RECORD) await p.waitForTimeout(3500);

  // ── The ending (request 155): View flyer; the gig changes; Update flyer; a revised flyer; one tap to band chat. ──
  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);
  R.say(pat, 'end1');
  assert.equal(flat(await cardPill().innerText()), 'View flyer');
  await R.showEach(pat, [cardPill()], 1200);
  R.say(pat, 'end2');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#oot-flyer[data-view="saved"] .fly-saved-img', { state: 'visible', timeout: 10000 }); await p.waitForTimeout(400); });
  await R.tap(pat, cardPill(), 'View flyer');
  await p.waitForSelector('#oot-flyer[data-view="saved"] .fly-saved-img');
  assert.equal(await p.locator('#oot-flyer .fly-send-now').count(), 0, 'reopened: no Send offer (it follows a save only)');
  await R.settle();
  R.seg.end(g, pat);

  // ── REQUEST 237 (Rich, Dec 14): the change happens on camera, so the viewer sees why Update flyer appears: the venue
  //    moves the show, Pat edits the gig, and the app knows the saved flyer now shows the old time.
  await p.click('#oot-flyer .fly-close');
  await openDay();
  // VIDEO-DRIFT (flyer take, Dec 15): the last segment's end marker is painted after it ends; wait it out before the next starts.
  if (RECORD) await p.waitForTimeout(1500);
  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 900);
  R.say(pat, 'chg1');
  await R.until(1, 0);
  R.say(pat, 'chg2');
  const gigCard = p.locator('#cal-drawer .cal-event-detail-card').first();
  await R.quick(pat, gigCard.locator('.cal-ev-kebab'));
  await p.waitForSelector('.cal-ev-menu .cal-ev-edit-item');
  R.say(pat, 'chg2b');
  await R.quick(pat, p.locator('.cal-ev-menu .cal-ev-edit-item'));
  await p.waitForSelector('#gig-detail-modal.on #gd-settime');
  R.say(pat, 'chg3');
  const setBox = p.locator('#gd-settime');
  await setBox.scrollIntoViewIfNeeded();
  await setBox.fill('');
  await R.type(pat, setBox, '9:00 PM', 70); await setBox.blur();
  await R.quick(pat, p.locator('#gig-detail-modal #r366-gig-save'));
  await p.waitForSelector('#oot-edit-review .er-save', { timeout: 15000 });
  R.say(pat, 'chg4');
  await R.quick(pat, p.locator('#oot-edit-review .er-save'));
  await waitForToast(p, (x) => /^Saved — \d+ bandmates? told/.test(x.text), 15000);
  await openDay();
  await pillState('update');
  R.say(pat, 'end3');
  assert.equal(flat(await cardPill().innerText()), 'Update flyer');
  await R.until(1, 0);
  R.say(pat, 'end3b');
  await R.showEach(pat, [cardPill()], 1200);
  R.say(pat, 'end4');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#oot-flyer .fly-review', { state: 'visible', timeout: 10000 }); await p.waitForTimeout(400); });
  await R.quick(pat, cardPill());
  await p.waitForSelector('#oot-flyer .fly-review .fly-revise');
  assert.match(flat(await p.innerText('#oot-flyer .fly-review')), /^The gig changed — this flyer still shows the old details Show time: 8:00 PM → 9:00 PM /);
  // DEAD-AIR (flyer take 4, Dec 13): "It shows what changed. Tap Use the new details." was one line; the button was
  // ringed after it ended, then the Revised flyer banner, 6 s of silence. Now two lines, each ringing as it's said;
  // the banner stays on screen under end6.
  R.say(pat, 'end5');
  await R.showEach(pat, [p.locator('#oot-flyer .fly-review .fly-review-line').first()], 1200);   // was → now
  R.say(pat, 'end5b');
  await R.tap(pat, '#oot-flyer .fly-revise', 'Use the new details');
  await p.waitForSelector('#oot-flyer .fly-revising');
  assert.match(flat(await p.innerText('#oot-flyer .fly-revising')), /^Revised flyer Updated from the gig: show time\.$/i);
  R.say(pat, 'end6');
  // TOAST LINE + TAP (Rich's review, Dec 14: the two send lines merged into one cue, split at the 15-word rule). end8
  // is said while the revised-save toast is up: the toast is ringed as it starts, then Send to band chat for the rest of
  // the line (at least 1.7 s), and tapped as the line ends. The kit's tap would wait for the toast to fade first (take
  // 8: 6.3 s of silence); the toast isn't hidden, it simply stays up while the button below it is tapped.
  const sendNow = p.locator('#oot-flyer .fly-send-now');
  const savedToast = p.locator('#app-toast').filter({ hasText: /^Revised flyer saved — version 2 \(version 1 is kept\)$/ });
  if (RECORD) R.afterNextTap(() => savedToast.waitFor({ state: 'visible', timeout: 10000 }));
  await P.tap(pat, '#oot-flyer .fly-save', 'Save revised flyer');
  await savedToast.waitFor({ state: 'visible', timeout: 10000 });
  await sendNow.waitFor({ state: 'visible' });
  assert.match(flat(await p.innerText('#oot-flyer .fly-send-offer')), /^💬 Send to band chat Everyone gets the new one; the earlier one in chat shows as replaced\.$/);
  R.say(pat, 'end8');
  if (RECORD) { await R.spot(pat, savedToast); await p.waitForTimeout(900); await R.spot(pat, sendNow); }
  await R.sameLabel(pat, sendNow, 'Send to band chat');
  if (RECORD) { await R.until(1, 0); await p.waitForTimeout(150); }
  // One tap, no confirm (Rich, request 155): the button is the choice. The app never sends by itself (asserted above:
  // the offer waited for this tap).
  await sendNow.click();
  if (RECORD) await R.unspot(pat);
  await p.waitForSelector('#oot-flyer .fly-send-done', { timeout: 15000 });
  assert.equal(await p.locator('#app-confirm:visible').count(), 0);
  R.say(pat, 'end8b');
  await R.until(1, 0);   // DEAD-AIR (takes 5-6: 4.8, then 3.6 s): the cut as the sent state shows
  R.seg.end(g, pat);
  await p.click('#oot-flyer .fly-close');   // off camera
  await openDay();
  await pillState('view');
  if (RECORD) await p.waitForTimeout(3500);   // the posted toast has gone

  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 200);   // DEAD-AIR (takes 5-6: 4.8, then 3.6 s after end8): the day is already familiar; 0.2 s, not 1.2 s
  R.say(pat, 'end9');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#oot-flyer[data-view="saved"] .fly-saved-img', { state: 'visible', timeout: 10000 }); await p.waitForTimeout(400); });
  await R.tap(pat, cardPill(), 'View flyer');
  await p.waitForSelector('#oot-flyer[data-view="saved"] .fly-saved-img');
  assert.match(flat(await p.innerText('#oot-flyer .fly-status')), /^✓ Saved · version 2 · by Pat Rivera$/);
  await R.showEach(pat, [p.locator('#oot-flyer .fly-saved-img')], 900);
  await R.until(1, 0);   // DEAD-AIR (take 5: 4.3 s before Sam's phone): the revised flyer ringed 0.9 s, then the cut
  R.seg.end(g, pat);

  // ── Sam opens it. ──
  await J.closeOverlays(sp);   // off camera
  if (await sp.locator('#app-banner:visible').count()) await sp.click('#app-banner-close').catch(() => {});
  await artShows(sp);
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);   // the screen is up before its line is said
  // REQUEST 238 (Rich, Dec 14): Sam notices the red dot on Chat; that's how Sam finds out about the new flyer and show time.
  R.say(sam, 'sam');
  await sp.waitForSelector('#tb-chat .tact-dot', { timeout: 15000 });   // Chat has its red dot
  await R.showEach(sam, [sp.locator('#tb-chat')], 1200);
  R.say(sam, 'samb');
  await R.quick(sam, sp.locator('#tb-chat'));
  await sp.waitForSelector('#chat-threads .chat-band-row');
  await R.settle();
  R.say(sam, 'sam2');
  await R.quick(sam, sp.locator('#chat-threads .chat-band-row .chat-thread-open'));
  await sp.waitForSelector('#cmsgs img[alt="Flyer"]', { timeout: 20000 });
  const st = sp.locator('#cmsgs .chat-flyer-current').last();
  for (let k = 0; ; k++) { try { await st.scrollIntoViewIfNeeded({ timeout: 3000 }); break; } catch (e) { if (k === 4) throw e; await sp.waitForTimeout(300); } }   // the chat re-draws as it loads
  assert.match(flat(await st.innerText()), new RegExp('^Current flyer · Sat, Dec ' + DAY + ' · version 2$'));   // no settle: the tap's 2 s hold showed the chat
  const old = sp.locator('#cmsgs .chat-flyer-replaced').last();
  assert.match(flat(await old.innerText()), new RegExp('^Older flyer — replaced by version 2 \\(Sat, Dec ' + DAY + '\\) below$'));
  R.say(sam, 'sam2b');
  await R.showEach(sam, [st, old], 1300);
  await st.scrollIntoViewIfNeeded();
  await R.settle();
  R.say(sam, 'sam3');
  await R.quick(sam, sp.locator('#cmsgs img[alt="Flyer"]').last());
  await sp.waitForFunction(() => /SHARE\s+DOWNLOAD|Share\s+Download/i.test(document.body.innerText), null, { timeout: 10000 });
  assert.match(flat(await sp.innerText('body')), new RegExp('📢 Updated flyer \\(version 2\\) · ' + VENUE + ' — ' + LONG + ' · Show 9:00 PM This replaces the earlier flyer\\. SHARE DOWNLOAD'));
  await R.settle();
  await R.closing(sam, 'next');
  R.seg.end(g, sam);
  R.allQuotedChecked();

  // What it left behind: the gig's current flyer, version 2 (the new show time), on Pat's photo; version 1 kept.
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const fl = Object.values(await listDocs(testEnv, `bands/${B}/flyers`));
  const cur = fl.filter((x) => !x.archivedAt), olds = fl.filter((x) => x.archivedAt);
  assert.deepEqual(cur.map((x) => [x.version, x.design, x.text && x.text.date, x.text && x.text.time, x.text && x.text.venue]), [[2, 'band-photo', LONG, 'Show 9:00 PM', VENUE]]);
  assert.deepEqual(olds.map((x) => [x.version, x.text && x.text.time]), [[1, 'Show 8:00 PM']], 'version 1 kept');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  const closedAt = Date.now();
  await Promise.all([pat.ctx.close(), sam.ctx.close()]);   // together: a phone closed second would keep filming while the first one saves
  checkRoll(pat, vp, closedAt); checkRoll(sam, vs, closedAt);
  if (RECORD) keepTake(L, { pat: vp, sam: vs }, R);
  if (RECORD) console.log('[TUT-FLY cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs, R.zooms)));
});
