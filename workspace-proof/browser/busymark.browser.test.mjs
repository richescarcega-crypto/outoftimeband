// Browser tests: BUSY-MARK (on for everyone since Dec 24: marker A, sharing on by default). A bandmate's shared busy
// time shows on everyone else's calendar as WHO (and their part) and WHEN, never what or where. Two fictional bands,
// three musicians:
//   Fictional Fridays: Rich (owner), Dana, Sam Okafor (bass).   Second Set: Dana (owner), Sam (keys there).
// Sam keeps a private Thursday appointment, 2–5 PM, and shares only "busy" with Fictional Fridays.
// Galaxy width (412 px). Local emulators, fictional bands and events.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; phones are emulated with Playwright;
//   - BM2, BM3: "no signal" is Playwright's setOffline, and closing the app is closing its page;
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
import { journeys, homeMenuItem } from './journeys.mjs';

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
const SECRET = /Dentist|Dr\. Fiction|Suite 4|Errand|Car shop/;
const BIN = 'M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z';   // the app's trash can (DELETE-CONSISTENCY P9)

/** Open the app in the given band. */
async function openIn(page, band) {
  await page.goto(J.appUrl());
  await page.waitForFunction(() => { const o = document.getElementById('oot-onboard'); return (o && o.style.display !== 'none' && o.getAttribute('data-onb') === 'choose-band') || !!document.querySelector('#oot-band-bar .bb-name'); }, null, { timeout: 15000 });
  if (await page.evaluate(() => { const o = document.getElementById('oot-onboard'); return !!o && o.style.display !== 'none' && o.getAttribute('data-onb') === 'choose-band'; })) await page.locator('#oot-onboard .onb-band', { hasText: band }).click();
  await page.waitForFunction(() => !!document.querySelector('#oot-band-bar .bb-name'), null, { timeout: 15000 });
  if ((await page.evaluate(() => document.querySelector('#oot-band-bar .bb-name').textContent)) !== band) await J.switchBand(page, band);
  // OFFLINE-SHOW (Dec 25): the calendar now draws from the phone's copy before the bandmates' names arrive, and busy
  // times wait for the names. Read once the band's roster is in (the app marks the body with your role then; it is
  // cleared on a band switch).
  await page.waitForFunction(() => !!document.body.getAttribute('data-band-role'), null, { timeout: 15000 });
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

test('BM1 Sam shares only “busy” with Fictional Fridays (on by default; he unticks Second Set): Rich and Dana see one silver badge, “Sam Okafor (bass) · busy 2:00–5:00 PM”, a Busy row they can filter, and a conflict with a calendar icon naming Sam and his part; Second Set sees nothing; no title or note anywhere; a second bandmate makes the badge count 2', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('BM1-rich', [], null, CTX);
  const dana = await J.phone('BM1-dana', [], null, CTX);
  const sam = await J.phone('BM1-sam', [], null, CTX);
  for (const p of [dana.page, sam.page]) await J.keepsOtherBandsPrivate(p);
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

  // Sam, on his own phone: Thursday → + Event → Personal.
  await openIn(sam.page, 'Fictional Fridays');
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
  assert.equal((await sam.page.innerText('#oot-personal .ps-share-head')).trim(), 'Let bandmates see you’re busy');
  assert.equal((await sam.page.innerText('#oot-personal .ps-share-line')).trim(), 'Bandmates see only that you’re busy and when, never what it is.');
  assert.doesNotMatch(await sam.page.innerText('#oot-personal'), /\(optional\)|Show me as unavailable/);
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

  // Rich: one silver badge on Thursday, labelled with Sam and his part, the same size as the other markers.
  await openIn(rich.page, 'Fictional Fridays');
  await toMonthOf(rich.page, thu);
  const tile = dayTile(rich.page, thu);
  assert.equal(await tile.evaluate((t) => t.classList.contains('has-busy')), true);
  await rich.page.waitForFunction(() => !!document.querySelector('#sc-cal [aria-label="Sam (bass) busy"]'), null, { timeout: 5000 }).catch(() => {});
  assert.equal(await tile.locator('.cal-pip-busy[aria-label="Sam (bass) busy"] svg.oot-busy-badge').count(), 1, 'labelled with who and part: ' + await tile.innerHTML());
  assert.equal(await tile.locator('.busy-pip-count').count(), 0, 'no count for one bandmate');
  assert.equal(await rich.page.locator('#sc-cal .has-busy').count(), 1, 'only that Thursday');
  assert.deepEqual(await tile.locator('svg.oot-busy-badge').evaluate((s) => [s.getBoundingClientRect().width, s.getBoundingClientRect().height]), [17, 17], 'alone: 17 px, beside the 15 px gig ticket');
  await shot(rich.page, 'bm-month-dark');
  await setLight(rich.page, true);
  await openIn(rich.page, 'Fictional Fridays');
  await toMonthOf(rich.page, thu);
  assert.equal(await rich.page.evaluate(() => document.body.classList.contains('light')), true, 'light mode');
  assert.equal(await dayTile(rich.page, thu).locator('.cal-pip-busy').count(), 1);
  await shot(rich.page, 'bm-month-light');
  await setLight(rich.page, false);

  // Rich taps Thursday (nothing booked yet): + Event opens with Sam's busy time at the top.
  await openIn(rich.page, 'Fictional Fridays');
  await toMonthOf(rich.page, thu);
  await dayTile(rich.page, thu).click();
  await rich.page.waitForSelector('#evm.on');
  assert.equal((await rich.page.innerText('#evm .cal-busy-card .cal-busy-row')).trim(), 'Sam Okafor (bass) · busy 2:00–5:00 PM');
  // BUSY-CARD-SMALL: reading text at 13 px or more, the label at 12 px or more.
  const px = (sel) => rich.page.$eval(sel, (e) => parseFloat(getComputedStyle(e).fontSize));
  assert.ok(await px('#evm .cal-busy-card .cal-busy-sub') >= 13, 'the card’s note is 13 px or more');
  assert.ok(await px('#evm .cal-busy-card .cal-busy-row') >= 13, 'the busy line is 13 px or more');
  assert.ok(await px('#evm .cal-busy-card .cal-busy-k') >= 12, 'the card’s label is 12 px or more');
  await shot(rich.page, 'bm-day-add-event-dark');
  // Booking a gig that day: the conflict names Sam and his part, and what to do; a calendar icon, not a red bin.
  await rich.page.locator('#evm button', { hasText: 'Show, performance' }).click();
  await rich.page.waitForSelector('#app-confirm', { state: 'visible' });
  const conflict = await rich.page.innerText('#app-confirm');
  assert.match(conflict, /Sam is busy that day/);
  assert.match(conflict, /Sam \(bass\) is busy 2–5 PM that day\.\s+Book anyway, or line up a sub\./);
  assert.match(conflict, /Book anyway/);
  assert.doesNotMatch(conflict, SECRET);
  const icon = await rich.page.$eval('#app-confirm-icon svg path', (p) => [p.getAttribute('d'), p.getAttribute('fill')]);
  assert.notEqual(icon[0], BIN, 'BUSY-MARK-5: nothing is deleted, so no bin');
  assert.equal(icon[1], '#ff9f43', 'the warning amber, not the delete red');
  // CONFIRM-SAFE-RED: the safe choice is the plain secondary button, not the danger red; Book anyway isn't red either.
  const RED = /rgb\((255, 71, 87|200, 32, 47|217, 38, 56)\)/;
  const btnBg = (sel) => rich.page.$eval(sel, (b) => getComputedStyle(b).backgroundColor);
  assert.equal((await rich.page.innerText('#app-confirm-cancel')).trim(), 'Choose different date');
  assert.doesNotMatch(await btnBg('#app-confirm-cancel'), RED, 'Choose different date is not red');
  assert.doesNotMatch(await btnBg('#app-confirm-ok'), RED, 'Book anyway is not red');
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
  await openIn(rich.page, 'Fictional Fridays');
  await toMonthOf(rich.page, thu);
  await dayTile(rich.page, thu).click();
  await rich.page.waitForSelector('#cal-drawer .cal-busy-card');
  await rich.page.locator('#cal-drawer').scrollIntoViewIfNeeded();
  await shot(rich.page, 'bm-day-view-light');
  await setLight(rich.page, false);
  // Agenda: who and when, a silver Busy chip, no title.
  await openIn(rich.page, 'Fictional Fridays');
  assert.deepEqual(await agendaDay(rich.page, thu), ['2:00 PM to 5:00 PM Sam Okafor (bass) Busy', 'Time TBD Harbor Night Gig'], 'Agenda rows');
  await shot(rich.page, 'bm-agenda-dark');
  // BUSY-MARK-3: "Busy" is its own type in the filter, after Personal; unticking it hides bandmates' busy rows.
  await rich.page.click('#cal-agenda .ag-filter');
  await rich.page.waitForSelector('#ag-filter-sheet .agf-cb');
  assert.deepEqual(await rich.page.$$eval('#ag-filter-sheet .agf-name', (e) => e.map((x) => x.textContent)), ['Gig', 'Rehearsal', 'Blackout', 'Custom', 'Personal', 'Busy']);
  assert.equal(await rich.page.locator('#ag-filter-sheet .agf-cb[data-k="busy"] ~ .agf-ico svg.oot-busy-ico').count(), 1, 'the silver person, as on the chip');
  await shot(rich.page, 'bm-agenda-filter-dark');
  await rich.page.locator('#ag-filter-sheet .agf-cb[data-k="busy"]').uncheck();
  await rich.page.click('#ag-filter-sheet .agf-apply');
  await rich.page.waitForSelector('#ag-filter-sheet', { state: 'detached' });
  assert.deepEqual(await agendaDay(rich.page, thu), ['Time TBD Harbor Night Gig'], 'Busy off: only the gig');
  assert.match(await rich.page.innerText('#cal-agenda .ag-filter-note'), /Showing 5 event types only/);
  await rich.page.click('#cal-agenda .ag-filter-clear');
  assert.equal((await agendaDay(rich.page, thu)).length, 2, 'Show all brings Sam back');
  assert.equal(await leaks(rich.page), false, 'no title or note on Rich’s phone (screens, events, export)');
  await J.openTab(rich.page, 'home', '#home-menu-btn');
  assert.equal(await leaks(rich.page), false, 'nor on Home');

  // Dana (a musician in Fictional Fridays) proposing a rehearsal that Thursday: told first.
  await openIn(dana.page, 'Fictional Fridays');
  await toMonthOf(dana.page, thu);
  assert.equal(await dayTile(dana.page, thu).locator('.cal-pip-busy').count(), 1, 'Dana sees the marker too');
  await dayTile(dana.page, thu).click();
  await dana.page.waitForSelector('#cal-drawer .cal-busy-card, #evm.on .cal-busy-card');
  if (!(await dana.page.locator('#evm.on').count())) { await dana.page.locator('#cal-drawer .cal-drawer-add-btn').first().click(); await dana.page.waitForSelector('#evm.on'); }
  await dana.page.locator('#evm button[data-type="propose"]').click();
  await dana.page.waitForSelector('#app-confirm', { state: 'visible' });
  const pc = await dana.page.innerText('#app-confirm');
  assert.match(pc, /Sam \(bass\) is busy 2–5 PM that day\.\s+Propose anyway, or choose another day\./);
  assert.notEqual(await dana.page.getAttribute('#app-confirm-icon svg path', 'd'), BIN);
  await shot(dana.page, 'bm-conflict-propose-dark');
  await dana.page.click('#app-confirm-cancel');
  // CONFIRM-SAFE-RED in light mode too: the same question, its safe choice not red.
  await setLight(dana.page, true);
  await openIn(dana.page, 'Fictional Fridays');
  await toMonthOf(dana.page, thu);
  await dayTile(dana.page, thu).click();
  await dana.page.waitForSelector('#cal-drawer .cal-busy-card, #evm.on .cal-busy-card');
  if (!(await dana.page.locator('#evm.on').count())) { await dana.page.locator('#cal-drawer .cal-drawer-add-btn').first().click(); await dana.page.waitForSelector('#evm.on'); }
  assert.ok(await dana.page.$eval('#evm .cal-busy-card .cal-busy-sub', (e) => parseFloat(getComputedStyle(e).fontSize)) >= 13, 'light: the note is 13 px or more');
  await shot(dana.page, 'bm-day-add-event-light');
  await dana.page.locator('#evm button[data-type="propose"]').click();
  await dana.page.waitForSelector('#app-confirm', { state: 'visible' });
  for (const sel of ['#app-confirm-cancel', '#app-confirm-ok']) assert.doesNotMatch(await dana.page.$eval(sel, (b) => getComputedStyle(b).backgroundColor), /rgb\((255, 71, 87|200, 32, 47|217, 38, 56)\)/, sel + ' is not red (light)');
  await shot(dana.page, 'bm-conflict-propose-light');
  await dana.page.click('#app-confirm-cancel');
  await setLight(dana.page, false);
  await openIn(dana.page, 'Fictional Fridays');
  assert.equal(await leaks(dana.page), false, 'no title or note on Dana’s phone');

  // Second Set (Sam didn't choose it): Dana sees no marker, no line, no row, and booking raises nothing.
  await openIn(dana.page, 'Second Set');
  await toMonthOf(dana.page, thu);
  assert.equal(await dana.page.locator('#sc-cal .has-busy, #sc-cal .cal-pip-busy').count(), 0, 'no marker in Second Set');
  // ALL-BANDS-CAL (Dec 29): Dana plays in both bands, so her own Fictional Fridays gig shows here, on her phone only; Sam's time doesn't.
  assert.deepEqual(await agendaDay(dana.page, thu), ['Time TBD Harbor Night FF Fictional Fridays Gig'], 'only Dana’s own other gig; nothing about Sam in Second Set’s Agenda');
  await toMonthOf(dana.page, thu);
  await dayTile(dana.page, thu).click();
  await dana.page.waitForSelector('#evm.on, #cal-drawer .cal-drawer-add-btn');
  if (!(await dana.page.locator('#evm.on').count())) { await dana.page.locator('#cal-drawer .cal-drawer-add-btn').first().click(); await dana.page.waitForSelector('#evm.on'); }
  assert.equal(await dana.page.locator('#evm .cal-busy-card').count(), 0);
  await dana.page.locator('#evm button', { hasText: 'Show, performance' }).click();
  await dana.page.waitForSelector('#gd-name');
  assert.equal(await dana.page.isVisible('#app-confirm'), false, 'no conflict: Second Set wasn’t chosen');
  await dana.page.locator('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]').first().click();
  assert.equal(await leaks(dana.page), false);

  // Dana is busy that Thursday evening too, and keeps the default (both her bands).
  await openIn(dana.page, 'Fictional Fridays');
  await toMonthOf(dana.page, thu);
  await dayTile(dana.page, thu).click();
  await dana.page.waitForSelector('#evm.on, #cal-drawer .cal-drawer-add-btn');
  if (!(await dana.page.locator('#evm.on').count())) { await dana.page.locator('#cal-drawer .cal-drawer-add-btn').first().click(); await dana.page.waitForSelector('#evm.on'); }
  await dana.page.locator('#evm button[data-type="personal"]').click();
  await dana.page.waitForSelector('#oot-personal .ps-save');
  await dana.page.fill('#oot-personal .ps-title', 'Errand');
  await dana.page.fill('#oot-personal .ps-start', '6:00 PM'); await dana.page.fill('#oot-personal .ps-end', '8:00 PM');
  await dana.page.fill('#oot-personal .ps-note', 'Car shop');
  assert.deepEqual(await dana.page.$$eval('#oot-personal .ps-band:checked', (c) => c.length), 2);
  await dana.page.click('#oot-personal .ps-save');
  await waitForToast(dana.page, (t) => t.text === 'Saved — only you see it. Fictional Fridays and Second Set see only that you\'re busy.');
  // Rich books a rehearsal the day beside it, so the picture shows gold, blue and silver together.
  const near = new Date(thu); near.setDate(thu.getDate() - 1); if (near.getMonth() !== thu.getMonth()) near.setDate(thu.getDate() + 1);
  await openIn(rich.page, 'Fictional Fridays');
  await J.addRehearsal(rich.page, { months: monthsFrom(near), day: near.getDate(), title: 'Run-through', start: '7:00 PM', end: '9:00 PM' });
  // One badge for the day, with a 2: Sam and Dana.
  await toMonthOf(rich.page, thu);
  await rich.page.waitForFunction(() => !!document.querySelector('#sc-cal .cal-pip-busy .busy-pip-count'), null, { timeout: 6000 }).catch(() => {});
  const t2 = dayTile(rich.page, thu);
  assert.equal(await t2.locator('.cal-pip-busy').count(), 1, 'one marker however many bandmates');
  assert.match(await t2.locator('.cal-pip-busy').getAttribute('aria-label'), /^(Sam \(bass\), Dana|Dana, Sam \(bass\)) busy$/, 'both named');
  assert.equal((await t2.locator('.busy-pip-count').innerText()).trim(), '2');
  assert.equal(await t2.locator('.cal-marker').count(), 1, 'the gig ticket beside it');
  assert.equal(await dayTile(rich.page, near).locator('.cal-marker').count(), 1, 'the rehearsal mic next door');
  await shot(rich.page, 'bm-month-many-dark');
  await setLight(rich.page, true);
  await openIn(rich.page, 'Fictional Fridays');
  await toMonthOf(rich.page, thu);
  await rich.page.waitForFunction(() => !!document.querySelector('#sc-cal .cal-pip-busy .busy-pip-count'), null, { timeout: 6000 }).catch(() => {});
  await shot(rich.page, 'bm-month-many-light');
  await setLight(rich.page, false);
  assert.equal(await leaks(rich.page), false);

  // The member's toggle in light mode (Sam edits his entry from Agenda): a saved entry keeps what it was saved with.
  await setLight(sam.page, true);
  await openIn(sam.page, 'Fictional Fridays');
  await J.openTab(sam.page, 'cal', '#calendar-hero');
  await sam.page.click('#cal-viewseg button[data-v="agenda"]');
  await sam.page.locator('#cal-agenda .ag-row', { hasText: 'Dentist' }).click();
  await sam.page.waitForSelector('#oot-personal .ps-share-line');
  assert.deepEqual(await ticks(), [['Fictional Fridays', true], ['Second Set', false]], 'a saved entry keeps what it was saved with');
  await sam.page.locator('#oot-personal .ps-share-line').scrollIntoViewIfNeeded();
  await shot(sam.page, 'bm-toggle-light');
  await sam.page.click('#oot-personal .ps-close');
  // A new entry in light mode: both bands ticked (the default picture, light).
  const day2 = new Date(thu); day2.setDate(thu.getDate() + 2); if (day2.getMonth() !== thu.getMonth()) day2.setDate(thu.getDate() - 2);   // a free day in the same month
  await toMonthOf(sam.page, day2);
  await dayTile(sam.page, day2).click();
  await sam.page.waitForSelector('#evm.on, #cal-drawer .cal-drawer-add-btn');
  if (!(await sam.page.locator('#evm.on').count())) { await sam.page.locator('#cal-drawer .cal-drawer-add-btn').first().click(); await sam.page.waitForSelector('#evm.on'); }
  await sam.page.locator('#evm button[data-type="personal"]').click();
  await sam.page.waitForSelector('#oot-personal .ps-share-line');
  assert.deepEqual(await ticks(), [['Fictional Fridays', true], ['Second Set', true]]);
  await sam.page.locator('#oot-personal .ps-share-line').scrollIntoViewIfNeeded();
  await shot(sam.page, 'bm-toggle-default-light');
  await sam.page.click('#oot-personal .ps-close');
  for (const s of [rich, dana, sam]) await s.ctx.close();
});

// ── No signal: a personal event is never lost because one band won't take its busy time ──
/** Pat runs Second Set and plays in Fictional Fridays (Rich's). */
async function patInTwo(tag) {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone(tag + '-rich', [], null, CTX), pat = await J.phone(tag + '-pat', [], null, CTX);
  await J.keepsOtherBandsPrivate(pat.page);
  await J.startBand(rich, 'Rich', tag + '.rich@example.test', 'Fictional Fridays');
  await J.startBand(pat, 'Pat Lane', tag + '.pat@example.test', 'Second Set');
  await J.join(pat, await J.inviteLink(rich.page), 'Pat Lane', tag + '.pat@example.test', 'Fictional Fridays');
  const bands = await listDocs(testEnv, 'bands'), idOf = (n) => Object.keys(bands).find((k) => bands[k].name === n);
  const uid = await pat.page.evaluate(() => firebase.auth().currentUser.uid);
  return { rich, pat, left: idOf('Fictional Fridays'), own: idOf('Second Set'), mine: async () => Object.values(await listDocs(testEnv, 'users/' + uid + '/personal')).filter((d) => d.title),
    busy: async (b) => Object.values(await listDocs(testEnv, 'bands/' + b + '/busy')).map((d) => d.date + ' ' + d.start).sort() };
}
const nextMonth = (day) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(1); d.setMonth(d.getMonth() + 1); d.setDate(day); return d; };
/** A new personal event from the calendar, shared as busy with both bands (as it starts). */
async function addPersonal(page, d, title) {
  await toMonthOf(page, d); await dayTile(page, d).click(); await page.waitForSelector('#evm.on');
  await page.locator('#evm button[data-type="personal"]').click(); await page.waitForSelector('#oot-personal .ps-save');
  assert.equal(await page.locator('#oot-personal .ps-band:checked').count(), 2);
  await page.fill('#oot-personal .ps-title', title); await page.fill('#oot-personal .ps-start', '2:00 PM'); await page.click('#oot-personal .ps-save');
  await waitForToast(page, (t) => /^Saved/.test(t.text));
}
async function openPersonal(page, title) {
  await J.openTab(page, 'cal', '#calendar-hero');
  await page.click('#cal-viewseg button[data-v="agenda"]');
  await page.locator('#cal-agenda .ag-row', { hasText: title }).click(); await page.waitForSelector('#oot-personal .ps-save');
}
/** The app is closed, the signal comes back, and it is opened again. */
async function reopen(s) {
  await s.page.waitForTimeout(800);   // kept on the phone
  await s.page.close(); await s.ctx.setOffline(false);
  s.page = await s.ctx.newPage(); await J.keepsOtherBandsPrivate(s.page);
  await s.page.goto(J.appUrl()); await J.waitOnb(s.page, 'none'); await J.homeShows(s.page, 'Second Set');
}
const until = async (f, want, what) => { let got; for (let i = 0; i < 40; i++) { got = await f(); if (JSON.stringify(got) === JSON.stringify(want)) return; await new Promise((r) => setTimeout(r, 250)); } assert.deepEqual(got, want, what); };

test('BM2 Pat leaves a band, then with no signal edits one event it was shared with and deletes another, and closes the app: both arrive when the signal is back', { timeout: 180000 }, async () => {
  const { rich, pat, left, own, mine, busy } = await patInTwo('bm2');
  const d1 = nextMonth(14), d2 = nextMonth(16);
  await addPersonal(pat.page, d1, 'Dentist'); await addPersonal(pat.page, d2, 'Errand');
  await until(() => busy(left), [ymd(d1) + ' 2:00 PM', ymd(d2) + ' 2:00 PM']);
  // Home ⋮ → Privacy & data → Leave band.
  await J.openTab(pat.page, 'home', '#home-menu-btn'); await pat.page.click('#home-menu-btn'); await (await homeMenuItem(pat.page, 'Privacy')).click();
  await pat.page.waitForSelector('#privacy-modal .oot-leave .ol-btn'); await pat.page.locator('#privacy-modal .oot-leave', { hasText: 'Leave Fictional Fridays' }).locator('.ol-btn').click();
  await pat.page.waitForSelector('#app-confirm-ok', { state: 'visible' }); await Promise.all([pat.page.waitForEvent('load'), pat.page.click('#app-confirm-ok')]);   // the app starts again without the band
  await waitForToast(pat.page, (t) => t.text === 'You left Fictional Fridays.', 20000); await J.homeShows(pat.page, 'Second Set');
  await pat.page.waitForTimeout(1500);
  await pat.ctx.setOffline(true);
  await openPersonal(pat.page, 'Dentist');
  assert.equal(await pat.page.locator('#oot-personal .ps-band').count(), 1, 'the band Pat left is not offered');
  await pat.page.fill('#oot-personal .ps-note', 'Bring the card'); await pat.page.fill('#oot-personal .ps-start', '4:00 PM'); await pat.page.click('#oot-personal .ps-save');
  await pat.page.waitForTimeout(500); await pat.page.click('#oot-personal .ps-close');
  await openPersonal(pat.page, 'Errand'); await pat.page.click('#oot-personal .ps-delete'); await pat.page.waitForSelector('#app-confirm-ok', { state: 'visible' }); await pat.page.click('#app-confirm-ok');
  await reopen(pat);
  await until(async () => (await mine()).map((d) => [d.title, d.note, d.start]), [['Dentist', 'Bring the card', '4:00 PM']], 'the edit arrived, and the deleted one is gone');
  await until(() => busy(own), [ymd(d1) + ' 4:00 PM'], 'Pat\'s own band sees the new time only');
  await openPersonal(pat.page, 'Dentist'); assert.equal(await pat.page.inputValue('#oot-personal .ps-note'), 'Bring the card');
  await rich.ctx.close(); await pat.ctx.close();
});

test('BM3 Pat has no signal when Rich removes them, and edits an event still shared with that band: that band refuses its busy time, and the event and the other band\'s busy time arrive all the same', { timeout: 180000 }, async () => {
  const { rich, pat, left, own, mine, busy } = await patInTwo('bm3');
  const d1 = nextMonth(14);
  await openIn(pat.page, 'Second Set');
  await addPersonal(pat.page, d1, 'Dentist');
  await pat.ctx.setOffline(true);
  await J.openTab(rich.page, 'band', '#band-roster-menu-btn'); await rich.page.locator('#ml [data-mid]', { hasText: 'Pat Lane' }).first().locator('.oot-pop-kebab').click();
  await rich.page.click('.cal-ev-menu .mbr-remove'); await rich.page.waitForSelector('#app-confirm-ok', { state: 'visible' }); await rich.page.click('#app-confirm-ok');
  await waitForToast(rich.page, (t) => t.text === 'Pat Lane removed from Fictional Fridays');
  await openPersonal(pat.page, 'Dentist');
  assert.equal(await pat.page.locator('#oot-personal .ps-band:checked').count(), 2, 'this phone can\'t know yet');
  await pat.page.fill('#oot-personal .ps-note', 'Bring the card'); await pat.page.fill('#oot-personal .ps-start', '4:00 PM'); await pat.page.click('#oot-personal .ps-save');
  await reopen(pat);
  await until(async () => (await mine()).map((d) => [d.note, d.start]), [['Bring the card', '4:00 PM']], 'the event');
  await until(() => busy(own), [ymd(d1) + ' 4:00 PM'], 'the other band');
  assert.deepEqual(await busy(left), [ymd(d1) + ' 2:00 PM'], 'refused, as it should be (and not shown: Pat isn\'t on its roster)');
  await rich.ctx.close(); await pat.ctx.close();
});
