// Browser story AG1: Calendar → Agenda has ONE filter button (beside Upcoming / Past and + Event) that opens a
// bottom panel of event types; Share band schedule lives in Calendar ⋮; a ticket for gigs and a microphone for
// rehearsals in Month, Agenda, day details and the key. Rich's Galaxy acceptance check, emulated.
//
// Shortcuts (named, per CLAUDE.md): the band's schedule (20 events) and one personal "Only me" entry are written
// directly with rules disabled (booking each through the sheets is covered by CE1, GF1, SH1); `?accounts=1` and the
// emulator test build; the phone's Back is page.goBack(); larger text is emulated as a narrower CSS viewport
// (what Android's font scale does to a web page); icons drawn by CSS are read with getComputedStyle.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs, seed } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys, agendaFilter, agendaFilterState, shareSchedule, menuCameBack } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Fictional Fridays';
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const BIG = { viewport: { width: 317, height: 592 }, deviceScaleFactor: 3.4, isMobile: true, hasTouch: true };   // ~130% text
const OUT = process.env.OOT_WRITE_AGENDA_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'agendafilter') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-agenda-'));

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

const shot = async (page, name) => { await page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } }); await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
const phoneBack = async (page) => { await page.goBack({ waitUntil: 'commit' }).catch(() => {}); await page.waitForTimeout(700); };
const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const plus = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
async function agenda(page) {
  await J.openTab(page, 'cal', '#calendar-hero');
  if (await page.locator('#cal-viewseg button[data-v="agenda"][aria-pressed="false"]').count()) await page.click('#cal-viewseg button[data-v="agenda"]');
  await page.waitForSelector('#cal-agenda .ag-list');
}
const kinds = (page) => page.$$eval('#cal-agenda .ag-row', (rs) => [...new Set(rs.map((r) => (r.className.match(/ag-k-(\w+)/) || [])[1]))].sort());
const lastReachable = (page) => page.evaluate(() => {
  const l = document.querySelector('#cal-agenda .ag-list'); const rows = l.querySelectorAll('.ag-row'); const r = rows[rows.length - 1].getBoundingClientRect(); const L = l.getBoundingClientRect();
  const t = document.getElementById('tabs').getBoundingClientRect().top;
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return r.bottom <= Math.min(L.bottom, t) + 1 && !!hit && hit.closest('.ag-row') === rows[rows.length - 1];
});
const oneRow = (page) => page.evaluate(() => {
  const els = ['.ag-scope', '.ag-filter', '.ag-add'].map((s) => document.querySelector('#cal-agenda ' + s).getBoundingClientRect());
  const list = document.querySelector('#cal-agenda .ag-list').getBoundingClientRect();
  const mid = (r) => r.top + r.height / 2;
  return { sameRow: els.every((r) => Math.abs(mid(r) - mid(els[0])) < 4), aboveList: els.every((r) => r.bottom <= list.top + 1), inView: els.every((r) => r.left >= 0 && r.right <= innerWidth),
    labelFits: (() => { const f = document.querySelector('#cal-agenda .ag-filter').getBoundingClientRect(); const n = document.querySelector('#cal-agenda .ag-filter-note'); return f.width >= 44 && f.height >= 44 && (!n || n.getBoundingClientRect().right <= innerWidth); })() };
});

test('AG1 Agenda: one Filter button above the list (Filter / Rehearsals / Gigs + Rehearsals / N event types), a bottom panel (Show events, Show all types, × and Back dismiss), the selection and scroll survive opening an event; Share band schedule in Calendar ⋮ shares the selected band events, never personal ones; the same ticket and microphone in Month, Agenda, day details and the key; at larger text too', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('AG1-rich', [], null, CTX);
  await rich.ctx.addInitScript(() => { window.__shared = []; Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true }); Object.defineProperty(navigator, 'share', { configurable: true, value: async (d) => { window.__shared.push({ text: d.text || '' }); } }); });
  const page = rich.page;
  await J.startBand(rich, 'Rich', 'rich@example.test', BAND);
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const uid = (await listDocs(testEnv, 'bands'))[B].ownerUid;
  // SHORTCUT: the schedule — 10 gigs, 7 rehearsals, 2 unavailable days, 1 important date — and Rich's own dentist visit.
  const w = [];
  for (let i = 0; i < 10; i++) { const id = 'g' + i, d = plus(2 + i * 4); w.push([`bands/${B}/events/${id}`, { id, date: ymd(d), type: 'gig', title: 'Gig ' + (i + 1), note: 'Venue ' + (i + 1) }], [`bands/${B}/gigdetails/${id}`, { venue: 'Venue ' + (i + 1), settime: '8:00 PM', loadin: '6:30 PM' }]); }
  for (let i = 0; i < 7; i++) { const id = 'r' + i, d = plus(3 + i * 5); w.push([`bands/${B}/events/${id}`, { id, date: ymd(d), type: 'rehearsal', title: 'Rehearsal ' + (i + 1), note: 'Garage', startTime: '19:00', endTime: '21:00' }], [`bands/${B}/agendas/${id}`, { songs: [], notes: '', startTime: '7:00 PM', endTime: '9:00 PM', focus: '' }]); }
  for (let i = 0; i < 2; i++) { const id = 'b' + i; w.push([`bands/${B}/events/${id}`, { id, date: ymd(plus(5 + i * 9)), type: 'blackout', scope: 'member', memberId: uid, memberName: 'Rich', title: 'Unavailable', note: '', updatedBy: uid }]); }
  w.push([`bands/${B}/importantDates/i0`, { title: 'Band photo shoot', date: ymd(plus(11)), recurring: false, allDay: true }]);
  w.push([`users/${uid}/personal/p0`, { title: 'Dentist', date: ymd(plus(4)), start: '10:00', end: '11:00', note: '', shareWith: [], updatedAt: 1 }]);
  await seed(testEnv, w);
  await page.reload(); await J.homeShows(page, BAND);

  // 1. One Filter button, beside Upcoming / Past and + Event, above the list; no type pills; Share is in ⋮.
  await agenda(page);
  assert.deepEqual(await agendaFilterState(page), { label: 'Filter', active: false });
  assert.equal(await page.locator('#cal-agenda .ag-filter').count(), 1);
  assert.equal(await page.locator('#cal-agenda .ag-f, #cal-agenda .ag-share').count(), 0, 'no pills, no standalone Share');
  assert.deepEqual(await oneRow(page), { sameRow: true, aboveList: true, inView: true, labelFits: true });
  await shot(page, 'ag1-a-filter-all');
  await page.click('#cal-viewbar .cal-more');
  assert.ok(await page.isVisible('#cal-more-menu [data-k="share"]'), 'Share band schedule in Calendar ⋮');
  await page.mouse.click(6, 120); await page.waitForSelector('#cal-more-menu', { state: 'detached' });   // Calendar ⋮ is a bottom sheet (Dec 10): a tap above it closes it

  // 2. The panel: Rehearsals only → "Rehearsals", gold.
  await page.click('#cal-agenda .ag-filter');
  await page.waitForSelector('#ag-filter-sheet .agf-cb');
  assert.deepEqual(await page.$$eval('#ag-filter-sheet .agf-name', (e) => e.map((x) => x.textContent)), ['Gig', 'Rehearsal', 'Blackout', 'Custom', 'Personal', 'Busy'], 'the five types, then bandmates’ busy time (BUSY-MARK-3)');
  await shot(page, 'ag1-b-panel');
  await page.click('#ag-filter-sheet .agf-close');
  await agendaFilter(page, ['rehearsal']);
  assert.deepEqual(await agendaFilterState(page), { label: 'Rehearsals', active: true });
  assert.deepEqual(await kinds(page), ['rehearsal']);
  const border = await page.$eval('#cal-agenda .ag-filter', (b) => getComputedStyle(b).borderTopColor);
  assert.equal(border, 'rgb(245, 197, 24)', 'gold outline while filtering');
  await shot(page, 'ag1-c-rehearsals');
  // × and Back leave the selection as it was.
  for (const dismiss of ['x', 'back']) {
    await page.click('#cal-agenda .ag-filter');
    await page.locator('#ag-filter-sheet .agf-cb[data-k="gig"]').check();
    if (dismiss === 'x') await page.click('#ag-filter-sheet .agf-close'); else await phoneBack(page);
    await page.waitForSelector('#ag-filter-sheet', { state: 'detached' });
    assert.deepEqual(await agendaFilterState(page), { label: 'Rehearsals', active: true }, dismiss + ' dismisses the change');
    assert.ok(await page.isVisible('#sc-cal.on #cal-agenda'), 'still on Agenda after ' + dismiss);
  }
  // Nothing selected can't be applied.
  await page.click('#cal-agenda .ag-filter');
  await page.locator('#ag-filter-sheet .agf-cb[data-k="rehearsal"]').uncheck();
  assert.equal(await page.isDisabled('#ag-filter-sheet .agf-apply'), true);
  assert.match(await page.innerText('#ag-filter-sheet .agf-hint'), /at least one/);
  await page.click('#ag-filter-sheet .agf-close');

  // 3. Gigs and Rehearsals together: both kinds, one button, the last event reachable.
  await agendaFilter(page, ['gig', 'rehearsal']);
  assert.deepEqual(await agendaFilterState(page), { label: 'Gigs + Rehearsals', active: true });
  assert.deepEqual(await kinds(page), ['gig', 'rehearsal']);
  assert.equal(await page.locator('#cal-agenda .ag-filter:visible').count(), 1);
  assert.deepEqual(await oneRow(page), { sameRow: true, aboveList: true, inView: true, labelFits: true });
  await page.locator('#cal-agenda .ag-list').evaluate((el) => { el.scrollTop = el.scrollHeight; });
  await page.waitForTimeout(300);
  assert.ok(await lastReachable(page), 'the last event is fully visible and tappable');
  await shot(page, 'ag1-d-gigs-rehearsals-end');
  // Open an event part-way down, press Back: same selection, same place.
  await page.locator('#cal-agenda .ag-list').evaluate((el) => { el.scrollTop = Math.round(el.scrollHeight / 3); });
  await page.waitForTimeout(300);
  const top = await page.locator('#cal-agenda .ag-list').evaluate((el) => el.scrollTop);
  const visibleRow = await page.evaluate(() => { const L = document.querySelector('#cal-agenda .ag-list').getBoundingClientRect(); const r = [...document.querySelectorAll('#cal-agenda .ag-row.ag-k-gig')].find((x) => { const b = x.getBoundingClientRect(); return b.top > L.top + 10 && b.bottom < L.bottom - 10; }); return r ? r.getAttribute('data-i') : null; });
  assert.ok(visibleRow);
  await page.click(`#cal-agenda .ag-row[data-i="${visibleRow}"]`);
  await page.waitForSelector('#gig-detail-modal.on');
  await phoneBack(page);
  await page.waitForSelector('#cal-agenda .ag-list');
  assert.deepEqual(await agendaFilterState(page), { label: 'Gigs + Rehearsals', active: true }, 'the selection survives');
  const back = await page.locator('#cal-agenda .ag-list').evaluate((el) => el.scrollTop);
  assert.ok(Math.abs(back - top) <= 2, `the scroll position survives (${top} → ${back})`);

  // 4. Share band schedule (⋮) previews the selected band events — never the dentist.
  await shareSchedule(page);
  await page.waitForSelector('#oot-schedshare .ss-row');
  const sum = (await page.innerText('#oot-schedshare .ss-sum')).replace(/\s+/g, ' ');
  const rows = await page.$$eval('#oot-schedshare .ss-row', (r) => r.map((x) => x.innerText.replace(/\s+/g, ' ')));
  assert.match(sum, /^Gigs and Rehearsals · Upcoming .* · 17 events$/);
  assert.equal(rows.length, 17);
  assert.ok(!rows.some((r) => /Dentist|Band photo shoot|Blackout|Unavailable/.test(r)), 'only the selected band events; no personal appointment');
  await shot(page, 'ag1-e-share-filtered');
  await page.click('#oot-schedshare .ss-close');
  await menuCameBack(page);   // CLOSE-BACK-ALL: Calendar ⋮ is back at once (MENU-RETURN-FLASH): its ×

  // 5. Three types → "3 event types"; Show all types resets.
  await agendaFilter(page, ['gig', 'rehearsal', 'custom']);
  assert.deepEqual(await agendaFilterState(page), { label: '3 event types', active: true });
  await agendaFilter(page, []);
  assert.deepEqual(await agendaFilterState(page), { label: 'Filter', active: false });

  // 6. Icons: the same ticket for gigs and microphone for rehearsals (one SVG each) in Agenda, the key, Month and day details.
  const useOf = (loc) => loc.first().locator('svg.oot-evt-ico use').first().getAttribute('href');
  assert.equal(await useOf(page.locator('#cal-agenda .ag-row.ag-k-gig .ag-type')), '#oot-evt-gig');
  assert.equal(await useOf(page.locator('#cal-agenda .ag-row.ag-k-rehearsal .ag-type')), '#oot-evt-rehearsal');
  assert.deepEqual(await page.$$eval('#cal-legend-panel .cal-legend-item[data-evt]', (e) => e.map((x) => [x.querySelector('use').getAttribute('href'), x.textContent.trim()])),
    [['#oot-evt-gig', 'Gig'], ['#oot-evt-rehearsal', 'Rehearsal'], ['#oot-evt-blackout', 'Blackout'], ['#oot-evt-custom', 'Custom'], ['#oot-evt-personal', 'Personal']], 'the key');
  await page.click('#cal-viewseg button[data-v="month"]');
  const g0 = plus(2), r0 = plus(3);
  await J.toMonth(page, (g0.getFullYear() - new Date().getFullYear()) * 12 + g0.getMonth() - new Date().getMonth());
  // Share from Month: the month on screen first — its band dates only, never the dentist.
  await shareSchedule(page);
  await page.waitForSelector('#oot-schedshare .ss-sum');
  const monthName = g0.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  assert.match((await page.innerText('#oot-schedshare .ss-sum')).replace(/\s+/g, ' '), new RegExp('^' + monthName + ' · Gigs, rehearsals and custom dates'));
  assert.equal(await page.getAttribute('#oot-schedshare .ss-scope button[aria-pressed="true"]', 'data-v'), 'month');
  const mRows = await page.$$eval('#oot-schedshare .ss-row', (r) => r.map((x) => x.innerText.replace(/\s+/g, ' ')));
  const mon = g0.toLocaleDateString('en-US', { month: 'short' });
  assert.ok(mRows.length > 0 && mRows.every((r) => r.includes(mon)), 'only ' + monthName + ': ' + JSON.stringify(mRows));
  assert.ok(!mRows.some((r) => /Dentist/.test(r)), 'never a personal appointment');
  await shot(page, 'ag1-f0-share-month');
  await page.click('#oot-schedshare .ss-close');
  await menuCameBack(page);   // CLOSE-BACK-ALL: Calendar ⋮ is back at once (MENU-RETURN-FLASH): its ×
  const cell = (d) => page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + d.getDate() + '$') }) }).first();
  assert.equal(await cell(g0).locator('.cal-marker use').first().getAttribute('href'), '#oot-evt-gig', 'Month: a gig');
  if (r0.getMonth() === g0.getMonth()) assert.equal(await cell(r0).locator('.cal-marker use').first().getAttribute('href'), '#oot-evt-rehearsal', 'Month: a rehearsal');
  await cell(g0).click();
  await page.waitForSelector('#cal-drawer .cal-event-detail-card');
  assert.equal(await page.locator('#cal-drawer .cal-event-detail-card .cal-event-title use').first().getAttribute('href'), '#oot-evt-gig', 'day details');
  await shot(page, 'ag1-f-month-day-details');
  const personalLavender = await page.$eval('#cal-legend-panel .cal-legend-personal svg', (s) => getComputedStyle(s).color);
  assert.equal(personalLavender, 'rgb(185, 163, 255)', 'the personal icon stays lavender');
  await rich.ctx.close();

  // 7. Larger text (the same account on a phone with bigger text): the label fits or says "2 event types".
  const big = await J.phone('AG1-big', [], null, BIG);
  await big.page.goto(J.appUrl());
  await J.waitOnb(big.page, 'welcome');
  await big.page.click('#oot-onboard .onb-go-signin');
  await J.waitOnb(big.page, 'sign-in');
  await big.page.fill('#oot-onboard .onb-email', 'rich@example.test');
  await big.page.fill('#oot-onboard .onb-password', 'band-pass-123');
  await big.page.click('#oot-onboard .onb-submit');
  await J.homeShows(big.page, BAND);
  await agenda(big.page);
  await agendaFilter(big.page, ['gig', 'rehearsal']);
  const st = await agendaFilterState(big.page);
  await big.page.waitForTimeout(600);
  const fit = await oneRow(big.page);
  const directlyAbove = await big.page.evaluate(() => { const f = (document.querySelector('#cal-agenda .ag-filter-note') || document.querySelector('#cal-agenda .ag-filter')).getBoundingClientRect(); const l = document.querySelector('#cal-agenda .ag-list').getBoundingClientRect(); return l.top - f.bottom; });
  assert.ok(st.label === 'Gigs + Rehearsals' || st.label === '2 event types', st.label);
  // Larger text: Upcoming / Past and + Event share a line; the one Filter button runs full width right above the list.
  assert.deepEqual({ aboveList: fit.aboveList, inView: fit.inView, labelFits: fit.labelFits }, { aboveList: true, inView: true, labelFits: true }, 'at larger text: the label fits');
  assert.ok(directlyAbove >= 0 && directlyAbove < 24, 'the Filter button is right above the list (' + directlyAbove + ' px)');
  assert.equal(await big.page.locator('#cal-agenda .ag-filter:visible').count(), 1);
  assert.deepEqual(await kinds(big.page), ['gig', 'rehearsal']);
  await big.page.locator('#cal-agenda .ag-list').evaluate((el) => { el.scrollTop = el.scrollHeight; });
  await big.page.waitForTimeout(300);
  assert.ok(await lastReachable(big.page), 'at larger text: the last event is reachable');
  await shot(big.page, 'ag1-g-larger-text');
  fs.writeFileSync(path.join(OUT, 'ag1-larger-text.json'), JSON.stringify({ label: st.label }, null, 1));
  await big.ctx.close();
});
