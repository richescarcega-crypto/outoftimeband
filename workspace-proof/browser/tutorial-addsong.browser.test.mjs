// Browser story TUT-ADD (TUT-RECUT lesson 9, Dec 12): "Add a song with its recording and lyrics", in template 2,
// paced by tutorial-paced.mjs. Made from the first half of the old find-recording lesson (that test stays for now).
// Harbor Street Band has its five people, its logo and band photo (set off camera), and no songs.
// Pat: Songs ⋮ → Add new song → Find "saltwater shuffle tidewaters" → three versions with their running times → the
// official video → title, artist, length for setlists and lyrics page fill in with their sources, the video's own
// running time kept apart → the band's tempo → Save. Sam: the song is in his Songs. Ends: "Next: Fill in missing details."
//
// It also proves what it shows: the song is stored with the studio length (not the video's), the band's tempo, the
// lyrics page and the recording, which is also the practice reference (LOOK-4).
//
// Demo data only: The Tidewaters and their songs are made up, and so is every video, length and lyrics address.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - YouTube and MusicBrainz are answered by the test (context.route) with made-up recordings; nothing leaves the
//     machine; the YouTube search key is injected (addInitScript) as a build configures it;
//   - the invitation links are handed between phones by the test, off camera; Ed, Jo and Dana join on phones that are
//     closed straight after; the logo and band photo are set off camera with setInputFiles (tutorial-paced.mjs);
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { toastTap, keepCut } from './tutorial-recut.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, fakeYouTube, flat, harborStreet, clockScript, CLOCK } from './tutorial-kit.mjs';
import { bandArt, artShows, paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('add-song', { v2: true });
const ART = 'The Tidewaters';
const LYRICS = 'https://genius.com/The-tidewaters-saltwater-shuffle-lyrics'   // a real-looking lyrics site for the fictional song;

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

// ── The made-up recordings ──
const YT = [{ match: 'saltwater', list: [
  { id: 'J0LZUAevhoh', yt: 'The Tidewaters - Saltwater Shuffle (Official Video)', channel: 'Tidewaters Official', len: 'PT3M41S', hue: 195, label: 'Saltwater Shuffle' },
  { id: 'aUmAnIhQ9Gb', yt: 'Saltwater Shuffle', channel: 'The Tidewaters - Topic', len: 'PT3M29S', hue: 160, label: 'Saltwater Shuffle' },
  { id: 'Ydz9sWv7WqJ', yt: 'The Tidewaters - Saltwater Shuffle (Live at the Pier)', channel: 'Pier Street Sessions', len: 'PT4M18S', hue: 25, label: 'Live at the Pier' }] }];
async function musicBrainz(ctx) {
  await ctx.route('https://musicbrainz.org/ws/2/**', (route) => {
    const u = new URL(route.request().url());
    const m = u.pathname.match(/\/ws\/2\/(recording|work)(?:\/([^/]+))?$/);
    if (m && m[1] === 'recording' && !m[2]) {
      const hit = (u.searchParams.get('query') || '').toLowerCase().includes('"saltwater shuffle"');
      return route.fulfill({ json: { recordings: hit ? [{ id: 'demo-rec-salt', score: 100, title: 'Saltwater Shuffle', length: 209000, 'artist-credit': [{ name: ART, artist: { name: ART } }], releases: [{ title: 'Low Tide Radio', status: 'Official', date: '2019-05-03', 'release-group': { 'primary-type': 'Album', 'secondary-types': [] } }] }] : [] } });
    }
    if (m && m[1] === 'recording') return route.fulfill({ json: { id: m[2], relations: [{ type: 'performance', work: { id: 'demo-work-salt', title: 'Saltwater Shuffle' } }] } });
    route.fulfill({ json: { relations: m && m[2] === 'demo-work-salt' ? [{ type: 'lyrics', url: { resource: LYRICS } }] : [] } });
  });
}
const sheetBtn = (page, label) => page.locator('.songs-sheet-btn').filter({ has: page.locator('.songs-sheet-btn-label', { hasText: new RegExp('^' + label + '$') }) }).first();

test('TUT-ADD Add a song with its recording and lyrics: Pat finds three versions, picks one, the blanks fill with their sources, saves the band\'s tempo; Sam has it', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const init = L.INIT;   // every phone, filmed or not: the kit's clock and the New here? banner dismissed (kit 8a1f457)
  const pat = await J.phone('TUTADD-pat', [], L.INIT, L.VCTX);
  pat.t0 = Date.now();
  await fakeYouTube(pat.ctx, YT); await musicBrainz(pat.ctx);   // SHORTCUT: the lookups answered by the test
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTADD-sam', [], L.INIT, L.VCTX);
  sam.t0 = Date.now();
  await fakeYouTube(sam.ctx, YT);
  const sp = sam.page;
  await harborStreet(J, pat, sam, { init });
  await bandArt(J, p);
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  await J.openTab(sp, 'home', '#home-menu-btn');
  await artShows(sp);
  await J.openTab(sp, 'songs', '#song-search');
  await J.openTab(p, 'home', '#home-menu-btn');
  await artShows(p);   // rule 7 and 10: the video starts on Home, with its logo and photo
  if (RECORD) await p.waitForTimeout(6500);   // the "saved" toasts have gone

  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);
  R.say(pat, 'hook');
  await P.show(pat, p.locator('#tb-songs'));   // rule 18: the opening rings the button the next line taps
  await P.settle(pat);
  R.say(pat, 'tab');
  await P.quick(pat, p.locator('#tb-songs'));
  await p.waitForSelector('#songs-menu-btn', { state: 'visible' });
  // REQUEST 133 (Rich): the big yellow Add new song button on the empty Songs screen is the main path. It's rung and
  // tapped; the three dots menu is pointed at as the other way in (Suggest a song reads that menu out).
  const first = p.locator('.oot-first-song');
  await first.waitFor({ state: 'visible' });
  assert.equal(flat(await first.innerText()).replace(/^\W+/, ''), 'Add new song');
  R.say(pat, 'add');
  await P.show(pat, first);
  await R.until();
  R.say(pat, 'also');
  await P.show(pat, p.locator('#songs-menu-btn'));
  await R.until();
  R.say(pat, 'tapadd');   // the tap has its own line, so the ring before it is spoken over (no dead air)
  await P.quick(pat, first);
  await p.waitForSelector('#song-info-modal.on #si-find .af-q');
  // NO DEAD AIR (lead, Dec 13: nothing silent over 3.5 s): the Find tap has its own line, said as Find is ringed,
  // so the ring-hold before the tap is spoken over; the typing (28 keys at 50 ms) ends inside its line (request 88).
  R.say(pat, 'find');
  await R.type(pat, p.locator('#si-find .af-q'), 'saltwater shuffle tidewaters', 50);
  await R.until();
  R.say(pat, 'go');
  await P.tap(pat, '#si-find .af-go', 'Find');
  await p.waitForFunction(() => document.querySelectorAll('#si-find .af-result').length === 3 && Array.from(document.querySelectorAll('#si-find .af-rlen')).every((s) => /^\d+:\d\d$/.test(s.textContent)), null, { timeout: 10000 });
  assert.deepEqual((await p.locator('#si-find .af-result').allInnerTexts()).map(flat), [
    'The Tidewaters - Saltwater Shuffle (Official Video) Tidewaters Official 3:41',
    'Saltwater Shuffle The Tidewaters - Topic 3:29',
    'The Tidewaters - Saltwater Shuffle (Live at the Pier) Pier Street Sessions 4:18']);
  R.say(pat, 'versions');
  // SHOW-EACH (rule 16): each version is rung in turn, with how long it runs.
  const vers = p.locator('#si-find .af-result');
  await R.showEach(pat, Array.from({ length: Math.min(3, await vers.count()) }, (_, i) => vers.nth(i)));
  // REQUEST 138 (Rich): picking a version is a process: listen to each, then come back and pick. The play button
  // opens YouTube outside the app (_openExternalUrl), which this kit can't film honestly, so each play button is
  // rung in turn instead of tapped (named in the shortcuts).
  await R.until();
  R.say(pat, 'listen');
  const plays = p.locator('#si-find .af-rlisten');
  await R.showEach(pat, Array.from({ length: Math.min(3, await plays.count()) }, (_, i) => plays.nth(i)), 1300);
  await P.settle(pat);
  R.say(pat, 'pick');
  await P.quick(pat, p.locator('#si-find .af-result').first());
  // NO DEAD AIR (lead, Dec 13): a short line while the look-up runs; what it filled in is said once it's done,
  // as each row is rung.
  await R.until();
  R.say(pat, 'lookup');
  await p.waitForSelector('#si-find .lk-panel[data-state="done"]', { timeout: 20000 });
  await R.until();
  assert.deepEqual(await Promise.all(['#si-title-edit', '#si-artist-edit', '#si-dur', '#si-lyrics'].map((s) => p.inputValue(s))), ['Saltwater Shuffle', ART, '3:29', LYRICS]);
  assert.match(flat(await p.innerText('#si-find .lk-row[data-f="dur"]')), /^Length ✓ Added 3:29 from MusicBrainz ▶ Video runs 3:41 on YouTube/);
  assert.equal(flat(await p.innerText('#si-find .lk-panel .fr-h')), 'Found it 🙂');
  R.say(pat, 'details');
  // SHOW-EACH (rule 16): title, artist, length and lyrics page, rung in the order said.
  await R.showEach(pat, ['dur', 'lyrics', 'title', 'artist'].map((f) => p.locator(`#si-find .lk-panel .lk-row[data-f="${f}"]`)), 1100);   // four rings in the line's time (no dead air)
  R.say(pat, 'sources');
  const srcs = p.locator('#si-find .lk-panel .fr-src');
  await R.showEach(pat, Array.from({ length: Math.min(2, await srcs.count()) }, (_, i) => srcs.nth(i)), 1100);   // no dead air (Dec 13)
  R.say(pat, 'runtime');
  assert.match(flat(await p.innerText('#si-find .lk-runtime')), /^▶ Video runs 3:41 on YouTube · not used as the length \(videos can add intros\)/);
  await P.show(pat, p.locator('#si-find .lk-runtime'));
  await P.settle(pat);
  R.say(pat, 'length');
  await P.show(pat, p.locator('#si-dur'));
  await P.settle(pat);
  // Lead, Dec 13 (as request 110): a detail that isn't found leaves its box empty. The Key box is empty here
  // (no key is looked up); the BPM lines after it show an empty box being filled.
  const key = p.locator('#song-info-modal #si-key');
  assert.equal(await key.inputValue(), '', 'the Key box is empty');
  R.say(pat, 'miss');
  await key.scrollIntoViewIfNeeded();
  await P.show(pat, key);
  await P.settle(pat);
  // REQUEST 139 (Rich): an empty box can be typed in. The Key box is tapped, "A" is typed inside the line
  // (TYPE-IN-LINE) and the box is rung with what's in it; the saved song carries key A (asserted below).
  // The kit's tap presses at the end of its line, which put the typing after the words (4.4 s of dead air); here the
  // box is rung, tapped and typed in while the line is said.
  R.say(pat, 'typein');
  if (RECORD) { await R.spot(pat, key); await p.waitForTimeout(1200); }
  await key.click();
  await R.type(pat, key, 'A', 120);
  assert.equal(await key.inputValue(), 'A', 'the Key box now says A');
  await R.until();
  if (RECORD) { await p.waitForTimeout(500); await R.unspot(pat); }
  R.say(pat, 'tempo');
  const tt = p.locator('#si-tap-tempo');
  await tt.scrollIntoViewIfNeeded();
  assert.equal(await p.inputValue('#si-bpm'), '', 'no tempo was found');
  assert.equal(flat(await tt.innerText()).replace(/^\W+/, ''), 'Tap tempo');   // the button rung as the line is said
  if (RECORD) { await R.spot(pat, tt); await p.waitForTimeout(1200); await R.unspot(pat); }
  await R.until();
  // NO DEAD AIR (lead, Dec 13): the eight taps (4 s) have their own line, said while they run.
  R.say(pat, 'tapping');
  // Eight taps on the beat, half a second apart (120 BPM), said over as the line goes on: one line, one control.
  // Each tap is timed from the first, so a slow click under the recorder doesn't stretch the beat.
  { const t0 = Date.now(); for (let i = 0; i < 8; i++) { const left = t0 + i * 500 - Date.now(); if (left > 0) await p.waitForTimeout(left); await tt.click(); } }
  const bpm = Number(await p.inputValue('#si-bpm'));
  assert.ok(bpm >= 112 && bpm <= 128, 'Tap tempo filled in about 120 BPM: ' + bpm);
  await R.until();
  R.say(pat, 'bpm');
  await P.show(pat, p.locator('#si-bpm'));   // the BPM it filled in, ringed as it's said
  await P.settle(pat);
  R.say(pat, 'save');
  // Rich, Dec 13: before the Save, what it saves is ringed as it's said.
  // Request 139 follow-up (Rich): the key just typed in is named and rung too; the Save tap has its own line.
  await R.showEach(pat, ['#si-title-edit', '#si-artist-edit', '#si-key', '#si-bpm', '#si-dur'].map((c) => p.locator(c)), 1100);
  await R.until();
  R.say(pat, 'tapsave');
  await toastTap(R, P, pat, '#si-save-btn', 'Save', 'added', /^Saltwater Shuffle added · 3:29$/);
  await J.openTab(p, 'songs', '#song-search');
  const card = p.locator('#library-list .song-lib-card', { hasText: 'Saltwater Shuffle' }).first();
  await card.waitFor({ state: 'visible', timeout: 10000 });
  R.say(pat, 'result');
  await P.show(pat, card);
  await P.settle(pat);
  R.seg.end(g, pat);

  // ── Sam's phone. ──
  const scard = sp.locator('#library-list .song-lib-card', { hasText: 'Saltwater Shuffle' }).first();
  await scard.waitFor({ state: 'visible', timeout: 20000 });
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);
  R.say(sam, 'sam');
  await P.show(sam, scard);
  await P.settle(sam);
  await R.closing(sam, 'next');
  R.seg.end(g, sam);
  R.allQuotedChecked();
  console.log('[TUT-ADD taps]', JSON.stringify(P.taps()));

  // What it left behind.
  let row, det;
  for (let i = 0; i < 60; i++) {
    row = Object.values(await listDocs(testEnv, `bands/${B}/library`)).find((x) => x.title === 'Saltwater Shuffle');
    det = row && (await listDocs(testEnv, `bands/${B}/songdetails`))[String(row.id)];
    if (det && det.lyrics) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  assert.equal(row.key, 'A', 'REQUEST 139: the key typed in was saved');
  assert.deepEqual([row.artist, row.dur, row.bpm, det.lyrics, det.ytLen, det.yt], [ART, '3:29', bpm, LYRICS, '3:41', 'https://www.youtube.com/watch?v=J0LZUAevhoh']);
  assert.equal(det.practice, 'https://www.youtube.com/watch?v=J0LZUAevhoh', 'LOOK-4: the version picked is the practice reference');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient|ERR_ABORTED/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) keepCut(L, { pat: vp, sam: vs }, R);   // the footage and cut plan, kept for a later re-cut (recut-kept.mjs)
  if (RECORD) console.log('[TUT-ADD cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs, R.zooms)));
});
