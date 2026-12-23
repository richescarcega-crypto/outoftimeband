// Browser story TUT-R (TUT-RECUT lesson 16, Dec 12): "Find a rehearsal date everyone can make", on two phones, in
// template 2, paced by tutorial-paced.mjs. Harbor Street Band has its five people, its logo and band photo.
// Pat: Calendar ⋮ → New rehearsal proposal → name, place, Monday Dec 14 → Add another date → Tuesday Dec 15 → Post
// proposal. Sam: Home → 1 rehearsal response needed → Vote → Monday Can't, Tuesday Yes → Save vote. Ed, Jo and Dana
// vote off camera (Monday: Ed Yes, Jo Maybe, Dana Can't; Tuesday: all Yes). Pat: the red dot on Calendar ⋮ →
// Rehearsal proposals (1 ready to confirm) → the proposal → Monday's and Tuesday's answers, each rung → Confirm
// rehearsal → Tuesday → Confirm rehearsal. Sam: Home shows NEXT REHEARSAL with Tuesday's date and 7:00 PM.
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
//   - the invitation links are handed between phones by the test (a person would text them), off camera; Ed, Jo and
//     Dana vote off camera on their own phones, through the same screens Sam uses on camera;
//   - the logo and band photo are set off camera with setInputFiles (tutorial-paced.mjs);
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
import { RECORD, lesson, recorder, cut2, flat, clockScript, CLOCK, CAST, CTX2, BAND, setInstruments, bandArt as kitArt, myPhoto, PORTRAITS } from './tutorial-kit.mjs';
import { bandArt, artShows, paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';
import { toastTap, keepCut } from './tutorial-recut.mjs';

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
  await J.waitOnb(page, 'none');
  await J.homeShows(page, BAND);
}

/** Off camera, on a bandmate's own phone: Home → the cue → Vote → an answer for each date → Save vote. */
async function voteOff(page, answers) {
  await J.openTab(page, 'home', '#home-menu-btn');
  const cue = page.locator('#home-proposal-micro-cue');
  await cue.waitFor({ state: 'visible', timeout: 20000 });
  await cue.click();
  await page.locator('#reh-sheet .reh-card button', { hasText: /Vote$/ }).first().click();
  await page.waitForSelector('#reh-sheet .reh-vote-row');
  for (const [i, a] of answers.entries()) await page.locator('#reh-sheet .reh-vote-row').nth(i).locator(`.reh-answer[data-answer="${a}"]`).click();
  await page.click('#reh-sheet .reh-save-vote');
  await page.waitForFunction(() => /responded/.test((document.getElementById('reh-sheet') || {}).innerText || ''), null, { timeout: 15000 });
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
  // Off camera: Harbor Street Band (as harborStreet() makes it, but Ed, Jo and Dana keep their phones, to vote).
  await J.startBand(pat, CAST.pat.name, CAST.pat.email, BAND);
  await kitArt(J, p);
  await myPhoto(J, p, 'pat');   // rule 9: Pat, Sam and Ed add their own profile photos, each on their own phone
  for (const k of ['sam', 'ed', 'jo', 'dana']) {
    const link = await J.inviteLink(p);
    const s = k === 'sam' ? sam : await J.phone('cast-' + k, [], init, CTX2);
    await J.join(s, link, CAST[k].name, CAST[k].email, BAND);
    if (PORTRAITS[k]) await myPhoto(J, s.page, k);
    if (k !== 'sam') await s.ctx.close();   // VIDEO-DRIFT (Dec 13): a voter's phone (no video) is closed until it votes
  }
  await setInstruments(J, p);
  await bandArt(J, p);
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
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
  await P.quick(pat, p.locator('#cal-viewbar .cal-more'));
  const np = p.locator('#cal-more-menu [data-k="newprop"]');
  await np.waitFor({ state: 'visible', timeout: 10000 });
  // HARD RULE (the bandleader, request 317): the open menu is seen while the menu line is said; nothing is ringed.
  R.say(pat, 'menu');
  await P.settle(pat);
  R.say(pat, 'new');
  await P.tap(pat, np, 'New rehearsal proposal', np.locator('.songs-sheet-btn-label'));
  await p.waitForSelector('#reh-sheet .reh-field-title');
  // REH-TITLE: the title starts empty, with Rehearsal as its placeholder (it was a value, and typing went in front of it).
  assert.deepEqual([await p.inputValue('#reh-sheet .reh-field-title'), await p.getAttribute('#reh-sheet .reh-field-title', 'placeholder')], ['', 'Rehearsal']);
  // TYPING-PACE (Rich, request 88): each field is filled by the time its words end. One line per field (the name, the
  // place, the first date and time), typed at 30 ms a key, each held after it's filled.
  const typeFast = async (sel, text) => { await p.locator(sel).pressSequentially(text, { delay: RECORD ? 30 : 0 }); await RR.done(pat, sel); };
  R.say(pat, 'dates');
  await typeFast('#reh-sheet .reh-field-title', TITLE);
  R.say(pat, 'place');
  await typeFast('#reh-sheet .reh-field-location', 'The Garage, 12 Elm Street');
  await R.untilWords();   // take-5 film: the place line ran 1.08 s into the first date's line (NO-OVERLAP)
  const rows = p.locator('#reh-sheet .reh-date-row');
  const fillRow = async (i, d) => {
    await rows.nth(i).scrollIntoViewIfNeeded();
    await rows.nth(i).locator('.reh-date').fill(d.ymd);   // SHORTCUT: a phone opens its own date and time pickers
    await rows.nth(i).locator('.reh-startTime').fill('19:00');
    await rows.nth(i).locator('.reh-endTime').fill('21:00');
    await RR.done(pat, rows.nth(i));   // Rich, Dec 13: the finished date and times are seen
  };
  R.say(pat, 'first');
  await fillRow(0, MON);
  await P.settle(pat);
  R.say(pat, 'another');
  await P.tap(pat, p.locator('#reh-sheet .reh-add-date'), 'Add another date');
  await rows.nth(1).waitFor({ state: 'visible', timeout: 10000 });
  R.say(pat, 'second');
  await fillRow(1, TUE);
  await P.settle(pat);
  R.say(pat, 'post');
  // The green note is said the moment it's up, ringed, and checked still up at the line's end (toastTap, recut-a).
  await toastTap(R, P, pat, '#reh-sheet .reh-save-proposal', 'Post proposal', 'posted', /^Proposal posted$/);
  R.seg.end(g, pat);
  if (await p.locator('#proposals-list .r828-proposal-close-btn').isVisible()) await p.click('#proposals-list .r828-proposal-close-btn');

  // ── Sam votes, from Home. ──
  const cue = sp.locator('#home-proposal-micro-cue');
  await cue.waitFor({ state: 'visible', timeout: 15000 });
  await artShows(sp);   // rule 7
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);
  R.say(sam, 'vote');
  assert.equal(flat(await cue.innerText()), '1 rehearsal response needed');
  // REH-CUE: the line is a thumb-sized target, and a tap on it reaches it (the header row used to take it).
  const box = await cue.boundingBox();
  assert.ok(box.height >= 36, 'the cue is ' + box.height + 'px tall');
  assert.equal(await sp.evaluate(({ x, y }) => !!document.elementFromPoint(x, y).closest('#home-proposal-micro-cue'), { x: box.x + box.width / 2, y: box.y + box.height / 2 }), true, 'a tap on it reaches it');
  // Review r2 (Dec 18): the cue's thumb-sized box runs past the screen edge and over "You: Sam Okafor"; the ring goes
  // round the words themselves (its own dark pill), and the tap lands on them, inside the cue.
  const cueWords = cue.locator(':scope > span:last-child');
  assert.equal(flat(await cueWords.innerText()), '1 rehearsal response needed');
  await P.tap(sam, cueWords, '1 rehearsal response needed');
  await sp.waitForSelector('#reh-sheet[data-status-sheet="1"] .reh-card');
  assert.match(flat(await sp.innerText('#reh-sheet')), new RegExp(TITLE + ' NEEDS YOUR VOTE The Garage, 12 Elm Street · Proposed by Pat Rivera'));
  const vote = sp.locator('#reh-sheet .reh-card button', { hasText: /Vote$/ }).first();
  R.say(sam, 'vote2');
  await P.tap(sam, vote, 'Vote');
  await sp.waitForSelector('#reh-sheet .reh-vote-row');
  const vr = sp.locator('#reh-sheet .reh-vote-row');
  assert.match(flat(await vr.nth(0).innerText()), new RegExp('^' + MON.pretty + ' · 7:00 PM–9:00 PM'));
  assert.match(flat(await vr.nth(1).innerText()), new RegExp('^' + TUE.pretty + ' · 7:00 PM–9:00 PM'));
  const no = vr.nth(0).locator('.reh-answer[data-answer="no"]');
  assert.equal(flat(await no.innerText()).replace(/^\W+/, ''), "Can't");
  R.say(sam, 'cant');
  // Rule 16: Yes, Maybe and Can't are rung in turn as they're named; Can't is then the tap, on its own line.
  const ans = (a) => vr.nth(0).locator(`.reh-answer[data-answer="${a}"]`);
  // Review r1 (Dec 17): one ring round all three answers for Monday while they're named; Can't alone is the next line's.
  await RR.along(sam, 'cant', [[ans('yes').locator('xpath=..'), 'Yes']]);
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
  await sp.waitForFunction(() => /2 of 5 responded/.test((document.getElementById('reh-sheet') || {}).innerText || ''), null, { timeout: 15000 });
  // NO DEAD AIR (lead, Dec 13: nothing silent over 3.5 s): the count, then who still has to answer, each rung.
  // The three who haven't answered, A to Z by name (they followed the members' ids, so the order was random).
  assert.match(await sp.innerText('#reh-sheet'), /Still to respond: Dana Reyes, Ed Brooks, Jo Marsh(?:\n|$)/);
  R.say(sam, 'count');
  await RR.along(sam, 'count', [[sp.locator('#reh-sheet').getByText(/2 of 5 responded/).first(), '2 of 5']]);
  R.say(sam, 'answers');
  await RR.along(sam, 'answers', [[sp.locator('#reh-sheet').getByText(/Still to respond/).first(), 'Still to respond']]);
  // REQUEST 225 (Rich, Dec 14): the open vote stays in view on everyone's Home, with who the band is waiting on.
  R.say(sam, 'closex');
  await P.quick(sam, sp.locator('#reh-sheet button[aria-label^="Close"]').first());
  const samPill = sp.locator('#oot-twin .oot-pill-reh[data-state="vote"]');
  await samPill.waitFor({ state: 'visible', timeout: 10000 }).catch(async (e) => { console.log('# TWIN', JSON.stringify(await sp.evaluate(() => [location.hash, document.querySelector('.scr.on, .screen.on') && (document.querySelector('.scr.on, .screen.on').id), (document.getElementById('oot-twin') || {}).outerHTML, (document.getElementById('oot-vote-strip') || {}).outerHTML]))); throw e; });
  assert.equal(flat(await samPill.innerText()), 'REHEARSAL VOTE 2 dates to choose from Waiting on Dana, Ed and Jo');
  R.say(sam, 'stays');
  await RR.along(sam, 'stays', [[samPill, 'vote']]);
  R.say(sam, 'stays2');
  // Review r2 (Dec 18): a ring round the "Waiting on" line alone covered the line above it; the whole tile is ringed.
  await RR.along(sam, 'stays2', [[samPill, 'waiting']], 200);   // NO DEAD AIR: Pat's footage follows straight on
  R.seg.end(g, sam);

  // Off camera: Ed, Jo and Dana answer on their own phones; Tuesday works for everyone. Each phone (no video) is
  // opened only now, after Sam's footage, signs in through the app, votes, and closes (VIDEO-DRIFT: less load).
  for (const [k, answers] of [['ed', ['yes', 'yes']], ['jo', ['maybe', 'yes']], ['dana', ['no', 'yes']]]) {
    const s = await J.phone('vote-' + k, [], init, CTX2);
    await signInOff(J, s.page, CAST[k].email);
    await voteOff(s.page, answers);
    await s.ctx.close();
  }

  // ── Pat confirms. ──
  // Off camera, before Pat's footage starts: Pat is on Home, and the votes have reached Pat's phone (no dead air waiting).
  await J.closeOverlays(p).catch(() => {});
  await J.openTab(p, 'home', '#oot-twin .oot-pill-reh');
  const patPill = p.locator('#oot-twin .oot-pill-reh[data-state="vote"]');
  await p.waitForFunction(() => { const b = document.querySelector('#oot-twin .oot-pill-reh[data-state="vote"]'); return !!b && b.getAttribute('data-kind') === 'ready'; }, null, { timeout: 15000 });
  assert.equal(flat(await patPill.innerText()), 'REHEARSAL VOTE 2 dates to choose from All in · pick the date');
  if (RECORD) await p.waitForTimeout(1500);
  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);
  // REQUEST 225: once everyone has answered, Pat's Home says so on the rehearsal pill; one tap opens the answers.
  R.say(pat, 'ready');
  await RR.along(pat, 'ready', [[patPill, 'pick the date']]);
  R.say(pat, 'dots2');
  await P.quick(pat, patPill);
  await p.waitForSelector('#reh-sheet[data-status-sheet="1"] .reh-card');
  const optRows = p.locator('#reh-sheet .reh-card .reh-opt');
  const grp = (i, k) => optRows.nth(i).locator(`.reh-opt-group[data-answer="${k}"]`);
  const names = async (i, k) => (await grp(i, k).locator('.reh-person').allInnerTexts()).map(flat).sort();
  assert.match(flat(await optRows.nth(0).locator('.reh-opt-label').innerText()), new RegExp('^' + MON.pretty));
  // What the line says is what's on screen: Sam and Dana can't, Jo is a maybe.
  assert.deepEqual([await names(0, 'no'), await names(0, 'maybe')], [['Dana', 'Sam'], ['Jo']], 'Monday: who can\'t and who might');
  R.say(pat, 'thu');
  await P.show(pat, optRows.nth(0));   // review r1: the whole Monday block (Can't and Maybe both), not one row
  R.say(pat, 'thu2');
  await P.show(pat, optRows.nth(0).locator('.reh-opt-tally'));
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
  const evs = Object.values(await listDocs(testEnv, `bands/${B}/events`)).filter((e) => e.type === 'rehearsal');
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
