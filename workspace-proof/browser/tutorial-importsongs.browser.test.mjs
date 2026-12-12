// Browser story TUT-IMPORT (Dec 12): the lesson "Import your song list", on two phones, in template 2, paced by
// tutorial-paced.mjs. Harbor Street Band has its five people, its logo and band photo (set off camera) and no songs.
// Pat: Songs ⋮ → Quick paste → four songs typed one per line as Title - Artist → Preview import → Also find a YouTube
// recording for each → Add 4 songs (the recordings are found) → Find missing details → every length, BPM and lyrics
// page ticked with its source → Fill 12 ticked details → Still missing: Done → the list with lengths → a song's details.
// Sam: his Songs tab has the four songs with their lengths.
//
// It also proves what it shows: the four songs are stored with the YouTube recording, length, BPM and lyrics page the
// lookup found, and nothing is left blank.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the lookups are answered by the test (tutorial-songfakes.mjs, context.route): MusicBrainz, GetSongBPM and YouTube
//     with fictional songs by fictional artists, and the YouTube and BPM keys injected (addInitScript) as a deploy sets
//     them; nothing leaves the machine;
//   - the list is typed into the box by the test (a person pastes it);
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
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, harborStreet, clockScript, CLOCK } from './tutorial-kit.mjs';
import { bandArt, artShows, paced } from './tutorial-paced.mjs';
import { SONGS, songStandIns } from './tutorial-songfakes.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('import-songs', { v2: true });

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

test('TUT-IMPORT Import your song list: Quick paste four songs with their recordings, Find missing details fills length, BPM and lyrics; Sam has the list', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R);
  const init = clockScript(CLOCK);
  const pat = await J.phone('TUTIM-pat', [], L.INIT, L.VCTX);
  pat.t0 = Date.now();
  await songStandIns(pat.ctx);   // SHORTCUT: the lookups answered by the test
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTIM-sam', [], L.INIT, L.VCTX);
  sam.t0 = Date.now();
  const sp = sam.page;
  await harborStreet(J, pat, sam, { init });
  await bandArt(J, p);
  await J.openTab(sp, 'home', '#home-menu-btn');
  await artShows(sp);
  await J.openTab(sp, 'songs', '#song-search');
  await J.openTab(p, 'songs', '#songs-menu-btn');
  if (RECORD) await p.waitForTimeout(6500);   // the "saved" toasts have gone

  // ── Quick paste. ──
  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);   // the screen is up before its line is said
  R.say(pat, 'hook');
  await P.show(pat, p.locator('#library-list'));
  await P.settle(pat);
  R.say(pat, 'dots');
  await P.quick(pat, p.locator('#songs-menu-btn'));
  R.say(pat, 'paste');
  await P.tap(pat, p.locator('#songs-action-sheet .songs-sheet-btn', { hasText: 'Quick paste' }).first(), 'Quick paste',
    p.locator('#songs-action-sheet .songs-sheet-btn', { hasText: 'Quick paste' }).first().locator('.songs-sheet-btn-label'));
  await p.waitForSelector('#import-songs-textarea');
  R.say(pat, 'format');
  const help = p.locator('#import-songs-modal p').first();
  assert.match(flat(await help.innerText()), /^Paste one song per line: Title - Artist, Title, Artist, or two columns copied from a spreadsheet\./);
  await P.show(pat, help);
  await P.settle(pat);
  R.say(pat, 'typed');
  await R.type(pat, '#import-songs-textarea', SONGS.map((s) => s.title + ' - ' + s.artist).join('\n'));   // SHORTCUT: typed, a person pastes
  await P.settle(pat);
  R.say(pat, 'preview');
  await P.tap(pat, '#import-songs-preview-btn', 'Preview import');
  await p.waitForSelector('#import-songs-preview-list .ip-row');
  assert.equal(await p.locator('#import-songs-preview-list .import-song-check:checked').count(), 4);
  R.say(pat, 'check');
  await P.show(pat, p.locator('#import-songs-preview-list .ip-row').first());
  await P.settle(pat);
  R.say(pat, 'yt');
  await P.quick(pat, p.locator('#import-songs-preview-list .ip-lookup'));
  assert.equal(await p.isChecked('#import-songs-lookup'), true);
  R.say(pat, 'add');
  await P.tap(pat, '#import-songs-commit-btn', 'Add 4 songs');
  await waitForToast(p, (t) => t.text === 'Found recordings for 4 songs. Check them in Song details.', 30000);
  // The before: four songs, no lengths.
  R.say(pat, 'before');
  assert.match(flat(await p.innerText('#sc-songs')), /4 songs · lengths needed/);
  await P.show(pat, p.locator('#library-list'));
  await P.settle(pat);

  // ── Find missing details. ──
  R.say(pat, 'find');
  assert.equal(flat(await p.innerText('#songs-find-missing')), 'Find missing details (4)');
  await P.quick(pat, p.locator('#songs-find-missing'));
  R.say(pat, 'looking');
  await P.show(pat, p.locator('#oot-bulk .bk-prog'), 900);
  await P.settle(pat);
  R.say(pat, 'waiting');   // the lookups take a while; a line while they run
  await P.settle(pat);
  await p.waitForSelector('#oot-bulk .bk-fill', { timeout: 60000 });
  assert.equal(flat(await p.innerText('#oot-bulk .bk-prog')), 'Checked 4 of 4 songs. 12 details ticked in 4 songs.');
  await P.show(pat, p.locator('#oot-bulk .bk-prog'));
  await P.settle(pat);
  R.say(pat, 'results');
  const first = p.locator('#oot-bulk .bk-song').first();
  assert.match(flat(await first.innerText()), /^Harbor Lights · The Tidewaters ▶ video runs 4:11 Length for setlists 4:11 from MusicBrainz BPM 96 .*Lyrics page lyrics\.example\.test/);
  await P.show(pat, first, 2500);
  await P.settle(pat);
  R.say(pat, 'untick');
  await P.show(pat, first.locator('.bk-tick').first());
  await P.settle(pat);
  R.say(pat, 'fill');
  await P.tap(pat, '#oot-bulk .bk-fill', 'Fill 12 ticked details');
  await p.waitForSelector('#oot-still .sm-ok');
  R.say(pat, 'done');
  await P.tap(pat, '#oot-still .sm-ok', 'Done');
  await p.waitForSelector('#oot-still', { state: 'hidden' }).catch(() => {});
  // The after: every length, and the set's total.
  R.say(pat, 'after');
  await p.waitForFunction(() => /4 songs · 14:20/.test(document.getElementById('sc-songs').innerText));
  await P.show(pat, p.locator('#library-list'));
  await P.settle(pat);
  R.say(pat, 'song');
  await P.quick(pat, p.locator('#library-list .song-lib-card', { hasText: 'Harbor Lights' }).first().locator('.song-card-title'));
  await p.waitForSelector('#song-info-modal.on');
  R.say(pat, 'details');
  await P.show(pat, p.locator('#song-info-modal .mo, #song-info-modal').first(), 2500);
  await P.settle(pat);
  R.seg.end(g, pat);

  // ── Sam's phone. ──
  await sp.waitForFunction(() => /4 songs · 14:20/.test(document.getElementById('sc-songs').innerText), null, { timeout: 20000 });
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);   // the screen is up before its line is said
  R.say(sam, 'sam');
  await P.show(sam, sp.locator('#library-list'), 2000);
  await P.settle(sam);
  R.seg.end(g, sam);
  R.allQuotedChecked();
  console.log('[TUT-IMPORT taps]', JSON.stringify(P.taps()));

  // What it left behind: four songs, each with its recording, length, BPM and lyrics page.
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const lib = Object.values(await listDocs(testEnv, `bands/${B}/library`));
  const det = await listDocs(testEnv, `bands/${B}/songdetails`);
  assert.equal(lib.length, 4);
  for (const s of SONGS) {
    const row = lib.find((x) => x.title === s.title);
    assert.ok(row, s.title + ' added');
    assert.equal(row.artist, s.artist);
    const d = det[String(row.id)] || {};
    const all = JSON.stringify(Object.assign({}, row, d));
    assert.ok(all.includes(s.vid), s.title + ' has its recording');
    assert.ok(all.includes(s.bpm), s.title + ' has its BPM');
    assert.ok(all.includes('lyrics.example.test'), s.title + ' has its lyrics page');
  }
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) console.log('[TUT-IMPORT cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs, R.zooms)));
});
