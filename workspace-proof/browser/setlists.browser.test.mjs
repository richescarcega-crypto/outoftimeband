// Browser tests: the real Out of Time Setlists screen (index.html) against the
// local Firestore + Auth emulators, with made-up data.
//
// Run with: npm run test:browser   (starts the emulators, runs this file, stops them)
//
// Every request the page makes to anything other than 127.0.0.1 is blocked and
// recorded; the suite fails if the page tries to reach any Firebase/Google
// production endpoint or the push worker.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import {
  PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, createUser,
  seed, readDoc, listDocs, loadRules, composeBrowserRules
} from './emulator-helpers.mjs';
import {
  configureHarness, newMusicianPage, openSetlists, cardTexts, openEditor, editorSongIds,
  dragSong, toasts, waitForToast, isSuccess, isError, shot, blockedHosts, assertCleanRun
} from './app-page.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

let testEnv, server, browser;

// ── Made-up data ──────────────────────────────────────────────────────────
const LEGACY_SET_ID = '1700000000001';
const LEGACY_GIG_ID = '1700000000500';
const legacySongs = [
  { id: 1700000000101.5, t: 'Paper Comets', d: '3:30', k: 'G', n: 'Open with this', libId: null },
  { id: 1700000000102.5, t: 'Slow Tide', d: '4:10', k: 'D', n: '', libId: null },
  { id: 1700000000103.5, t: 'Glass Harbor', d: '3:05', k: 'A', n: '', libId: null },
  { id: 1700000000104.5, t: 'Northbound', d: '5:00', k: 'E', n: 'Extended outro', libId: null }
];
// Exactly what r968 writes: the whole setlist object including its id (numeric when created in-app).
const legacySetlist = { id: 1700000000001, name: 'Saturday at the Lakehouse', gd: '', songs: legacySongs, created: 1700000000001, linkedGigId: LEGACY_GIG_ID };
const legacyGig = { id: 1700000000500, type: 'gig', date: '2026-12-12', title: 'Lakehouse Gig', note: 'Cedar Lake Pavilion' };
const legacyCanary = { id: 'legacy-canary', name: 'SHARED COLLECTION CANARY', gd: '', songs: [{ id: 1, t: 'Should never show in band mode', d: '', k: '', n: '', libId: null }], created: 1 };

const BAND_A = 'neon-lanterns';
const BAND_B = 'velvet-static';
const bandASongs = [
  { id: 's1', t: 'Lantern Light', d: '3:40', k: 'E', n: '', libId: null },
  { id: 's2', t: 'Harbor Static', d: '4:05', k: 'A', n: '', libId: null },
  { id: 's3', t: 'Midnight Ferry', d: '3:55', k: 'G', n: '', libId: null },
  { id: 's4', t: 'Last Call', d: '4:30', k: 'C', n: '', libId: null }
];
const bandASetlist = { id: 'nl-set-1', name: 'Friday at the Pier', gd: '', songs: bandASongs, created: 1700000000000, linkedGigId: 'gig-nl-1', createdBy: 'nl1' };
const bandBSongs = [
  { id: 'v1', t: 'Copper Skyline', d: '3:15', k: 'D', n: '', libId: null },
  { id: 'v2', t: 'Velvet Hours', d: '3:50', k: 'F', n: '', libId: null },
  { id: 'v3', t: 'Static Bloom', d: '4:20', k: 'B', n: '', libId: null }
];
const bandBSetlist = { id: 'vs-set-1', name: 'Spring Showcase', gd: '', songs: bandBSongs, created: 1700000000000, createdBy: 'vs1' };

const USERS = {
  a1: { email: 'a1@neon.example.test', bandId: BAND_A, memberId: 'nl3', name: 'Blake Rivers' },
  a2: { email: 'a2@neon.example.test', bandId: BAND_A, memberId: 'nl4', name: 'Casey Moon' },
  b1: { email: 'b1@velvet.example.test', bandId: BAND_B, memberId: 'vs2', name: 'Emery Vale' }
};

async function resetData() {
  await loadRules(composeBrowserRules());
  await testEnv.clearFirestore();
  await clearAuthUsers();
  const writes = [
    [`setlists/${LEGACY_SET_ID}`, legacySetlist],
    [`events/${LEGACY_GIG_ID}`, legacyGig],
    ['setlists/legacy-canary', legacyCanary],
    // The seeded musicians edit setlists: both bands let everyone edit them (SETLIST-MEMBER-EDIT; off is SME1's case).
    [`bands/${BAND_A}`, { bandId: BAND_A, name: 'The Neon Lanterns', ownerUid: 'uid-nl-owner', membersEditSetlists: true }],
    [`bands/${BAND_B}`, { bandId: BAND_B, name: 'Velvet Static', ownerUid: 'uid-vs-owner', membersEditSetlists: true }],
    [`bands/${BAND_A}/setlists/${bandASetlist.id}`, bandASetlist],
    [`bands/${BAND_B}/setlists/${bandBSetlist.id}`, bandBSetlist]
  ];
  for (const u of Object.values(USERS)) {
    u.uid = await createUser(u.email);
    writes.push([`bands/${u.bandId}/memberships/${u.uid}`, { uid: u.uid, memberId: u.memberId, role: 'member', status: 'active', displayName: u.name }]);
  }
  await seed(testEnv, writes);
}

const idsOf = (songs) => songs.map((s) => String(s.id));


// ── Setup ─────────────────────────────────────────────────────────────────
before(async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    throw new Error('Run via `npm run test:browser` so only local emulators are used.');
  }
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});

after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
  if (blockedHosts.size) console.log('# blocked non-local hosts:', [...blockedHosts].sort().join(', '));
});

// ── 1. r968 format: reorder, save, reopen ─────────────────────────────────
test('B1 r968 format: reorder, save and reopen keeps order and linked gig', async () => {
  await resetData();
  const { ctx, page } = await newMusicianPage('B1');
  await openSetlists(page);
  const legacyCards = await cardTexts(page);
  assert.equal(legacyCards.filter((n) => n.includes('Saturday at the Lakehouse')).length, 1);
  assert.match(await page.locator('#sll .slc', { hasText: 'Saturday at the Lakehouse' }).innerText(), /Lakehouse Gig/);

  await openEditor(page, 'Saturday at the Lakehouse');
  assert.deepEqual(await editorSongIds(page), idsOf(legacySongs));
  const reordered = await dragSong(page, 0, 2);
  const expectedIds = [legacySongs[1], legacySongs[2], legacySongs[0], legacySongs[3]].map((s) => String(s.id));
  assert.deepEqual(reordered, expectedIds);
  await page.click('#sl-save-order-icon');
  await waitForToast(page, (t) => isSuccess(t) && t.text === 'Setlist order saved');
  await shot(page, 'b1-saved');

  // Stored document: still the r968 shape, songs reordered, nothing else changed.
  const stored = await readDoc(testEnv, `setlists/${LEGACY_SET_ID}`);
  assert.deepEqual(stored, { ...legacySetlist, songs: [legacySongs[1], legacySongs[2], legacySongs[0], legacySongs[3]] });
  assert.equal(typeof stored.id, 'number', 'r968 numeric id kept as a number');
  assert.equal(stored.linkedGigId, LEGACY_GIG_ID);
  assert.ok(!('createdBy' in stored) && !('updatedBy' in stored), 'legacy mode must not add workspace fields');
  assert.deepEqual(Object.keys(await listDocs(testEnv, `bands/${BAND_A}/setlists`)).sort(), ['nl-set-1'], 'legacy mode wrote nothing to band workspaces');
  await ctx.close();

  // Reopen in a fresh session.
  const second = await newMusicianPage('B1-reopen');
  await openSetlists(second.page);
  assert.match(await second.page.locator('#sll .slc', { hasText: 'Saturday at the Lakehouse' }).innerText(), /Lakehouse Gig/);
  await openEditor(second.page, 'Saturday at the Lakehouse');
  assert.deepEqual(await editorSongIds(second.page), expectedIds);
  await second.page.click('#sl-save-order-icon'); // finish reorder mode, back to the list
  await waitForToast(second.page, (t) => isSuccess(t) && t.text === 'Setlist order saved');
  // The normal editor (outside reorder mode) shows the linked-gig selector.
  await second.page.evaluate((id) => { opSL(id); }, LEGACY_SET_ID);
  assert.equal(await second.page.locator('#sl-linked-gig').inputValue(), LEGACY_GIG_ID);
  assert.deepEqual(await readDoc(testEnv, `setlists/${LEGACY_SET_ID}`), stored, 'reopen + finish did not change the stored setlist');
  await shot(second.page, 'b1-reopened');
  await second.ctx.close();
});

// ── 2. Band A: one musician edits, another sees it ─────────────────────────
test('B2 private band: Band A edit is visible to a second Band A musician after reopening', async () => {
  await resetData();
  const a1 = await newMusicianPage('B2-a1');
  await openSetlists(a1.page, `setlists=band&band=${BAND_A}&as=${USERS.a1.email}`);
  const aCards = await cardTexts(a1.page);
  assert.equal(aCards.length, 1, 'only Band A setlists: ' + JSON.stringify(aCards));
  assert.match(aCards[0], /^Friday at the Pier/);
  await openEditor(a1.page, 'Friday at the Pier');
  const reordered = await dragSong(a1.page, 3, 0);
  const expectedIds = ['s4', 's1', 's2', 's3'];
  assert.deepEqual(reordered, expectedIds);
  await a1.page.click('#sl-save-order-icon');
  await waitForToast(a1.page, (t) => isSuccess(t) && t.text === 'Setlist order saved');
  await shot(a1.page, 'b2-a1-saved');
  await a1.ctx.close();

  const stored = await readDoc(testEnv, `bands/${BAND_A}/setlists/nl-set-1`);
  assert.deepEqual(idsOf(stored.songs), expectedIds);
  assert.equal(stored.linkedGigId, 'gig-nl-1');
  assert.equal(stored.createdBy, 'nl1', 'creator preserved');
  assert.equal(stored.updatedBy, USERS.a1.memberId);
  assert.deepEqual(await readDoc(testEnv, 'setlists/legacy-canary'), legacyCanary, 'shared collection untouched');
  assert.deepEqual(Object.keys(await listDocs(testEnv, 'setlists')).sort(), [LEGACY_SET_ID, 'legacy-canary'].sort(), 'no writes to the shared collection');

  const a2 = await newMusicianPage('B2-a2');
  await openSetlists(a2.page, `setlists=band&band=${BAND_A}&as=${USERS.a2.email}`);
  await openEditor(a2.page, 'Friday at the Pier');
  assert.deepEqual(await editorSongIds(a2.page), expectedIds);
  await shot(a2.page, 'b2-a2-sees-change');
  await a2.ctx.close();
});

// ── 3. Band B: Band A stays private, Band B works ──────────────────────────
test('B3 private band: Band B cannot see Band A setlists and can use its own', async () => {
  await resetData();
  const b1 = await newMusicianPage('B3-b1');
  await openSetlists(b1.page, `setlists=band&band=${BAND_B}&as=${USERS.b1.email}`);
  const names = await cardTexts(b1.page);
  assert.equal(names.length, 1, 'only Band B setlists: ' + JSON.stringify(names));
  assert.match(names[0], /^Spring Showcase/);
  assert.ok(!names.some((n) => /Friday at the Pier|CANARY/.test(n)));

  // Direct attempt from the Band B page against Band A's data is denied by the rules.
  const direct = await b1.page.evaluate(async () => {
    const out = {};
    try { await db.doc('bands/neon-lanterns/setlists/nl-set-1').get(); out.read = 'allowed'; } catch (e) { out.read = e.code; }
    try { await db.doc('bands/neon-lanterns/setlists/nl-set-1').set({ name: 'x', songs: [], createdBy: 'vs2' }); out.write = 'allowed'; } catch (e) { out.write = e.code; }
    return out;
  });
  assert.deepEqual(direct, { read: 'permission-denied', write: 'permission-denied' });

  // Band B uses its own setlist.
  await openEditor(b1.page, 'Spring Showcase');
  const reordered = await dragSong(b1.page, 0, 2);
  assert.deepEqual(reordered, ['v2', 'v3', 'v1']);
  await b1.page.click('#sl-save-order-icon');
  await waitForToast(b1.page, (t) => isSuccess(t) && t.text === 'Setlist order saved');
  assert.deepEqual(idsOf((await readDoc(testEnv, `bands/${BAND_B}/setlists/vs-set-1`)).songs), ['v2', 'v3', 'v1']);
  assert.deepEqual(idsOf((await readDoc(testEnv, `bands/${BAND_A}/setlists/nl-set-1`)).songs), idsOf(bandASongs), 'Band A unchanged');
  await shot(b1.page, 'b3-b1-own-band');
  await b1.ctx.close();
});

test('B3b private band: opening Band A as a Band B musician shows an error, never the shared collection', async () => {
  await resetData();
  const b1 = await newMusicianPage('B3b-b1');
  await openSetlists(b1.page, `setlists=band&band=${BAND_A}&as=${USERS.b1.email}`);
  const state = b1.page.locator('#sll [data-setlists-state="error"]');
  await state.waitFor({ timeout: 15000 });
  assert.match(await state.innerText(), /not a member/i);
  assert.equal(await b1.page.locator('#sll .slc').count(), 0, 'no setlists shown — no fallback to the shared collection');
  await shot(b1.page, 'b3b-wrong-band');
  await b1.ctx.close();
});

test('B3c private band: signed-out visitor sees an error, never the shared collection', async () => {
  await resetData();
  const v = await newMusicianPage('B3c-visitor');
  await openSetlists(v.page, `setlists=band&band=${BAND_A}`);
  const state = v.page.locator('#sll [data-setlists-state="error"]');
  await state.waitFor({ timeout: 20000 });
  assert.match(await state.innerText(), /sign in/i);
  assert.equal(await v.page.locator('#sll .slc').count(), 0);
  await v.ctx.close();
});

// ── 4. Failed saves show an error and never report success ─────────────────
test('B4a private band: a denied save shows an error, no success, and writes nothing anywhere', async () => {
  await resetData();
  const a1 = await newMusicianPage('B4a-a1');
  await openSetlists(a1.page, `setlists=band&band=${BAND_A}&as=${USERS.a1.email}`);
  await openEditor(a1.page, 'Friday at the Pier');

  // Server-side change while the screen is open: this musician is removed from the band.
  await seed(testEnv, [[`bands/${BAND_A}/memberships/${USERS.a1.uid}`, { uid: USERS.a1.uid, memberId: USERS.a1.memberId, role: 'member', status: 'removed', displayName: USERS.a1.name }]]);

  await dragSong(a1.page, 3, 0);
  await a1.page.click('#sl-save-order-icon');
  const err = await waitForToast(a1.page, (t) => isError(t));
  assert.match(err.text, /^Not saved/);
  await a1.page.waitForTimeout(1500); // give any late success message a chance to appear
  const all = await toasts(a1.page);
  assert.ok(!all.some(isSuccess), 'no success message after a failed save: ' + JSON.stringify(all));
  await shot(a1.page, 'b4a-denied');

  assert.deepEqual(idsOf((await readDoc(testEnv, `bands/${BAND_A}/setlists/nl-set-1`)).songs), idsOf(bandASongs), 'band setlist unchanged');
  assert.deepEqual(await listDocs(testEnv, 'setlists'), { [LEGACY_SET_ID]: legacySetlist, 'legacy-canary': legacyCanary }, 'no fallback write to the shared collection');
  await a1.ctx.close();
});

test('B4b r968 format: a denied save shows an error and the screen returns to the saved order', async () => {
  await resetData();
  const p = await newMusicianPage('B4b');
  await openSetlists(p.page);
  await openEditor(p.page, 'Saturday at the Lakehouse');
  await loadRules(composeBrowserRules({ legacySetlistWrites: false }));
  try {
    await dragSong(p.page, 0, 3);
    const err = await waitForToast(p.page, (t) => isError(t));
    assert.match(err.text, /^Not saved/);
    await p.page.click('#sl-save-order-icon');
    await p.page.waitForTimeout(2000);
    const all = await toasts(p.page);
    assert.ok(!all.some(isSuccess), 'no success message after a failed save: ' + JSON.stringify(all));
    assert.deepEqual(await readDoc(testEnv, `setlists/${LEGACY_SET_ID}`), legacySetlist, 'stored setlist unchanged');
    // Reopen: the screen shows the last saved order, not the failed edit.
    await p.page.evaluate((id) => { opSL(id); }, LEGACY_SET_ID);
    assert.deepEqual(await editorSongIds(p.page), idsOf(legacySongs));
    await shot(p.page, 'b4b-denied');
  } finally {
    await loadRules(composeBrowserRules());
    await p.ctx.close();
  }
});

// ── Whole-run checks ──────────────────────────────────────────────────────
test('B5 no production or push-worker traffic, and no page errors', () => {
  assertCleanRun();
});
