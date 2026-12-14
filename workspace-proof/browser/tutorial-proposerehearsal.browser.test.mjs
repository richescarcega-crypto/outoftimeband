// Browser story TUT-R (VID-4d): the lesson "Find a rehearsal date everyone can make", on two phones.
// Pat leads Harbor Street Band; Sam plays in it. Pat: Calendar ⋮ → New rehearsal proposal → name, place, two dates →
// Post proposal. Sam: Home → 1 rehearsal response needed → Vote → Thursday Can't, Saturday Yes → Save vote. Pat:
// Calendar ⋮ → Rehearsal proposals (1 ready to confirm) → the proposal → Confirm rehearsal → Saturday → Confirm
// rehearsal. Sam: Home shows NEXT REHEARSAL with Saturday's date and 7:00 PM.
//
// It also proves REH-CUE: Home's "1 rehearsal response needed" was 11px tall and under the header row, so a tap on
// it did nothing (and in a band it now opens the proposal waiting for the vote); REH-TITLE: a new proposal's title was
// prefilled with "Rehearsal", so a typed name became "Run-through for Pier StreetRehearsal"; and REH-TIME: a confirmed rehearsal keeps its proposal's 24-hour times ("19:00"); Home showed
// "Sat, Dec 12 · 19:00" while the proposal said 7:00 PM. Home now reads 7:00 PM too. REH-SELF: Pat's own phone
// announced "New rehearsal" for the rehearsal Pat had just confirmed. CONFIRM-ICON: Confirm rehearsal? showed a bin.
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/propose-rehearsal/ and tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation link is handed from Pat's phone to Sam's by the test (a person would text it), off camera;
//   - the band-start approval is off for Pat (composeBrowserRules default; the gate itself is proved in R24 and UPG6);
//   - whether a tap on the Home cue reaches it is read in the page (page.evaluate, elementFromPoint);
//   - each date and time is filled in directly (a phone opens its own date and time pickers);
//   - footage only: tap rings, the gold outline and the name labels (tutorial-kit.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, bandArt, FOOTAGE, cut, flat } from './tutorial-kit.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('propose-rehearsal');
const BAND = 'Harbor Street Band';
const TITLE = 'Run-through for Pier Street';
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const pretty = (d) => DAYS[d.getDay()] + ', ' + MON[d.getMonth()] + ' ' + d.getDate();
/** The next date on or after `from` that falls on weekday `wd` (0 = Sunday). */
const nextDay = (from, wd) => { const d = new Date(from); d.setDate(d.getDate() + ((wd - d.getDay() + 7) % 7)); return d; };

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

test('TUT-R Find a rehearsal date: Pat proposes two dates, Sam votes from Home, Pat confirms the one that works, Sam\'s Home shows it at 7:00 PM', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L);
  // A Thursday and the Saturday after it, at least three days out (the narration names them).
  const thu = nextDay(new Date(Date.now() + 3 * 864e5), 4), sat = new Date(thu.getTime() + 2 * 864e5);
  // Off camera: Pat's band and Sam's invitation, through the app's own screens.
  const pat = await J.phone('TUTR-pat', [], RECORD ? FOOTAGE : null, L.VCTX);
  pat.t0 = Date.now();   // its recording starts with its page
  const p = pat.page;
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  await bandArt(J, pat.page);   // off camera: the band's logo and Home photo, through the app's pickers
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const link = await J.inviteLink(p);
  const sam = await J.phone('TUTR-sam', [], RECORD ? FOOTAGE : null, L.VCTX);
  sam.t0 = Date.now();
  const sp = sam.page;
  await J.join(sam, link, 'Sam Okafor', 'sam@example.test', BAND);
  await J.openTab(sp, 'home', '#home-menu-btn');
  await J.openTab(p, 'cal', '#calendar-hero');
  // Off camera: the 6-second welcome toast from starting the band has finished (Sam joined faster than a real bandmate would).
  if (RECORD) await p.waitForTimeout(6500);

  // ── Pat proposes. ──
  let g = R.seg.start(pat, 'pat');
  R.say(pat, 'propose');
  await R.quick(pat, p.locator('#cal-viewbar .cal-more'));
  const np = p.locator('#cal-more-menu [data-k="newprop"]');
  await np.waitFor({ state: 'visible', timeout: 10000 });
  await R.settle();
  R.say(pat, 'propose2');
  await R.tap(pat, np, 'New rehearsal proposal', 0.9, np.locator('.songs-sheet-btn-label'));
  await p.waitForSelector('#reh-sheet .reh-field-title');
  await R.settle();
  R.say(pat, 'dates');
  // REH-TITLE: the title starts empty, with Rehearsal as its placeholder (it was a value, and typing went in front of it).
  assert.deepEqual([await p.inputValue('#reh-sheet .reh-field-title'), await p.getAttribute('#reh-sheet .reh-field-title', 'placeholder')], ['', 'Rehearsal']);
  await R.type(pat, '#reh-sheet .reh-field-title', TITLE);
  await R.type(pat, '#reh-sheet .reh-field-location', 'The Garage, 12 Elm Street');
  const rows = p.locator('#reh-sheet .reh-date-row');
  for (const [i, d] of [[0, thu], [1, sat]]) {
    if (i === 1) {
      await R.settle();
      R.say(pat, 'dates2');
      await R.tap(pat, p.locator('#reh-sheet .reh-add-date'), 'Add another date', 0.9);
      await rows.nth(1).waitFor({ state: 'visible', timeout: 10000 });
      await R.settle();
      R.say(pat, 'post');
    }
    await rows.nth(i).scrollIntoViewIfNeeded();
    await rows.nth(i).locator('.reh-date').fill(ymd(d));
    await rows.nth(i).locator('.reh-startTime').fill('19:00');
    await rows.nth(i).locator('.reh-endTime').fill('21:00');
    await R.hold(pat, 600);
  }
  await R.tap(pat, '#reh-sheet .reh-save-proposal', 'Post proposal', 0.95);
  await waitForToast(p, (t) => t.text === 'Proposal posted');
  await R.settle();
  R.seg.end(g, pat);
  if (await p.locator('#proposals-list .r828-proposal-close-btn').isVisible()) await p.click('#proposals-list .r828-proposal-close-btn');

  // ── Sam votes, from Home. ──
  g = R.seg.start(sam, 'sam');
  R.say(sam, 'vote');
  const cue = sp.locator('#home-proposal-micro-cue');
  await cue.waitFor({ state: 'visible', timeout: 15000 });
  assert.equal(flat(await cue.innerText()), '1 rehearsal response needed');
  // REH-CUE: the line is a thumb-sized target, and a tap on it reaches it (the header row used to take it).
  const box = await cue.boundingBox();
  assert.ok(box.height >= 36, 'the cue is ' + box.height + 'px tall');
  assert.equal(await sp.evaluate(({ x, y }) => !!document.elementFromPoint(x, y).closest('#home-proposal-micro-cue'), { x: box.x + box.width / 2, y: box.y + box.height / 2 }), true, 'a tap on it reaches it');
  await R.quick(sam, cue);
  await sp.waitForSelector('#reh-sheet[data-status-sheet="1"] .reh-card');
  assert.match(flat(await sp.innerText('#reh-sheet')), new RegExp(TITLE + ' NEEDS YOUR VOTE The Garage, 12 Elm Street · Proposed by Pat Rivera'));
  const vote = sp.locator('#reh-sheet .reh-card button', { hasText: /Vote$/ }).first();
  await R.settle();
  R.say(sam, 'vote2');
  await R.tap(sam, vote, 'Vote', 0.95);
  await sp.waitForSelector('#reh-sheet .reh-vote-row');
  await R.settle();
  R.say(sam, 'answer');
  const vr = sp.locator('#reh-sheet .reh-vote-row');
  assert.match(flat(await vr.nth(0).innerText()), new RegExp('^' + pretty(thu) + ' · 7:00 PM–9:00 PM'));
  assert.match(flat(await vr.nth(1).innerText()), new RegExp('^' + pretty(sat) + ' · 7:00 PM–9:00 PM'));
  const no = vr.nth(0).locator('.reh-answer[data-answer="no"]');
  assert.equal(flat(await no.innerText()).replace(/^\W+/, ''), "Can't");
  await R.quick(sam, no);
  await R.settle();
  R.say(sam, 'answer2');
  await R.quick(sam, vr.nth(1).locator('.reh-answer[data-answer="yes"]'));
  await R.settle();
  R.say(sam, 'answer3');
  await R.tap(sam, '#reh-sheet .reh-save-vote', 'Save vote', 0.95);
  await sp.waitForFunction(() => /2 of 2 responded/.test((document.getElementById('reh-sheet') || {}).innerText || ''), null, { timeout: 15000 });
  await R.settle();
  R.seg.end(g, sam);
  await sp.locator('#reh-sheet button[aria-label^="Close"]').first().click();   // off camera: Sam closes the sheet

  // ── Pat confirms. ──
  g = R.seg.start(pat, 'pat');
  R.say(pat, 'ready');
  await R.quick(pat, p.locator('#cal-viewbar .cal-more'));
  const pl = p.locator('#cal-more-menu [data-k="proposals"]');
  await pl.waitFor();
  // A button with a note under it: it starts with its name, and the note says one is ready.
  assert.match(flat(await pl.innerText()), /^\W*Rehearsal proposals 1 ready to confirm · 1 open · history$/);
  await R.settle();
  R.say(pat, 'ready2');
  await R.tap(pat, pl, null, 0.9);
  await p.waitForSelector('#proposals-list .reh-open-status');
  const ready = p.locator('#proposals-list .reh-ready').first();
  assert.match(flat(await ready.innerText()), /Ready to confirm/);
  await R.show(pat, ready, 0.95);
  await R.settle();
  R.say(pat, 'confirm');
  await R.quick(pat, p.locator('#proposals-list .reh-open-status').first());
  await p.waitForSelector('#reh-sheet[data-status-sheet="1"] .reh-card');
  const conf = p.locator('#reh-sheet .reh-card button', { hasText: /Confirm rehearsal$/ }).first();
  await R.settle();
  R.say(pat, 'confirm2');
  await R.tap(pat, conf, 'Confirm rehearsal', 0.35);
  await p.waitForSelector('#reh-sheet .reh-confirm-option');
  const opt = p.locator('#reh-sheet .reh-confirm-option').nth(1);
  assert.match(flat(await opt.innerText()), new RegExp(pretty(sat) + ' · 7:00 PM–9:00 PM 2 yes'));
  await R.settle();
  R.say(pat, 'confirm3');
  await R.quick(pat, opt);
  const go = p.locator('#app-confirm-ok');
  await go.waitFor({ state: 'visible' });
  assert.match(flat(await p.innerText('#app-confirm-modal, .app-confirm, body')), new RegExp('Confirm rehearsal\\? ' + pretty(sat) + ' · 7:00 PM–9:00 PM goes on the Calendar for the whole band'));
  assert.equal(await p.getAttribute('#app-confirm-icon svg path', 'd'), 'M9 16.2l-3.5-3.5L4 14.2l5 5 11-11-1.5-1.5z', 'a check, not a bin');
  await R.settle();
  R.say(pat, 'confirm4');
  await R.tap(pat, go, null, 0.75);
  await waitForToast(p, (t) => t.text === 'Rehearsal confirmed — added to the band\'s Calendar');
  // REH-SELF: no "New rehearsal" banner on Pat's own phone for the rehearsal Pat just confirmed.
  await p.waitForTimeout(1500);
  assert.equal(await p.locator('#app-banner:visible', { hasText: 'New rehearsal' }).count(), 0, 'no banner about my own rehearsal');
  await R.settle();
  R.seg.end(g, pat);

  // ── Sam's Home. ──
  g = R.seg.start(sam, 'sam');
  R.say(sam, 'home0');
  await R.quick(sam, sp.locator('#tb-home'));
  await R.settle();
  R.say(sam, 'home');
  const pill = sp.locator('#oot-twin .oot-pill-reh');
  await sp.waitForFunction(() => /NEXT REHEARSAL/.test((document.querySelector('#oot-twin .oot-pill-reh') || {}).innerText || ''), null, { timeout: 15000 });
  // REH-TIME: Home reads the same 12-hour time as the proposal (it showed "19:00").
  assert.equal(flat(await pill.innerText()), 'NEXT REHEARSAL ' + TITLE + ' ' + pretty(sat) + ' · 7:00 PM');
  assert.equal(await sp.locator('#home-proposal-micro-cue').isVisible(), false, 'no response is needed any more');
  await R.show(sam, pill, 0.95);
  await R.settle();
  await R.closing(sam, 'later');
  R.seg.end(g, sam);
  R.allQuotedChecked();

  // What it left behind: one rehearsal on the Calendar, on Saturday, and the proposal confirmed for it.
  const evs = Object.values(await listDocs(testEnv, `bands/${B}/events`)).filter((e) => e.type === 'rehearsal');
  assert.deepEqual(evs.map((e) => [e.title, e.date]), [[TITLE, ymd(sat)]]);
  const props = Object.values(await listDocs(testEnv, `bands/${B}/proposals`));
  assert.deepEqual(props.map((x) => x.status), ['confirmed']);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) cut(L, { pat: vp, sam: vs }, R.cues, R.segs);
});
