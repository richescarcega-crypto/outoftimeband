// Browser story test: REH-DELETE (Dec 26, the bandleader: "talk to your design team about putting the delete button on
// the first page of that screen ... right now it's buried in the menu"; then, choosing Designer B's "Can always in view":
// "For the first item go with three ... and the permission that's needed that's fine").
// The proposal's status sheet (what tapping Home's rehearsal card opens) has the app's standard red can, centred and
// pinned to the sheet's bottom edge, for the proposer, an owner or an admin. It deletes the proposal for the whole band,
// votes and all. "Cancel proposal" and "All rehearsal proposals" are gone from the sheet.
// Fictional band "The Lantern Keepers": Pat (owner), Sam and Jo (members). Phone width 390 × 844.
//
//   RDL1 Pat starts the band; Sam and Jo join with Pat's invite link. Pat proposes three dates (Calendar ⋮ → Rehearsal
//        proposals → + New proposal); Sam and Jo vote from their Home cards (Choose dates). Sam taps his card: the
//        proposal, with no can, no ⋮ and no "All rehearsal proposals"; he leaves it open. Pat taps his card: the can is
//        in view without scrolling, 40 px, centred, at the sheet's bottom edge; scrolled to the end, the last line sits
//        above it; the ⋮ has Edit and Re-propose, no Cancel; no "All rehearsal proposals". The can asks "Delete Winter
//        Set Run-through?" naming Jo and Sam as having voted, for the whole band, can't be undone; Keep it keeps it.
//        Delete: the sheet closes, "Proposal deleted", Pat's Home card goes. Sam's open sheet closes and he gets the
//        banner "Pat deleted 'Winter Set Run-through'"; Jo's Home card goes and she gets the banner too; the proposal is
//        gone from Calendar ⋮ → Rehearsal proposals and from the database.
//   RDL2 Calendar ⋮ → Rehearsal proposals keeps one way per place: Sam proposes (a member who proposed it): his list
//        card's ⋮ ends with Delete proposal (no Cancel), his status sheet has the can (and its ⋮ no Delete); Jo, a
//        plain member, has no ⋮ and no can. Sam deletes it from the list ⋮; Pat gets the banner.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; each phone is its own emulated browser context; the invite link is
//     handed from Pat's phone to the others by the test;
//   - RDL2 sends one pair of taps (a menu row, then a card's ⋮) as raw input in one go, quicker than a finger can;
//   - position checks read the page with page.evaluate (read-only probes); the light pictures flip body.light (pictures
//     only); the database is read with the emulator's admin access to prove the proposal is gone. Every action is a tap.
// Pictures: OOT_REHDEL_SHOTS=<dir> writes them (390 px, dark and light).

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
const SHOTS = process.env.OOT_REHDEL_SHOTS || '';
const BAND = 'The Lantern Keepers';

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
const CAN = '#reh-sheet .reh-sheet-box > .oot-sheet-foot .reh-delete';

/** Dark and light pictures of what's on screen (light: SHORTCUT, body.light flipped for the picture only). */
async function shots(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.evaluate(() => { for (const id of ['app-toast']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
  for (const light of [false, true]) {
    await page.evaluate((l) => document.body.classList.toggle('light', l), light);
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(SHOTS, `${name}-390-${light ? 'light' : 'dark'}.png`) });
  }
  await page.evaluate(() => document.body.classList.remove('light'));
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
async function opened(page, title, label) {
  await page.waitForSelector(STATUS, { timeout: 8000 }).catch((e) => { throw new Error(label + ': the proposal did not open. ' + e.message); });
  assert.equal(flat(await page.innerText('#reh-sheet .reh-card .reh-title')), title, label);
}
async function propose(page, title, dates, location) {
  await J.openTab(page, 'cal', '#calendar-hero');
  await page.click('#cal-viewbar .cal-more');
  await page.click('#cal-more-menu [data-k="proposals"]'); await page.click('#proposals-list .r828-proposal-add-btn');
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
async function voteAll(page, answers) {
  await cardMode(page, 'owe', 'owes');
  await page.click(`${CARD} .rvc-choose`);
  await page.waitForSelector('#reh-sheet .reh-vote-row');
  for (let i = 0; i < answers.length; i++) await page.locator('#reh-sheet .reh-vote-row').nth(i).locator(`.reh-answer[data-answer="${answers[i]}"]`).click();
  await page.click('#reh-sheet .reh-save-vote');
  await waitForToast(page, (t) => t.text.includes('Vote saved'));
}
async function openList(page) {
  if (await page.locator('#reh-sheet').count()) await page.click('#reh-sheet button[aria-label="Close"]');
  await J.openTab(page, 'cal', '#calendar-hero');
  await page.click('#cal-viewbar .cal-more');
  await page.click('#cal-more-menu [data-k="proposals"]');
  await page.waitForSelector('#proposals-list .r828-proposal-workspace-head');
}
async function closeList(page) {
  if (await page.locator('#proposals-list .r828-proposal-close-btn').isVisible().catch(() => false)) await page.click('#proposals-list .r828-proposal-close-btn');
}
/** Closing a ⋮ opened in the list leaves the list: the Calendar ⋮ doesn't come back over it (read-only probe). */
async function listUncovered(page, label) {
  await page.waitForTimeout(400);
  const st = await page.evaluate(() => {
    const b = document.querySelector('#proposals-list .reh-card .reh-open-status'); if (!b) return 'no card';
    const r = b.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { menu: !!document.getElementById('cal-more-menu'), hit: !!hit && b.contains(hit) };
  });
  assert.deepEqual(st, { menu: false, hit: true }, label + ': the list is in front, no Calendar ⋮ over it');
}
const menuRows = async (page) => (await page.$$eval('.oot-action-backdrop > .reh-more-menu .songs-sheet-btn-label', (els) => els.map((e) => e.textContent.trim())));
async function bannerSays(page, title, label) {
  await page.waitForFunction((t) => { const e = document.getElementById('app-banner-title'); return !!e && e.innerText.trim() === t; }, title, { timeout: 15000 })
    .catch(async (e) => { console.log(label, JSON.stringify(await page.evaluate(() => (document.getElementById('app-banner-title') || {}).innerText))); throw e; });
}
const proposalDocs = async () => {
  let out = [];
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const bands = await ctx.firestore().collection('bands').get();
    for (const b of bands.docs) { const q = await ctx.firestore().collection(`bands/${b.id}/proposals`).get(); out = out.concat(q.docs.map((d) => d.data().title)); }
  });
  return out.sort();
};

let pat, sam, jo;
const A = plus(new Date(new Date().setHours(12, 0, 0, 0)), 8);
const TITLE = 'Winter Set Run-through';

test('RDL1 the bandleader deletes a voted-on proposal with the can on its status sheet: in view without scrolling, asks first, gone for the whole band with a banner', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  pat = await J.phone('RDL-pat', [], null, CTX);
  await J.startBand(pat, 'Pat', 'pat@example.test', BAND);
  sam = await J.phone('RDL-sam', [], null, CTX);
  await J.join(sam, await J.inviteLink(pat.page), 'Sam', 'sam@example.test', BAND);
  jo = await J.phone('RDL-jo', [], null, CTX);
  await J.join(jo, await J.inviteLink(pat.page), 'Jo', 'jo@example.test', BAND);
  const p = pat.page, sp = sam.page, jp = jo.page;
  for (const pg of [p, sp, jp]) pg.on('dialog', (d) => d.dismiss().catch(() => {}));

  // 1. Pat proposes three dates; Sam and Jo vote from their Home cards.
  await propose(p, TITLE, [A, plus(A, 2), plus(A, 4)], 'Amy and Jim’s');
  await voteAll(sp, ['yes', 'maybe', 'yes']);
  await voteAll(jp, ['no', 'yes', 'yes']);

  // 2. Sam (a member) taps his card: the proposal, no can, no ⋮, no "All rehearsal proposals". He leaves it open.
  await cardMode(sp, 'voted', 'sam voted');
  await sp.tap(`${CARD} .rvc-what`);
  await opened(sp, TITLE, 'sam opens');
  assert.equal(await sp.locator('#reh-sheet .reh-delete, #reh-sheet .oot-trash').count(), 0, 'a member sees no can');
  assert.equal(await sp.locator('#reh-sheet .reh-card .reh-more').count(), 0, 'and no ⋮');
  assert.equal(await sp.locator('#reh-sheet .reh-status-all').count(), 0, 'no "All rehearsal proposals"');
  assert.doesNotMatch(flat(await sp.innerText('#reh-sheet')), /All rehearsal proposals|Cancel proposal|Delete/);
  await shots(sp, '3-sam-member-sheet');

  // 3. Pat taps his card: the can, in view without scrolling, 40 px, centred, pinned to the sheet's bottom edge.
  await cardMode(p, 'lead', 'pat lead');
  await p.tap(`${CARD} .rvc-what`);
  await opened(p, TITLE, 'pat opens');
  await p.waitForSelector(CAN);
  assert.equal(await p.getAttribute(CAN, 'aria-label'), 'Delete proposal');
  const geo = await p.evaluate(() => {   // read-only probe
    const box = document.querySelector('#reh-sheet .reh-sheet-box'), can = box.querySelector('.oot-sheet-foot .reh-delete');
    const b = box.getBoundingClientRect(), c = can.getBoundingClientRect(), f = can.parentNode.getBoundingClientRect();
    return { scrolls: box.scrollHeight > box.clientHeight + 4, w: Math.round(c.width), h: Math.round(c.height), off: Math.round((c.left + c.width / 2) - (b.left + b.width / 2)),
      inView: c.top >= 0 && c.bottom <= innerHeight && c.bottom <= b.bottom, footGap: Math.round(b.bottom - f.bottom) };
  });
  assert.ok(geo.scrolls, 'three dates and three people: the sheet is longer than the phone (the can would be below it if it scrolled): ' + JSON.stringify(geo));
  assert.ok(geo.inView, 'the can is in view without scrolling: ' + JSON.stringify(geo));
  assert.deepEqual([geo.w, geo.h], [40, 40], 'the standard 40 px can');
  assert.ok(Math.abs(geo.off) <= 2, 'centred: ' + geo.off);
  assert.ok(geo.footGap >= 0 && geo.footGap <= 2, 'pinned to the sheet’s bottom edge: ' + geo.footGap);
  assert.equal(await p.locator('#reh-sheet .reh-status-all').count(), 0, 'no "All rehearsal proposals"');
  await shots(p, '1-pat-leader-sheet');
  // Scrolled to the end, the last line sits above the can (nothing hidden behind it).
  await p.evaluate(() => { const b = document.querySelector('#reh-sheet .reh-sheet-box'); b.scrollTop = b.scrollHeight; });   // SHORTCUT: scrolls like a finger would
  await p.waitForTimeout(200);
  const last = await p.evaluate(() => { const b = document.querySelector('#reh-sheet .reh-sheet-box'); const r = b.querySelector('.reh-card .reh-reminders').getBoundingClientRect(); const f = b.querySelector('.oot-sheet-foot').getBoundingClientRect(); return Math.round(f.top - r.bottom); });
  assert.ok(last >= 0, 'the last line clears the can’s foot: ' + last);
  await shots(p, '2-pat-leader-sheet-scrolled');
  // The ⋮: Edit and Re-propose; no Cancel, no Delete (the can is the one way).
  await p.tap('#reh-sheet .reh-card .reh-more');
  assert.deepEqual(await menuRows(p), ['Edit proposal']);
  await p.tap('.reh-more-menu .songs-sheet-x');

  // 4. The can asks first, naming who voted; Keep it keeps it.
  await p.tap(CAN);
  await p.waitForSelector('#app-confirm', { state: 'visible' });
  const q = flat(await p.innerText('#app-confirm'));
  assert.match(q, new RegExp(`Delete ${TITLE}\\?`));
  assert.match(q, /Jo and Sam have already voted\./);
  assert.match(q, /It disappears for the whole band, votes and all\. This can’t be undone\./);
  assert.equal(flat(await p.innerText('#app-confirm-ok')), 'Delete');
  assert.match(flat(await p.innerText('#app-confirm')), /Keep it/);
  await shots(p, '4-pat-question');
  await p.click('#app-confirm-cancel');
  await p.waitForSelector('#app-confirm', { state: 'hidden' });
  await opened(p, TITLE, 'kept');

  // 5. Delete: gone for the whole band.
  await p.tap(CAN);
  await p.waitForSelector('#app-confirm', { state: 'visible' });
  await p.click('#app-confirm-ok');
  await waitForToast(p, (t) => t.text === 'Proposal deleted · it’s gone for the whole band');
  await p.waitForFunction(() => !document.getElementById('reh-sheet'), null, { timeout: 8000 });
  await cardMode(p, null, 'pat card gone');
  // Sam had it open: it closes and the banner says who deleted what.
  await sp.waitForFunction(() => !document.getElementById('reh-sheet'), null, { timeout: 15000 });
  await bannerSays(sp, `Pat deleted ‘${TITLE}’`, 'sam banner');
  assert.equal(flat(await sp.innerText('#app-banner-msg')), 'The rehearsal vote is gone for the whole band.');
  await shots(sp, '5-sam-banner');
  await cardMode(sp, null, 'sam card gone');
  // Jo: her Home card goes and the banner shows.
  await bannerSays(jp, `Pat deleted ‘${TITLE}’`, 'jo banner');
  await cardMode(jp, null, 'jo card gone');
  assert.notEqual(flat(await p.evaluate(() => (document.getElementById('app-banner-title') || {}).innerText || '')), `Pat deleted ‘${TITLE}’`, 'no banner for the one who deleted it');
  await openList(jp);
  assert.equal(await jp.locator('#proposals-list .reh-card').count(), 0, 'gone from Rehearsal proposals');
  await closeList(jp);
  assert.deepEqual(await proposalDocs(), [], 'gone from the database, votes and all');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
});

test('RDL2 Rehearsal proposals list: a member who proposed it has Delete as the ⋮’s last row and the can on its sheet; a plain member has neither; deleting from the list tells the band', async () => {
  const p = pat.page, sp = sam.page, jp = jo.page;
  await propose(sp, 'Horn Sectional', [plus(A, 3)], '');
  await openList(sp);
  const card = sp.locator('#proposals-list .reh-card', { hasText: 'Horn Sectional' });
  await card.locator('.reh-more').click();
  const rows = await menuRows(sp);
  assert.equal(rows[rows.length - 1], 'Delete proposal', 'Delete is the ⋮’s last row: ' + rows.join(' | '));
  assert.ok(!rows.includes('Cancel proposal'), 'no Cancel proposal');
  await sp.click('.reh-more-menu .songs-sheet-x');
  await listUncovered(sp, 'after the card ⋮ closes');
  // MENU-RETURN-FAST: the same two taps with no pause between them (Calendar ⋮ → Rehearsal proposals, then the card's
  // ⋮ at once): closing the card's ⋮ still leaves the list, not the Calendar ⋮ over it (CI hit this at ~30 ms apart).
  const more = await card.locator('.reh-more').boundingBox();
  await closeList(sp);
  await sp.click('#cal-viewbar .cal-more');
  const row = await sp.locator('#cal-more-menu [data-k="proposals"]').boundingBox();
  const cdp = await sp.context().newCDPSession(sp);
  const ev = (type, b) => cdp.send('Input.dispatchMouseEvent', { type, x: b.x + b.width / 2, y: b.y + b.height / 2, button: 'left', clickCount: 1 });
  await Promise.all([ev('mousePressed', row), ev('mouseReleased', row), ev('mousePressed', more), ev('mouseReleased', more)]);   // SHORTCUT: two real taps sent in one go, quicker than a finger
  await cdp.detach();
  await sp.waitForSelector('.oot-action-backdrop > .reh-more-menu');
  await sp.click('.reh-more-menu .songs-sheet-x');
  await listUncovered(sp, 'after a quick card ⋮ closes');
  // His status sheet: the can, and its ⋮ doesn't repeat Delete.
  await card.locator('.reh-open-status').click();
  await opened(sp, 'Horn Sectional', 'sam status');
  assert.equal(await sp.locator(CAN).count(), 1, 'the proposer’s can');
  await sp.tap('#reh-sheet .reh-card .reh-more');
  assert.ok(!(await menuRows(sp)).includes('Delete proposal'), 'the sheet’s ⋮ has no Delete (the can is there)');
  await sp.tap('.reh-more-menu .songs-sheet-x');
  await sp.click('#reh-sheet button[aria-label="Close"]');
  // Jo, a plain member: no ⋮ in the list, no can on the sheet.
  await openList(jp);
  const jcard = jp.locator('#proposals-list .reh-card', { hasText: 'Horn Sectional' });
  await jcard.waitFor();
  assert.equal(await jcard.locator('.reh-more').count(), 0, 'no ⋮ for a plain member');
  await jcard.locator('.reh-open-status').click();
  await opened(jp, 'Horn Sectional', 'jo status');
  assert.equal(await jp.locator('#reh-sheet .reh-delete').count(), 0, 'no can for a plain member');
  await jp.click('#reh-sheet button[aria-label="Close"]');
  await closeList(jp);
  // Sam deletes it from the list's ⋮: it asks, then it's gone; Pat gets the banner.
  await openList(sp);
  await card.locator('.reh-more').click();
  await sp.click('.oot-action-backdrop > .reh-more-menu [data-reh-action="delete"]');
  await sp.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(flat(await sp.innerText('#app-confirm')), /Delete Horn Sectional\?.*It disappears for the whole band, votes and all\./);
  await sp.click('#app-confirm-ok');
  await waitForToast(sp, (t) => t.text === 'Proposal deleted · it’s gone for the whole band');
  await sp.waitForFunction(() => !document.querySelector('#proposals-list .reh-card'), null, { timeout: 8000 });
  await bannerSays(p, 'Sam deleted ‘Horn Sectional’', 'pat banner');
  assert.deepEqual(await proposalDocs(), []);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  for (const ph of [pat, sam, jo]) await ph.ctx.close();
});
