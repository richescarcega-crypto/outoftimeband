// Browser tests: a musician gets the right date in their phone calendar, and knows when it changes.
// Rich (owner) and Dana (member, phone set to Los Angeles time), Galaxy width with Chrome's bar (412 × 770).
// Fictional band, fictional events, local emulators.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; phones are emulated with Playwright;
//   - the phone's share sheet is stood in for: an init script gives the page navigator.share/canShare that
//     keep the shared file, and the test reads that file back (page.evaluate, read only). On a real Android
//     phone the same file goes to the share sheet, where Dana picks her calendar app;
//   - "Dana hasn't opened the app" is her page closed while Rich makes the changes;
//   - the phone-alert sender is the real staging/push-worker code on localhost (push-sender.mjs): it reads the local
//     emulator as the leader; OneSignal is stood in, so no phone is alerted (the test reads the alerts it would send);
//     the app is pointed at it by an injected window.OOT_BAND_PUSH (a staging build with staging/push.json sets the same);
//   - Firestore is read directly (rules off) only to check what was stored. Nothing is written that way.
//
// Screenshots: OOT_WRITE_PHONECAL_SAMPLES=1 writes them to docs/audit/2026-11-29-app-audit/samples/phonecal/.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { startPushSender } from './push-sender.mjs';
import { configureHarness, waitForToast, gigMenu } from './app-page.mjs';
import { journeys, editFromCard, shareSchedule, editorReady } from './journeys.mjs';

// Gig changes only: adding a gig also sends a "new gig" alert request (event-added, ALERTS-PLAN step 1).
const gigChanges = (sender) => sender.got.filter((g) => g.body.kind === 'gig-change');
const gigAlerts = (sender) => sender.alerts.filter((a) => a.data && a.data.kind === 'gig-change');
const require = createRequire(import.meta.url);
const BRAND = require('../../js/oot-brand.js');   // the product's name (PRODUCT-NAME): tests read it, never type it
const RXB = (src) => new RegExp(src.replace(/@BRAND@/g, BRAND.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
const { chromium } = require('playwright');
const ICS = require(path.join(REPO_ROOT, 'js', 'oot-ics.js'));
let testEnv, server, browser;
const J = journeys(() => server);
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_WRITE_PHONECAL_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'phonecal') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-phonecal-'));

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

// The phone's share sheet, stood in for: keep each shared file so the test can read what the calendar app gets.
const SHARE_SHEET = () => {
  window.__shared = [];
  Object.defineProperty(navigator, 'canShare', { configurable: true, value: (d) => !!(d && d.files && d.files.length) });
  Object.defineProperty(navigator, 'share', { configurable: true, value: async (d) => { for (const f of (d && d.files) || []) window.__shared.push({ name: f.name, type: f.type, text: await f.text() }); } });
};
// Add to my calendar downloads the file (one tap, one file): Playwright's download, read back from disk.
const download = async (page, act) => { const [d] = await Promise.all([page.waitForEvent('download'), act()]); return { name: d.suggestedFilename(), type: 'text/calendar', text: fs.readFileSync(await d.path(), 'utf8') }; };
const lastShared = async (page) => { await page.waitForFunction(() => window.__shared && window.__shared.length > 0, null, { timeout: 10000 }); return page.evaluate(() => window.__shared.pop()); };
const hideToast = (page) => page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
const shot = async (page, name) => { await hideToast(page); await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const compact = (d) => ymd(d).replace(/-/g, '');
const monthsFrom = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
const pretty = (d) => d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
/** Months from the phone's own "now" (Dana's phone runs on Los Angeles time, which can still be last month). */
const monthsOnPhone = async (page, d) => { const [y, m] = await page.evaluate(() => [new Date().getFullYear(), new Date().getMonth()]); return (d.getFullYear() - y) * 12 + d.getMonth() - m; };
async function openDay(page, d) {
  await J.openTab(page, 'cal', '#calendar-hero');
  // The Calendar remembers the last view: switch to Month to tap a date.
  if (await page.locator('#cal-viewseg button[data-v="month"][aria-pressed="false"]').count()) await page.click('#cal-viewseg button[data-v="month"]');
  await page.waitForSelector('#sc-cal .dc', { state: 'visible' });
  await J.toMonth(page, await monthsOnPhone(page, d));
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + d.getDate() + '$') }) }).first().click();
  await page.waitForTimeout(500);
}
async function openEvent(page, d, title) {
  await openDay(page, d);
  await page.locator('#cal-drawer .cal-event-detail-card .cal-event-title', { hasText: title }).click();
  await page.waitForSelector('#gig-detail-modal.on #gd-body .r366-gig-title, #gig-detail-modal.on .oot-cal');
}
const closeDetails = (page) => page.locator('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]').first().click();

test('PC1 Dana (Los Angeles) adds two Saturday gigs and a rehearsal to her phone calendar with the right dates and times; the venue moves one gig to Sunday and a rehearsal is canceled while her app is closed; opening it, she sees which show moved, old and new, when to arrive, that her calendar is out of date, and fixes it; the other gig is untouched', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('PC1-rich', [], null, CTX);
  const dana = await J.phone('PC1-dana', [], null, { ...CTX, timezoneId: 'America/Los_Angeles' });
  await dana.ctx.addInitScript(SHARE_SHEET);
  await J.startBand(rich, 'Rich', 'rich@example.test', 'Fictional Fridays');
  await J.join(dana, await J.inviteLink(rich.page), 'Dana', 'dana@example.test', 'Fictional Fridays');
  const page = rich.page;
  const sat = new Date(); sat.setHours(12, 0, 0, 0); sat.setDate(sat.getDate() + 3); while (sat.getDay() !== 6) sat.setDate(sat.getDate() + 1);
  const sun = new Date(sat); sun.setDate(sat.getDate() + 1);
  const tue = new Date(sat); tue.setDate(sat.getDate() + 3);

  // Rich books two gigs on Saturday and a rehearsal on Tuesday.
  await J.addGig(page, { months: monthsFrom(sat), day: sat.getDate(), name: 'Brunch Set', venue: 'Fictional Diner', city: 'Port Fiction', loadin: '10:00 AM', settime: '11:30 AM' });
  await J.addGig(page, { months: monthsFrom(sat), day: sat.getDate(), name: 'Harbor Night', venue: 'Harbor Lights Supper Club', street: '200 Pier Road', city: 'Port Fiction', loadin: '5:30 PM', sc: '6:45 PM', settime: '7:30 PM' });
  await J.addRehearsal(page, { months: monthsFrom(tue), day: tue.getDate(), title: 'Run-through', loc: 'Garage', start: '7:00 PM', end: '9:00 PM' });

  // Dana, from each event's details: 📅 Add to my calendar. What her calendar app receives:
  const dp = dana.page;
  await dp.reload(); await J.homeShows(dp, 'Fictional Fridays');
  await openEvent(dp, sat, 'Harbor Night');
  // A first download is an occasional action: the gig's ⋮ → Download calendar file (with what it is, in one line).
  assert.equal(await dp.locator('#gig-detail-modal .oot-cal').count(), 0, 'no calendar line on the card before a download');
  await dp.click('#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab');
  assert.match(await dp.innerText('#detail-action-sheet'), /Download calendar file\s+One-time copy for your phone’s calendar app\. Future changes won’t update it\./);
  await shot(dp, 'pc1-dana-add-to-calendar');
  const f1 = await download(dp, () => dp.locator('#detail-action-sheet .songs-sheet-btn', { hasText: 'Download calendar file' }).click());
  await waitForToast(dp, (t) => t.text === 'Calendar file downloaded. Open it to add this gig.');
  assert.equal(f1.type, 'text/calendar');
  assert.equal(f1.name, 'Fictional-Fridays-Harbor-Night-' + ymd(sat) + '.ics');
  const [h1] = ICS.parse(f1.text);
  assert.deepEqual([h1.SUMMARY, h1.DTSTART, h1.DTEND, h1.LOCATION], ['Harbor Night', compact(sat) + 'T173000', compact(sat) + 'T213000', 'Harbor Lights Supper Club, 200 Pier Road, Port Fiction'], 'Saturday at load-in, Los Angeles phone or not');
  assert.match(h1.DESCRIPTION, RXB('Load-in 5:30 PM\\nSound check 6:45 PM\\nShow 7:30 PM[\\s\\S]*One-time copy from @BRAND@'));
  // Up to date: no card on the details (CAL-FILE-NOTICE); ⋮ says when it was last downloaded.
  assert.equal(await dp.locator('#gig-detail-modal .oot-cal:not([hidden])').count(), 0, 'no calendar card while the copy is current');
  await dp.click('#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab');
  assert.match(await dp.innerText('#detail-action-sheet'), /Download calendar file again\s+Last downloaded [A-Z][a-z]{2} \d+\. One-time copy/);
  await dp.click('#detail-action-sheet .songs-sheet-x');
  await closeDetails(dp);
  await openEvent(dp, sat, 'Brunch Set');
  const [b1] = ICS.parse((await download(dp, () => gigMenu(dp, 'Download calendar file'))).text);
  assert.deepEqual([b1.DTSTART, b1.DTEND], [compact(sat) + 'T100000', compact(sat) + 'T133000'], 'a morning gig stays in the morning');
  await closeDetails(dp);
  await openEvent(dp, tue, 'Run-through');
  assert.equal(await dp.locator('#gig-detail-modal .oot-cal:not([hidden])').count(), 0, 'a rehearsal has no calendar card either: it is in ⋮');
  const [r1] = ICS.parse((await download(dp, () => gigMenu(dp, 'Download calendar file'))).text);
  await waitForToast(dp, (t) => t.text === 'Calendar file downloaded. Open it to add this rehearsal.');
  assert.deepEqual([r1.SUMMARY, r1.DTSTART, r1.DTEND, r1.LOCATION], ['Run-through', compact(tue) + 'T190000', compact(tue) + 'T210000', 'Garage']);
  await closeDetails(dp);
  // The whole-calendar export says what it is, too.
  // (Agenda is the event list; Share band schedule opens a preview of exactly what goes.)
  await J.openTab(dp, 'cal', '#sc-cal .dc');
  await dp.evaluate(() => { try { closeDayDrawer(); } catch (e) {} });
  await dp.click('#cal-viewseg button[data-v="agenda"]');
  await shareSchedule(dp);
  await dp.waitForSelector('#oot-schedshare .ss-ics');
  assert.match(await dp.innerText('#oot-schedshare .ss-ics'), /^Share calendar file\s*Send the file to someone$/);
  assert.equal(await dp.innerText('#oot-schedshare .ss-ics-note'), 'Calendar files: one-time copy. Future changes won’t update automatically.');
  await shot(dp, 'pc1-dana-share-all-label');
  await dp.click('#oot-schedshare .ss-close');
  await dp.close();   // Dana's app is closed from here on.

  // The venue moves Harbor Night to Sunday with load-in 5:00: one change, Save and tell the band.
  await openDay(page, sat);
  await editFromCard(page, page.locator('#cal-drawer .cal-event-detail-card', { has: page.locator('.cal-event-title', { hasText: 'Harbor Night' }) }));
  await page.waitForSelector('#gig-detail-modal.on #gd-date'); await editorReady(page);
  await page.fill('#gd-date', ymd(sun));
  await page.fill('#gd-loadin', '5:00 PM'); await page.locator('#gd-loadin').blur();
  await page.click('#r366-gig-save');
  await page.waitForSelector('#oot-edit-review .er-save');
  await page.fill('#oot-edit-review .er-note', 'The venue moved us to Sunday');
  await page.click('#oot-edit-review .er-save');
  await waitForToast(page, (t) => t.text.startsWith('Saved — 1 bandmate told'));
  // Brunch Set stays on Saturday, untouched.
  await openDay(page, sat);
  assert.deepEqual(await page.$$eval('#cal-drawer .cal-event-detail-card .cal-event-title', (e) => e.map((x) => x.innerText.trim())), ['Brunch Set']);
  // Tuesday's rehearsal is called off: its ⋮ → Delete rehearsal… → named confirmation → Tell the band.
  await openDay(page, tue);
  await page.locator('#cal-drawer .cal-event-detail-card').first().locator('.cal-ev-kebab').click();
  await page.click('.cal-ev-menu .cal-ev-delete');
  await page.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(await page.innerText('#app-confirm'), /Delete Run-through\?/);
  await page.click('#app-confirm-ok');
  await page.waitForFunction(() => /Tell the band\?/.test((document.getElementById('app-confirm') || {}).innerText || '') && getComputedStyle(document.getElementById('app-confirm')).display !== 'none', null, { timeout: 5000 });
  assert.match(await page.innerText('#app-confirm'), /🚫 Rehearsal canceled — Run-through, /);
  await page.click('#app-confirm-ok');
  await waitForToast(page, (t) => t.text === 'Posted in band chat');

  // Dana opens the app.
  const d2 = await dana.ctx.newPage();
  await d2.goto(J.appUrl()); await J.homeShows(d2, 'Fictional Fridays');
  // Both notices at once fold into one NEEDS YOU row (HOME-CROWDED); its sheet lists each.
  await d2.waitForSelector('#oot-home-needs', { timeout: 15000 });
  // OFFLINE-SHOW: the reopened app first shows what the phone saved, then the server's news a moment later (the canceled
  // rehearsal arrives last); wait for that to settle before reading the count.
  await d2.waitForFunction(() => /NEEDS YOU\s*3/.test((document.getElementById('oot-home-needs') || {}).innerText || ''), null, { timeout: 10000 }).catch(() => {});
  const home = (await d2.innerText('#oot-home-needs')).replace(/\s+/g, ' ');
  assert.match(home, /NEEDS YOU 3/, 'one change to the show, two calendar entries out of date');
  await shot(d2, 'pc1-dana-home-after-change');
  await d2.click('#oot-home-needs');
  await d2.waitForSelector('#oot-needs-sheet .nd-item');
  const needs = (await d2.innerText('#oot-needs-sheet')).replace(/\s+/g, ' ');
  assert.match(needs, /Needs my attention Fictional Fridays: 2 changes: date, load-in/i, 'which show moved');
  assert.match(needs, /Your calendar file Harbor Night: .* → /i, 'old and new');
  // Which show, old and new, when to arrive: the notice.
  await d2.locator('#oot-needs-sheet .nd-item', { hasText: 'Needs my attention' }).click();
  await d2.click('#oot-notice-sheet .ns-open');
  await d2.waitForSelector('#gig-detail-modal.on #oot-gc-box .gc-mine', { timeout: 20000 });
  const mine = (await d2.innerText('#oot-gc-box .gc-mine')).replace(/\s+/g, ' ');
  assert.ok(mine.includes('Date: ' + pretty(sat) + ' → ' + pretty(sun)) && mine.includes('Load-in: 5:30 PM → 5:00 PM'), mine);
  // The gig's own calendar line says the copy is stale, with the old and new times.
  assert.match((await d2.innerText('#gig-detail-modal .oot-cal')).replace(/\s+/g, ' '), new RegExp('⚠ Changed since your calendar file: it said ' + pretty(sat) + ' · 5:30 PM\\. Now: ' + pretty(sun) + ' · 5:00 PM\\.\\s*Download updated file'));
  await shot(d2, 'pc1-dana-gig-calendar-stale');
  await d2.click('#oot-gc-box .gc-ack');
  await d2.waitForSelector('#oot-gc-box .gc-acked');
  await closeDetails(d2);
  // My phone calendar: the moved gig and the canceled rehearsal; Brunch Set isn't listed.
  await J.openTab(d2, 'home', '#oot-cal-stale');
  await d2.click('#oot-cal-stale');
  await d2.waitForSelector('#oot-calfix .cf-item');
  const fix = (await d2.innerText('#oot-calfix')).replace(/\s+/g, ' ');
  assert.ok(fix.includes('Harbor Night Your file: ' + pretty(sat) + ' · 5:30 PM Now: ' + pretty(sun) + ' · 5:00 PM Download updated file Then delete the ' + pretty(sat) + ' entry if your calendar app shows both.'), fix);
  assert.ok(fix.includes('Run-through Your file: ' + pretty(tue) + ' · 7:00 PM Removed from the band\'s calendar Download cancellation file I deleted it from my calendar app'), fix);
  assert.ok(!fix.includes('Brunch Set'), 'the other gig is current');
  await shot(d2, 'pc1-dana-calendar-fix');
  // Update: the same entry (UID), a newer SEQUENCE, Sunday at 5:00.
  const [h2] = ICS.parse((await download(d2, () => d2.locator('#oot-calfix .cf-item', { hasText: 'Harbor Night' }).locator('.cf-update').click())).text);
  assert.equal(h2.UID, h1.UID, 'the same calendar entry');
  assert.ok(Number(h2.SEQUENCE) > Number(h1.SEQUENCE), 'a newer version of it');
  assert.deepEqual([h2.DTSTART, h2.STATUS], [compact(sun) + 'T170000', 'CONFIRMED']);
  // The removed rehearsal: a cancel update for the same entry.
  const [r2] = ICS.parse((await download(d2, () => d2.locator('#oot-calfix .cf-item', { hasText: 'Run-through' }).locator('.cf-cancel').click())).text);
  assert.deepEqual([r2.UID, r2.STATUS, r2.SUMMARY], [r1.UID, 'CANCELLED', 'CANCELED: Run-through']);
  await d2.waitForFunction(() => !document.getElementById('oot-cal-stale'), null, { timeout: 5000 });
  assert.match(await d2.innerText('#oot-calfix'), /Every calendar file you downloaded is up to date\./);
  await d2.click('#oot-calfix .cf-close');
  // Brunch Set's copy is still current; Harbor Night's is now Sunday.
  await openEvent(d2, sat, 'Brunch Set');
  assert.equal(await d2.locator('#gig-detail-modal .oot-cal:not([hidden])').count(), 0, 'current copy: no card');
  await closeDetails(d2);
  await openEvent(d2, sun, 'Harbor Night');
  assert.equal(await d2.locator('#gig-detail-modal .oot-cal:not([hidden])').count(), 0, 'updated copy: the card goes away');
  await d2.click('#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab');
  assert.match(await d2.innerText('#detail-action-sheet'), /Download calendar file again\s+Last downloaded [A-Z][a-z]{2} \d+\./);
  await d2.click('#detail-action-sheet .songs-sheet-x');
  await shot(d2, 'pc1-dana-gig-calendar-current');
  await closeDetails(d2);
  // Band chat has the rehearsal line.
  await J.openBandChat(d2);
  await d2.waitForFunction(() => /🚫 Rehearsal canceled — Run-through/.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });
  for (const s of [rich, dana]) await s.ctx.close();
});

const jwtPayload = (h) => JSON.parse(Buffer.from(h.replace(/^Bearer /, '').split('.')[1], 'base64url').toString());

test('PC2 Save and tell, traced to the phone-alert request: who it goes to, what the lock screen would say, signed by the leader; without a sender the leader is told it reached the app only; canceling one of two Saturday gigs leaves the other; Dana\'s settings say what her phone can do', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const sender = await startPushSender({ origin: server.origin });
  try { await pc2(sender); } finally { await sender.close(); }
});
async function pc2(sender) {
  const rich = await J.phone('PC2-rich', [], null, CTX);
  const dana = await J.phone('PC2-dana', [], null, CTX);
  await J.startBand(rich, 'Rich', 'rich@example.test', 'Fictional Fridays');
  await J.join(dana, await J.inviteLink(rich.page), 'Dana', 'dana@example.test', 'Fictional Fridays');
  const page = rich.page;
  const bandId = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const members = Object.entries(await listDocs(testEnv, `bands/${bandId}/members`));
  const danaId = members.find(([, m]) => m.name === 'Dana')[0], richId = members.find(([, m]) => m.name === 'Rich')[0];
  const sat = new Date(); sat.setHours(12, 0, 0, 0); sat.setDate(sat.getDate() + 3); while (sat.getDay() !== 6) sat.setDate(sat.getDate() + 1);
  const sun = new Date(sat); sun.setDate(sat.getDate() + 1);
  await J.addGig(page, { months: monthsFrom(sat), day: sat.getDate(), name: 'Brunch Set', venue: 'Fictional Diner', loadin: '10:00 AM', settime: '11:30 AM' });
  await J.addGig(page, { months: monthsFrom(sat), day: sat.getDate(), name: 'Harbor Night', venue: 'Harbor Lights Supper Club', loadin: '5:30 PM', settime: '7:30 PM' });

  // No sender in this build (as in staging today): the leader is told it reached the app only.
  const moveTo = async (d, loadin) => {
    await openDay(page, d === sun ? sat : sun);
    await editFromCard(page, page.locator('#cal-drawer .cal-event-detail-card', { has: page.locator('.cal-event-title', { hasText: 'Harbor Night' }) }));
    await page.waitForSelector('#gig-detail-modal.on #gd-date'); await editorReady(page);
    await page.fill('#gd-date', ymd(d));
    await page.fill('#gd-loadin', loadin); await page.locator('#gd-loadin').blur();
    await page.click('#r366-gig-save');
    await page.click('#oot-edit-review .er-save');
  };
  await moveTo(sun, '5:00 PM');
  await waitForToast(page, (t) => t.text === 'Saved — 1 bandmate told in the app (phone alerts aren\'t set up in this version)');
  assert.equal(gigChanges(sender).length, 0, 'adding the gigs sends only "new gig" alerts');

  // With a sender configured (named shortcut: injected config, as a staging build with staging/push.json would have).
  await rich.ctx.addInitScript((url) => { window.OOT_BAND_PUSH = { url }; }, sender.url);
  // The app can start its own navigation in that moment (CI: "page.reload: net::ERR_ABORTED"): then that load is the reload.
  await page.reload().catch(async (e) => { if (!/ERR_ABORTED|frame was detached/.test(String(e))) throw e; await page.waitForLoadState('load'); });
  await page.waitForFunction((u) => window.OOT_BAND_PUSH && window.OOT_BAND_PUSH.url === u, sender.url, { timeout: 15000 });
  await J.homeShows(page, 'Fictional Fridays');
  await moveTo(sat, '5:30 PM');
  await waitForToast(page, (t) => t.text === 'Saved — 1 bandmate told in the app · phone alert sent to 1');
  assert.equal(gigChanges(sender).length, 1);
  const [m1] = gigChanges(sender);
  assert.deepEqual(Object.keys(m1.body).sort(), ['bandId', 'changeId', 'kind'], 'the app names only the event; the sender builds the words');
  assert.equal(m1.body.kind, 'gig-change');
  assert.equal(jwtPayload(m1.auth).user_id, richId, 'signed by the leader (the sender checks this token)');
  assert.equal(gigAlerts(sender).length, 1);
  const a1 = gigAlerts(sender)[0];
  assert.deepEqual(a1.to, [danaId], 'only Dana (by her account): never the leader');
  assert.equal(a1.title, 'Fictional Fridays: Harbor Night changed');
  assert.equal(a1.message, 'Date: ' + pretty(sun) + ' → ' + pretty(sat) + '\nLoad-in: 5:00 PM → 5:30 PM\nTap to open it and tap Got it.');
  assert.equal(a1.data.ootCategory, 'gig-change');
  // Cancel Brunch Set (same Saturday) from its own ⋮: a cancel alert; Harbor Night stays on.
  await openDay(page, sat);
  await page.locator('#cal-drawer .cal-event-detail-card', { has: page.locator('.cal-event-title', { hasText: 'Brunch Set' }) }).locator('.cal-ev-kebab').click();
  await page.click('.cal-ev-menu .cal-ev-cancelgig');
  await page.waitForSelector('#oot-gc .gc-save');
  await page.click('#oot-gc .gc-save');
  await waitForToast(page, (t) => t.text === 'Gig canceled — notice sent to 1 in the app · phone alert sent to 1');
  const m2 = gigAlerts(sender)[1];
  assert.deepEqual(m2.to, [danaId]);
  assert.equal(m2.title, 'Fictional Fridays: Brunch Set is canceled');
  assert.match(m2.message, new RegExp('^' + pretty(sat)));
  await openDay(page, sat);
  const titles = await page.$$eval('#cal-drawer .cal-event-detail-card .cal-event-title', (e) => e.map((x) => x.innerText.replace(/\s+/g, ' ').trim()));
  assert.deepEqual(titles, ['CANCELED Brunch Set', 'Harbor Night']);

  // Dana: the notices (newest first) and what her phone can do.
  await dana.page.reload(); await J.homeShows(dana.page, 'Fictional Fridays');
  await J.openTab(dana.page, 'home', '#oot-home-notices');
  assert.match((await dana.page.innerText('#oot-home-notices')).replace(/\s+/g, ' '), /NEEDS MY ATTENTION 2 Brunch Set is canceled/);
  await dana.page.waitForFunction(() => /Harbor Night/.test(document.getElementById('ngc-title').textContent), null, { timeout: 15000 });
  await dana.page.click('#home-menu-btn');
  await dana.page.locator('button', { hasText: 'My notifications' }).click();
  await dana.page.waitForSelector('#oot-prefs .np-phone');
  assert.match((await dana.page.innerText('#oot-prefs .np-phone')).replace(/\s+/g, ' '), /Phone alerts on this phone Not set up in this version yet, so a closed app gets nothing\. Changes wait for you in Needs my attention and on the 🔔 when you open the app\./);
  await shot(dana.page, 'pc2-dana-phone-alerts');
  for (const s of [rich, dana]) await s.ctx.close();
}

test('PC-FULL Dana downloads the full band schedule; Rich then moves the gig, and Dana\'s Home says which date changed, with the updated file; the rehearsal that did not change is not listed', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('PCF-rich', [], null, CTX), dana = await J.phone('PCF-dana', [], null, CTX);
  await J.startBand(rich, 'Rich', 'rich@example.test', 'Fictional Fridays');
  await J.join(dana, await J.inviteLink(rich.page), 'Dana', 'dana@example.test', 'Fictional Fridays');
  const page = rich.page, dp = dana.page;
  const sat = new Date(); sat.setHours(12, 0, 0, 0); sat.setDate(sat.getDate() + 3); while (sat.getDay() !== 6) sat.setDate(sat.getDate() + 1);
  const sun = new Date(sat); sun.setDate(sat.getDate() + 1);
  const tue = new Date(sat); tue.setDate(sat.getDate() + 3);
  await J.addGig(page, { months: monthsFrom(sat), day: sat.getDate(), name: 'Harbor Night', venue: 'Harbor Lights Supper Club', city: 'Port Fiction', loadin: '5:30 PM', settime: '7:30 PM' });
  await J.addRehearsal(page, { months: monthsFrom(tue), day: tue.getDate(), title: 'Run-through', loc: 'Garage', start: '7:00 PM', end: '9:00 PM' });

  await dp.reload(); await J.homeShows(dp, 'Fictional Fridays');
  await J.openTab(dp, 'cal', '#sc-cal .dc');
  await shareSchedule(dp);
  await dp.waitForSelector('#oot-schedshare .ss-icsdl');
  await dp.click('#oot-schedshare .ss-scope button[data-v="full"]');   // from Month it starts on the month shown
  const f = await download(dp, () => dp.click('#oot-schedshare .ss-icsdl'));
  assert.deepEqual(ICS.parse(f.text).map((e) => e.SUMMARY).sort(), ['Harbor Night', 'Run-through']);
  await J.openTab(dp, 'home', '#home-menu-btn');
  assert.equal(await dp.locator('#oot-cal-stale').count(), 0, 'nothing has changed yet');

  await openDay(page, sat);
  await editFromCard(page, page.locator('#cal-drawer .cal-event-detail-card', { has: page.locator('.cal-event-title', { hasText: 'Harbor Night' }) }));
  await page.waitForSelector('#gig-detail-modal.on #gd-date'); await editorReady(page);
  await page.fill('#gd-date', ymd(sun));
  await page.click('#r366-gig-save');
  await page.waitForSelector('#oot-edit-review .er-save');
  await page.click('#oot-edit-review .er-save');
  await waitForToast(page, (t) => t.text.startsWith('Saved'));

  await dp.reload(); await J.homeShows(dp, 'Fictional Fridays');
  // The change itself and her calendar file: two notices fold into one NEEDS YOU row (HOME-CROWDED).
  await dp.waitForSelector('#oot-home-needs', { timeout: 15000 });
  await shot(dp, 'pcfull-dana-home');
  await dp.click('#oot-home-needs');
  const row = dp.locator('#oot-needs-sheet .nd-item', { hasText: 'Your calendar file' });
  assert.match((await row.innerText()).replace(/\s+/g, ' '), /Your calendar file Harbor Night: .* → /i);
  await row.click();
  await dp.waitForSelector('#oot-calfix .cf-item');
  assert.equal(await dp.locator('#oot-calfix .cf-item').count(), 1, 'only the gig that moved');
  await shot(dp, 'pcfull-dana-calfix');
  const up = await download(dp, () => dp.locator('#oot-calfix .cf-item', { hasText: 'Harbor Night' }).locator('.cf-update').click());
  assert.equal(ICS.parse(up.text)[0].DTSTART.slice(0, 8), compact(sun));
  for (const s of [rich, dana]) await s.ctx.close();
});
