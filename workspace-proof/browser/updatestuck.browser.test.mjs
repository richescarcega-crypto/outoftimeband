// UPD-STUCK (the bandleader, Dec 26, on his Galaxy after the edae6ac publish: "The green update bar is not going away
// again"). The page the phones get (production/build-live.mjs) at the address they get it (/outoftimeband/), with the
// app's real service worker, served the way GitHub Pages serves it (pages kept 10 minutes) and answering at a phone's
// speed instead of a test machine's.
//
// The cause these tests caught: tapping Update now on "A fresh update is ready" closed the card, and the phone's Back
// history (js/oot-back.js) gave the card's entry back with history.go(-1) 0.3 s later. On a phone's network the new
// page hadn't arrived by then, and history.go cancels a page load in progress: the old page stayed, the card and the
// green bar came back at the next check, forever. On a test machine the page arrives in a few milliseconds, so SB2b
// (staging-build) never saw it.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - the build is made in memory with the emulators (transformLive, as build-live.mjs --emulators); the Firebase
//     library from gstatic.com is served from the same 10.7.1 files on this server, and OneSignal's push part is left
//     out of the service worker (cdn.onesignal.com can't load here);
//   - "publishing" is this server switching to a second build of the same page (its commit stamp changed, as the next
//     publish's would), and the phone's network speed is the server answering the page after a delay; a load the
//     network drops is the server never answering it (UPDS5), and a stale answer on the way is the server sending the
//     old build once (UPDS6);
//   - coming back to the app is a visibilitychange event sent with page.evaluate (as SB2b); the app is reopened from
//     the home screen with page.goto to its start address; the account is the emulator's (OOT_VERIFY_FROM switches the
//     confirm-your-email row off, as in every browser test); page.evaluate / waitForFunction read the running build's
//     marker, whether the service worker controls the page, and the app's Back history counters.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { transformLive } from '../../production/build-live.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const VENDOR = path.join(__dirname, '..', 'node_modules', 'firebase-10-7-1');
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = '/outoftimeband';
const PW = 'band-pass-123';
const BUILD_A = 'aaaa001', BUILD_B = 'bbbb002';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.vtt': 'text/vtt; charset=utf-8' };

let testEnv, browser, server, origin;
const pageErrors = [];

const VER = { [BUILD_A]: { n: 1008, at: '2026-12-27T20:00:00.000Z' }, [BUILD_B]: { n: 1009, at: '2026-12-28T20:00:00.000Z' } };   // what production/app-version.mjs stamps at a publish
function liveBuild(version) {
  const { html } = transformLive(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), { version, appVer: VER[version], emulators: { projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port } });
  return html.split('https://www.gstatic.com/firebasejs/10.7.1/').join(BASE + '/__vendor/');
}
const marker = (html) => html.match(/var WHATS_NEW_VERSION = '([^']+)';/)[1];

/** GitHub Pages stand-in: the app under /outoftimeband/, every file kept 10 minutes; the page answers after `slow` ms. */
function startServer() {
  // drop: the next update reload is never answered (a load the network lost); stale: it gets the old build once.
  const st = { html: liveBuild(BUILD_A), slow: 0, pageHits: [], drop: 0, stale: 0, held: [] };
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    let p = decodeURIComponent(u.pathname);
    if (!p.startsWith(BASE + '/')) { res.writeHead(404); return res.end(); }
    p = p.slice(BASE.length);
    const send = (body, type, delay) => setTimeout(() => { res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'max-age=600' }); res.end(body); }, delay || 0);
    if (p === '/' || p === '/index.html') {
      // The update check (a fetch with ?_v=) answers at once, so the test waits on the page load alone.
      const check = /[?&]_v=/.test(u.search) && req.headers['sec-fetch-mode'] === 'cors';
      const reload = /[?&]_v=/.test(u.search) && !check;
      if (reload && st.drop > 0) { st.drop--; st.pageHits.push({ at: Date.now(), search: u.search, dropped: true }); st.held.push(res); return; }
      const html = reload && st.stale > 0 ? (st.stale--, liveBuild(BUILD_A)) : st.html;
      if (!check) st.pageHits.push({ at: Date.now(), search: u.search, mode: req.headers['sec-fetch-mode'], build: marker(html).slice(-7) });
      return send(html, TYPES['.html'], check ? 0 : st.slow);
    }
    if (p === '/OneSignalSDKWorker.js') return send(fs.readFileSync(path.join(ROOT, 'OneSignalSDKWorker.js'), 'utf8').replace(/^importScripts\("https:\/\/cdn\.onesignal\.com[^\n]*\n?/m, '// (test build: OneSignal push left out)\n'), TYPES['.js']);
    if (p.startsWith('/__vendor/')) {
      const name = p.slice('/__vendor/'.length);
      if (!/^firebase-[a-z-]+-compat\.js$/.test(name)) { res.writeHead(404); return res.end(); }
      return send(fs.readFileSync(path.join(VENDOR, name)), TYPES['.js']);
    }
    const file = path.resolve(ROOT, '.' + p), rel = path.relative(ROOT, file);
    if (rel.startsWith('..') || rel.split(path.sep).some((s) => s.startsWith('.') || s === 'node_modules' || s === 'workspace-proof') || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end(); }
    send(fs.readFileSync(file), TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream');
  });
  return new Promise((resolve) => srv.listen(0, '127.0.0.1', () => resolve({ srv, st })));
}

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startServer();
  origin = `http://127.0.0.1:${server.srv.address().port}`;
  browser = await chromium.launch();
});
after(async () => {
  if (browser) await browser.close();
  if (server) { server.st.held.forEach((r) => r.destroy()); server.srv.close(); }
  if (testEnv) await testEnv.cleanup();
});

const onb = (page, st) => page.waitForFunction((s) => { const o = document.getElementById('oot-onboard'); return s === 'none' ? (!o || o.style.display === 'none') : (o && o.style.display !== 'none' && o.getAttribute('data-onb') === s); }, st, { timeout: 30000 });
const running = (page) => page.evaluate(() => (typeof WHATS_NEW_VERSION === 'string' ? WHATS_NEW_VERSION : '')).catch(() => '');
const bars = (page) => page.evaluate(() => ['update-banner', 'critical-update-overlay', 'stuck-update-banner'].filter((id) => document.getElementById(id))).catch(() => ['(page loading)']);

/** A bandleader starts a band on build A in the installed app; the app's service worker keeps its copy. */
async function phoneOnA(label) {
  server.st.html = liveBuild(BUILD_A); server.st.slow = 0;
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, serviceWorkers: 'allow' });
  await ctx.addInitScript(() => { window.OOT_VERIFY_FROM = Date.parse('2100-01-01T00:00:00Z'); });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => pageErrors.push(`[${label}] ${e.message}`));
  await page.goto(origin + BASE + '/');
  await onb(page, 'welcome');
  await page.click('#oot-onboard .onb-go-create');
  await page.fill('#oot-onboard .onb-name', 'Una Update');
  await page.fill('#oot-onboard .onb-email', label.toLowerCase() + '@updatetest.example.test');
  await page.fill('#oot-onboard .onb-password', PW);
  await page.check('#oot-onboard .onb-terms');
  await page.click('#oot-onboard .onb-submit');
  await onb(page, 'create-band');
  await page.fill('#oot-onboard .onb-band-name', 'Update Test Band');
  await page.click('#oot-onboard .onb-create-band');
  await onb(page, 'none');
  await page.waitForFunction(() => !!(navigator.serviceWorker && navigator.serviceWorker.controller), null, { timeout: 30000 }).catch(() => {});
  // A person reopens the app later, not in the same instant the band is made: let the app's Back history settle first
  // (PROBE, read-only: js/oot-back.js's counters). On GitHub's machines the band was made in about the 0.26 s
  // oot-back.js waits before giving the onboarding's entry back, so its history.go(-1) went out within a millisecond
  // of this reload; a reload asked for while that move is on its way is dropped by the browser (no request at all;
  // Playwright then waits 30 s), and one asked for just before it is cancelled (ERR_ABORTED). UPDS8 proves the case a
  // person can meet: a card closed and a refresh at once.
  await page.waitForFunction(() => { const s = window.OOT_BACK && OOT_BACK._stats && OOT_BACK._stats(); return !s || (s.ignore === 0 && s.depth <= s.levels + 1); }, null, { timeout: 10000 }).catch(() => {});   // nothing still to give back, no move on its way
  await page.reload();
  await onb(page, 'none');
  await page.waitForFunction(() => !!(navigator.serviceWorker && navigator.serviceWorker.controller), null, { timeout: 30000 });
  assert.equal(await running(page), marker(liveBuild(BUILD_A)));
  return { ctx, page };
}

/** After tapping Update now: build B runs, and none of the update notices comes back for `ms`. */
async function settlesOnB(page, ms) {
  const want = marker(liveBuild(BUILD_B));
  await page.waitForFunction((m) => typeof WHATS_NEW_VERSION === 'string' && WHATS_NEW_VERSION === m, want, { timeout: 40000 }).catch(() => {});
  assert.equal(await running(page), want, 'Update now loads the new build (still on ' + (await running(page)).slice(-8) + ')');
  for (let t = 0; t < ms; t += 1000) {
    assert.deepEqual(await bars(page), [], 'no update bar, card or "Almost there" after the update (' + t + ' ms)');
    await page.waitForTimeout(1000);
  }
}

test('UPDS1 on a phone\'s network, Update now on "A fresh update is ready" loads the new build, and the green bar stays away', async () => {
  await loadRules(composeBrowserRules()); await clearAuthUsers();
  const { ctx, page } = await phoneOnA('UPDS1');
  try {
    // The next publish goes up; the page answers in 0.4 s (a good 4G answer; a phone on a weak signal is slower).
    server.st.html = liveBuild(BUILD_B); server.st.slow = 400;
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await page.waitForSelector('#critical-update-overlay', { state: 'visible', timeout: 20000 });
    assert.ok(await page.locator('#update-banner').count(), 'the green bar is up under the card');
    const hits = server.st.pageHits.length;
    await page.click('#critical-update-overlay button:has-text("Update now")');
    await settlesOnB(page, 15000);
    const reload = server.st.pageHits.slice(hits).find((h) => /_v=/.test(h.search));
    assert.ok(reload && reload.build === BUILD_B, 'the update reload asked the server for the page');
    // Reopened later from the home screen: still the new build, no bar.
    await page.goto(origin + BASE + '/');
    await onb(page, 'none');
    await settlesOnB(page, 12000);
  } finally {
    await ctx.close();
  }
});

test('UPDS2 opened on a weak signal after a publish: the saved copy opens (no signal plan kept), and Update now waits for the new build', async () => {
  await loadRules(composeBrowserRules()); await clearAuthUsers();
  const { ctx, page } = await phoneOnA('UPDS2');
  try {
    // Published, and the phone's signal is weak: the page takes 8 s. Opening the app from the home screen gives the
    // copy kept on the phone after 6 s (OFFLINE-SHOW), so the bar says an update is ready.
    server.st.html = liveBuild(BUILD_B); server.st.slow = 8000;
    await page.goto(origin + BASE + '/', { timeout: 60000 });
    await onb(page, 'none');
    assert.equal(await running(page), marker(liveBuild(BUILD_A)), 'the copy opened on the weak signal');
    await page.waitForSelector('#critical-update-overlay', { state: 'visible', timeout: 30000 });
    const hits = server.st.pageHits.length;
    await page.click('#critical-update-overlay button:has-text("Update now")');
    // The update reload waits the 8 s for the server: it is never answered from the copy.
    await settlesOnB(page, 12000);
    const reload = server.st.pageHits.slice(hits).find((h) => /_v=/.test(h.search));
    assert.ok(reload, 'the update reload went to the server');
  } finally {
    await ctx.close();
  }
});

test('UPDS3 reopened after a publish, the app opens the new build at once (not the browser\'s 10-minute copy of the page)', async () => {
  await loadRules(composeBrowserRules()); await clearAuthUsers();
  const { ctx, page } = await phoneOnA('UPDS3');
  try {
    server.st.html = liveBuild(BUILD_B); server.st.slow = 400;
    await page.goto(origin + BASE + '/');
    await onb(page, 'none');
    assert.equal(await running(page), marker(liveBuild(BUILD_B)), 'the published build opens, with no update bar to tap');
    await page.waitForTimeout(6000);   // the start-up checks (0.25 s, then the 3.5 s confirmation) find nothing new
    assert.deepEqual(await bars(page), []);
  } finally {
    await ctx.close();
  }
});

test('UPDS5 a reload the network drops is started again by itself: no tap, no "clear your browser data"', async () => {
  await loadRules(composeBrowserRules()); await clearAuthUsers();
  const { ctx, page } = await phoneOnA('UPDS5');
  try {
    server.st.html = liveBuild(BUILD_B); server.st.slow = 400; server.st.drop = 1;
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await page.waitForSelector('#critical-update-overlay', { state: 'visible', timeout: 20000 });
    const hits = server.st.pageHits.length;
    await page.click('#critical-update-overlay button:has-text("Update now")');
    // The first reload never arrives; 20 s later the app starts it again and the new build opens.
    await page.waitForFunction((m) => typeof WHATS_NEW_VERSION === 'string' && WHATS_NEW_VERSION === m, marker(liveBuild(BUILD_B)), { timeout: 45000 }).catch(() => {});
    await settlesOnB(page, 8000);
    const tries = server.st.pageHits.slice(hits).filter((h) => /_v=/.test(h.search));
    assert.equal(tries[0].dropped, true, 'the first reload was the dropped one');
    assert.ok(tries.length >= 2, 'and it was started again without a tap');
  } finally {
    await ctx.close();
  }
});

test('UPDS6 a reload answered with the old build (a stale copy on the way) updates again by itself, with no "Almost there"', async () => {
  await loadRules(composeBrowserRules()); await clearAuthUsers();
  const { ctx, page } = await phoneOnA('UPDS6');
  try {
    server.st.html = liveBuild(BUILD_B); server.st.slow = 400; server.st.stale = 1;
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await page.waitForSelector('#critical-update-overlay', { state: 'visible', timeout: 20000 });
    const hits = server.st.pageHits.length;
    await page.click('#critical-update-overlay button:has-text("Update now")');
    await page.waitForFunction((m) => typeof WHATS_NEW_VERSION === 'string' && WHATS_NEW_VERSION === m, marker(liveBuild(BUILD_B)), { timeout: 45000 }).catch(() => {});
    await settlesOnB(page, 8000);
    const tries = server.st.pageHits.slice(hits).filter((h) => /_v=/.test(h.search)).map((h) => h.build);
    assert.deepEqual(tries.slice(0, 2), [BUILD_A, BUILD_B], 'the stale answer, then the app updated again by itself');
  } finally {
    await ctx.close();
  }
});

// RELOAD-RACE (Dec 27, found when UPDS1, UPDS2 and UPDS6 failed on GitHub's faster machines: the page.reload in phoneOnA
// was cancelled). Closing a card gave its Back entry back with history.go(-1) 0.26 s later, and a refresh the browser
// itself starts (pull down, the reload button) sends no navigate event for js/oot-back.js to hold the history on, so
// the move cancelled the refresh still on its way and the old page stayed. Shortcut a customer can't take (named):
// page.reload stands in for pulling down to refresh, and the page is answered after 1.5 s as on a phone's network.
test('UPDS8 closing the welcome card and pulling down to refresh at once: the refresh still happens', async () => {
  await loadRules(composeBrowserRules()); await clearAuthUsers();
  const { ctx, page } = await phoneOnA('UPDS8');
  try {
    await page.waitForSelector('#oot-tutwelcome .tw-later', { state: 'visible', timeout: 30000 });
    await page.click('#oot-tutwelcome .tw-later');
    await page.click('#oot-tutwelcome .tw-ok');
    await page.waitForFunction(() => !document.getElementById('oot-tutwelcome'));
    const hits = server.st.pageHits.length;
    server.st.slow = 1500;
    let err = '';
    await page.reload().catch((e) => { err = String(e.message).split('\n')[0]; });
    server.st.slow = 0;
    assert.equal(err, '', 'the refresh lands (not cancelled by the closed card\'s Back entry)');
    assert.ok(server.st.pageHits.length > hits, 'the page was asked of the server again');
    await onb(page, 'none');
    assert.equal(await running(page), marker(liveBuild(BUILD_A)));
  } finally {
    await ctx.close();
  }
});

test('UPDS7 no page errors', () => {
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient|offline|network|Failed to fetch|client is offline|OneSignal/i.test(e)), []);
});

// APP-VERSION (the bandleader, Dec 27: "I never know whether I'm looking at the most current version"): the version is
// the first thing in What's new, says whether it's the newest, and after a publish offers it there and then.
test('APPV the version at the top of What\'s new: newest now, an older one after a publish, and Update now brings the new one', async () => {
  await loadRules(composeBrowserRules()); await clearAuthUsers();
  const { ctx, page } = await phoneOnA('APPV');
  const open = async () => {
    await page.waitForFunction(() => !document.getElementById('oot-splash'));
    if (!(await page.locator('#home-menu-popup').isVisible())) await page.click('#home-menu-btn');   // closing What's new gives the menu back
    const it = page.locator('#home-menu-popup .hm-whatsnew'); await it.waitFor(); const t = await it.innerText(); await it.click(); await page.waitForSelector('#oot-whatsnew .wn-ver'); return t; };
  const state = (s) => page.waitForSelector(`#oot-whatsnew .wn-ver[data-state="${s}"]`, { timeout: 15000 });
  const shot = async (n) => { if (!process.env.OOT_VER_SHOTS) return; for (const l of [false, true]) { await page.evaluate((x) => document.body.classList.toggle('light', x), l); await page.screenshot({ path: path.join(process.env.OOT_VER_SHOTS, n + (l ? '-light' : '-dark') + '.png') }); } await page.evaluate(() => document.body.classList.remove('light')); };
  const welcome = async () => {   // the one-time Tutorials card
    if (!(await page.waitForSelector('#oot-tutwelcome .tw-later', { state: 'visible', timeout: 10000 }).catch(() => null))) return;
    await page.click('#oot-tutwelcome .tw-later'); await page.click('#oot-tutwelcome .tw-ok');
    await page.waitForFunction(() => !document.getElementById('oot-tutwelcome'));
  };
  try {
    await welcome();
    assert.match(await open(), /You.re on version 1008/);
    await state('newest'); await shot('newest');
    const top = await page.evaluate(() => { const c = document.querySelector('#oot-whatsnew .wn-card'); return [...c.children].map((e) => e.className); });
    assert.deepEqual(top.slice(0, 2), ['wn-head', 'wn-ver'], 'right under the title: no scrolling');
    assert.match(await page.innerText('#oot-whatsnew .wn-ver'), /^Version 1008 · Dec 2\d, [\d:]+ [AP]M\s+✓ You have the newest version$/);
    await page.click('#oot-whatsnew .wn-close');
    server.st.html = liveBuild(BUILD_B);
    await open(); await state('old'); await shot('old');
    assert.match(await page.innerText('#oot-whatsnew .wn-ver'), /Version 1008[\s\S]*Version 1009 is ready[\s\S]*Update now/);
    await page.click('#oot-whatsnew .wn-ver-get');
    await settlesOnB(page, 3000);
    await onb(page, 'none');
    await welcome();
    await open(); await state('newest');
    assert.match(await page.innerText('#oot-whatsnew .wn-ver'), /^Version 1009 /);
    await page.click('#oot-whatsnew .wn-close');
    // The same number in App version & updates (Home ⋮, at the bottom).
    await page.evaluate(() => showVersionModal());   // SHORTCUT: menuconsistency opens it from the menu
    await page.waitForFunction(() => /newest version/i.test(document.getElementById('version-modal-status').textContent));
    assert.match(await page.innerText('#version-modal-string'), /^Version 1009 · /);
    await shot('modal');
  } finally { await ctx.close(); }
});
