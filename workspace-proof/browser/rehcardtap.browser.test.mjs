// Browser story test: REH-CARD-TAP (Dec 26, the bandleader on his Galaxy: "When I tap the rehearsal proposal. It's not
// [tappable] nothing opens up there's no way to delete it view it edit it", then: "I think we don't need the [See who's
// in] part I think we just need to be able to tap anywhere on that proposal and have that screen show up"). Home's blue
// rehearsal vote card opens the proposal wherever it is tapped (the title, the date, the names), the same screen
// "See who's in ›" opened; that row is gone. A › in the card's top line says it opens.
// Fictional band "The Lamplighters": Pat (owner, proposes) and Sam (member). Phone width 390 × 844.
//
//   RCT1 Pat starts the band; Sam joins with Pat's invite link. Pat proposes a rehearsal (Calendar ⋮ → Rehearsal
//        proposals → + New proposal). Pat's Home card ("Rehearsal vote · 1 of 2 answered", no "See who's in" row, a ›)
//        opens the proposal when he taps its title line, the date line or the names line; × and the phone's Back both
//        return to Home. From the card: ⋮ → Edit proposal → a new title → Save → the proposal, renamed → × → Home, the
//        card renamed. "Nudge Sam" still opens the Nudge sheet, not the proposal.
//   RCT2 Sam's phone: the card asks for his vote, with the same ›. Tapping the date line opens the same proposal: the
//        votes and Vote, but no ⋮ (no Edit, Re-propose or Cancel). Yes on the card votes without opening anything.
//        Tapping the card again: "Change vote".
//   RCT3 Pat, from Home: card → the red can (REH-DELETE) → Delete: the card leaves Pat's Home and Sam's.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; each phone is its own emulated browser context; the invite link is
//     handed from Pat's phone to Sam's by the test;
//   - the phone's Back button is Playwright's page.goBack() (the same history step Android's Back takes);
//   - the pictures hide the toast with page.evaluate (pictures only); the › check reads a computed style (read-only);
//     every action is a tap.
// Pictures: OOT_REHTAP_SHOTS=<dir> writes them (390 px, dark).

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const CTX = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const SHOTS = process.env.OOT_REHTAP_SHOTS || '';
const BAND = 'The Lamplighters';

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

const flat = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const plus = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const CARD = '#home-rehvote';
const STATUS = '#reh-sheet[data-status-sheet="1"] .reh-card';
const phoneBack = async (page) => { await page.goBack({ waitUntil: 'commit' }).catch(() => {}); await page.waitForTimeout(700); };

async function shot(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });   // pictures only
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(SHOTS, name + '.png') });
}
async function home(page) {
  if (await page.locator('#reh-sheet').count()) await page.click('#reh-sheet button[aria-label="Close"]');
  await J.openTab(page, 'home', '#oot-twin .oot-pill-reh');
}
async function cardMode(page, mode, label) {
  await home(page);
  await page.waitForFunction((m) => { const e = document.getElementById('home-rehvote'); if (m === null) return !e || e.hidden; return !!e && !e.hidden && e.getAttribute('data-mode') === m; }, mode, { timeout: 15000 })
    .catch(async (e) => { console.log(label, JSON.stringify(await page.evaluate(() => { const x = document.getElementById('home-rehvote'); return x ? [x.hidden, x.getAttribute('data-mode'), x.innerText] : 'none'; }))); throw e; });
}
/** The proposal's own status sheet is open, for `title`. */
async function opened(page, title, label) {
  await page.waitForSelector(STATUS, { timeout: 5000 }).catch((e) => { throw new Error(label + ': the proposal did not open. ' + e.message); });
  assert.equal(await page.getAttribute('#reh-sheet', 'data-sheet'), 'Proposal status', label);
  assert.equal(flat(await page.innerText('#reh-sheet .reh-card .reh-title')), title, label + ': that proposal');
}
/** Back on Home: no sheet, the card in view. */
async function onHome(page, label) {
  await page.waitForFunction(() => !document.getElementById('reh-sheet'), null, { timeout: 5000 });
  assert.ok(await page.locator('#sc-home').isVisible(), label + ': Home');
  assert.ok(await page.locator(CARD).isVisible(), label + ': the card');
}
/** The › in the card's top line: a named button, its › drawn by CSS (read-only probe). */
async function chevron(page, title) {
  assert.equal(await page.getAttribute(`${CARD} .rvc-k .rvc-go`, 'aria-label'), 'Open proposal: ' + title);
  assert.equal(await page.locator(`${CARD} .rvc-go`).evaluate((e) => getComputedStyle(e, '::before').content), '"›"');
}
async function propose(page, title, date, location) {
  await J.openTab(page, 'cal', '#calendar-hero');
  await page.click('#cal-viewbar .cal-more');
  await page.click('#cal-more-menu [data-k="proposals"]'); await page.click('#proposals-list .r828-proposal-add-btn');
  await page.waitForSelector('#reh-sheet .reh-field-title');
  await page.fill('#reh-sheet .reh-field-title', title);
  if (location) await page.fill('#reh-sheet .reh-field-location', location);
  const row = page.locator('#reh-sheet .reh-date-row').first();
  await row.locator('.reh-date').fill(ymd(date));
  await row.locator('.reh-startTime').fill('14:00');
  await row.locator('.reh-endTime').fill('17:00');
  await page.click('#reh-sheet .reh-save-proposal');
  await waitForToast(page, (t) => t.text.includes('Proposal posted'));
  if (await page.locator('#proposals-list .r828-proposal-close-btn').isVisible()) await page.click('#proposals-list .r828-proposal-close-btn');
}

let pat, sam;
const A = plus(new Date(new Date().setHours(12, 0, 0, 0)), 8);

test('RCT1 the bandleader taps anywhere on the Home card: the proposal opens; × and Back return to Home; he edits it from there; Nudge keeps its own job', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  pat = await J.phone('RCT-pat', [], null, CTX);
  await J.startBand(pat, 'Pat', 'pat@example.test', BAND);
  sam = await J.phone('RCT-sam', [], null, CTX);
  await J.join(sam, await J.inviteLink(pat.page), 'Sam', 'sam@example.test', BAND);
  const p = pat.page;
  for (const pg of [p, sam.page]) pg.on('dialog', (d) => d.dismiss().catch(() => {}));

  await propose(p, 'Winter Set Run-through', A, 'Amy and Jim’s');
  await cardMode(p, 'lead', 'pat lead');
  assert.match(flat(await p.innerText(CARD)), /^Rehearsal vote · 1 of 2 answered .* · Amy and Jim’s Still to answer: Sam Nudge Sam$/);
  assert.equal(await p.locator(`${CARD} .rvc-see, ${CARD} .rvc-open`).count(), 0, 'no "See who’s in" row: the card itself opens it');
  await chevron(p, 'Winter Set Run-through');
  await shot(p, '1-pat-home-card');

  // 1. The title line, as the bandleader tapped it.
  await p.tap(`${CARD} .rvc-k span`);
  await p.waitForTimeout(600);
  await shot(p, '2-pat-tapped-title');
  await opened(p, 'Winter Set Run-through', 'title line');
  assert.equal(await p.locator('#reh-sheet .reh-card .reh-more').count(), 1, 'the leader’s ⋮ (Edit, Re-propose, Cancel)');
  // × → Home.
  await p.tap('#reh-sheet button[aria-label="Close"]');
  await onHome(p, '×');

  // 2. The date line; the phone's Back → Home.
  await p.tap(`${CARD} .rvc-what`);
  await opened(p, 'Winter Set Run-through', 'date line');
  await phoneBack(p);
  await onHome(p, 'Back');

  // 3. The names line → ⋮ → Edit proposal → a new title → Save → the proposal, renamed → × → Home.
  await p.tap(`${CARD} .rvc-sub`);
  await opened(p, 'Winter Set Run-through', 'names line');
  await p.tap('#reh-sheet .reh-more');
  await shot(p, '3-pat-proposal-options');
  const menu = flat(await p.innerText('body > .oot-action-backdrop .reh-more-menu'));
  assert.match(menu, /Edit proposal/); assert.doesNotMatch(menu, /Cancel proposal|Delete/, 'REH-DELETE: the sheet’s can deletes, not its ⋮');
  assert.equal(await p.locator('#reh-sheet .oot-sheet-foot .reh-delete').count(), 1, 'the leader’s red can');
  await p.tap('body > .oot-action-backdrop .reh-more-menu [data-reh-action="edit"]');
  await p.waitForSelector('#reh-sheet .reh-save-proposal');
  await p.fill('#reh-sheet .reh-field-title', 'New Year Run-through');
  await p.tap('#reh-sheet .reh-save-proposal');
  if (await p.locator('#app-confirm').isVisible().catch(() => false)) await p.tap('#app-confirm-ok');
  await waitForToast(p, (t) => t.text.startsWith('Proposal updated'));
  await opened(p, 'New Year Run-through', 'after Save');
  await p.tap('#reh-sheet button[aria-label="Close"]');
  await onHome(p, 'after edit ×');
  await p.waitForFunction(() => /New Year Run-through/.test(document.getElementById('home-rehvote').getAttribute('aria-label') || ''), null, { timeout: 15000 });

  // 4. The › opens it; Nudge Sam opens the Nudge sheet, not the proposal.
  await p.tap(`${CARD} .rvc-go`);
  await opened(p, 'New Year Run-through', '›');
  await p.tap('#reh-sheet button[aria-label="Close"]');
  await onHome(p, '› ×');
  await p.tap(`${CARD} .rvc-nudge`);
  await p.waitForSelector('#reh-sheet .reh-remind-preview');
  assert.equal(await p.locator('#reh-sheet[data-status-sheet="1"]').count(), 0, 'Nudge opens the Nudge sheet, not the proposal');
  await p.tap('#reh-sheet button[aria-label="Close"]');
  await onHome(p, 'Nudge ×');
});

test('RCT2 the bandmate taps the same card: the proposal opens with the votes and Vote, but no Edit or Cancel; Yes on the card votes without opening it', async () => {
  const sp = sam.page;
  await cardMode(sp, 'owe', 'sam owes');
  await chevron(sp, 'New Year Run-through');
  await sp.tap(`${CARD} .rvc-what`);
  await opened(sp, 'New Year Run-through', 'sam date line');
  assert.equal(await sp.locator('#reh-sheet .reh-card .reh-more').count(), 0, 'no ⋮: no Edit or Re-propose for a bandmate');
  assert.equal(await sp.locator('#reh-sheet [data-reh-action="cancel"], #reh-sheet [data-reh-action="delete"], #reh-sheet [data-reh-action="edit"], #reh-sheet .reh-delete').count(), 0, 'and no Delete');
  assert.equal(flat(await sp.innerText('#reh-sheet .reh-card [data-reh-action="vote"]')), '🗳 Vote');
  await shot(sp, '4-sam-proposal');
  await sp.tap('#reh-sheet button[aria-label="Close"]');
  await onHome(sp, 'sam ×');
  await sp.tap(`${CARD} .rvc-go`);
  await opened(sp, 'New Year Run-through', 'sam ›');
  await phoneBack(sp);
  await onHome(sp, 'sam Back');
  // Yes on the card: the vote, nothing opens.
  await sp.tap(`${CARD} .rvc-ans[data-answer="yes"]`);
  await cardMode(sp, 'voted', 'sam voted');
  assert.equal(await sp.locator('#reh-sheet').count(), 0, 'voting from the card opens nothing');
  await chevron(sp, 'New Year Run-through');
  await sp.tap(`${CARD} .rvc-done`);
  await opened(sp, 'New Year Run-through', 'sam after voting');
  assert.equal(flat(await sp.innerText('#reh-sheet .reh-card [data-reh-action="vote"]')), '🗳 Change vote');
  await sp.tap('#reh-sheet button[aria-label="Close"]');
  await onHome(sp, 'sam × after voting');
});

test('RCT3 the bandleader deletes the proposal from the Home card: it leaves his Home and his bandmate’s', async () => {
  const p = pat.page, sp = sam.page;
  await cardMode(p, 'lead', 'pat lead again');
  await p.tap(`${CARD} .rvc-what`);
  await opened(p, 'New Year Run-through', 'before cancel');
  await p.tap('#reh-sheet .oot-sheet-foot .reh-delete');
  await p.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(await p.innerText('#app-confirm'), /Delete New Year Run-through\?/);
  await p.tap('#app-confirm-ok');
  const t = await waitForToast(p, (x) => x.text.startsWith('Proposal deleted'));
  assert.equal(t.text, 'Proposal deleted · it’s gone for the whole band');
  for (const pg of [p, sp]) await cardMode(pg, null, 'canceled');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  for (const ph of [pat, sam]) await ph.ctx.close();
});
