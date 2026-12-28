// Browser story test: REHEARSAL-VOTE-HOME (request 225, Rich, Dec 14). An open rehearsal vote stays in view on every
// bandmate's Home, not only in Calendar ⋮. Since REH-VOTE-HOME-CARD (Dec 26) the ask itself is Home's blue rehearsal
// vote card (rehvotecard.browser.test.mjs walks it); this file proves what the small tile and the strip still show:
// a bandmate a day after voting reads their own answer in the tile; once everyone has answered the others are told
// the proposer picks the date; with a rehearsal already booked, the vote shows as a strip under the pills.
// Fictional band "Fictional Fridays": Pat (owner, proposes), Dana and Sam (members). Galaxy width (412 × 770).
//
// Each person does what they would on their own phone: Calendar ⋮ → Rehearsal proposals → + New proposal; Home's rehearsal card
// (Yes / Maybe; the leader's card opens the proposal); the tile or strip → the proposal's status → Vote; Confirm.
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; phones are emulated with Playwright, each its own browser context;
//   - "a day later" sets Dana's phone clock ahead (Playwright's clock) and reopens the app;
//   - the light-theme pictures flip body.light with page.evaluate (screenshots only; nothing is asserted from them).
//   - HOME-VOTE-TWICE's checks read the page with page.evaluate (body class, NEEDS YOU's list): read-only probes that
//     change nothing; every action is still a tap.
// Screenshots: OOT_WRITE_HOMEVOTE_SAMPLES=1 writes them to docs/audit/2026-11-29-app-audit/samples/homevote/.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_WRITE_HOMEVOTE_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'homevote') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-homevote-'));

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  fs.mkdirSync(OUT, { recursive: true });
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

const flat = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const plus = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const dayShort = (d) => d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const hideToast = (page) => page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
/** Dark and light pictures of Home's top (light: SHORTCUT, body.light flipped for the picture only). */
async function shots(page, name) {
  await hideToast(page); await page.waitForTimeout(300);
  for (const light of [false, true]) {
    await page.evaluate((l) => document.body.classList.toggle('light', l), light);
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT, name + (light ? '-light' : '-dark') + '.png') });
  }
  await page.evaluate(() => document.body.classList.remove('light'));
}
const pill = (page) => page.locator('#oot-twin .oot-pill-reh');
async function home(page) {
  if (await page.locator('#reh-sheet').count()) await page.click('#reh-sheet button[aria-label="Close"]');
  await J.openTab(page, 'home', '#oot-twin .oot-pill-reh');
}
/** Wait until Home's rehearsal pill (or the strip) reads `want`; returns its text. */
async function homeSays(page, sel, want, label) {
  await home(page);
  const loc = page.locator(sel);
  await page.waitForFunction(([s, w]) => { const e = document.querySelector(s); return !!e && e.innerText.replace(/\s+/g, ' ').trim() === w; }, [sel, want], { timeout: 15000 })
    .catch(async (e) => { console.log(label, JSON.stringify(flat(await loc.innerText().catch(() => '(none)')))); throw e; });
  return flat(await loc.innerText());
}
/** HOME-VOTE-TWICE (audit Dec 25): Home asks for the vote once, on the REHEARSAL VOTE row; the older "1 rehearsal
 *  response needed" cue over the logo steps aside, and NEEDS YOU doesn't count it. */
async function oneAsk(page, where) {
  await page.waitForFunction(() => document.body.classList.contains('oot-vote-cue-aside'), null, { timeout: 15000 });   // read-only probe
  assert.equal(await page.locator('#home-proposal-micro-cue').isVisible(), false, where + ': the vote is asked once, not twice');
  const needs = page.locator('#oot-home-needs');
  if (await needs.count()) assert.doesNotMatch(flat(await needs.innerText()), /rehearsal/i, where + ': NEEDS YOU doesn\'t count the vote a second time');
  const shown = await page.evaluate(() => (window._ootHomeNeeds ? window._ootHomeNeeds.shown().map((x) => x.src.id) : []));   // read-only probe
  assert.equal(shown.includes('home-proposal-micro-cue'), false, where + ': not counted in NEEDS YOU');
  assert.match(flat(await page.locator('#home-rehvote').innerText()), /^Rehearsal vote — can you make it\? Vote needed/, where + ': the card asks');
  assert.equal(await page.locator('#oot-twin .oot-pill-vote').count() + await page.locator('#oot-vote-strip').count(), 0, where + ': no REHEARSAL VOTE tile or strip while the card asks');
}
/** Home's rehearsal card in `mode`. */
async function cardIs(page, mode) {
  await home(page);
  await page.waitForSelector(`#home-rehvote[data-mode="${mode}"]:not([hidden])`, { timeout: 15000 });
}
/** Reopen the app with the phone's clock `hours` ahead of the real one (SHORTCUT: time passing). */
async function later(s, hours) {
  await s.ctx.clock.setSystemTime(new Date(Date.now() + hours * 3600e3));
  await s.page.reload(); await J.homeShows(s.page, 'Fictional Fridays');
}
async function propose(page, title, date) {
  await J.openTab(page, 'cal', '#calendar-hero');
  await page.click('#cal-viewbar .cal-more');
  await page.click('#cal-more-menu [data-k="proposals"]'); await page.click('#proposals-list .r828-proposal-add-btn');   // CAL-MENU-ONE-ROW: + New proposal tops the list
  await page.waitForSelector('#reh-sheet .reh-field-title');
  await page.fill('#reh-sheet .reh-field-title', title);
  const row = page.locator('#reh-sheet .reh-date-row').first();
  await row.locator('.reh-date').fill(ymd(date));
  await row.locator('.reh-startTime').fill('19:00');
  await row.locator('.reh-endTime').fill('21:00');
  await page.click('#reh-sheet .reh-save-proposal');
  await waitForToast(page, (t) => t.text.includes('Proposal posted'));
  if (await page.locator('#proposals-list .r828-proposal-close-btn').isVisible()) await page.click('#proposals-list .r828-proposal-close-btn');
}

test('HV1 an open rehearsal vote on every Home: the card asks Dana and Sam; a day after voting Dana\'s tile reads her answer, then that Pat picks the date; with a rehearsal booked a second vote shows as a strip under the pills, both themes', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('HV1-pat', [], null, CTX);
  await J.startBand(pat, 'Pat', 'pat@example.test', 'Fictional Fridays');
  const dana = await J.phone('HV1-dana', [], null, CTX);
  await J.join(dana, await J.inviteLink(pat.page), 'Dana', 'dana@example.test', 'Fictional Fridays');
  const sam = await J.phone('HV1-sam', [], null, CTX);
  await J.join(sam, await J.inviteLink(pat.page), 'Sam', 'sam@example.test', 'Fictional Fridays');
  const p = pat.page, dp = dana.page, sp = sam.page;
  const A = plus(new Date(new Date().setHours(12, 0, 0, 0)), 6), B = plus(A, 7);
  const whenA = dayShort(A) + ' · 7:00 PM', whenB = dayShort(B) + ' · 7:00 PM';

  // Nothing booked, nothing proposed: the pill's empty state reads "+ Plan a rehearsal" (renamed from "+ Plan one in Calendar").
  await home(dp);
  assert.equal(await homeSays(dp, '#oot-twin .oot-pill-reh', 'NO REHEARSAL Nothing booked + Plan a rehearsal', 'empty'), 'NO REHEARSAL Nothing booked + Plan a rehearsal');

  // 1. Pat proposes one date (Calendar ⋮ → Rehearsal proposals → + New proposal).
  await propose(p, 'Winter Set Run-through', A);

  // 2. Dana's Home: the card asks for her vote; the pill points up to it (no red tile, no strip).
  await cardIs(dp, 'owe');
  assert.equal(await homeSays(dp, '#oot-twin .oot-pill-reh', 'NO REHEARSAL YET Voting on 1 date 1 of 3 answered · see above', 'dana owes'), 'NO REHEARSAL YET Voting on 1 date 1 of 3 answered · see above');
  await oneAsk(dp, 'card');
  await shots(dp, 'hv1-a-dana-vote-needed');
  // Pat (proposer, already in with his own Yes) sees who the band is waiting on, on his card.
  await cardIs(p, 'lead');
  assert.match(flat(await p.locator('#home-rehvote').innerText()), /^Rehearsal vote · 1 of 3 answered .* Still to answer: Dana and Sam Nudge Dana and Sam$/);
  // HOME-VOTE-TWICE: the leader's Home is as before: nothing asks him to vote, and nothing is hidden from him.
  assert.equal(await p.evaluate(() => document.body.classList.contains('oot-vote-cue-aside')), false, 'Pat owes no vote: the cue isn\'t set aside on his phone');   // read-only probe
  assert.equal(await p.locator('#home-proposal-micro-cue').isVisible(), false);

  // 3. Dana votes Yes on her card. A day later the card has folded into the tile, which reads her answer.
  await dp.click('#home-rehvote .rvc-ans[data-answer="yes"]');
  await cardIs(dp, 'voted');
  await later(dana, 25);
  await home(dp);
  assert.equal(await homeSays(dp, '#oot-twin .oot-pill-reh', `REHEARSAL VOTE ${whenA} You said Yes · 2 of 3 answered`, 'dana voted'), `REHEARSAL VOTE ${whenA} You said Yes · 2 of 3 answered`);
  assert.equal(await pill(dp).getAttribute('data-kind'), 'wait');
  const hh = await dp.evaluate(() => ['.oot-pill-reh', '.oot-pill-gig'].map((c) => Math.round(document.querySelector('#oot-twin ' + c).getBoundingClientRect().height)));
  assert.ok(hh[0] <= hh[1] + 2, 'the vote tile is no taller than the gig pill: ' + hh);
  await shots(dp, 'hv1-b-dana-said-yes');

  // 4. Sam votes from his card too. Everyone has answered: Pat's card says so; Dana's tile says Pat picks.
  await cardIs(sp, 'owe');
  await sp.click('#home-rehvote .rvc-ans[data-answer="maybe"]');
  await cardIs(sp, 'voted');
  await cardIs(p, 'lead');
  await p.waitForFunction(() => /Everyone has answered: confirm a date\./.test(document.getElementById('home-rehvote').innerText), null, { timeout: 15000 });
  assert.equal(await p.locator('#home-rehvote .rvc-nudge').count(), 0, 'nobody left to nudge');
  await shots(p, 'hv1-c-pat-pick-the-date');
  assert.equal(await homeSays(dp, '#oot-twin .oot-pill-reh', `REHEARSAL VOTE ${whenA} All in · Pat picks`, 'dana done'), `REHEARSAL VOTE ${whenA} All in · Pat picks`);

  // 5. Pat taps the card (REH-CARD-TAP) and confirms the date: it's booked, and Home shows the rehearsal (no vote).
  await p.click('#home-rehvote .rvc-what');
  await p.waitForSelector('#reh-sheet[data-status-sheet="1"] .reh-card');
  await p.locator('#reh-sheet .reh-card [data-reh-action="confirm"]').click();
  await p.waitForSelector('#reh-sheet .reh-confirm-option');
  await p.locator('#reh-sheet .reh-confirm-option').first().click();
  if (await p.locator('#reh-sheet .reh-confirm-go, #app-confirm-ok').first().isVisible().catch(() => false)) await p.locator('#reh-sheet .reh-confirm-go, #app-confirm-ok').first().click();
  await waitForToast(p, (x) => /confirmed|Calendar/i.test(x.text), 15000);
  const booked = await homeSays(dp, '#oot-twin .oot-pill-reh', `NEXT REHEARSAL Winter Set Run-through ${dayShort(A)} · 7:00 PM`, 'booked');
  assert.match(booked, /^NEXT REHEARSAL Winter Set Run-through /);
  assert.equal(await dp.locator('#oot-vote-strip').count(), 0, 'nothing open: no strip');
  assert.equal(await dp.locator('#home-rehvote:not([hidden])').count(), 0, 'nothing open: no card');

  // 6. A second proposal while that one is booked: the pill keeps the booked rehearsal; the card asks Dana.
  await propose(p, 'Spring Set Run-through', B);
  await cardIs(dp, 'owe');
  await oneAsk(dp, 'card, booked');
  assert.match(flat(await pill(dp).innerText()), /^NEXT REHEARSAL Winter Set Run-through/);
  await dp.click('#home-rehvote .rvc-ans[data-answer="yes"]');
  await cardIs(dp, 'voted');
  // A day after that vote (her clock is already a day on: two days on now), the vote shows as a strip under the pills.
  await later(dana, 50);
  await home(dp);
  await dp.waitForFunction(() => !document.body.classList.contains('oot-vote-cue-aside'), null, { timeout: 15000 });   // read-only probe: she has voted, so nothing is set aside
  assert.equal(await homeSays(dp, '#oot-vote-strip', `🗳 REHEARSAL VOTE ${whenB} You said Yes · 2 of 3 answered · waiting on Sam`, 'strip voted'), `🗳 REHEARSAL VOTE ${whenB} You said Yes · 2 of 3 answered · waiting on Sam`);
  assert.equal(await dp.locator('#oot-vote-strip').getAttribute('data-kind'), 'wait');
  const box = await dp.evaluate(() => { const t = document.getElementById('oot-twin').getBoundingClientRect(), s = document.getElementById('oot-vote-strip').getBoundingClientRect(); return { gap: Math.round(s.top - t.bottom), w: Math.round(s.width), tw: Math.round(t.width) }; });
  assert.ok(box.gap >= 0 && box.gap <= 8 && Math.abs(box.w - box.tw) <= 1, 'the strip sits right under the pills, as wide: ' + JSON.stringify(box));
  await shots(dp, 'hv1-d-dana-strip-under-booked');
  // The strip opens the proposal's status, as before.
  await dp.click('#oot-vote-strip');
  await dp.waitForSelector('#reh-sheet[data-status-sheet="1"] .reh-card');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  for (const ph of [pat, dana, sam]) await ph.ctx.close();
});
