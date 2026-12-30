// Browser story TUT-CHG (TUT-RECUT 19, from book-gig 5–15): the lesson "Change or cancel a gig", on two phones, in
// template 2. It starts from the lesson band (lesson-band.mjs): Harbor Street Band with its history, and Pier Street
// Social on Saturday Dec 19 as it was booked (load-in 6:00 PM; the lesson "Book a gig" shows the booking), with its
// Pier Street Set. Pat is also an Admin in The Low Tide Trio.
// Pat: Calendar → the date (Next gig ringed) → the gig card ⋮ (seen, not read out: MENU-RULE) → Send a gig change… → load-in 6:00 → 5:30 PM → Save and notify 4. Sam: Home →
// NEEDS MY ATTENTION → Open the gig in Harbor Street Band → Got it. Pat: the gig shows Acknowledged (1) · Sam Okafor, and
// the three still waiting; then the ⋮ again → Cancel gig, its sheet read, closed with the X (the gig is kept).
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/change-gig/ and tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - SEEDED DATA: the bands' history (songs, gigs, Pier Street Social booked at 6:00 PM with its booking contact,
//     setlists, pay, chat, contacts) is written straight to the emulator database with admin access (lesson-band.mjs
//     seedHistory); join stamps and colours rewritten (joinOrder);
//   - the invitation links are handed between phones by the test, off camera; Eli, Jo, Dana and Maya join on phones
//     that are closed straight after; the art and profile photos go to the app's pickers with setInputFiles;
//   - the phones' clock is set to Thursday Dec 10, 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - phone alerts go through the test's alert sender (push-sender.mjs: the real worker code, OneSignal stood in, every
//     bandmate's phone with alerts on), pointed at by an injected window.OOT_BAND_PUSH as a live build sets it, so the
//     toast and the status list read as they do for a band with alerts (re-filmed Dec 17: the emulator's "phone alerts
//     aren't set up in this version" is never on a band's phone);
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut
//     (the "Change saved" toast is shown and quoted: with the alert sender it reads as on a band's phone).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, returnedMenu, cleanScreen, trimNextTap, clearTapRing, imagesReady } from './tutorial-kit.mjs';
import { lessonBand, CLOCK, PIER, BANDS } from './lesson-band.mjs';
const BAND = BANDS.harbor.name;
import { rollCamera, checkRoll, keepTake } from './tutorial-roll.mjs';
import { calendarKey, bothWays, tapToast, gigDetails } from './tutorial-calfind.mjs';
import { glide, glideStep, holdDim, inView } from './tutorial-holddim.mjs';
import { saveToast, toastTap } from './tutorial-recut.mjs';
import { artShows, paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';
import { startPushSender } from './push-sender.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser, sender;
const J = journeys(() => server);
const L = lesson('change-gig', { v2: true });
const GIG = PIER.name, DAY = PIER.day;

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => {
  if (sender) await sender.close?.();   // a failed take must still end (an open sender kept node --test alive, holding the film lock)
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

// MENU-FLASH (take-41 frame review): Gig details showed bright between the ⋮ menu and the sheet its option opens, on
// every phone (the menu closed a task before the option ran). The app now opens the sheet and closes the menu in one
// task; this checks it: when the menu leaves the page, the sheet is already there.
async function watchHandoff(p) {
  await p.evaluate(() => {
    const m = document.getElementById('detail-action-backdrop');
    window.__handoff = null;
    if (!m) return;
    const mo = new MutationObserver(() => { if (!m.isConnected) { window.__handoff = { sheetUp: !!document.getElementById('oot-gc') }; mo.disconnect(); } });
    mo.observe(document.body, { childList: true, subtree: true });
  });
}
async function handedOff(p, label) {
  await p.waitForFunction(() => window.__handoff, null, { timeout: 10000 });
  assert.deepEqual(await p.evaluate(() => window.__handoff), { sheetUp: true }, `MENU-FLASH: ${label} is up the moment the menu goes (no page in between)`);
}

test('TUT-CHG Change or cancel a gig: Pat sends a load-in change, Sam taps Got it, Pat sees who has it; Cancel gig is in the gig\'s menu', { timeout: 420000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const clockOff = Date.parse(CLOCK) - Date.now();   // the sender keeps the phones' clock, so the change isn't "old" to it
  sender = await startPushSender({ origin: server.origin, now: () => Date.now() + clockOff });
  const pat = await J.phone('TUTCHG-pat', [], L.INIT, L.VCTX);
  await pat.ctx.addInitScript((url) => { window.OOT_BAND_PUSH = { url }; }, sender.url);   // shortcut (named above)
  await rollCamera(pat);   // its clock starts at its first frame (tutorial-roll.mjs)
  const p = pat.page;
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  const sam = await J.phone('TUTCHG-sam', [], L.INIT, L.VCTX);
  await rollCamera(sam);   // its clock starts at its first frame (tutorial-roll.mjs)
  const sp = sam.page;
  // Off camera: the lesson band, Pier Street Social as booked (6:00 PM): this lesson moves it to 5:30, as every later
  // lesson has it. Every detail the lines name is filled (address, sound check, the booking contact, notes).
  const { bands } = await lessonBand(J, testEnv, { pat, sam }, { gigs: { pier: { loadin: PIER.bookedLoadin } } });
  await J.openTab(sp, 'home', '#home-menu-btn');
  await artShows(sp);
  await J.openTab(p, 'home', '#home-menu-btn');
  await artShows(p);   // rule 10: every lesson starts on Home, with the band's logo and photo
  const dateCell = () => p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + DAY + '$') }) }).first();
  if (RECORD) await p.waitForTimeout(6500);   // the "saved" toasts have gone

  // ── Pat sends a change. ──
  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);   // the screen is up before its line is said
  R.say(pat, 'hook');
  await R.settle();
  // Language review (Dec 23): the opener says what the lesson does; the tab tap has its own line, ending on its label.
  R.say(pat, 'cal');
  { const h = { g }; trimNextTap(R, pat, h, async () => { await p.waitForSelector('#sc-cal.on .dc'); await imagesReady(p); await p.waitForTimeout(150); });
    await R.tap(pat, p.locator('#tb-cal'), 'Calendar'); g = h.g; }
  await p.waitForSelector('#sc-cal.on .dc');
  // Take-5 review: the line's quiet tail, the settle and a fixed 900 ms left Calendar still for 4 s; now the words'
  // end and a short look (the kit still holds every new screen 1.9 s after its tap).
  await R.untilWords();
  if (RECORD) await p.waitForTimeout(500);
  // BOTH-WAYS (Rich via the coordinator, Dec 13; replaces CG-CUT's one way): the gig's date, then the gig, both ringed; the
  // header's Next-gig shortcut ringed while the day is open (ringed only, never tapped); then the gig is tapped. No calendar
  // key (Book a gig shows the ticket). The gig is the band's next gig (asserted), so the shortcut is honest.
  R.say(pat, 'date');
  // Timing review (Dec 28): the tap's mark stayed over the open day for three frames, and "Flyer" turned into "Make flyer".
  { const h = { g }; trimNextTap(R, pat, h, async () => { await p.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' }); await p.waitForFunction(() => /Make flyer/.test(document.getElementById('cal-drawer').innerText), null, { timeout: 10000 }); await clearTapRing(p); await p.waitForTimeout(600); });
    await R.quick(pat, dateCell()); g = h.g; }
  const card = p.locator('#cal-drawer .cal-event-detail-card', { has: p.locator('.cal-event-title', { hasText: GIG }) }).first();
  await card.waitFor({ state: 'visible' });
  R.say(pat, 'short');
  const nextGig = p.locator('#cal-next-gig-widget');
  assert.equal(flat(await nextGig.innerText()), 'Next gig Dec ' + DAY, 'the shortcut is honest: this gig is the next gig');
  await R.showEach(pat, [nextGig], 1200);
  // Language review (Dec 23): the gig is tapped on its own line, which ends on the gig's name (not under the shortcut line).
  R.say(pat, 'gig');
  // No dead air (Dec 13 review: 3.3 s of a still Gig details): the next line starts ~1.2 s after it opens.
  // Dec 28: cut from the tap to the settled details; "Checking who's seen it…" flashed for two frames, then the box grew.
  const hGig = { g };
  trimNextTap(R, pat, hGig, async () => { await p.waitForSelector('#gig-detail-modal.on #r366-gig-flyer', { state: 'visible' }); await p.waitForFunction(() => !/Checking who/.test(document.getElementById('gig-detail-modal').innerText), null, { timeout: 10000 }); await p.waitForTimeout(400); });
  // Timing review (request 480, 20.3 s): the ring on the title covered half the GIG label; the whole card is ringed
  // and tapped (the card opens the gig), its title checked against the line.
  await R.tap(pat, card, GIG, 0.85, card.locator('.cal-event-title'));
  g = hGig.g;
  await p.waitForSelector('#gig-detail-modal.on #r366-gig-flyer');
  const kebab = p.locator('#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab');
  // GIG-DETAILS (Rich, Dec 13): what's on Gig details, in screen order, each ringed as it's named; then the action.
  // Request 480 (T6): the fields aren't read out; one line, with the venue and the times ringed as they're named.
  { const det = p.locator('#gig-detail-modal.on');
    const field = (name) => det.locator('.r366-gig-field', { has: p.locator('.r366-gig-label', { hasText: name }) }).first();
    for (const n of ['Venue', 'Load-in', 'Sound check', 'Set time']) await field(n).waitFor({ state: 'visible', timeout: 10000 });
    if (RECORD) { await glide(p, det.locator('.r366-gig-grid').first(), { margin: 16, ms: 600 }); await glideStep(p, RECORD, 'TUT-CHG', 'details'); }   // FILM-PAGE-JUMPS (0:22.4, 112 px): it stopped at Set time, and the ring on the whole grid jumped the rest
    
    R.say(pat, 'det1');
    await RR.along(pat, 'det1', [[det.locator('.r366-gig-grid').first(), "gig's details"], [field('Venue'), 'with the venue'], [[field('Load-in'), field('Sound check'), field('Set time')], 'times']]);
    await R.settle(); }
  // Take-40 review: the ring on the three dots jumped the sheet back to its top (296 px in a frame). It glides there
  // first, in the pause before the line (footage only, page code; a person would swipe).
  if (RECORD) await glide(p, kebab, { to: 0, ms: 600 });
  R.say(pat, 'change3');
  await R.quick(pat, kebab);
  await p.waitForSelector('#detail-action-sheet .songs-sheet-btn');   // no settle: the tap's own 2 s hold shows the menu (3.3 s of quiet before)
  const opt = (t) => p.locator('#detail-action-sheet .songs-sheet-btn', { hasText: t }).first();
  const labels = await p.locator('#detail-action-sheet .songs-sheet-btn').evaluateAll((els) => els.map((e) => (e.querySelector('.songs-sheet-btn-label') || e).innerText.split('\n')[0].trim()));
  // What the gig ⋮ holds (checked, not read out: MENU-RULE). The closing names Cancel gig, so it must be here.
  const ALL = ['Edit gig', 'Share gig', 'Open show view', 'Print gig sheet', 'Note for next time here', 'Download calendar file', 'Send a gig change…', 'Cancel gig…', 'Delete gig…'];
  assert.deepEqual(labels, ALL, 'the gig ⋮ options, in this order');
  // HARD RULE 1 (request 477): nothing is said over the open menu; the tap's own 2 s hold shows it, then the item is tapped.
  R.say(pat, 'change4');
  // Take-40 review: one bright frame of Gig details between the menu and Change the gig (52.4 s). A plain dim is held
  // from the tap until the next line's ring (footage only: tutorial-holddim).
  if (RECORD) await holdDim(p, '#oot-gc .gc-f[data-k="loadin"]', '#oot-gc');
  await watchHandoff(p);
  await R.quick(pat, opt('Send a gig change'));   // its label element also holds the subtitle, so no sameLabel check
  await p.waitForSelector('#oot-gc .gc-save');
  await handedOff(p, 'Change the gig');   // no settle, as above
  R.say(pat, 'type');
  const lf = p.locator('#oot-gc .gc-f[data-k="loadin"]');
  await lf.fill('');
  // Timing review (40.95 s): the box was ringed only once typed, and "5:30" typed before it was said. Ringed from the
  // line's start; typed as "5:30" is said; held ringed after (Rich, Dec 13).
  if (RECORD) await R.spot(pat, lf);
  await RR.untilWord(pat, 'type', ' 5:30');
  await R.type(pat, lf, '5:30'); await lf.blur();
  await R.until(1, 0.6);
  await R.unspot(pat);
  await R.settle();
  // Before Save: ring and say what the preview shows, then who gets it (Rich, Dec 13).
  // Take-40 review: the ring on the preview jumped the form 187 px in a frame; it glides there first (footage only).
  // Take-42 review: the glide stopped at the preview, so Save and notify 4's ring (line 15) jumped the form 40 px; it
  // glides on to Save (just below the preview), so the preview, the list and Save are all in view.
  if (RECORD) await glide(p, p.locator('#oot-gc .gc-save'), { margin: 16, ms: 600 });
  R.say(pat, 'preview');
  assert.match(flat(await p.innerText('#oot-gc .gc-preview')), new RegExp('^' + BAND + ' Load-in changed: 6:00 PM → 5:30 PM Goes to 4: '));
  assert.equal(flat(await p.innerText('#oot-gc .gc-preview .gc-pv > b')), 'Load-in changed: 6:00 PM → 5:30 PM');
  await R.showEach(pat, [p.locator('#oot-gc .gc-preview')]);   // review r1-B: the whole preview box (a ring on its one line overlapped the lines around it)
  await R.settle();
  // Who gets it: the list, ringed; no untick/retick here (republish-setlist shows unticking). Take-5 review: the line
  // no longer tells the viewer to do what isn't shown ("Take one off…"); it says what the check marks mean.
  R.say(pat, 'who');
  assert.equal(await p.locator('#oot-gc .gc-who-box input:checked').count(), 4, 'all four bandmates ticked');
  assert.equal(flat(await p.locator('#oot-gc .gc-who-box .ow-count').innerText()), 'All 4 bandmates');
  await R.showEach(pat, [p.locator('#oot-gc .gc-who-box')]);
  await R.settle();
  R.say(pat, 'send');
  assert.equal(await p.innerText('#oot-gc .gc-save'), 'Save and notify 4', 'the button says how many get it');
  // With alerts on every phone the toast reads "… in the app · phone alert sent to 4", as on a band's phone.
  { const h = { g }; await saveToast(R, P, pat, h, p.locator('#oot-gc .gc-save'), 'Save and notify 4', 'saved', /^Change saved — notice sent to 4/, () => { const o = document.getElementById('oot-gc'); return (!o || !o.getClientRects().length) && !!document.querySelector('#gig-detail-modal.on #oot-gc-box .gc-status'); }, null, undefined, { within: true }); g = h.g; }   // TOAST LINE (Rich, Dec 13): said while it is up, ringed, asserted still up at the line's end
  await p.waitForSelector('#gig-detail-modal.on #oot-gc-box .gc-status');   // Pat stays on the gig's details
  await R.settle();
  // Review r1-B: the toast lay over the Load-in box; once it has gone (R.show waits, never hides), the new load-in is
  // ringed on the gig itself.
  const loadPart = p.locator('#gig-detail-modal.on #gd-body .r366-gig-label:visible', { hasText: /^Load-in$/ }).first().locator('xpath=..');
  await p.locator('#gig-detail-modal.on #gd-body .r366-gig-label:visible', { hasText: /^Load-in$/ }).first().locator('xpath=..', { hasText: '5:30 PM' }).waitFor({ timeout: 10000 });
  assert.match(flat(await loadPart.innerText()), /5:30 PM/);
  R.say(pat, 'newload');
  await R.show(pat, loadPart);
  await R.settle();
  R.seg.end(g, pat);

  // ── Sam acknowledges. ──
  await sp.waitForFunction(() => /Load-in changed/.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 20000 });
  assert.match(flat(await sp.innerText('#oot-home-notices')), new RegExp('^NEEDS MY ATTENTION 1 ' + BAND + ': Load-in changed: 6:00 PM → 5:30 PM ' + GIG));
  await artShows(sp);
  await cleanScreen(sp);
  if (RECORD) await sp.waitForTimeout(1500);
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);   // the screen is up before its line is said
  R.say(sam, 'notice');
  // Take-2 review: 3.6 s of still sheet after this tap; the sheet holds 0.8 s once it's up, then the next line.
  if (RECORD) R.afterNextTap(async () => { await sp.waitForSelector('#oot-notice-sheet .ns-open', { state: 'visible' }); await sp.waitForTimeout(800); });
  await R.quick(sam, sp.locator('#oot-home-notices'));
  await sp.waitForSelector('#oot-notice-sheet .ns-open', { state: 'visible' });
  R.say(sam, 'notice2');
  assert.equal(flat(await sp.innerText('#oot-notice-sheet .ns-open')), 'Open the gig in Harbor Street Band');
  if (RECORD) R.afterNextTap(async () => { await sp.waitForSelector('#oot-gc-box .gc-ack', { state: 'visible' }); await sp.waitForTimeout(1500); });   // no dead air: was 3.2 s
  await R.tap(sam, sp.locator('#oot-notice-sheet .ns-open'), 'Open the gig in Harbor Street Band');
  await sp.waitForSelector('#oot-gc-box .gc-ack');
  R.say(sam, 'ack');
  assert.equal(flat(await sp.innerText('#oot-gc-box')), 'GIG CHANGED · FROM PAT RIVERA Load-in: 6:00 PM → 5:30 PM Got it');
  // Change-gig review (Dec 23): "The new load-in is at the top" rings the change itself, then Got it for the tap.
  // Take-2 review: the change stayed ringed through "Sam taps Got it" and the tap came 3 s late; now the ring moves to
  // Got it as "To tell Pat" starts, and the tap lands as the line ends.
  // Timing review (82.1 s): the ring cut the bottom off "GIG CHANGED · FROM PAT RIVERA"; the whole red box is ringed.
  if (RECORD) await R.spot(sam, sp.locator('#oot-gc-box'));
  await R.until(1, 0.2);
  R.say(sam, 'ack2');   // word check (Dec 28): the tap has its own line, with its reason
  R.noSaveCut('the app answers Got it with its note over the same screen, and the button turns into Acknowledged with it');
  await toastTap(R, P, sam, '#oot-gc-box .gc-ack', 'Got it', 'ackd', /^Acknowledged — Pat/, undefined, { within: true });   // the note sits over the sheet's header: ringed inside its edge
  await sp.waitForSelector('#oot-gc-box .gc-acked');
  // Change-gig review (Dec 23): 5 s went by with no words here; Sam's part ends as the note leaves.
  await R.until(1, 0);
  R.seg.end(g, sam);

  // ── Pat sees who has it (on camera: while it loads, the box says "Checking who's seen it…", SEEN-LOADING). ──
  // Who's seen it is live (an onSnapshot on the gig's notices): Pat's gig never closed, and Sam's Got it arrives on its own.
  await p.waitForFunction(() => /Acknowledged \(1\)/.test((document.getElementById('oot-gc-box') || {}).innerText || ''), null, { timeout: 20000 });
  assert.ok(await p.locator('#gig-detail-modal.on').count(), "Pat's gig stayed open: the list updated without reopening");
  const box = flat(await p.innerText('#oot-gc-box'));
  assert.match(box, /Acknowledged \(1\) Sam Okafor/);
  assert.match(box, /Follow up with 3 still waiting$/);
  g = R.seg.start(pat, 'pat');
  // Take-40 review: 3.6 s without words from Sam's note to this line (Pat's screen held 1.5 s before it). The kit's
  // 0.5 s pre-roll already shows the screen before its line; this adds only 0.15 s.
  await P.hold(pat, 150);   // the screen is up before its line is said; the switch is named at once (review, Dec 23)
  R.say(pat, 'acked');
  await R.showEach(pat, [p.locator('#oot-gc-box .gc-group[data-group="acknowledged"]')]);
  await R.settle();
  R.say(pat, 'acked2');
  assert.match(flat(await p.innerText('#oot-gc-box .gc-follow')), /^Follow up with 3 still waiting/, 'the follow-up button the line names');
  // Timing review polish (101.5 s): Follow up was ringed 0.7 s before its sentence; each is ringed as it's named.
  await RR.along(pat, 'acked2', [[p.locator('#oot-gc-box .gc-group[data-group="waiting"]'), 'Not opened'], [p.locator('#oot-gc-box .gc-follow'), 'Follow up']]);
  await R.settle();
  // Cancel gig (the lesson is "Change or cancel a gig"). Take-3 review: "Cancel gig" was named but never on screen. The menu opens again (menuAgain: no menu line), Cancel
  // gig is tapped, its sheet is read, and the X keeps the gig.
  R.say(pat, 'cancel');
  await R.quick(pat, kebab);
  await p.waitForSelector('#detail-action-sheet .songs-sheet-btn');
  R.say(pat, 'cancel2');
  await watchHandoff(p);
  await R.quick(pat, opt('Cancel gig'));
  await p.waitForSelector('#oot-gc .gc-save');
  await handedOff(p, 'Cancel gig');
  const cbox = p.locator('#oot-gc .onb-muted', { hasText: 'The gig stays on the calendar marked' }).first();
  await cbox.waitFor({ state: 'visible', timeout: 10000 });
  assert.equal(flat(await cbox.innerText()), "The gig stays on the calendar marked Canceled, with its history. It leaves Home's next-gig card. The people below get a notice.");
  R.say(pat, 'cancel3');
  await RR.along(pat, 'cancel3', [[cbox, 'stays on']]);
  // Word check (Dec 28): the button that would do it is named and ringed, never tapped (js/oot-pickers.js whoButton).
  const goBtn = p.locator('#oot-gc .gc-save');
  assert.equal(flat(await goBtn.innerText()), 'Cancel gig and notify 4');
  if (RECORD && !(await inView(goBtn))) { await p.evaluate(() => window.__spot(null, true)); await glide(p, goBtn, { margin: 16, ms: 500 }); }
  R.say(pat, 'cancelbtn');
  await RR.along(pat, 'cancelbtn', [[goBtn, 'Cancel gig and notify 4']]);
  R.say(pat, 'cancel4');
  await R.quick(pat, p.locator('#oot-gc').getByRole('button', { name: /close/i }).first());
  await p.waitForFunction(() => { const o = document.getElementById('oot-gc'); return !o || !o.offsetParent; }, null, { timeout: 10000 });
  // Request 480 (S5): The gig's menu comes back when the screen closes; it is closed on its own line, so the lesson never
  // ends on an open menu.
  { const rm = await returnedMenu(p);
    R.say(pat, 'menuclose');
    await R.quick(pat, rm.x);
    await rm.gone(); }
  // Timing review polish (129 s): it ended with Gig details still open; it closes (the X) first. It has its own line now (6.8 s without words here).
  const gx = p.locator('#gig-detail-modal.on').getByRole('button', { name: /close/i }).first();
  R.say(pat, 'gigclose');
  { const h = { g }; trimNextTap(R, pat, h, async () => { await p.waitForFunction(() => !document.querySelector('#gig-detail-modal.on'), null, { timeout: 10000 }); await p.waitForTimeout(400); });
    await P.quick(pat, gx); g = h.g; }
  await R.closing(pat, 'next');
  R.seg.end(g, pat);
  R.allQuotedChecked();

  // What it left behind: the gig with its new load-in, one change, acknowledged by Sam.
  const B = bands.harbor;
  const gd = Object.values(await listDocs(testEnv, `bands/${B}/gigdetails`)).filter((x) => x.venue === PIER.venue);
  assert.deepEqual(gd.map((x) => x.loadin), [PIER.loadin], 'Pier Street Social now loads in at 5:30 PM, as every later lesson has it');
  assert.equal(Object.values(await listDocs(testEnv, `bands/${B}/gigChanges`)).filter((c) => c.kind !== 'setlist').length, 1);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  const closedAt = Date.now();
  await sender.close?.(); sender = null;
  await Promise.all([pat.ctx.close(), sam.ctx.close()]);   // together: a phone closed second would keep filming while the first one saves
  checkRoll(pat, vp, closedAt, { marked: true }); checkRoll(sam, vs, closedAt, { marked: true });   // the drift markers decide (Sam idles through the cancel line and the close, and an idle phone can lose its tail)
  if (RECORD) keepTake(L, { pat: vp, sam: vs }, R);
  if (RECORD) console.log('[TUT-CHG cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs, R.zooms)));
});
