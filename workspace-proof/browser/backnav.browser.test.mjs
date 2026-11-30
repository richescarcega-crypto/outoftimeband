// Browser tests: Back returns to the point of departure (private band, Galaxy size).
// Local emulators, fictional band; everything through the screens.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; phones are emulated with Playwright;
//   - the phone's Back button is Playwright's page.goBack() (the same history step Android's Back takes);
//   - YouTube / Facebook / Instagram are not reachable from the test (requests to them are blocked);
//     the link opens a new page as on a phone, and leaving / coming back is that page in front, then the
//     app in front again (page.bringToFront), with the app's page hidden while away;
//   - "the phone dropped the app while away" is a reload of the app page.
//
// Screenshots: OOT_WRITE_BACKNAV_SAMPLES=1 writes them to docs/audit/2026-11-29-app-audit/samples/backnav/.
// Run with: npm run test:browser

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const GALAXY_CTX = { viewport: { width: 412, height: 860 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_WRITE_BACKNAV_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'backnav') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-backnav-'));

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


// ── Steps a person takes, and what the app shows. ──
const where = (page) => page.evaluate(() => {
  const vis = (el) => !!el && getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0;
  const on = document.querySelector('.sc.on');
  const drawer = document.getElementById('cal-drawer');
  const sel = document.querySelector('#sc-cal .dc.sel .dn');
  return {
    tab: on ? on.id.replace(/^sc-/, '') : '',
    month: typeof CY !== 'undefined' ? CY * 12 + CM : null,
    selDay: sel ? sel.textContent : null,
    drawer: vis(drawer) ? Array.from(drawer.querySelectorAll('.cal-event-detail-card .cal-event-title')).map((e) => e.textContent.replace(/\s+/g, ' ').trim()) : null,
    drawerBack: vis(drawer) && drawer.querySelector('.cal-drawer-back') ? drawer.querySelector('.cal-drawer-back').getAttribute('aria-label') : null,
    modal: Array.from(document.querySelectorAll('.ov.on')).filter(vis).map((o) => o.id),
    chip: vis(document.getElementById('oot-trail-back')) ? document.getElementById('oot-trail-back').textContent : null,
  };
});
/** The phone's Back button (one history step, as Android's Back takes). */
const phoneBack = async (page) => { await page.goBack({ waitUntil: 'commit' }).catch(() => {}); await page.waitForTimeout(700); };
/** Leaving the app for another app, and coming back (Android hides the page, then shows it). Named shortcut:
    headless Chromium never hides a page, so the visibility change and its events are dispatched in the page. */
const leaveApp = (page) => page.evaluate(() => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
  window.dispatchEvent(new Event('blur'));
  document.dispatchEvent(new Event('visibilitychange'));
  window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
});
const comeBack = (page) => page.evaluate(() => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
  document.dispatchEvent(new Event('visibilitychange'));
  window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
  window.dispatchEvent(new Event('focus'));
});
const inDays = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); const now = new Date(); return { d, day: d.getDate(), months: (d.getFullYear() - now.getFullYear()) * 12 + d.getMonth() - now.getMonth() }; };
const hideToast = (page) => page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
const shot = async (page, name) => { await hideToast(page); await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
async function goHome(page) { await J.openTab(page, 'home', '#home-menu-btn'); await page.waitForTimeout(500); }

let S = null; // the band every test uses: Rich (leader) and Dana (member)
async function band() {
  if (S) return S;
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('HB-rich', [], null, GALAXY_CTX);
  await J.startBand(rich, 'Rich', 'rich@example.test', 'Fictional Fridays');
  const A = inDays(5), R = inDays(3), C = inDays(70);
  await J.addGig(rich.page, { months: A.months, day: A.day, name: 'Harbor Night', venue: 'Harbor Lights Supper Club', loadin: '5:30', settime: '8' });
  await J.addRehearsal(rich.page, { months: R.months, day: R.day, title: 'Run-through', loc: 'Garage', start: '7', end: '9' });
  await J.addGig(rich.page, { months: C.months, day: C.day, name: 'Winter Ball', venue: 'Pier Pavilion', loadin: '6', settime: '9' });
  await goHome(rich.page);
  S = { rich, A, R, C };
  return S;
}

test('HB1 gig details opened from Home: the drawer says where it goes back to; its ‹ Home and the phone’s Back both return to Home; the rehearsal reminder too', async () => {
  const { rich, A } = await band();
  const page = rich.page;
  await page.click('#next-gig-countdown');
  await page.waitForSelector('#sc-cal.on #cal-drawer .cal-event-detail-card', { state: 'visible' });
  let w = await where(page);
  assert.deepEqual(w.drawer.map((t) => /Harbor Night/.test(t)), [true], 'the gig’s details alone');
  assert.equal(w.drawerBack, 'Back to Home', 'the details say where Back goes');
  await shot(page, 'hb1-gig-from-home');
  await page.click('#cal-drawer .cal-drawer-back');
  await page.waitForTimeout(600);
  w = await where(page);
  assert.equal(w.tab, 'home', 'visible ‹ Home: back on Home'); assert.equal(w.drawer, null);
  // The phone's Back: one press.
  await page.click('#next-gig-countdown');
  await page.waitForSelector('#sc-cal.on #cal-drawer .cal-event-detail-card', { state: 'visible' });
  await phoneBack(page);
  w = await where(page);
  assert.equal(w.tab, 'home', 'phone Back: back on Home in one press'); assert.equal(w.drawer, null);
  // The rehearsal reminder: the same.
  await page.click('#home-rehearsal-cue .home-alert-pill');
  await page.waitForSelector('#sc-cal.on #cal-drawer .cal-event-detail-card', { state: 'visible' });
  assert.deepEqual((await where(page)).drawer.map((t) => /Run-through/.test(t)), [true]);
  await phoneBack(page);
  assert.equal((await where(page)).tab, 'home', 'rehearsal details → phone Back → Home');
  // Tapping the date header (r968's way to close) also goes back to Home.
  await page.click('#next-gig-countdown');
  await page.waitForSelector('#sc-cal.on #cal-drawer .cal-drawer-head', { state: 'visible' });
  await page.click('#cal-drawer .cal-drawer-title');
  await page.waitForTimeout(600);
  assert.equal((await where(page)).tab, 'home', 'date header tap → Home');
});

test('HB2 gig details opened from a Calendar day: closing (× or phone Back) returns to the same month and day; one Back per level; then Calendar → Back → Home', async () => {
  const { rich, C } = await band();
  const page = rich.page;
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, C.months);
  const month = (await where(page)).month;
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + C.day + '$') }) }).first().click();
  await page.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
  let w = await where(page);
  assert.equal(w.drawerBack, 'Close event details', 'opened on Calendar: the drawer closes in place');
  assert.equal(w.selDay, String(C.day));
  await shot(page, 'hb2-day-details');
  await page.click('#cal-drawer .cal-drawer-back');
  await page.waitForTimeout(500);
  w = await where(page);
  assert.equal(w.tab, 'cal'); assert.equal(w.month, month, 'same month'); assert.equal(w.drawer, null);
  assert.equal(w.selDay, String(C.day), 'the day stays selected');
  // Day → gig → the full gig sheet → phone Back × 3.
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + C.day + '$') }) }).first().click();
  await page.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
  await page.locator('#cal-drawer .cal-event-detail-card .cal-event-title', { hasText: 'Winter Ball' }).first().click();
  await page.waitForSelector('#gig-detail-modal.on #gd-body .r366-gig-title');
  await phoneBack(page);
  w = await where(page);
  assert.deepEqual(w.modal, [], 'Back 1: the gig sheet closes');
  assert.deepEqual(w.drawer.map((t) => /Winter Ball/.test(t)), [true], 'Back 1: the day’s details are still there');
  assert.equal(w.month, month);
  await phoneBack(page);
  w = await where(page);
  assert.equal(w.drawer, null, 'Back 2: the details close'); assert.equal(w.tab, 'cal'); assert.equal(w.month, month, 'Back 2: same month');
  assert.equal(w.selDay, String(C.day), 'Back 2: same day selected');
  // The gig sheet's own × does the same as Back 1.
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + C.day + '$') }) }).first().click();
  await page.locator('#cal-drawer .cal-event-detail-card .cal-event-title', { hasText: 'Winter Ball' }).first().click();
  await page.waitForSelector('#gig-detail-modal.on #gd-body .r366-gig-title');
  await page.locator('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]').first().click();
  await page.waitForTimeout(500);
  w = await where(page);
  assert.deepEqual(w.drawer.map((t) => /Winter Ball/.test(t)), [true], 'the sheet’s × returns to the day’s details');
  await phoneBack(page); await phoneBack(page);
  assert.equal((await where(page)).tab, 'home', 'Calendar with nothing open → Back → Home');
  await phoneBack(page);
  assert.equal((await where(page)).tab, 'home', 'Back on Home stays in the app, on Home');
});

test('HB3 nested: Home → gig → its setlist → Back → the gig → Back → Home (phone Back and the visible controls)', async () => {
  const { rich } = await band();
  const page = rich.page;
  await goHome(page);
  await page.click('#next-gig-countdown');
  await page.waitForSelector('#cal-drawer .r633-setlist-pill', { state: 'visible' });
  await page.click('#cal-drawer .r633-setlist-pill');
  await page.waitForSelector('#app-prompt-ok', { state: 'visible' });
  await page.click('#app-prompt-ok');
  await page.waitForSelector('#sc-sets.on', { timeout: 15000 });
  await page.waitForSelector('#oot-trail-back', { state: 'visible' });
  let w = await where(page);
  assert.equal(w.chip, '‹ Back to Harbor Night', 'the setlist says it came from the gig');
  await shot(page, 'hb3-setlist-from-gig');
  await phoneBack(page);
  w = await where(page);
  assert.equal(w.tab, 'cal'); assert.deepEqual(w.drawer.map((t) => /Harbor Night/.test(t)), [true], 'Back 1: the gig');
  assert.equal(w.drawerBack, 'Back to Home');
  await phoneBack(page);
  w = await where(page);
  assert.equal(w.tab, 'home', 'Back 2: Home'); assert.equal(w.chip, null);
  // The same with the visible controls (the setlist now exists, so it opens straight away).
  await page.click('#next-gig-countdown');
  await page.waitForSelector('#cal-drawer .r633-setlist-pill', { state: 'visible' });
  await page.click('#cal-drawer .r633-setlist-pill');
  await page.waitForSelector('#oot-trail-back', { state: 'visible' });
  await page.click('#oot-trail-back');
  await page.waitForSelector('#cal-drawer .cal-drawer-back', { state: 'visible' });
  assert.deepEqual((await where(page)).drawer.map((t) => /Harbor Night/.test(t)), [true], '‹ Back to Harbor Night: the gig');
  await page.click('#cal-drawer .cal-drawer-back');
  await page.waitForTimeout(600);
  assert.equal((await where(page)).tab, 'home', '‹ Home: Home');
  // A tab tap starts afresh: no stale chip.
  await page.click('#next-gig-countdown');
  await page.waitForSelector('#cal-drawer .r633-setlist-pill', { state: 'visible' });
  await page.click('#cal-drawer .r633-setlist-pill');
  await page.waitForSelector('#oot-trail-back', { state: 'visible' });
  await page.click('#tb-songs'); await page.click('#tb-sets'); await page.waitForTimeout(500);
  assert.equal((await where(page)).chip, null, 'after tapping tabs, no Back-to chip');
  await goHome(page);
});

async function addSong(page, title, artist) {
  await page.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  await page.locator('.songs-sheet-btn', { hasText: 'Add New Song' }).first().click();
  await page.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
  await page.fill('#si-title-edit', title);
  await page.fill('#si-artist-edit', artist);
  await page.click('#si-save-btn');
  await page.waitForFunction((t) => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes(t)), title, { timeout: 15000 });
}
const songsView = (page) => page.evaluate(() => {
  const sc = document.getElementById('library-list');
  const rows = Array.from(document.querySelectorAll('#library-list .song-lib-card'));
  const inView = rows.filter((r) => { const b = r.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight - 54; }).map((r) => (r.querySelector('.song-lib-title, .song-title, b') || r).textContent.trim().slice(0, 40));
  const on = document.querySelector('.sc.on');
  return { tab: on ? on.id.replace(/^sc-/, '') : '', scroll: sc ? Math.round(sc.scrollTop) : 0, search: (document.getElementById('song-search') || {}).value, rows: rows.length, inView, band: (document.querySelector('#oot-band-bar .bb-name') || {}).textContent };
});

test('HB4 Songs in a separate practice band with the staging sample songs: filter, scroll, tap Valerie’s album art (YouTube), come back after a 4-minute song: same band, search, row and scroll; a normal close and reopen still lands on Home', async () => {
  // A separate fictional band (Rich's band is left as it is). Named shortcuts: `samples=1` stands for the
  // staging build's OOT_STAGING flag; the iTunes artwork lookup is answered by the test with a fixture image.
  const pat = await J.phone('HB4-pat', [], null, GALAXY_CTX);
  await J.startBand(pat, 'Pat', 'pat@example.test', 'Practice Room');
  const page = pat.page;
  await page.route('https://itunes.apple.com/**', (route) => {
    const q = decodeURIComponent(new URL(route.request().url()).searchParams.get('term') || '');
    return route.fulfill({ json: { results: /^Valerie/.test(q) ? [{ trackName: 'Valerie', artistName: 'Amy Winehouse', artworkUrl100: 'https://art.example.test/valerie/100x100bb.jpg' }] : [] } });
  });
  await page.route('https://art.example.test/**', (route) => route.fulfill({ path: path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'media', 'portrait-avery.jpg'), contentType: 'image/jpeg' }));
  await page.goto(J.appUrl() + '&samples=1'); await J.homeShows(page, 'Practice Room');
  await J.openTab(page, 'songs', '#song-search');
  await page.click('#library-list .oot-sample-songs');
  await page.click('#app-confirm-ok');
  await page.waitForFunction(() => document.querySelectorAll('#library-list .song-lib-card').length === 20, null, { timeout: 20000 });
  assert.equal(await page.locator('#library-list .oot-sample-songs').count(), 0, 'offered only while the band has no songs');
  await page.fill('#song-search', 'e');
  await page.waitForTimeout(600);
  const filtered = (await songsView(page)).rows;
  assert.ok(filtered >= 12 && filtered < 20, 'the search filters the list (' + filtered + ')');
  // Scroll the list with the finger (wheel) until Valerie is on screen.
  for (let i = 0; i < 16; i++) {
    if ((await songsView(page)).inView.some((t) => /Valerie/.test(t))) break;
    await page.mouse.move(200, 600); await page.mouse.wheel(0, 220); await page.waitForTimeout(250);
  }
  const valerie = page.locator('#library-list .song-lib-card', { hasText: 'Valerie' });
  await valerie.locator('.song-cover-box.has-art').waitFor({ timeout: 10000 });
  const before = await songsView(page);
  assert.ok(before.scroll > 200, 'scrolled down (' + before.scroll + ')');
  assert.ok(before.inView.some((t) => /Valerie/.test(t)), 'Valerie on screen, with its album art');
  await shot(page, 'hb4-songs-before');
  const seen = [];
  const onReq = (r) => { if (/youtube\.com/.test(r.url())) seen.push(r.url()); };
  pat.ctx.on('request', onReq);
  await page.clock.install();
  const [pop] = await Promise.all([pat.ctx.waitForEvent('page', { timeout: 5000 }), valerie.locator('.song-art-tap').click()]);
  await page.waitForTimeout(300);
  assert.ok(seen.some((u) => /search_query=Valerie(%20|\+)Amy(%20|\+)Winehouse/.test(u)), 'album art opens the song’s YouTube link');
  // Away for a 4-minute song (the old 3-minute limit dropped this return on Home).
  await leaveApp(page);
  await pop.close();
  await page.clock.fastForward('04:00');
  await comeBack(page);
  await page.clock.runFor(6000);
  const after = await songsView(page);
  pat.ctx.off('request', onReq);
  assert.equal(after.tab, 'songs', 'back on Songs');
  assert.equal(after.band, 'Practice Room', 'same band');
  assert.equal(after.search, 'e', 'same search');
  assert.equal(after.rows, filtered, 'same filtered list');
  assert.ok(Math.abs(after.scroll - before.scroll) <= 4, 'same scroll (' + after.scroll + ' vs ' + before.scroll + ')');
  assert.ok(after.inView.some((t) => /Valerie/.test(t)), 'the song tapped is still on screen');
  await shot(page, 'hb4-songs-after-youtube');
  // Later the person closes the app normally and opens it again: Home, as always.
  await page.clock.runFor(15000);
  await leaveApp(page);
  await page.clock.runFor(2000);
  await comeBack(page);
  await page.clock.runFor(3000);
  assert.equal((await songsView(page)).tab, 'home', 'a normal close and reopen lands on Home');
  // The phone dropped the app while it was away (a reload): Songs and the search come back.
  await page.clock.resume();
  await J.openTab(page, 'songs', '#song-search');
  await page.fill('#song-search', 'e');
  await page.waitForTimeout(600);
  const [pop2] = await Promise.all([pat.ctx.waitForEvent('page', { timeout: 5000 }), page.locator('#library-list .song-lib-card').first().locator('.song-art-tap').click()]);
  await leaveApp(page); await pop2.close();
  await page.waitForTimeout(1600);
  await page.reload();
  await J.homeShows(page, 'Practice Room').catch(() => {});
  await page.waitForTimeout(5000);
  const reloaded = await songsView(page);
  assert.equal(reloaded.tab, 'songs', 'after the phone dropped the app: back on Songs');
  assert.equal(reloaded.search, 'e', 'after the phone dropped the app: same search');
  assert.equal(reloaded.band, 'Practice Room');
  // A fresh launch (a new window of the app, no link pending) opens on Home.
  const fresh = await pat.ctx.newPage();
  await fresh.goto(J.appUrl()); await J.homeShows(fresh, 'Practice Room');
  await fresh.waitForTimeout(2500);
  assert.equal((await songsView(fresh)).tab, 'home', 'a fresh launch opens on Home');
  await fresh.close();
  await pat.ctx.close();
});

test('HB5 Home social links: the leader sets the band’s Facebook and Instagram; Home shows them on the photo; each opens its page and coming back lands on Home as left', async () => {
  const { rich } = await band();
  const page = rich.page;
  await goHome(page);
  assert.equal(await page.locator('#oot-home-photo .oot-home-links a').count(), 0, 'no links until the band has some');
  // The leader sees where they go: a + Social links pill on the photo, and Home ⋮ → Add social links.
  assert.ok(await page.isVisible('#oot-home-photo .oot-links-add'), '+ Social links on the photo for the leader');
  const corner = await page.evaluate(() => { const s = document.getElementById('oot-home-photo').getBoundingClientRect(), b = document.querySelector('#oot-home-photo .oot-links-add').getBoundingClientRect(); return { top: b.top - s.top, right: s.right - b.right }; });
  assert.ok(corner.top <= 14 && corner.right <= 14, 'the pill sits in the panel\'s top-right corner, not over its middle: ' + JSON.stringify(corner));
  await page.click('#home-menu-btn');
  assert.ok(await page.locator('button:visible', { hasText: 'Add social links' }).count(), 'Home ⋮ → Add social links');
  await page.click('#home-menu-btn'); // the ⋮ again closes its menu
  await page.waitForSelector('#home-menu-popup', { state: 'detached' });
  await page.click('#oot-home-photo .oot-links-add');
  await page.fill('#oot-links .links-fb', 'instagram.com/wrong');
  await page.fill('#oot-links .links-ig', '@fictionalfridays');
  await page.click('#oot-links .links-save');
  assert.match(await page.innerText('#oot-links .links-err'), /facebook\.com/, 'a wrong Facebook address is caught');
  await page.fill('#oot-links .links-fb', 'facebook.com/fictionalfridays');
  await page.click('#oot-links .links-save');
  await page.waitForSelector('#oot-home-photo .oot-home-links .oot-link-ig', { state: 'visible', timeout: 15000 });
  assert.equal(await page.locator('#oot-home-photo .oot-links-add').count(), 0, 'the add pill gives way to the icons');
  const icons = await page.evaluate(() => { const s = document.getElementById('oot-home-photo').getBoundingClientRect(), b = document.querySelector('#oot-home-photo .oot-home-links').getBoundingClientRect(); return { bottom: s.bottom - b.bottom, right: s.right - b.right, pos: getComputedStyle(document.querySelector('#oot-home-photo .oot-link-fb')).position }; });
  assert.ok(icons.bottom <= 14 && icons.right <= 14, 'the icons sit in the bottom-right corner, as on r968: ' + JSON.stringify(icons));
  assert.equal(await page.getAttribute('#oot-home-photo .oot-link-fb', 'aria-label'), 'Fictional Fridays on Facebook');
  assert.equal(await page.getAttribute('#oot-home-photo .oot-link-ig', 'aria-label'), 'Fictional Fridays on Instagram');
  assert.equal(await page.getAttribute('#oot-home-photo .oot-link-fb', 'href'), 'https://facebook.com/fictionalfridays');
  assert.equal(await page.getAttribute('#oot-home-photo .oot-link-ig', 'href'), 'https://www.instagram.com/fictionalfridays/');
  await shot(page, 'hb5-home-links');
  for (const [cls, host] of [['oot-link-fb', 'facebook.com'], ['oot-link-ig', 'instagram.com']]) {
    const seen = [];
    const onReq = (r) => { if (r.url().includes(host)) seen.push(r.url()); };
    rich.ctx.on('request', onReq);
    const [pop] = await Promise.all([rich.ctx.waitForEvent('page', { timeout: 5000 }), page.click('#oot-home-photo .' + cls)]);
    await page.waitForTimeout(300);
    assert.ok(seen.length, cls + ' opens ' + host);
    await leaveApp(page); await pop.close();
    await page.waitForTimeout(2500);
    await comeBack(page);
    await page.waitForTimeout(2500);
    rich.ctx.off('request', onReq);
    assert.equal((await where(page)).tab, 'home', cls + ': back on Home');
    assert.ok(await page.isVisible('#oot-home-photo .oot-home-links'), cls + ': Home as left');
  }
  // Phone Back closes the links sheet (one level).
  await page.click('#home-menu-btn');
  await page.locator('button:visible', { hasText: 'Band links (Facebook, Instagram)' }).click();
  await page.waitForSelector('#oot-links .links-save');
  await phoneBack(page);
  assert.equal(await page.locator('#oot-links').count(), 0, 'phone Back closes the sheet');
  assert.equal((await where(page)).tab, 'home');
});

test('HB6 switching band clears return points: a pending YouTube return and a Back-to trail from the old band do not follow into the new one', async () => {
  const { rich } = await band();
  const page = rich.page;
  const sam = await J.phone('HB6-sam', [], null, GALAXY_CTX);
  await J.startBand(sam, 'Sam', 'sam@example.test', 'Second Set');
  await J.join(rich, await J.inviteLink(sam.page), 'Rich', 'rich@example.test', 'Second Set');
  await J.switchBand(page, 'Fictional Fridays');
  // Arm a YouTube return in Fictional Fridays' Songs, then switch band before leaving.
  await J.openTab(page, 'songs', '#song-search');
  if (!(await page.locator('#library-list .song-lib-card').count())) await addSong(page, 'Harbor Lights', 'The Fictions');
  const [pop] = await Promise.all([rich.ctx.waitForEvent('page', { timeout: 5000 }), page.locator('#library-list .song-art-tap').first().click()]);
  await pop.close();
  await J.switchBand(page, 'Second Set');
  await leaveApp(page); await page.waitForTimeout(1800); await comeBack(page); await page.waitForTimeout(2500);
  let w = await where(page);
  assert.equal(w.tab, 'home', 'the old band’s Songs return is gone');
  assert.equal(await page.innerText('#oot-band-bar .bb-name'), 'Second Set');
  // A trail from the old band: Home → gig → setlist (chip), then switch: no chip in the new band.
  await J.switchBand(page, 'Fictional Fridays');
  await page.click('#next-gig-countdown');
  await page.waitForSelector('#cal-drawer .r633-setlist-pill', { state: 'visible' });
  await page.click('#cal-drawer .r633-setlist-pill');
  await page.waitForSelector('#oot-trail-back', { state: 'visible' });
  await J.switchBand(page, 'Second Set');
  w = await where(page);
  assert.equal(w.chip, null, 'no Back-to chip in the other band');
  await phoneBack(page);
  assert.equal((await where(page)).tab, 'home', 'Back in the new band stays on its Home');
  await sam.ctx.close();
});
