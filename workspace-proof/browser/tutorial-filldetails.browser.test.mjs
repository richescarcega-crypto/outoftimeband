// Browser story TUT-FILL (TUT-RECUT lesson 11, Dec 12): "Fill in missing details", on two phones, in template 2, paced
// by tutorial-paced.mjs. One video from the old find-recording (its second half) and import-songs (its second half).
// Harbor Street Band has its five people, its logo and band photo, and four songs imported with their recordings
// (off camera, through Import or paste songs: the lesson "Import your song list").
// Pat: Songs → Find missing details → every length, BPM and lyrics page ticked with its source → Fill 11
// details → Still missing lists Harbor Lights' tempo, closed → the list with lengths → Setlists: the set's total playing time → Songs → a song's details → Lyrics → its empty BPM
// box filled with Tap tempo → Save. Sam: every song has its length.
// Ends: "Next: Build a timed setlist."
//
// It also proves what it shows: the four songs are stored with the recording, length, BPM and lyrics page the lookup
// found, and nothing is left blank.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the lookups are answered by the test (tutorial-songfakes.mjs, context.route): MusicBrainz, GetSongBPM and YouTube
//     with fictional songs by fictional artists, and the YouTube and BPM keys injected (addInitScript) as a deploy sets
//     them; nothing leaves the machine;
//   - a detail that isn't found: the GetSongBPM stand-in has no tempo for Harbor Lights (songStandIns noTempo), so
//     Still missing lists it and its BPM box stays empty; Pat fills it with Tap tempo on camera;
//   - the setlist "Saturday Set" is made off camera through the app's own screens (Setlists ⋮ → Add setlist → Add songs);
//   - the four songs are imported off camera through the app's own Import or paste songs (the list is filled in by the test);
//   - the invitation links are handed between phones by the test, off camera; Ed, Jo and Dana join on phones that are
//     closed straight after; the logo and band photo are set off camera with setInputFiles (tutorial-paced.mjs);
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - Lyrics isn't followed to the lyrics site: the line points at it;
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { keepCut } from './tutorial-recut.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, harborStreet, clockScript, CLOCK } from './tutorial-kit.mjs';
import { bandArt, artShows, paced } from './tutorial-paced.mjs';
import { SONGS, songStandIns } from './tutorial-songfakes.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('fill-details', { v2: true });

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

test('TUT-FILL Fill in missing details: Find missing details fills length, BPM and lyrics for four songs; a song shows them; Sam has every length', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R);
  const init = L.INIT;   // every phone, filmed or not: the kit's clock and the New here? banner dismissed (kit 8a1f457)
  const pat = await J.phone('TUTFILL-pat', [], L.INIT, L.VCTX);
  pat.t0 = Date.now();
  const NO_TEMPO = { noTempo: ['Harbor Lights'] };   // SHORTCUT: no tempo is found for Harbor Lights
  await songStandIns(pat.ctx, NO_TEMPO);   // SHORTCUT: the lookups answered by the test
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTFILL-sam', [], L.INIT, L.VCTX);
  sam.t0 = Date.now();
  await songStandIns(sam.ctx, NO_TEMPO);
  const sp = sam.page;
  await harborStreet(J, pat, sam, { init });
  await bandArt(J, p);
  await J.openTab(sp, 'home', '#home-menu-btn');
  await artShows(sp);
  // Off camera: the four songs, through Import or paste songs with "Also find a YouTube recording for each".
  await J.openTab(p, 'songs', '#songs-menu-btn');
  await p.click('#songs-menu-btn'); await p.locator('.songs-sheet-btn', { hasText: 'Import or paste songs' }).first().click();
  await p.fill('#import-songs-textarea', SONGS.map((s) => s.title + ' - ' + s.artist).join('\n'));
  await p.click('#import-songs-preview-btn'); await p.check('#import-songs-lookup'); await p.click('#import-songs-commit-btn');
  await waitForToast(p, (t) => t.text.startsWith('Found recordings for 4 songs'), 30000);
  await J.closeOverlays(p);
  // Off camera, through the app's own screens (request 108): a setlist of the four songs, its total not yet complete.
  await J.openTab(p, 'sets', '#setlists-menu-btn');
  await p.click('#setlists-menu-btn');
  await p.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await p.fill('#r636-setlist-name', 'Saturday Set');
  await p.click('#r636-create-save');
  await p.waitForSelector('#r639-empty-add-songs', { state: 'visible', timeout: 15000 });
  await p.click('#r639-empty-add-songs');
  await p.waitForSelector('#song-picker', { state: 'visible' });
  for (const s of SONGS) await p.locator('#picker-list > div', { hasText: s.title }).first().click();
  await p.click('#song-picker button[onclick="addPickedSongs()"]');
  await p.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 4, null, { timeout: 15000 });
  if (await p.locator('.setlist-edit-x-r886').isVisible()) await p.click('.setlist-edit-x-r886');
  await J.closeOverlays(p);
  assert.match(flat(await p.locator('.slc .sl-time').first().innerText()), /^4 songs · lengths\s+needed$/);
  await J.openTab(p, 'songs', '#songs-menu-btn');
  await p.waitForFunction(() => /4 songs · lengths\s+needed/.test(document.getElementById('sc-songs').innerText));
  await J.openTab(p, 'home', '#home-menu-btn');
  await artShows(p);   // rule 7 and 10: the video starts on Home, with its logo and photo
  await J.openTab(sp, 'songs', '#song-search');
  if (RECORD) await p.waitForTimeout(6500);   // the "saved" and "found" toasts have gone

  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);   // the screen is up before its line is said
  R.say(pat, 'hook');
  await P.show(pat, p.locator('#tb-songs'));   // rule 18: the opening rings the button the next line taps
  await P.settle(pat);
  R.say(pat, 'tab');
  await P.quick(pat, p.locator('#tb-songs'));
  await p.waitForSelector('#songs-find-missing', { state: 'visible' });
  // REQUEST 105 (Rich, Video 32): the header button is explained before it's tapped. It shows "Find missing
  // details (N)" while any song has a blank artist, length, BPM or lyrics page; N is said as on screen (4).
  assert.equal(flat(await p.innerText('#songs-find-missing')), 'Find missing details (4)');
  R.say(pat, 'notice');
  await P.show(pat, p.locator('#songs-find-missing'));
  R.say(pat, 'what');
  await R.until();
  R.say(pat, 'find');
  await P.quick(pat, p.locator('#songs-find-missing'));
  R.say(pat, 'looking');
  await P.show(pat, p.locator('#oot-bulk .bk-prog'), 900);
  await P.settle(pat);
  R.say(pat, 'waiting');   // the lookups take a while; a line while they run
  await P.settle(pat);
  // NO DEAD AIR (lead, Dec 13: nothing silent over 3.5 s): a second line while the lookups run.
  R.say(pat, 'nochange');
  await R.until();
  await p.waitForSelector('#oot-bulk .bk-fill', { timeout: 60000 });
  assert.equal(flat(await p.innerText('#oot-bulk .bk-prog')), 'Checked 4 of 4 songs. 11 details selected in 4 songs.');
  R.say(pat, 'results');
  // Harbor Lights has no tempo found; the check marks and sources are rung on the next song, which has all three.
  console.log('[TUT-FILL harbor]', flat(await p.locator('#oot-bulk .bk-song', { hasText: 'Harbor Lights' }).first().innerText()));
  const first = p.locator('#oot-bulk .bk-song', { hasText: 'Lighthouse Road' }).first();
  assert.match(flat(await first.innerText()), /^Lighthouse Road · June Calloway ▶ video runs 3:44 Length 3:44 from MusicBrainz BPM 118 .*Lyrics page genius\.com/);
  // REQUEST 106 (Rich): no "ticked"; each found detail has a blue check mark and its source. SHOW-EACH (rule 16).
  await R.showEach(pat, [0, 1, 2].map((i) => first.locator('.bk-tick').nth(i)));
  R.say(pat, 'source');
  await R.showEach(pat, ['dur', 'bpm', 'lyrics'].map((f) => first.locator(`.lk-row[data-f="${f}"]`)));
  R.say(pat, 'keep');
  await P.show(pat, p.locator('#oot-bulk .bk-prog'));
  await P.settle(pat);
  R.say(pat, 'untick');
  await P.show(pat, first.locator('.bk-tick').first());
  await P.settle(pat);
  R.say(pat, 'fill');
  await P.tap(pat, '#oot-bulk .bk-fill', 'Fill 11 details');
  await p.waitForSelector('#oot-still .sm-head');
  // The Still missing headline says what was filled (no toast repeats it on top: FILL-TOAST, Dec 13).
  assert.match(flat(await p.innerText('#oot-still .sm-head')), /^Filled 11 details in 4 songs · 1 song still needs something\.$/);
  R.say(pat, 'filled');
  await P.show(pat, p.locator('#oot-still .sm-head'));
  await P.settle(pat);
  // REQUEST 107 (Rich): what wasn't found is listed, and rung as it's said: Harbor Lights' tempo.
  const smRow = p.locator('#oot-still .sm-row');
  assert.equal(await smRow.count(), 1);
  assert.match(flat(await smRow.innerText()), /^Harbor Lights\s*BPM\s*Not found online · add it yourself/);
  R.say(pat, 'listed');
  await P.show(pat, smRow);
  await P.settle(pat);
  R.say(pat, 'done');
  await P.quick(pat, p.locator('#oot-still .sm-close'));
  // REQUEST 110 (Rich): the tempo that wasn't found is filled in later, from the song itself (below).
  await p.waitForSelector('#oot-still', { state: 'hidden' }).catch(() => {});
  R.say(pat, 'after');
  await p.waitForFunction(() => /4 songs · 14:20/.test(document.getElementById('sc-songs').innerText));
  await P.show(pat, p.locator('#sc-songs'));
  // REQUEST 108 (Rich): the setlist's playing time is shown, not just said. The set made off camera, now complete.
  R.say(pat, 'sets');
  await P.quick(pat, p.locator('#tb-sets'));
  const setTime = p.locator('.slc .sl-time').first();
  await setTime.waitFor({ state: 'visible', timeout: 15000 });
  assert.match(flat(await setTime.innerText()), /^4 songs · 14:20\s+playing\s+time$/, 'the set total is complete');
  assert.equal(await setTime.getAttribute('data-untimed'), '0', 'no song is flagged as missing a length');
  R.say(pat, 'settime');
  await P.show(pat, setTime);
  await P.settle(pat);
  R.say(pat, 'songs');
  await P.quick(pat, p.locator('#tb-songs'));
  await p.locator('#library-list .song-lib-card').first().waitFor({ state: 'visible', timeout: 15000 });
  await p.waitForFunction(() => /\(1\)/.test(document.getElementById('songs-find-missing')?.innerText || ''), null, { timeout: 20000 });
  R.say(pat, 'song');
  await P.quick(pat, p.locator('#library-list .song-lib-card', { hasText: 'Harbor Lights' }).first().locator('.song-card-title'));
  await p.waitForSelector('#song-info-modal.on .sd-lyrics');
  R.say(pat, 'details');
  // SHOW-EACH (rule 16): BPM, length and recording, in the order said (top to bottom on screen).
  await R.showEach(pat, ['#si-dur', '#si-yt'].map((x) => p.locator('#song-info-modal ' + x)));
  R.say(pat, 'lyrics');
  await R.sameLabel(pat, '#song-info-modal .sd-lyrics', 'Lyrics');
  await P.show(pat, p.locator('#song-info-modal .sd-lyrics'));
  await P.settle(pat);
  const bpm = p.locator('#song-info-modal #si-bpm');
  assert.equal(await bpm.inputValue(), '', 'the BPM box is empty');
  R.say(pat, 'empty');
  await P.show(pat, bpm);
  await P.settle(pat);
  // Rich's request 13 (Tap tempo, "and fill-details if BPM appears"): the empty BPM is filled with Tap tempo.
  const tt = p.locator('#song-info-modal #si-tap-tempo');
  await tt.scrollIntoViewIfNeeded();
  assert.equal(flat(await tt.innerText()).replace(/^\W+/, ''), 'Tap tempo');   // the button named in the line
  R.say(pat, 'type');
  if (RECORD) { await R.spot(pat, tt); await p.waitForTimeout(1200); await R.unspot(pat); }
  await R.until();
  R.say(pat, 'tapping');
  // Eight taps on the beat, 625 ms apart (96 BPM, Harbor Lights' tempo), said over as the line goes on.
  // Each tap is timed from the first, so a slow click under the recorder doesn't stretch the beat.
  { const t0 = Date.now(); for (let i = 0; i < 8; i++) { const left = t0 + i * 625 - Date.now(); if (left > 0) await p.waitForTimeout(left); await tt.click(); } }
  const tapped = Number(await bpm.inputValue());
  assert.ok(tapped >= 90 && tapped <= 102, 'Tap tempo filled in about 96 BPM: ' + tapped);
  await R.until();
  R.say(pat, 'never');
  await P.show(pat, bpm);
  await P.settle(pat);
  R.say(pat, 'save');
  await P.tap(pat, '#si-save-btn', 'Save');
  await p.waitForSelector('#song-info-modal.on', { state: 'hidden' });
  R.seg.end(g, pat);

  // ── Sam's phone. ──
  await sp.waitForFunction(() => /4 songs · 14:20/.test(document.getElementById('sc-songs').innerText), null, { timeout: 20000 });
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);
  R.say(sam, 'sam');
  await P.show(sam, sp.locator('#library-list'), 2000);
  await P.settle(sam);
  await R.closing(sam, 'next');
  R.seg.end(g, sam);
  R.allQuotedChecked();
  console.log('[TUT-FILL taps]', JSON.stringify(P.taps()));

  // What it left behind: four songs, each with its recording, length, BPM and lyrics page.
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const lib = Object.values(await listDocs(testEnv, `bands/${B}/library`));
  const det = await listDocs(testEnv, `bands/${B}/songdetails`);
  assert.equal(lib.length, 4);
  for (const s of SONGS) {
    const row = lib.find((x) => x.title === s.title);
    assert.ok(row, s.title + ' added');
    const all = JSON.stringify(Object.assign({}, row, det[String(row.id)] || {}));
    assert.ok(all.includes(s.vid), s.title + ' has its recording');
    if (s.title === 'Harbor Lights') assert.match(JSON.stringify(det[String(row.id)] || {}) + JSON.stringify(row), /"bpm":"?(9\d|10[0-2])\b/, s.title + ' has its tapped BPM');
    else assert.ok(all.includes(s.bpm), s.title + ' has its BPM');
    assert.ok(all.includes('genius.com/'), s.title + ' has its lyrics page');
    assert.match(String(row.dur || ''), /^\d+:\d\d$/, s.title + ' has its length');
  }
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) keepCut(L, { pat: vp, sam: vs }, R);   // the footage and cut plan, kept for a later re-cut (recut-kept.mjs)
  if (RECORD) console.log('[TUT-FILL cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs, R.zooms)));
});
