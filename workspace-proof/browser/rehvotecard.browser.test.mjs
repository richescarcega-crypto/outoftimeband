// Browser story test: REH-VOTE-HOME-CARD (approved Dec 26: "build the rehearsal card like the pictures"). Home's blue
// rehearsal vote card, under the gig offer card and shaped like it.
// Fictional band "The Night Owls": Pat (owner, proposes), Sam and Jo (members). Phone width 390 × 844.
//
//   RVC1 Pat starts the band; Sam and Jo join with Pat's invite link. Pat sends a gig offer (Calendar ⋮ → Gig offers → + New gig offer) and
//        proposes a single-date rehearsal at Sam's garage (Calendar ⋮ → Rehearsal proposals → + New proposal).
//        Sam's Home: the blue card right under the gig offer card ("Rehearsal vote — can you make it?", the date, time
//        and place, "From Pat · 1 of 3 answered", a red "Vote needed" tag, Yes · Maybe · Can't); the rehearsal pill
//        says how the vote stands, "NO REHEARSAL YET · Voting on 1 date · 1 of 3 answered · see above" (no red REHEARSAL VOTE tile, no strip, no second ask over the logo).
//        Sam taps Yes: the same card shows "✓ You said Yes · 2 of 3 have answered" and "Change my answer", no red.
//        Change my answer → the vote sheet → Maybe: the card says "You said Maybe".
//        Pat's Home: "Rehearsal vote · 2 of 3 answered", "Still to answer: Jo", the card opens the proposal's status
//        (REH-CARD-TAP: the "See who's in ›" row is gone), "Nudge Jo" (the Nudge sheet).
//        A day later (Sam's clock + 25 h) the card has folded into the small tile: "You said Maybe · 2 of 3 answered".
//        Pat confirms the date: the card leaves Jo's and Pat's Home and the pill shows the booked rehearsal.
//   RVC2 Several dates: Jo's card says "Choose dates ›" and opens the vote sheet; the vote is saved there and the card
//        shows "You answered both dates".
//   RVC3 REH-VOTE-BY: Pat (a new band, Sam joins) proposes with the optional "Answer by" day (after the dates, before
//        Notes, as the gig offer's); Sam's Home card reads "From Pat · vote by Fri, Jan 1" instead of the count; Pat's
//        proposal status shows "Vote by …"; Edit proposal doesn't offer it.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; each phone is its own emulated browser context; the invite link is
//     handed from Pat's phone to Sam's and Jo's by the test;
//   - "a day later" sets Sam's phone clock 25 hours ahead (Playwright's clock) and reopens the app;
//   - the light-theme pictures flip body.light with page.evaluate (pictures only; nothing is asserted from them);
//   - colour and position checks read the page with page.evaluate (read-only probes); every action is a tap.
// Pictures: OOT_REHCARD_SHOTS=<dir> writes them (390 and 360 px, dark and light).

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
const SHOTS = process.env.OOT_REHCARD_SHOTS || '';
const BAND = 'The Night Owls';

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
const dayShort = (d) => d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const CARD = '#home-rehvote';
const cardText = async (page) => flat(await page.locator(CARD).innerText());

/** Home's top, dark and light, at 390 and 360 px (light: SHORTCUT, body.light flipped for the picture only). */
async function shots(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
  for (const w of [390, 360]) {
    await page.setViewportSize({ width: w, height: 844 });
    for (const light of [false, true]) {
      await page.evaluate((l) => document.body.classList.toggle('light', l), light);
      await page.waitForTimeout(350);
      await page.screenshot({ path: path.join(SHOTS, `${name}-${w}-${light ? 'light' : 'dark'}.png`) });
    }
  }
  await page.evaluate(() => document.body.classList.remove('light'));
  await page.setViewportSize({ width: 390, height: 844 });
}
async function home(page) {
  if (await page.locator('#reh-sheet').count()) await page.click('#reh-sheet button[aria-label="Close"]');
  await J.openTab(page, 'home', '#oot-twin .oot-pill-reh');
}
/** Wait until Home's card is in `mode` (or hidden when mode is null). */
async function cardMode(page, mode, label) {
  await home(page);
  await page.waitForFunction((m) => { const e = document.getElementById('home-rehvote'); if (m === null) return !e || e.hidden; return !!e && !e.hidden && e.getAttribute('data-mode') === m; }, mode, { timeout: 15000 })
    .catch(async (e) => { console.log(label, JSON.stringify(await page.evaluate(() => { const x = document.getElementById('home-rehvote'); return x ? [x.hidden, x.getAttribute('data-mode'), x.innerText] : 'none'; }))); throw e; });
}
async function pillSays(page, want, label) {
  await page.waitForFunction((w) => { const e = document.querySelector('#oot-twin .oot-pill-reh'); return !!e && e.innerText.replace(/\s+/g, ' ').trim() === w; }, want, { timeout: 15000 })
    .catch(async (e) => { console.log(label, JSON.stringify(flat(await page.locator('#oot-twin .oot-pill-reh').innerText()))); throw e; });
}
/** Red text, borders or fills inside sel (outside `allow`): the offenders. Read-only probe. */
const redIn = (page, sel, allow = '') => page.evaluate(([s, a]) => {
  const out = [];
  const root = document.querySelector(s); if (!root) return out;
  [root, ...root.querySelectorAll('*')].forEach((el) => {
    if (!el.getClientRects().length || (a && el.closest(a))) return;
    const cs = getComputedStyle(el);
    for (const c of [cs.color, cs.borderLeftColor, cs.backgroundColor]) {
      const m = c.match(/rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?/); if (!m || (m[4] !== undefined && +m[4] < 0.2)) continue;
      if (+m[1] > 180 && +m[2] < 110 && +m[3] < 140) out.push((el.className || el.tagName) + ' ' + c);
    }
  });
  return out;
}, [sel, allow]);
async function propose(page, title, dates, location) {
  await J.openTab(page, 'cal', '#calendar-hero');
  await page.click('#cal-viewbar .cal-more');
  await page.click('#cal-more-menu [data-k="proposals"]'); await page.click('#proposals-list .r828-proposal-add-btn');   // CAL-MENU-ONE-ROW: + New proposal tops the list
  await page.waitForSelector('#reh-sheet .reh-field-title');
  await page.fill('#reh-sheet .reh-field-title', title);
  if (location) await page.fill('#reh-sheet .reh-field-location', location);
  for (let i = 0; i < dates.length; i++) {
    if (i) await page.click('#reh-sheet .reh-add-date');
    const row = page.locator('#reh-sheet .reh-date-row').nth(i);
    await row.locator('.reh-date').fill(ymd(dates[i]));
    await row.locator('.reh-startTime').fill('14:00');
    await row.locator('.reh-endTime').fill('17:00');
  }
  await page.click('#reh-sheet .reh-save-proposal');
  await waitForToast(page, (t) => t.text.includes('Proposal posted'));
  if (await page.locator('#proposals-list .r828-proposal-close-btn').isVisible()) await page.click('#proposals-list .r828-proposal-close-btn');
}
async function gigOffer(page, venue) {
  await J.openTab(page, 'cal', '#calendar-hero');
  await page.click('#cal-viewbar .cal-more');
  await page.click('#cal-more-menu [data-k="gigoffers"]'); await page.click('#reh-sheet .gof-new');   // CAL-MENU-ONE-ROW
  await page.waitForSelector('#reh-sheet .gof-form');
  await page.fill('#reh-sheet .gof-f-venue', venue);
  await page.fill('#reh-sheet .gof-f-settime', '21:00');
  await page.click('#reh-sheet .gof-send');
  await page.waitForSelector('#reh-sheet .gof-status .gof-card', { timeout: 15000 });
  await page.click('#reh-sheet button[aria-label="Close"]');
}

let pat, sam, jo;
const A = plus(new Date(new Date().setHours(12, 0, 0, 0)), 6);
const whenA = dayShort(A) + ' · 2:00 PM';

test('RVC1 a single-date rehearsal vote on Home: Sam votes Yes from the card, sees his answer and changes it; Pat sees the count, who is left, the card opening the proposal, and Nudge; a day later the card folds into the tile; confirmed, it leaves Home', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  pat = await J.phone('RVC-pat', [], null, CTX);
  await J.startBand(pat, 'Pat', 'pat@example.test', BAND);
  sam = await J.phone('RVC-sam', [], null, CTX);
  await J.join(sam, await J.inviteLink(pat.page), 'Sam', 'sam@example.test', BAND);
  jo = await J.phone('RVC-jo', [], null, CTX);
  await J.join(jo, await J.inviteLink(pat.page), 'Jo', 'jo@example.test', BAND);
  const p = pat.page, sp = sam.page, jp = jo.page;
  for (const pg of [p, sp, jp]) pg.on('dialog', (d) => d.dismiss().catch(() => {}));

  // Before anything is proposed: no card, the pill's empty state as before.
  await cardMode(sp, null, 'empty');
  await pillSays(sp, 'NO REHEARSAL Nothing booked + Plan a rehearsal', 'empty pill');

  // 1. Pat sends a gig offer and proposes one rehearsal date.
  await gigOffer(p, 'The Lantern Room');
  await propose(p, 'Winter Set Run-through', [A], 'Sam’s garage');

  // 2. Sam's Home: the blue card, right under the gig offer card, asks for his vote.
  await cardMode(sp, 'owe', 'sam owes');
  await sp.waitForSelector('#home-gigoffer[data-mode="answer"]:not([hidden])', { timeout: 15000 });
  assert.equal(await cardText(sp), `Rehearsal vote — can you make it? Vote needed ${whenA} · Sam’s garage From Pat · 1 of 3 answered Yes Maybe Can’t`);
  assert.equal(await sp.evaluate(() => document.getElementById('home-rehvote').previousElementSibling.id), 'home-gigoffer', 'the card sits right under the gig offer card');   // read-only probe
  const box = await sp.evaluate(() => { const a = document.getElementById('home-gigoffer').getBoundingClientRect(), b = document.getElementById('home-rehvote').getBoundingClientRect(), t = document.getElementById('oot-twin').getBoundingClientRect(); return { aw: Math.round(a.width), bw: Math.round(b.width), gap: Math.round(b.top - a.bottom), below: Math.round(t.top - b.bottom) }; });
  assert.ok(box.aw === box.bw && box.gap >= 0 && box.gap <= 10 && box.below >= 0, 'as wide as the gig offer card, under it, above the pills: ' + JSON.stringify(box));
  assert.ok((await redIn(sp, CARD)).length > 0, 'a red marker while the vote is owed');
  // One ask on Home: the pill points up to the card; no red REHEARSAL VOTE tile, no strip, no cue over the logo.
  await pillSays(sp, 'NO REHEARSAL YET Voting on 1 date 1 of 3 answered · see above', 'sam pill');
  assert.equal(await sp.locator('#oot-twin .oot-pill-vote').count(), 0, 'no REHEARSAL VOTE tile while the card shows');
  assert.equal(await sp.locator('#oot-vote-strip').count(), 0, 'no strip while the card shows');
  assert.equal(await sp.evaluate(() => document.body.classList.contains('oot-vote-cue-aside')), true, 'the older cue steps aside');   // read-only probe
  assert.equal(await sp.locator('#home-proposal-micro-cue').isVisible(), false);
  const oweH = await sp.locator(CARD).evaluate((e) => Math.round(e.getBoundingClientRect().height));
  await shots(sp, '1-sam-before-voting');

  // 3. Sam taps Yes on Home: the same card shows his answer.
  await sp.click(`${CARD} .rvc-ans[data-answer="yes"]`);
  await cardMode(sp, 'voted', 'sam voted');
  assert.equal(await cardText(sp), `Rehearsal vote — can you make it? ${whenA} · Sam’s garage From Pat ✓ You said Yes · 2 of 3 have answered Change my answer`);
  assert.deepEqual(await redIn(sp, CARD), [], 'no red once he has voted');
  const votedH = await sp.locator(CARD).evaluate((e) => Math.round(e.getBoundingClientRect().height));
  assert.ok(Math.abs(votedH - oweH) <= 30, 'about the same size (the pictures: the answer line, then a small link under it): ' + oweH + ' → ' + votedH);
  await pillSays(sp, 'NO REHEARSAL YET Voting on 1 date 2 of 3 answered · see above', 'sam pill voted');
  assert.equal(await sp.evaluate(() => document.body.classList.contains('oot-vote-cue-aside')), false, 'nothing asks him any more');   // read-only probe
  await shots(sp, '2-sam-after-voting');

  // 4. Change my answer: the vote sheet, Maybe, saved; the card says so.
  await sp.click(`${CARD} .rvc-change`);
  await sp.waitForSelector('#reh-sheet .reh-vote-row');
  assert.equal(await sp.locator('#reh-sheet .reh-answer[data-answer="yes"]').getAttribute('aria-pressed'), 'true', 'his Yes is shown');
  await sp.click('#reh-sheet .reh-answer[data-answer="maybe"]');
  await sp.click('#reh-sheet .reh-save-vote');
  await waitForToast(sp, (t) => t.text.includes('Vote saved'));
  await cardMode(sp, 'voted', 'sam changed');
  await sp.waitForFunction(() => /You said Maybe · 2 of 3 have answered/.test(document.getElementById('home-rehvote').innerText.replace(/\s+/g, ' ')), null, { timeout: 15000 });

  // 5. Pat's Home: the count, who's left (A to Z), the card opens the proposal (REH-CARD-TAP), Nudge.
  await cardMode(p, 'lead', 'pat lead');
  await p.waitForFunction(() => /2 of 3 answered/.test(document.getElementById('home-rehvote').innerText), null, { timeout: 15000 });
  assert.equal(await cardText(p), `Rehearsal vote · 2 of 3 answered ${whenA} · Sam’s garage Still to answer: Jo Nudge Jo`);
  assert.deepEqual(await redIn(p, CARD), [], 'no red on the bandleader’s card');
  await pillSays(p, 'NO REHEARSAL YET Voting on 1 date 2 of 3 answered · see above', 'pat pill');
  await shots(p, '3-pat-bandleader');
  await p.click(`${CARD} .rvc-what`);
  await p.waitForSelector('#reh-sheet[data-status-sheet="1"] .reh-card');
  assert.match(flat(await p.innerText('#reh-sheet .reh-status-lead')), /2 of 3 responded.*Still to respond: Jo/);
  await home(p);
  await p.click(`${CARD} .rvc-nudge`);
  await p.waitForSelector('#reh-sheet .reh-remind-preview');
  assert.match(flat(await p.innerText('#reh-sheet .reh-remind-preview')), /1 person hasn't responded.*Jo/);
  await home(p);

  // Jo still owes: her card asks.
  await cardMode(jp, 'owe', 'jo owes');

  // 6. A day later (Sam's clock + 25 h, the app reopened): the card has folded into the small tile.
  await sam.ctx.clock.setSystemTime(new Date(Date.now() + 25 * 3600e3));
  await sp.reload(); await J.homeShows(sp, BAND);
  await cardMode(sp, null, 'sam folded');
  await pillSays(sp, `REHEARSAL VOTE ${whenA} You said Maybe · 2 of 3 answered`, 'sam tile');
  assert.equal(await sp.locator('#oot-twin .oot-pill-reh').getAttribute('data-kind'), 'wait');
  await shots(sp, '2b-sam-a-day-later');

  // 7. Pat confirms the date: the card leaves every Home; the pill shows the booked rehearsal.
  await p.click(`${CARD} .rvc-what`);
  await p.waitForSelector('#reh-sheet[data-status-sheet="1"] .reh-card');
  await p.locator('#reh-sheet .reh-card [data-reh-action="confirm"]').click();
  await p.waitForSelector('#reh-sheet .reh-confirm-option');
  await p.locator('#reh-sheet .reh-confirm-option').first().click();
  if (await p.locator('#reh-sheet .reh-confirm-go, #app-confirm-ok').first().isVisible().catch(() => false)) await p.locator('#reh-sheet .reh-confirm-go, #app-confirm-ok').first().click();
  await waitForToast(p, (x) => /confirmed|Calendar/i.test(x.text), 15000);
  for (const pg of [p, jp]) {
    await cardMode(pg, null, 'confirmed');
    await pillSays(pg, `NEXT REHEARSAL Winter Set Run-through ${dayShort(A)} · 2:00 PM`, 'booked');
    assert.equal(await pg.locator('#oot-vote-strip').count(), 0);
  }
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
});

test('RVC2 several dates: Jo’s card says Choose dates, which opens the vote sheet; after saving, the card shows her answer', async () => {
  const p = pat.page, jp = jo.page;
  const B = plus(A, 7), C = plus(A, 9);
  await propose(p, 'Spring Set Run-through', [B, C], '');
  await cardMode(jp, 'owe', 'jo owes 2');
  assert.equal(await cardText(jp), 'Rehearsal vote — can you make it? Vote needed 2 dates to choose from From Pat · 1 of 3 answered Choose dates ›');
  await jp.click(`${CARD} .rvc-choose`);
  await jp.waitForSelector('#reh-sheet .reh-vote-row');
  assert.equal(await jp.locator('#reh-sheet .reh-vote-row').count(), 2);
  await jp.locator('#reh-sheet .reh-vote-row').nth(0).locator('.reh-answer[data-answer="yes"]').click();
  await jp.locator('#reh-sheet .reh-vote-row').nth(1).locator('.reh-answer[data-answer="no"]').click();
  await jp.click('#reh-sheet .reh-save-vote');
  await waitForToast(jp, (t) => t.text.includes('Vote saved'));
  await cardMode(jp, 'voted', 'jo voted 2');
  assert.match(await cardText(jp), /✓ You answered both dates · 2 of 3 have answered Change my answer/);
  for (const ph of [pat, sam, jo]) await ph.ctx.close();
});

test('RVC3 REH-VOTE-BY: Pat proposes with an "Answer by" day; Sam’s Home card says "From Pat · vote by …"; Pat’s proposal status shows it too', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const lead = await J.phone('RVB-pat', [], null, CTX);
  await J.startBand(lead, 'Pat', 'pat3@example.test', BAND);
  const mate = await J.phone('RVB-sam', [], null, CTX);
  await J.join(mate, await J.inviteLink(lead.page), 'Sam', 'sam3@example.test', BAND);
  const p = lead.page, sp = mate.page;
  for (const pg of [p, sp]) pg.on('dialog', (d) => d.dismiss().catch(() => {}));
  const D = plus(A, 4), BY = plus(A, 2);

  // 1. Pat: Calendar ⋮ → Rehearsal proposals → + New proposal. The form has the gig offer's "Answer by" with its grey "optional" tag, a date,
  //    after the dates and before Notes.
  await J.openTab(p, 'cal', '#calendar-hero');
  await p.click('#cal-viewbar .cal-more');
  await p.click('#cal-more-menu [data-k="proposals"]'); await p.click('#proposals-list .r828-proposal-add-btn');
  await p.waitForSelector('#reh-sheet .reh-field-answerBy');
  const order = await p.$$eval('#reh-sheet .oot-form-label, #reh-sheet .reh-add-date', (els) => els.map((e) => e.classList.contains('reh-add-date') ? '+' : e.firstChild.textContent.trim()));   // read-only probe
  assert.deepEqual(order, ['Title', 'Location', 'Dates to choose from', '+', 'Answer by', 'Notes']);
  // The gig offer's grey "optional" tag (ASSIST-FIELDS-C) by the label, as on the gig offer form.
  assert.equal(flat(await p.locator('#reh-sheet .oot-form-label:has(.reh-field-answerBy) .oot-af-opt').innerText()), 'optional');
  assert.equal(await p.getAttribute('#reh-sheet .reh-field-answerBy', 'type'), 'date');
  assert.equal(await p.inputValue('#reh-sheet .reh-field-answerBy'), '', 'empty until chosen');
  await p.fill('#reh-sheet .reh-field-title', 'Album Release Run-through');
  await p.fill('#reh-sheet .reh-field-location', 'Sam’s garage');
  const row = p.locator('#reh-sheet .reh-date-row').first();
  await row.locator('.reh-date').fill(ymd(D));
  await row.locator('.reh-startTime').fill('14:00');
  await row.locator('.reh-endTime').fill('17:00');
  await p.fill('#reh-sheet .reh-field-answerBy', ymd(BY));
  await p.click('#reh-sheet .reh-save-proposal');
  await waitForToast(p, (t) => t.text.includes('Proposal posted'));
  if (await p.locator('#proposals-list .r828-proposal-close-btn').isVisible()) await p.click('#proposals-list .r828-proposal-close-btn');

  // 2. Sam's phone, his own sign-in: the Home card names the day instead of the count.
  await cardMode(sp, 'owe', 'sam owes (vote by)');
  assert.equal(await cardText(sp), `Rehearsal vote — can you make it? Vote needed ${dayShort(D)} · 2:00 PM · Sam’s garage From Pat · vote by ${dayShort(BY)} Yes Maybe Can’t`);
  assert.equal(flat(await sp.innerText(`${CARD} .rvc-sub`)), `From Pat · vote by ${dayShort(BY)}`);

  // 3. Pat: the card (REH-CARD-TAP) → the proposal status shows "Vote by …" under the count; Edit proposal doesn't offer it (set
  //    when proposing, as the gig offer's).
  await cardMode(p, 'lead', 'pat lead (vote by)');
  await p.click(`${CARD} .rvc-what`);
  await p.waitForSelector('#reh-sheet[data-status-sheet="1"] .reh-card');
  assert.match(flat(await p.innerText('#reh-sheet .reh-status-lead')), new RegExp(`^1 of 2 responded Vote by ${dayShort(BY)} Still to respond: Sam`));
  await p.click('#reh-sheet .reh-card .reh-more');
  await p.click('.reh-more-menu [data-reh-action="edit"]');
  await p.waitForSelector('#reh-sheet .reh-field-title');
  assert.equal(await p.locator('#reh-sheet .reh-field-answerBy').count(), 0, 'not on Edit proposal');
  await p.click('#reh-sheet button[aria-label="Close"]');

  // 4. Sam votes from the card: the vote works as before.
  await sp.click(`${CARD} .rvc-ans[data-answer="yes"]`);
  await cardMode(sp, 'voted', 'sam voted (vote by)');
  assert.match(await cardText(sp), /✓ You said Yes · 2 of 2 have answered/);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  for (const ph of [lead, mate]) await ph.ctx.close();
});
