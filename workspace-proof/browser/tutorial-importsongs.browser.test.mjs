// Browser story TUT-IMPORT (TUT-RECUT lesson 10, Dec 12; re-taken Dec 14): "Import or paste songs", on two phones, in
// template 2, paced by tutorial-paced.mjs. It starts from the lesson band (lesson-band.mjs) before its four newest songs:
// Harbor Street Band with its history and 40 songs (the Pier Street Set, which uses the new ones, is left out). Pat: Songs ⋮ → Import or paste songs (only that item rung) → the paste box → Choose a file
// (.csv) → the preview of the file's four songs → a check mark cleared and set again → Also find a YouTube recording
// for each → Add 4 songs → the green note (recordings found) → Songs reads "lengths needed" (Rich, REQUESTS-LOG 47: a
// CSV file is the main path). Sam: their Songs tab has the four songs. Ends: "Next: Add a song with its recording and lyrics." (the
// add-song lesson; tutorial-filldetails fills in missing details). Review r1 (Dec 17): the Song options menu is named in full.
//
// It also proves what it shows: the four songs are stored with the YouTube recording the lookup found.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the lookups are answered by the test (tutorial-songfakes.mjs, context.route): the band's song helper (/song: Deezer and Genius, as live) and YouTube
//     with fictional songs by fictional artists, and the YouTube key and the helper's address injected (addInitScript) as a deploy sets
//     them; nothing leaves the machine;
//   - the phone's file picker is answered by the test with a fictional CSV (Playwright's setFiles: setInputFiles);
//   - SEEDED DATA: the bands' history (40 songs, gigs, setlists but the Pier Street Set, pay, chat, contacts) is written
//     straight to the emulator database with admin access (lesson-band.mjs seedHistory); join stamps and colours
//     rewritten (joinOrder);
//   - the invitation links are handed between phones by the test, off camera; Eli, Jo, Dana and Maya join on phones
//     that are closed straight after; the art and profile photos go to the app's pickers with setInputFiles;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples, a toast is waited out, never hidden (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat } from './tutorial-kit.mjs';
import { lessonBand, NEW_BATCH, HARBOR_SONGS } from './lesson-band.mjs';
import { bandArt, artShows, paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';
import { SONGS, songStandIns } from './tutorial-songfakes.mjs';
import { toastLine, keepCut } from './tutorial-recut.mjs';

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

test('TUT-IMPORT Import or paste songs: four songs with their recordings; Sam has the list', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const init = L.INIT;   // every phone, filmed or not: the kit's clock and the New here? banner dismissed (kit 8a1f457)
  const pat = await J.phone('TUTIM-pat', [], L.INIT, L.VCTX);
  pat.t0 = Date.now();
  await songStandIns(pat.ctx, { noTempo: ['Harbor Lights'] });   // SHORTCUT: the lookups answered by the test; one tempo isn't found (REQUEST 214)
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTIM-sam', [], L.INIT, L.VCTX);
  sam.t0 = Date.now();
  const sp = sam.page;
  void init;
  const { bands } = await lessonBand(J, testEnv, { pat, sam }, { without: [...NEW_BATCH.map((x) => 'harbor-song:' + x), 'set-pier'] });
  // TRUTH: the band has its other 40 songs and none of the four in the file yet.
  { const lib0 = Object.values(await listDocs(testEnv, `bands/${bands.harbor}/library`));
    assert.equal(lib0.length, HARBOR_SONGS.length - NEW_BATCH.length);
    assert.ok(!lib0.some((x) => SONGS.some((s) => s.title === x.title)), 'the four are new'); }
  await J.openTab(sp, 'home', '#home-menu-btn');
  await artShows(sp);
  await J.openTab(sp, 'songs', '#song-search');
  await J.openTab(p, 'home', '#home-menu-btn');
  await artShows(p);   // rule 7 and 10: the video starts on Home, with its logo and photo
  if (RECORD) await p.waitForTimeout(6500);   // the "saved" toasts have gone

  // ── Import or paste songs. ──
  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);   // the screen is up before its line is said
  R.say(pat, 'hook');   // review (Dec 24): the hook names no control, so nothing is ringed; the tab's own line rings it
  await P.settle(pat);
  R.say(pat, 'tab');
  await P.quick(pat, p.locator('#tb-songs'));
  await p.waitForSelector('#songs-menu-btn', { state: 'visible' });
  R.say(pat, 'dots');
  await P.quick(pat, p.locator('#songs-menu-btn'));
  // MENU RULE (bandleader, Dec 17): the menu stays open and is seen; no option is listed or rung.
  await p.locator('#songs-action-sheet .songs-sheet-btn').first().waitFor({ state: 'visible' });
  // HARD RULE 1 (request 477): nothing is said over the open menu; the tap's own 2 s hold shows it, then the item is tapped.
  const imp = p.locator('#songs-action-sheet .songs-sheet-btn', { hasText: 'Import or paste songs' }).first();
  assert.equal(flat(await imp.locator('.songs-sheet-btn-sub').innerText().catch(() => '')), 'Paste a list, or choose a spreadsheet file (.csv)');
  R.say(pat, 'paste');
  await P.tap(pat, imp, 'Import or paste songs', imp.locator('.songs-sheet-btn-label'));
  await p.waitForSelector('#import-songs-textarea');
  // Rich (REQUESTS-LOG 47, CSV-FILE): a spreadsheet saved as CSV is the main path; pasting a list is the alternative.
  const box = p.locator('#import-songs-textarea');
  assert.match(await box.getAttribute('placeholder'), /^Free Bird - Lynyrd Skynyrd\n/, 'the box shows an example, one song per line');
  R.say(pat, 'box');
  await RR.along(pat, 'box', [[box, 'paste a list']]);
  const fileBtn = p.locator('#import-songs-file-btn');
  assert.equal(flat(await fileBtn.innerText()), 'Choose a file (.csv)');
  R.say(pat, 'file');
  // SHORTCUT: the phone's file picker is answered by the test (Playwright's file chooser setFiles, i.e. setInputFiles)
  // with a fictional CSV: a header row and the four songs, title and artist.
  const CSV = ['Title,Artist', ...SONGS.map((x) => x.title + ',' + x.artist)].join('\r\n') + '\r\n';
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), P.quick(pat, fileBtn)]);
  await chooser.setFiles({ name: 'harbor-street-songs.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV, 'utf8') });
  await p.waitForSelector('#import-songs-preview-list .ip-row');
  assert.match(flat(await p.innerText('#import-songs-preview-summary')), /^harbor-street-songs\.csv · 4 songs\b/);
  assert.equal(await p.locator('#import-songs-preview-list .import-song-check:checked').count(), 4);
  R.say(pat, 'picked');
  // The file's name and count, then its songs, each rung as it's said.
  await RR.along(pat, 'picked', [[p.locator('#import-songs-preview-summary'), 'Its name'], [p.locator('#import-songs-preview-list'), 'songs show']]);
  // Calsongs review (Dec 14): the check mark is cleared on camera, on the first song (its title in view), then set again.
  const first = p.locator('#import-songs-preview-list .ip-row').first();
  const tick = first.locator('.import-song-check');
  await first.scrollIntoViewIfNeeded();
  R.say(pat, 'check');
  await P.quick(pat, tick);
  assert.equal(await tick.isChecked(), false, 'the check mark is cleared');
  assert.equal(flat(await p.innerText('#import-songs-commit-btn')), 'Add 3 songs');
  R.say(pat, 'recheck');
  // Language review (request 410): the button's new count is ringed as it's said, then the check mark is set again.
  if (RECORD) { await R.until(0.12, 0); await R.spot(pat, p.locator('#import-songs-commit-btn')); await R.untilPause(0, 0.45); await R.unspot(pat); }
  await P.quick(pat, tick);
  assert.equal(await tick.isChecked(), true, 'and set again');
  assert.equal(flat(await p.innerText('#import-songs-commit-btn')), 'Add 4 songs');
  // REQUEST 213 (Rich, Dec 14): every detail is found at import, so Find missing details never has to show. The box is
  // checked by default; it's rung as its line is said, not tapped.
  const look = p.locator('#import-songs-preview-list .ip-lookup');
  assert.equal(await p.isChecked('#import-songs-lookup'), true, 'checked by default');
  assert.equal(flat(await look.innerText()), 'Also find each song’s recording, length, BPM and lyrics page');
  R.say(pat, 'yt');
  await RR.along(pat, 'yt', [[look, 'With this option']]);
  R.say(pat, 'add');
  // Rich, Dec 13: before the Add, what it adds is ringed as it's said. The Add tap has its own line (calsongs review).
  // Review (import r1): the list is scrolled to the option by now, so "Four songs" rings the summary line ("· 4 songs").
  await RR.along(pat, 'add', [[p.locator('#import-songs-preview-summary'), 'Four songs'], [look, 'this option']]);
  R.say(pat, 'tapadd');
  // The recordings are found after the songs are added; the green note says so, said while it's up (toastLine).
  const foundNote = p.locator('#app-toast').filter({ hasText: /^Added 4 songs · found 4 recordings/ });
  R.afterNextTap(() => foundNote.waitFor({ state: 'visible', timeout: 30000 }));
  await P.tap(pat, '#import-songs-commit-btn', 'Add 4 songs');
  assert.equal(flat(await foundNote.innerText()), 'Added 4 songs · found 4 recordings. Now looking up their details.');
  await toastLine(R, P, pat, 'found', /^Added 4 songs · found 4 recordings/);
  // The details sheet opens on its own for the four songs just added, and checks each one.
  await p.waitForSelector('#oot-bulk .bk-prog', { state: 'visible' });
  R.say(pat, 'checks');
  // Review (import r2): MusicBrainz asks for one request a second, so song 1 takes a while; the line says what's on
  // screen ("song 1 of 4") and the progress stays ringed until the count moves.
  if (RECORD) assert.match(flat(await p.innerText('#oot-bulk .bk-prog')), /^Checking 1 of 4 · Harbor Lights/);
  if (RECORD) await R.spot(pat, p.locator('#oot-bulk .bk-prog'));
  await R.until(1, 0);
  // Review (import r1): "saved as soon as it's found" is said once the first details are saved, so the count rising
  // (2 of 4 → 4 of 4) plays under the line, not in silence.
  await p.waitForFunction(() => /saved so far/.test((document.querySelector('#oot-bulk .bk-prog') || {}).textContent || '') || !!document.querySelector('#oot-bulk .bk-still'), null, { timeout: 60000 });
  R.say(pat, 'nochange');
  if (RECORD) await R.spot(pat, p.locator('#oot-bulk .bk-prog'));
  // Take-5 review: the ring outlived the progress row by ~0.5 s and cut through the results. Recording only
  // (footage, page.evaluate): the page removes it, dim and all, on the very frame the results appear (take 6: the
  // kit's unspot keeps the dim 260 ms, which showed over the results).
  if (RECORD) await p.evaluate(() => { const o = new MutationObserver(() => { if (document.querySelector('#oot-bulk .bk-still')) { o.disconnect(); clearTimeout(window.__spotOff); const sp = document.getElementById('__spot'); if (sp) sp.remove(); } }); o.observe(document.body, { childList: true, subtree: true }); });
  await p.waitForSelector('#oot-bulk .bk-still', { timeout: 60000 });
  if (RECORD) await R.unspot(pat);
  await R.until(1, 0);   // DEAD-AIR (take 2, Dec 15: 3.6 s here): no extra hold; the results line follows at once
  // BULK-SAVE-AS-YOU-GO (request 327): each detail found is saved as its song is checked.
  assert.equal(flat(await p.innerText('#oot-bulk .bk-prog')), 'Checked 4 of 4 songs. Saved 11 details in 4 songs.');
  // REQUEST 215 (Rich, Dec 14): the saved checks, and each detail's source, beats per minute included. Rung on
  // Lighthouse Road, which has all three (Harbor Lights has no tempo found).
  const lr = p.locator('#oot-bulk .bk-song', { hasText: 'Lighthouse Road' }).first();
  assert.match(flat(await lr.innerText()), /^Lighthouse Road · June Calloway ▶ video runs 3:44 Length 3:44 ✓ Saved · from Deezer BPM 118 ✓ Saved .*Lyrics page genius\.com ↗ ✓ Saved · from Genius/);   // the shared stand-ins answer the band's helper (/song) as live does: Deezer and Genius. The film up now (cut when lookups went to MusicBrainz) names MusicBrainz until its retake
  R.say(pat, 'results');
  await R.showEach(pat, [0, 1, 2].map((i) => lr.locator('.bk-saved-row').nth(i)));
  await R.until(1, 0);
  R.say(pat, 'source');
  // Each detail's source, rung as it's named (review r1: the sources, not the details, are what's said).
  await RR.along(pat, 'source', [['dur', 'Each detail'], ['bpm', 'website'], ['lyrics', 'came from']].map(([f, w]) => [lr.locator(`.lk-row[data-f="${f}"] .lk-why`), w]), 200);
  R.say(pat, 'review');
  // Full test of 0b965ad1 (browser-8): with the helper answering all four songs at once, the saves finish together,
  // and a plain run tapped See what's left before the phone's copy of the library had them (three songs "Not looked up
  // yet"). The Songs page's own count behind the sheet says when it has: the tap waits for it, as a person's would.
  await p.waitForFunction(() => ((document.getElementById('songs-find-missing') || {}).textContent || '').trim() === 'Find missing details (1)', null, { timeout: 20000 });
  await P.tap(pat, '#oot-bulk .bk-still', "See what's left");
  // REQUEST 214 (Rich, Dec 14): one detail isn't found, so the Find missing details lesson has a real place to start.
  await p.waitForSelector('#oot-still .sm-head');
  assert.match(flat(await p.innerText('#oot-still .sm-head')), /^Filled 11 details in 4 songs · 1 song has details left to add\.$/);
  const smRow = p.locator('#oot-still .sm-row');
  assert.equal(await smRow.count(), 1);
  assert.match(flat(await smRow.innerText()), /^Harbor Lights Find online BPM · Tap tempo$/);
  R.say(pat, 'filled');
  await RR.along(pat, 'filled', [[p.locator('#oot-still .sm-head'), 'filled'], [smRow, "One wasn't found"]]);
  R.say(pat, 'close');
  await P.tap(pat, '#oot-still .sm-close', 'close');   // the X: its accessible name is Close What's left to add
  await p.waitForSelector('#oot-still', { state: 'detached' });
  // ONE-COUNT (request 341): the header and the button say the same number; See what's left opens the list.
  const fm = p.locator('#songs-missing-note');
  await fm.locator('.smn-review').waitFor({ state: 'visible' });
  assert.equal(flat(await fm.innerText()), "See what's left");
  assert.equal(flat(await p.innerText('#songs-find-missing')), 'Find missing details (1)');
  assert.match(flat(await p.innerText('#lib-count')), /· 1 needs details$/);
  R.say(pat, 'missing1');
  await RR.along(pat, 'missing1', [[p.locator('#lib-count'), '1 needs details'], [p.locator('#songs-find-missing'), 'Find missing details']]);
  // Request 480 (T9): the pointer to Fill in missing song details is cut (not one of the approved two).
  await P.settle(pat);

  R.seg.end(g, pat);

  // ── Sam's phone. ──
  await sp.waitForFunction((n) => new RegExp('\\b' + n + ' songs').test(document.getElementById('sc-songs').innerText), HARBOR_SONGS.length, { timeout: 20000 });
  // The four new songs are in Sam's list (alphabetical among 44, so not all on one screen); the line names the count,
  // which is what the screen shows (review, Dec 24: a line promises only what's shown).
  for (const s of SONGS) {
    const r = sp.locator('#library-list', { hasText: s.title });
    assert.equal(await r.count(), 1, s.title + ' is in Sam\'s list');
  }
  const libCount = sp.locator('#lib-count');
  assert.match(flat(await libCount.innerText()), new RegExp('^' + HARBOR_SONGS.length + ' songs · '), 'TRUTH: the count the line says');
  assert.ok(L.LINE.sam.text.includes(HARBOR_SONGS.length + ' songs'), 'the line says the same count');
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);   // the screen is up before its line is said
  R.say(sam, 'sam');
  await RR.along(sam, 'sam', [[libCount, HARBOR_SONGS.length + ' songs']]);
  await P.settle(sam);
  await R.closing(sam, 'next');
  R.seg.end(g, sam);
  R.allQuotedChecked();
  console.log('[TUT-IMPORT taps]', JSON.stringify(P.taps()));

  // What it left behind: four songs, each with its recording, length, BPM and lyrics page, except Harbor Lights' BPM (REQUESTS 213–214).
  const B = bands.harbor;
  const lib = Object.values(await listDocs(testEnv, `bands/${B}/library`));
  const det = await listDocs(testEnv, `bands/${B}/songdetails`);
  assert.equal(lib.length, HARBOR_SONGS.length, 'the 40 and the four');
  for (const s of SONGS) {
    const row = lib.find((x) => x.title === s.title);
    assert.ok(row, s.title + ' added');
    assert.equal(row.artist, s.artist);
    const d = det[String(row.id)] || {};
    const all = JSON.stringify(Object.assign({}, row, d));
    assert.ok(all.includes(s.vid), s.title + ' has its recording');
    const v = Object.assign({}, row, d);
    assert.ok(v.dur, s.title + ' has its length');
    if (s.title === 'Harbor Lights') assert.ok(!v.bpm, 'Harbor Lights has no BPM: not found, left for the next lesson');
    else assert.equal(String(v.bpm), s.bpm, s.title + ' has its BPM');
    assert.match(String(v.lyrics || ''), /genius\.com/, s.title + ' has its lyrics page');
  }
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) keepCut(L, { pat: vp, sam: vs }, R);   // the footage and cut plan, kept for a later re-cut (recut-kept.mjs)
  if (RECORD) console.log('[TUT-IMPORT cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs, R.zooms)));
});
