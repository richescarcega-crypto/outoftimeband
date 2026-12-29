// Browser tests: Personal · Only me, and sharing only "busy" with a chosen band.
// One fictional Thursday: Rich has a private 2 PM appointment and a shared 7 PM rehearsal in Fictional Fridays.
// Dana (Fictional Fridays) and Sam (leader of a second band, Second Set, which Rich also plays in) look on.
// Galaxy width with Chrome's bar (412 × 770). Local emulators, fictional bands and events.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; phones are emulated with Playwright;
//   - the Agenda prototype is switched on with `&agenda=1` (the preview switch, until Rich approves it);
//   - to prove the database itself refuses, Dana's and Sam's pages try to read Rich's private entries directly
//     through page.evaluate (what a modified app could attempt). Nothing is seeded or written that way.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_WRITE_PRIVACY_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'privacy') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-privacy-'));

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
const shot = async (page, name) => { await hideToast(page); await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
const monthsFrom = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
async function openDay(page, d) {
  await J.openTab(page, 'cal', '#calendar-hero');
  if (await page.locator('#cal-viewseg button[data-v="month"][aria-pressed="false"]').count()) await page.click('#cal-viewseg button[data-v="month"]');
  await page.waitForSelector('#sc-cal .dc', { state: 'visible' });
  await J.toMonth(page, monthsFrom(d));
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + d.getDate() + '$') }) }).first().click();
  await page.waitForTimeout(500);
}
/** Calendar → Agenda: the rows of one date, as the person reads them. */
async function agendaDay(page, d) {
  await J.openTab(page, 'cal', '#calendar-hero');
  await page.evaluate(() => { try { closeDayDrawer(); } catch (e) {} });
  await page.click('#cal-viewseg button[data-v="agenda"]');
  await page.waitForSelector('#cal-agenda');
  const day = page.locator('#cal-agenda .ag-day[data-date="' + ymd(d) + '"]');
  // Wait for the band's events to arrive (an empty day stays empty).
  await page.waitForSelector('#cal-agenda .ag-day[data-date="' + ymd(d) + '"]', { timeout: 6000 }).catch(() => {});
  await page.waitForTimeout(800);
  // OFFLINE-SHOW: a busy row says "A bandmate" until the band's names arrive (a moment later after a reload); give them
  // up to 5 s, then read whatever the screen says.
  await page.waitForFunction((ds) => !/A bandmate/.test((document.querySelector('#cal-agenda .ag-day[data-date="' + ds + '"]') || {}).innerText || ''), ymd(d), { timeout: 5000 }).catch(() => {});
  if (!(await day.count())) return [];
  await day.scrollIntoViewIfNeeded();
  return day.locator('.ag-row').evaluateAll((r) => r.map((x) => x.innerText.replace(/\s+/g, ' ').trim()));
}
const reloadIn = async (page, band) => {
  await page.goto(J.appUrl() + '&agenda=1');
  // A musician in two bands may be asked which band to open: choose it, as a person would.
  await page.waitForFunction(() => { const o = document.getElementById('oot-onboard'); return (o && o.style.display !== 'none' && o.getAttribute('data-onb') === 'choose-band') || !!document.querySelector('#oot-band-bar .bb-name'); }, null, { timeout: 15000 });
  if (await page.evaluate(() => { const o = document.getElementById('oot-onboard'); return !!o && o.style.display !== 'none' && o.getAttribute('data-onb') === 'choose-band'; })) await page.locator('#oot-onboard .onb-band', { hasText: band }).click();
  await page.waitForFunction((b) => (document.querySelector('#oot-band-bar .bb-name') || {}).textContent === b, band, { timeout: 15000 });
  if ((await page.evaluate(() => document.querySelector('#oot-band-bar .bb-name').textContent)) !== band) await J.switchBand(page, band);
};

test('PV1 Rich’s private Thursday: only he sees the 2 PM appointment; Dana sees the rehearsal only; sharing “busy” with Fictional Fridays shows Dana a busy interval and nothing else; Second Set sees nothing until Rich chooses it too; no screen, count, export or direct read leaks it', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('PV1-rich', [], null, CTX);
  const dana = await J.phone('PV1-dana', [], null, CTX);
  const sam = await J.phone('PV1-sam', [], null, CTX);
  for (const x of [rich.page, dana.page, sam.page]) await J.keepsOtherBandsPrivate(x);
  await J.startBand(rich, 'Rich', 'rich@example.test', 'Fictional Fridays');
  await J.join(dana, await J.inviteLink(rich.page), 'Dana', 'dana@example.test', 'Fictional Fridays');
  await J.startBand(sam, 'Sam', 'sam@example.test', 'Second Set');
  await J.join(rich, await J.inviteLink(sam.page), 'Rich', 'rich@example.test', 'Second Set');
  await J.switchBand(rich.page, 'Fictional Fridays');
  const page = rich.page;
  const thu = new Date(); thu.setHours(12, 0, 0, 0); thu.setDate(thu.getDate() + 2); while (thu.getDay() !== 4) thu.setDate(thu.getDate() + 1);
  const richUid = Object.entries(await listDocs(testEnv, `bands/${Object.entries(await listDocs(testEnv, 'bands')).find(([, b]) => b.name === 'Fictional Fridays')[0]}/members`)).find(([, m]) => m.name === 'Rich')[0];

  // Rich books the band's 7 PM rehearsal, then adds his own 2 PM appointment: + Add event → Personal · Only me.
  await J.addRehearsal(page, { months: monthsFrom(thu), day: thu.getDate(), title: 'Run-through', loc: 'Garage', start: '7:00 PM', end: '9:00 PM' });
  await reloadIn(page, 'Fictional Fridays');
  // OFFLINE-SHOW: after a reload the band's calendar takes a moment longer to arrive (it is read through the phone's
  // saved copy); Rich taps Thursday once the rehearsal is on it, as a person would (tapping an empty day opens Add event).
  await page.waitForFunction(() => events.some((e) => e.title === 'Run-through'), null, { timeout: 15000 });   // read-only check
  await openDay(page, thu);
  await page.locator('#cal-drawer .cal-drawer-add-btn').first().click();
  await page.waitForSelector('#evm.on');
  await page.locator('#evm button[data-type="personal"]').click();
  await page.waitForSelector('#oot-personal .ps-save');
  assert.match(await page.innerText('#oot-personal'), /Only you see this — not your bandmates, not band admins\./);
  await page.fill('#oot-personal .ps-title', 'Dentist');
  await page.fill('#oot-personal .ps-start', '2:00 PM'); await page.fill('#oot-personal .ps-end', '3:00 PM');
  await page.fill('#oot-personal .ps-note', 'Dr. Fiction, Suite 4');
  // BUSY-MARK-2 (the bandleader, Dec 24): a new entry starts shared as busy with every band; Rich unticks both to keep it to himself.
  assert.deepEqual(await page.$$eval('#oot-personal .ps-band', (c) => c.map((x) => [x.parentElement.innerText.trim(), x.checked])), [['Fictional Fridays', true], ['Second Set', true]], 'sharing starts on');
  assert.equal((await page.innerText('#oot-personal .ps-share-head')).trim(), 'Let bandmates see you’re busy');
  for (const cb of await page.$$('#oot-personal .ps-band')) await cb.uncheck();
  await shot(page, 'pv1-rich-personal-sheet');
  await page.click('#oot-personal .ps-save');
  await waitForToast(page, (t) => t.text === 'Saved — only you see it');

  // Rich's Agenda and Dana's Agenda for that Thursday.
  const richRows = await agendaDay(page, thu);
  assert.deepEqual(richRows, ['2:00 PM to 3:00 PM Dentist Personal', '7:00 PM to 9:00 PM Run-through Rehearsal']);
  await shot(page, 'pv1-a-rich-agenda');
  await reloadIn(dana.page, 'Fictional Fridays');
  assert.deepEqual(await agendaDay(dana.page, thu), ['7:00 PM to 9:00 PM Run-through Rehearsal']);
  await shot(dana.page, 'pv1-b-dana-agenda-private');
  // Nothing about it anywhere on Dana's phone: the day's drawer, its count, Home, the All events list, the calendar copy.
  await openDay(dana.page, thu);
  assert.deepEqual(await dana.page.$$eval('#cal-drawer .cal-event-detail-card .cal-event-title', (e) => e.map((x) => x.innerText.trim())), ['Run-through']);
  const leak = (p) => p.evaluate(() => /Dentist|Dr\. Fiction|Only me|Busy/.test(document.body.innerText + JSON.stringify(window.events || []) + (typeof _genICSEvents === 'function' ? _genICSEvents() : '')));
  assert.equal(await leak(dana.page), false, 'no trace in Dana’s screens, events or calendar export');
  // The database refuses the direct read (Dana is a bandmate; Sam leads another band Rich is in).
  const tryRead = (p) => p.evaluate((uid) => firebase.firestore().collection('users').doc(uid).collection('personal').get().then(() => 'read', (e) => e.code), richUid);
  assert.equal(await tryRead(dana.page), 'permission-denied');
  assert.equal(await tryRead(sam.page), 'permission-denied');
  // Rich, as Fictional Fridays' owner, can't read anyone else's either — and nobody can read his through the band.
  assert.equal((await listDocs(testEnv, `bands/${Object.entries(await listDocs(testEnv, 'bands')).find(([, b]) => b.name === 'Fictional Fridays')[0]}/busy`)) && Object.keys(await listDocs(testEnv, `bands/${Object.entries(await listDocs(testEnv, 'bands')).find(([, b]) => b.name === 'Fictional Fridays')[0]}/busy`)).length, 0, 'nothing shared yet');

  // Rich shares only his availability, with Fictional Fridays only.
  await J.openTab(page, 'cal', '#calendar-hero');
  await page.click('#cal-viewseg button[data-v="agenda"]');
  await page.locator('#cal-agenda .ag-row', { hasText: 'Dentist' }).click();
  await page.waitForSelector('#oot-personal .ps-save');
  await page.locator('#oot-personal .ps-band').first().check();
  await page.click('#oot-personal .ps-save');
  await waitForToast(page, (t) => t.text === 'Saved — only you see it. Fictional Fridays sees only that you\'re busy.');
  assert.deepEqual(await agendaDay(page, thu), ['2:00 PM to 3:00 PM Dentist Busy shared Personal', '7:00 PM to 9:00 PM Run-through Rehearsal']);
  // Dana: exactly one new row — Rich, busy, 2–3 PM; no title, no note.
  await reloadIn(dana.page, 'Fictional Fridays');
  assert.deepEqual(await agendaDay(dana.page, thu), ['2:00 PM to 3:00 PM Rich Busy', '7:00 PM to 9:00 PM Run-through Rehearsal']);
  await shot(dana.page, 'pv1-c-dana-agenda-busy-shared');
  assert.equal(await dana.page.evaluate(() => /Dentist|Dr\. Fiction/.test(document.body.innerText)), false);
  const busyDocs = Object.values(await listDocs(testEnv, `bands/${Object.entries(await listDocs(testEnv, 'bands')).find(([, b]) => b.name === 'Fictional Fridays')[0]}/busy`));
  assert.deepEqual(busyDocs.map((b) => Object.keys(b).sort()), [['date', 'end', 'memberId', 'start', 'updatedAt']], 'the band holds only the interval');

  // Second Set (not chosen): Sam's agenda shows nothing, and booking a gig that Thursday raises no conflict for Rich.
  await reloadIn(sam.page, 'Second Set');
  assert.deepEqual(await agendaDay(sam.page, thu), []);
  await openDay(sam.page, thu);
  await sam.page.waitForSelector('#evm.on');
  await sam.page.locator('#evm button', { hasText: 'Show, performance' }).click();
  await sam.page.waitForSelector('#gd-name');
  assert.equal(await sam.page.isVisible('#app-confirm'), false, 'no conflict: Second Set wasn’t chosen');
  await sam.page.locator('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]').first().click();
  // Rich adds Second Set: Sam now gets a conflict naming Rich and the time — not the appointment.
  await reloadIn(page, 'Fictional Fridays');
  await J.openTab(page, 'cal', '#calendar-hero');
  await page.click('#cal-viewseg button[data-v="agenda"]');
  await page.locator('#cal-agenda .ag-row', { hasText: 'Dentist' }).click();
  await page.locator('#oot-personal .ps-band').nth(1).check();
  await page.click('#oot-personal .ps-save');
  await waitForToast(page, (t) => t.text === 'Saved — only you see it. Fictional Fridays and Second Set see only that you\'re busy.');
  await reloadIn(sam.page, 'Second Set');
  assert.deepEqual(await agendaDay(sam.page, thu), ['2:00 PM to 3:00 PM Rich Busy']);
  await openDay(sam.page, thu);
  await sam.page.waitForSelector('#evm.on');
  await sam.page.locator('#evm button', { hasText: 'Show, performance' }).click();
  await sam.page.waitForSelector('#app-confirm', { state: 'visible' });
  const conflict = await sam.page.innerText('#app-confirm');
  assert.match(conflict, /Rich is busy that day/); assert.match(conflict, /Rich is busy 2–3 PM that day\./);
  assert.doesNotMatch(conflict, /Dentist|Dr\. Fiction/);
  await shot(sam.page, 'pv1-d-sam-conflict-busy-only');
  await sam.page.click('#app-confirm-cancel');
  for (const s of [rich, dana, sam]) await s.ctx.close();
});
