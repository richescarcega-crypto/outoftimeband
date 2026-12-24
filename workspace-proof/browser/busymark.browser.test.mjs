// Browser tests: BUSY-MARK (preview, &busymark=1). A bandmate's shared busy time shows on everyone else's calendar
// as WHO (and their part) and WHEN, never what or where. Two fictional bands, three musicians:
//   Fictional Fridays: Rich (owner), Dana, Sam Okafor (bass).   Second Set: Dana (owner), Sam (keys there).
// Sam keeps a private Thursday appointment, 2–5 PM, and shares only "busy" with Fictional Fridays.
// Galaxy width (412 px). Local emulators, fictional bands and events.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; phones are emulated with Playwright;
//   - the preview is switched on with `&busymark=1` (or a|b|c to compare markers) until the bandleader approves it;
//   - light mode is chosen by setting the app's own saved setting (localStorage darkMode=0) and reloading;
//   - the leak check reads the page's text, its events list and its calendar export through page.evaluate
//     (reading only; nothing is seeded or written that way).

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const CTX = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_BUSYMARK_OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'oot-busymark-'));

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
const shot = async (page, name) => { await hideToast(page); await page.waitForTimeout(350); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
const monthsFrom = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const dayTile = (page, d) => page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + d.getDate() + '$') }) }).first();
const SECRET = /Dentist|Dr\. Fiction|Suite 4/;

/** Open the app with (or without) the preview switch, in the given band. */
async function openIn(page, band, flag) {
  await page.goto(J.appUrl() + (flag ? '&busymark=' + flag : ''));
  await page.waitForFunction(() => { const o = document.getElementById('oot-onboard'); return (o && o.style.display !== 'none' && o.getAttribute('data-onb') === 'choose-band') || !!document.querySelector('#oot-band-bar .bb-name'); }, null, { timeout: 15000 });
  if (await page.evaluate(() => { const o = document.getElementById('oot-onboard'); return !!o && o.style.display !== 'none' && o.getAttribute('data-onb') === 'choose-band'; })) await page.locator('#oot-onboard .onb-band', { hasText: band }).click();
  await page.waitForFunction(() => !!document.querySelector('#oot-band-bar .bb-name'), null, { timeout: 15000 });
  if ((await page.evaluate(() => document.querySelector('#oot-band-bar .bb-name').textContent)) !== band) await J.switchBand(page, band);
}
async function toMonthOf(page, d) {
  await J.openTab(page, 'cal', '#calendar-hero');
  if (await page.locator('#cal-viewseg button[data-v="month"][aria-pressed="false"]').count()) await page.click('#cal-viewseg button[data-v="month"]');
  await page.waitForSelector('#sc-cal .dc', { state: 'visible' });
  await J.toMonth(page, monthsFrom(d));
  await page.waitForTimeout(900);   // the band's busy list arrives
}
async function agendaDay(page, d) {
  await J.openTab(page, 'cal', '#calendar-hero');
  await page.evaluate(() => { try { closeDayDrawer(); } catch (e) {} });
  await page.click('#cal-viewseg button[data-v="agenda"]');
  await page.waitForSelector('#cal-agenda');
  await page.waitForSelector('#cal-agenda .ag-day[data-date="' + ymd(d) + '"]', { timeout: 6000 }).catch(() => {});
  await page.waitForTimeout(700);
  const day = page.locator('#cal-agenda .ag-day[data-date="' + ymd(d) + '"]');
  if (!(await day.count())) return [];
  await day.scrollIntoViewIfNeeded();
  return day.locator('.ag-row').evaluateAll((r) => r.map((x) => x.innerText.replace(/\s+/g, ' ').trim()));
}
async function setInstrument(page, who, name, inst) {
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  await page.locator('#ml [data-mid]', { hasText: who }).first().locator('.oot-pop-kebab').tap();
  await page.click('.cal-ev-menu .mbr-edit');
  await page.fill('#oot-mbr-edit .me-name', name);
  await page.fill('#oot-mbr-edit .me-inst', inst);
  await page.click('#oot-mbr-edit .me-save');
  await waitForToast(page, (t) => t.text === 'Saved — ' + name + ' · ' + inst);
}
const leaks = (page) => page.evaluate((re) => new RegExp(re).test(document.body.innerText + document.body.innerHTML + JSON.stringify(window.events || []) + (typeof _genICSEvents === 'function' ? _genICSEvents() : '')), SECRET.source);
async function setLight(page, light) { await page.evaluate((l) => localStorage.setItem('darkMode', l ? '0' : '1'), light); }

test('BM1 Sam shares only “busy” with Fictional Fridays: Rich and Dana see a silver marker, “Sam Okafor (bass) · busy 2:00–5:00 PM”, and a conflict naming Sam and his part when booking or proposing; Second Set sees nothing; no title or note anywhere; without the switch nothing changes', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('BM1-rich', [], null, CTX);
  const dana = await J.phone('BM1-dana', [], null, CTX);
  const sam = await J.phone('BM1-sam', [], null, CTX);
  await J.startBand(rich, 'Rich', 'rich@example.test', 'Fictional Fridays');
  await J.join(dana, await J.inviteLink(rich.page), 'Dana', 'dana@example.test', 'Fictional Fridays');
  await J.join(sam, await J.inviteLink(rich.page), 'Sam Okafor', 'sam@example.test', 'Fictional Fridays');   // one link per person
  // Dana starts Second Set; Sam plays there too.
  await J.openTab(dana.page, 'home', '#home-menu-btn');
  await dana.page.click('#home-menu-btn');
  await dana.page.click('#home-menu-popup .hm-new-band');
  await dana.page.waitForSelector('#oot-onboard .onb-band-name', { timeout: 15000 });
  await dana.page.fill('#oot-onboard .onb-band-name', 'Second Set');
  await dana.page.click('#oot-onboard .onb-create-band');
  await J.waitOnb(dana.page, 'none');
  await J.homeShows(dana.page, 'Second Set');
  await J.join(sam, await J.inviteLink(dana.page), 'Sam Okafor', 'sam@example.test', 'Second Set');

  // Rich sets Sam's part in Fictional Fridays (the roster profile: band-specific).
  await setInstrument(rich.page, 'Sam', 'Sam Okafor', 'Bass');

  const thu = new Date(); thu.setHours(12, 0, 0, 0); thu.setDate(thu.getDate() + 2); while (thu.getDay() !== 4) thu.setDate(thu.getDate() + 1);

  // Sam, on his own phone: Thursday → + Event → Personal. Sharing is off until he ticks a band.
  await openIn(sam.page, 'Fictional Fridays', '1');
  await toMonthOf(sam.page, thu);
  await dayTile(sam.page, thu).click();
  await sam.page.waitForSelector('#evm.on');
  await sam.page.locator('#evm button[data-type="personal"]').click();
  await sam.page.waitForSelector('#oot-personal .ps-save');
  await sam.page.fill('#oot-personal .ps-title', 'Dentist');
  await sam.page.fill('#oot-personal .ps-start', '2:00 PM'); await sam.page.fill('#oot-personal .ps-end', '5:00 PM');
  await sam.page.fill('#oot-personal .ps-note', 'Dr. Fiction, Suite 4');
  // The bandleader's default (Dec 24): a new entry starts shared as busy with every band Sam is in.
  const ticks = () => sam.page.$$eval('#oot-personal .ps-band', (c) => c.map((x) => [x.parentElement.innerText.trim(), x.checked]));
  assert.deepEqual(await ticks(), [['Fictional Fridays', true], ['Second Set', true]], 'shared with every band by default');
  assert.equal((await sam.page.innerText('#oot-personal .ps-share-line')).trim(), 'Bandmates see only that you’re busy and when, never what it is.');
  await sam.page.locator('#oot-personal .ps-share-line').scrollIntoViewIfNeeded();
  await shot(sam.page, 'bm-toggle-default-dark');
  // Sam chooses: Fictional Fridays only.
  await sam.page.locator('#oot-personal .ps-band').nth(1).uncheck();
  await shot(sam.page, 'bm-toggle-dark');
  await sam.page.click('#oot-personal .ps-save');
  await waitForToast(sam.page, (t) => t.text === 'Saved — only you see it. Fictional Fridays sees only that you\'re busy.');
  const ff = Object.entries(await listDocs(testEnv, 'bands')).find(([, b]) => b.name === 'Fictional Fridays')[0];
  const ss = Object.entries(await listDocs(testEnv, 'bands')).find(([, b]) => b.name === 'Second Set')[0];
  assert.deepEqual(Object.values(await listDocs(testEnv, `bands/${ff}/busy`)).map((b) => Object.keys(b).sort()), [['date', 'end', 'memberId', 'start', 'updatedAt']], 'the band holds only the interval');
  assert.equal(Object.keys(await listDocs(testEnv, `bands/${ss}/busy`)).length, 0, 'Second Set holds nothing');
  // Sam's own Month: his violet Personal marker, never the bandmate marker for himself.
  await toMonthOf(sam.page, thu);
  assert.equal(await dayTile(sam.page, thu).locator('.cal-pip-personal').count(), 1);
  assert.equal(await dayTile(sam.page, thu).locator('.cal-pip-busy').count(), 0);

  // Rich WITHOUT the switch: the Month grid is as it is today (the before picture).
  await openIn(rich.page, 'Fictional Fridays', '');
  await toMonthOf(rich.page, thu);
  assert.equal(await rich.page.locator('#sc-cal .has-busy, #sc-cal .cal-pip-busy').count(), 0, 'no marker without the preview switch');
  await shot(rich.page, 'bm-month-before-dark');

  // Rich WITH the switch: a silver person on Thursday, labelled with Sam and his part.
  for (const v of ['a', 'b', 'c']) {
    await openIn(rich.page, 'Fictional Fridays', v);
    await toMonthOf(rich.page, thu);
    const tile = dayTile(rich.page, thu);
    assert.equal(await tile.evaluate((t) => t.classList.contains('has-busy')), true, 'marker ' + v);
    await rich.page.waitForFunction((n) => !!document.querySelector('#sc-cal [aria-label="Sam (bass) busy"]'), null, { timeout: 5000 }).catch(() => {});
    assert.equal(await tile.locator('[aria-label="Sam (bass) busy"]').count(), 1, 'labelled with who and part (' + v + '): ' + await tile.innerHTML());
    assert.equal(await rich.page.locator('#sc-cal .has-busy').count(), 1, 'only that Thursday');
    await shot(rich.page, 'bm-month-after-' + v + '-dark');
  }
  // Light mode, before and after.
  await setLight(rich.page, true);
  await openIn(rich.page, 'Fictional Fridays', '');
  await toMonthOf(rich.page, thu);
  assert.equal(await rich.page.evaluate(() => document.body.classList.contains('light')), true, 'light mode');
  await shot(rich.page, 'bm-month-before-light');
  for (const v of ['a', 'b', 'c']) {
    await openIn(rich.page, 'Fictional Fridays', v);
    await toMonthOf(rich.page, thu);
    await shot(rich.page, 'bm-month-after-' + v + '-light');
  }
  await setLight(rich.page, false);

  // Rich taps Thursday (nothing booked yet): + Event opens with Sam's busy time at the top.
  await openIn(rich.page, 'Fictional Fridays', '1');
  await toMonthOf(rich.page, thu);
  await dayTile(rich.page, thu).click();
  await rich.page.waitForSelector('#evm.on');
  assert.equal((await rich.page.innerText('#evm .cal-busy-card .cal-busy-row')).trim(), 'Sam Okafor (bass) · busy 2:00–5:00 PM');
  await shot(rich.page, 'bm-day-add-event-dark');
  // Booking a gig that day: the conflict names Sam and his part, and what to do.
  await rich.page.locator('#evm button', { hasText: 'Show, performance' }).click();
  await rich.page.waitForSelector('#app-confirm', { state: 'visible' });
  const conflict = await rich.page.innerText('#app-confirm');
  assert.match(conflict, /Sam is busy that day/);
  assert.match(conflict, /Sam \(bass\) is busy 2–5 PM that day\.\s+Book anyway, or line up a sub\./);
  assert.match(conflict, /Book anyway/);
  assert.doesNotMatch(conflict, SECRET);
  await shot(rich.page, 'bm-conflict-gig-dark');
  await rich.page.click('#app-confirm-ok');
  await rich.page.waitForSelector('#gd-name');
  await rich.page.fill('#gd-name', 'Harbor Night');
  await rich.page.fill('#gd-venue', 'The Fictional Pier');
  await rich.page.click('#gig-detail-modal #gd-body button.sb');
  await rich.page.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'), null, { timeout: 10000 });
  await rich.page.waitForTimeout(800);
  // The day view (drawer) with the gig: Sam's line above it.
  await toMonthOf(rich.page, thu);
  await dayTile(rich.page, thu).click();
  await rich.page.waitForSelector('#cal-drawer .cal-busy-card');
  assert.equal((await rich.page.innerText('#cal-drawer .cal-busy-card .cal-busy-row')).trim(), 'Sam Okafor (bass) · busy 2:00–5:00 PM');
  await rich.page.locator('#cal-drawer').scrollIntoViewIfNeeded();
  await shot(rich.page, 'bm-day-view-dark');
  await setLight(rich.page, true);
  await openIn(rich.page, 'Fictional Fridays', '1');
  await toMonthOf(rich.page, thu);
  await dayTile(rich.page, thu).click();
  await rich.page.waitForSelector('#cal-drawer .cal-busy-card');
  await rich.page.locator('#cal-drawer').scrollIntoViewIfNeeded();
  await shot(rich.page, 'bm-day-view-light');
  await setLight(rich.page, false);
  // Agenda: who and when, a silver Busy chip, no title.
  await openIn(rich.page, 'Fictional Fridays', '1');
  assert.deepEqual(await agendaDay(rich.page, thu), ['2:00 PM to 5:00 PM Sam Okafor (bass) · Busy Busy', 'Time TBD Harbor Night Gig'], 'Agenda rows');
  await shot(rich.page, 'bm-agenda-dark');
  assert.equal(await leaks(rich.page), false, 'no title or note on Rich’s phone (screens, events, export)');
  await J.openTab(rich.page, 'home', '#home-menu-btn');
  assert.equal(await leaks(rich.page), false, 'nor on Home');

  // Dana (a musician in Fictional Fridays) proposing a rehearsal that Thursday: told first.
  await openIn(dana.page, 'Fictional Fridays', '1');
  await toMonthOf(dana.page, thu);
  assert.equal(await dayTile(dana.page, thu).locator('.cal-pip-busy').count(), 1, 'Dana sees the marker too');
  await dayTile(dana.page, thu).click();
  await dana.page.waitForSelector('#cal-drawer .cal-busy-card, #evm.on .cal-busy-card');
  if (!(await dana.page.locator('#evm.on').count())) { await dana.page.locator('#cal-drawer .cal-drawer-add-btn').first().click(); await dana.page.waitForSelector('#evm.on'); }
  await dana.page.locator('#evm button[data-type="propose"]').click();
  await dana.page.waitForSelector('#app-confirm', { state: 'visible' });
  const pc = await dana.page.innerText('#app-confirm');
  assert.match(pc, /Sam \(bass\) is busy 2–5 PM that day\.\s+Propose anyway, or choose another day\./);
  await shot(dana.page, 'bm-conflict-propose-dark');
  await dana.page.click('#app-confirm-cancel');
  assert.equal(await leaks(dana.page), false, 'no title or note on Dana’s phone');

  // Second Set (Sam didn't choose it): Dana sees no marker, no line, no row, and booking raises nothing.
  await openIn(dana.page, 'Second Set', '1');
  await toMonthOf(dana.page, thu);
  assert.equal(await dana.page.locator('#sc-cal .has-busy, #sc-cal .cal-pip-busy, #sc-cal .busy-corner').count(), 0, 'no marker in Second Set');
  assert.deepEqual(await agendaDay(dana.page, thu), [], 'nothing in Second Set’s Agenda');
  await toMonthOf(dana.page, thu);
  await dayTile(dana.page, thu).click();
  await dana.page.waitForSelector('#evm.on');
  assert.equal(await dana.page.locator('#evm .cal-busy-card').count(), 0);
  await dana.page.locator('#evm button', { hasText: 'Show, performance' }).click();
  await dana.page.waitForSelector('#gd-name');
  assert.equal(await dana.page.isVisible('#app-confirm'), false, 'no conflict: Second Set wasn’t chosen');
  await dana.page.locator('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]').first().click();
  assert.equal(await leaks(dana.page), false);

  // The member's toggle in light mode (Sam edits his entry from Agenda).
  await setLight(sam.page, true);
  await openIn(sam.page, 'Fictional Fridays', '1');
  await J.openTab(sam.page, 'cal', '#calendar-hero');
  await sam.page.click('#cal-viewseg button[data-v="agenda"]');
  await sam.page.locator('#cal-agenda .ag-row', { hasText: 'Dentist' }).click();
  await sam.page.waitForSelector('#oot-personal .ps-share-line');
  assert.deepEqual(await ticks(), [['Fictional Fridays', true], ['Second Set', false]], 'a saved entry keeps what it was saved with');
  await sam.page.locator('#oot-personal .ps-share-line').scrollIntoViewIfNeeded();
  await shot(sam.page, 'bm-toggle-light');
  await sam.page.click('#oot-personal .ps-close');
  // A new entry in light mode: both bands ticked (the default picture, light).
  await toMonthOf(sam.page, thu);
  const fri = new Date(thu); fri.setDate(thu.getDate() - 1);   // the day before, in the same month
  if (fri.getMonth() === thu.getMonth()) {
    await dayTile(sam.page, fri).click();
    await sam.page.waitForSelector('#evm.on');
    await sam.page.locator('#evm button[data-type="personal"]').click();
    await sam.page.waitForSelector('#oot-personal .ps-share-line');
    assert.deepEqual(await ticks(), [['Fictional Fridays', true], ['Second Set', true]]);
    await sam.page.locator('#oot-personal .ps-share-line').scrollIntoViewIfNeeded();
    await shot(sam.page, 'bm-toggle-default-light');
    await sam.page.click('#oot-personal .ps-close');
  }
  // Without the preview switch nothing changes yet: a new entry starts private.
  await openIn(sam.page, 'Fictional Fridays', '');
  await toMonthOf(sam.page, thu);
  await dayTile(sam.page, thu).click();
  await sam.page.waitForSelector('#cal-drawer .cal-drawer-add-btn, #evm.on');
  if (!(await sam.page.locator('#evm.on').count())) { await sam.page.locator('#cal-drawer .cal-drawer-add-btn').first().click(); await sam.page.waitForSelector('#evm.on'); }
  await sam.page.locator('#evm button[data-type="personal"]').click();
  await sam.page.waitForSelector('#oot-personal .ps-save');
  assert.deepEqual(await ticks(), [['Fictional Fridays', false], ['Second Set', false]], 'without the switch: private until chosen, as today');
  assert.equal(await sam.page.locator('#oot-personal .ps-share-line').count(), 0);
  for (const s of [rich, dana, sam]) await s.ctx.close();
});
