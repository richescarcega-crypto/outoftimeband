// Browser story TUT-P (TUT-RECUT lesson 8, Dec 12): "Suggest a song", on two phones, in template 2, paced by
// tutorial-paced.mjs. It starts from the lesson band (lesson-band.mjs): Harbor Street Band with its history and its
// 44 songs, and no song suggestions yet.
// Sam: Songs ⋮ → Suggest a song → Find "neon tide tidewaters" → pick a version (length and lyrics
// page fill in) → a note → Suggest song. Pat: Songs ⋮ → Song suggestions shows Sam's recording and details → 👍 →
// Accept into Songs → the song is in Songs with its details. Ends: "Next: Build a timed setlist."
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/propose-song/ and tutorials/.
//
// Demo data only: The Tidewaters and Neon Tide are made up, and so is every video, length and lyrics address.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - YouTube and MusicBrainz are answered by the test (context.route) with made-up recordings; nothing leaves the
//     machine; the YouTube search key is injected (addInitScript) as a build configures it;
//   - album art: the iTunes search and its picture are answered by the test with a made-up cover;
//   - the band's lyrics helper is answered by the test too (its address injected the same way): the tempo comes from
//     it, as Deezer's would on staging and live;
//   - SEEDED DATA: the bands' history (songs, gigs, setlists, pay, chat, contacts) is written straight to the emulator
//     database with admin access (lesson-band.mjs seedHistory); join stamps and colours rewritten (joinOrder);
//   - the invitation links are handed between phones by the test, off camera; Eli, Jo, Dana and Maya join on phones
//     that are closed straight after; the art and profile photos go to the app's pickers with setInputFiles;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the test holds the lookup's last MusicBrainz answer (the work's lyrics page) until "The app looks up that
//     recording's details." has been said, so the "Looking it up online" card is seen, ringed, through its line (on a
//     phone the lookup takes its own few seconds);
//   - the suggestion sheet and the song's page are glided (their scroll position set each frame by page code; a person
//     would swipe) to "Why this song?", to Suggest song and to Length..recording, so no ring jumps the screen (frame
//     reviews, Dec 23 and take 21);
//   - the search box's focus on the sheet's opening is let go at once (a focusin listener, page code) until the find
//     line rings it, then the typing focuses it (take-24 review: its gold border showed before its ring);
//   - the search box and the note box are let go with blur() once typed in (take-23 review: a tap on the empty title
//     row showed on camera; on a phone the keyboard's Done does this, unseen);
//   - footage only (take-21 review): a plain dim is held from the Suggest a song and Suggest song taps until the new
//     sheet's first ring (tutorial-holddim.mjs), and the ring follows the lookup card as Found it replaces it (a
//     MutationObserver puts it on the new heading before the frame is painted); the plain run puts the kit's ring up
//     itself (FOOTAGE2) to prove both;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { toastTap, toastLine, keepCut } from './tutorial-recut.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, fakeYouTube, flat, FOOTAGE2 } from './tutorial-kit.mjs';
import { lessonBand, HARBOR_SONGS } from './lesson-band.mjs';
import { glide, glideStep, holdDim, holdDimPrep, holdDimProof, inView } from './tutorial-holddim.mjs';
import { bandArt, artShows, paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('propose-song', { v2: true });
// Review r1-D: the kit's toastsGone treats a fixed toast (offsetParent null) as gone, so it never waits; this waits for
// the app's toast to fade for real (display none or opacity 0). Recording only.
const toastFaded = (pg) => (RECORD ? pg.waitForFunction(() => { const t = document.getElementById('app-toast'); return !t || t.style.display === 'none' || getComputedStyle(t).opacity === '0'; }, null, { timeout: 12000 }).catch(() => {}) : Promise.resolve());

const ART = 'The Tidewaters';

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
const YT = [{ match: 'neon', list: [
  { id: 'Lka7ga1Feuf', yt: 'The Tidewaters - Neon Tide (Official Video)', channel: 'Tidewaters Official', len: 'PT4M31S', hue: 280, label: 'Neon Tide' },
  { id: 'z4U5fBZY8mi', yt: 'Neon Tide', channel: 'The Tidewaters - Topic', len: 'PT4M14S', hue: 200, label: 'Neon Tide' },
  { id: 'I6ZB0cqDAR2', yt: 'The Tidewaters - Neon Tide (Acoustic)', channel: 'Pier Street Sessions', len: 'PT3M52S', hue: 30, label: 'Acoustic' }],
  // More results: the next three (the bandleader, Dec 14: "if none of those versions match … find the next three").
  more: [
  { id: 'Qm3Live0Pier', yt: 'The Tidewaters - Neon Tide (Live at the Pier)', channel: 'Tidewaters Official', len: 'PT5M02S', hue: 330, label: 'Live' },
  { id: 'R8mstr2019x', yt: 'Neon Tide (2019 Remaster)', channel: 'The Tidewaters - Topic', len: 'PT4M15S', hue: 160, label: 'Remaster' },
  { id: 'Cv9HarborLt', yt: 'Neon Tide - Tidewaters cover', channel: 'Harbor Lights Duo', len: 'PT3M40S', hue: 60, label: 'Cover' }] }];
const LYRICS = 'https://genius.com/The-tidewaters-neon-tide-lyrics'   // a real-looking lyrics site for the fictional song;
// The lyrics helper's /bpm answer for the studio recording (Deezer through the helper, as on staging and live).
const HELPER = 'https://lyrics-helper.example.test';
// Album art, looked up like Songs (iTunes search by song and artist): a made-up cover for the made-up song.
const COVER = '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff3d9a"/><stop offset="1" stop-color="#2a0b5e"/></linearGradient></defs><rect width="300" height="300" fill="url(#g)"/><circle cx="150" cy="128" r="70" fill="none" stroke="#7ff6ff" stroke-width="10"/><path d="M40 230 Q95 200 150 230 T260 230" fill="none" stroke="#7ff6ff" stroke-width="8"/><text x="150" y="282" font-family="Arial" font-weight="700" font-size="30" fill="#fff" text-anchor="middle">NEON TIDE</text></svg>';
async function albumArt(ctx) {
  await ctx.route('https://itunes.apple.com/search**', (route) => {
    const q = (new URL(route.request().url()).searchParams.get('term') || '').toLowerCase();
    route.fulfill({ json: /neon tide/.test(q) ? { resultCount: 1, results: [{ trackName: 'Neon Tide', artistName: ART, artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/demo-neon-tide/100x100bb.jpg' }] } : { resultCount: 0, results: [] } });
  });
  await ctx.route('https://is1-ssl.mzstatic.com/**', (route) => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: COVER }));
}
async function tempoHelper(ctx) {
  await ctx.addInitScript((u) => { window.OOT_LYRICS_URL = u; }, HELPER);
  await ctx.route(HELPER + '/**', (route) => {
    const u = new URL(route.request().url());
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (u.pathname === '/bpm') return route.fulfill({ headers: cors, json: /neon tide/i.test(u.searchParams.get('title') || '') ? { ok: true, source: 'deezer', ver: 2, found: true, bpm: 118, url: 'https://www.deezer.com/track/918273645', title: 'Neon Tide' } : { ok: true, source: 'deezer', ver: 2, found: false, why: 'no-match' } });
    route.fulfill({ headers: cors, json: { ok: true, found: false } });
  });
}
// Frame review (Dec 23): the "Looking it up online" card flashed, ringed, 6 frames before Found it. While `mbHold` is
// set, the work's answer (the lookup's last MusicBrainz call) waits for the test to open it.
let mbHold = null;
const gate = () => { let open; const promise = new Promise((r) => { open = r; }); return { promise, open }; };
async function musicBrainz(ctx) {
  await ctx.route('https://musicbrainz.org/ws/2/**', async (route) => {
    const u = new URL(route.request().url());
    const m = u.pathname.match(/\/ws\/2\/(recording|work)(?:\/([^/]+))?$/);
    if (m && m[1] === 'work' && mbHold) await mbHold.promise;
    if (m && m[1] === 'recording' && !m[2]) {
      const hit = (u.searchParams.get('query') || '').toLowerCase().includes('"neon tide"');
      return route.fulfill({ json: { recordings: hit ? [{ id: 'demo-rec-neon', score: 100, title: 'Neon Tide', length: 254000, 'artist-credit': [{ name: ART, artist: { name: ART } }], releases: [{ title: 'Low Tide Radio', status: 'Official', date: '2019-05-03', 'release-group': { 'primary-type': 'Album', 'secondary-types': [] } }] }] : [] } });
    }
    if (m && m[1] === 'recording') return route.fulfill({ json: { id: m[2], relations: [{ type: 'performance', work: { id: 'demo-work-neon', title: 'Neon Tide' } }] } });
    route.fulfill({ json: { relations: m && m[2] === 'demo-work-neon' ? [{ type: 'lyrics', url: { resource: LYRICS } }] : [] } });
  });
}
/** Is `loc` wholly in its scroll area's visible part, below a sticky header (so a ring needs no scroll)? */
const shown = (loc) => loc.evaluate((el) => {
  let sc = el.parentElement;
  for (; sc && sc !== document.body; sc = sc.parentElement) { const o = getComputedStyle(sc).overflowY; if ((o === 'auto' || o === 'scroll') && sc.scrollHeight > sc.clientHeight + 1) break; }
  if (!sc || sc === document.body) sc = document.scrollingElement;
  const view = sc === document.scrollingElement ? { top: 0, bottom: innerHeight } : sc.getBoundingClientRect();
  const head = sc.querySelector('.moh'), hb = head && head.getBoundingClientRect(), r = el.getBoundingClientRect();
  const top = Math.max(view.top, hb && hb.bottom > view.top && hb.top < view.bottom ? hb.bottom : view.top);
  return r.top >= top - 1 && r.bottom <= Math.min(view.bottom, innerHeight) + 1;
});
/** Waits until the words before `before` in line `id` are said, plus `pad` s. */
async function untilWordAt(R, id, before, pad = 0) {
  const i = L.LINE[id].text.indexOf(before); assert.ok(i > 0, `"${id}" says "${before}"`);
  const t = L.wordEnd ? L.wordEnd(id, i) : null;
  await R.until(Math.max(0, (t != null ? t : L.dur(id) * i / L.LINE[id].text.length) + pad) / L.dur(id), 0);
}
const sheetBtn = (page, label) => page.locator('.songs-sheet-btn').filter({ has: page.locator('.songs-sheet-btn-label', { hasText: new RegExp('^' + label + '$') }) }).first();

test('TUT-P Suggest a song: Sam finds a version (length and lyrics page filled) and suggests it; on Pat\'s phone it shows with its details, Pat votes and accepts it into Songs', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const init = L.INIT;   // every phone, filmed or not: the kit's clock and the New here? banner dismissed (kit 8a1f457)
  const pat = await J.phone('TUTP-pat', [], L.INIT, L.VCTX);
  pat.t0 = Date.now();
  await fakeYouTube(pat.ctx, YT); await musicBrainz(pat.ctx); await tempoHelper(pat.ctx); await albumArt(pat.ctx);   // SHORTCUT: the lookups answered by the test
  const pp = pat.page;
  pp.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTP-sam', [], L.INIT, L.VCTX);
  sam.t0 = Date.now();
  await fakeYouTube(sam.ctx, YT); await musicBrainz(sam.ctx); await tempoHelper(sam.ctx); await albumArt(sam.ctx);
  const sp = sam.page;
  void init;
  const { bands } = await lessonBand(J, testEnv, { pat, sam }, { added: ['saltshuffle'] });   // request 480 (T1): song 45 from Add a song
  const B = bands.harbor;
  // TRUTH: the band's 44 songs are there, and Neon Tide isn't one of them yet; nothing is suggested.
  const lib0 = Object.values(await listDocs(testEnv, `bands/${B}/library`));
  assert.equal(lib0.length, HARBOR_SONGS.length + 1);
  assert.ok(!lib0.some((x) => x.title === 'Neon Tide'), 'Neon Tide is new to the band');
  await J.openTab(sp, 'home', '#home-menu-btn');
  await artShows(sp);
  await J.openTab(sp, 'home', '#home-menu-btn');
  await artShows(sp);   // rule 7 and 10: the video starts on Home, with its logo and photo
  await J.openTab(pp, 'home', '#home-menu-btn');
  await artShows(pp);   // rule 10: Pat's half starts on Home too
  if (RECORD) await sp.waitForTimeout(6500);   // the "saved" and welcome toasts have gone

  // ── Sam suggests. ──
  let g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);
  R.say(sam, 'hook');
  // Frame review (Dec 23): the hook doesn't name Songs, so nothing is ringed under it; "Suggestions start in Songs."
  // rings the tab from its start (P.quick).
  await P.settle(sam);
  R.say(sam, 'tab');
  await P.quick(sam, sp.locator('#tb-songs'));
  await sp.waitForSelector('#songs-menu-btn', { state: 'visible' });
  R.say(sam, 'dots');
  await P.quick(sam, sp.locator('#songs-menu-btn'));
  await sp.locator('#songs-action-sheet .songs-sheet-btn.ss-suggest').waitFor({ state: 'visible', timeout: 10000 });
  // MENU-RULE (the bandleader's hard rule): the menu stays open while this line is said; nothing is ringed or listed.
  await R.hold(sam, 1000);   // HARD RULE 1 (request 477): the open menu is seen a moment, nothing said; the next line taps the item
  R.say(sam, 'open');
  const sg = sp.locator('#songs-action-sheet .songs-sheet-btn.ss-suggest');
  // Take-21 review: one bright frame of the bare Songs page between the dimmed menu and the New suggestion sheet. A
  // plain dim is held from the tap through the sheet's opening until the find line rings the search box (stage-setlist
  // take-21 pattern, tutorial-holddim.mjs); the plain run proves no frame goes undimmed.
  if (!RECORD) { await sp.addScriptTag({ content: FOOTAGE2 }); await holdDimPrep(sp, sg); }
  await holdDim(sp, '#oot-sugg .sg-find', '#oot-sugg');
  // Take-24 review: the app focuses the search box as the sheet opens; its gold focus border showed ~3.5 s before its
  // ring. Until the find line rings it, that focus is let go in the same task (page code, named in the shortcuts).
  await sp.evaluate(() => { window.__noFindFocus = true; if (!window.__noFindFocusOn) { window.__noFindFocusOn = true; document.addEventListener('focusin', (e) => { if (window.__noFindFocus && e.target && e.target.id === 'sg-find-q') e.target.blur(); }, true); } });
  // Take-23 review (MENU-SHEET-GAP): one frame of the bare Songs page between the menu and the sheet, an app gap; the
  // Songs ⋮ menu now stays up until the sheet is in (js/oot-app.js _ootMenuHandOff). Every frame from the tap until the
  // sheet has been up 5 frames is logged: neither menu nor sheet (bare) and the menu coming back (menuBack) must be 0.
  await sp.evaluate(() => {
    const log = window.__gapLog = { frames: 0, bare: 0, menuBack: 0, done: false }; let gone = false, up = 0;
    const tick = () => { log.frames++; const m = document.getElementById('songs-action-backdrop'), sh = document.getElementById('oot-sugg');
      if (!m) gone = true; else if (gone) log.menuBack++;
      if (!m && !sh) log.bare++;
      if (sh && ++up >= 5) { log.done = true; return; }
      if (log.frames < 600) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  await P.tap(sam, sg, 'Suggest a song', sg.locator('.songs-sheet-btn-label'));
  await sp.waitForSelector('#oot-sugg .sg-find');
  await sp.waitForFunction(() => window.__gapLog && window.__gapLog.done, null, { timeout: 10000 });
  { const gl = await sp.evaluate(() => window.__gapLog); console.log('[TUT-P menu to sheet frames]', JSON.stringify(gl));
    assert.equal(gl.bare, 0, 'TAKE-23 (MENU-SHEET-GAP): no frame of the bare Songs page between the menu and the sheet: ' + JSON.stringify(gl));
    assert.equal(gl.menuBack, 0, 'the menu does not come back once it has gone: ' + JSON.stringify(gl)); }
  if (!RECORD) await holdDimProof(sp, '#oot-sugg .sg-find', 'Suggest a song', 'TUT-P');
  assert.notEqual(await sp.evaluate(() => document.activeElement && document.activeElement.id), 'sg-find-q', 'TAKE-24: the search box has no focus border before its ring');
  R.say(sam, 'find');
  if (RECORD) await R.spot(sam, sp.locator('#oot-sugg .sg-find'));   // frame review (Dec 23): ringed from the line's start
  await sp.evaluate(() => { window.__noFindFocus = false; });
  await R.type(sam, '#oot-sugg .sg-find', 'neon tide tidewaters');
  // Take-22 review: the search box kept the app's gold focus border while Find was ringed (two rings). Take-23 review:
  // the tap on the title row that let it go showed on camera (a tap mark, the dim lifting). The box is let go with
  // blur() (a phone's Done key, unseen; named in the shortcuts); the ring and dim stay steady and move on to Find.
  await sp.locator('#oot-sugg .sg-find').blur();
  assert.notEqual(await sp.evaluate(() => document.activeElement && document.activeElement.id), 'sg-find-q', 'the search box is let go before Find is ringed');
  assert.equal(await sp.inputValue('#oot-sugg .sg-find'), 'neon tide tidewaters', 'the words typed are still in the box');
  if (RECORD) await sp.waitForTimeout(1200);
  await R.until(1, 0);   // NO DEAD AIR (first take, Dec 14: 3.8 s here): the Find line follows the typing at once
  // Calsongs review (Dec 14): "Type…, then tap Find" was two actions in one line; Find now has its own line and ring.
  R.say(sam, 'go');
  await P.tap(sam, '#oot-sugg .sg-find-go', 'Find');
  await sp.waitForFunction(() => document.querySelectorAll('#oot-sugg .sg-result').length === 3 && document.querySelectorAll('#oot-sugg .af-rlen').length === 3, null, { timeout: 10000 });
  R.say(sam, 'versions');
  // Review r1-D: the line is about all three, so the whole results block is ringed (a ring on one row read as a tap).
  await P.show(sam, sp.locator('#oot-sugg .sg-results'));
  // The red ▶ beside each version plays it on YouTube. Ringed, not tapped: the recording stays on the app (a tap
  // leaves for YouTube, which the fake search can't show).
  const play = sp.locator('#oot-sugg .sg-rlisten').nth(1);
  // Wording review (Dec 23): "its play button opens it on YouTube" is said, not done; the button is ringed as it's named.
  R.say(sam, 'listen1'); await RR.along(sam, 'listen1', [[play, 'play button']]); await P.hold(sam, 400);   // a breath (take 2: 0 s)
  // Review r1-D: the ring no longer sits on the play button through the next line (8 s with nothing playing).
  R.say(sam, 'listen2'); await R.until(1, 0); await P.hold(sam, 300);
  R.say(sam, 'more');
  await P.tap(sam, '#oot-sugg .sg-more', 'More results');
  await sp.waitForFunction(() => document.querySelectorAll('#oot-sugg .sg-result').length === 6 && document.querySelectorAll('#oot-sugg .af-rlen').length === 6, null, { timeout: 10000 });
  // NO DEAD AIR (take 2, Dec 14: 5.8 s here): the three new versions are said as they're rung.
  R.say(sam, 'more2');
  // Take-22 review: one undimmed frame between the last new version and the 4:14 card (showEach takes the ring away);
  // the rings move without it, and the tap's ring moves straight from the last.
  for (const i of [3, 4, 5]) { const v = sp.locator('#oot-sugg .sg-result').nth(i); await v.waitFor({ state: 'visible' }); if (RECORD) { await R.spot(sam, v); await sp.waitForTimeout(900); } }
  await R.until(1, 0);
  // Wording review (Dec 23): "at 4:14" is said, so the version tapped shows 4:14.
  assert.equal(flat(await sp.locator('#oot-sugg .sg-result').nth(1).locator('.af-rlen').innerText()), '4:14', 'the version picked runs 4:14');
  R.say(sam, 'pick');
  // Frame review (Dec 23): the "Looking it up online" card flashed ringed 6 frames before it became Found it. The
  // lookup's last answer is held (mbHold, named in the shortcuts) and the line starts as soon as the card is up, so the
  // card stays up and ringed through "The app looks up that recording's details."; Found it is ringed as the next line
  // starts.
  mbHold = gate();
  const busy = sp.locator('#oot-sugg .lk-panel[data-state="busy"]');
  R.afterNextTap(() => busy.waitFor({ state: 'visible', timeout: 10000 }));
  await P.quick(sam, sp.locator('#oot-sugg .sg-result').nth(1));   // the studio recording, 4:14 (near the top, in view)
  await busy.waitFor({ state: 'visible', timeout: 10000 });
  assert.equal(flat(await busy.locator('.fr-h').innerText()), 'Looking it up online', 'the lookup card is up as its line starts');
  // NO DEAD AIR (first take, Dec 14: 4.2 s here): a short line while the look-up runs, as in Add a song.
  R.say(sam, 'lookup');
  if (RECORD) await R.spot(sam, busy);
  else await busy.evaluate((e) => window.__spot(e.getBoundingClientRect()));   // the plain run's proof below
  await R.until(1, 0);
  assert.ok(await busy.isVisible(), 'the lookup card is still up as its line ends');
  // Take-21 review: when Found it replaced the card, the old ring sat ~0.5 s across the Length card before moving. The
  // ring now moves onto the Found it heading in the same frame the panel changes (footage-only page code).
  await sp.evaluate(() => {
    const host = document.getElementById('oot-sugg'); let mo = null;
    const put = () => { const h = host && host.querySelector('.lk-panel[data-state="done"] .fr-head'); if (h && window.__spot && document.getElementById('__spot')) { window.__spot(h.getBoundingClientRect()); window.__foundRinged = true; } };
    window.__foundRinged = false;
    if (host) { mo = new MutationObserver(put); mo.observe(host, { childList: true, subtree: true }); }
    window.__foundStop = () => { if (mo) mo.disconnect(); window.__foundStop = null; };
  });
  const heldAt = Date.now(); mbHold.open(); mbHold = null;
  await sp.waitForSelector('#oot-sugg .lk-panel[data-state="done"]', { timeout: 20000 });
  console.log('[TUT-P found it after the hold, ms]', Date.now() - heldAt);
  const foundHead = sp.locator('#oot-sugg .lk-panel .fr-head');
  await sp.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const onHead = await foundHead.evaluate((h) => { const a = document.getElementById('__spot'); if (!a) return { ok: false, why: 'no ring' }; const r = a.getBoundingClientRect(), g = h.getBoundingClientRect(); return { ok: Math.abs(r.top + 7 - g.top) < 2 && Math.abs(r.left + 7 - g.left) < 2, ring: [r.left, r.top, r.width, r.height].map(Math.round), box: [g.left, g.top, g.width, g.height].map(Math.round), moved: window.__foundRinged }; });
  await sp.evaluate(() => window.__foundStop && window.__foundStop());
  console.log('[TUT-P ring on Found it]', JSON.stringify(onHead));
  assert.ok(onHead.ok && onHead.moved, 'TAKE-21: the ring is on Found it as soon as it replaces the lookup card: ' + JSON.stringify(onHead));
  if (RECORD) await R.spot(sam, foundHead);
  else await sp.evaluate(() => window.__spot(null));
  await P.hold(sam, 300);   // a breath between the two look-up lines, Found it ringed
  assert.deepEqual(await Promise.all(['.sg-title', '.sg-artist', '.sg-dur', '.sg-bpm', '.sg-lyrics'].map((c) => sp.inputValue('#oot-sugg ' + c))), ['Neon Tide', ART, '4:14', '118', LYRICS]);
  R.say(sam, 'filled');
  // Take-22 review: Length was ringed only 6 frames before BPM. The ring moves from Found it to Length as "fills in"
  // ends, holds there at least 0.5 s, then BPM, lyrics page and album art go up on their words; the last stays up and
  // moves to the panel on the next line.
  const filledRings = [['dur', ' beats per minute'], ['bpm', ' lyrics page'], ['lyrics', ' and album art']].map(([f, w]) => [sp.locator(`#oot-sugg .lk-panel .lk-row[data-f="${f}"]`), w]);
  const artBox = sp.locator('#oot-sugg .sg-pv-art .song-cover-box.has-art');
  for (const l of [foundHead, ...filledRings.map((x) => x[0]), artBox]) await l.waitFor({ state: 'visible', timeout: 15000 });
  R.commit();   // Found it is ringed from the line before: the voice starts now
  await untilWordAt(R, 'filled', ' the length', 0.02);
  let ringAt = Date.now();
  if (RECORD) await R.spot(sam, filledRings[0][0]);
  for (let k = 0; k < filledRings.length; k++) {
    await untilWordAt(R, 'filled', filledRings[k][1], 0.03);
    if (k === 0 && RECORD) { const left = 500 - (Date.now() - ringAt); if (left > 0) await sp.waitForTimeout(left); }
    if (RECORD) await R.spot(sam, k + 1 < filledRings.length ? filledRings[k + 1][0] : artBox);
  }
  await R.until(1, 0); await P.hold(sam, 300);
  // A detail the look-up can't find (not every recording has a tempo) is added later (the bandleader, Dec 14).
  // Wording review (Dec 23): "everything was found" rings the look-up panel, which says so; the hidden Find missing
  // details button is not named or ringed, only where a missing detail is added (Songs).
  assert.match(flat(await sp.innerText('#oot-sugg .lk-panel .fr-h')), /^Found it/, 'the panel says everything was found');
  // Take-24 review: the sheet jumped ~375 px in one frame as the ring moved from the album art up to Found it. The art's
  // ring gives way to a plain dim (held, tutorial-holddim), the sheet glides up (≤40 px a frame on film, asserted), and
  // Found it is ringed in place as "later" starts.
  if (RECORD) { await holdDim(sp, '#oot-sugg .lk-panel .fr-head', '#oot-sugg'); await R.unspot(sam); }
  console.log('[TUT-P glide up to Found it px]', await glide(sp, foundHead, { ms: RECORD ? 700 : 100, margin: 48 }));
  await glideStep(sp, RECORD, 'TUT-P', 'Found it');
  assert.ok(await inView(foundHead), 'Found it is in view before "later" rings it');
  R.say(sam, 'later');
  // Frame review (Dec 23): "added later in Songs" named a place not on screen (Songs lies under the sheet's dark
  // backdrop); the line now says only that it can be added later. Found it ("everything was found") stays ringed to the
  // line's end, then the sheet glides to "Why this song?" (no instant scroll, no undimmed frame).
  if (RECORD) { await foundHead.evaluate((e) => window.__spot(e.getBoundingClientRect())); R.commit(true); }
  await R.until(1, 0); await P.hold(sam, 300);   // a breath (take 2: 0.08 s)
  // Take-22 review: the ring followed the panel's unclipped box up under the sheet's header during the glide (drawn
  // across "New suggestion", the X and the top bar). The ring now gives way to a plain dim before the glide
  // (tutorial-holddim.mjs, held until "Why this song?" is ringed as its line starts).
  if (RECORD) { await holdDim(sp, '#oot-sugg .sg-note', '#oot-sugg'); await R.unspot(sam); }
  // Wording review (Dec 23): the field is named by its label (Why this song?), ringed from the line's start, and the
  // note is typed as its words are said.
  const noteBox = sp.locator('#oot-sugg label.onb-label', { has: sp.locator('.sg-note') });
  assert.match(flat(await noteBox.innerText()), /^Why this song\?/, 'the note box is labelled Why this song?');
  // Take-24 review: this glide covered ~800 px in 0.47 s (168 px steps); now up to 1.6 s, ≤40 px a frame (asserted).
  // Take-26 review: ~686 px in 2.1 s still peaked at 40-44 film px a frame, and the field was ringed 1.7 s after its line
  // began. Now 3.4 s (peak ~13 CSS px a frame), with the line starting 0.45 s before the glide ends ("Why" comes ~0.45 s
  // in) and the field ringed as the glide lands, so the quiet before it stays short and the ring is up as it's named.
  // Take-27 film: 3.9 s of quiet before the line. Now a 3 s glide (peak ~15 CSS px a frame); the line starts 0.65 s
  // before it lands, the field ringed at once ("Why" ends ~0.64 s in) and the ring riding with it to the end.
  const GL = RECORD ? 3000 : 100;
  const gp = glide(sp, noteBox, { ms: GL, maxMs: GL, margin: 48, ring: RECORD ? noteBox : null });
  if (RECORD) {
    await sp.waitForTimeout(GL - 650);
    R.say(sam, 'note');
    // Take-28 film: the label wasn't yet on screen 0.65 s before the end; the ring now waits (at most to the glide's end)
    // for the label to come into view, then rides with the field.
    await noteBox.evaluate((e) => new Promise((ok) => { const t0 = performance.now(); const f = () => { const r = e.getBoundingClientRect(); if ((r.top > 0 && r.top < innerHeight - 120) || performance.now() - t0 > 900) ok(); else requestAnimationFrame(f); }; f(); }));
    await noteBox.evaluate((e) => window.__spot(e.getBoundingClientRect())); R.commit(true);
  } else R.say(sam, 'note');
  console.log('[TUT-P glide to Why this song? px]', await gp);
  await glideStep(sp, RECORD, 'TUT-P', 'Why this song?');
  assert.ok(await shown(noteBox), 'Why this song? is in view');
  await RR.untilWord(sam, 'note', ' Great');
  // TYPING-PACE (Rich, request 88): typing never trails its words.
  await sp.locator('#oot-sugg .sg-note').pressSequentially('Great closer for the second set', { delay: RECORD ? 35 : 0 });
  assert.equal(await sp.inputValue('#oot-sugg .sg-note'), 'Great closer for the second set', 'the note typed is the note said');
  // Take-23 review: the note box's gold focus border read as a second ring while Song and Length were ringed; let go
  // with blur() (unseen, as above).
  await sp.locator('#oot-sugg .sg-note').blur();
  assert.notEqual(await sp.evaluate(() => document.activeElement && document.activeElement.classList.contains('sg-note')), true, 'the note box is let go');
  await RR.done(sam, '#oot-sugg .sg-note');
  await P.settle(sam);
  R.say(sam, 'send');
  // Rich, Dec 13: before the send, what goes is ringed as it's said: the song, its length, the note.
  // Take-21 review: the form jumped to Suggest song in one frame after this line and the dim dropped 2 frames (along
  // took the ring away). Each ring now moves on its word and the last (the note) stays up; the sheet then glides to
  // Suggest song with the ring moving along, and the tap's ring moves straight from it.
  const sendRings = [['.sg-title', ''], ['.sg-dur', ' its length'], ['.sg-note', ' note']].map(([c, w]) => [sp.locator('#oot-sugg ' + c), w]);
  for (const [l] of sendRings) await l.waitFor({ state: 'visible', timeout: 15000 });
  for (const [l, w] of sendRings) { if (w) await untilWordAt(R, 'send', w, 0.03); if (RECORD) await R.spot(sam, l); }
  await R.until(1, 0); await P.hold(sam, 300);
  const save = sp.locator('#oot-sugg .sg-save');
  console.log('[TUT-P glide to Suggest song px]', await glide(sp, save, { ring: RECORD ? sendRings[2][0] : null, ms: RECORD ? 500 : 100, margin: 48 }));
  assert.ok(await shown(save), 'Suggest song is in view before its line (no jump as it is ringed)');
  // Calsongs review: "Tap Suggest song" was said while the ring was still on the note; the tap has its own line now.
  R.say(sam, 'tapsend');
  // Take-21 review: after the tap the form snapped back to its top for 0.3 s before Song suggestions replaced it; the
  // plain dim is held from the tap until the next ring (the Suggested note's) goes up.
  // Take-22 review: the new pending card was ringed ~0.35 s (unnamed) before the toast took the ring: the toast was
  // ringed where it was while still sliding in. Its line now starts once the toast has stopped moving, and the plain
  // dim is held until then.
  if (RECORD) await holdDim(sp, '#oot-sugg .sg-row', '#oot-sugg');
  const SENT = /^Suggested — your bandmates can listen and vote\.$/, sentToast = sp.locator('#app-toast').filter({ hasText: SENT });
  const toastStill = () => sp.evaluate(() => new Promise((done) => {
    const t = document.getElementById('app-toast'); let last = '', n = 0; const t0 = performance.now();
    const f = () => { const r = t.getBoundingClientRect(), k = [r.x, r.y, r.width, r.height].map(Math.round).join() + getComputedStyle(t).opacity + getComputedStyle(t).transform;
      n = k === last ? n + 1 : 0; last = k; if (n >= 3 || performance.now() - t0 > 2000) done(Math.round(performance.now() - t0)); else requestAnimationFrame(f); };
    requestAnimationFrame(f);
  }));
  R.afterNextTap(async () => { await sentToast.waitFor({ state: 'visible', timeout: 10000 }); if (RECORD) console.log('[TUT-P toast still after ms]', await toastStill()); });
  // Take-24 review (app gap): after the tap the form snapped back to its top for 4 frames before the list came (the new
  // suggestion's own arrival re-drew the form). js/oot-app.js now leaves the form as it is while it sends. Every frame
  // from the tap until the list has been up 5 frames is logged: frames of the form scrolled back up (formTop) must be 0.
  await sp.evaluate(() => {
    const scOf = (el) => { let sc = el && el.parentElement; for (; sc && sc !== document.body; sc = sc.parentElement) { const o = getComputedStyle(sc).overflowY; if ((o === 'auto' || o === 'scroll') && sc.scrollHeight > sc.clientHeight + 1) return sc; } return document.scrollingElement; };
    const s0 = scOf(document.querySelector('#oot-sugg .sg-save')).scrollTop;
    const log = window.__formLog = { frames: 0, formTop: 0, s0: Math.round(s0), done: false }; let up = 0;
    const tick = () => { log.frames++; const sv = document.querySelector('#oot-sugg .sg-save');
      if (sv && scOf(sv).scrollTop < s0 - 40) log.formTop++;
      if (!sv && document.querySelector('#oot-sugg .sg-row') && ++up >= 5) { log.done = true; return; }
      if (log.frames < 900) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  await P.tap(sam, save, 'Suggest song');
  await sp.waitForFunction(() => window.__formLog && window.__formLog.done, null, { timeout: 15000 });
  { const fl = await sp.evaluate(() => window.__formLog); console.log('[TUT-P form to list frames]', JSON.stringify(fl));
    assert.ok(fl.s0 > 40, 'the form was scrolled down to Suggest song: ' + JSON.stringify(fl));
    assert.equal(fl.formTop, 0, 'TAKE-24: no frame of the form back at its top after Suggest song: ' + JSON.stringify(fl)); }
  // Take-24 review: the new card's own gold outline (2.5 s, then a 1 s fade) read as an unnamed ring beside the toast's.
  // The toast's line has to come first (the note is up 5 s); the card is named once its outline has gone, ringed.
  // Take-26 review: the card's gold (SUGG-POST-GOLD: it starts once the note has gone) came up 1.6 s before this line,
  // with no ring and no words. The toast's line is played as toastLine does, but without waiting out the clip's quiet
  // tail; the card's line then starts, ringed, the moment its gold comes on.
  { const t = sp.locator('#app-toast').filter({ hasText: SENT });
    await t.waitFor({ state: 'visible', timeout: 10000 });
    R.say(sam, 'sent');
    if (RECORD) {
      await R.spot(sam, t); await R.untilWords(); await R.unspot(sam); await sp.waitForTimeout(300);
      assert.ok(await t.isVisible(), 'TOAST-HELD: the Suggested note is still up 0.3 s after its words end');
    } }
  if (RECORD) await sp.evaluate(() => window.__holdStop && window.__holdStop());
  const newCard = sp.locator('#oot-sugg .sg-row').first();
  assert.match(flat(await newCard.innerText()), /Neon Tide/, 'Sam\'s song is at the top of Song suggestions');
  await sp.locator('#oot-sugg .sg-row.sg-focus').first().waitFor({ state: 'attached', timeout: 20000 });
  R.say(sam, 'sentrow');
  if (RECORD) await R.spot(sam, newCard);
  await R.until(1, 0);
  if (RECORD) { await P.hold(sam, 400); await R.unspot(sam); }
  // Review r1-D: the toast lay over the suggestion card; the card is seen clear before the phone changes.
  // Take-22 review: 3.98 s of quiet here; 0.5 s less before the phone changes (the 1.2 s hold after it stays).
  await toastFaded(sp); await P.hold(sam, 200);
  R.seg.end(g, sam);

  // ── Pat sees it, votes and accepts. ──
  const notice = pp.locator('#home-suggestion-notice');
  await notice.waitFor({ state: 'visible', timeout: 20000 });
  await artShows(pp);   // rule 7
  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);
  assert.match(flat(await notice.innerText()), /1 song suggestion needs your vote/);   // request 149: a leader who hasn't voted is asked to vote first
  R.say(pat, 'see');
  await P.quick(pat, notice);   // the banner opens Song suggestions
  const row = pp.locator('#oot-sugg .sg-row', { hasText: 'Neon Tide' });
  await row.waitFor({ timeout: 15000 });
  assert.equal(flat(await row.locator('.sg-rec').innerText()), '▶ Neon Tide · The Tidewaters - Topic', 'the recording Sam chose');
  assert.equal(flat(await row.locator('.sg-details').innerText()), 'Length 4:14 (MusicBrainz) · 118 BPM (Deezer) · Lyrics ↗ · video runs 4:14');
  R.say(pat, 'see3');
  // NO RE-WALK (Rich, request 75): Sam's phone already walked the details; Pat's card is rung as a whole.
  // Take-24 review: the card's ring came off, the dim held 0.23 s, then lifted ~0.7 s before the art was ringed. The
  // card's ring stays up to the line's end and moves straight to the art; the art's stays up into the thumbs-up tap.
  await row.locator('.sg-art .song-cover-box.has-art').waitFor({ timeout: 10000 });   // the album art, not the video frame
  if (RECORD) { await R.spot(pat, row); await Promise.all([R.until(1, 0), pp.waitForTimeout(1500)]); await pp.waitForTimeout(300); }
  // The album art opens the recording on YouTube (outside the app), so it is pointed at, not tapped.
  assert.equal(await row.locator('.sg-art.sg-listen').getAttribute('aria-label'), 'Listen to Neon Tide on YouTube');
  R.say(pat, 'listen');
  if (RECORD) { await R.spot(pat, row.locator('.sg-art.sg-listen')); await Promise.all([R.until(1, 0), pp.waitForTimeout(1200)]); await pp.waitForTimeout(300); }
  // Calsongs review: "Pat taps thumbs up" was said while the ring was on the picture; the tap has its own line and ring.
  R.say(pat, 'vote');
  await P.quick(pat, row.locator('.sg-yes'));
  await pp.waitForFunction(() => { const b = document.querySelector('#oot-sugg .sg-row .sg-yes'); return b && b.getAttribute('aria-pressed') === 'true'; }, null, { timeout: 10000 });
  assert.match(flat(await row.locator('.sg-yes').innerText()), /\b2$/, 'Sam\'s vote and Pat\'s');
  R.say(pat, 'votes');
  // Take-23 review: the thumbs up's ring came off (dim, no ring 0.33 s, then 6 undimmed frames) before Accept was
  // ringed. It stays up to the line's end and the tap's ring moves straight to Accept into Songs.
  await row.locator('.sg-yes').waitFor({ state: 'visible' });
  if (RECORD) { await R.spot(pat, row.locator('.sg-yes')); await Promise.all([R.until(1, 0), pp.waitForTimeout(1500)]); await pp.waitForTimeout(300); }
  R.say(pat, 'accept');
  // TOAST LINE (Rich, Dec 13): "Neon Tide was added to the song list." is said while it's up, ringed (toastTap).
  await toastTap(R, P, pat, row.locator('.sg-accept'), 'Accept into Songs', 'added', /^Neon Tide was added to the song list\.$/);
  await pp.waitForSelector('#song-info-modal.on .sd-add-setlist', { timeout: 10000 });
  // Frame review (Dec 23): Length was ringed ~4 frames after an instant scroll. The page glides to Length..recording
  // while "Here's the song's page" is said, Length is ringed and held through "length", then BPM and the recording on
  // their words, with nothing scrolling.
  const pg = ['#si-dur', '#si-bpm', '#si-yt'].map((c) => pp.locator('#song-info-modal ' + c));
  R.say(pat, 'page');
  R.commit();   // the voice starts now; the glide runs under its first words
  // Take-23 review: the page still jumped 124 px as the ring moved from BPM to the YouTube link (the kit's ring scrolls
  // what it rings into view its own way). The glide (tutorial-holddim, below the pinned header and above any pinned
  // foot) brings the YouTube link up first, then the rings go up where the boxes are, with no scroll; the page's scroll
  // position must not change through the line (asserted).
  // Take-24 review: an 88 px step in this glide; slower now, ≤40 px a frame (asserted).
  console.log('[TUT-P glide to the song page details px]', await glide(pp, pg[2], { ms: RECORD ? 900 : 100, margin: 64 }));
  await glideStep(pp, RECORD, 'TUT-P', 'song page');
  assert.deepEqual(await Promise.all(pg.map(inView)), [true, true, true], 'Length, BPM and the recording are in view as the line names them');
  const pageTop = () => pg[0].evaluate((el) => { let sc = el.parentElement; for (; sc && sc !== document.body; sc = sc.parentElement) { const o = getComputedStyle(sc).overflowY; if ((o === 'auto' || o === 'scroll') && sc.scrollHeight > sc.clientHeight + 1) break; } return Math.round((sc && sc !== document.body ? sc : document.scrollingElement).scrollTop); });
  const top0 = await pageTop();
  const ringHere = async (l) => { if (!RECORD) return; await l.evaluate((e) => window.__spot(e.getBoundingClientRect())); R.commit(true); };
  await ringHere(pg[0]);
  await untilWordAt(R, 'page', ' beats per minute', 0.1);
  await ringHere(pg[1]);
  await untilWordAt(R, 'page', ' recording');
  await ringHere(pg[2]);
  await R.until(1, 0);
  assert.equal(await pageTop(), top0, 'TAKE-23: the song page does not move while its details are ringed');
  if (RECORD) { await P.hold(pat, 400); await R.unspot(pat); }
  assert.equal(await pp.inputValue('#song-info-modal #si-bpm'), '118', 'the tempo from Sam’s look-up is on the song');
  // Calsongs review: "Neon Tide is in Songs now" was said over the song's page. Its page is closed, and the song is
  // rung in the Songs list underneath (the banner opened Song suggestions on the Songs tab).
  R.say(pat, 'close');
  await P.quick(pat, pp.locator('#song-info-modal .moh button[aria-label="Close song details"]'));
  await pp.waitForSelector('#song-info-modal.on', { state: 'hidden', timeout: 10000 });
  assert.ok(await pp.locator('#sc-songs').isVisible(), 'Songs is the tab underneath');
  const card = pp.locator('#library-list .song-lib-card', { hasText: 'Neon Tide' }).first();
  await card.waitFor({ state: 'visible', timeout: 10000 });
  assert.match(flat(await card.innerText()), /4:14/, 'its length shows in the list');
  R.say(pat, 'insongs');
  await RR.along(pat, 'insongs', [[card, 'Neon Tide']]);
  // Every detail was found while suggesting, so Find missing details is hidden (the bandleader, Dec 14). Review r1-D:
  // the footage no longer fakes the button with page.evaluate; the 'later' line says a missing detail can be added later.
  assert.equal(await pp.locator('#songs-find-missing').isHidden(), true, 'nothing is missing, so Find missing details is hidden');
  await P.settle(pat);
  await R.closing(pat, 'next');
  R.seg.end(g, pat);
  R.allQuotedChecked();
  console.log('[TUT-P taps]', JSON.stringify(P.taps()));

  // What it left behind: Neon Tide in Songs with Sam's recording and its details.
  let lib, det;
  for (let i = 0; i < 60; i++) {
    lib = Object.values(await listDocs(testEnv, `bands/${B}/library`)).find((x) => x.title === 'Neon Tide');
    det = lib && (await listDocs(testEnv, `bands/${B}/songdetails`))[String(lib.id)];
    if (det && det.lyrics) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  assert.deepEqual([lib.artist, lib.dur, String(lib.bpm || det.bpm || ''), det.lyrics, det.yt], [ART, '4:14', '118', LYRICS, 'https://www.youtube.com/watch?v=z4U5fBZY8mi']);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient|ERR_ABORTED/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vs = RECORD ? await sp.video().path() : null, vp = RECORD ? await pp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) keepCut(L, { sam: vs, pat: vp }, R);   // the footage and cut plan, kept for a later re-cut (recut-kept.mjs)
  if (RECORD) console.log('[TUT-P cut]', JSON.stringify(cut2(L, { sam: vs, pat: vp }, R.cues, R.segs, R.zooms)));
});
