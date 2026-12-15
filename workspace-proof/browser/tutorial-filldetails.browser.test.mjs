// Browser story TUT-FILL (TUT-RECUT lesson 11, Dec 12): "Fill in missing details", on two phones, in template 2, paced
// by tutorial-paced.mjs. One video from the old find-recording (its second half) and import-songs (its second half).
// Harbor Street Band has its five people, its logo and band photo, and four songs imported off camera through Import
// or paste songs, as that lesson ends (REQUEST 214): every detail found except Harbor Lights' tempo.
// Pat: Songs → Find missing details (1), explained → tap it → Harbor Lights checked again, its BPM still not found →
// See what's still missing → Fill in opens the song at its empty BPM box → Tap tempo → Save → back in Still missing,
// nothing left → Done → the button is gone. Sam: every song has its details.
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
//   - the four songs are imported off camera through the app's own Import or paste songs (the list is filled in by the test);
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
import { keepCut } from './tutorial-recut.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, harborStreet, clockScript, CLOCK } from './tutorial-kit.mjs';
import { bandArt, artShows, paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';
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
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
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
  // Off camera: the four songs, through Import or paste songs, as that lesson ends (REQUEST 214): every detail found
  // except Harbor Lights' tempo; Fill 11 details, then Still missing closed with its X.
  await J.openTab(p, 'songs', '#songs-menu-btn');
  await p.click('#songs-menu-btn'); await p.locator('.songs-sheet-btn', { hasText: 'Import or paste songs' }).first().click();
  await p.fill('#import-songs-textarea', SONGS.map((s) => s.title + ' - ' + s.artist).join('\n'));
  await p.click('#import-songs-preview-btn');
  assert.equal(await p.isChecked('#import-songs-lookup'), true, 'find details is on by default');
  await p.click('#import-songs-commit-btn');
  await p.waitForSelector('#oot-bulk .bk-fill:not([disabled])', { timeout: 60000 });
  await p.click('#oot-bulk .bk-fill');
  await p.waitForSelector('#oot-still .sm-close');
  await p.click('#oot-still .sm-close');
  await J.closeOverlays(p);
  await p.waitForFunction(() => (document.getElementById('songs-find-missing') || {}).textContent === 'Find missing details (1)', null, { timeout: 15000 });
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
  // REQUEST 214 (Rich, Dec 14): the lesson starts from what the import left: one blank, so the button shows (1).
  assert.equal(flat(await p.innerText('#songs-find-missing')), 'Find missing details (1)');
  R.say(pat, 'notice');
  await RR.along(pat, 'notice', [[p.locator('#songs-find-missing'), 'Find missing details']]);
  R.say(pat, 'find');
  await P.quick(pat, p.locator('#songs-find-missing'));
  R.say(pat, 'looking');
  await P.show(pat, p.locator('#oot-bulk .bk-prog'), 900);
  await p.waitForSelector('#oot-bulk .bk-still', { timeout: 60000 });
  await R.until();
  assert.equal(flat(await p.innerText('#oot-bulk .bk-prog')), 'Checked 1 of 1 song. Nothing selected.');
  const none = p.locator('#oot-bulk .bk-song', { hasText: 'Harbor Lights' }).locator('.bk-none');
  assert.match(flat(await none.innerText()), /^Not found: BPM/);
  R.say(pat, 'notfound');
  await RR.along(pat, 'notfound', [[none, 'beats per minute']]);
  R.say(pat, 'still');
  await P.tap(pat, '#oot-bulk .bk-still', "See what's still missing");
  await p.waitForSelector('#oot-still .sm-head');
  assert.match(flat(await p.innerText('#oot-still .sm-head')), /^1 song still needs something\.$/);
  // REQUEST 107 (Rich): what wasn't found is listed, and rung as it's said: Harbor Lights' tempo.
  const smRow = p.locator('#oot-still .sm-row');
  assert.equal(await smRow.count(), 1);
  assert.match(flat(await smRow.innerText()), /^Harbor Lights\s*BPM\s*Not found online · add it yourself/);
  R.say(pat, 'listed');
  await RR.along(pat, 'listed', [[smRow, 'Harbor Lights']]);
  // Calsongs review (Dec 14): the sheet's own Fill in opens the song at its blank (no Setlists → Songs → song detour).
  R.say(pat, 'fillin');
  await P.tap(pat, smRow.locator('.sm-fill'), 'Fill in');
  await p.waitForSelector('#song-info-modal.on #si-bpm');
  const bpm = p.locator('#song-info-modal #si-bpm');
  assert.equal(await bpm.inputValue(), '', 'the BPM box is empty');
  assert.equal(await p.inputValue('#song-info-modal #si-title-edit'), 'Harbor Lights', 'Fill in opened Harbor Lights');
  R.say(pat, 'empty');
  await RR.along(pat, 'empty', [[bpm, 'beats per minute box']]);
  // Rich's request 13 (Tap tempo, "and fill-details if BPM appears"): the empty BPM is filled with Tap tempo.
  const tt = p.locator('#song-info-modal #si-tap-tempo');
  await tt.scrollIntoViewIfNeeded();
  assert.equal(flat(await tt.innerText()).replace(/^\W+/, ''), 'Tap tempo');   // the button named in the line
  R.say(pat, 'type');
  await RR.along(pat, 'type', [[bpm, 'Type it in'], [tt, 'Tap tempo']]);
  R.say(pat, 'tapping');
  // Eight taps on the beat, 625 ms apart (96 BPM, Harbor Lights' tempo), said over as the line goes on, Tap tempo rung.
  // Each tap is timed from the first, so a slow click under the recorder doesn't stretch the beat.
  if (RECORD) await R.spot(pat, tt);
  { const t0 = Date.now(); for (let i = 0; i < 8; i++) { const left = t0 + i * 625 - Date.now(); if (left > 0) await p.waitForTimeout(left); await tt.click(); } }
  const tapped = Number(await bpm.inputValue());
  assert.ok(tapped >= 90 && tapped <= 102, 'Tap tempo filled in about 96 BPM: ' + tapped);
  await R.until();
  if (RECORD) await R.unspot(pat);
  R.say(pat, 'save');
  await P.tap(pat, '#si-save-btn', 'Save');
  await p.waitForSelector('#song-info-modal.on', { state: 'hidden' });
  // Still missing comes back after the Save, with nothing left.
  const smDone = p.locator('#oot-still .sm-done');
  await smDone.waitFor({ state: 'visible', timeout: 15000 });
  assert.match(flat(await p.innerText('#oot-still .sm-head')), /^Every song has its details\.$/);
  R.say(pat, 'back');
  await RR.along(pat, 'back', [[p.locator('#oot-still .sm-head'), 'Still missing'], [smDone, 'every song']]);
  R.say(pat, 'done');
  await P.tap(pat, '#oot-still .sm-ok', 'Done');
  await p.waitForSelector('#oot-still', { state: 'detached' }).catch(() => {});
  const fm = p.locator('#songs-find-missing');
  await fm.waitFor({ state: 'hidden', timeout: 15000 });
  R.say(pat, 'gone');
  await RR.along(pat, 'gone', [[p.locator('#library-list'), 'Every song']]);
  await P.settle(pat);
  R.seg.end(g, pat);

  // ── Sam's phone. ──
  await sp.waitForFunction(() => /4 songs/.test(document.getElementById('sc-songs').innerText), null, { timeout: 20000 });
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);
  R.say(sam, 'sam');
  await RR.along(sam, 'sam', [[sp.locator('#library-list'), 'Here they are']]);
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
