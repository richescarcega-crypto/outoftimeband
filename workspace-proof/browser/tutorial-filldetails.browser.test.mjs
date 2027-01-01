// Browser story TUT-FILL (TUT-RECUT lesson 11, Dec 12): "Fill in missing details", on two phones, in template 2, paced
// by tutorial-paced.mjs. One video from the old find-recording (its second half) and import-songs (its second half).
// It starts from the lesson band (lesson-band.mjs) before its four newest songs: Harbor Street Band with its history and
// 40 songs (the Pier Street Set, which uses the new ones, is left out); then the four are imported off camera through
// Import or paste songs, as that lesson ends (REQUEST 214): every detail found except Harbor Lights' tempo.
// Pat: Songs → "· 1 needs details" at the top, "Find missing details (1)" and "See what's left" (FIND-COUNT, ONE-COUNT),
// explained → See what's left → BPM on Harbor Lights' row opens the song at its empty BPM box → Tap tempo → Save → back
// in What's left to add, nothing left → Done → the count and the button are gone. Sam: Harbor Lights has the tapped BPM.
// Ends: "Next: Suggest a song."
//
// It also proves what it shows: the four songs are stored with the recording, length, BPM and lyrics page the lookup
// found, and nothing is left blank.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the lookups are answered by the test (tutorial-songfakes.mjs, context.route): MusicBrainz, GetSongBPM and YouTube
//     with fictional songs by fictional artists, and the YouTube and BPM keys injected (addInitScript) as a deploy sets
//     them; nothing leaves the machine;
//   - a detail that isn't found: the GetSongBPM stand-in has no tempo for Harbor Lights (songStandIns noTempo), so
//     What's left to add lists it and its BPM box stays empty; Pat fills it with Tap tempo on camera;
//   - the four songs are imported off camera through the app's own Import or paste songs (the list is filled in by the test);
//   - SEEDED DATA: the bands' history (40 songs, gigs, setlists but the Pier Street Set, pay, chat, contacts) is written
//     straight to the emulator database with admin access (lesson-band.mjs seedHistory); join stamps and colours
//     rewritten (joinOrder);
//   - the invitation links are handed between phones by the test, off camera; Eli, Jo, Dana and Maya join on phones
//     that are closed straight after; the art and profile photos go to the app's pickers with setInputFiles;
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
import { RECORD, lesson, recorder, cut2, flat, saveCut } from './tutorial-kit.mjs';
import { lessonBand, NEW_BATCH, HARBOR_SONGS } from './lesson-band.mjs';
import { bandArt, artShows, paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';
import { glide } from './tutorial-holddim.mjs';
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
  // Take-9 review: a ring that doesn't scroll. R.spot's scrollIntoViewIfNeeded moved Sam's form ~120 px in one frame
  // to ring a BPM box that was already in view. In view (below the sheet's header, inside the phone): ringed where it
  // is; otherwise R.spot as before. Footage only (page.evaluate); the plain run checks the place.
  const ringHere = async (s, loc) => {
    const b = await loc.boundingBox();
    const inView = !!b && await s.page.evaluate((b) => { const h = document.querySelector('#song-info-modal.on .moh'), top = h ? h.getBoundingClientRect().bottom : 0;
      return (b.y >= top - 1 || (h && h.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)))) && b.y + b.height <= innerHeight; }, b);
    if (!RECORD) return inView;
    if (!inView) { await R.spot(s, loc); return false; }
    await s.page.evaluate((b) => window.__spot(b), b); R.commit(true);
    return true;
  };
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
  void init;
  // Request 480 (T1): Add a song with its recording and lyrics comes just before this lesson in Help and ends with
  // Saltwater Shuffle as song 45, so the band has it here too (seeded as that lesson's Save leaves it).
  const { bands } = await lessonBand(J, testEnv, { pat, sam }, { without: [...NEW_BATCH.map((x) => 'harbor-song:' + x), 'set-pier'], added: ['saltshuffle'] });
  // TRUTH: the band has its other 40 songs and Saltwater Shuffle, every detail filled, and none of the four yet.
  { const lib0 = Object.values(await listDocs(testEnv, `bands/${bands.harbor}/library`));
    assert.equal(lib0.length, HARBOR_SONGS.length - NEW_BATCH.length + 1);
    assert.ok(!lib0.some((x) => SONGS.some((s) => s.title === x.title)), 'the four are new'); }
  await J.openTab(sp, 'home', '#home-menu-btn');
  await artShows(sp);
  // Off camera: the four songs, through Import or paste songs, as that lesson ends (REQUEST 214): every detail found
  // except Harbor Lights' tempo, saved as it checks; See what's left, then What's left to add closed with its X.
  await J.openTab(p, 'songs', '#songs-menu-btn');
  await p.click('#songs-menu-btn'); await p.locator('.songs-sheet-btn', { hasText: 'Import or paste songs' }).first().click();
  await p.fill('#import-songs-textarea', SONGS.map((s) => s.title + ' - ' + s.artist).join('\n'));
  await p.click('#import-songs-preview-btn');
  assert.equal(await p.isChecked('#import-songs-lookup'), true, 'find details is on by default');
  await p.click('#import-songs-commit-btn');
  await p.waitForSelector('#oot-bulk .bk-still', { timeout: 60000 });   // saved as it checked (BULK-SAVE-AS-YOU-GO)
  await p.click('#oot-bulk .bk-still');
  await p.waitForSelector('#oot-still .sm-close');
  await p.click('#oot-still .sm-close');
  await J.closeOverlays(p);
  await p.waitForSelector('#songs-missing-note .smn-review', { timeout: 15000 });
  await J.openTab(p, 'home', '#home-menu-btn');
  await artShows(p);   // rule 7 and 10: the video starts on Home, with its logo and photo
  await J.openTab(sp, 'songs', '#song-search');
  if (RECORD) await p.waitForTimeout(6500);   // the "saved" and "found" toasts have gone

  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);   // the screen is up before its line is said
  R.say(pat, 'hook');
  // Take-8 review: the hook doesn't name the Songs tab, so nothing is ringed under it; the tab's own line rings it.
  await P.settle(pat);
  R.say(pat, 'tab');
  await P.quick(pat, p.locator('#tb-songs'));
  // FIND-COUNT (Rich, Dec 17): the import looked every song up, so the button is gone and the quiet line says so.
  const note = p.locator('#songs-missing-note');
  await note.locator('.smn-review').waitFor({ state: 'visible' });
  // ONE-COUNT (request 341): the header and the button say the same number: one song still needs a detail.
  assert.equal(flat(await note.innerText()), "See what's left");
  assert.equal(flat(await p.innerText('#songs-find-missing')), 'Find missing details (1)');
  assert.match(flat(await p.innerText('#lib-count')), /· 1 needs details$/);
  R.say(pat, 'notice');
  await RR.along(pat, 'notice', [[p.locator('#lib-count'), 'The top'], [p.locator('#songs-find-missing'), 'Find missing details']]);
  R.say(pat, 'still');
  await P.tap(pat, '#songs-missing-note .smn-review', "See what's left");
  await p.waitForSelector('#oot-still .sm-head');
  assert.match(flat(await p.innerText('#oot-still .sm-head')), /^1 song has details left to add\.$/);
  // REQUEST 107 (Rich): what wasn't found is listed, and rung as it's said: Harbor Lights' tempo.
  const smRow = p.locator('#oot-still .sm-row');
  assert.equal(await smRow.count(), 1);
  assert.match(flat(await smRow.innerText()), /^Harbor Lights Find online BPM · Tap tempo$/);
  R.say(pat, 'listed');
  await RR.along(pat, 'listed', [[smRow, 'Harbor Lights'], [smRow.locator('.sm-chip[data-f="bpm"]'), 'beats per minute']]);
  // Review r1 (Dec 17): the title says autofill, so the two online buttons are named and ringed too.
  const findOne = smRow.locator('.sm-fill'), again = p.locator('#oot-still .sm-again');
  assert.equal(flat(await findOne.innerText()), 'Find online');
  assert.equal(flat(await again.innerText()), 'Find missing details (1)', 'ONE-COUNT: the same number as the button on Songs');
  // Review r2 (Dec 18): one sentence a line, so each caption is a whole sentence.
  R.say(pat, 'findonline');
  await RR.along(pat, 'findonline', [[findOne, 'Find online']]);
  R.say(pat, 'searchagain');
  await RR.along(pat, 'searchagain', [[again, 'Find missing details']]);
  // Each blank is its own button: BPM opens the song at its empty BPM box (no Setlists → Songs → song detour).
  R.say(pat, 'fillin');
  // Timing review polish (35.7 s): the ring covered half of the "BPM · Tap tempo" button; the whole button is ringed and
  // tapped, its word BPM checked against the line.
  { const chip = smRow.locator('.sm-chip[data-f="bpm"]'); await P.tap(pat, chip, 'BPM', chip.locator('.sm-cl')); }   // review: the mark on the chip's word BPM (same button)   // the chip's own word; "· Tap tempo" beside it is a hint
  await p.waitForSelector('#song-info-modal.on #si-bpm');
  const bpm = p.locator('#song-info-modal #si-bpm');
  assert.equal(await bpm.inputValue(), '', 'the BPM box is empty');
  assert.equal(await p.inputValue('#song-info-modal #si-title-edit'), 'Harbor Lights', 'BPM opened Harbor Lights');
  // FILL-SCROLL-CLEAN (take-4 review, Dec 23): the app opens the song at its BPM box with no box cut in half under the
  // header (the test's mouse-wheel nudge, which made the form hop 40 px in a silent gap, is gone). Read-only check.
  if (RECORD) await p.waitForTimeout(300);
  const cut = await p.evaluate(() => { const mo = document.querySelector('#song-info-modal .mo'), hb = mo.querySelector('.moh').getBoundingClientRect().bottom;
    return [...mo.querySelectorAll('input, textarea, select')].filter((x) => { const r = x.getBoundingClientRect(); return r.height && r.top < hb && r.bottom > hb; })
      .map((x) => { const r = x.getBoundingClientRect(); return `${x.id || x.className}@${Math.round(r.top)}-${Math.round(r.bottom)} hb ${Math.round(hb)} st ${mo.scrollTop}/${mo.parentElement.scrollTop} vis ${getComputedStyle(x).visibility}`; }); });
  assert.deepEqual(cut, [], 'no box is cut in half under the header');
  // Rich's request 13 (Tap tempo, "and fill-details if BPM appears"): the empty BPM is filled with Tap tempo.
  const tt = p.locator('#song-info-modal #si-tap-tempo');
  await tt.scrollIntoViewIfNeeded();
  assert.equal(flat(await tt.innerText()).replace(/^\W+/, ''), 'Tap');   // the button named in the line (it reads Tap, then Again)
  // Frame review (Dec 23): the form scrolled ~40 px just as the next line began. Let it settle first, then check
  // the BPM box holds still through the line. Take-40 review: 3.6 s without words from "tap BPM" to this line; the
  // settle is 250 ms (the 300 ms wait above already lets the opened form come to rest).
  // A bandmate's notice can slide over the sheet's title just now; anyone would let it pass before reading on.
  await p.waitForFunction(() => { const b = document.getElementById('app-banner'); return !b || getComputedStyle(b).display === 'none'; }, null, { timeout: 15000 });
  await P.hold(pat, 250);
  const bpmAt = await bpm.boundingBox();
  // Take-8 review: the BPM box is ringed from its words and the ring stays up into the next line, which names it first
  // ("Type it in"): it used to drop for 4 frames between the two lines and come back on the same box.
  // Take-9 review: "Harbor Lights" is ringed from the line's start (the song's title in the sheet's header), and the
  // ring moves straight to the BPM box at its words (no gap, no scroll: the box holds still).
  const siTitle = p.locator('#song-info-modal #si-title');
  assert.equal(flat(await siTitle.innerText()), 'Harbor Lights', "the sheet's title is the song the line names");
  R.say(pat, 'empty');
  assert.ok(await ringHere(pat, siTitle), "the song's title is in view: " + await siTitle.evaluate((e) => { const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return `title ${Math.round(r.top)}-${Math.round(r.bottom)} of ${innerHeight}, on top there: ${t ? t.tagName + '#' + t.id + '.' + t.className + ' "' + t.textContent.slice(0, 60) + '"' : 'nothing'}`; }));
  await RR.untilWord(pat, 'empty', ' beats per minute box');
  assert.ok(await ringHere(pat, bpm), 'the BPM box is in view');
  await R.until(1, 0); await P.hold(pat, 400);
  assert.ok(Math.abs((await bpm.boundingBox()).y - bpmAt.y) < 2, 'the BPM box held still while its line was said');
  R.say(pat, 'type');
  await ringHere(pat, bpm);   // the same box, already ringed (where it is): the voice starts now
  // Review (Dec 23): the button must stay put under the finger for all eight taps (the form used to jump up after tap 2).
  const ttAt = await tt.boundingBox();
  const sheet = p.locator('#song-info-modal .mo').first(), sheetAt = await sheet.boundingBox();
  // BPM-OPEN-NO-KEYBOARD (take-3 review): the BPM box isn't focused, so the first tap doesn't switch off a keyboard layout.
  assert.notEqual(await p.evaluate(() => document.activeElement && document.activeElement.id), 'si-bpm', 'the BPM box opens without the keyboard');
  // Take-8 review (the short tap): the ring moves straight to Tap tempo as it's named (no gap), and the first tap lands
  // as "…tap along with the beat." ends, not 0.77 s into the next line.
  await RR.untilWord(pat, 'type', ' the Tap button');
  if (RECORD) await R.spot(pat, tt);
  const ttRingAt = Date.now();
  // Take-8 review: the dim dropped for 1–3 frames on every tap (the footage's tap mark takes the ring away on each
  // press). Through the eight taps the ring is kept out of its reach (footage only, page.evaluate) and moved in place.
  const keep = (on) => (RECORD ? p.evaluate((on) => { const s = document.getElementById(on ? '__spot' : '__spotKeep'); if (s) s.id = on ? '__spotKeep' : '__spot'; }, on) : null);
  const moveKept = async (loc) => { if (!RECORD) return; const b = await loc.boundingBox();
    await p.evaluate((b) => { const k = document.getElementById('__spotKeep'); if (k) k.id = '__spot'; window.__spot(b); const s = document.getElementById('__spot'); if (s) s.id = '__spotKeep'; }, b); };
  await keep(true);
  // Take-9 review: the click lands ~0.3 s after it's issued under the recorder, so the first tap still came 0.28–0.30 s
  // after "…with the beat." It now goes as P.tap's does (tutorial-action.mjs): from 0.3 s before the words end the mark
  // is put down on Tap tempo (__premark, footage only), and the press follows 0.12 s later.
  await R.untilWords(-0.3);
  if (RECORD) { const b = await tt.boundingBox(); await p.evaluate(([x, y]) => window.__premark && window.__premark(x, y), [b.x + b.width / 2, b.y + b.height / 2]); await p.waitForTimeout(120); }
  // Eight taps on the beat, 625 ms apart (96 BPM, Harbor Lights' tempo): the first ends "type", the rest go on under
  // "tapping". Each tap is timed from the first, so a slow click under the recorder doesn't stretch the beat.
  // Take-4 review: "The number updates with each tap" rings the BPM box (the number) from those words on.
  const tapLine = L.LINE.tapping.text, numAt = L.wordEnd ? L.wordEnd('tapping', tapLine.indexOf('. The number')) : null;
  const numMs = (numAt != null ? numAt : L.dur('tapping') * tapLine.indexOf('. The number') / tapLine.length) * 1000;
  let lineT = 0, moved = !RECORD, firstHold = 0;
  { const t0 = Date.now();
    for (let i = 0; i < 8; i++) {
      const due = t0 + i * 625;
      if (i && !moved && lineT + numMs < due) { const w = lineT + numMs - Date.now(); if (w > 0) await p.waitForTimeout(w); await moveKept(bpm); moved = true; }
      const left = due - Date.now(); if (left > 0) await p.waitForTimeout(left);
      if (!i) firstHold = Date.now() - ttRingAt;
      await tt.click();
      if (!i) { await R.untilWords(0.3); R.say(pat, 'tapping'); R.commit(); lineT = Date.now(); }
    } }
  if (!moved) await moveKept(bpm);
  if (RECORD) assert.ok(firstHold >= 950, `Tap tempo was ringed about 1 s before its first tap (${firstHold} ms)`);
  const ttEnd = await tt.boundingBox();
  const sheetEnd = await sheet.boundingBox();
  assert.ok(Math.abs(sheetEnd.y - sheetAt.y) < 2, `the song sheet held still through all eight taps (${sheetAt.y} → ${sheetEnd.y})`);
  // The bug was a ~100 px jump; a few px (the button's own label changing) is still under the same fingertip.
  assert.ok(Math.abs(ttEnd.y - ttAt.y) < 12, `Tap tempo stayed put while tapping (${ttAt.y} → ${ttEnd.y})`);
  // Frame review (Dec 23): the button used to change width with its label ("Keep tapping", "Tap · 96"), so it slid
  // sideways under the finger and each tap mark vanished early. It now keeps one width.
  assert.ok(Math.abs(ttEnd.x - ttAt.x) < 2 && Math.abs(ttEnd.width - ttAt.width) < 2, `Tap tempo kept its place and width (${ttAt.x},${ttAt.width} → ${ttEnd.x},${ttEnd.width})`);
  const tapped = Number(await bpm.inputValue());
  assert.ok(tapped >= 90 && tapped <= 102, 'Tap tempo filled in about 96 BPM: ' + tapped);
  await R.until();
  await keep(false);   // the ring stays on the BPM box until Save's own ring takes it over (no gap)
  R.say(pat, 'save');
  // Check S (Dec 29): cut from the press to the list with nothing left to add (no frame of the old song sheet).
  let h = { g };
  saveCut(R, pat, h, () => { const d = document.querySelector('#oot-still .sm-done'); return !document.querySelector('#song-info-modal.on') && !!d && d.getClientRects().length > 0; });
  await P.tap(pat, '#si-save-btn', 'Save');
  g = h.g;
  await p.waitForSelector('#song-info-modal.on', { state: 'hidden' });
  // What's left to add comes back after the Save, with nothing left.
  const smDone = p.locator('#oot-still .sm-done');
  await smDone.waitFor({ state: 'visible', timeout: 15000 });
  // FILL-DETAILS-TRUTH (Dec 24): the headline names what is checked; Key and lead vocal are said to be optional.
  assert.match(flat(await p.innerText('#oot-still .sm-head')), /^Every song has its artist, length, BPM and lyrics page\.$/);
  assert.match(flat(await smDone.innerText()), /^Key and lead vocal are up to you/);
  R.say(pat, 'back');
  // Take-8 review: the headline "Every song has its details." is ringed while those words are said; "the list" rings
  // the sheet's title.
  // Take-9 review: the headline's ring isn't taken down at the line's end (one undimmed frame before Done's ring); Done's
  // tap moves it straight there. The same timing as RR.along (each ring from its own word's start).
  { const back = [[p.locator('#oot-still-title'), 'the list'], [p.locator('#oot-still .sm-head'), 'Every song has its artist']];
    const text = L.LINE.back.text; let from = 0;
    for (const [loc, w] of back) {
      await loc.waitFor({ state: 'visible', timeout: 15000 });
      const i = text.indexOf(w, from); assert.ok(i >= 0, `"back" says "${w}"`); from = i + w.length;
      const ws = loc === back[0][0] ? 0 : L.wordStart ? L.wordStart('back', i) : null;   // check G: the first ring comes with the line
      await R.until(Math.max(0, (ws != null ? ws : L.dur('back') * i / text.length) - 0.05) / L.dur('back'), 0);
      await R.spot(pat, loc);
    }
    await R.until(1, 0); await P.hold(pat, 400); }
  R.say(pat, 'done');
  h = { g };
  saveCut(R, pat, h, () => !document.getElementById('oot-still') && !document.querySelector('#songs-find-missing:not([hidden])')?.offsetParent);
  await P.tap(pat, '#oot-still .sm-ok', 'Done');
  g = h.g;
  await p.waitForSelector('#oot-still', { state: 'detached' }).catch(() => {});
  await note.waitFor({ state: 'hidden', timeout: 15000 });
  assert.equal(await p.locator('#songs-find-missing').isVisible(), false);
  assert.doesNotMatch(flat(await p.innerText('#lib-count')), /needs details/, 'the count is gone too (the gone line says so)');
  R.say(pat, 'gone');
  await RR.along(pat, 'gone', [[p.locator('#lib-count'), 'No song needs']]);
  await P.settle(pat);
  R.seg.end(g, pat);

  // ── Sam's phone. ──
  await sp.waitForFunction((n) => new RegExp('\\b' + n + ' songs').test(document.getElementById('sc-songs').innerText), HARBOR_SONGS.length + 1, { timeout: 20000 });
  g = R.seg.start(sam, 'sam');
  // Take-9 review: the cut switched to Sam's phone 0.7 s before this line. The footage starts 0.1 s after the start
  // marker is gone (cut2), and the line must come at least 0.3 s into it: it now comes 0.45 s after the marker goes.
  if (RECORD && g.startMark) { while (g.startMark.off == null) await sp.waitForTimeout(25); await P.hold(sam, 450); } else await P.hold(sam, 1200);
  // Timing review polish (75.2 s): the whole list was ringed with no added detail in view; the list glides to Harbor
  // Lights first, which is ringed at "Here they are".
  const sCard = sp.locator('#library-list .song-lib-card', { hasText: 'Harbor Lights' }).first();
  if (RECORD) await glide(sp, sCard, { margin: 120, ms: 700 });
  R.say(sam, 'sam');
  await RR.along(sam, 'sam', [[sCard, 'Your bandmates']]);
  await P.settle(sam);
  R.say(sam, 'samopen');
  await P.quick(sam, sCard);
  await sp.waitForSelector('#song-info-modal.on', { timeout: 15000 });
  const sBpm = sp.locator('#song-info-modal.on #si-bpm');
  assert.equal(await sBpm.inputValue(), String(tapped), "Sam's phone has the BPM Pat tapped");
  R.say(sam, 'sambpm');
  // Take-4 review: the box only, not Tap tempo beside it. Take-9 review: ringed where it is (R.spot scrolled the form
  // ~120 px in one frame), held as P.show does: to the line's end and at least 1.5 s.
  // Timing review (85.3 s): the BPM box sat cut off at the sheet's bottom edge; it glides to mid-screen first.
  if (RECORD) await glide(sp, sBpm, { margin: 260, ms: 700 });
  else await sBpm.scrollIntoViewIfNeeded();
  const sBpmAt = await sBpm.boundingBox();
  assert.ok(await ringHere(sam, sBpm), "the BPM box is in view on Sam's phone");
  if (RECORD) { await Promise.all([R.until(1, 0), sp.waitForTimeout(1500)]); await R.unspot(sam); await sp.waitForTimeout(300); }
  assert.ok(Math.abs((await sBpm.boundingBox()).y - sBpmAt.y) < 2, "Sam's form held still while the BPM box was ringed");
  await P.settle(sam);
  // Timing review polish (88.7 s): it ended with the song sheet open; it closes (the X, no line of its own) first.
  await R.closeTap(sam, sp.locator('#song-info-modal.on [aria-label="Close song details"]'));
  await sp.waitForFunction(() => !document.querySelector('#song-info-modal.on'), null, { timeout: 10000 });
  if (RECORD) await sp.waitForTimeout(500);
  if (RECORD) { await sp.evaluate(() => window.__spot(null, true)); await sp.waitForTimeout(200); }
  await R.closing(sam, 'next');
  R.seg.end(g, sam);
  R.allQuotedChecked();
  console.log('[TUT-FILL taps]', JSON.stringify(P.taps()));

  // What it left behind: four songs, each with its recording, length, BPM and lyrics page.
  const B = bands.harbor;
  const lib = Object.values(await listDocs(testEnv, `bands/${B}/library`));
  const det = await listDocs(testEnv, `bands/${B}/songdetails`);
  assert.equal(lib.length, HARBOR_SONGS.length + 1, 'the 40, the four and Saltwater Shuffle');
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
