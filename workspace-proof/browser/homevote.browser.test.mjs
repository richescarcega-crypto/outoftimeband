// Browser story test: REHEARSAL-VOTE-HOME (request 225, Rich, Dec 14). An open rehearsal vote stays in view on every
// bandmate's Home, not only in Calendar ⋮: who still owes a vote is prompted, a bandmate who already voted sees who the
// band is waiting on, and once everyone has answered the proposer is told to pick the date. With a rehearsal already
// booked, the vote shows as a strip under the pills.
// Fictional band "Fictional Fridays": Pat (owner, proposes), Dana and Sam (members). Galaxy width (412 × 770).
//
// Each person does what they would on their own phone: Calendar ⋮ → New rehearsal proposal; Home's rehearsal pill
// or strip → the proposal's status → Vote; Confirm.
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; phones are emulated with Playwright, each its own browser context;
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
  assert.match(flat(await page.locator(where === 'pill' ? '#oot-twin .oot-pill-reh' : '#oot-vote-strip').innerText()), /Your vote needed/);
}
async function vote(page, answer) {
  await page.waitForSelector('#reh-sheet[data-status-sheet="1"] .reh-card');
  await page.locator('#reh-sheet .reh-card [data-reh-action="vote"]').click();
  await page.waitForSelector('#reh-sheet .reh-vote-row');
  await page.locator('#reh-sheet .reh-vote-row').first().locator(`.reh-answer[data-answer="${answer}"]`).click();
  await page.click('#reh-sheet .reh-save-vote');
  await page.waitForSelector('#reh-sheet[data-status-sheet="1"] .reh-card');
}
async function propose(page, title, date) {
  await J.openTab(page, 'cal', '#calendar-hero');
  await page.click('#cal-viewbar .cal-more');
  await page.click('#cal-more-menu [data-k="newprop"]');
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

test('HV1 an open rehearsal vote on every Home: Dana is asked for her vote from the pill; after voting she sees who the band is waiting on; once all have answered Pat is told to pick the date and the others that Pat picks it; with a rehearsal booked a second vote shows as a strip under the pills, both themes', async () => {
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

  // 1. Pat proposes one date (Calendar ⋮ → New rehearsal proposal).
  await propose(p, 'Winter Set Run-through', A);

  // 2. Dana's Home: the rehearsal pill is now the vote, and it asks for hers (red: it needs her).
  assert.equal(await homeSays(dp, '#oot-twin .oot-pill-reh', `REHEARSAL VOTE ${whenA} Your vote needed`, 'dana owes'), `REHEARSAL VOTE ${whenA} Your vote needed`);
  assert.equal(await pill(dp).getAttribute('data-kind'), 'owe');
  assert.equal(await dp.locator('#oot-vote-strip').count(), 0, 'no strip: the pill itself carries the vote');
  await oneAsk(dp, 'pill');
  const hh = await dp.evaluate(() => ['.oot-pill-reh', '.oot-pill-gig'].map((c) => Math.round(document.querySelector('#oot-twin ' + c).getBoundingClientRect().height)));
  assert.ok(hh[0] <= hh[1] + 2, 'the vote pill is no taller than the gig pill: ' + hh);
  await shots(dp, 'hv1-a-dana-vote-needed');
  // Pat (proposer, already in with his own Yes) sees who the band is waiting on.
  assert.equal(await homeSays(p, '#oot-twin .oot-pill-reh', `REHEARSAL VOTE ${whenA} Waiting on Dana and Sam`, 'pat waits'), `REHEARSAL VOTE ${whenA} Waiting on Dana and Sam`);
  // HOME-VOTE-TWICE: the leader's Home is as before: nothing asks him to vote, and nothing is hidden from him.
  assert.equal(await p.evaluate(() => document.body.classList.contains('oot-vote-cue-aside')), false, 'Pat owes no vote: the cue isn\'t set aside on his phone');   // read-only probe
  assert.equal(await p.locator('#home-proposal-micro-cue').isVisible(), false);

  // 3. Dana taps the pill: the proposal's status opens; she votes Yes.
  await pill(dp).click();
  await vote(dp, 'yes');
  assert.equal(await homeSays(dp, '#oot-twin .oot-pill-reh', `REHEARSAL VOTE ${whenA} Waiting on Sam`, 'dana voted'), `REHEARSAL VOTE ${whenA} Waiting on Sam`);
  assert.equal(await pill(dp).getAttribute('data-kind'), 'wait');
  await shots(dp, 'hv1-b-dana-waiting-on-sam');

  // 4. Sam votes from his Home too. Everyone has answered: Pat picks the date; Dana and Sam are told so.
  await homeSays(sp, '#oot-twin .oot-pill-reh', `REHEARSAL VOTE ${whenA} Your vote needed`, 'sam owes');
  await pill(sp).click();
  await vote(sp, 'maybe');
  assert.equal(await homeSays(p, '#oot-twin .oot-pill-reh', `REHEARSAL VOTE ${whenA} All in · pick the date`, 'pat ready'), `REHEARSAL VOTE ${whenA} All in · pick the date`);
  assert.equal(await pill(p).getAttribute('data-kind'), 'ready');
  await shots(p, 'hv1-c-pat-pick-the-date');
  assert.equal(await homeSays(dp, '#oot-twin .oot-pill-reh', `REHEARSAL VOTE ${whenA} All in · Pat picks`, 'dana done'), `REHEARSAL VOTE ${whenA} All in · Pat picks`);

  // 5. Pat taps the pill and confirms the date: it's booked, and Home shows the rehearsal (no vote).
  await pill(p).click();
  await p.waitForSelector('#reh-sheet[data-status-sheet="1"] .reh-card');
  await p.locator('#reh-sheet .reh-card [data-reh-action="confirm"]').click();
  await p.waitForSelector('#reh-sheet .reh-confirm-option');
  await p.locator('#reh-sheet .reh-confirm-option').first().click();
  if (await p.locator('#reh-sheet .reh-confirm-go, #app-confirm-ok').first().isVisible().catch(() => false)) await p.locator('#reh-sheet .reh-confirm-go, #app-confirm-ok').first().click();
  await waitForToast(p, (x) => /confirmed|Calendar/i.test(x.text), 15000);
  const booked = await homeSays(dp, '#oot-twin .oot-pill-reh', `NEXT REHEARSAL Winter Set Run-through ${dayShort(A)} · 7:00 PM`, 'booked');
  assert.match(booked, /^NEXT REHEARSAL Winter Set Run-through /);
  assert.equal(await dp.locator('#oot-vote-strip').count(), 0, 'nothing open: no strip');

  // 6. A second proposal while that one is booked: the pill keeps the booked rehearsal; the vote is a strip under it.
  await propose(p, 'Spring Set Run-through', B);
  assert.equal(await homeSays(dp, '#oot-vote-strip', `🗳 REHEARSAL VOTE ${whenB} Your vote needed · 1 of 3 answered`, 'strip'), `🗳 REHEARSAL VOTE ${whenB} Your vote needed · 1 of 3 answered`);
  assert.equal(await dp.locator('#oot-vote-strip').getAttribute('data-kind'), 'owe');
  await oneAsk(dp, 'strip');
  assert.match(flat(await pill(dp).innerText()), /^NEXT REHEARSAL Winter Set Run-through/);
  const box = await dp.evaluate(() => { const t = document.getElementById('oot-twin').getBoundingClientRect(), s = document.getElementById('oot-vote-strip').getBoundingClientRect(); return { gap: Math.round(s.top - t.bottom), w: Math.round(s.width), tw: Math.round(t.width) }; });
  assert.ok(box.gap >= 0 && box.gap <= 8 && Math.abs(box.w - box.tw) <= 1, 'the strip sits right under the pills, as wide: ' + JSON.stringify(box));
  await shots(dp, 'hv1-d-dana-strip-under-booked');
  await dp.click('#oot-vote-strip');
  await vote(dp, 'yes');
  await home(dp);
  await dp.waitForFunction(() => !document.body.classList.contains('oot-vote-cue-aside'), null, { timeout: 15000 });   // read-only probe: she has voted, so nothing is set aside
  assert.equal(await homeSays(dp, '#oot-vote-strip', `🗳 REHEARSAL VOTE ${whenB} 2 of 3 answered · waiting on Sam`, 'strip voted'), `🗳 REHEARSAL VOTE ${whenB} 2 of 3 answered · waiting on Sam`);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  for (const ph of [pat, dana, sam]) await ph.ctx.close();
});
