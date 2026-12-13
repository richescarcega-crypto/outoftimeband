// Browser story TUT-IMPORT (TUT-RECUT lesson 10, Dec 12): "Import your song list", on two phones, in template 2, paced
// by tutorial-paced.mjs. Harbor Street Band has its five people, its logo and band photo (set off camera) and no songs.
// Pat: Songs ⋮ → Quick paste → four songs typed one per line as Title - Artist → Preview import → Also find a YouTube
// recording for each → Add 4 songs (the recordings are found) → the list, lengths still needed. Sam: his Songs tab has
// the four songs. Ends: "Next: Fill in missing details." (that lesson, tutorial-filldetails, fills them in).
//
// It also proves what it shows: the four songs are stored with the YouTube recording the lookup found.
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
import { richRules } from './tutorial-richrules.mjs';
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

test('TUT-IMPORT Import your song list: Quick paste four songs with their recordings; Sam has the list', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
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
  await J.openTab(p, 'home', '#home-menu-btn');
  await artShows(p);   // rule 7 and 10: the video starts on Home, with its logo and photo
  if (RECORD) await p.waitForTimeout(6500);   // the "saved" toasts have gone

  // ── Quick paste. ──
  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);   // the screen is up before its line is said
  R.say(pat, 'hook');
  await P.show(pat, p.locator('#tb-songs'));   // rule 18: the opening rings the button the next line taps
  await P.settle(pat);
  R.say(pat, 'tab');
  await P.quick(pat, p.locator('#tb-songs'));
  await p.waitForSelector('#songs-menu-btn', { state: 'visible' });
  R.say(pat, 'dots');
  await P.quick(pat, p.locator('#songs-menu-btn'));
  await RR.menu(pat, p.locator('#songs-action-sheet'), 'opts', ['Add new song', 'Quick paste', 'Suggest a song', 'Song suggestions', 'Share library']);
  R.say(pat, 'paste');
  await P.tap(pat, p.locator('#songs-action-sheet .songs-sheet-btn', { hasText: 'Quick paste' }).first(), 'Quick paste',
    p.locator('#songs-action-sheet .songs-sheet-btn', { hasText: 'Quick paste' }).first().locator('.songs-sheet-btn-label'));
  await p.waitForSelector('#import-songs-textarea');
  R.say(pat, 'format');
  const box = p.locator('#import-songs-textarea');
  assert.match(await box.getAttribute('placeholder'), /^Free Bird - Lynyrd Skynyrd\n/, 'the box shows an example, one song per line');
  // No zoom (rule 15): the narration names the example instead.
  await P.show(pat, box);
  await RR.type(pat, box, SONGS[0].title + ' - ' + SONGS[0].artist);   // one song typed, so the format is seen
  await P.settle(pat);
  R.say(pat, 'sheet');
  await P.show(pat, box);
  // SHORTCUT: the paste is filled in by the test: three songs as two spreadsheet columns (title, tab, artist).
  await RR.fill(pat, box, SONGS[0].title + ' - ' + SONGS[0].artist + '\n' + SONGS.slice(1).map((x) => x.title + '\t' + x.artist).join('\n'));
  await P.settle(pat);
  R.say(pat, 'preview');
  await P.tap(pat, '#import-songs-preview-btn', 'Preview import');
  await p.waitForSelector('#import-songs-preview-list .ip-row');
  assert.equal(await p.locator('#import-songs-preview-list .import-song-check:checked').count(), 4);
  R.say(pat, 'check');
  // SHOW-EACH (rule 16): the list, then the tick that leaves a song out.
  await R.showEach(pat, [p.locator('#import-songs-preview-list'), p.locator('#import-songs-preview-list .import-song-check').first()]);
  R.say(pat, 'yt');
  await P.quick(pat, p.locator('#import-songs-preview-list .ip-lookup'));
  assert.equal(await p.isChecked('#import-songs-lookup'), true);
  await RR.done(pat, p.locator('#import-songs-preview-list .ip-lookup'));   // the tick is seen
  R.say(pat, 'add');
  // Rich, Dec 13: before the Add, what it adds is ringed as it's said.
  await R.showEach(pat, [p.locator('#import-songs-preview-list'), p.locator('#import-songs-preview-list .ip-lookup')]);
  await P.tap(pat, '#import-songs-commit-btn', 'Add 4 songs');
  await waitForToast(p, (t) => t.text === 'Found recordings for 4 songs. Check them in Song details.', 30000);
  assert.match(flat(await p.innerText('#sc-songs')), /4 songs · lengths needed/);
  R.say(pat, 'one');
  await P.show(pat, p.locator('#library-list'));
  await P.settle(pat);

  R.seg.end(g, pat);

  // ── Sam's phone. ──
  await sp.waitForFunction(() => /4 songs/.test(document.getElementById('sc-songs').innerText), null, { timeout: 20000 });
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);   // the screen is up before its line is said
  R.say(sam, 'sam');
  await P.show(sam, sp.locator('#library-list'), 2000);
  await P.settle(sam);
  await R.closing(sam, 'next');
  R.seg.end(g, sam);
  R.allQuotedChecked();
  console.log('[TUT-IMPORT taps]', JSON.stringify(P.taps()));

  // What it left behind: four songs, each with its recording (lengths, tempos and lyrics are the next lesson).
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
  }
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) console.log('[TUT-IMPORT cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs, R.zooms)));
});
