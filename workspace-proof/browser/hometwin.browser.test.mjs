// Browser tests: Home's twin pills (approved Option A) through a realistic busy week.
// Rich (owner) books three rehearsals and four gigs for "OOT Staging Band" (fictional events; the OOT logo and
// catchphrase through the designated-band setting, a six-person photo). Dana's phone (Galaxy width with Chrome's
// address bar, 412 × 770) is checked before, between and after one busy day, and with larger text.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; phones are emulated with Playwright;
//   - the designated band id is injected with an init script (as staging/oot-band.json does on a deploy);
//   - Dana's clock is Playwright's clock (a fresh page per moment of the day);
//   - "larger text" is Chrome for Android's page zoom at 130%, emulated as Dana's phone with a 317 × 592 CSS-px viewport;
//   - the phone's Back button is Playwright's page.goBack().
//
// Screenshots: OOT_WRITE_TWIN_SAMPLES=1 writes them to docs/audit/2026-11-29-app-audit/samples/hometwin/.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, editFromCard, agendaFilter } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const FIX = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'media');
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const BIG = { viewport: { width: 317, height: 592 }, deviceScaleFactor: 3.41, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_WRITE_TWIN_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'hometwin') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-twin-'));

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
const shot = async (page, name) => { await hideToast(page); await page.waitForTimeout(400); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
const phoneBack = async (page) => { await page.goBack({ waitUntil: 'commit' }).catch(() => {}); await page.waitForTimeout(700); };
const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const monthsFrom = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
const pretty = (d) => d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const plus = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
async function openDay(page, d) {
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, monthsFrom(d));
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + d.getDate() + '$') }) }).first().click();
  await page.waitForTimeout(500);
}
async function brand(page) {
  await J.openTab(page, 'home', '#oot-home-logo');
  await page.click('#oot-home-logo .oot-logo-add');
  await page.waitForSelector('#oot-media .med-band-id code', { state: 'attached' });
  await page.click('#oot-media .med-support > summary');   // BAND-ID-SUPPORT: Rich opens Support details to read it
  const id = await page.innerText('#oot-media .med-band-id code');
  await page.click('#oot-media .med-close');
  await page.addInitScript((x) => { window.OOT_R968_BAND_IDS = [x]; }, id);
  await page.reload(); await page.waitForSelector('#oot-home-logo');
  await page.click('#oot-home-logo .oot-logo-add');
  await page.click('#oot-media .med-oot-original');
  await page.waitForFunction(() => document.querySelector('#oot-media .med-new-only') && getComputedStyle(document.querySelector('#oot-media .med-new-only')).display !== 'none');
  await page.click('#oot-media .med-save');
  await waitForToast(page, (t) => t.text === 'Band logo saved');
  await page.click('#oot-home-photo .oot-home-photo-add');
  await page.setInputFiles('#oot-media .med-file-any', path.join(FIX, 'group-six-landscape.jpg'));
  await page.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await page.click('#oot-media .med-fit[data-v="fit"]');
  await page.click('#oot-media .med-save');
  await page.waitForSelector('#oot-home-photo img.oot-home-photo-img', { timeout: 20000 });
  return id;
}
/** Dana's Home at a given moment: a fresh page on her phone with the clock set there. */
async function danaAt(dana, when, bandId, ctxPage) {
  const p = ctxPage || await dana.ctx.newPage();
  await p.addInitScript((x) => { window.OOT_R968_BAND_IDS = [x]; }, bandId);
  await p.clock.install({ time: when });
  await p.goto(J.appUrl()); await J.homeShows(p, 'OOT Staging Band');
  await p.waitForSelector('#oot-twin .oot-pill-gig');
  await p.waitForTimeout(1200);
  return p;
}
/** What Home shows: each pill's lines, and the layout boxes that must stay visible. */
const home = (page) => page.evaluate(() => {
  const pill = (sel) => { const b = document.querySelector(sel); if (!b) return null; const x = b.querySelector('.op-x'); return { state: b.getAttribute('data-state'), k: b.querySelector('.op-k').innerText, m: b.querySelector('.op-m').innerText, s: b.querySelector('.op-s').innerText, x: x ? x.innerText : '', box: (() => { const r = b.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; })(), clipped: Array.from(b.querySelectorAll('span')).filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.className + ':' + x.innerText).join(' | ') || false }; };
  const box = (id) => { const e = document.getElementById(id); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom), Math.round(r.height)]; };
  return { reh: pill('#oot-twin .oot-pill-reh'), gig: pill('#oot-twin .oot-pill-gig'), rows: new Set(Array.from(document.querySelectorAll('#oot-twin .oot-pill')).map((b) => Math.round(b.getBoundingClientRect().top))).size,
    logo: box('oot-home-logo'), tagline: box('oot-home-tagline'), twin: box('oot-twin'), photo: box('oot-home-photo'),
    oldCard: getComputedStyle(document.getElementById('next-gig-countdown')).display, homeRows: document.querySelectorAll('#oot-twin .oot-pill').length };
});

test('HW1 a busy week on Home: one blue rehearsal pill and one gold gig pill; same-day groups show a count and open that day’s list; the right event opens from every tap; Back retraces; a cancellation and a date change move gigs in and out of a group; before, between and after the day', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('HW1-rich', [], null, CTX);
  const dana = await J.phone('HW1-dana', [], null, CTX);
  await J.startBand(rich, 'Rich', 'rich@example.test', 'OOT Staging Band');
  const bandId = await brand(rich.page);
  await J.join(dana, await J.inviteLink(rich.page), 'Dana', 'dana@example.test', 'OOT Staging Band');
  const page = rich.page;
  // The busy day D is at least three days out. Rehearsals: D 3–5 PM (before the gigs), D+2, D+4. Gigs: D (two, overlapping
  // the rehearsal's end), D+1 (Brunch Set), D+3. Ten bookings in all would still be two pills.
  const D = plus(new Date(new Date().setHours(12, 0, 0, 0)), 3);
  await J.addRehearsal(page, { months: monthsFrom(D), day: D.getDate(), title: 'Sectional', loc: 'Garage', start: '3:00 PM', end: '5:00 PM' });
  await J.addRehearsal(page, { months: monthsFrom(plus(D, 2)), day: plus(D, 2).getDate(), title: 'Run-through', loc: 'Garage', start: '7:00 PM', end: '9:00 PM' });
  await J.addRehearsal(page, { months: monthsFrom(plus(D, 4)), day: plus(D, 4).getDate(), title: 'Harmony Night', loc: 'Studio B', start: '6:00 PM', end: '8:00 PM' });
  await J.addGig(page, { months: monthsFrom(D), day: D.getDate(), name: 'Harbor Night', venue: 'Harbor Lights Supper Club', loadin: '4:30 PM', sc: '6:00 PM', settime: '7:30 PM' });
  await J.addGig(page, { months: monthsFrom(D), day: D.getDate(), name: 'Late Set', venue: 'Fictional Lounge', loadin: '9:00 PM', settime: '10:30 PM' });
  await J.addGig(page, { months: monthsFrom(plus(D, 1)), day: plus(D, 1).getDate(), name: 'Brunch Set', venue: 'Fictional Diner', loadin: '10:00 AM', settime: '11:30 AM' });
  await J.addGig(page, { months: monthsFrom(plus(D, 3)), day: plus(D, 3).getDate(), name: 'Winter Fair', venue: 'Town Square', settime: '2:00 PM' });

  // 1. The evening before D.
  const eve = new Date(plus(D, -1)); eve.setHours(20, 0, 0, 0);
  let d1 = await danaAt(dana, eve, bandId);
  let H = await home(d1);
  assert.deepEqual([H.reh.state, H.reh.k, H.reh.m, H.reh.s], ['one', 'NEXT REHEARSAL', 'Sectional', 'Tomorrow · 3:00 PM']);
  assert.deepEqual([H.gig.state, H.gig.k, H.gig.m, H.gig.s], ['many', 'GIGS · TOMORROW', '2 gigs tomorrow', 'Next load-in · 4:30 PM']);
  assert.equal(H.homeRows, 2, 'seven bookings, still two pills'); assert.equal(H.rows, 1, 'one row');
  assert.equal(H.oldCard, 'none');
  assert.ok(H.logo[2] > 60 && H.tagline && H.photo[2] > 150, 'logo, catchphrase and photo stay visible: ' + JSON.stringify(H));
  assert.ok(H.tagline[1] <= H.twin[0] + 2 && H.twin[1] <= H.photo[0] + 2, 'under the logo and catchphrase, above the photo');
  assert.deepEqual(H.reh.clipped || H.gig.clipped, false);
  await shot(d1, 'hw1-1-evening-before');
  // The rehearsal pill opens that rehearsal.
  await d1.click('#oot-twin .oot-pill-reh');
  await d1.waitForSelector('#gig-detail-modal.on .r382-rh-hero');
  assert.match(await d1.innerText('#gig-detail-modal .r366-gig-title'), /^Sectional$/);
  await phoneBack(d1);
  assert.equal(await d1.locator('#gig-detail-modal.on').count(), 0, 'Back: Home');
  // The gig pill opens tomorrow's two gigs under one date circle; the second one is one tap away and opens itself.
  await d1.click('#oot-twin .oot-pill-gig');
  await d1.waitForSelector('#oot-daylist .dl-row');
  const rows = async (p) => (await p.$$eval('#oot-daylist .dl-row', (r) => r.map((x) => x.innerText.replace(/\s+/g, ' ').trim())));
  assert.deepEqual(await rows(d1), ['Load-in 4:30 PM Harbor Night Harbor Lights Supper Club ›', 'Load-in 9:00 PM Late Set Fictional Lounge ›']);
  assert.match(await d1.innerText('#oot-daylist .dl-circle'), new RegExp(D.toLocaleDateString('en-US', { month: 'short' }).toUpperCase() + '\\s+' + D.getDate()));
  await shot(d1, 'hw1-2-two-gigs-list');
  await d1.locator('#oot-daylist .dl-row', { hasText: 'Late Set' }).click();
  await d1.waitForSelector('#oot-show .sv-title');
  assert.equal(await d1.innerText('#oot-show .sv-title'), 'Late Set');
  assert.match(await d1.innerText('#oot-show .sv-count'), /^Load-in in (\d+ days? )?\d+ hrs? \d+ min$/, 'the live countdown, kept in the expanded view');
  await phoneBack(d1);
  assert.ok(await d1.isVisible('#oot-daylist .dl-row'), 'Back: the day list');
  await d1.locator('#oot-daylist .dl-row', { hasText: 'Harbor Night' }).click();
  await d1.waitForSelector('#oot-show .sv-title');
  assert.equal(await d1.innerText('#oot-show .sv-title'), 'Harbor Night');
  await phoneBack(d1); await phoneBack(d1);
  assert.equal(await d1.locator('#oot-daylist').count(), 0, 'Back again: Home');
  await d1.close();

  // 2. The venue cancels Late Set; Brunch Set moves from D+1 into D (into the group).
  await openDay(page, D);
  await page.locator('#cal-drawer .cal-event-detail-card', { has: page.locator('.cal-event-title', { hasText: 'Late Set' }) }).locator('.cal-ev-kebab').click();
  await page.click('.cal-ev-menu .cal-ev-cancelgig');
  await page.click('#oot-gc .gc-save');
  await waitForToast(page, (t) => /^Gig canceled/.test(t.text));
  await openDay(page, plus(D, 1));
  await editFromCard(page);
  await page.waitForSelector('#gig-detail-modal.on #gd-date');
  await page.fill('#gd-date', ymd(D));
  await page.click('#r366-gig-save');
  await page.click('#oot-edit-review .er-save');
  await waitForToast(page, (t) => /^Saved — 1 bandmate told/.test(t.text));

  // 3. D, 9 AM: before anything. Both pills say today; the gig pill counts the day, one canceled, next arrival 10:00 AM.
  const morning = new Date(D); morning.setHours(9, 0, 0, 0);
  d1 = await danaAt(dana, morning, bandId);
  H = await home(d1);
  assert.deepEqual([H.reh.k, H.reh.m, H.reh.s], ['REHEARSAL TODAY', 'Sectional', '3:00 PM–5:00 PM']);
  assert.deepEqual([H.gig.k, H.gig.m, H.gig.s, H.gig.x], ['GIGS · TONIGHT', '3 gigs today', 'Next load-in · 10:00 AM', '1 canceled']);
  assert.equal(H.reh.clipped || H.gig.clipped, false, 'nothing cut off: ' + (H.reh.clipped || H.gig.clipped));
  await shot(d1, 'hw1-3-day-morning');
  await d1.click('#oot-twin .oot-pill-gig');
  assert.deepEqual(await rows(d1), ['Load-in 10:00 AM Brunch Set Fictional Diner ›', 'Load-in 4:30 PM Harbor Night Harbor Lights Supper Club ›', 'Load-in 9:00 PM Late Set CANCELED Fictional Lounge ›'], 'Canceled beside that gig only');
  await shot(d1, 'hw1-4-day-list-canceled');
  await d1.locator('#oot-daylist .dl-row', { hasText: 'Late Set' }).click();
  await d1.waitForSelector('#oot-show .gc-canceled');
  await phoneBack(d1);
  await d1.locator('#oot-daylist .dl-row', { hasText: 'Brunch Set' }).click();
  await d1.waitForSelector('#oot-show .sv-title');
  assert.equal(await d1.innerText('#oot-show .sv-title'), 'Brunch Set');
  await phoneBack(d1); await phoneBack(d1);
  await d1.close();

  // 4. D, 6 PM: between. The rehearsal ended at 5 → the blue pill moves on to Run-through; the gigs stay today.
  const evening = new Date(D); evening.setHours(18, 0, 0, 0);
  d1 = await danaAt(dana, evening, bandId);
  H = await home(d1);
  assert.deepEqual([H.reh.k, H.reh.m, H.reh.s], ['NEXT REHEARSAL', 'Run-through', pretty(plus(D, 2)) + ' · 7:00 PM']);
  assert.deepEqual([H.gig.m, H.gig.x], ['3 gigs today', '1 canceled']);
  await shot(d1, 'hw1-5-day-between');
  await d1.close();

  // 5. Brunch Set moves back out to D+1: D is Harbor Night plus the canceled Late Set — Harbor Night stays prominent.
  await openDay(page, D);
  await editFromCard(page, page.locator('#cal-drawer .cal-event-detail-card', { has: page.locator('.cal-event-title', { hasText: 'Brunch Set' }) }));
  await page.waitForSelector('#gig-detail-modal.on #gd-date');
  await page.fill('#gd-date', ymd(plus(D, 1)));
  await page.click('#r366-gig-save');
  await page.click('#oot-edit-review .er-quiet');
  await waitForToast(page, (t) => /^Moved to /.test(t.text));
  const late = new Date(D); late.setHours(23, 30, 0, 0);
  d1 = await danaAt(dana, late, bandId);
  H = await home(d1);
  assert.deepEqual([H.gig.k, H.gig.m, H.gig.s, H.gig.x], ['TONIGHT', 'Harbor Night', 'Load-in 4:30 PM', '1 canceled · see the day'], 'after the day’s events: still reachable until midnight; the active gig stays prominent');
  assert.equal(H.reh.clipped || H.gig.clipped, false, 'nothing cut off: ' + (H.reh.clipped || H.gig.clipped));
  await d1.click('#oot-twin .oot-pill-gig');
  assert.deepEqual(await rows(d1), ['Load-in 4:30 PM Harbor Night Harbor Lights Supper Club ›', 'Load-in 9:00 PM Late Set CANCELED Fictional Lounge ›']);
  await phoneBack(d1);
  await shot(d1, 'hw1-6-day-after');
  await d1.close();
  // The next morning: Brunch Set (D+1) is the next gig, and opens directly.
  const next = new Date(plus(D, 1)); next.setHours(8, 0, 0, 0);
  d1 = await danaAt(dana, next, bandId);
  H = await home(d1);
  assert.deepEqual([H.gig.state, H.gig.k, H.gig.m, H.gig.s], ['one', 'TONIGHT', 'Brunch Set', 'Load-in 10:00 AM']);
  await d1.click('#oot-twin .oot-pill-gig');
  await d1.waitForSelector('#oot-show .sv-title');
  assert.equal(await d1.innerText('#oot-show .sv-title'), 'Brunch Set');
  await d1.close();

  // 6. Larger text (Chrome's page zoom 130%): the pills become two readable rows; logo, catchphrase and photo still show.
  const bpage = await dana.ctx.newPage();
  await bpage.setViewportSize(BIG.viewport);
  await danaAt(dana, eve, bandId, bpage);
  H = await home(bpage);
  assert.equal(H.rows, 2, 'two rows at larger text');
  assert.equal(H.reh.clipped || H.gig.clipped, false);
  assert.ok(H.logo[2] > 40 && H.photo[2] > 100, 'logo and photo still visible: ' + JSON.stringify(H));
  await shot(bpage, 'hw1-7-larger-text');
  await bpage.close();
  // 7. The same week on Calendar → Agenda (prototype, behind &agenda=1): one date circle per day, the day's events in time order.
  await page.goto(J.appUrl() + '&agenda=1'); await J.homeShows(page, 'OOT Staging Band');
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await page.click('#cal-viewseg button[data-v="agenda"]');
  await page.waitForSelector('#cal-agenda .ag-day');
  const dayRows = (d) => page.locator('#cal-agenda .ag-day[data-date="' + ymd(d) + '"] .ag-row').evaluateAll((r) => r.map((x) => x.innerText.replace(/\s+/g, ' ').trim()));
  assert.deepEqual(await dayRows(D), ['3:00 PM to 5:00 PM Sectional Rehearsal', '4:30 PM Load-in Harbor Night Gig', '9:00 PM Load-in Late Set CANCELED Gig'], 'one short row each: time, name, type');
  assert.equal(await page.locator('#cal-agenda .ag-day').count(), 5, 'five dates, one circle each (D … D+4)');
  assert.ok(await page.isVisible('#cal-agenda .ag-add'), '+ Event is visible');
  await shot(page, 'hw1-8-agenda-week');
  await agendaFilter(page, ['gig', 'blackout', 'custom', 'personal']);
  assert.deepEqual(await dayRows(D), ['4:30 PM Load-in Harbor Night Gig', '9:00 PM Load-in Late Set CANCELED Gig'], 'filter: rehearsals off');
  await agendaFilter(page, []);
  await page.locator('#cal-agenda .ag-row', { hasText: 'Harbor Night' }).click();
  await page.waitForSelector('#gig-detail-modal.on .r366-gig-title');
  assert.equal(await page.innerText('#gig-detail-modal .r366-gig-title'), 'Harbor Night', 'a row opens its event');
  await page.locator('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]').first().click();
  await page.click('#cal-viewseg button[data-v="month"]');
  assert.ok(await page.isVisible('#cgrid-wrap'), 'Month is the same grid as before');
  await shot(page, 'hw1-9-month-with-switch');
  for (const s of [rich, dana]) await s.ctx.close();
});
