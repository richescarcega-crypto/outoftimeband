// Browser story CHAT-READ-PERSIST (Rich's Dec 12 live-app report, Android): the red unread badges on direct-message
// rows cleared once he read each conversation, but every time he closed and reopened the app they all came back.
// Band Chat stayed clear. Cause: the phone saved "read up to" for every thread, but on start-up it only restored the
// marks for Band Chat and for bandmates already loaded — and the roster loads after that, so every direct-message
// thread came back with no mark and counted its whole history as unread again.
//
// CR1 Rich starts a band; Dana and Sam join (real sign-up and invitation screens, three phones). Dana sends Rich four
//     DMs, Sam three. Rich opens Chat: Dana 4, Sam 3. He reads each: both clear. He closes and reopens the app: no
//     badges on either row and no dot on the Chat tab. Dana sends one more: Dana shows 1, Sam stays clear.
// CR2 Cold start where the roster arrives late (Rich's roster reads held back 3 s on the network): after reading
//     Dana's new message, reopening shows no badges either.
// CR3 Dana's original-app stand-in (merged into her account) sent Rich an old DM: Dana's row counts it; opening the
//     conversation clears it and it stays clear after reopening.
// CR4 A phone whose clock runs 2 minutes behind the server, and whose "seen" receipts never reach the server (so the
//     per-phone read mark alone has to hold): Dana sends one more, Rich reads it, reopens: no badge.
//
// Shortcuts (named, per CLAUDE.md): `?accounts=1`, the emulator test build (auth + Firestore emulators, injected
// emulator config); phones emulated with Playwright; CR2 delays the phone's own roster reads (page.route); CR3 seeds
// the stand-in, its merge mark and its old message with admin access (the copy script and the leader's confirm write
// those in real life); CR4 sets the phone's clock back with an init script and blocks its Firestore writes while the
// conversation is open (page.route). Badges are read from the screen; the app's own code is never called.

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
const BAND = 'Fictional Night Owls';
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };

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
/** The unread number on a bandmate's row in the Chat list ('' when none), read from the screen. */
async function unreadOnRow(page, name) {
  await J.openTab(page, 'chat', '#chat-threads .chat-thread-row');
  const row = page.locator('#chat-threads .chat-member-row', { hasText: name }).first();
  await row.waitFor();
  return row.evaluate((r) => {
    const b = Array.from(r.querySelectorAll('div')).find((d) => /^(\d+|9\+)$/.test(d.textContent.trim()) && /rgb\(217, 38, 56\)/.test(getComputedStyle(d).backgroundColor));
    return b ? b.textContent.trim() : '';
  });
}
/** Waits until a row shows this badge (messages arrive over the network). */
async function rowShows(page, name, want, timeout = 15000) {
  const end = Date.now() + timeout;
  let got;
  while (Date.now() < end) { got = await unreadOnRow(page, name); if (got === want) return got; await page.waitForTimeout(400); }
  return got;
}
const chatTabDot = (page) => page.locator('#tb-chat .tact-dot').count();
async function readConversation(page, name, lastText) {
  await J.openDm(page, name);
  await page.waitForFunction((t) => document.getElementById('cmsgs').innerText.includes(t), lastText, { timeout: 10000 });
  await page.waitForTimeout(1200);
  await page.click('#chat-thread-screen .chat-back-btn');
  await page.waitForSelector('#chat-threads .chat-thread-row', { state: 'visible' });
}
/** Close and reopen the app (as swiping it away and tapping its icon does), then let every thread load. */
async function reopen(page) {
  await page.goto(J.appUrl());
  await J.homeShows(page, BAND);
  await page.waitForTimeout(4000);
}

let rich, dana, sam;

test('CR1 read DMs stay read after closing and reopening the app; a new DM shows 1', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  rich = await J.phone('CR-rich', [], null, CTX);
  dana = await J.phone('CR-dana', [], null, CTX);
  sam = await J.phone('CR-sam', [], null, CTX);
  await J.startBand(rich, 'Rich', 'rich.cr@example.test', BAND);
  await J.join(dana, await J.inviteLink(rich.page), 'Dana', 'dana.cr@example.test', BAND);
  await J.join(sam, await J.inviteLink(rich.page), 'Sam', 'sam.cr@example.test', BAND);
  await J.openTab(rich.page, 'home', '#home-menu-btn');

  await J.openDm(dana.page, 'Rich');
  for (const t of ['Dana 1: capo', 'Dana 2: load-in at six', 'Dana 3: black shirts', 'Dana 4: see you Friday']) await send(dana.page, t);
  await J.openDm(sam.page, 'Rich');
  for (const t of ['Sam 1: tuner?', 'Sam 2: van at five', 'Sam 3: thanks']) await send(sam.page, t);

  assert.equal(await rowShows(rich.page, 'Dana', '4'), '4', 'Dana: 4 unread');
  assert.equal(await rowShows(rich.page, 'Sam', '3'), '3', 'Sam: 3 unread');

  await readConversation(rich.page, 'Dana', 'Dana 4: see you Friday');
  await readConversation(rich.page, 'Sam', 'Sam 3: thanks');
  assert.equal(await unreadOnRow(rich.page, 'Dana'), '', 'Dana clears once read');
  assert.equal(await unreadOnRow(rich.page, 'Sam'), '', 'Sam clears once read');

  await reopen(rich.page);
  assert.equal(await chatTabDot(rich.page), 0, 'no dot on the Chat tab after reopening');
  assert.equal(await unreadOnRow(rich.page, 'Dana'), '', 'Dana stays clear after reopening');
  assert.equal(await unreadOnRow(rich.page, 'Sam'), '', 'Sam stays clear after reopening');

  await J.openTab(rich.page, 'home', '#home-menu-btn');
  await send(dana.page, 'Dana 5: one more thing');
  await rich.page.waitForFunction(() => document.querySelectorAll('#tb-chat .tact-dot').length > 0, null, { timeout: 15000 });
  assert.equal(await rowShows(rich.page, 'Dana', '1'), '1', 'the new DM shows 1');
  assert.equal(await unreadOnRow(rich.page, 'Sam'), '', 'Sam still clear');
});

test('CR2 cold start with the roster arriving late: read conversations stay clear', async () => {
  await readConversation(rich.page, 'Dana', 'Dana 5: one more thing');
  let held = 0;
  await rich.page.route('**/google.firestore.v1.Firestore/Listen/**', async (route) => {
    const body = route.request().postData() || '';
    let text = body;
    try { text = decodeURIComponent(body.replace(/\+/g, ' ')); } catch (e) {}
    if (route.request().method() === 'POST' && /\/members\b/.test(text)) { held++; await new Promise((r) => setTimeout(r, 3000)); }
    return route.fallback();
  });
  await reopen(rich.page);
  await rich.page.waitForTimeout(3000);
  assert.ok(held > 0, 'the roster reads were held back');
  assert.equal(await chatTabDot(rich.page), 0, 'no dot on the Chat tab');
  assert.equal(await unreadOnRow(rich.page, 'Dana'), '', 'Dana clear');
  assert.equal(await unreadOnRow(rich.page, 'Sam'), '', 'Sam clear');
  await rich.page.unroute('**/google.firestore.v1.Firestore/Listen/**');
});

test('CR3 an old DM from Dana\'s merged original-app stand-in: counted on her row, cleared by opening, stays clear', async () => {
  const bands = await listDocs(testEnv, 'bands');
  const bandId = Object.keys(bands).find((id) => bands[id].name === BAND);
  const roster = await listDocs(testEnv, `bands/${bandId}/members`);
  const richId = Object.keys(roster).find((id) => roster[id].name === 'Rich');
  const danaId = Object.keys(roster).find((id) => roster[id].name === 'Dana');
  const standIn = 'r968-d', pair = [richId, standIn].sort().join('__');
  // SHORTCUT: admin seeding stands in for the copy script (stand-in + old DM) and the leader's merge confirm.
  await seed(testEnv, [
    [`bands/${bandId}/members/${standIn}`, { name: 'Dana', inst: 'Keys', color: '#c084fc', status: 'active', sample: true, r968Id: 7, order: 5 }],
    [`bands/${bandId}/members/${danaId}`, Object.assign({}, roster[danaId], { mergedR968: 7 })],
    [`bands/${bandId}/dms/${pair}/messages/old-merged-1`, { who: standIn, to: richId, txt: 'Merged old DM from the original app', time: '9:00 AM', day: 'Mon', ts: new Date(Date.now() + 60e3) }]
  ]);
  await reopen(rich.page);
  assert.equal(await rowShows(rich.page, 'Dana', '1'), '1', 'the stand-in\'s message counts on Dana\'s row');
  await readConversation(rich.page, 'Dana', 'Merged old DM from the original app');
  assert.equal(await unreadOnRow(rich.page, 'Dana'), '', 'cleared by opening Dana\'s conversation');
  await reopen(rich.page);
  assert.equal(await unreadOnRow(rich.page, 'Dana'), '', 'still clear after reopening');
  assert.equal(await chatTabDot(rich.page), 0, 'no dot on the Chat tab');
});

test('CR4 clock 2 minutes behind and no "seen" receipts reaching the server: the phone\'s own read mark holds', async () => {
  // SHORTCUT: the phone's clock is set back 2 minutes (a slow Android clock).
  await rich.page.addInitScript(() => { const real = Date.now.bind(Date); Date.now = () => real() - 120000; });
  await reopen(rich.page);
  await send(dana.page, 'Dana 6: clock check');
  assert.equal(await rowShows(rich.page, 'Dana', '1'), '1', 'the new DM shows 1');
  // SHORTCUT: every write from Rich's phone is dropped while he reads (so no "seen by Rich" reaches the server).
  let blocked = 0;
  await rich.page.route('**/google.firestore.v1.Firestore/Write/**', (route) => { blocked++; return route.abort(); });
  await readConversation(rich.page, 'Dana', 'Dana 6: clock check');
  assert.equal(await unreadOnRow(rich.page, 'Dana'), '', 'clear once read');
  const bands = await listDocs(testEnv, 'bands');
  const bandId = Object.keys(bands).find((id) => bands[id].name === BAND);
  const roster = await listDocs(testEnv, `bands/${bandId}/members`);
  const richId = Object.keys(roster).find((id) => roster[id].name === 'Rich');
  // Dana's account, not her original-app stand-in (CR3 seeds one also named Dana; which comes first depended on the random uid).
  const danaId = Object.keys(roster).find((id) => roster[id].name === 'Dana' && !roster[id].sample);
  // Dana's own write can land a moment after Rich's screen shows it (CI): wait for it on the server before reading it.
  let m6;
  for (let i = 0; i < 50 && !m6; i++) {
    const dms = await listDocs(testEnv, `bands/${bandId}/dms/${[richId, danaId].sort().join('__')}/messages`);
    m6 = Object.values(dms).find((m) => m.txt === 'Dana 6: clock check');
    if (!m6) await new Promise((r) => setTimeout(r, 200));
  }
  assert.ok(m6, 'Dana\'s message is on the server');
  assert.ok(!(m6.seenBy || []).includes(richId), 'no seen receipt reached the server');
  await reopen(rich.page);
  assert.equal(await unreadOnRow(rich.page, 'Dana'), '', 'still clear after reopening');
  assert.equal(await chatTabDot(rich.page), 0, 'no dot on the Chat tab');
  await rich.page.unroute('**/google.firestore.v1.Firestore/Write/**');
});
