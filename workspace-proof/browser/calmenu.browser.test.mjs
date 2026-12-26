// Browser story test: CAL-MENU-ONE-ROW (approved Dec 26, the bandleader: "the calendar drop-down menu is much cleaner
// like that, make that change"). Calendar ⋮ has one row each: Rehearsal proposals and Gig offers. Each list has its
// own + New at the top, which opens the same form the removed "New rehearsal proposal" and "New gig offer" rows did.
// Fictional band "The Lamplighters": Pat (owner) and Sam (member). Phone width 390 × 844.
//
//   CALMENU1 Sam (a member) opens Calendar ⋮: Rehearsal proposals, Gig offers, Share band schedule, then Lessons and
//            feedback; no "New …" rows. Gig offers → an empty list that says how to start, with + New gig offer at the
//            top → the offer form → Post to the band. Pat's Home shows the offer.
//   CALMENU2 Pat (the bandleader) opens Calendar ⋮ → Rehearsal proposals → + New proposal at the top → the proposal
//            form → Post proposal. Sam's Home asks for his vote.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; each phone is its own emulated browser context; the invite link is
//     handed from Pat's phone to Sam's by the test;
//   - the light-theme pictures flip body.light with page.evaluate (pictures only; nothing is asserted from them);
//   - positions are read with page.evaluate (read-only probes); every action is a tap.
// Pictures: OOT_CALMENU_SHOTS=<dir> writes them (dark and light). OOT_CALMENU_BEFORE=1 takes only the menu pictures
// (used on the version before this change, for the before/after pair).

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const CTX = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const SHOTS = process.env.OOT_CALMENU_SHOTS || '';
const BEFORE = !!process.env.OOT_CALMENU_BEFORE;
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

/** Dark and light pictures of what is on screen (light: SHORTCUT, body.light flipped for the picture only). */
async function shots(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
  for (const light of [false, true]) {
    await page.evaluate((l) => document.body.classList.toggle('light', l), light);
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(SHOTS, `${name}-${light ? 'light' : 'dark'}.png`) });
  }
  await page.evaluate(() => document.body.classList.remove('light'));
}
async function openCalMenu(page) {
  await J.openTab(page, 'cal', '#calendar-hero');
  await page.click('#cal-viewbar .cal-more');
  await page.waitForSelector('#cal-more-menu .songs-sheet-btn');
}
const menuRows = (page) => page.$$eval('#cal-more-menu .songs-sheet-btn', (bs) => bs.map((b) => (b.querySelector('.songs-sheet-btn-label') || b).textContent.replace(/\s+/g, ' ').trim()));
/** The + New control is at the top of the list and in view (read-only probe). */
const topOfList = (page, sel, listSel) => page.evaluate(([s, l]) => {
  const b = document.querySelector(s), box = document.querySelector(l); if (!b || !box) return 'missing';
  const r = b.getBoundingClientRect(); if (!r.width || !r.height || r.top < 0 || r.bottom > innerHeight) return 'not in view: ' + JSON.stringify(r);
  const first = [...box.querySelectorAll('.reh-card, .gof-card')].find((c) => c.getClientRects().length);
  return first && first.getBoundingClientRect().top < r.top ? 'below a card' : 'ok';
}, [sel, listSel]);

let pat, sam;

test('CALMENU1 a member: Calendar ⋮ has one row each; Gig offers → + New gig offer → sends; the bandleader sees it', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  pat = await J.phone('CALMENU-pat', [], null, CTX);
  await J.startBand(pat, 'Pat', 'pat@example.test', BAND);
  sam = await J.phone('CALMENU-sam', [], null, CTX);
  await J.join(sam, await J.inviteLink(pat.page), 'Sam', 'sam@example.test', BAND);
  const p = pat.page, sp = sam.page;
  for (const pg of [p, sp]) pg.on('dialog', (d) => d.dismiss().catch(() => {}));

  await openCalMenu(sp);
  await shots(sp, (BEFORE ? 'before' : 'after') + '-menu-member');
  if (BEFORE) return;
  assert.deepEqual(await menuRows(sp), ['Rehearsal proposals', 'Gig offers', 'Share band schedule', 'Lessons for this tab', 'Send feedback'], 'one row each');
  assert.equal(await sp.locator('#cal-more-menu [data-k="newprop"], #cal-more-menu [data-k="gigoffer"]').count(), 0, 'no separate New rows');
  assert.equal(flat(await sp.locator('#cal-more-menu [data-k="gigoffers"] .songs-sheet-btn-sub').innerText()), 'A venue offered a date? Ask the band first', 'with no offers yet, the row says what it is for');

  // Gig offers → the empty list: + New gig offer at the top, and words that say how to start.
  await sp.click('#cal-more-menu [data-k="gigoffers"]');
  await sp.waitForSelector('#reh-sheet .gof-new');
  assert.equal(flat(await sp.locator('#reh-sheet .gof-new').innerText()), '+ New gig offer');
  assert.equal(await topOfList(sp, '#reh-sheet .gof-new', '#reh-sheet'), 'ok');
  assert.equal(flat(await sp.locator('#reh-sheet .gof-empty').innerText()), 'No open gig offers. When a venue offers a date, tap + New gig offer to ask the band who’s in.');
  await shots(sp, 'after-gigoffers-empty-member');

  await sp.click('#reh-sheet .gof-new');
  await sp.waitForSelector('#reh-sheet .gof-form');
  await sp.fill('#reh-sheet .gof-f-venue', 'The Copper Kettle');
  await sp.fill('#reh-sheet .gof-f-settime', '21:00');
  await sp.click('#reh-sheet .gof-send');
  await sp.waitForSelector('#reh-sheet .gof-status .gof-card', { timeout: 15000 });
  await sp.click('#reh-sheet button[aria-label="Close"]');

  // The row now reads as the list of offers.
  await openCalMenu(sp);
  assert.equal(flat(await sp.locator('#cal-more-menu [data-k="gigoffers"] .songs-sheet-btn-sub').innerText()), 'Who’s in · open offers and history');
  await sp.click('#cal-more-menu .songs-sheet-x');

  // Pat's phone: the offer is on Home.
  await J.openTab(p, 'home', '#oot-twin .oot-pill-reh');
  await p.waitForSelector('#home-gigoffer:not([hidden])', { timeout: 15000 });
  assert.match(flat(await p.locator('#home-gigoffer').innerText()), /The Copper Kettle/);
});

test('CALMENU2 the bandleader: Calendar ⋮ → Rehearsal proposals → + New proposal → proposes; the bandmate is asked to vote', async () => {
  if (BEFORE) {
    await openCalMenu(pat.page); await shots(pat.page, 'before-menu-leader'); return;
  }
  const p = pat.page, sp = sam.page;
  await openCalMenu(p);
  await shots(p, 'after-menu-leader');
  assert.deepEqual(await menuRows(p), ['Rehearsal proposals', 'Gig offers', 'Share band schedule', 'Lessons for this tab', 'Send feedback']);
  await p.click('#cal-more-menu [data-k="proposals"]');
  const add = p.locator('#proposals-list .r828-proposal-add-btn');
  await add.waitFor({ state: 'visible' });
  assert.equal(flat(await add.innerText()), '+ New proposal');
  assert.equal(await topOfList(p, '#proposals-list .r828-proposal-add-btn', '#proposals-list'), 'ok');
  assert.equal(flat(await p.locator('#proposals-list .r828-proposals-empty').innerText()), 'No open proposals. Tap + New proposal to suggest rehearsal dates.');
  await shots(p, 'after-proposals-empty-leader');

  await add.click();
  await p.waitForSelector('#reh-sheet .reh-field-title');
  await p.fill('#reh-sheet .reh-field-title', 'Spring Set Run-through');
  const row = p.locator('#reh-sheet .reh-date-row').nth(0);
  await row.locator('.reh-date').fill(ymd(plus(new Date(), 5)));
  await row.locator('.reh-startTime').fill('19:00');
  await row.locator('.reh-endTime').fill('21:00');
  await p.click('#reh-sheet .reh-save-proposal');
  await waitForToast(p, (t) => t.text.includes('Proposal posted'));
  await p.waitForSelector('#proposals-list .reh-card', { timeout: 15000 });

  // Sam's phone: Home asks for his vote.
  await J.openTab(sp, 'home', '#oot-twin .oot-pill-reh');
  await sp.waitForSelector('#home-rehvote:not([hidden])', { timeout: 15000 });
  assert.match(flat(await sp.locator('#home-rehvote').innerText()), /Rehearsal vote/);
});
