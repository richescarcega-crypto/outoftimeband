// Browser test: one app-wide interaction pass, with Rich's Galaxy findings on the rehearsal workflow as acceptance.
//   IX1  every distinct ⋮ implementation on a touch screen: tap opens; the same dots again, a tap outside, or phone
//        Back closes it and leaves the screen as it was (the outside tap isn't passed on); an item runs once;
//        the proposal circle and its neighbouring ⋮ don't steal each other's taps.
//   IX2  Proposal Status → ⋮ → Edit proposal, with two open proposals: Save, × and phone Back each return to the
//        same proposal's status, updated at once; the status label is a plain "● Open", not a button.
//   IX3  Share rehearsal: one path from the Calendar drawer card and from Rehearsal Details, the same rehearsal
//        preview (name, date, time, then destinations), no share menu until a destination needs it, Back returns to
//        where it was opened; Add to my calendar downloads one file per tap and says only what the app can verify.
// Fictional band "Fictional Fridays" (Rich, owner; Dana, member). Galaxy width with Chrome's bar (412 × 770), touch.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; the phone is emulated (touch taps via Playwright's tap/touchscreen);
//   - the phone's share menu is stood in for (records whether it was opened); the download is Playwright's;
//   - phone Back is page.goBack() (the same history step Android's Back takes);
//   - where the screen is and what is on top is read with a read-only page.evaluate (`where`);
//   - Firestore is not read or written directly.
//
// Screenshots: OOT_WRITE_IX_SAMPLES=1 writes them to docs/audit/2026-11-29-app-audit/samples/interaction/.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, openProposalsMenu } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ICS = require(path.join(REPO_ROOT, 'js', 'oot-ics.js'));
let testEnv, server, browser;
const J = journeys(() => server);
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_WRITE_IX_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'interaction') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-ix-'));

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

const SHARE_SHEET = () => {
  window.__shared = [];
  Object.defineProperty(navigator, 'canShare', { configurable: true, value: (d) => !!(d && d.files && d.files.length) });
  Object.defineProperty(navigator, 'share', { configurable: true, value: async (d) => { window.__shared.push({ title: d.title || '', text: d.text || '' }); } });
};
const hideToast = (page) => page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
const shot = async (page, name) => { await hideToast(page); await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const plus = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const monthsFrom = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
const dayShort = (d) => d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const phoneBack = async (page) => { await page.goBack({ waitUntil: 'commit' }).catch(() => {}); await page.waitForTimeout(700); };
const center = async (loc) => { const b = await loc.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, box: b }; };
const tapAt = (page, p) => page.touchscreen.tap(p.x, p.y);
/** A point on a bottom sheet's backdrop, above the sheet (the dimmed screen a person taps to dismiss). */
const aboveSheet = async (page) => { const top = await page.evaluate(() => { const sh = Array.from(document.querySelectorAll('.oot-action-sheet')).pop(); return sh ? sh.getBoundingClientRect().top : 0; }); return { x: 206, y: Math.max(8, Math.round(top / 2)), sel: 'backdrop above the sheet (top ' + Math.round(top) + ' px)' }; };
/** The first of these controls whose centre isn't under the open menu: a tap there would act if passed on. */
const firstUncovered = async (page, sels) => {
  for (const sel of sels) {
    const loc = page.locator(sel).first();
    if (!(await loc.count()) || !(await loc.isVisible())) continue;
    const c = await center(loc);
    const covered = await page.evaluate(({ x, y }) => { const el = document.elementFromPoint(x, y); return !!(el && el.closest('.cal-ev-menu, #cal-more-menu, .reh-more-menu, #home-menu-popup, .oot-action-sheet')); }, c);
    if (!covered) return { ...c, sel };
  }
  throw new Error('no uncovered control among ' + sels.join(', '));
};

/** Where the person is and what's on top (read-only). */
const where = (page) => page.evaluate(() => {
  const vis = (el) => !!el && getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0;
  const drawer = document.getElementById('cal-drawer');
  const sheet = document.getElementById('reh-sheet');
  return {
    tab: (document.querySelector('.sc.on') || {}).id || '',
    drawer: vis(drawer) ? Array.from(drawer.querySelectorAll('.cal-event-detail-card .cal-event-title')).map((e) => e.textContent.replace(/\s+/g, ' ').trim()).join(' | ') : null,
    sheet: sheet ? (sheet.getAttribute('data-status-sheet') === '1' ? 'status:' : sheet.getAttribute('data-sheet') + ':') + (sheet.getAttribute('data-proposal-id') || '') : null,
    details: document.querySelector('#gig-detail-modal.on .r366-gig-title') ? document.querySelector('#gig-detail-modal.on .r366-gig-title').textContent.trim() : null,
    list: (document.getElementById('proposals-list') || { style: {} }).style.display === 'block',
    share: vis(document.getElementById('oot-schedshare')),
    adding: vis(document.getElementById('evm')) || !!document.querySelector('.ov.on#evm'),
    confirm: vis(document.getElementById('app-confirm'))
  };
});

/**
 * The four ways out of a ⋮, on a touch screen. menuSel: what must be visible while open. outside: a point that would
 * do something if the tap were passed on. Returns a row for the report.
 */
// The ⋮ can sit in a drawer that is still sliding up: wait until it stops moving before taking its position, or a slower
// machine taps where it used to be (the drawer's backdrop) and closes the drawer (CI, Dec 8).
async function settled(loc) {
  let prev = null;
  for (let i = 0; i < 40; i++) {
    const b = await loc.boundingBox();
    if (b && prev && Math.abs(b.x - prev.x) < 0.5 && Math.abs(b.y - prev.y) < 0.5) return;
    prev = b; await loc.page().waitForTimeout(50);
  }
  throw new Error('the ⋮ kept moving for 2 s');
}
async function menuCheck(page, name, dotsSel, menuSel, outside) {
  const dots = page.locator(dotsSel).first();
  await settled(dots);
  const at = await center(dots);
  const isOpen = async () => (await page.locator(menuSel).count()) > 0 && await page.locator(menuSel).first().isVisible();
  const before = await where(page);
  const row = { menu: name };
  await tapAt(page, at); await page.waitForTimeout(250);
  row.opens = await isOpen();
  // A tall bottom sheet can reach over its own ⋮ (Home ⋮ since Dec 10): a tap there would land on the sheet, so a person
  // closes it with its × instead. Otherwise the tap lands on the backdrop (or the pop-up's dots) and closes it.
  const dotsUnderSheet = await page.evaluate(({ x, y }) => { const el = document.elementFromPoint(x, y); return !!(el && el.closest('.oot-action-sheet')); }, at);
  if (dotsUnderSheet) { row.dotsCovered = 'the sheet covers the ⋮: closed with its ×'; await page.locator('.oot-action-backdrop .songs-sheet-x').last().tap(); }
  else await tapAt(page, at);
  await page.waitForTimeout(350);
  row.sameDotsClose = !(await isOpen());
  row.screenAfterToggle = JSON.stringify(await where(page)) === JSON.stringify(before);
  if (outside) {
    await tapAt(page, at); await page.waitForTimeout(250);
    const o = typeof outside === 'function' ? await outside() : outside;
    row.outsideTap = o.sel || 'point';
    await tapAt(page, o); await page.waitForTimeout(450);
    row.outsideCloses = !(await isOpen());
    row.screenAfterOutside = JSON.stringify(await where(page)) === JSON.stringify(before);
  }
  await tapAt(page, at); await page.waitForTimeout(250);
  await phoneBack(page);
  row.backCloses = !(await isOpen());
  row.screenAfterBack = JSON.stringify(await where(page)) === JSON.stringify(before);
  if (!row.screenAfterBack || !row.screenAfterOutside) row.where = { before, after: await where(page) };
  return row;
}

test('IX1–IX3 interaction pass: ⋮ menus everywhere; Proposal Status → Edit round trip with two open proposals; one Share rehearsal path; one calendar file per tap', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('IX-rich', [], null, CTX);
  const dana = await J.phone('IX-dana', [], null, CTX);
  await rich.ctx.addInitScript(SHARE_SHEET);
  await J.startBand(rich, 'Rich', 'rich@example.test', 'Fictional Fridays');
  await J.join(dana, await J.inviteLink(rich.page), 'Dana', 'dana@example.test', 'Fictional Fridays');
  const page = rich.page;
  let downloads = 0; page.on('download', () => { downloads++; });
  const T = new Date(new Date().setHours(12, 0, 0, 0));
  const R = plus(T, 4), G = plus(T, 5);
  await J.addRehearsal(page, { months: monthsFrom(R), day: R.getDate(), title: 'Run-through', loc: 'The Garage', start: '7:00 PM', end: '9:00 PM' });
  await J.addGig(page, { months: monthsFrom(G), day: G.getDate(), name: 'Harbor Night', venue: 'Harbor Lights Supper Club', loadin: '5:30 PM', settime: '7:30 PM' });
  // Two open proposals (Calendar ⋮ → Rehearsal proposals → + New proposal, twice).
  const propose = async (title, dates) => {
    await J.openTab(page, 'cal', '#calendar-hero');
    await page.tap('#cal-viewbar .cal-more');
    await page.tap('#cal-more-menu [data-k="proposals"]');
    await page.tap('#proposals-list .r828-proposal-add-btn');   // Rehearsal proposals → + New proposal
    await page.waitForSelector('#reh-sheet .reh-field-title');
    await page.fill('#reh-sheet .reh-field-title', title);
    for (let i = 0; i < dates.length; i++) {
      if (i) await page.tap('#reh-sheet .reh-add-date');
      await page.locator('#reh-sheet .reh-date-row').nth(i).locator('.reh-date').fill(ymd(dates[i]));
    }
    await page.tap('#reh-sheet .reh-save-proposal');
    await waitForToast(page, (t) => t.text.includes('Proposal posted'));
    if (await page.locator('#proposals-list .r828-proposal-close-btn').isVisible()) await page.tap('#proposals-list .r828-proposal-close-btn');
  };
  await propose('Alpha Session', [plus(T, 8), plus(T, 9)]);
  await propose('Bravo Session', [plus(T, 10)]);
  await page.waitForTimeout(600);
  assert.equal(await page.locator('#cal-viewbar .cal-action').count(), 0, 'Rich proposed both; Dana still owes votes: nothing for Rich to do');
  // Dana answers Bravo: yes (from the list → Bravo's status → Vote).
  const dp = dana.page;
  await dp.reload(); await J.homeShows(dp, 'Fictional Fridays');
  await J.openTab(dp, 'cal', '#calendar-hero');
  await dp.waitForSelector('#cal-viewbar .cal-action[data-kind="vote"][data-n="2"]', { timeout: 15000 });
  assert.equal((await dp.innerText('#cal-viewbar .cal-action')).trim(), '2 votes needed');
  await dp.tap('#cal-viewbar .cal-action');   // two need her vote → the list
  await dp.waitForSelector('#proposals-list .reh-open-status');
  await dp.locator('#proposals-list .reh-open-status', { hasText: 'Bravo Session' }).tap();
  await dp.waitForSelector('#reh-sheet[data-status-sheet="1"] [data-reh-action="vote"]');
  await dp.tap('#reh-sheet [data-reh-action="vote"]');
  await dp.locator('#reh-sheet .reh-vote-row').first().locator('.reh-answer[data-answer="yes"]').tap();
  await dp.tap('#reh-sheet .reh-save-vote');
  await dp.waitForSelector('#reh-sheet[data-status-sheet="1"] .reh-card');
  assert.match(await dp.innerText('#reh-sheet .reh-count'), /^2 of 2 responded$/, 'Vote returned Dana to Bravo\'s status, updated');

  // ── IX1: every distinct ⋮ on a touch screen ──
  const rows = [];
  // a) Calendar ⋮.
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, monthsFrom(T));
  // Calendar ⋮ is a bottom sheet since Dec 10: its backdrop covers every date cell, so the outside tap is the backdrop
  // above the sheet (a date cell low on the screen sits under the sheet itself, where a tap chooses an item).
  rows.push(await menuCheck(page, 'Calendar ⋮ (bottom sheet)', '#cal-viewbar .cal-more', '#cal-more-menu', () => aboveSheet(page)));
  // An item runs once and closes the menu.
  await page.tap('#cal-viewbar .cal-more');
  await page.tap('#cal-more-menu [data-k="proposals"]');
  await page.waitForSelector('#proposals-list .reh-card');
  assert.equal(await page.locator('#cal-more-menu').count(), 0, 'choosing an item closes the menu');
  assert.equal(await page.locator('#proposals-list .r828-proposal-workspace-head').count(), 1, 'the list opened once');
  await page.tap('#proposals-list .r828-proposal-close-btn');
  // b) Ready to confirm (everyone has answered Bravo) isn't a bar button any more: ⋮ carries a dot and its own
  //    accessible name, and the proposals list puts Ready to confirm on Bravo itself, beside Confirm rehearsal.
  await page.waitForSelector('#cal-viewbar .cal-more[data-due="1"]', { timeout: 15000 });
  assert.equal(await page.locator('#cal-viewbar .cal-action').count(), 0, 'no action button for confirming');
  assert.match(await page.getAttribute('#cal-viewbar .cal-more', 'aria-label'), /ready to confirm/);
  const mBox = (await center(page.locator('#cal-viewbar .cal-more'))).box;
  assert.ok(mBox.width >= 44 && mBox.height >= 44, 'the ⋮ is large enough to tap');
  await page.tap('#cal-viewbar .cal-more');
  await page.tap('#cal-more-menu [data-k="proposals"]');
  await page.waitForSelector('#proposals-list .reh-card[data-ready="1"] .reh-ready');
  assert.match(await page.innerText('#proposals-list .reh-card[data-ready="1"] .reh-title'), /Bravo Session/);
  await page.locator('#proposals-list .reh-card[data-ready="1"] .reh-open-status').first().tap();
  await page.waitForSelector('#reh-sheet[data-status-sheet="1"] [data-reh-action="confirm"]');
  assert.match(await page.innerText('#reh-sheet .reh-card .reh-title'), /Bravo Session/);
  assert.equal(await page.locator('#cal-more-menu').count(), 0, 'choosing an item closed ⋮');
  await page.tap('#reh-sheet button[aria-label="Close"]');
  if (await page.locator('#proposals-list .r828-proposal-close-btn').isVisible().catch(() => false)) await page.tap('#proposals-list .r828-proposal-close-btn');
  await page.tap('#cal-viewbar .cal-more');
  assert.ok(await page.isVisible('#cal-more-menu'), 'tapping ⋮ opened the menu');
  assert.equal((await where(page)).list, false, 'tapping ⋮ didn\'t open the proposals');
  await shot(page, 'ix1-a-calendar-menu-beside-action');
  await page.mouse.click(6, 120); await page.waitForSelector('#cal-more-menu', { state: 'detached' });   // Calendar ⋮ is a bottom sheet (Dec 10): a tap above it closes it
  rows.push({ menu: 'Calendar ⋮ with a proposal ready to confirm', opens: true, sameDotsClose: true, outsideCloses: true, backCloses: true, screenAfterToggle: true, screenAfterOutside: true, screenAfterBack: true, note: 'dot on ⋮; Ready to confirm on the proposal' });
  // c) Drawer card ⋮ (the ⋮ sheet since CAL-EV-MENU-NAVY, like the others): the outside tap lands on the backdrop above the sheet.
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, monthsFrom(G));
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + G.getDate() + '$') }) }).first().tap();
  await page.waitForSelector('#cal-drawer .cal-event-detail-card .cal-ev-kebab');
  rows.push(await menuCheck(page, 'Drawer card ⋮ (bottom sheet)', '#cal-drawer .cal-event-detail-card .cal-ev-kebab', '.cal-ev-menu', () => aboveSheet(page)));
  await page.evaluate(() => { try { closeDayDrawer(); } catch (e) {} });
  // d) Proposal Status ⋮: the standard ⋮ sheet since POP-MENUS-NAVY (it was a pop-up inside the status sheet); a tap on its backdrop closes it.
  await openProposalsMenu(page);
  await page.locator('#proposals-list .reh-open-status', { hasText: 'Alpha Session' }).tap();
  await page.waitForSelector('#reh-sheet[data-status-sheet="1"] .reh-more');
  rows.push(await menuCheck(page, 'Proposal Status ⋮ (bottom sheet)', '#reh-sheet .reh-more', '.oot-action-backdrop > .reh-more-menu', () => aboveSheet(page)));   // POP-MENUS-NAVY: the standard ⋮ sheet
  await page.tap('#reh-sheet button[aria-label="Close"]');
  if (await page.locator('#proposals-list .r828-proposal-close-btn').isVisible()) await page.tap('#proposals-list .r828-proposal-close-btn');
  // e) Proposal card ⋮ in the list.
  await openProposalsMenu(page);
  await page.waitForSelector('#proposals-list .reh-card .reh-more');
  rows.push(await menuCheck(page, 'Proposal card ⋮ in the list (bottom sheet)', '#proposals-list .reh-card .reh-more', '.oot-action-backdrop > .reh-more-menu', () => aboveSheet(page)));
  await page.tap('#proposals-list .r828-proposal-close-btn');
  // f) Home ⋮ (a bottom sheet since Dec 10, like the others): the outside tap lands on the backdrop above the sheet.
  await J.openTab(page, 'home', '#home-menu-btn');
  rows.push(await menuCheck(page, 'Home ⋮ (bottom sheet)', '#home-menu-btn', '#home-menu-popup', () => aboveSheet(page)));
  // g) Bottom-sheet ⋮ menus (backdrop): Setlists, Songs, Band roster, Pay, a rehearsal's details.
  for (const [tab, btn, sheet, label] of [['sets', '#setlists-menu-btn', '#setlists-action-backdrop', 'Setlists ⋮ (bottom sheet)'], ['songs', '#songs-menu-btn', '#songs-action-backdrop', 'Songs ⋮ (bottom sheet)'], ['band', '#band-roster-menu-btn', '#band-roster-action-backdrop', 'Band roster ⋮ (bottom sheet)'], ['pay', '#pay-menu-btn', '#pay-action-backdrop', 'Pay ⋮ (bottom sheet)']]) {
    try { await J.openTab(page, tab, btn); } catch (e) { rows.push({ menu: label, note: 'not shown in this band' }); continue; }
    rows.push(await menuCheck(page, label, btn, sheet, () => aboveSheet(page)));
  }
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, monthsFrom(R));
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + R.getDate() + '$') }) }).first().tap();
  await page.locator('#cal-drawer .cal-event-detail-card .cal-event-title', { hasText: 'Run-through' }).first().tap();
  await page.waitForSelector('#gig-detail-modal.on #r366-gig-menu-wrap button');
  rows.push(await menuCheck(page, 'Rehearsal Details ⋮ (bottom sheet)', '#gig-detail-modal #r366-gig-menu-wrap button', '#detail-action-backdrop', () => aboveSheet(page)));
  await phoneBack(page);
  fs.writeFileSync(path.join(OUT, 'ix1-menus.json'), JSON.stringify(rows, null, 2));
  for (const r of rows) {
    if (r.note === 'not shown in this band') continue;
    for (const k of ['opens', 'sameDotsClose', 'screenAfterToggle', 'outsideCloses', 'screenAfterOutside', 'backCloses', 'screenAfterBack']) {
      if (k in r) assert.ok(r[k], r.menu + ': ' + k + ' ' + JSON.stringify(r));
    }
  }

  // ── IX2: Proposal Status → ⋮ → Edit proposal, with two open proposals ──
  await openProposalsMenu(page);
  await page.waitForSelector('#proposals-list .reh-open-status');
  const bravoId = await page.locator('#proposals-list .reh-card', { hasText: 'Bravo Session' }).getAttribute('data-proposal-id');
  await page.locator('#proposals-list .reh-open-status', { hasText: 'Bravo Session' }).tap();
  const atBravo = async (msg) => { await page.waitForSelector('#reh-sheet[data-status-sheet="1"][data-proposal-id="' + bravoId + '"] .reh-card'); assert.match(await page.innerText('#reh-sheet .reh-card .reh-title'), /Bravo Session/, msg); };
  await atBravo('Bravo\'s status');
  // The status label is a plain label, not a button.
  const badge = await page.evaluate(() => { const b = document.querySelector('#reh-sheet .reh-badge'); const cs = getComputedStyle(b); return { text: b.innerText.replace(/\s+/g, ''), border: cs.borderStyle, bg: cs.backgroundColor, events: cs.pointerEvents, tag: b.tagName }; });
  assert.deepEqual(badge, { text: '●Open', border: 'none', bg: 'rgba(0, 0, 0, 0)', events: 'none', tag: 'SPAN' });
  // ⋮ then its ×: open, closed; still Bravo's status (the ⋮ is the standard sheet, POP-MENUS-NAVY).
  await page.tap('#reh-sheet .reh-more'); assert.ok(await page.isVisible('.oot-action-backdrop > .reh-more-menu'));
  await page.tap('.reh-more-menu .songs-sheet-x'); assert.equal(await page.locator('.reh-more-menu').count(), 0, '× closes ⋮');
  await atBravo('still Bravo after ⋮ and ×');
  await shot(page, 'ix2-a-bravo-status-open-label');
  // Edit → move the date → Save → Bravo's status, updated at once.
  const NEWD = plus(T, 11);
  await page.tap('#reh-sheet .reh-more');
  await page.tap('body > .oot-action-backdrop .reh-more-menu [data-reh-action="edit"]');
  await page.waitForSelector('#reh-sheet .reh-save-proposal');
  await page.locator('#reh-sheet .reh-date-row').first().locator('.reh-date').fill(ymd(NEWD));
  await page.tap('#reh-sheet .reh-save-proposal');
  await page.waitForSelector('#app-confirm', { state: 'visible' });
  await page.tap('#app-confirm-ok');
  await waitForToast(page, (t) => t.text.startsWith('Proposal updated'));
  await atBravo('Save → Bravo\'s status');
  assert.match(await page.innerText('#reh-sheet .reh-opt-label'), new RegExp('^' + dayShort(NEWD).replace(/,/g, ',?')), 'the new date, at once');
  assert.equal(await page.innerText('#reh-sheet .reh-count'), '0 of 2 responded', 'the count, at once: Dana and Rich answer the changed date again (Rich too: RF-G1)');
  assert.equal(await page.innerText('#reh-sheet .reh-new'), 'CHANGED');
  await shot(page, 'ix2-b-after-save-bravo-updated');
  // Edit → × → Bravo.
  await page.tap('#reh-sheet .reh-more'); await page.tap('body > .oot-action-backdrop .reh-more-menu [data-reh-action="edit"]');
  await page.waitForSelector('#reh-sheet .reh-save-proposal');
  await page.tap('#reh-sheet button[aria-label="Close"]');
  await atBravo('× → Bravo\'s status');
  // Edit → phone Back → Bravo.
  await page.tap('#reh-sheet .reh-more'); await page.tap('body > .oot-action-backdrop .reh-more-menu [data-reh-action="edit"]');
  await page.waitForSelector('#reh-sheet .reh-save-proposal');
  await phoneBack(page);
  await atBravo('phone Back → Bravo\'s status');
  // Nothing changed: Save stays dimmed (SAVE-WHEN-CHANGED), and × goes back with no Discard prompt.
  await page.tap('#reh-sheet .reh-more'); await page.tap('body > .oot-action-backdrop .reh-more-menu [data-reh-action="edit"]');
  await page.waitForSelector('#reh-sheet .reh-save-proposal');
  assert.ok(await page.isDisabled('#reh-sheet .reh-save-proposal'), 'Save is dimmed until something changes');
  await page.tap('#reh-sheet button[aria-label="Close"]');
  await atBravo('no changes → Bravo\'s status');
  // Back from the status → the list it was opened from.
  await phoneBack(page);
  const w2 = await where(page);
  assert.equal(w2.sheet, null); assert.equal(w2.list, true, 'Back from the status → the proposals list');
  await page.tap('#proposals-list .r828-proposal-close-btn');

  // ── IX3: Share rehearsal (one path) and Add to my calendar (one file) ──
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, monthsFrom(R));
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + R.getDate() + '$') }) }).first().tap();
  const card = page.locator('#cal-drawer .cal-event-detail-card', { hasText: 'Run-through' }).first();
  await card.locator('.cal-ev-kebab').waitFor();
  const fromDrawer = await where(page);
  // Its ⋮ (owner): Edit, Share, Delete — Share once, in the card's ⋮ (the cleanup's reference layout).
  await card.locator('.cal-ev-kebab').tap();
  assert.deepEqual(await page.$$eval('.cal-ev-menu .cal-ev-item .songs-sheet-btn-label', (els) => els.map((e) => e.innerText.trim())), ['Edit rehearsal', 'Share rehearsal', 'Cancel rehearsal…', 'Delete rehearsal…']);
  await shot(page, 'ix3-a-drawer-share-rehearsal');
  await page.locator('.cal-ev-menu .cal-ev-share').tap();
  await page.waitForSelector('#oot-schedshare .ss-one');
  const pv = { brand: await page.innerText('#oot-schedshare .onb-brand'), title: await page.innerText('#oot-schedshare .ss-one-title'), when: await page.innerText('#oot-schedshare .ss-one-when'), where: await page.innerText('#oot-schedshare .ss-one-where'),
    dest: await page.$$eval('#oot-schedshare .ss-dest button', (bs) => bs.map((b) => b.getAttribute('data-d'))), shared: await page.evaluate(() => window.__shared.length) };
  assert.deepEqual(pv, { brand: 'Share rehearsal', title: 'Run-through', when: dayShort(R) + ' · 7:00–9:00 PM', where: 'The Garage', dest: ['chat', 'member', 'text', 'email', 'ics', 'icsdl'], shared: 0 }, 'name, date and time first; the phone\'s share menu not opened yet');
  await shot(page, 'ix3-b-preview-from-drawer');
  // Text message: the format Rich approved on his Galaxy (the share menu opens only now).
  await page.tap('#oot-schedshare .ss-text');
  await page.waitForFunction(() => window.__shared.length === 1);
  const sms = await page.evaluate(() => window.__shared[0].text);
  assert.ok(sms.split('\n').includes(dayShort(R) + ' · Rehearsal · Run-through') && sms.includes('\n7:00–9:00 PM\n') && sms.includes('📍 The Garage'), sms);
  assert.deepEqual(await where(page), fromDrawer, 'after sharing → the same drawer');
  assert.equal(await page.locator('.oot-action-backdrop').count(), 0, 'sharing finished the job: the ⋮ does not come back');
  // × and Back from the preview → the same drawer.
  await card.locator('.cal-ev-kebab').tap(); await page.locator('.cal-ev-menu .cal-ev-share').tap();
  await page.waitForSelector('#oot-schedshare .ss-one');
  await page.tap('#oot-schedshare .ss-close');
  // CLOSE-BACK-ALL (the bandleader, Dec 25): closing a screen opened from a ⋮ brings that ⋮ back; its × then closes it.
  await page.waitForSelector('.oot-action-backdrop[data-oot-returned] .cal-ev-menu', { timeout: 3000 });
  await page.locator('.oot-action-backdrop[data-oot-returned] .songs-sheet-x').tap(); await page.waitForTimeout(300);
  assert.deepEqual(await where(page), fromDrawer, '× → the card’s ⋮ → its × → the same drawer');
  await card.locator('.cal-ev-kebab').tap(); await page.locator('.cal-ev-menu .cal-ev-share').tap();
  await page.waitForSelector('#oot-schedshare .ss-one');
  await phoneBack(page);
  assert.equal(await page.locator('.oot-action-backdrop[data-oot-returned] .cal-ev-menu').count(), 1, 'Back → the card’s ⋮ it was opened from');
  await phoneBack(page);
  assert.deepEqual(await where(page), fromDrawer, 'Back → the same drawer');
  // The full details: what a musician came to read; Share lives on the card (no second Share here).
  await card.locator('.cal-event-title').tap();
  await page.waitForSelector('#gig-detail-modal.on .r382-rh-hero');
  await page.click('#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab');
  assert.ok(!(await page.$$eval('#detail-action-sheet .songs-sheet-btn-label', (els) => els.map((e) => e.textContent.trim()))).includes('Share rehearsal'), 'no second Share in Details');
  await page.click('#detail-action-sheet .songs-sheet-x');
  // Download calendar file is in ⋮ (CAL-FILE-NOTICE): a double tap downloads one file; the message says what happened, nothing more.
  assert.equal(await page.locator('#gig-detail-modal .oot-cal:not([hidden])').count(), 0, 'no calendar card on the details');
  const before = downloads;
  await page.click('#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#detail-action-sheet .songs-sheet-btn', { hasText: 'Download calendar file' }).dblclick()]);
  await page.waitForTimeout(1200);
  assert.equal(downloads - before, 1, 'one tap (even a double tap) → one file');
  const t = await waitForToast(page, (x) => x.text.startsWith('Calendar file downloaded'));
  assert.equal(t.text, 'Calendar file downloaded. Open it to add this rehearsal.');
  const [ev] = ICS.parse(fs.readFileSync(await dl.path(), 'utf8'));
  assert.deepEqual([ev.SUMMARY, ev.DTSTART, ev.DTEND, ev.LOCATION], ['Run-through', ymd(R).replace(/-/g, '') + 'T190000', ymd(R).replace(/-/g, '') + 'T210000', 'The Garage']);
  assert.equal(await page.locator('#gig-detail-modal .oot-cal:not([hidden])').count(), 0, 'still no card: nothing to fix');
  assert.ok(!/In my phone calendar|In your phone calendar/.test(await page.innerText('body')), 'no claim that it is in the calendar');
  // ⋮ now says when it was last downloaded, and an intentional retry still works.
  await page.waitForTimeout(1600);
  await page.click('#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab');
  assert.match(await page.innerText('#detail-action-sheet'), /Download calendar file again\s+Last downloaded [A-Z][a-z]{2} \d+\. One-time copy/);
  await shot(page, 'ix3-c-details-last-downloaded');
  await Promise.all([page.waitForEvent('download'), page.locator('#detail-action-sheet .songs-sheet-btn', { hasText: 'Download calendar file again' }).tap()]);
  assert.equal(downloads - before, 2, 'Download again: a second, intentional file');
  await phoneBack(page);
  assert.deepEqual(await where(page), fromDrawer, 'Back from details → the same drawer');
  for (const s of [rich, dana]) await s.ctx.close();
});
