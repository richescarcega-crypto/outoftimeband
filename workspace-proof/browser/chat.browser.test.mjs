// Browser tests: chat and in-app sharing in private-band mode (real screens, local
// emulators, fictional bands ALPHA Crew and BRAVO Unit).
//
// Every page counts the top-level Firestore collections it touches (test build); the
// tests require zero access to the shared `messages` and `reactions` collections in
// private-band mode, and the shared collections are compared before/after.
//
// Run with: npm run test:browser

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import {
  PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, createUser,
  seed, listDocs, loadRules, composeBrowserRules
} from './emulator-helpers.mjs';
import {
  configureHarness, newMusicianPage, waitForToast, isSuccess, shot, blockedHosts, assertCleanRun,
  startWatchedPage, forbiddenSeen, openApp, visibleText
} from './app-page.mjs';
import { flyerText, flyerSendToChat } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

let testEnv, server, r968Server, browser;

const ALPHA = 'alpha-crew';
const BRAVO = 'bravo-unit';
const OOT_ROSTER = ['Jim Loughrie', 'Amy Eisenberg', 'Rich Escarcega', 'Ed Escarcega', 'Rachel Cervantes', 'Zach Dennert'];
const SHARED = ['SHARED-DECOY'];

// roster: [memberId, name, inst, color]
const ROSTER = {
  [ALPHA]: [['a1', 'Avery Alpha', 'Guitar', '#ff6b6b'], ['a2', 'Blake Alpha', 'Bass', '#06d6a0'], ['a3', 'Casey Alpha', 'Drums', '#4a9eff'], ['a9', 'Dana Both', 'Keys', '#c084fc']],
  [BRAVO]: [['b1', 'Emery Bravo', 'Vocals', '#f5c518'], ['b2', 'Finley Bravo', 'Sax', '#fb923c'], ['b9', 'Dana Both', 'Keys', '#c084fc']]
};
const USERS = {
  a1: { email: 'a1@alpha.example.test', m: [[ALPHA, 'a1', 'owner']] },
  a2: { email: 'a2@alpha.example.test', m: [[ALPHA, 'a2', 'member']] },
  a3: { email: 'a3@alpha.example.test', m: [[ALPHA, 'a3', 'member']] },
  b1: { email: 'b1@bravo.example.test', m: [[BRAVO, 'b1', 'owner']] },
  both: { email: 'dana@example.test', m: [[ALPHA, 'a9', 'member'], [BRAVO, 'b9', 'member']] }
};
const ALPHA_MARKS = ['ALPHA SETLIST', 'ALPHA Setlist', 'ALPHA Song', 'Avery Alpha', 'Blake Alpha', 'Casey Alpha', 'alpha-only hello'];
const BRAVO_MARKS = ['BRAVO SETLIST', 'BRAVO Setlist', 'BRAVO Song', 'Emery Bravo', 'Finley Bravo', 'bravo-only hello'];

function setlist(band, prefix) {
  return [`bands/${band}/setlists/set-1`, {
    id: 'set-1', name: prefix + ' Setlist', gd: '', created: 1, createdBy: 'x',
    songs: [{ id: 's1', t: prefix + ' Song One', d: '3:30', k: 'E', n: '', libId: null }, { id: 's2', t: prefix + ' Song Two', d: '4:00', k: 'A', n: '', libId: null }]
  }];
}

async function resetData(extra = []) {
  await loadRules(composeBrowserRules());
  await testEnv.clearFirestore();
  await clearAuthUsers();
  const w = [
    // Shared r968 chat decoys.
    ['messages/m1', { who: 1, to: 'band', txt: 'SHARED-DECOY band chat', time: '9:00 AM', day: 'Mon', ts: new Date(Date.now() - 7200e3) }],
    ['messages/m2', { who: 1, to: 2, txt: 'SHARED-DECOY direct message', time: '9:05 AM', day: 'Mon', ts: new Date(Date.now() - 7000e3) }],
    ['reactions/m1', { '👍': [1] }],
    ['members/SHARED-DECOY Member', { id: 77, name: 'SHARED-DECOY Member', inst: 'Kazoo', color: '#ffcc00' }],
    [`bands/${ALPHA}`, { bandId: ALPHA, name: 'ALPHA Crew', ownerUid: 'x' }],
    [`bands/${BRAVO}`, { bandId: BRAVO, name: 'BRAVO Unit', ownerUid: 'x' }],
    setlist(ALPHA, 'ALPHA'), setlist(BRAVO, 'BRAVO'),
    [`bands/${ALPHA}/events/gig-1`, { id: 'gig-1', type: 'gig', date: '2027-03-20', title: 'ALPHA Spring Show', note: 'ALPHA Hall' }],
    [`bands/${ALPHA}/gigdetails/gig-1`, { venue: 'ALPHA Hall', city: 'Alphaville' }]
  ];
  for (const [band, list] of Object.entries(ROSTER)) {
    list.forEach(([id, name, inst, color], i) => w.push([`bands/${band}/members/${id}`, { name, inst, color, status: 'active', order: i }]));
  }
  for (const u of Object.values(USERS)) {
    u.uid = await createUser(u.email);
    for (const [band, memberId, role] of u.m) {
      const name = ROSTER[band].find((r) => r[0] === memberId)[1];
      w.push([`bands/${band}/memberships/${u.uid}`, { uid: u.uid, memberId, role, status: 'active', displayName: name }]);
    }
  }
  await seed(testEnv, [...w, ...extra]);
}

async function sharedChat() {
  return { messages: await listDocs(testEnv, 'messages'), reactions: await listDocs(testEnv, 'reactions'), members: await listDocs(testEnv, 'members') };
}
const q = (band, user) => `setlists=band&band=${band}&as=${user.email}`;

async function fsTop(page) { return page.evaluate(() => Object.assign({}, window.__fsTop)); }
async function assertNoSharedChatAccess(page, label) {
  const top = await fsTop(page);
  for (const c of ['messages', 'reactions', 'members']) assert.ok(!top[c], `${label}: touched shared "${c}" (${JSON.stringify(top)})`);
}

async function openBandChat(page) {
  await page.click('#tb-chat');
  await page.waitForSelector('#chat-threads .chat-band-row', { timeout: 15000 });
  await page.locator('#chat-threads .chat-band-row .chat-thread-open').click();
  await page.waitForSelector('#chat-thread-screen', { state: 'visible' });
  await page.waitForTimeout(400);
}
async function openDmWith(page, name) {
  await page.click('#tb-chat');
  await page.waitForSelector('#chat-threads .chat-member-row', { timeout: 15000 });
  await page.locator('#chat-threads .chat-member-row', { hasText: name }).locator('.chat-thread-open').click();
  await page.waitForSelector('#chat-thread-screen', { state: 'visible' });
  await page.waitForTimeout(400);
}
async function threadRowNames(page) {
  await page.click('#tb-chat');
  await page.waitForSelector('#chat-threads .chat-thread-row', { timeout: 15000 });
  const names = Object.values(ROSTER).flat().map((r) => r[1]).concat(OOT_ROSTER);
  return page.$$eval('#chat-threads .chat-member-row', (rows, known) => rows.map((r) => known.find((n) => r.innerText.includes(n)) || r.innerText.replace(/\s+/g, ' ').trim()), names);
}
async function openSetlistShare(page) {
  await page.click('#tb-sets');
  await page.waitForSelector('#sll .slc');
  const card = page.locator('#sll .slc').first();
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
  await page.locator('.setlist-expanded-kebab').first().click();
  await page.locator('button.songs-sheet-btn', { hasText: 'Share setlist' }).click();
  await page.waitForSelector('#oot-share-pv[data-kind="setlist"]', { timeout: 5000 });   // the share preview: "SHARE ONE SETLIST"
}
async function pickShareRow(page, label) {
  // In the band app: "Send to <band> chat" / "Send to a member…" (the member list then opens as before).
  await page.locator('#oot-share-pv button', { hasText: label }).first().click();
}

// ── Setup ─────────────────────────────────────────────────────────────────
before(async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    throw new Error('Run via `npm run test:browser` so only local emulators are used.');
  }
  testEnv = await initTestEnv();
  const ports = { projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port };
  server = await startTestAppServer(ports);
  const r968Html = execFileSync('git', ['show', '41a64c9:index.html'], { cwd: REPO_ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  r968Server = await startTestAppServer({ ...ports, sourceHtml: r968Html });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});

after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (r968Server) await r968Server.close();
  if (testEnv) await testEnv.cleanup();
  if (blockedHosts.size) console.log('# blocked non-local hosts:', [...blockedHosts].sort().join(', '));
});

// ── 1. Share a setlist to band chat ───────────────────────────────────────
test('CH1 ALPHA shares a setlist to band chat: ALPHA bandmate receives it, BRAVO cannot see it', async () => {
  await resetData();
  const before = await sharedChat();
  const a1 = await startWatchedPage('CH1-a1', [...SHARED, ...BRAVO_MARKS, ...OOT_ROSTER], server.origin);
  await openApp(a1.page, q(ALPHA, USERS.a1), server.origin);
  await a1.page.waitForFunction(() => String(ME) === 'a1', null, { timeout: 15000 });
  assert.equal(await a1.page.evaluate(() => myName), 'Avery Alpha', 'identity comes from the band membership/roster');
  await openSetlistShare(a1.page);
  await pickShareRow(a1.page, 'Send to ALPHA Crew chat');
  await waitForToast(a1.page, (t) => isSuccess(t) && t.text === 'Sent to Band Chat');
  const bandMsgs = Object.values(await listDocs(testEnv, `bands/${ALPHA}/messages`));
  assert.equal(bandMsgs.length, 1);
  assert.equal(bandMsgs[0].who, 'a1');
  assert.equal(bandMsgs[0].to, 'band');
  // Band chat reads like the share preview (Rich, Dec 10): the setlist's own name first, no band title line, no ━ rule.
  assert.match(bandMsgs[0].txt, /^ALPHA Setlist · 2 songs · 7:30\n1\. ALPHA Song One/);
  assert.ok(!/━|ALPHA Crew|SETLIST/.test(bandMsgs[0].txt), 'no rule line, no band title, no ALL CAPS: ' + bandMsgs[0].txt);
  assert.equal(bandMsgs[0].shareType, 'setlist:set-1', 'the stored shareType says what it is');
  await assertNoSharedChatAccess(a1.page, 'ALPHA sender');
  assert.deepEqual(await forbiddenSeen(a1.page), []);
  await a1.ctx.close();

  const a2 = await startWatchedPage('CH1-a2', [...SHARED, ...BRAVO_MARKS, ...OOT_ROSTER], server.origin);
  await openApp(a2.page, q(ALPHA, USERS.a2), server.origin);
  await openBandChat(a2.page);
  await a2.page.waitForFunction(() => document.getElementById('cmsgs').innerText.includes('ALPHA Setlist · 2 songs'), null, { timeout: 15000 });
  const thread = await visibleText(a2.page, '#cmsgs');
  assert.match(thread, /Avery/);
  await shot(a2.page, 'ch1-a2-receives');
  await assertNoSharedChatAccess(a2.page, 'ALPHA bandmate');
  assert.deepEqual(await forbiddenSeen(a2.page), []);
  await a2.ctx.close();

  const b1 = await startWatchedPage('CH1-b1', [...SHARED, ...ALPHA_MARKS, ...OOT_ROSTER], server.origin);
  await openApp(b1.page, q(BRAVO, USERS.b1), server.origin);
  await openBandChat(b1.page);
  await b1.page.waitForTimeout(1500);
  const denied = await b1.page.evaluate(async () => {
    try { await db.collection('bands/alpha-crew/messages').get(); return 'allowed'; } catch (e) { return e.code; }
  });
  assert.equal(denied, 'permission-denied');
  await assertNoSharedChatAccess(b1.page, 'BRAVO');
  assert.deepEqual(await forbiddenSeen(b1.page), [], 'BRAVO never saw ALPHA content');
  await b1.ctx.close();
  assert.deepEqual(await sharedChat(), before, 'shared chat, reactions and members untouched');
});

// ── 2. Direct messages ────────────────────────────────────────────────────
test('CH2 share to a member: recipients are the band roster; only the two participants can read the DM', async () => {
  await resetData();
  const before = await sharedChat();
  const a1 = await startWatchedPage('CH2-a1', [...SHARED, ...BRAVO_MARKS, ...OOT_ROSTER], server.origin);
  await openApp(a1.page, q(ALPHA, USERS.a1), server.origin);
  await a1.page.waitForFunction(() => String(ME) === 'a1', null, { timeout: 15000 });
  await openSetlistShare(a1.page);
  await pickShareRow(a1.page, 'Send to a member');
  await a1.page.waitForFunction(() => /Send to/.test(document.getElementById('share-chooser-overlay').innerText), null, { timeout: 5000 });
  const recipients = await a1.page.$$eval('#share-chooser-overlay button', (bs) => bs.map((b) => b.innerText.replace(/\s+/g, ' ').trim()).filter((t) => t.length > 2));
  const names = recipients.map((r) => (r.match(/(Blake Alpha|Casey Alpha|Dana Both|Avery Alpha|[A-Z][a-z]+ [A-Z][a-z]+)/) || [])[1]).filter(Boolean);
  assert.deepEqual(names.sort(), ['Blake Alpha', 'Casey Alpha', 'Dana Both'], 'recipients: ' + JSON.stringify(recipients));
  await shot(a1.page, 'ch2-recipients');
  await a1.page.locator('#share-chooser-overlay button', { hasText: 'Blake Alpha' }).click();
  await waitForToast(a1.page, (t) => isSuccess(t) && t.text === 'Sent to Blake Alpha');
  const pair = 'a1__a2';
  const dm = Object.values(await listDocs(testEnv, `bands/${ALPHA}/dms/${pair}/messages`));
  assert.equal(dm.length, 1);
  assert.deepEqual([dm[0].who, dm[0].to], ['a1', 'a2']);
  assert.deepEqual(await listDocs(testEnv, `bands/${ALPHA}/messages`), {}, 'nothing posted to band chat');
  await assertNoSharedChatAccess(a1.page, 'sender');
  await a1.ctx.close();

  // Recipient reads it and replies through the composer.
  const a2 = await startWatchedPage('CH2-a2', [...SHARED, ...BRAVO_MARKS, ...OOT_ROSTER], server.origin);
  await openApp(a2.page, q(ALPHA, USERS.a2), server.origin);
  await openDmWith(a2.page, 'Avery Alpha');
  await a2.page.waitForFunction(() => document.getElementById('cmsgs').innerText.includes('ALPHA Setlist · 2 songs'), null, { timeout: 15000 });
  await a2.page.fill('#cin', 'alpha-only hello back');
  await a2.page.click('#send-btn');
  await a2.page.waitForFunction(() => document.getElementById('cmsgs').innerText.includes('alpha-only hello back'), null, { timeout: 15000 });
  for (let i = 0; i < 60 && Object.keys(await listDocs(testEnv, `bands/${ALPHA}/dms/${pair}/messages`)).length < 2; i++) await a2.page.waitForTimeout(150); // screen shows the local write first
  assert.equal(Object.keys(await listDocs(testEnv, `bands/${ALPHA}/dms/${pair}/messages`)).length, 2);
  await assertNoSharedChatAccess(a2.page, 'recipient');
  await a2.ctx.close();

  // A third bandmate cannot read the DM, in the app or directly.
  const a3 = await startWatchedPage('CH2-a3', [...SHARED, ...BRAVO_MARKS, ...OOT_ROSTER, 'ALPHA Setlist · 2 songs', 'alpha-only hello back'], server.origin);
  await openApp(a3.page, q(ALPHA, USERS.a3), server.origin);
  await openDmWith(a3.page, 'Avery Alpha');
  await a3.page.waitForTimeout(1200);
  await openBandChat(a3.page);
  await a3.page.waitForTimeout(800);
  const peek = await a3.page.evaluate(async () => {
    try { await db.collection('bands/alpha-crew/dms/a1__a2/messages').get(); return 'allowed'; } catch (e) { return e.code; }
  });
  assert.equal(peek, 'permission-denied');
  assert.deepEqual(await forbiddenSeen(a3.page), [], 'third bandmate never saw the DM');
  await assertNoSharedChatAccess(a3.page, 'third bandmate');
  await a3.ctx.close();
  assert.deepEqual(await sharedChat(), before);
});

// ── 3. Flyer to band chat ─────────────────────────────────────────────────
test('CH3 private bands: a saved gig flyer sent from Make flyer reaches only that band\'s chat', async () => {
  // Restored: earlier this proved Out of Time's flyer reached only the sending band. Band
  // flyers now come from the band's own editor (js/oot-band-flyer.js), with no Out of Time art.
  await resetData();
  const before = await sharedChat();
  const a1 = await newMusicianPage('CH3-a1', server.origin);
  await openApp(a1.page, q(ALPHA, USERS.a1), server.origin);
  await a1.page.waitForFunction(() => String(ME) === 'a1', null, { timeout: 15000 });
  await a1.page.click('#tb-home');
  await a1.page.waitForFunction(() => ((document.querySelector('#oot-twin .oot-pill-gig') || {}).innerText || '').includes('ALPHA'), null, { timeout: 15000 });
  await a1.page.click('#tb-cal');
  await a1.page.click('#cal-next-gig-widget');
  await a1.page.locator('#cal-drawer .cal-event-detail-card .cal-event-title').first().click();
  await a1.page.waitForSelector('#gig-detail-modal.on #r366-gig-flyer');
  await a1.page.click('#r366-gig-flyer');
  await a1.page.waitForSelector('#oot-flyer .fly-canvas');
  assert.equal(await a1.page.evaluate(() => document.getElementById('flyer-modal').classList.contains('on')), false, 'Out of Time flyer editor not opened');
  const ft = await flyerText(a1.page);
  assert.equal(ft.band, 'ALPHA Crew');
  assert.equal(ft.venue, 'ALPHA Hall');
  await a1.page.click('#oot-flyer .fly-save');
  await waitForToast(a1.page, (t) => t.text === 'Flyer saved');
  await flyerSendToChat(a1.page);
  await waitForToast(a1.page, (t) => t.text === 'Flyer posted to band chat');
  const alpha = Object.values(await listDocs(testEnv, `bands/${ALPHA}/messages`));
  assert.equal(alpha.length, 1);
  assert.equal(alpha[0].imageKind, 'flyer');
  assert.ok(String(alpha[0].image).startsWith('data:image/jpeg'), 'the saved export is posted');
  assert.equal(alpha[0].who, 'a1');
  assert.deepEqual(await listDocs(testEnv, `bands/${BRAVO}/messages`), {}, 'nothing in BRAVO');
  await assertNoSharedChatAccess(a1.page, 'flyer');
  await a1.ctx.close();
  assert.deepEqual(await sharedChat(), before);
});

// ── 4. Switching bands ────────────────────────────────────────────────────
test('CH4 switching bands clears the previous conversation, roster, identity and recipients', async () => {
  await resetData([
    [`bands/${ALPHA}/messages/x1`, { who: 'a1', to: 'band', txt: 'alpha-only hello', ts: new Date(Date.now() - 60e3) }],
    [`bands/${BRAVO}/messages/y1`, { who: 'b1', to: 'band', txt: 'bravo-only hello', ts: new Date(Date.now() - 60e3) }]
  ]);
  const s = await startWatchedPage('CH4', [...SHARED, ...BRAVO_MARKS, ...OOT_ROSTER], server.origin);
  await openApp(s.page, q(ALPHA, USERS.both), server.origin);
  await s.page.waitForFunction(() => String(ME) === 'a9', null, { timeout: 15000 });
  assert.deepEqual((await threadRowNames(s.page)).sort(), ['Avery Alpha', 'Blake Alpha', 'Casey Alpha']);
  await openBandChat(s.page);
  await s.page.waitForFunction(() => document.getElementById('cmsgs').innerText.includes('alpha-only hello'), null, { timeout: 15000 });
  assert.deepEqual(await forbiddenSeen(s.page), []);

  // Switch with the ALPHA band thread open.
  const immediately = await s.page.evaluate((m) => {
    ootSwitchBand('bravo-unit');
    window.__forbiddenSeen = []; window.__forbiddenMarkers = m;
    return { text: document.body.innerText, me: ME, members: members.length, threadOpen: getComputedStyle(document.getElementById('chat-thread-screen')).display !== 'none' };
  }, [...SHARED, ...ALPHA_MARKS, ...OOT_ROSTER]);
  assert.deepEqual(ALPHA_MARKS.filter((x) => immediately.text.includes(x)), [], 'no ALPHA text right after switching');
  assert.equal(immediately.members, 0);
  assert.equal(immediately.threadOpen, false, 'previous conversation closed');
  await s.page.waitForFunction(() => String(ME) === 'b9', null, { timeout: 15000 });
  assert.deepEqual((await threadRowNames(s.page)).sort(), ['Emery Bravo', 'Finley Bravo'], 'BRAVO recipients only');
  await openBandChat(s.page);
  await s.page.waitForFunction(() => document.getElementById('cmsgs').innerText.includes('bravo-only hello'), null, { timeout: 15000 });
  // Share-to-member picker lists BRAVO only.
  await openSetlistShare(s.page);
  await pickShareRow(s.page, 'Send to a member');
  await s.page.waitForTimeout(400);
  const pick = await visibleText(s.page, '#share-chooser-overlay');
  assert.match(pick, /Emery Bravo/);
  assert.ok(!/Alpha/.test(pick), pick);
  await s.page.evaluate(() => document.getElementById('share-chooser-overlay').remove());
  await shot(s.page, 'ch4-bravo-after-switch');
  assert.deepEqual(await forbiddenSeen(s.page), [], 'ALPHA content never appeared after switching');

  // And back.
  await s.page.evaluate((m) => { ootSwitchBand('alpha-crew'); window.__forbiddenSeen = []; window.__forbiddenMarkers = m; }, [...SHARED, ...BRAVO_MARKS, ...OOT_ROSTER]);
  await s.page.waitForFunction(() => String(ME) === 'a9', null, { timeout: 15000 });
  await openBandChat(s.page);
  await s.page.waitForFunction(() => document.getElementById('cmsgs').innerText.includes('alpha-only hello'), null, { timeout: 15000 });
  assert.deepEqual(await forbiddenSeen(s.page), [], 'BRAVO content never appeared after switching back');
  await assertNoSharedChatAccess(s.page, 'switching');
  await s.ctx.close();
});

// ── 5. Mates shows the band roster; roster edits are unavailable ──────────
test('CH5 Mates shows the band roster; roster editing is unavailable and writes nothing shared', async () => {
  await resetData();
  const before = await sharedChat();
  const s = await startWatchedPage('CH5', [...SHARED, ...OOT_ROSTER, ...BRAVO_MARKS], server.origin);
  await openApp(s.page, q(ALPHA, USERS.a1), server.origin);
  await s.page.click('#tb-band');
  await s.page.waitForFunction(() => document.getElementById('sc-band').innerText.includes('Blake Alpha'), null, { timeout: 15000 });
  const t = await visibleText(s.page, '#sc-band');
  for (const n of ['Avery Alpha', 'Blake Alpha', 'Casey Alpha', 'Dana Both']) assert.ok(t.includes(n), n);
  const r = await s.page.evaluate(async () => { try { await saveMember('Avery Alpha', { inst: 'Lute' }); return 'saved'; } catch (e) { return e.message; } });
  assert.equal(r, 'roster-edit-unavailable');
  await s.page.waitForTimeout(500);
  assert.deepEqual(await forbiddenSeen(s.page), []);
  await assertNoSharedChatAccess(s.page, 'Mates');
  await s.ctx.close();
  assert.deepEqual(await sharedChat(), before);
});

// ── CHAT-SENDER-CLOCK (Dec 30) ─────────────────────────────────────────────
// Named shortcut: the phones' clocks and time zones are set by the browser, not by a real phone's settings.
test('CH7 a message from a bandmate in another time zone, on a slow phone, shows the reader\'s own time', async () => {
  await resetData();
  const say = async (page, txt) => { await page.fill('#cin', txt); await page.click('#send-btn'); await page.waitForFunction((x) => document.getElementById('cmsgs').innerText.includes(x), txt, { timeout: 15000 }); };
  const mins = (page, txt) => page.evaluate((x) => {   // the time under one message, in minutes
    const all = [...document.querySelectorAll('#cmsgs .msg-time')];
    const el = all.find((t) => { let p = t; for (let i = 0; i < 4 && p; i++) { p = p.parentElement; if (p && p.querySelectorAll('.msg-time').length === 1 && p.innerText.includes(x)) return true; } return false; });
    const m = el && /(\d{1,2}):(\d\d)\s?([AP])M/.exec(el.innerText);
    return m ? (Number(m[1]) % 12 + (m[3] === 'P' ? 12 : 0)) * 60 + Number(m[2]) : null;
  }, txt);
  const gap = (a, b) => { const d = Math.abs(a - b); return Math.min(d, 1440 - d); };
  const nowIn = (zone) => { const m = /(\d{1,2}):(\d\d)\s?([AP])M/.exec(new Date().toLocaleTimeString('en-US', { timeZone: zone, hour: 'numeric', minute: '2-digit' })); return (Number(m[1]) % 12 + (m[3] === 'P' ? 12 : 0)) * 60 + Number(m[2]); };

  const blake = await startWatchedPage('CH7-blake', [...SHARED, ...BRAVO_MARKS], server.origin, { timezoneId: 'America/Chicago' });
  await openApp(blake.page, q(ALPHA, USERS.a2), server.origin);
  await openBandChat(blake.page);
  await say(blake.page, 'Load-in is at five.');

  const avery = await startWatchedPage('CH7-avery', [...SHARED, ...BRAVO_MARKS], server.origin, { timezoneId: 'America/Los_Angeles' });
  await avery.ctx.clock.setSystemTime(new Date(Date.now() - 3600e3));   // on the road, and an hour slow
  await openApp(avery.page, q(ALPHA, USERS.a1), server.origin);
  await openBandChat(avery.page);
  await say(avery.page, 'On my way.');

  await blake.page.waitForFunction(() => document.getElementById('cmsgs').innerText.includes('On my way.'), null, { timeout: 15000 });
  const own = await mins(blake.page, 'Load-in is at five.'), got = await mins(blake.page, 'On my way.');
  assert.ok(gap(own, nowIn('America/Chicago')) <= 3, 'Blake\'s own message: ' + own);
  assert.ok(gap(got, own) <= 3, 'Avery\'s message reads the same few minutes on Blake\'s phone, not three hours earlier: ' + got + ' / ' + own);
  // Avery's phone shows both in Avery's zone, once the server has them.
  await avery.page.waitForTimeout(1000);
  const a1 = await mins(avery.page, 'Load-in is at five.'), a2 = await mins(avery.page, 'On my way.');
  assert.ok(gap(a1, nowIn('America/Los_Angeles')) <= 3 && gap(a1, a2) <= 3, 'on Avery\'s phone, in Los Angeles time: ' + a1 + ' / ' + a2);
  // The Chats list says the same time as the message itself.
  await blake.page.click('#tb-home'); await blake.page.waitForSelector('#sc-home.on'); await blake.page.click('#tb-chat'); await blake.page.waitForSelector('#sc-chat.on');   // the tab lights first and is drawn in the next moment
  if (await blake.page.locator('#chat-thread-screen').isVisible()) await blake.page.locator('#chat-thread-screen .chat-back-btn').first().click();
  const row = await blake.page.locator('#chat-threads .chat-band-row').innerText(), rm = /(\d{1,2}):(\d\d)\s?([AP])M/.exec(row);
  assert.ok(rm && gap((Number(rm[1]) % 12 + (rm[3] === 'P' ? 12 : 0)) * 60 + Number(rm[2]), got) <= 1, 'the list: ' + row);
  await blake.ctx.close(); await avery.ctx.close();
});

// ── Legacy (r968) mode ─────────────────────────────────────────────────────
test('CL1 legacy mode: a chat message is stored and shown exactly as r968 does (shared chat)', async () => {
  const run = async (origin, label) => {
    await resetData();
    const p = await newMusicianPage(label, origin);
    await openApp(p.page, '', origin);
    await p.page.click('#tb-chat');
    await p.page.waitForSelector('#chat-threads .chat-band-row', { timeout: 15000 });
    await p.page.locator('#chat-threads .chat-band-row .chat-thread-open').click();
    await p.page.waitForSelector('#chat-thread-screen', { state: 'visible' });
    await p.page.fill('#cin', 'legacy hello');
    await p.page.click('#send-btn');
    await p.page.waitForFunction(() => document.getElementById('cmsgs').innerText.includes('legacy hello'), null, { timeout: 15000 });
    // PHOTOS-PRIVATE (Dec 24): the original app showed Jim's bundled portrait; the member portraits are no longer public
    // files, so today's page shows his initials ("JL") in its place. Everything else must match r968 exactly.
    const thread = (await visibleText(p.page, '#cmsgs')).replace(/\d{1,2}:\d{2}\s?[AP]M/g, 'T').replace(/ JL (?=Jim )/, ' ');
    // OFFLINE-SHOW (Dec 25): the phone keeps the message first and sends it a moment later, so the stored copy is read
    // once it has reached the database (up to 10 s), not in the same instant it shows in the thread.
    let rows = [];
    for (let i = 0; i < 50 && !rows.length; i++) {
      rows = Object.values(await listDocs(testEnv, 'messages')).filter((m) => m.txt === 'legacy hello');
      if (!rows.length) await p.page.waitForTimeout(200);
    }
    assert.ok(rows.length, label + ': the message reached the database');
    await p.ctx.close();
    const m = rows[0];
    return { count: rows.length, shape: Object.keys(m).sort(), who: m.who, to: m.to, thread };
  };
  const original = await run(r968Server.origin, 'CL1-r968');
  const current = await run(server.origin, 'CL1-now');
  assert.deepEqual(current, original);
  assert.equal(current.who, 2);
  assert.ok(current.thread.includes('SHARED-DECOY band chat'), 'legacy band chat shows the shared thread');
});

test('CH6 private-band pages made no push or production calls; only legacy (r968) chat tried the push worker (blocked)', () => {
  assertCleanRun({ allowLegacyPush: ['CL1-'] });
});
