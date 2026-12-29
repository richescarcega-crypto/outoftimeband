// Browser tests: Calendar's Month | Agenda as two views of one calendar, with Personal · Only me in both.
// Rich's Galaxy walkthrough as the acceptance test: a private noon–2 PM appointment on a day with a rehearsal,
// found by tapping the date in Month; Agenda scrolled to its final event; edit; return to the same spot.
// Galaxy width with Chrome's address bar (412 × 770), and larger text (Chrome page zoom 130%: 317 × 592 CSS px).
// Fictional band and events, local emulators.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; phones are emulated with Playwright;
//   - a swipe in the Agenda list is Playwright scrolling that list (mouse wheel over it);
//   - the phone's Back button is Playwright's page.goBack();
//   - Firestore is read directly (rules off) only to check what was stored. Nothing is written that way.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, shareSchedule, menuCameBack } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const BIG = { width: 317, height: 592 };
const OUT = process.env.OOT_WRITE_CALVIEW_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'calviews') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-calviews-'));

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

const hideToast = (page) => page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
const shot = async (page, name, clip) => { await hideToast(page); await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, name + '.png'), clip }); };
const phoneBack = async (page) => { await page.goBack({ waitUntil: 'commit' }).catch(() => {}); await page.waitForTimeout(700); };
const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const plus = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const monthsFrom = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
const cell = (page, d) => page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + d.getDate() + '$') }) }).first();
async function monthOn(page, d) {
  await J.openTab(page, 'cal', '#calendar-hero');
  if (await page.locator('#cal-viewseg button[data-v="month"][aria-pressed="false"]').count()) await page.click('#cal-viewseg button[data-v="month"]');
  await page.waitForSelector('#sc-cal .dc', { state: 'visible' });
  await J.toMonth(page, monthsFrom(d));
}
const drawerTitles = (page) => page.$$eval('#cal-drawer .cal-event-detail-card .cal-event-title', (e) => e.map((x) => x.innerText.replace(/\s+/g, ' ').trim()));
/** The last Agenda row: is it fully inside the list's visible box, above Rehearsal Proposals and the tabs, and the thing a tap hits? */
const lastRowReachable = (page) => page.evaluate(() => {
  const list = document.querySelector('#cal-agenda .ag-list'); const rows = list.querySelectorAll('.ag-row'); const row = rows[rows.length - 1];
  const r = row.getBoundingClientRect(), L = list.getBoundingClientRect();
  const blockers = [document.getElementById('tabs'), document.querySelector('#sc-cal .proposals-head')].filter((e) => e && e.getClientRects().length).map((e) => e.getBoundingClientRect().top);
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { inList: r.top >= L.top - 1 && r.bottom <= L.bottom + 1, aboveBars: blockers.every((t) => r.bottom <= t + 1), tappable: !!hit && row.contains(hit), text: row.innerText.replace(/\s+/g, ' ').trim(), scrollTop: list.scrollTop };
});
async function scrollAgendaToEnd(page) {
  const box = await page.locator('#cal-agenda .ag-list').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < 12; i++) { await page.mouse.wheel(0, 600); await page.waitForTimeout(120); }
  await page.waitForTimeout(400);
}

test('CV1 Rich’s walkthrough: a private noon–2 PM appointment on a rehearsal day — typed as 12 and 2 — shows in Month (marker, then both in time order) and Agenda; the final Agenda event is reachable and tappable, Back keeps the spot; edit and move from either view; the view and date carry over; Past; larger text; Dana sees nothing of it', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('CV1-rich', [], null, CTX);
  const dana = await J.phone('CV1-dana', [], null, CTX);
  await J.startBand(rich, 'Rich', 'rich@example.test', 'Fictional Fridays');
  await J.join(dana, await J.inviteLink(rich.page), 'Dana', 'dana@example.test', 'Fictional Fridays');
  const page = rich.page;
  const D = plus(new Date(new Date().setHours(12, 0, 0, 0)), 3);
  const Y = plus(new Date(new Date().setHours(12, 0, 0, 0)), -1);
  // The band's schedule: the rehearsal that day, a past gig, and enough upcoming gigs to fill the list.
  await J.addRehearsal(page, { months: monthsFrom(D), day: D.getDate(), title: 'Run-through', loc: 'Garage', start: '7:00 PM', end: '9:00 PM' });
  await J.addGig(page, { months: monthsFrom(Y), day: Y.getDate(), name: 'Yesterday Brunch', venue: 'Fictional Diner', loadin: '10:00 AM', settime: '11:00 AM' });
  for (let i = 1; i <= 7; i++) await J.addGig(page, { months: monthsFrom(plus(D, i * 2)), day: plus(D, i * 2).getDate(), name: 'Show ' + i, venue: 'Venue ' + i, loadin: '6:00 PM', settime: '8:00 PM' });
  await J.addGig(page, { months: monthsFrom(plus(D, 16)), day: plus(D, 16).getDate(), name: 'The Last One', venue: 'Fictional Final Hall', loadin: '5:00 PM', settime: '7:00 PM' });

  // First visit: Month.
  await J.openTab(page, 'cal', '#calendar-hero');
  assert.equal(await page.getAttribute('#cal-viewseg button[data-v="month"]', 'aria-pressed'), 'true', 'Month on the first visit');
  assert.equal(await page.isVisible('#sc-cal .evl-head'), false, 'All events is retired (Agenda is the list)');
  assert.ok(await page.isVisible('#cal-viewbar .cal-more'), 'Calendar ⋮ beside Month | Agenda');
  assert.equal(await page.locator('#cal-viewbar .cal-action').count(), 0, 'no proposal action button while none are open');

  // Rich: tap the date → + Add event → Personal · Only me; From "12" → To shows 12:00 PM; To "2" → 2:00 PM.
  await monthOn(page, D);
  await cell(page, D).click();
  await page.waitForSelector('#cal-drawer .cal-drawer-add-btn');
  await page.locator('#cal-drawer .cal-drawer-add-btn').first().click();
  await page.locator('#evm button[data-type="personal"]').click();
  await page.waitForSelector('#oot-personal .ps-start');
  await page.fill('#oot-personal .ps-title', 'Dentist (fictional)');
  await page.fill('#oot-personal .ps-start', '12');
  await page.click('#oot-personal .ps-end');
  assert.equal(await page.inputValue('#oot-personal .ps-start'), '12:00 PM', '12 → 12:00 PM as soon as To is tapped');
  await page.fill('#oot-personal .ps-end', '2');
  await page.click('#oot-personal .ps-note');
  assert.equal(await page.inputValue('#oot-personal .ps-end'), '2:00 PM', '2 → 2:00 PM');
  // Explicit AM stays: 12 AM is midnight, 7:30 AM keeps its minutes (checked in the field, then put back).
  for (const [typed, shown] of [['12 AM', '12:00 AM'], ['7:30 AM', '7:30 AM'], ['12', '12:00 PM']]) {
    await page.fill('#oot-personal .ps-start', typed); await page.click('#oot-personal .ps-end');
    assert.equal(await page.inputValue('#oot-personal .ps-start'), shown, typed + ' → ' + shown);
  }
  await page.fill('#oot-personal .ps-end', '2'); await page.click('#oot-personal .ps-note');
  // Sharing busy time starts on (BUSY-MARK-2); this one stays private: untick the band, as a person would.
  for (const box of await page.$$('#oot-personal .ps-band:checked')) await box.uncheck();
  await page.click('#oot-personal .ps-save');
  await waitForToast(page, (t) => t.text === 'Saved — only you see it');
  const stored = Object.values(await listDocs(testEnv, 'users/' + (await page.evaluate(() => firebase.auth().currentUser.uid)) + '/personal'));
  assert.deepEqual(stored.map((p) => [p.title, p.date, p.start, p.end]), [['Dentist (fictional)', ymd(D), '12:00 PM', '2:00 PM']], 'stored as shown');

  // Month: the lavender Personal marker in the date cell beside the rehearsal's; tap the date → both, in time order.
  await page.waitForTimeout(800);
  await J.closeOverlays(page);
  await page.evaluate(() => { try { closeDayDrawer(); } catch (e) {} });
  const marker = await cell(page, D).locator('.cal-pip-personal svg').boundingBox();
  assert.ok(marker && marker.width >= 12 && marker.height >= 12, 'the Personal marker is at least 12 px: ' + JSON.stringify(marker));
  assert.equal(await cell(page, D).locator('.cal-marker').count() >= 1, true, 'the rehearsal marker shows too');
  const cb = await cell(page, D).boundingBox();
  await shot(page, 'cv1-month-cell-closeup', { x: cb.x - 8, y: cb.y - 8, width: cb.width + 16, height: cb.height + 16 });
  assert.match(await page.innerText('#cal-legend-panel'), /Personal/, 'the calendar key names it');
  await shot(page, 'cv1-month-owner');
  await cell(page, D).click();
  await page.waitForSelector('#cal-drawer .cal-event-detail-card');
  assert.deepEqual(await drawerTitles(page), ['Dentist (fictional) Personal', 'Run-through'], 'the day: mine and the band’s, in time order');
  assert.equal(await page.locator('#cal-drawer .cal-event-detail-card').first().locator('svg.oot-pers-ico').count(), 1, 'the same icon in the day’s details');
  await shot(page, 'cv1-day-owner');
  // Open it from Month: the saved times come back exactly.
  await page.locator('#cal-drawer .cal-event-title', { hasText: 'Dentist' }).click();
  await page.waitForSelector('#oot-personal .ps-save');
  assert.deepEqual([await page.inputValue('#oot-personal .ps-start'), await page.inputValue('#oot-personal .ps-end')], ['12:00 PM', '2:00 PM'], 'reopened as stored');
  await page.click('#oot-personal .ps-close');

  // Agenda: the same day (selected date carried over); scroll to the final event.
  await page.click('#cal-viewseg button[data-v="agenda"]');
  await page.waitForSelector('#cal-agenda .ag-list');
  assert.equal(await page.getAttribute('#cal-agenda .ag-day[data-date="' + ymd(D) + '"] .ag-dhead', 'data-sel'), '1', 'the selected date carries over');
  // The selected day's 2px outline is drawn outside the day, so the scrolling list must leave it room on every side.
  const room = await page.evaluate(() => {
    const list = document.querySelector('#cal-agenda .ag-list'), day = document.querySelector('#cal-agenda .ag-dhead[data-sel]').closest('.ag-day');
    const l = list.getBoundingClientRect(), d = day.getBoundingClientRect();
    return { left: d.left - l.left, right: l.left + list.clientWidth - d.right, top: d.top - l.top, sideways: list.scrollWidth - list.clientWidth, page: document.documentElement.scrollWidth - innerWidth };
  });
  assert.ok(room.left >= 2 && room.right >= 2 && room.top >= 2, 'the selected day\u2019s outline is whole: ' + JSON.stringify(room));
  assert.ok(room.sideways <= 0 && room.page <= 0, 'nothing scrolls sideways: ' + JSON.stringify(room));
  assert.deepEqual(await page.$$eval('#cal-agenda .ag-day[data-date="' + ymd(D) + '"] .ag-row', (r) => r.map((x) => x.innerText.replace(/\s+/g, ' ').trim())), ['12:00 PM to 2:00 PM Dentist (fictional) Personal', '7:00 PM to 9:00 PM Run-through Rehearsal'], 'one short row each: time, name, type');
  await scrollAgendaToEnd(page);
  let L = await lastRowReachable(page);
  assert.ok(L.inList && L.aboveBars && L.tappable, 'the final event is fully in view and tappable: ' + JSON.stringify(L));
  assert.match(L.text, /The Last One/);
  await shot(page, 'cv1-agenda-end');
  // Open the final event, Back: the same spot.
  await page.locator('#cal-agenda .ag-row', { hasText: 'The Last One' }).click();
  await page.waitForSelector('#gig-detail-modal.on .r366-gig-title');
  await phoneBack(page);
  const back = await lastRowReachable(page);
  assert.equal(back.scrollTop, L.scrollTop, 'Back returns to the same list position');
  // Edit from Agenda: To 3 → 3:00 PM; both views update.
  const list = page.locator('#cal-agenda .ag-list');
  await list.evaluate((el) => { el.scrollTop = 0; });
  await page.locator('#cal-agenda .ag-row', { hasText: 'Dentist' }).click();
  await page.fill('#oot-personal .ps-end', '3'); await page.click('#oot-personal .ps-note');
  assert.equal(await page.inputValue('#oot-personal .ps-end'), '3:00 PM');
  await page.click('#oot-personal .ps-save');
  await waitForToast(page, (t) => t.text === 'Saved — only you see it');
  await page.waitForFunction(() => /12:00 PM\s*to 3:00 PM/.test(document.getElementById('cal-agenda').innerText), null, { timeout: 8000 });
  await page.click('#cal-viewseg button[data-v="month"]');
  await page.waitForSelector('#sc-cal .dc', { state: 'visible' });
  assert.ok(await cell(page, D).evaluate((c) => c.classList.contains('sel')), 'Month opens on the selected date');
  await cell(page, D).click();
  assert.match(await page.innerText('#cal-drawer'), /12:00 PM–3:00 PM/, 'Month shows the edit');
  // Move it to the next day from Month: the marker moves.
  await page.locator('#cal-drawer .cal-event-title', { hasText: 'Dentist' }).click();
  await page.fill('#oot-personal .ps-date', ymd(plus(D, 1)));
  await page.click('#oot-personal .ps-save');
  await waitForToast(page, (t) => t.text === 'Saved — only you see it');
  await page.evaluate(() => { try { closeDayDrawer(); } catch (e) {} });
  await page.waitForFunction(() => true);
  await page.waitForTimeout(800);
  assert.equal(await cell(page, D).locator('.cal-pip-personal').count(), 0, 'moved off the old date');
  await monthOn(page, plus(D, 1));   // Month draws only its own days: the next day may be the 1st of the next month
  assert.equal(await cell(page, plus(D, 1)).locator('.cal-pip-personal').count(), 1, 'onto the new one');

  // The view is remembered: leave in Agenda, reopen the app → Agenda.
  await page.click('#cal-viewseg button[data-v="agenda"]');
  await page.reload(); await J.homeShows(page, 'Fictional Fridays');
  await J.openTab(page, 'cal', '#calendar-hero');
  assert.equal(await page.getAttribute('#cal-viewseg button[data-v="agenda"]', 'aria-pressed'), 'true', 'the last view used');
  // Past: yesterday's gig, reachable and tappable.
  await page.selectOption('#cal-agenda .ag-scope', 'past');
  await page.waitForSelector('#cal-agenda .ag-row');
  L = await lastRowReachable(page);
  assert.ok(L.inList && L.aboveBars && L.tappable && /Yesterday Brunch/.test(L.text), 'Past: ' + JSON.stringify(L));
  await page.selectOption('#cal-agenda .ag-scope', 'up');
  // Agenda's one menu action is a direct button now: Share band schedule.
  await shareSchedule(page);
  await page.waitForSelector('#oot-schedshare .ss-ics');
  await page.click('#oot-schedshare .ss-close');
  await menuCameBack(page);   // CLOSE-BACK-ALL: Calendar ⋮ is back at once (MENU-RETURN-FLASH): its ×

  // Larger text: Upcoming and Past, the final row still in view and tappable.
  await page.setViewportSize(BIG); await page.waitForTimeout(800);
  await J.openTab(page, 'cal', '#calendar-hero');
  await page.selectOption('#cal-agenda .ag-scope', 'up');
  await scrollAgendaToEnd(page);
  L = await lastRowReachable(page);
  assert.ok(L.inList && L.aboveBars && L.tappable && /The Last One/.test(L.text), 'larger text, Upcoming: ' + JSON.stringify(L));
  await shot(page, 'cv1-agenda-end-larger-text');
  await page.selectOption('#cal-agenda .ag-scope', 'past');
  L = await lastRowReachable(page);
  assert.ok(L.inList && L.aboveBars && L.tappable, 'larger text, Past: ' + JSON.stringify(L));
  await page.setViewportSize(CTX.viewport);

  // Dana: no marker, no title, no count — Month and Agenda.
  const dp = dana.page;
  await dp.reload(); await J.homeShows(dp, 'Fictional Fridays');
  await monthOn(dp, D);
  assert.equal(await cell(dp, D).locator('.cal-pip-personal').count(), 0, 'no Personal marker for Dana');
  await monthOn(dp, plus(D, 1));
  assert.equal(await cell(dp, plus(D, 1)).locator('.cal-pip-personal').count(), 0, 'no Personal marker for Dana');
  assert.equal(await cell(dp, plus(D, 1)).locator('.pips > *').count(), 0, 'the day it moved to shows nothing for Dana');
  await monthOn(dp, D);
  await cell(dp, D).click();
  await dp.waitForSelector('#cal-drawer .cal-event-detail-card');
  assert.deepEqual(await drawerTitles(dp), ['Run-through']);
  await shot(dp, 'cv1-day-dana');
  assert.equal(await dp.evaluate(() => /Dentist/.test(document.body.innerText)), false);
  await dp.evaluate(() => { try { closeDayDrawer(); } catch (e) {} });
  await dp.click('#cal-viewseg button[data-v="agenda"]');
  assert.deepEqual(await dp.$$eval('#cal-agenda .ag-day[data-date="' + ymd(plus(D, 1)) + '"] .ag-row', (r) => r.length), 0, 'nothing on the moved-to day in Dana’s Agenda');
  await shot(dp, 'cv1-agenda-dana');

  // Delete from Agenda: gone from both views.
  await J.openTab(page, 'cal', '#calendar-hero');
  await page.selectOption('#cal-agenda .ag-scope', 'up');
  await page.locator('#cal-agenda .ag-list').evaluate((el) => { el.scrollTop = 0; });
  await page.locator('#cal-agenda .ag-row', { hasText: 'Dentist' }).click();
  await page.click('#oot-personal .ps-delete');
  // DELETE-CONSISTENCY: it asks first, in the app's one wording (Delete / Keep it).
  await page.waitForSelector('#app-confirm[style*="flex"]');
  assert.match((await page.innerText('#app-confirm-card')).replace(/\s+/g, ' '), /^Delete Dentist \(fictional\)\? \w{3}, \w{3} \d+\. (.+\. )?This can’t be undone\./);
  assert.equal((await page.innerText('#app-confirm-cancel')).trim(), 'Keep it');
  await page.click('#app-confirm-ok');
  await waitForToast(page, (t) => t.text === 'Deleted');
  await page.waitForTimeout(800);
  assert.equal(await page.locator('#cal-agenda .ag-row', { hasText: 'Dentist' }).count(), 0);
  await page.click('#cal-viewseg button[data-v="month"]');
  await page.waitForSelector('#sc-cal .dc', { state: 'visible' });
  assert.equal(await page.locator('#sc-cal .cal-pip-personal').count(), 0, 'gone from Month');
  for (const s of [rich, dana]) await s.ctx.close();
});
