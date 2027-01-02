// SONG-PAGE-OLD-FACTS (Dec 31): Save on a song's page writes only what that person changed.
//   SV1 A tempo half typed in Songs, a key saved from a setlist, Songs opened while the app still holds the old key: saving the tempo leaves the new key.
//   SV2 A bandmate changes the key while a tempo is being typed, on a tablet and on a phone: both changes are there for everyone.
//   SV3 Both change the same box: yours is saved and you're told theirs, also when yours waited in Songs. Both add to the band notes: both stay.
//   SV4 What Save always did still works: a box emptied, a private note, a link.
// Shortcuts a customer can't take: emulator accounts and the lesson band's songs; SV1 holds the song's details back from the page, so
// the moment the old key is back (about 0.2 s by itself; found by chance in tabletapp TA23) lasts until the test lets go; what the
// server holds is read with the app's own database.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { lessonBand, CLOCK } from './lesson-band.mjs';
import { clockScript } from './tutorial-kit.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const SONG = 'Last Call';
let testEnv, server, browser, pat, jo;
const J = journeys(() => server);
const opts = (w, h) => ({ viewport: { width: w, height: h }, hasTouch: true, timezoneId: 'America/Chicago', locale: 'en-US' });
/** The details of the band's songs are held back from the page while window.__hold is on (the newest waits), as when that record is slow to come. */
const HOLD_DETAILS = `document.addEventListener('DOMContentLoaded', () => { const P = firebase.firestore.Query.prototype, on = P.onSnapshot; window.__held = null;
  P.onSnapshot = function (next, ...more) { if (!/\\/songdetails$/.test(this.path || '') || typeof next !== 'function') return on.call(this, next, ...more);
    window.__gated = true; return on.call(this, (qs) => { if (window.__hold) window.__held = () => next(qs); else next(qs); }, ...more); };
  window.__release = () => { window.__hold = false; const f = window.__held; window.__held = null; if (f) f(); return !!f; }; });`;
before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch(); configureHarness({ browser, origin: server.origin });
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const a = await J.phone('pat', [], clockScript(CLOCK) + '\n' + HOLD_DETAILS, opts(1194, 834)), b = await J.phone('jo', [], clockScript(CLOCK), opts(430, 900));   // Pat's tablet, Jo's phone
  await lessonBand(J, testEnv, { pat: a, jo: b }, { trio: false }); pat = a.page; jo = b.page;
});
after(async () => { if (browser) await browser.close(); if (server) await server.close(); if (testEnv) await testEnv.cleanup(); });

const pause = (p, ms = 350) => p.waitForTimeout(ms);
const tab = async (p, t) => { await p.click('#tb-' + t); await pause(p); };
const open = async (p) => { await tab(p, 'songs'); await p.locator('#library-list .song-lib-card', { hasText: SONG }).first().locator('.song-card-main').click(); await p.waitForSelector('#song-info-modal.on'); await pause(p, 500); };
const save = async (p) => { await p.click('#si-save-btn'); };
const val = (p, q) => p.inputValue(q);
/** What the band's record holds: [the Songs list row, the song's details]. */
const stored = (p) => p.evaluate(async (t) => { const s = library.find((x) => x.title === t), g = (c) => _ootBandScopedCollection(c).doc(String(s.id)).get({ source: 'server' }).then((d) => d.data()); return [await g('library'), await g('songdetails')]; }, SONG);
const both = async (p, f, want, what) => { let r; for (let i = 0; i < 40; i++) { r = (await stored(p)).map((d) => d[f]); if (r.every((x) => x === want)) return; await pause(p, 250); } assert.deepEqual(r, [want, want], what); };
const reaches = (p, f, v) => p.waitForFunction(([t, k, x]) => { const s = library.find((y) => y.title === t); return s && (songDetails[String(s.id)] || {})[k] === x; }, [SONG, f, v], { timeout: 15000 });
const toasts = (p) => p.waitForFunction(() => { const e = [...document.querySelectorAll('body *')].find((x) => !x.children.length && /Someone else|another device/.test(x.textContent) && x.getClientRects().length); return e ? e.textContent.trim() : ''; }, null, { timeout: 8000 }).then((h) => h.jsonValue());

test('SV1 an old key back on screen for a moment is never saved over the new one', { timeout: 120000 }, async () => {
  const p = pat, held = () => p.evaluate((t) => songDetails[String(library.find((x) => x.title === t).id)].key, SONG), song = '#song-pane > #song-info-modal.on';
  // Saved once the band's key is back on the page, then saved while the old key still shows.
  for (const [key, bpm, inside] of [['Eb', 141, false], ['Bm', 142, true]]) {
    if (!inside) await open(p); await p.fill('#si-bpm', String(bpm)); await p.fill('#si-key', 'Abm');
    await tab(p, 'sets'); if (!inside) await p.click('#sll .slc:has-text("Pier Street Set")'); await pause(p);
    await p.locator('#sl-pane .setlist-expanded-song', { hasText: SONG }).locator('.setlist-expanded-info').click(); await p.waitForSelector('body > #song-info-modal.on'); await pause(p);
    const old = await val(p, '#si-key'); assert.notEqual(old, key); await p.fill('#si-key', key); assert.equal(await p.evaluate(() => window.__gated), true, 'the details can be held back');
    await p.evaluate(() => { window.__hold = true; }); await p.click('#si-save-btn');
    // The song's row is back from the save and its details are not: the app holds the old key again.
    await p.waitForFunction(([t, was]) => window.__held && songDetails[String(library.find((x) => x.title === t).id)].key === was, [SONG, old], { timeout: 15000 });
    await p.waitForSelector('body > #song-info-modal.on', { state: 'detached' }); await p.click('#tb-songs'); await p.waitForSelector('#sc-songs.on'); await p.waitForSelector(song); await pause(p, 500);
    assert.equal(await held(), old, 'Songs was opened in that moment'); assert.equal(await val(p, '#si-bpm'), String(bpm), 'the tempo typed still waits');
    if (inside) { assert.equal(await val(p, '#si-key'), old, 'the old key shows'); await save(p); await both(p, 'bpm', bpm, 'the tempo, saved in that moment'); }
    assert.equal(await p.evaluate(() => __release()), true); await pause(p, 500);
    assert.equal(await val(p, '#si-bpm'), String(bpm), 'the tempo'); assert.equal(await val(p, '#si-key'), key, 'and the key is the band\'s again' + (inside ? '' : ', before Save')); if (!inside) await save(p);
    await both(p, 'bpm', bpm, 'the tempo'); await both(p, 'key', key, 'the new key stays'); await pause(p, 800); assert.equal(await val(p, '#si-key'), key, 'and shows');
  }
});

test('SV2 a bandmate changes another box while you type: both changes stay, tablet and phone', { timeout: 240000 }, async () => {
  for (const [me, mate, bpm, key] of [[pat, jo, 143, 'F'], [jo, pat, 145, 'Gm']]) {
    await open(me); await me.fill('#si-bpm', String(bpm)); await open(mate); await mate.fill('#si-key', key); await save(mate); await reaches(me, 'key', key);
    await save(me); await both(me, 'bpm', bpm, 'the tempo'); await both(me, 'key', key, 'the bandmate\'s key'); await reaches(mate, 'bpm', bpm);
    await pause(jo, 500); if (await jo.isVisible('#song-info-modal.on')) await jo.goBack(); await pause(jo);
  }
});

test('SV3 the same box: yours is saved and theirs is said, also when yours was waiting; band notes keep both', { timeout: 300000 }, async () => {
  await open(pat); await pat.fill('#si-key', 'A'); await open(jo); await jo.fill('#si-key', 'Bb'); await save(jo); await reaches(pat, 'key', 'Bb');
  await save(pat); assert.equal(await toasts(pat), 'Someone else changed the key to Bb while you were typing. Yours, A, is saved.'); await both(pat, 'key', 'A', 'yours'); await reaches(jo, 'key', 'A'); await pause(pat, 9500);
  // Typed in Songs, then another tab: it waits, the bandmate saves, and coming back still says so.
  await open(pat); await pat.fill('#si-bpm', '150'); await tab(pat, 'home'); await open(jo); await jo.fill('#si-bpm', '99'); await save(jo); await reaches(pat, 'bpm', 99);
  await tab(pat, 'songs'); await pause(pat, 500); assert.equal(await val(pat, '#si-bpm'), '150'); await save(pat); assert.equal(await toasts(pat), 'Someone else changed the BPM to 99 while you were typing. Yours, 150, is saved.'); await both(pat, 'bpm', 150, 'yours'); await reaches(jo, 'bpm', 150); await pause(pat, 9500);
  await open(pat); const was = await val(pat, '#si-notes'); await pat.fill('#si-notes', (was + '\nPat: two bars of drums first').trim());
  await open(jo); await jo.fill('#si-notes', (was + '\nJo: capo 2').trim()); await save(jo); const joNotes = (was + '\nJo: capo 2').trim(); await reaches(pat, 'notes', joNotes); await save(pat);
  assert.equal(await toasts(pat), 'Someone else changed the band notes too. Their change and yours are both saved.');
  const want = was.trim() ? joNotes + '\nPat: two bars of drums first' : 'Pat: two bars of drums first\n\nJo: capo 2'; await both(pat, 'notes', want, 'both notes'); await pause(pat, 800); assert.equal(await val(pat, '#si-notes'), want, 'and on Pat\'s page');
  assert.deepEqual(await pat.evaluate(() => [_ootNotesBoth('a', 'a', 'b'), _ootNotesBoth('a', 'a\nx', 'a\ny'), _ootNotesBoth('a', 'x', 'y'), _ootNotesBoth('a', '', 'b'), _ootNotesBoth('a', 'b', ''), _ootNotesBoth('', 'x', 'x')]), ['b', 'a\ny\nx', 'x\n\ny', 'b', 'b', 'x']);
});

test('SV4 a box emptied, a private note and a link are saved, and nothing else changes', { timeout: 240000 }, async () => {
  const [l0, d0] = await stored(jo); await open(jo);
  await jo.fill('#si-key', ''); await jo.click('#si-notes-tab-mine'); await jo.fill('#si-notes', 'HH in the verse'); await save(jo);
  await both(jo, 'key', '', 'the key is empty'); await pause(jo, 800);
  const [l1, d1] = await stored(jo), rest = (o) => { const c = Object.assign({}, o); delete c.key; return c; };
  assert.deepEqual([rest(l1), rest(d1)], [rest(l0), rest(d0)], 'nothing else was written');
  await reaches(pat, 'key', ''); assert.equal(await pat.evaluate(() => JSON.stringify(songDetails).includes('HH in the verse')), false, 'a private note stays private');
  await open(jo); await jo.click('#si-notes-tab-mine'); assert.equal(await val(jo, '#si-notes'), 'HH in the verse');
  await jo.fill('#si-lyrics', 'https://example.com/last-call'); await save(jo); await jo.waitForTimeout(1500); const [l2, d2] = await stored(jo);
  assert.equal(d2.lyrics, 'https://example.com/last-call'); assert.deepEqual([l2.title, l2.bpm, d2.bpm, d2.notes], [l1.title, l1.bpm, d1.bpm, d1.notes]);
  assert.deepEqual(pageErrors, []);
});

test('SV5 the page shows the band\'s news while something else is half typed, tablet and phone; a box with the cursor in it never changes', { timeout: 300000 }, async () => {
  const shows = (p, q, v) => p.waitForFunction(([a, b]) => document.querySelector(a).value === b, [q, v], { timeout: 15000 });
  const shut = async () => { await pause(jo, 600); if (await jo.isVisible('#song-info-modal.on')) await jo.goBack(); await pause(jo); };
  for (const [me, mate, half, k1, k2, k3] of [[pat, jo, '161', 'C#m', 'E', 'Am'], [jo, pat, '163', 'Dm', 'G', 'Bm']]) {
    await shut(); await open(me); await open(mate);
    const send = async (q, v) => { if (!(await mate.isVisible('#song-info-modal.on'))) await open(mate); await mate.fill(q, v); await save(mate); await reaches(me, q === '#si-key' ? 'key' : 'bpm', q === '#si-key' ? v : Number(v)); };
    // The cursor stays in the tempo, mid-word: the key beside it changes, the tempo and the place in it don't.
    await me.click('#si-bpm'); await me.fill('#si-bpm', half); await me.evaluate(() => { const b = document.getElementById('si-bpm'); window.__set = 0; const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value'); Object.defineProperty(b, 'value', { configurable: true, get() { return d.get.call(this); }, set(v) { window.__set++; d.set.call(this, v); } }); });
    await send('#si-key', k1); await shows(me, '#si-key', k1);
    assert.deepEqual([await val(me, '#si-bpm'), await me.evaluate(() => document.activeElement.id)], [half, 'si-bpm'], 'the tempo and the cursor'); assert.equal(await me.isEnabled('#si-save-btn'), true);
    // The cursor in the key, nothing typed there yet: it waits, and changes when the cursor leaves.
    await me.click('#si-key'); await me.evaluate(() => document.getElementById('si-key').setSelectionRange(1, 1)); await send('#si-key', k2); await pause(me, 700);
    assert.deepEqual([await val(me, '#si-key'), await me.evaluate(() => [document.activeElement.id, document.activeElement.selectionStart].join())], [k1, 'si-key,1'], 'not under the fingers');
    await me.click('#si-bpm'); await shows(me, '#si-key', k2);
    // The box half typed is changed by the bandmate, then another one: Save still says so.
    await send('#si-bpm', '88'); await send('#si-key', k3); await shows(me, '#si-key', k3); assert.equal(await val(me, '#si-bpm'), half); assert.equal(await me.evaluate(() => window.__set), 0, 'nothing ever wrote in the tempo box');
    await me.evaluate(() => { delete document.getElementById('si-bpm').value; });
    await save(me); assert.equal(await toasts(me), 'Someone else changed the BPM to 88 while you were typing. Yours, ' + half + ', is saved.'); await both(me, 'bpm', Number(half), 'yours'); await both(me, 'key', k3, 'theirs'); await reaches(mate, 'bpm', Number(half)); await pause(me, 9500);
  }
});

const shut = async (p) => { await pause(p, 600); if (await p.isVisible('#song-info-modal.on') && !(await p.evaluate(() => document.getElementById('song-info-modal').classList.contains('oot-docked')))) { await p.goBack(); await pause(p); } };
test('SV6 what was typed last wins: the old number typed again over a waiting one is saved, and theirs is said', { timeout: 240000 }, async () => {
  await shut(jo); await open(pat); const first = await val(pat, '#si-bpm'); await pat.fill('#si-bpm', '150'); await tab(pat, 'home'); await open(jo); await jo.fill('#si-bpm', '99'); await save(jo); await reaches(pat, 'bpm', 99);
  await tab(pat, 'songs'); await pause(pat, 600); assert.equal(await val(pat, '#si-bpm'), '150'); await pat.fill('#si-bpm', first); await tab(pat, 'home'); await tab(pat, 'songs'); await pause(pat, 600); assert.equal(await val(pat, '#si-bpm'), first, 'still what was typed');
  assert.equal(await pat.isEnabled('#si-save-btn'), true); await save(pat); assert.equal(await toasts(pat), 'Someone else changed the BPM to 99 while you were typing. Yours, ' + first + ', is saved.'); await both(pat, 'bpm', Number(first), 'what Pat saw and saved'); await reaches(jo, 'bpm', Number(first)); await pause(pat, 9500);
});

test('SV7 band notes: a line written over is never cut in two, and a line taken out stays out', { timeout: 300000 }, async () => {
  const start = async (t) => { await shut(jo); await open(pat); await pat.fill('#si-notes', t); await save(pat); await reaches(jo, 'notes', t); await pause(pat, 900); };
  for (const [was, mine, theirs, want] of [['Capo 1', 'Capo 12 on the 12-string', 'Capo 1\nJo starts', 'Capo 12 on the 12-string\nJo starts'], ['Old line\nKeep', '', 'Old line\nKeep\nJo sings', 'Jo sings'], ['Old line\nKeep', 'Keep', 'Old line\nKeep\nJo sings', 'Keep\nJo sings'], ['Slow start', 'Slow start with brushes', 'Fast start', 'Slow start with brushes\n\nFast start']]) {
    await start(was); await open(pat); await pat.fill('#si-notes', mine); await open(jo); await jo.fill('#si-notes', theirs); await save(jo); await reaches(pat, 'notes', theirs); await save(pat);
    const said = await toasts(pat); await both(pat, 'notes', want, was + ' / ' + mine); assert.equal(said, 'Someone else changed the band notes too. Their change and yours are both saved.'); await pause(pat, 9500);
  }
});

test('SV8 the song is removed while its page is open: said, and what was typed can be added again, phone and tablet', { timeout: 300000 }, async () => {
  const add = async (p, t) => { await shut(jo); await tab(jo, 'songs'); await jo.evaluate(() => showAddSongForm()); await pause(jo); await jo.fill('#si-title-edit', t); await jo.fill('#si-key', 'E'); await save(jo); await pat.waitForFunction((x) => library.some((s) => s.title === x), t, { timeout: 15000 }); await pause(jo, 700); await shut(jo);
    await tab(p, 'songs'); await p.locator('#library-list .song-lib-card', { hasText: t }).locator('.song-card-main').click(); await pause(p, 600); return p.evaluate((x) => library.find((s) => s.title === x).id, t); };
  const drop = (id) => pat.evaluate((i) => dlLib(i), id);   // Shortcut: the leader's delete, without its question.
  const list = (p, t) => p.evaluate((x) => library.filter((s) => s.title === x).map((s) => [s.key, s.bpm]), t);
  const says = (p, re) => p.waitForFunction((r) => [...document.querySelectorAll('body *')].some((x) => !x.children.length && new RegExp(r).test(x.textContent) && x.getClientRects().length), re, { timeout: 8000 });
  let id = await add(jo, 'Zebra Tune'); await drop(id); await says(jo, '^Someone removed Zebra Tune from Songs\\.$'); await jo.waitForSelector('#song-info-modal.on', { state: 'hidden' });   // nothing typed
  for (const again of [false, true]) {
    id = await add(jo, 'Zebra Tune'); await jo.fill('#si-bpm', '88'); await drop(id); await says(jo, '^This song was removed$');
    if (again) { await jo.mouse.click(8, 8); await jo.keyboard.press('Escape'); await jo.goBack(); await pause(jo, 700); assert.ok(await jo.isVisible('#app-confirm-ok'), 'a tap outside, Escape or Back throws nothing away'); }
    await jo.click(again ? '#app-confirm-ok' : '#app-confirm-cancel'); await jo.waitForSelector('#song-info-modal.on', { state: 'hidden' }); await pause(jo, 1500);
    assert.deepEqual(await list(pat, 'Zebra Tune'), again ? [['E', 88]] : [], 'what the band has');
  }
  await pat.evaluate(() => dlLib(library.find((s) => s.title === 'Zebra Tune').id));
  // The same on the tablet: Pat types, and the song goes from under the page (removed on the server, as another leader's phone would).
  id = await add(pat, 'Quiet Tune'); await pat.fill('#si-bpm', '91'); await testEnv.withSecurityRulesDisabled(async (c) => { const db = c.firestore(); for (const b of (await db.collection('bands').get()).docs) await db.doc('bands/' + b.id + '/library/' + id).delete(); });
  await says(pat, '^This song was removed$'); await pat.click('#app-confirm-ok'); await jo.waitForFunction(() => library.some((s) => s.title === 'Quiet Tune' && s.bpm === 91 && s.key === 'E'), null, { timeout: 15000 });
  // Save in the moment before the phone knows: nothing half made is left behind.
  await shut(jo); id = await jo.evaluate(() => library.find((s) => s.title === 'Quiet Tune').id); await jo.evaluate((i) => { const w = _saveLibrarySong({ id: i + 7, bpm: 5, title: 'Ghost' }, ['bpm', 'title']); return w.catch(() => {}); }, id); await pause(pat, 800); assert.deepEqual(await list(pat, 'Ghost'), []);
  assert.deepEqual(pageErrors.splice(0).filter((e) => !/not-found|No document|permission|insufficient/i.test(e)), [], 'no page errors');
});

test('SV9 a length the app filled in never goes over the band\'s, and the first length can be typed again', { timeout: 300000 }, async () => {
  await shut(jo); await open(jo); await jo.fill('#si-yt', 'https://youtu.be/AAAAAAAAAA9'); await jo.fill('#si-dur', ''); await save(jo); await both(jo, 'dur', '', 'no length'); await shut(jo);
  // Shortcut: the recording's length comes from this line, not from YouTube (no key here).
  for (const p of [pat, jo]) await p.evaluate(() => { window._ootRecLenFetch = (ids) => Promise.resolve(Object.fromEntries(ids.map((i) => [i, '3:45']))); });
  const other = (p) => p.locator('#library-list .song-lib-card:not(:has-text("' + SONG + '"))').first().locator('.song-card-main').click();
  const shows = (p, v) => p.waitForFunction((x) => document.getElementById('si-dur').value === x, v, { timeout: 15000 });
  // On the phone, and on the tablet with the cursor in another box: there the page isn't drawn again, each box takes the news by itself.
  for (const [me, mate, k] of [[jo, pat, 'F#m'], [pat, jo, 'Gm']]) {
    const fresh = async () => { await shut(jo); if (me === pat) { await tab(pat, 'songs'); await other(pat); await pause(pat, 500); } await open(me); await me.click('#si-key'); };
    await shut(jo); await open(mate); if ((await stored(mate))[1].dur) { await mate.fill('#si-dur', ''); await save(mate); } await both(mate, 'dur', '', 'no length');
    await reaches(me, 'dur', ''); await fresh(); await shows(me, '3:45'); await pause(me, 300); assert.equal(await me.evaluate(() => Object.keys(_ootSiTyped()).length), 0, 'filling it in is no edit');
    await open(mate); await mate.fill('#si-dur', '4:10'); await save(mate); await reaches(me, 'dur', '4:10'); await pause(me);
    await me.fill('#si-key', k); await save(me); await both(me, 'key', k, 'the key'); await pause(me, 800); await both(me, 'dur', '4:10', 'the bandmate\'s length');
    // 4:10 on opening, a bandmate makes it 5:00, and 4:10 is typed again.
    await fresh(); await shows(me, '4:10'); await pause(me, 500); await open(mate); await mate.fill('#si-dur', '5:00'); await save(mate); await shows(me, '5:00');
    await me.fill('#si-dur', '4:10'); await pause(me, 500); assert.ok(await me.evaluate(() => !document.getElementById('si-save-btn').classList.contains('oot-save-idle')), 'Save lights'); await save(me); await both(me, 'dur', '4:10', 'typed again'); await reaches(mate, 'dur', '4:10');
  }
});

test('SV10 a key waiting in Songs is still there, and theirs is said, after the same song is saved from a setlist', { timeout: 240000 }, async () => {
  await shut(jo); await open(pat); await pat.fill('#si-key', 'B'); await tab(pat, 'sets'); await pat.click('#sll .slc:has-text("Pier Street Set")'); await pause(pat);
  await open(jo); await jo.fill('#si-key', 'G#m'); await save(jo); await reaches(pat, 'key', 'G#m');
  await pat.locator('#sl-pane .setlist-expanded-song', { hasText: SONG }).locator('.setlist-expanded-info').click(); await pat.waitForSelector('body > #song-info-modal.on'); await pause(pat); await pat.fill('#si-bpm', '123'); await save(pat); await both(pat, 'bpm', 123, 'the tempo saved there');
  await tab(pat, 'songs'); await pause(pat, 700); assert.equal(await val(pat, '#si-key'), 'B', 'still waiting'); await save(pat); assert.equal(await toasts(pat), 'Someone else changed the key to G#m while you were typing. Yours, B, is saved.'); await both(pat, 'key', 'B', 'yours');
});

test('SV11 a key waiting in Songs, and a bandmate changes it while the same song is open over a setlist: theirs is still said', { timeout: 240000 }, async () => {
  await shut(jo); await pause(pat, 9500); await open(pat); await pat.fill('#si-key', 'C'); await tab(pat, 'sets'); await pat.click('#sll .slc:has-text("Pier Street Set")'); await pause(pat);
  await pat.locator('#sl-pane .setlist-expanded-song', { hasText: SONG }).locator('.setlist-expanded-info').click(); await pat.waitForSelector('body > #song-info-modal.on'); await pause(pat);
  await open(jo); await jo.fill('#si-key', 'Ebm'); await save(jo); await pat.waitForFunction(() => document.getElementById('si-key').value === 'Ebm', null, { timeout: 15000 });
  await pat.fill('#si-bpm', '117'); await save(pat); await both(pat, 'bpm', 117, 'the tempo saved there');
  await tab(pat, 'songs'); await pause(pat, 700); assert.equal(await val(pat, '#si-key'), 'C', 'still waiting'); await save(pat); assert.equal(await toasts(pat), 'Someone else changed the key to Ebm while you were typing. Yours, C, is saved.'); await both(pat, 'key', 'C', 'yours');
});

test('SV12 the tablet turns with a box half typed: a bandmate\'s changes show both ways up, the typed box stays, and Save says who changed it', { timeout: 300000 }, async () => {
  const shows = (q, v) => pat.waitForFunction(([a, b]) => document.querySelector(a).value === b, [q, v], { timeout: 15000 });
  const turn = async (w, h) => { await pat.setViewportSize({ width: w, height: h }); await pause(pat, 900); assert.equal(await pat.evaluate(() => document.getElementById('song-info-modal').classList.contains('oot-docked')), w > h, w > h ? 'beside the list' : 'on its own page'); };
  const mate = async (q, v) => { if (!(await jo.isVisible('#song-info-modal.on'))) await open(jo); await jo.fill(q, v); await save(jo); await pause(jo, 500); };
  await shut(jo); await pause(pat, 9500); await open(pat); await pat.fill('#si-bpm', '131');
  await turn(834, 1194); assert.equal(await val(pat, '#si-bpm'), '131'); await mate('#si-key', 'Am'); await shows('#si-key', 'Am'); assert.equal(await val(pat, '#si-bpm'), '131', 'upright');
  await turn(1194, 834); assert.deepEqual([await val(pat, '#si-bpm'), await val(pat, '#si-key')], ['131', 'Am'], 'turned back'); await mate('#si-key', 'Dm'); await shows('#si-key', 'Dm'); await mate('#si-bpm', '95'); await reaches(pat, 'bpm', 95); assert.equal(await val(pat, '#si-bpm'), '131', 'sideways');
  await turn(834, 1194); await turn(1194, 834); await tab(pat, 'home'); await tab(pat, 'songs'); await pause(pat, 600); assert.deepEqual([await val(pat, '#si-bpm'), await val(pat, '#si-key')], ['131', 'Dm']);
  await save(pat); assert.equal(await toasts(pat), 'Someone else changed the BPM to 95 while you were typing. Yours, 131, is saved.'); await both(pat, 'bpm', 131, 'yours'); await both(pat, 'key', 'Dm', 'theirs'); await pause(pat, 9500);
  // Opened upright, then turned: the same.
  await turn(834, 1194); if (await pat.isVisible('#song-info-modal.on')) { await pat.goBack(); await pause(pat); } await open(pat); await pat.fill('#si-bpm', '133'); await mate('#si-key', 'Em'); await shows('#si-key', 'Em'); await turn(1194, 834); assert.deepEqual([await val(pat, '#si-bpm'), await val(pat, '#si-key')], ['133', 'Em']);
  await save(pat); await both(pat, 'bpm', 133, 'yours'); await both(pat, 'key', 'Em', 'theirs'); assert.deepEqual(pageErrors.splice(0).filter((e) => !/not-found|No document|permission|insufficient/i.test(e)), [], 'no page errors');
});
