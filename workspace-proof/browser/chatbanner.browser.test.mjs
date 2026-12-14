// Browser story CHAT-OPEN-BANNER (Rich's Dec 8 live-app check): opening the app must not pop an old message.
//
// On Rich's Galaxy an old direct message from a bandmate slid down from the top for about 5 s every time he
// opened the app. Cause: chat counted as loaded once the roster and band chat arrived, but each direct-message
// thread starts loading only after the roster, so its first load came later and every old DM in it looked new.
//
// CB1 Rich starts a band, Dana joins (both through the app's real sign-up and invitation screens, separate phones).
//     Dana sends Rich three direct messages from the Chat screen. Rich reopens the app: over 8 s no banner shows,
//     and Chat still shows the 3 unread. Dana then sends a new DM: exactly one banner, with that text. Dana posts in
//     band chat: exactly one band-chat banner.
// CB2 The same with Rich's direct-message reads held back 3 s on the network (so the slow thread is certain to load
//     after everything else): no banner on opening; a new DM afterwards still pops once.
// CB3 REV8-MERGE: an old message from Dana's original-app stand-in (merged into her account) shows in Rich's thread
//     with Dana and never pops up on opening.
//
// Banners are recorded by watching #app-banner on the page (a MutationObserver added before the app loads); the app's
// own code is never called.
//
// Shortcuts (named, per CLAUDE.md): `?accounts=1`, the emulator test build (auth + Firestore emulators, injected
// emulator config); phones emulated with Playwright; CB2 delays the phone's own network requests that open DM
// threads (page.route); CB3 seeds the original-app stand-in, its merge mark and its old message with admin access
// (in real life the copy script and the leader's "this is Dana" confirm write those).

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs, seed } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Fictional Late Shift';
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };

// Records every time the top banner appears or changes while showing: { title, msg, at }.
const WATCH_BANNER = () => {
  window.__banners = [];
  document.addEventListener('DOMContentLoaded', () => {
    const el = document.getElementById('app-banner');
    if (!el) return;
    let last = '';
    const check = () => {
      const shown = el.style.display !== 'none' && el.style.display !== '' && getComputedStyle(el).display !== 'none';
      const t = document.getElementById('app-banner-title'), m = document.getElementById('app-banner-msg');
      const key = shown ? (t ? t.textContent : '') + '|' + (m ? m.textContent : '') : '';
      if (key && key !== last) window.__banners.push({ title: t ? t.textContent : '', msg: m ? m.textContent : '', at: Date.now() });
      last = key;
    };
    new MutationObserver(check).observe(el, { attributes: true, childList: true, characterData: true, subtree: true });
  });
};
const banners = (page) => page.evaluate(() => window.__banners.slice());

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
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

async function send(page, text) {
  await page.fill('#cin', text);
  await page.click('#send-btn');
  await page.waitForFunction((t) => document.getElementById('cmsgs').innerText.includes(t), text, { timeout: 10000 });
}
/** Reopen the app (as tapping its icon does) and watch the top of the screen for 8 s. */
async function reopenAndWatch(page) {
  await page.goto(J.appUrl());
  await J.homeShows(page, BAND);
  await page.waitForTimeout(8000);
  return banners(page);
}
/** Waits for a banner with this text, then 2 s more, and returns every banner seen since `from`. */
async function bannersAfter(page, from, text) {
  await page.waitForFunction(({ n, t }) => window.__banners.slice(n).some((b) => b.msg === t), { n: from, t: text }, { timeout: 15000 });
  await page.waitForTimeout(2000);
  return (await banners(page)).slice(from);
}
/** The unread count on Dana's row in Rich's Chat list (read from the screen). */
async function unreadOnRow(page, name) {
  await J.openTab(page, 'chat', '#chat-threads .chat-thread-row');
  const row = page.locator('#chat-threads .chat-member-row', { hasText: name }).first();
  return row.evaluate((r) => {
    const b = Array.from(r.querySelectorAll('div')).find((d) => /^(\d+|9\+)$/.test(d.textContent.trim()) && /rgb\(217, 38, 56\)/.test(getComputedStyle(d).backgroundColor));
    return b ? b.textContent.trim() : '';
  });
}

let rowan, dana;

test('CB1 old DMs never pop up when the app opens; new DMs and band chat still pop up once', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  rowan = await J.phone('CB-rowan', [], WATCH_BANNER, CTX);
  dana = await J.phone('CB-dana', [], null, CTX);
  await J.startBand(rowan, 'Rowan', 'rowan.cb@example.test', BAND);
  await J.join(dana, await J.inviteLink(rowan.page), 'Dana', 'dana.cb@example.test', BAND);
  await J.openTab(rowan.page, 'home', '#home-menu-btn');

  await J.openDm(dana.page, 'Rowan');
  for (const t of ['Old DM one: bring the capo', 'Old DM two: load-in at six', 'Old DM three: see you Friday']) await send(dana.page, t);
  await rowan.page.waitForTimeout(1500);

  const opening = await reopenAndWatch(rowan.page);
  assert.deepEqual(opening, [], 'no banner while the app opens: ' + JSON.stringify(opening));
  assert.equal(await unreadOnRow(rowan.page, 'Dana'), '3', 'Chat still shows the 3 unread DMs');
  await J.openTab(rowan.page, 'home', '#home-menu-btn');

  const n0 = (await banners(rowan.page)).length;
  await send(dana.page, 'Fresh DM: the van is outside');
  const fresh = await bannersAfter(rowan.page, n0, 'Fresh DM: the van is outside');
  assert.deepEqual(fresh.map((b) => [b.title, b.msg]), [['Dana', 'Fresh DM: the van is outside']]);

  await J.openBandChat(dana.page);
  const n1 = (await banners(rowan.page)).length;
  await send(dana.page, 'Band chat: soundcheck moved to 5');
  const band = await bannersAfter(rowan.page, n1, 'Band chat: soundcheck moved to 5');
  assert.deepEqual(band.map((b) => [b.title, b.msg]), [['Dana · band chat', 'Band chat: soundcheck moved to 5']]);
});

test('CB2 slow direct-message reads: still no banner on opening, and a new DM still pops up once', async () => {
  // Hold back the phone's requests that open DM threads (they name the bands/…/dms/… path) by 3 s.
  let held = 0;
  await rowan.page.route('**/google.firestore.v1.Firestore/Listen/**', async (route) => {
    const body = route.request().postData() || '';
    let text = body;
    try { text = decodeURIComponent(body.replace(/\+/g, ' ')); } catch (e) {}
    if (route.request().method() === 'POST' && text.includes('/dms/')) { held++; await new Promise((r) => setTimeout(r, 3000)); }
    return route.fallback();
  });
  const opening = await reopenAndWatch(rowan.page);
  assert.ok(held > 0, 'the DM reads were held back');
  assert.deepEqual(opening, [], 'no banner while the app opens: ' + JSON.stringify(opening));
  assert.equal(await unreadOnRow(rowan.page, 'Dana'), '4', 'the 4 unread DMs (3 old + CB1\'s fresh one) still count once the slow thread loads');
  await J.openTab(rowan.page, 'home', '#home-menu-btn');

  await J.openDm(dana.page, 'Rowan');
  const n0 = (await banners(rowan.page)).length;
  await send(dana.page, 'Fresh DM after a slow start');
  const fresh = await bannersAfter(rowan.page, n0, 'Fresh DM after a slow start');
  assert.deepEqual(fresh.map((b) => b.msg), ['Fresh DM after a slow start']);
  await rowan.page.unroute('**/google.firestore.v1.Firestore/Listen/**');
});

test('CB3 an old message merged from the original app shows in the thread and never pops up on opening', async () => {
  const bands = await listDocs(testEnv, 'bands');
  const bandId = Object.keys(bands).find((id) => bands[id].name === BAND);
  const roster = await listDocs(testEnv, `bands/${bandId}/members`);
  const rowanId = Object.keys(roster).find((id) => roster[id].name === 'Rowan');
  const danaId = Object.keys(roster).find((id) => roster[id].name === 'Dana');
  const standIn = 'r968-d', pair = [rowanId, standIn].sort().join('__');
  // SHORTCUT: admin seeding stands in for the copy script (stand-in + old DM) and the leader's merge confirm.
  await seed(testEnv, [
    [`bands/${bandId}/members/${standIn}`, { name: 'Dana', inst: 'Keys', color: '#c084fc', status: 'active', sample: true, r968Id: 7, order: 5 }],
    [`bands/${bandId}/members/${danaId}`, Object.assign({}, roster[danaId], { mergedR968: 7 })],
    [`bands/${bandId}/dms/${pair}/messages/old-merged-1`, { who: standIn, to: rowanId, txt: 'Merged old DM from the original app', time: '9:00 AM', day: 'Mon', ts: new Date(Date.now() - 3 * 86400e3) }]
  ]);
  const opening = await reopenAndWatch(rowan.page);
  assert.deepEqual(opening, [], 'no banner while the app opens: ' + JSON.stringify(opening));
  await J.openDm(rowan.page, 'Dana');
  await rowan.page.waitForFunction(() => document.getElementById('cmsgs').innerText.includes('Merged old DM from the original app'), null, { timeout: 10000 });
  assert.match(await rowan.page.innerText('#cmsgs'), /Old DM one: bring the capo/, 'old and new DMs in one thread');
});
