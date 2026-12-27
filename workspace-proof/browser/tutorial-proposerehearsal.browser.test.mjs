// Browser story TUT-R (TUT-RECUT lesson 16, Dec 12): "Find a rehearsal date everyone can make", on two phones, in
// template 2, paced by tutorial-paced.mjs. It starts from the lesson band (lesson-band.mjs) on Thursday Dec 10: Harbor
// Street Band with its history and Pier Street Social on Saturday Dec 19, with no rehearsal booked before it (the
// Run-through for Pier Street is left out: this lesson makes it).
// Pat: Calendar ⋮ → Rehearsal proposals → + New proposal → name, place, Monday Dec 14 → Add another date → Tuesday Dec 15 → Post
// proposal. Sam: Home's blue rehearsal vote card → Choose dates → Monday Can't, Tuesday Yes → Save vote; back on Home the
// card shows his answer (REH-VOTE-HOME-CARD, Dec 26; the take on file shows the older red pill: re-film). Eli, Jo and Dana
// vote off camera (Monday: Eli Yes, Jo Maybe, Dana Can't; Tuesday: all Yes). Pat: Home's rehearsal card (Everyone has
// answered) → the card → Monday's and Tuesday's answers, each rung → Confirm rehearsal → Tuesday →
// Confirm rehearsal, back on Home. Sam: Home shows NEXT REHEARSAL with Tuesday's date and 7:00 PM.
// Ends: "Next: Share a rehearsal."
//
// It also proves REH-CUE: Home's "1 rehearsal response needed" was 11px tall and under the header row, so a tap on
// it did nothing (and in a band it now opens the proposal waiting for the vote); REH-TITLE: a new proposal's title was
// prefilled with "Rehearsal", so a typed name became "Run-through for Pier StreetRehearsal"; REH-TIME: a confirmed
// rehearsal keeps its proposal's 24-hour times ("19:00"); Home showed "Sat, Dec 19 · 19:00" while the proposal said
// 7:00 PM. Home now reads 7:00 PM too. REH-SELF: Pat's own phone announced "New rehearsal" for the rehearsal Pat had
// just confirmed. CONFIRM-ICON: Confirm rehearsal? showed a bin.
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/propose-rehearsal/ and tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - SEEDED DATA: the bands' history (songs, gigs, past rehearsals, setlists, pay, chat, contacts) is written straight
//     to the emulator database with admin access (lesson-band.mjs seedHistory, without reh-dec15); join stamps and
//     colours rewritten (joinOrder);
//   - the invitation links are handed between phones by the test (a person would text them), off camera; Eli, Jo, Dana
//     and Maya join on phones that are closed straight after; the art and profile photos go to the app's pickers with
//     setInputFiles; Eli, Jo and Dana sign in again on new phones off camera and vote through the same screens Sam uses
//     on camera (Dana, in two bands, switches to Harbor Street Band first if her phone opens on the Trio);
//   - the phones' clock is set to Thursday Dec 10, 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - whether a tap on the Home cue reaches it is read in the page (page.evaluate, elementFromPoint);
//   - each date and time is filled in directly (a phone opens its own date and time pickers);
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys, PW } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, CTX2 } from './tutorial-kit.mjs';
import { lessonBand, CAST, BANDS } from './lesson-band.mjs';
const BAND = BANDS.harbor.name;
import { bandArt, artShows, paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';
import { toastTap, keepCut } from './tutorial-recut.mjs';
import { stillFor } from './tutorial-holddim.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('propose-rehearsal', { v2: true });
const TITLE = 'Run-through for Pier Street';
// Review r3-2 (Dec 18): the dates are before the Pier Street Social gig (Sat, Dec 19), and Tuesday wins, as share-rehearsal
// (the next lesson) shows: Tue, Dec 15, 7:00–9:00 PM.
const MON = { ymd: '2026-12-14', pretty: 'Mon, Dec 14' }, TUE = { ymd: '2026-12-15', pretty: 'Tue, Dec 15' };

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

/** Take-9 review (pay, Dec 23): wait until the words before `before` in line `id` are said (the next thing is ringed or
 *  typed on its word). Measured word ends when the clip has them, else by characters. */
async function untilWord(L, R, id, before) {
  const i = L.LINE[id].text.indexOf(before); assert.ok(i > 0, `"${id}" says "${before}"`);
  const t = L.wordEnd ? L.wordEnd(id, i) : null;
  await R.until((t != null ? t : L.dur(id) * i / L.LINE[id].text.length) / L.dur(id), 0);
}

/** Off camera, on a bandmate's own phone: open the app and sign in to the account made at join (Welcome → I already
 *  made my account → email and password → Sign in), landing on the band's Home. */
async function signInOff(J, page, email) {
  await page.goto(J.appUrl());
  await J.waitOnb(page, 'welcome');
  await page.click('#oot-onboard .onb-go-signin');
  await J.waitOnb(page, 'sign-in');
  await page.fill('#oot-onboard .onb-email', email);
  await page.fill('#oot-onboard .onb-password', PW);
  await page.click('#oot-onboard .onb-submit');
  // A bandmate in two bands (Dana) may be asked which band, or open on the other one.
  await page.waitForFunction(() => { const o = document.getElementById('oot-onboard'); const st = o && o.getAttribute('data-step'); return !o || !st || st === 'none' || st === 'choose-band' || getComputedStyle(o).display === 'none'; }, null, { timeout: 20000 }).catch(() => {});
  // Dana (in two bands) gets "Choose a band" a moment after signing in: waited for briefly, then Harbor Street Band.
  const pick = page.locator('#oot-onboard .onb-band', { hasText: BAND });
  if (email === CAST.dana.email) { if (await pick.waitFor({ state: 'visible', timeout: 8000 }).then(() => true, () => false)) await pick.click(); }   // the app may open her last band straight away instead
  else if (await pick.isVisible().catch(() => false)) await pick.click();
  try { await J.waitOnb(page, 'none'); } catch (e) {
    console.log('[TUT-R sign-in stuck]', email, JSON.stringify(await page.evaluate(() => { const o = document.getElementById('oot-onboard'); return { step: o && o.getAttribute('data-step'), text: o ? o.innerText.slice(0, 400) : null }; })));
    throw e;
  }
  try { await J.homeShows(page, BAND); } catch { await J.switchBand(page, BAND); }
}

// REH-VOTE-HOME-CARD (Dec 26): Home asks for a vote once, on the blue rehearsal vote card; two dates, so its button is
// "Choose dates", which opens the vote sheet. (Re-film: the take on file taps the older red REHEARSAL VOTE pill.)
const CARD = '#home-rehvote';
/** Off camera, on a bandmate's own phone: Home → the rehearsal card's Choose dates → an answer for each date → Save vote. */
async function voteOff(page, answers) {
  await J.openTab(page, 'home', '#home-menu-btn');
  const ask = page.locator(CARD + '[data-mode="owe"] .rvc-choose');
  await ask.waitFor({ state: 'visible', timeout: 20000 });
  // REHVOTE-TAP-MISSED (CI shard 5, Dec 26): the tap waits for Home to finish loading, as a person's eye would. The band
  // photo arrives a moment after the card shows, and the logo panel gives it room (oot-home-fit.js), moving the card
  // about 20 px up; a tap aimed before that landed under Choose dates and opened nothing.
  await page.waitForFunction(() => { const s = document.getElementById('oot-home-photo'); const i = s && s.querySelector('.oot-home-photo-img'); return !!s && s.getAttribute('data-state') !== 'loading' && (!i || (i.complete && i.naturalWidth > 0)); }, null, { timeout: 15000 });
  await stillFor(page, ask, 600, 15000);
  await ask.click();
  await page.waitForSelector('#reh-sheet .reh-vote-row');
  for (const [i, a] of answers.entries()) await page.locator('#reh-sheet .reh-vote-row').nth(i).locator(`.reh-answer[data-answer="${a}"]`).click();
  await page.click('#reh-sheet .reh-save-vote');
  await page.waitForSelector(CARD + '[data-mode="voted"]', { timeout: 15000 });
}

test('TUT-R Find a rehearsal date: Pat proposes two dates, Sam votes from Home, Pat confirms the one that works, Sam\'s Home shows it at 7:00 PM', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const init = L.INIT;   // every phone, filmed or not: the kit's clock and the New here? banner dismissed (kit 8a1f457)
  const pat = await J.phone('TUTR-pat', [], L.INIT, L.VCTX);
  pat.t0 = Date.now();
  const p = pat.page;
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  const sam = await J.phone('TUTR-sam', [], L.INIT, L.VCTX);
  sam.t0 = Date.now();
  const sp = sam.page;
  // Off camera: the lesson band, with no rehearsal booked before Pier Street Social (this lesson books it).
  const { bands } = await lessonBand(J, testEnv, { pat, sam }, { without: ['reh-dec15'] });
  const B = bands.harbor;
  void init;
  await J.openTab(sp, 'home', '#home-menu-btn');
  await artShows(sp);
  await J.openTab(p, 'home', '#home-menu-btn');
  await artShows(p);   // rule 7 and 10: the video starts on Home, with its logo and photo
  if (RECORD) await p.waitForTimeout(6500);   // the toasts have gone

  // ── Pat proposes. ──
  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);
  // Rule 18: Home's own rehearsal button (none booked: "+ Plan a rehearsal") is rung, then tapped; it opens Calendar.
  const rehPill = p.locator('#oot-twin .oot-pill-reh.oot-pill-empty');
  assert.match(flat(await rehPill.innerText()), /NO REHEARSAL\s+Nothing booked\s+\+ Plan a rehearsal/);
  R.say(pat, 'hook');   // review r3-2: nothing is ringed until the line that says to tap it
  await P.settle(pat);
  // Film run (Dec 23): Home redrew the twin pills as the band's data finished loading, and the tap found a detached
  // pill. Wait until the pill has stayed the same for 1 s (read-only check of the page).
  await p.waitForFunction(() => { const e = document.querySelector('#oot-twin .oot-pill-reh'); const h = e ? e.outerHTML : '';
    const w = window.__pillWatch || (window.__pillWatch = { h: '', t: 0 }); if (h !== w.h) { w.h = h; w.t = Date.now(); return false; } return !!e && Date.now() - w.t > 1000; }, null, { timeout: 15000, polling: 100 });
  R.say(pat, 'tab');
  await R.sameLabel(pat, rehPill.locator('.op-s'), 'Plan a rehearsal');
  await P.quick(pat, rehPill);
  await p.waitForSelector('#cal-viewbar .cal-more', { state: 'visible' });
  R.say(pat, 'dots');
  // Frame review (Dec 23): "the band app's Calendar" was said with nothing ringed. The Calendar's own title is ringed
  // from the line's start; the ring moves (the dim stays) to ⋮ as "To propose dates" starts, over 1 s before its tap.
  if (RECORD) await R.spot(pat, p.locator('#calendar-hero .oot-hero-title'));
  assert.ok(await p.locator('#calendar-hero .oot-hero-title').isVisible(), 'the Calendar title is on screen');
  assert.equal(flat(await p.locator('#calendar-hero .oot-hero-title').innerText()), 'Calendar');
  await untilWord(L, R, 'dots', ' To propose');
  await P.quick(pat, p.locator('#cal-viewbar .cal-more'));
  // CAL-MENU-ONE-ROW (Dec 26): Calendar ⋮ → Rehearsal proposals, then + New proposal at the top of the list.
  const np = p.locator('#cal-more-menu [data-k="proposals"]');
  await np.waitFor({ state: 'visible', timeout: 10000 });
  // HARD RULE (the bandleader, request 317): the open menu is seen while the menu line is said; nothing is ringed.
  // HARD RULE 1 (request 477): nothing is said over the open menu; the tap's own 2 s hold shows it, then the item is tapped.
  R.say(pat, 'new');
  await P.tap(pat, np, 'Rehearsal proposals', np.locator('.songs-sheet-btn-label'));
  R.say(pat, 'add');
  const add = p.locator('#proposals-list .r828-proposal-add-btn');
  await P.tap(pat, add, 'New proposal');
  await p.waitForSelector('#reh-sheet .reh-field-title');
  // REH-TITLE: the title starts empty, with Rehearsal as its placeholder (it was a value, and typing went in front of it).
  assert.deepEqual([await p.inputValue('#reh-sheet .reh-field-title'), await p.getAttribute('#reh-sheet .reh-field-title', 'placeholder')], ['', 'Rehearsal']);
  // TYPING-PACE (Rich, request 88): each field is filled while its words are said. Frame review (Dec 23): the title was
  // typed before its line, the place typed unringed under the title's line, and each date set 1.3 s before it was said,
  // its ring off before "7 to 9 PM". Now each line starts after the last one's words end; its field or row is ringed
  // from the line's start (the ring moves from field to field without lifting the dim), filled as its value is said,
  // and held ringed until the line's words end.
  const between = () => R.untilWords(0.15);
  R.say(pat, 'dates');
  if (RECORD) await R.spot(pat, p.locator('#reh-sheet .reh-field-title'));
  await untilWord(L, R, 'dates', ' Run-through');
  await R.type(pat, '#reh-sheet .reh-field-title', TITLE, 30);
  await between();
  R.say(pat, 'place');
  if (RECORD) await R.spot(pat, p.locator('#reh-sheet .reh-field-location'));
  await untilWord(L, R, 'place', ' The Garage');
  await R.type(pat, '#reh-sheet .reh-field-location', 'The Garage, 12 Elm Street', 30);
  await between();   // take-5 film: the place line ran 1.08 s into the first date's line (NO-OVERLAP)
  const rows = p.locator('#reh-sheet .reh-date-row');
  const cell = (i, c) => rows.nth(i).locator('.reh-' + c);
  R.say(pat, 'first');
  // Request 480 (S10): the date box itself is ringed while "Monday, December 14" is said and picked (the whole row was
  // ringed, so the 12/14 pick read as unmarked); then the row, for the times.
  if (RECORD) await R.spot(pat, cell(0, 'date'));
  await untilWord(L, R, 'first', ', 7 to');   // "Monday, December 14" said
  await cell(0, 'date').fill(MON.ymd);   // SHORTCUT: a phone opens its own date and time pickers
  if (RECORD) { await p.waitForTimeout(350); await R.spot(pat, rows.nth(0)); }
  await untilWord(L, R, 'first', ' to 9');
  await cell(0, 'startTime').fill('19:00');
  await untilWord(L, R, 'first', ' PM.');
  await cell(0, 'endTime').fill('21:00');
  await R.untilWords(0.3);   // Rich, Dec 13: the finished date and times are seen, still ringed
  if (RECORD) await R.unspot(pat);
  await P.settle(pat);
  R.say(pat, 'another');
  await P.tap(pat, p.locator('#reh-sheet .reh-add-date'), 'Add another date');
  await rows.nth(1).waitFor({ state: 'visible', timeout: 10000 });
  R.say(pat, 'second');
  if (RECORD) await R.spot(pat, rows.nth(1));
  // Add another date carries the first date's times over: "same time" is what the row already shows.
  assert.deepEqual([await cell(1, 'startTime').inputValue(), await cell(1, 'endTime').inputValue()], ['19:00', '21:00'], 'the second date starts with the same time');
  await untilWord(L, R, 'second', ', same');   // "Tuesday, December 15" said
  await cell(1, 'date').fill(TUE.ymd);   // SHORTCUT: the phone's own date picker
  await R.untilWords(0.3);   // ringed through "same time"
  if (RECORD) await R.unspot(pat);
  await P.settle(pat);
  R.say(pat, 'post');
  // The green note is said the moment it's up, ringed, and checked still up at the line's end (toastTap, recut-a).
  await toastTap(R, P, pat, '#reh-sheet .reh-save-proposal', 'Post proposal', 'posted', /^Proposal posted$/);
  R.seg.end(g, pat);
  if (await p.locator('#proposals-list .r828-proposal-close-btn').isVisible()) await p.click('#proposals-list .r828-proposal-close-btn');

  // ── Sam votes, from Home: the blue rehearsal card asks for his vote (REH-VOTE-HOME-CARD: the only ask on Home). ──
  const card = sp.locator(CARD + '[data-mode="owe"]');
  await card.waitFor({ state: 'visible', timeout: 15000 });
  await artShows(sp);   // rule 7
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);
  R.say(sam, 'vote');
  assert.equal(flat(await card.innerText()), 'Rehearsal vote — can you make it? Vote needed 2 dates to choose from · The Garage, 12 Elm Street From Pat · 1 of 5 answered Choose dates ›');
  assert.equal(await sp.locator('#home-proposal-micro-cue').isVisible(), false, 'one ask on Home, not two');
  assert.equal(await sp.locator('#oot-twin .oot-pill-vote').count(), 0, 'no red REHEARSAL VOTE tile while the card asks');
  // The button is a thumb-sized target, and a tap on it reaches it.
  const choose = card.locator('.rvc-choose');
  const box = await choose.boundingBox();
  assert.ok(box.height >= 44, 'Choose dates is ' + box.height + 'px tall');
  assert.equal(await sp.evaluate(({ x, y }) => !!document.elementFromPoint(x, y).closest('#home-rehvote .rvc-choose'), { x: box.x + box.width / 2, y: box.y + box.height / 2 }), true, 'a tap on it reaches it');   // read-only probe
  await P.tap(sam, choose, 'Choose dates');
  await sp.waitForSelector('#reh-sheet .reh-vote-row');
  const vr = sp.locator('#reh-sheet .reh-vote-row');
  assert.match(flat(await vr.nth(0).innerText()), new RegExp('^' + MON.pretty + ' · 7:00 PM–9:00 PM'));
  assert.match(flat(await vr.nth(1).innerText()), new RegExp('^' + TUE.pretty + ' · 7:00 PM–9:00 PM'));
  const no = vr.nth(0).locator('.reh-answer[data-answer="no"]');
  assert.equal(flat(await no.innerText()).replace(/^\W+/, ''), "Can't");
  R.say(sam, 'cant');
  // Rule 16 (button rows): Yes, Maybe and Can't on Monday's row are rung in turn, in order, each as it's named (the
  // frame review of Dec 23 found one shared ring, left from a Dec 17 note; the button-rows rule wins). Can't stays
  // ringed into the next line, which taps it.
  const ans = (a) => vr.nth(0).locator(`.reh-answer[data-answer="${a}"]`);
  assert.deepEqual((await vr.nth(0).locator('.reh-answer').allInnerTexts()).map((x) => flat(x).replace(/^\W+/, '')).slice(0, 3), ['Yes', 'Maybe', "Can't"], 'the row reads Yes, Maybe, Can\'t');
  await untilWord(L, R, 'cant', ' Yes');
  if (RECORD) await R.spot(sam, ans('yes'));
  await untilWord(L, R, 'cant', ' Maybe');
  if (RECORD) await R.spot(sam, ans('maybe'));
  await untilWord(L, R, 'cant', " Can't");
  if (RECORD) await R.spot(sam, no);
  await R.untilWords(0.15);
  R.say(sam, 'cant2');
  await P.quick(sam, no);
  R.say(sam, 'yes');
  await P.quick(sam, vr.nth(1).locator('.reh-answer[data-answer="yes"]'));
  R.say(sam, 'save');
  // Rich, Dec 13: before a Save, what it saves is ringed as it's said. The Save tap has its own line (calsongs review).
  await RR.along(sam, 'save', [[vr.nth(0).locator('.reh-answer[data-answer="no"]'), 'Both'], [vr.nth(1).locator('.reh-answer[data-answer="yes"]'), 'answer']]);
  R.say(sam, 'tapsave');
  // TOAST LINE (Rich, Dec 13): "Vote saved" is said while it's up, ringed (toastTap).
  await toastTap(R, P, sam, '#reh-sheet .reh-save-vote', 'Save vote', 'saved', /^Vote saved$/);
  // Saved, the sheet closes onto Home: the same card shows Sam's answer and the count (REH-VOTE-HOME-CARD).
  const voted = sp.locator(CARD + '[data-mode="voted"]');
  await voted.waitFor({ state: 'visible', timeout: 15000 });
  await sp.waitForFunction(() => /2 of 5 have answered/.test((document.getElementById('home-rehvote') || {}).innerText || ''), null, { timeout: 15000 });
  assert.equal(flat(await voted.innerText()), 'Rehearsal vote — can you make it? 2 dates to choose from · The Garage, 12 Elm Street From Pat ✓ You answered both dates · 2 of 5 have answered Change my answer');
  R.say(sam, 'count');
  await RR.along(sam, 'count', [[voted.locator('.rvc-done'), '2 of 5']]);
  // REQUEST 225 (Rich, Dec 14): the open vote stays in view on everyone's Home.
  R.say(sam, 'stays');
  await RR.along(sam, 'stays', [[voted, 'vote']]);
  R.say(sam, 'stays2');
  await RR.along(sam, 'stays2', [[voted.locator('.rvc-change'), 'Change my answer']], 200);   // NO DEAD AIR: Pat's footage follows straight on
  R.seg.end(g, sam);

  // Off camera: Eli, Jo and Dana answer on their own phones; Tuesday works for everyone. Each phone (no video) is
  // opened only now, after Sam's footage, signs in through the app, votes, and closes (VIDEO-DRIFT: less load).
  for (const [k, answers] of [['eli', ['yes', 'yes']], ['jo', ['maybe', 'yes']], ['dana', ['no', 'yes']]]) {
    const s = await J.phone('vote-' + k, [], init, CTX2);
    await signInOff(J, s.page, CAST[k].email);
    await voteOff(s.page, answers);
    await s.ctx.close();
  }

  // ── Pat confirms. ──
  // Off camera, before Pat's footage starts: Pat is on Home, and the votes have reached Pat's phone (no dead air waiting).
  await J.closeOverlays(p).catch(() => {});
  await J.openTab(p, 'home', '#oot-twin .oot-pill-reh');
  const patCard = p.locator(CARD + '[data-mode="lead"]');
  await p.waitForFunction(() => /5 of 5 answered/.test((document.getElementById('home-rehvote') || {}).innerText || ''), null, { timeout: 15000 });
  assert.equal(flat(await patCard.innerText()), 'Rehearsal vote · 5 of 5 answered 2 dates to choose from · The Garage, 12 Elm Street Everyone has answered: confirm a date.');
  if (RECORD) await p.waitForTimeout(1500);
  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);
  // REQUEST 225: once everyone has answered, Pat's Home says so on the rehearsal card; the card opens the answers (REH-CARD-TAP: the See who's in row is gone; dots2 says "tap the card").
  R.say(pat, 'ready');
  // Request 480 (S10): "5 of 5 answered" is ringed as the votes are named, not only at "Everyone has answered".
  await RR.along(pat, 'ready', [[patCard.locator('.rvc-k'), 'Eli'], [patCard.locator('.rvc-sub'), 'Everyone has answered']]);
  R.say(pat, 'dots2');
  await P.quick(pat, patCard.locator('.rvc-what'));
  await p.waitForSelector('#reh-sheet[data-status-sheet="1"] .reh-card');
  const optRows = p.locator('#reh-sheet .reh-card .reh-opt');
  const grp = (i, k) => optRows.nth(i).locator(`.reh-opt-group[data-answer="${k}"]`);
  const names = async (i, k) => (await grp(i, k).locator('.reh-person').allInnerTexts()).map(flat).sort();
  assert.match(flat(await optRows.nth(0).locator('.reh-opt-label').innerText()), new RegExp('^' + MON.pretty));
  // What the line says is what's on screen: Sam and Dana can't, Jo is a maybe.
  assert.deepEqual([await names(0, 'no'), await names(0, 'maybe')], [['Dana', 'Sam'], ['Jo']], 'Monday: who can\'t and who might');
  R.say(pat, 'thu');
  // Review r1: the whole Monday block (Can't and Maybe both), not one row. Frame review (Dec 23): the dim flashed off for
  // two frames between this ring and the tally's; the ring now moves straight to the tally, the dim held.
  if (RECORD) { await R.spot(pat, optRows.nth(0)); await Promise.all([R.until(1, 0), p.waitForTimeout(1500)]); await p.waitForTimeout(300); }
  R.say(pat, 'thu2');
  if (RECORD) { await R.spot(pat, optRows.nth(0).locator('.reh-opt-tally')); await Promise.all([R.until(1, 0), p.waitForTimeout(1500)]); await R.unspot(pat); }
  await P.settle(pat);
  assert.match(flat(await optRows.nth(1).locator('.reh-opt-tally').innerText()), /^5 yes · 0 maybe · 0 can't · 0 no answer$/);
  R.say(pat, 'sat2');
  await RR.along(pat, 'sat2', [[grp(1, 'yes'), 'all five']]);
  const conf = p.locator('#reh-sheet .reh-card button', { hasText: /Confirm rehearsal$/ }).first();
  R.say(pat, 'confirm');
  await P.tap(pat, conf, 'Confirm rehearsal');
  await p.waitForSelector('#reh-sheet .reh-confirm-option');
  const opt = p.locator('#reh-sheet .reh-confirm-option').nth(1);
  assert.match(flat(await opt.innerText()), new RegExp(TUE.pretty + ' · 7:00 PM–9:00 PM 5 yes'));
  // Frame review (Dec 23): as Confirm rehearsal? opened, the screen went near-black for ~0.15 s: the ring's dim stays
  // 260 ms after a tap (TUT-RING-FLICKER) and stacked on the dialog's own dark backdrop; the same as the dialog closed
  // after its OK. Footage only (page.evaluate): a tap on a date here, or on the dialog's OK, drops the ring and its dim
  // at once, so only the app's backdrop is seen.
  if (RECORD) await p.evaluate(() => document.addEventListener('click', (e) => {
    if (!(e.target.closest && e.target.closest('#reh-sheet .reh-confirm-option, #app-confirm-ok'))) return;
    clearTimeout(window.__spotOff); const s = document.getElementById('__spot'); if (s) s.remove();
  }, true));
  R.say(pat, 'sat');
  await P.quick(pat, opt);
  const go = p.locator('#app-confirm-ok');
  await go.waitFor({ state: 'visible' });
  assert.match(flat(await p.innerText('#app-confirm-modal, .app-confirm, body')), new RegExp('Confirm rehearsal\\? ' + TUE.pretty + ' · 7:00 PM–9:00 PM goes on the Calendar for the whole band'));
  assert.equal(await p.getAttribute('#app-confirm-icon svg path', 'd'), 'M9 16.2l-3.5-3.5L4 14.2l5 5 11-11-1.5-1.5z', 'a check, not a bin');
  // Rich, Dec 13: what the confirm does is ringed and said before the tap.
  assert.match(flat(await p.innerText('#app-confirm-message')), new RegExp('^' + TUE.pretty + ' · 7:00 PM–9:00 PM goes on the Calendar for the whole band\\. .*No conflicts — everyone said Yes'));
  // Calsongs review (Dec 14): the button is rung from the start of its line, which says what it does.
  R.say(pat, 'ok');
  await toastTap(R, P, pat, go, 'Confirm rehearsal', 'confirmed', /^Rehearsal confirmed — added to the band's Calendar$/);
  // Confirmed from the Home pill (REQUEST 225): the sheet closes onto Pat's Home, whose pill now shows the rehearsal.
  await p.waitForFunction(() => /NEXT REHEARSAL/.test((document.querySelector('#oot-twin .oot-pill-reh') || {}).innerText || ''), null, { timeout: 15000 });
  R.say(pat, 'closed');
  await RR.along(pat, 'closed', [[p.locator('#oot-twin .oot-pill-reh'), 'next rehearsal']], 200);
  R.seg.end(g, pat);
  // REH-SELF: no "New rehearsal" banner on Pat's own phone for the rehearsal Pat just confirmed (checked off camera,
  // after Pat's footage, so the wait for a banner isn't dead air).
  await p.waitForTimeout(1500);
  assert.equal(await p.locator('#app-banner:visible', { hasText: 'New rehearsal' }).count(), 0, 'no banner about my own rehearsal');

  // ── Sam's Home. ──
  await J.openTab(sp, 'home', '#home-menu-btn');
  const pill = sp.locator('#oot-twin .oot-pill-reh');
  await sp.waitForFunction(() => /NEXT REHEARSAL/.test((document.querySelector('#oot-twin .oot-pill-reh') || {}).innerText || ''), null, { timeout: 15000 });
  await artShows(sp);   // rule 7
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);
  R.say(sam, 'home');
  // REH-TIME: Home reads the same 12-hour time as the proposal (it showed "19:00").
  assert.equal(flat(await pill.innerText()), 'NEXT REHEARSAL ' + TITLE + ' ' + TUE.pretty + ' · 7:00 PM');
  assert.equal(await sp.locator('#home-proposal-micro-cue').isVisible(), false, 'no response is needed any more');
  await P.show(sam, pill);
  await P.settle(sam);
  await R.closing(sam, 'next');
  R.seg.end(g, sam);
  R.allQuotedChecked();
  console.log('[TUT-R taps]', JSON.stringify(P.taps()));

  // What it left behind: one rehearsal on the Calendar, on Tuesday, and the proposal confirmed for it.
  const evs = Object.values(await listDocs(testEnv, `bands/${B}/events`)).filter((e) => e.type === 'rehearsal' && e.date >= '2026-12-10');
  assert.deepEqual(evs.map((e) => [e.title, e.date]), [[TITLE, TUE.ymd]]);
  const props = Object.values(await listDocs(testEnv, `bands/${B}/proposals`));
  assert.deepEqual(props.map((x) => x.status), ['confirmed']);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) keepCut(L, { pat: vp, sam: vs }, R);   // the footage and cut plan, kept for a later re-cut (recut-kept.mjs)
  if (RECORD) console.log('[TUT-R cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs, R.zooms)));
});
