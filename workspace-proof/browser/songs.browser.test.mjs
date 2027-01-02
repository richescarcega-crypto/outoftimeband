// Browser tests: song library → setlist workflow on the real Songs and Setlists
// screens, against the local Firestore + Auth emulators with made-up data.
//
// Shared r968 decoys use the same song record id, and an r968 personal-note doc
// matching the test musician's name, so any shared data reaching a private band is
// caught. The built-in 83-song starter list is also watched for on screen.
//
// Run with: npm run test:browser

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import {
  PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, createUser,
  seed, readDoc, listDocs, loadRules, composeBrowserRules
} from './emulator-helpers.mjs';
import {
  configureHarness, openEditor, editorSongIds, dragSong, waitForToast, isSuccess, isError,
  shot, blockedHosts, assertCleanRun, startWatchedPage, forbiddenSeen, openApp, visibleText
} from './app-page.mjs';
import { songMenu } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const SONGS = require(path.join(REPO_ROOT, 'js/oot-song-store.js'));

let testEnv, server, r968Server, browser;

// Built-in r968 starter songs (must never appear in a private band).
const BUILTIN = (() => {
  const html = fs.readFileSync(path.join(REPO_ROOT, 'js', 'oot-app.js'), 'utf8');   // the app code (moved out of index.html)
  const start = html.indexOf('var library=[');
  assert.ok(start >= 0, 'the starter song list is in js/oot-app.js');
  const titles = [...html.slice(start, start + 4000).matchAll(/title:"([^"]+)"/g)].map((m) => m[1]);
  return titles.slice(0, 6);
})();

// ── Made-up data ──────────────────────────────────────────────────────────
const FRESH = 'garage-sparks';
const BAND_A = 'neon-lanterns';
const BAND_B = 'velvet-static';
const SAME_ID = 1700000000777;

const SHARED_MARKERS = ['Shared Library Song', 'shared personal note', 'Shared Band Note', ...BUILTIN];
const A_MARKERS = ['Lantern Light', 'Pier Set', 'both private in A', 'Neon band note'];
const B_MARKERS = ['Copper Skyline', 'Copper Set', 'both private in B', 'Velvet band note'];

const USERS = {
  owner: { email: 'owner@garage.example.test', memberships: [[FRESH, 'gs1', 'owner']] },
  member: { email: 'member@garage.example.test', memberships: [[FRESH, 'gs2', 'member']] },
  a1: { email: 'a1@neon.example.test', memberships: [[BAND_A, 'nl3', 'member']] },
  both: { email: 'both@example.test', memberships: [[BAND_A, 'nl7', 'member'], [BAND_B, 'vs7', 'member']] }
};

function seedWrites() {
  const w = [];
  // Shared decoys (r968 collections). The shared library itself stays EMPTY so r968
  // logic would seed it — private bands must not.
  w.push([`songdetails/${SAME_ID}`, { key: 'Z', bpm: 1, notes: 'Shared Band Note' }]);
  w.push([`songpersonal/${SAME_ID}__Test_Musician`, { songId: String(SAME_ID), member: 'Test Musician', notes: 'shared personal note' }]);
  w.push([FRESH ? `bands/${FRESH}` : '', { bandId: FRESH, name: 'Garage Sparks', ownerUid: 'set-below' }]);
  for (const [bandId, title, key, bpm, setName, bandNote] of [
    [BAND_A, 'Lantern Light', 'E', 120, 'Pier Set', 'Neon band note'],
    [BAND_B, 'Copper Skyline', 'D', 96, 'Copper Set', 'Velvet band note']
  ]) {
    w.push([`bands/${bandId}`, { bandId, name: bandId, ownerUid: 'uid-' + bandId, setlistEdit: 'everyone' }]);
    w.push([`bands/${bandId}/library/${SAME_ID}`, { id: SAME_ID, title, artist: bandId }]);
    w.push([`bands/${bandId}/songdetails/${SAME_ID}`, { key, bpm, notes: bandNote }]);
    w.push([`bands/${bandId}/setlists/${setName.replace(/\s/g, '-')}`, {
      id: setName.replace(/\s/g, '-'), name: setName, gd: '', created: 1, createdBy: 'x',
      songs: [{ id: 's1', t: title, d: '', k: key, n: '', libId: SAME_ID }]
    }]);
  }
  return w;
}

async function resetData(extra = []) {
  await loadRules(composeBrowserRules());
  await testEnv.clearFirestore();
  await clearAuthUsers();
  const w = seedWrites();
  for (const u of Object.values(USERS)) {
    u.uid = await createUser(u.email);
    for (const [bandId, memberId, role] of u.memberships) {
      w.push([`bands/${bandId}/memberships/${u.uid}`, { uid: u.uid, memberId, role, status: 'active', displayName: 'Test ' + memberId }]);
    }
  }
  w.find((x) => x[0] === `bands/${FRESH}`)[1].ownerUid = USERS.owner.uid;
  // Personal notes in Band A for two different musicians on the same song.
  w.push([`bands/${BAND_A}/members/nl3/songNotes/${SAME_ID}`, { text: 'a1 private: capo 2', updatedAt: 1 }]);
  w.push([`bands/${BAND_A}/members/nl7/songNotes/${SAME_ID}`, { text: 'both private in A', updatedAt: 1 }]);
  w.push([`bands/${BAND_B}/members/vs7/songNotes/${SAME_ID}`, { text: 'both private in B', updatedAt: 1 }]);
  await seed(testEnv, [...w, ...extra]);
}

async function sharedSongs() {
  return {
    library: await listDocs(testEnv, 'library'),
    songdetails: await listDocs(testEnv, 'songdetails'),
    songpersonal: await listDocs(testEnv, 'songpersonal')
  };
}

const bandQuery = (bandId, user) => `setlists=band&band=${bandId}` + (user ? `&as=${user.email}` : '');

// ── Screen helpers ────────────────────────────────────────────────────────
async function goSongs(page) {
  await page.click('#tb-songs');
  await page.waitForSelector('#library-list .song-lib-card, #library-list .song-no-results', { timeout: 15000 });
}
/** Song rows as text, without the leading song icon (emoji). */
async function songTitles(page) {
  return page.$$eval('#library-list .song-lib-card', (rows) => rows.map((r) => r.innerText.replace(/\s+/g, ' ').trim().replace(/^[^A-Za-z0-9]+/, '')));
}
/** True when the confirm button is the topmost element at its centre (what a finger would hit). */
async function confirmOnTop(page) {
  return page.evaluate(() => {
    const ok = document.getElementById('app-confirm-ok');
    const r = ok.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!hit && (hit === ok || ok.contains(hit));
  });
}
async function openSongsMenuItem(page, label) {
  await page.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  await page.locator('.songs-sheet-btn', { hasText: label }).first().click();
}
async function addSong(page, { title, artist, key, bpm, dur, mine }) {
  await openSongsMenuItem(page, 'Add new song');
  await page.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
  await page.fill('#si-title-edit', title);
  await page.fill('#si-artist-edit', artist || '');
  await page.fill('#si-key', key || '');
  await page.fill('#si-bpm', String(bpm || ''));
  if (dur) await page.fill('#si-dur', dur);
  if (mine) { await page.click('#si-notes-tab-mine'); await page.fill('#si-notes', mine); }
  await page.click('#si-save-btn');
  await page.waitForFunction((t) => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes(t)), title, { timeout: 15000 });
}
async function openSongEditor(page, title) {
  await page.locator('#library-list .song-lib-card', { hasText: title }).first().click();
  // A private band's song title opens Song details (the editor) directly; r968 opens its links sheet → Edit Song Links.
  await page.waitForSelector('#song-info-modal.on #si-key, #song-resources-modal.on .song-resource-btn[data-kind="edit"]', { state: 'visible' });
  if (!(await page.locator('#song-info-modal.on').count())) await page.click('#song-resources-modal .song-resource-btn[data-kind="edit"]');
  await page.waitForSelector('#song-info-modal.on #si-key', { state: 'visible' });
}
async function editorValues(page) {
  const v = await page.evaluate(() => ({
    title: document.getElementById('si-title-edit').value,
    key: document.getElementById('si-key').value,
    bpm: document.getElementById('si-bpm').value,
    band: (typeof _siNotesDraft !== 'undefined' ? _siNotesDraft.band : '')
  }));
  await page.click('#si-notes-tab-mine');
  v.mine = await page.inputValue('#si-notes');
  await page.click('#si-notes-tab-band');
  return v;
}
async function closeSongEditor(page) {
  await page.evaluate(() => clM('song-info-modal'));
}
async function pickerTitles(page, setName) {
  await page.click('#tb-sets');
  await page.waitForSelector('#sll .slc, #sll [data-setlists-state]');
  const card = page.locator('#sll .slc', { hasText: setName }).first();
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
  await page.locator('.setlist-expanded-kebab').first().click();
  await page.locator('button.songs-sheet-btn', { hasText: 'Add Song to Setlist' }).click();
  await page.waitForSelector('#song-picker', { state: 'visible' });
  const titles = await page.$$eval('#picker-list > div', (rows) => rows.map((r) => r.innerText.replace(/\s+/g, ' ').trim()));
  await page.evaluate(() => hidePicker());
  return titles;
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

// ── 1. New band starts empty ──────────────────────────────────────────────
test('SG1 new band: library stays empty until a song is added; startup writes nothing to the shared library', async () => {
  await resetData();
  const before = await sharedSongs();
  assert.deepEqual(before.library, {}, 'shared library starts empty (r968 would seed it)');
  const s = await startWatchedPage('SG1', [...SHARED_MARKERS, ...A_MARKERS, ...B_MARKERS], server.origin);
  await openApp(s.page, bandQuery(FRESH, USERS.owner), server.origin);
  await goSongs(s.page);
  await s.page.waitForSelector('#library-list [data-library-state="empty"]', { timeout: 15000 });
  assert.match(await visibleText(s.page, '#library-list'), /No songs yet/);
  await s.page.waitForTimeout(3000); // give any seed or late listener time to act
  assert.equal(await s.page.locator('#library-list .song-lib-card').count(), 0);
  assert.equal(await s.page.evaluate(() => library.length), 0, 'in-memory library is empty (no built-in songs)');
  assert.deepEqual(await sharedSongs(), before, 'no writes to the shared library, details or notes');
  assert.deepEqual(await listDocs(testEnv, `bands/${FRESH}/library`), {}, 'band library still empty');
  assert.equal(await s.page.evaluate(() => localStorage.getItem('oot_library_seeded_v1')), null, 'r968 seed flag untouched');
  await shot(s.page, 'sg1-empty-library');
  assert.deepEqual(await forbiddenSeen(s.page), []);
  await s.ctx.close();
});

// ── 2. Add, edit, put on a setlist, reopen ─────────────────────────────────
test('SG2 add songs, edit key and BPM, build a setlist, reorder, and reopen both screens', async () => {
  await resetData();
  const sharedBefore = await sharedSongs();
  const s = await startWatchedPage('SG2', [...SHARED_MARKERS, ...A_MARKERS, ...B_MARKERS], server.origin);
  await openApp(s.page, bandQuery(FRESH, USERS.owner), server.origin);
  await goSongs(s.page);
  await addSong(s.page, { title: 'Midnight Ferry', artist: 'Garage Sparks', key: 'G', bpm: 118, dur: '355', mine: 'Count in slow' });
  await addSong(s.page, { title: 'Harbor Static', artist: 'Garage Sparks', key: 'C', bpm: 100 });
  // Edit key and BPM.
  await openSongEditor(s.page, 'Midnight Ferry');
  await s.page.fill('#si-key', 'A');
  await s.page.fill('#si-bpm', '124');
  await s.page.click('#si-save-btn');
  await s.page.waitForTimeout(800);
  const lib = await listDocs(testEnv, `bands/${FRESH}/library`);
  const ferry = Object.values(lib).find((x) => x.title === 'Midnight Ferry');
  const harbor = Object.values(lib).find((x) => x.title === 'Harbor Static');
  assert.ok(ferry && harbor, JSON.stringify(lib));
  const det = await readDoc(testEnv, `bands/${FRESH}/songdetails/${ferry.id}`);
  assert.equal(det.key, 'A');
  assert.equal(det.bpm, 124);
  assert.equal(det.dur, '3:55');

  // New setlist → add both songs from the picker → reorder.
  await s.page.click('#tb-sets');
  await s.page.click('#setlists-menu-btn');
  await s.page.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await s.page.fill('#r636-setlist-name', 'First Rehearsal');
  await s.page.click('#r636-create-save');
  await waitForToast(s.page, (t) => isSuccess(t) && t.text === 'Setlist created');
  await s.page.waitForSelector('#r639-empty-add-songs', { state: 'visible' });
  await s.page.click('#r639-empty-add-songs');
  await s.page.waitForSelector('#song-picker', { state: 'visible' });
  const picker = await s.page.$$eval('#picker-list > div', (rows) => rows.map((r) => r.innerText.replace(/\s+/g, ' ').trim()));
  assert.deepEqual(picker.map((t) => t.split(' ')[0]), ['Harbor', 'Midnight'], 'picker lists only this band\'s songs: ' + JSON.stringify(picker));
  await s.page.locator('#picker-list > div', { hasText: 'Midnight Ferry' }).click();
  await s.page.locator('#picker-list > div', { hasText: 'Harbor Static' }).click();
  await s.page.click('#song-picker button[onclick="addPickedSongs()"]');
  await s.page.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 2, null, { timeout: 15000 });
  await s.page.click('.setlist-edit-x-r886');
  await openEditor(s.page, 'First Rehearsal');
  const order = await dragSong(s.page, 1, 0);
  await s.page.click('#sl-save-order-icon');
  await waitForToast(s.page, (t) => isSuccess(t) && t.text === 'Setlist order saved');
  const stored = Object.values(await listDocs(testEnv, `bands/${FRESH}/setlists`)).find((x) => x.name === 'First Rehearsal');
  assert.deepEqual(stored.songs.map((x) => String(x.id)), order, 'stored order = screen order');
  const expectedTitles = stored.songs.map((x) => x.t);
  assert.deepEqual(stored.songs.map((x) => x.libId), expectedTitles.map((t) => (t === 'Midnight Ferry' ? ferry.id : harbor.id)));
  assert.equal(stored.songs.find((x) => x.t === 'Midnight Ferry').k, 'A', 'setlist copy has the edited key');
  await s.ctx.close();

  // Reopen in a fresh session.
  const r = await startWatchedPage('SG2-reopen', [...SHARED_MARKERS, ...A_MARKERS, ...B_MARKERS], server.origin);
  await openApp(r.page, bandQuery(FRESH, USERS.owner), server.origin);
  await goSongs(r.page);
  await r.page.waitForFunction(() => document.querySelectorAll('#library-list .song-lib-card').length === 2, null, { timeout: 15000 });
  const titles = await songTitles(r.page);
  assert.ok(titles[0].startsWith('Harbor Static') && titles[1].startsWith('Midnight Ferry'), JSON.stringify(titles));
  await openSongEditor(r.page, 'Midnight Ferry');
  const v = await editorValues(r.page);
  assert.deepEqual({ key: v.key, bpm: v.bpm, mine: v.mine }, { key: 'A', bpm: '124', mine: 'Count in slow' });
  await closeSongEditor(r.page);
  await r.page.click('#tb-sets'); await r.page.waitForSelector('#sc-sets.on');
  await openEditor(r.page, 'First Rehearsal');
  assert.deepEqual(await editorSongIds(r.page), order);
  const rows = await visibleText(r.page, '#ssl');
  assert.ok(rows.indexOf(expectedTitles[0]) < rows.indexOf(expectedTitles[1]), rows);
  assert.match(rows, /Midnight Ferry Garage Sparks Key A · 3:55/);
  await shot(r.page, 'sg2-reopened-setlist');
  assert.deepEqual(await forbiddenSeen(r.page), []);
  await r.ctx.close();
  assert.deepEqual(await sharedSongs(), sharedBefore, 'shared song collections untouched');
});

// ── 3. Same record id in two bands; switching; private notes ───────────────
test('SG3 two bands with the same song id: switching shows only each band\'s titles, details, notes and picker', async () => {
  await resetData();
  const sharedBefore = await sharedSongs();
  const s = await startWatchedPage('SG3', [...SHARED_MARKERS, ...B_MARKERS, 'a1 private'], server.origin);
  await openApp(s.page, bandQuery(BAND_A, USERS.both), server.origin);

  const check = async (title, key, bpm, bandNote, mine, setName, otherTitle, artist) => {
    await goSongs(s.page);
    await s.page.waitForFunction((t) => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes(t)), title, { timeout: 15000 });
    const list = await songTitles(s.page);
    assert.equal(list.length, 1, JSON.stringify(list));
    assert.ok(list[0].startsWith(title));
    await openSongEditor(s.page, title);
    const v = await editorValues(s.page);
    assert.deepEqual(v, { title, key, bpm: String(bpm), band: bandNote, mine });
    await closeSongEditor(s.page);
    const picker = await pickerTitles(s.page, setName);
    assert.deepEqual(picker, [title + ' (in set) ' + artist], 'picker: ' + JSON.stringify(picker));
    assert.ok(!picker.join(' ').includes(otherTitle));
  };

  await check('Lantern Light', 'E', 120, 'Neon band note', 'both private in A', 'Pier Set', 'Copper Skyline', BAND_A);
  // A bandmate's personal note on the same song is not readable.
  const peek = await s.page.evaluate(async (id) => {
    try { await db.doc('bands/neon-lanterns/members/nl3/songNotes/' + id).get(); return 'allowed'; } catch (e) { return e.code; }
  }, String(SAME_ID));
  assert.equal(peek, 'permission-denied');

  // Switch to Band B with Band A's song editor open.
  await goSongs(s.page);
  await openSongEditor(s.page, 'Lantern Light');
  const immediately = await s.page.evaluate((m) => {
    ootSwitchBand('velvet-static');
    window.__forbiddenSeen = []; window.__forbiddenMarkers = m;
    return document.body.innerText;
  }, [...SHARED_MARKERS, ...A_MARKERS, 'a1 private']);
  assert.deepEqual(A_MARKERS.filter((m) => immediately.includes(m)), [], 'right after switching to B');
  await check('Copper Skyline', 'D', 96, 'Velvet band note', 'both private in B', 'Copper Set', 'Lantern Light', BAND_B);
  assert.deepEqual(await forbiddenSeen(s.page), [], 'Band A text never appeared after switching');
  await shot(s.page, 'sg3-band-b-picker');

  const back = await s.page.evaluate((m) => {
    ootSwitchBand('neon-lanterns');
    window.__forbiddenSeen = []; window.__forbiddenMarkers = m;
    return document.body.innerText;
  }, [...SHARED_MARKERS, ...B_MARKERS, 'a1 private']);
  assert.deepEqual(B_MARKERS.filter((m) => back.includes(m)), [], 'right after switching back');
  await check('Lantern Light', 'E', 120, 'Neon band note', 'both private in A', 'Pier Set', 'Copper Skyline', BAND_A);
  assert.deepEqual(await forbiddenSeen(s.page), [], 'Band B text never appeared after switching back');
  assert.deepEqual(await sharedSongs(), sharedBefore);
  await s.ctx.close();
});

test('SG3b a bandmate\'s note written through the editor stays private to its author', async () => {
  await resetData();
  const a = await startWatchedPage('SG3b-a1', [...SHARED_MARKERS, ...B_MARKERS], server.origin);
  await openApp(a.page, bandQuery(BAND_A, USERS.a1), server.origin);
  await goSongs(a.page);
  await a.page.waitForSelector('#library-list .song-lib-card');
  await openSongEditor(a.page, 'Lantern Light');
  assert.equal((await editorValues(a.page)).mine, 'a1 private: capo 2');
  await a.page.click('#si-notes-tab-mine');
  await a.page.fill('#si-notes', 'a1 private: new fingering');
  await a.page.click('#si-save-btn');
  await a.page.waitForTimeout(800);
  assert.equal((await readDoc(testEnv, `bands/${BAND_A}/members/nl3/songNotes/${SAME_ID}`)).text, 'a1 private: new fingering');
  await a.ctx.close();

  const b = await startWatchedPage('SG3b-both', [...SHARED_MARKERS, ...B_MARKERS, 'a1 private'], server.origin);
  await openApp(b.page, bandQuery(BAND_A, USERS.both), server.origin);
  await goSongs(b.page);
  await b.page.waitForSelector('#library-list .song-lib-card');
  await openSongEditor(b.page, 'Lantern Light');
  const v = await editorValues(b.page);
  assert.equal(v.mine, 'both private in A');
  assert.equal(v.band, 'Neon band note', 'band notes are shared');
  assert.deepEqual(await forbiddenSeen(b.page), [], 'the other musician\'s note never appeared');
  await b.ctx.close();
});

// ── 4. Remove from setlist vs. delete from library ─────────────────────────
const FRESH_SONGS = [
  [`bands/${FRESH}/library/1700000000101`, { id: 1700000000101, title: 'Glass Harbor', artist: 'Garage Sparks' }],
  [`bands/${FRESH}/songdetails/1700000000101`, { key: 'A', bpm: 110, dur: '3:05' }],
  [`bands/${FRESH}/library/1700000000102`, { id: 1700000000102, title: 'Northbound', artist: 'Garage Sparks' }],
  [`bands/${FRESH}/songdetails/1700000000102`, { key: 'E', bpm: 132, dur: '5:00' }],
  [`bands/${FRESH}/setlists/test-set`, { id: 'test-set', name: 'Test Set', gd: '', created: 1, createdBy: 'gs1', songs: [
    { id: 'r1', t: 'Glass Harbor', d: '', k: 'A', n: '', libId: 1700000000101 },
    { id: 'r2', t: 'Northbound', d: '', k: 'E', n: '', libId: 1700000000102 }
  ] }]
];

test('SG4 "Remove from setlist" says Remove and keeps the song in the library', async () => {
  await resetData(FRESH_SONGS);
  const s = await startWatchedPage('SG4', SHARED_MARKERS, server.origin);
  await openApp(s.page, bandQuery(FRESH, USERS.owner), server.origin);
  await s.page.click('#tb-sets');
  await s.page.waitForSelector('#sll .slc');
  await s.page.locator('#sll .slc', { hasText: 'Test Set' }).first().click();
  await s.page.locator('.setlist-expanded-kebab').first().click();
  await s.page.locator('button.songs-sheet-btn', { hasText: 'Remove Song from Setlist' }).click();
  await s.page.locator('.songs-sheet-btn', { hasText: 'Glass Harbor' }).last().click();
  await s.page.waitForSelector('#app-confirm-ok', { state: 'visible' });
  await s.page.waitForTimeout(300);
  assert.ok(await confirmOnTop(s.page), 'confirm dialog is in front of the Remove Song sheet');
  assert.equal((await s.page.innerText('#app-confirm-ok')).trim(), 'Remove');
  assert.match(await s.page.innerText('#app-confirm-message'), /will not delete it from the Songs library/);
  await shot(s.page, 'sg4-remove-confirm');
  await s.page.click('#app-confirm-ok');
  await waitForToast(s.page, (t) => isSuccess(t) && t.text === 'Removed from setlist');
  assert.deepEqual((await readDoc(testEnv, `bands/${FRESH}/setlists/test-set`)).songs.map((x) => x.t), ['Northbound']);
  assert.ok(await readDoc(testEnv, `bands/${FRESH}/library/1700000000101`), 'still in the library');
  await goSongs(s.page);
  assert.ok((await songTitles(s.page)).some((t) => t.startsWith('Glass Harbor')));
  await s.ctx.close();
});

test('SG5 "Delete from library": accurate confirmation, success only after the delete, setlists keep their copy', async () => {
  await resetData(FRESH_SONGS);
  const s = await startWatchedPage('SG5', SHARED_MARKERS, server.origin);
  await openApp(s.page, bandQuery(FRESH, USERS.owner), server.origin);
  await goSongs(s.page);
  await s.page.waitForSelector('#library-list .song-lib-card');
  await openSongEditor(s.page, 'Northbound');
  await s.page.click('#si-more'); await s.page.click('.cal-ev-menu .si-delete-item');   // the song editor's ⋮ → Delete song…
  await s.page.waitForSelector('#app-confirm-ok', { state: 'visible' });
  await s.page.waitForTimeout(300); // dialog fade-in
  assert.ok(await confirmOnTop(s.page), 'confirm dialog is in front of the song editor');
  assert.equal(await s.page.innerText('#app-confirm-message'), SONGS.deleteMessage('Northbound', 1));
  assert.equal((await s.page.innerText('#app-confirm-ok')).trim(), 'Delete');
  await shot(s.page, 'sg5-delete-confirm');
  await s.page.click('#app-confirm-ok');
  const ok = await waitForToast(s.page, (t) => isSuccess(t));
  assert.equal(ok.text, 'Song deleted from library');
  assert.equal(await readDoc(testEnv, `bands/${FRESH}/library/1700000000102`), null, 'deleted from the band library');
  // What the confirmation said: the setlist keeps its copy.
  const set = await readDoc(testEnv, `bands/${FRESH}/setlists/test-set`);
  assert.deepEqual(set.songs.map((x) => x.t), ['Glass Harbor', 'Northbound']);
  await s.page.click('#tb-sets'); await s.page.waitForSelector('#sc-sets.on');
  await openEditor(s.page, 'Test Set');
  assert.match(await visibleText(s.page, '#ssl'), /Northbound/);
  await goSongs(s.page);
  assert.ok(!(await songTitles(s.page)).some((t) => t.startsWith('Northbound')));
  await s.ctx.close();
});

test('SG5b a musician isn\'t offered library delete (the rules refuse it), sees no success, and the song stays', async () => {
  await resetData(FRESH_SONGS);
  const s = await startWatchedPage('SG5b', SHARED_MARKERS, server.origin);
  await openApp(s.page, bandQuery(FRESH, USERS.member), server.origin);
  await goSongs(s.page);
  await s.page.waitForSelector('#library-list .song-lib-card');
  await openSongEditor(s.page, 'Glass Harbor');
  // No Delete song… for a musician (it used to be offered and then refused): the ⋮ has the rest.
  await songMenu(s.page);
  assert.equal(await s.page.locator('.song-menu .si-delete-item').count(), 0, 'no Delete song… for a musician');
  await s.page.click('.song-menu .songs-sheet-x');
  assert.equal(await s.page.isVisible('#si-delete-btn'), false);
  await s.page.locator('#song-info-modal.on [aria-label="Close song details"]').first().click();
  await s.page.waitForTimeout(600);
  assert.ok(!(await s.page.evaluate(() => window.__toasts.slice())).some(isSuccess), 'no success message');
  assert.ok(await readDoc(testEnv, `bands/${FRESH}/library/1700000000101`), 'song still in the library');
  await s.page.waitForFunction(() => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes('Glass Harbor')), null, { timeout: 10000 });
  await shot(s.page, 'sg5b-refused');
  await s.ctx.close();
});

// ── Legacy (r968) mode ─────────────────────────────────────────────────────
test('SL1 legacy mode: empty shared library is still seeded once, and Songs + picker match the original r968 screens', async () => {
  await resetData();
  const s = await startWatchedPage('SL1-now', [], server.origin);
  await openApp(s.page, '', server.origin);
  await goSongs(s.page);
  await s.page.waitForFunction(() => document.querySelectorAll('#library-list .song-lib-card').length > 50, null, { timeout: 15000 });
  const seeded = await listDocs(testEnv, 'library');
  assert.equal(Object.keys(seeded).length, 83, 'r968 seed still runs in legacy mode');
  const read = async (origin, label) => {
    const p = await startWatchedPage(label, [...A_MARKERS, ...B_MARKERS], origin);
    await openApp(p.page, '', origin);
    await goSongs(p.page);
    await p.page.waitForFunction(() => document.querySelectorAll('#library-list .song-lib-card').length === 83, null, { timeout: 15000 });
    const out = { songs: await songTitles(p.page) };
    await p.page.click('#tb-sets'); await p.page.waitForSelector('#sc-sets.on');
    await p.page.evaluate(() => { aSL = null; showPicker(); });
    out.picker = await p.page.$$eval('#picker-list > div', (rows) => rows.map((r) => r.innerText.replace(/\s+/g, ' ').trim()));
    assert.deepEqual(await forbiddenSeen(p.page), [], 'no band data in legacy mode');
    await p.ctx.close();
    return out;
  };
  const original = await read(r968Server.origin, 'SL1-r968');
  const current = await read(server.origin, 'SL1-now2');
  assert.deepEqual(current, original);
  await s.ctx.close();
});

test('SL2 legacy mode: delete from library uses the accurate message and reports success after the write', async () => {
  await resetData([
    ['library/1700000000201', { id: 1700000000201, title: 'Paper Comets', artist: 'Legacy' }],
    ['library/1700000000202', { id: 1700000000202, title: 'Slow Tide', artist: 'Legacy' }],
    ['setlists/legacy-set', { id: 'legacy-set', name: 'Legacy Set', gd: '', created: 1, songs: [{ id: 1.5, t: 'Paper Comets', d: '', k: '', n: '', libId: 1700000000201 }] }]
  ]);
  const s = await startWatchedPage('SL2', [...A_MARKERS, ...B_MARKERS], server.origin);
  await openApp(s.page, '', server.origin);
  await goSongs(s.page);
  await s.page.waitForFunction(() => document.querySelectorAll('#library-list .song-lib-card').length === 2, null, { timeout: 15000 });
  await openSongEditor(s.page, 'Paper Comets');
  await s.page.click('#si-more'); await s.page.click('.cal-ev-menu .si-delete-item');   // the song editor's ⋮ → Delete song…
  assert.equal(await s.page.innerText('#app-confirm-message'), SONGS.deleteMessage('Paper Comets', 1));
  await s.page.click('#app-confirm-ok');
  await waitForToast(s.page, (t) => isSuccess(t) && t.text === 'Song deleted from library');
  assert.equal(await readDoc(testEnv, 'library/1700000000201'), null);
  assert.equal((await readDoc(testEnv, 'setlists/legacy-set')).songs[0].t, 'Paper Comets', 'legacy setlist keeps its copy');
  await s.ctx.close();
});

test('SL3 legacy: r968\'s Remove Song sheet hid its confirm dialog; the current build shows it on top', async () => {
  const legacy = [
    ['library/1700000000201', { id: 1700000000201, title: 'Paper Comets', artist: 'Legacy' }],
    ['setlists/legacy-set', { id: 'legacy-set', name: 'Legacy Set', gd: '', created: 1, songs: [{ id: 1.5, t: 'Paper Comets', d: '', k: '', n: '', libId: 1700000000201 }] }]
  ];
  const run = async (origin, label) => {
    await resetData(legacy);
    const p = await startWatchedPage(label, [], origin);
    await openApp(p.page, '', origin);
    await p.page.click('#tb-sets');
    await p.page.waitForSelector('#sll .slc');
    await p.page.locator('#sll .slc', { hasText: 'Legacy Set' }).first().click();
    await p.page.locator('.setlist-expanded-kebab').first().click();
    await p.page.locator('button.songs-sheet-btn', { hasText: 'Remove Song from Setlist' }).click();
    await p.page.locator('.songs-sheet-btn', { hasText: 'Paper Comets' }).last().click();
    await p.page.waitForSelector('#app-confirm-ok', { state: 'visible' });
    await p.page.waitForTimeout(300);
    const out = { onTop: await confirmOnTop(p.page), label: (await p.page.innerText('#app-confirm-ok')).trim() };
    await shot(p.page, label);
    await p.ctx.close();
    return out;
  };
  assert.deepEqual(await run(r968Server.origin, 'sl3-r968-confirm-hidden'), { onTop: false, label: 'DELETE' }, 'r968: confirm hidden behind the sheet, labelled DELETE');
  assert.deepEqual(await run(server.origin, 'sl3-now-confirm-visible'), { onTop: true, label: 'Remove' });
});

test('SL4 legacy: r968\'s song editor dropped the band note and missed MINE taps; the current build shows both notes', async () => {
  const legacy = [
    ['library/1700000000301', { id: 1700000000301, title: 'Northern Lights', artist: 'Legacy' }],
    ['songdetails/1700000000301', { key: 'B', bpm: 90, notes: 'Band: watch the stop at bar 16' }],
    ['songpersonal/1700000000301__Test_Musician', { songId: '1700000000301', member: 'Test Musician', notes: 'Mine: breathe before chorus' }]
  ];
  const run = async (origin, label) => {
    await resetData(legacy);
    // Phone-like touch input.
    const p = await startWatchedPage(label, [], origin, { hasTouch: true, isMobile: true });
    await openApp(p.page, '', origin);
    await p.page.tap('#tb-songs');
    await p.page.waitForFunction(() => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes('Northern Lights')), null, { timeout: 15000 });
    await p.page.locator('#library-list .song-lib-card', { hasText: 'Northern Lights' }).first().tap();
    await p.page.locator('#song-resources-modal .song-resource-btn[data-kind="edit"]').tap();
    await p.page.waitForSelector('#song-info-modal.on #si-key', { state: 'visible' });
    const band = await p.page.inputValue('#si-notes');
    await p.page.locator('#si-notes-tab-mine').tap();
    await p.page.waitForTimeout(200);
    const mine = await p.page.inputValue('#si-notes');
    await p.ctx.close();
    return { band, mine };
  };
  assert.deepEqual(await run(r968Server.origin, 'SL4-r968'), { band: '', mine: '' }, 'r968: band note blank on open, MINE tap missed');
  assert.deepEqual(await run(server.origin, 'SL4-now'), { band: 'Band: watch the stop at bar 16', mine: 'Mine: breathe before chorus' });
});

test('SG6 no production or push-worker traffic, and no page errors', () => {
  assertCleanRun();
});
