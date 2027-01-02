// Browser story CX1 (Rich, Dec 9): a venue calls to cancel. The bandleader opens the app, taps Home's next-gig pill and
// cancels from the gig page's ⋮; the bandmate's own phone shows it on Home, in the notice and on the Calendar. Then the
// same for the next rehearsal (added by hand). A musician never sees a cancel option.
// Two phones (390 × 844), local emulators, a fictional band. Everything is made through the screens: both accounts, the
// band, the invitation, the gig, the rehearsal, both cancellations, the bandmate's Got it.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; the band-start approval is off (composeBrowserRules default);
//   - months change with a mouse drag on the calendar (journeys.toMonth), standing in for a finger;
//   - page.evaluate reads computed colours and hides the last toast before a screenshot; nothing in the app is called;
//   - phone alerts aren't set up in the test build, so the push itself isn't sent here (the in-app notice is; the
//     push payload is covered by staging/push-worker's tests);
//   - light mode is switched through Home ⋮ → Display mode, as a person would.
// Screenshots go to OOT_EVENT_CANCEL_SHOTS when set (else a temporary folder).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, listDocs, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_EVENT_CANCEL_SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), 'oot-eventcancel-'));
const BAND = 'Night Ferry';
const flat = (s) => String(s || '').replace(/\s+/g, ' ').trim();

function dayFromToday(n) {
  const t = new Date(), d = new Date(t.getFullYear(), t.getMonth(), t.getDate() + n);
  return { months: (d.getFullYear() - t.getFullYear()) * 12 + d.getMonth() - t.getMonth(), day: d.getDate(), date: d };
}
const short = (d) => d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
async function bandId(name) {
  let id = null;
  await testEnv.withSecurityRulesDisabled(async (ctx) => { const qs = await ctx.firestore().collection('bands').where('name', '==', name).get(); id = qs.docs[0] && qs.docs[0].id; });
  return id;
}
async function shot(page, name) {
  await page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(OUT, name + '.png') });
  await page.evaluate(() => { const t = document.getElementById('app-toast'); if (t) t.style.display = ''; });
}
async function setLight(page, on) {
  if (await page.evaluate(() => document.body.classList.contains('light')) === on) return;
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await page.locator('button:visible', { hasText: 'Display mode' }).click();
  await page.click('#mode-btn');
  await page.waitForFunction((v) => document.body.classList.contains('light') === v, on);
  await page.locator('#display-mode-modal.on [onclick*="clM"]').first().click().catch(() => page.keyboard.press('Escape'));
}
const pill = (page, type) => page.evaluate((t) => { const b = document.querySelector('#oot-twin .oot-pill-' + t); return b ? { state: b.getAttribute('data-state'), text: b.innerText.replace(/\s+/g, ' ').trim() } : null; }, type);
async function openDay(page, D) {
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, D.months);
  return page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + D.day + '$') }) }).first();
}
const bell = (page) => page.evaluate(() => { const b = document.querySelector('#oot-band-bar .bb-bell b'); return b ? Number(b.textContent) : 0; });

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

test('CX1 the leader cancels the next gig from Home\'s pill and the next rehearsal from its details; the bandmate\'s Home, notice and Calendar show both canceled; a musician has no cancel option', { timeout: 600000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rory = await J.phone('CX1-rory', [], null, PHONE);
  const lp = rory.page; lp.on('dialog', (d) => d.dismiss().catch(() => {}));
  await J.startBand(rory, 'Rory Lane', 'rory@ferry.example.test', BAND);
  const sam = await J.phone('CX1-sam', [], null, PHONE);
  const sp = sam.page;
  await J.join(sam, await J.inviteLink(lp), 'Sam Okafor', 'sam@ferry.example.test', BAND);
  const G = dayFromToday(2), R = dayFromToday(4);
  await J.addGig(lp, { months: G.months, day: G.day, name: 'Harbor Lights Night', venue: 'Pier Street Hall', street: '1200 Ocean Ave.', city: 'Seaside Bay', loadin: '5:30 PM', settime: '8:00 PM' });
  await J.addRehearsal(lp, { months: R.months, day: R.day, title: 'Rehearsal', loc: 'Dana\'s garage', start: '7:00 PM', end: '9:00 PM' });
  const B = await bandId(BAND);

  // ── Calendar header: Gold Leaf badges with the shared event-type icons, and the key drawing in the bottom right corner (CAL-KEY-CORNER, Jan 2) ──
  await J.openTab(lp, 'cal', '#sc-cal .dc');
  await lp.waitForSelector('#cal-next-gig-widget:visible');
  assert.equal(await lp.locator('#cal-next-gig-widget .cnx-ico svg[data-evt="gig"]').count(), 1, 'the ticket for Next gig');
  assert.equal(await lp.locator('#cal-next-rehearsal .cnx-ico svg[data-evt="rehearsal"]').count(), 1, 'the microphone for Next rehearsal');
  assert.equal(flat(await lp.innerText('#calendar-hero-menu-btn')), '', 'no word chip on the key');
  assert.ok(await lp.isVisible('#calendar-hero-menu-btn .calendar-key-img'), 'the key drawing shows');
  const keySide = await lp.evaluate(() => { const h = document.getElementById('calendar-hero').getBoundingClientRect(), k = document.getElementById('calendar-hero-menu-btn').getBoundingClientRect(); return (k.left + k.width / 2) - (h.left + h.width / 2); });
  assert.ok(keySide > 0, 'the key sits on the right half of the header');
  // Tapping the key opens the standard sheet (MENU-CONSISTENCY, Dec 11; it was a dropdown under the key): gold title
  // "Calendar key" and a round × in the sheet's header, fully on screen; × closes it.
  await lp.click('#calendar-hero-menu-btn');
  await lp.waitForSelector('#cal-key-backdrop.oot-action-backdrop > #cal-key-sheet.oot-action-sheet #cal-legend-panel.cal-legend-open');
  assert.equal((await lp.innerText('#cal-key-sheet .songs-sheet-title')).trim(), 'Calendar key');
  const pr = await lp.evaluate(() => { const r = document.getElementById('cal-key-sheet').getBoundingClientRect(); return { l: r.left, r: r.right, w: innerWidth }; });
  assert.ok(pr.l >= 0 && pr.r <= pr.w, 'the key sheet is inside the screen: ' + JSON.stringify(pr));
  await shot(lp, 'cx1-calendar-key-open');
  await lp.click('#cal-key-sheet .songs-sheet-x');
  await lp.waitForSelector('#cal-key-backdrop', { state: 'detached' });
  assert.equal(await lp.locator('#cal-legend-panel.cal-legend-open').count(), 0, '× closes it');
  const badge = await lp.evaluate(() => { const cs = getComputedStyle(document.getElementById('cal-next-gig-widget')); return { border: cs.borderTopColor, before: getComputedStyle(document.getElementById('cal-next-gig-widget'), '::before').display }; });
  assert.deepEqual(badge, { border: 'rgb(245, 197, 24)', before: 'none' }, 'gold edge, no old pastel microphone');
  await shot(lp, 'cx1-calendar-header-dark');

  // ── The musician: the gig page and the rehearsal have no cancel (or edit) option ──
  await J.openTab(sp, 'home', '#oot-twin .oot-pill-gig[data-state="one"]');
  await sp.click('#oot-twin .oot-pill-gig');
  await sp.waitForSelector('#oot-show .sv-title');
  assert.equal(await sp.locator('#oot-show .sv-kebab, #oot-show .oot-edit-inline').count(), 0, 'a musician\'s gig page: no ⋮, no Edit');
  assert.equal(flat(await sp.innerText('#oot-show .sv-status')), 'On');
  await sp.click('#oot-show .sv-close');
  await J.openTab(sp, 'home', '#oot-twin .oot-pill-reh[data-state="one"]');
  await sp.click('#oot-twin .oot-pill-reh');
  await sp.waitForSelector('#gig-detail-modal.on #gd-body .r366-gig-title');
  await sp.click('#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab');
  assert.deepEqual(await sp.$$eval('#detail-action-sheet .songs-sheet-btn-label', (els) => els.map((e) => e.textContent.trim())), ['Download calendar file'], 'a musician\'s Rehearsal Details ⋮: only the calendar file');
  await sp.click('#detail-action-sheet .songs-sheet-x');
  assert.equal(flat(await sp.innerText('#gd-body .rc-empty')), 'No focus, songs or notes yet', 'the empty view in one line, no Add for a musician');
  await J.closeOverlays(sp);
  const sDay = await openDay(sp, R); await sDay.click();
  await sp.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
  await sp.click('#cal-drawer .cal-ev-kebab');
  assert.deepEqual(await sp.$$eval('.cal-ev-menu .cal-ev-item .songs-sheet-btn-label', (els) => els.map((e) => e.innerText.trim())), ['Share rehearsal'], 'the day ⋮: Share only');
  await sp.click('#cal-ev-sheet .songs-sheet-x');

  // ── The leader: Home → next-gig pill → the gig page ──
  await J.openTab(lp, 'home', '#oot-twin .oot-pill-gig[data-state="one"]');
  await lp.click('#oot-twin .oot-pill-gig');
  await lp.waitForSelector('#oot-show .sv-title');
  assert.equal(await lp.locator('#oot-show .oot-edit-inline').count(), 0, 'no full-width gold Edit button');
  assert.equal(await lp.locator('#oot-show .sv-sync').count(), 0, 'online and up to date: no sync box');
  assert.equal(await lp.locator('#oot-show .sv-on').count(), 0);
  assert.equal(flat(await lp.innerText('#oot-show .sv-date')), short(G.date) + ' On', 'the status is a chip by the date');
  await shot(lp, 'cx1-gig-page-dark');
  await lp.click('#oot-show .sv-kebab');
  assert.deepEqual(await lp.$$eval('.cal-ev-menu .cal-ev-item', (els) => els.map((e) => e.querySelector('.songs-sheet-btn-label').textContent.trim())), ['Edit gig', 'Send a gig change…', 'Cancel gig…', 'Share gig']);   // the standard ⋮ sheet (POP-MENUS-NAVY)
  await shot(lp, 'cx1-gig-page-menu-dark');
  await lp.click('.cal-ev-menu .sv-m-cancel');
  await lp.waitForSelector('#oot-gc .gc-save');
  // The sheet opens above the gig page.
  assert.equal(await lp.evaluate(() => { const b = document.querySelector('#oot-gc .gc-save').getBoundingClientRect(); return !!document.elementFromPoint(b.left + 10, b.top + 10).closest('#oot-gc'); }), true, 'Cancel gig is on top of the gig page');
  // Who needs to know (js/oot-pickers.js): Sam, ticked, with Select all / none.
  assert.match(flat(await lp.innerText('#oot-gc .gc-who-box')), /^who needs to know 1 bandmate Select all Select none Sam Okafor$/i);
  assert.equal(await lp.isChecked('#oot-gc .gc-r'), true);
  assert.doesNotMatch(await lp.innerText('#oot-gc'), /no set lineup/);
  await lp.fill('#oot-gc .gc-note', 'Venue closed for repairs');
  assert.equal(await lp.innerText('#oot-gc .gc-save'), 'Cancel gig and notify 1');
  assert.equal(await lp.evaluate(() => getComputedStyle(document.querySelector('#oot-gc .gc-save')).backgroundColor), 'rgb(200, 32, 47)', 'the confirm button is red');
  assert.match(flat(await lp.innerText('#oot-gc .gc-preview')), /Harbor Lights Night is canceled “Venue closed for repairs” Goes to 1: Sam Okafor/);
  await shot(lp, 'cx1-cancel-gig-sheet-dark');
  await lp.click('#oot-gc .gc-save');
  await waitForToast(lp, (t) => /^Gig canceled — notice sent to 1/.test(t.text), 15000);
  // Still on the gig page, now canceled: the chip says so, the reason shows, the ⋮ only edits and shares.
  await lp.waitForFunction(() => /Canceled/.test((document.querySelector('#oot-show .sv-status') || {}).textContent || ''), null, { timeout: 10000 });
  assert.match(await lp.innerText('#oot-show .sv-cxnote'), /Venue closed for repairs/);
  await lp.click('#oot-show .sv-kebab');
  assert.deepEqual(await lp.$$eval('.cal-ev-menu .cal-ev-item', (els) => els.map((e) => e.querySelector('.songs-sheet-btn-label').textContent.trim())), ['Edit gig', 'Share gig']);
  await lp.click('.cal-ev-menu .songs-sheet-x');   // the sheet's × closes it (its backdrop covers the dots)
  await shot(lp, 'cx1-gig-page-canceled-dark');
  const gigId = Object.keys(await listDocs(testEnv, `bands/${B}/gigChanges`)).length && Object.values(await listDocs(testEnv, `bands/${B}/gigChanges`))[0].gigId;
  assert.equal((await listDocs(testEnv, `bands/${B}/events`))[gigId].canceled, true, 'kept on the calendar, marked canceled');
  await lp.click('#oot-show .sv-close');
  // The leader's Home: never "No gig yet" right after a cancel.
  await lp.waitForFunction(() => (document.querySelector('#oot-twin .oot-pill-gig') || {}).getAttribute && document.querySelector('#oot-twin .oot-pill-gig').getAttribute('data-state') === 'canceled', null, { timeout: 10000 });
  const when = short(G.date);   // two days out: the pill's date (Tonight / Tomorrow only for the next two days)
  assert.equal((await pill(lp, 'gig')).text, 'CANCELED Harbor Lights Night ' + when);
  await shot(lp, 'cx1-leader-home-after-cancel-dark');

  // ── Sam's phone: the notice, Home's pill and the Calendar ──
  await J.openTab(sp, 'home', '#oot-home-notices');
  assert.equal(flat(await sp.innerText('#oot-home-notices')), 'NEEDS MY ATTENTION 1 Harbor Lights Night is canceled ' + short(G.date) + ' · Venue closed for repairs');
  await sp.waitForFunction(() => document.querySelector('#oot-twin .oot-pill-gig').getAttribute('data-state') === 'canceled', null, { timeout: 10000 });
  assert.equal((await pill(sp, 'gig')).text, 'CANCELED Harbor Lights Night ' + when);
  await shot(sp, 'cx1-sam-home-after-gig-cancel-dark');
  const sg = await openDay(sp, G);
  assert.deepEqual(await sg.evaluate((d) => ({ gig: d.classList.contains('has-gig'), cx: d.classList.contains('has-canceled'), mark: !!d.querySelector('.cal-marker.cal-marker-cx'), title: d.querySelector('.cal-marker').getAttribute('title') })), { gig: false, cx: true, mark: true, title: 'Gig (canceled)' }, 'Month: a muted, struck marker, not a live gig day');
  await shot(sp, 'cx1-sam-month-gig-canceled-dark');
  await sp.click('#cal-viewseg button[data-v="agenda"]');
  await sp.waitForSelector('#cal-agenda .ag-row');
  const row = sp.locator('#cal-agenda .ag-row', { hasText: 'Harbor Lights Night' });
  assert.equal(await row.getAttribute('data-canceled'), '1');
  assert.equal(await sp.locator('#cal-agenda .ag-day', { has: sp.locator('.ag-row', { hasText: 'Harbor Lights Night' }) }).getAttribute('data-canceled'), '1', 'the day header is muted too');
  await shot(sp, 'cx1-sam-agenda-gig-canceled-dark');
  await sp.click('#cal-viewseg button[data-v="month"]');
  // Sam opens the notice: the gig, its reason, Got it.
  await J.openTab(sp, 'home', '#oot-home-notices');
  await sp.click('#oot-home-notices');
  await sp.waitForSelector('#oot-notice-sheet .ns-item');
  assert.match(flat(await sp.innerText('#oot-notice-sheet .ns-item')), /^Night Ferry Harbor Lights Night is canceled \w{3}, \w{3} \d+ · Venue closed for repairs From Rory Lane Open the gig in Night Ferry$/, 'NOTICE-OPENED-WORDS: no "not opened yet" on the viewer\'s own notice');
  await sp.click('#oot-notice-sheet .ns-open');
  await sp.waitForSelector('#gig-detail-modal.on #oot-gc-box .gc-ack', { timeout: 20000 });
  await sp.click('#oot-gc-box .gc-ack');
  await sp.waitForSelector('#oot-gc-box .gc-acked');
  assert.equal(await bell(sp), 0);

  // ── The rehearsal (added by hand): the leader's Rehearsal Details, then Cancel rehearsal ──
  await J.openTab(lp, 'home', '#oot-twin .oot-pill-reh[data-state="one"]');
  await lp.click('#oot-twin .oot-pill-reh');
  await lp.waitForSelector('#gig-detail-modal.on #gd-body .r366-gig-title');
  const labels = await lp.$$eval('#gd-body .r366-gig-label', (els) => els.map((e) => e.textContent.trim()));
  assert.ok(!labels.includes('Date') && !labels.includes('Notes') && !labels.includes('Songs'), 'the date once (in the header line), no "Not set" cards: ' + labels);
  assert.equal(flat(await lp.innerText('#gd-body .rc-empty')), 'No focus, songs or notes yet · Add');
  await shot(lp, 'cx1-rehearsal-details-dark');
  await lp.click('#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab');
  await lp.locator('#detail-action-sheet .songs-sheet-btn', { hasText: 'Cancel rehearsal' }).click();
  await lp.waitForSelector('#oot-rc .rc-save');
  assert.match(flat(await lp.innerText('#oot-rc .rc-who-box')), /^who needs to know 1 bandmate Select all Select none Sam Okafor$/i);
  await lp.fill('#oot-rc .rc-note', 'Drummer is sick');
  assert.equal(await lp.innerText('#oot-rc .rc-save'), 'Cancel rehearsal and notify 1');
  assert.equal(await lp.evaluate(() => getComputedStyle(document.querySelector('#oot-rc .rc-save')).backgroundColor), 'rgb(200, 32, 47)');
  await shot(lp, 'cx1-cancel-rehearsal-sheet-dark');
  await lp.click('#oot-rc .rc-save');
  await waitForToast(lp, (t) => /^Rehearsal canceled — notice sent to 1/.test(t.text), 15000);
  const evs = await listDocs(testEnv, `bands/${B}/events`);
  const reh = Object.entries(evs).find(([, e]) => e.type === 'rehearsal');
  assert.equal(reh[1].canceled, true, 'the rehearsal stays on the calendar, marked canceled');
  const notices = Object.values(await listDocs(testEnv, `bands/${B}/gigNotices`)).filter((n) => n.eventType === 'rehearsal');
  assert.deepEqual(notices.map((n) => [n.title, n.note, n.kind]), [['Rehearsal is canceled', 'Drummer is sick', 'cancel']], 'one notice, to Sam');
  await J.closeOverlays(lp);
  await lp.waitForFunction(() => document.querySelector('#oot-twin .oot-pill-reh').getAttribute('data-state') === 'canceled', null, { timeout: 10000 });

  // Sam: Home, the notice, the Calendar, Got it on the rehearsal.
  await J.openTab(sp, 'home', '#oot-home-notices');
  assert.equal(flat(await sp.innerText('#oot-home-notices')), 'NEEDS MY ATTENTION 1 Rehearsal is canceled ' + short(R.date) + ' · Drummer is sick');
  await sp.waitForFunction(() => document.querySelector('#oot-twin .oot-pill-reh').getAttribute('data-state') === 'canceled', null, { timeout: 10000 });
  assert.match((await pill(sp, 'reh')).text, /^CANCELED Rehearsal /);
  await shot(sp, 'cx1-sam-home-after-both-dark');
  const sr = await openDay(sp, R);
  assert.deepEqual(await sr.evaluate((d) => ({ reh: d.classList.contains('has-rehearsal'), mark: !!d.querySelector('.cal-marker.cal-marker-cx') })), { reh: false, mark: true });
  await J.openTab(sp, 'home', '#oot-home-notices');
  await sp.click('#oot-home-notices');
  await sp.waitForSelector('#oot-notice-sheet .ns-open');
  assert.equal(await sp.innerText('#oot-notice-sheet .ns-open'), 'Open the rehearsal in Night Ferry');
  await sp.click('#oot-notice-sheet .ns-open');
  await sp.waitForSelector('#gig-detail-modal.on #oot-rc-box .rc-ack', { timeout: 20000 });
  assert.match(flat(await sp.innerText('#oot-rc-box')), /^Canceled by Rory Lane · Drummer is sick REHEARSAL CANCELED · FROM RORY LANE “Drummer is sick” Got it$/);
  await shot(sp, 'cx1-sam-rehearsal-canceled-dark');
  await sp.click('#oot-rc-box .rc-ack');
  await sp.waitForSelector('#oot-rc-box .gc-acked', { timeout: 10000 });
  assert.equal(await bell(sp), 0);
  await J.closeOverlays(sp);

  // ── Light mode: the same screens ──
  await setLight(lp, true); await setLight(sp, true);
  await J.openTab(lp, 'home', '#oot-twin .oot-pill-gig');
  await shot(lp, 'cx1-leader-home-after-cancel-light');
  await lp.click('#oot-twin .oot-pill-gig');
  await lp.waitForSelector('#oot-show .sv-title');
  await shot(lp, 'cx1-gig-page-canceled-light');
  await lp.click('#oot-show .sv-close');
  await J.openTab(lp, 'cal', '#sc-cal .dc');
  await shot(lp, 'cx1-calendar-header-light');
  await openDay(sp, G);
  await shot(sp, 'cx1-sam-month-gig-canceled-light');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient|ERR_ABORTED/i.test(e)), [], 'no page errors');
  for (const s of [rory, sam]) await s.ctx.close();
});
