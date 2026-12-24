// Browser story TUT-ADD (TUT-RECUT lesson 9, Dec 12): "Add a song with its recording and lyrics", in template 2,
// paced by tutorial-paced.mjs. Made from the first half of the old find-recording lesson (that test stays for now).
// It starts from the lesson band (lesson-band.mjs): Harbor Street Band's five people with photos, its 44 songs and its
// history; Saltwater Shuffle becomes song 45. Pat is also an Admin in The Low Tide Trio.
// Pat: Songs → ⋮ (the menu seen, not listed: HARD RULE 1) → Add new song → Find "saltwater shuffle tidewaters" → three versions with their running
// times → the first play button opens that version outside the app (filmed) → back in the app, the official video → title,
// artist, length for setlists and lyrics page fill in with their sources, the video's own running time kept apart →
// the key typed in → Tap tempo (96 BPM) → Save. Sam: the song is in their Songs. Ends: "Next: Fill in missing song details (autofill and Tap tempo)."
//
// It also proves what it shows: the song is stored with the studio length (not the video's), the band's tempo, the
// lyrics page and the recording, which is also the practice reference (LOOK-4).
//
// Demo data only: The Tidewaters and their songs are made up, and so is every video, length and lyrics address.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - YouTube and MusicBrainz are answered by the test (context.route) with made-up recordings; nothing leaves the
//     machine; the YouTube search key is injected (addInitScript) as a build configures it;
//   - the page a play button opens is a neutral stand-in page answered by the test (no YouTube page is filmed): on a
//     phone the YouTube app or site opens there, with that version playing;
//   - SEEDED DATA: the bands' history (the 44 songs, gigs, setlists, pay, chat, contacts) is written straight to the
//     emulator database with admin access (lesson-band.mjs seedHistory); join stamps and colours rewritten (joinOrder);
//   - the invitation links are handed between phones by the test, off camera; Eli, Jo, Dana and Maya join on phones
//     that are closed straight after; the logos, band photos and profile photos are handed to the app's pickers
//     (setInputFiles);
//   - the song list is glided (page code; a person would swipe) to Saltwater Shuffle before it's named, on both phones;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the test holds the lookup's last MusicBrainz answer (the work's lyrics page) until "The app looks the song up
//     online." has been said, so the "Looking it up online" card is seen and ringed while the line names it (on a phone
//     the lookup takes its own few seconds);
//   - the form is glided (its scroll position set each frame by page code; a person would swipe) to Length before its
//     line and to Title..Length before the save line, so no ring jumps the form (frame review, Dec 23);
//   - the Key box is let go with blur() once A is in (take-23 review: a tap on its row showed on camera; on a phone the
//     keyboard's Done does this, unseen);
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
import { RECORD, lesson, recorder, cut2, fakeYouTube, flat, CAST, FOOTAGE2 } from './tutorial-kit.mjs';
import { lessonBand, HARBOR_SONGS } from './lesson-band.mjs';
import { glide, holdDim, holdDimProof } from './tutorial-holddim.mjs';
import { artShows, paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('add-song', { v2: true });
const ART = 'The Tidewaters';
// Content audit (Dec 24): no real lyrics site for a made-up song; the lyrics page is on the (fictional) band's own site.
const LYRICS = 'https://thetidewaters.com/lyrics/saltwater-shuffle';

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
// Frame review (Dec 23): the "lookup" line rang nothing; the "Looking it up online" card had come and gone. While
// `mbHold` is set, the work's answer (the lookup's last MusicBrainz call) waits for the test to open it.
let mbHold = null;
const gate = () => { let open; const promise = new Promise((r) => { open = r; }); return { promise, open }; };
async function musicBrainz(ctx) {
  await ctx.route('https://musicbrainz.org/ws/2/**', async (route) => {
    const u = new URL(route.request().url());
    const m = u.pathname.match(/\/ws\/2\/(recording|work)(?:\/([^/]+))?$/);
    if (m && m[1] === 'work' && mbHold) await mbHold.promise;
    if (m && m[1] === 'recording' && !m[2]) {
      const hit = (u.searchParams.get('query') || '').toLowerCase().includes('"saltwater shuffle"');
      return route.fulfill({ json: { recordings: hit ? [{ id: 'demo-rec-salt', score: 100, title: 'Saltwater Shuffle', length: 209000, 'artist-credit': [{ name: ART, artist: { name: ART } }], releases: [{ title: 'Low Tide Radio', status: 'Official', date: '2019-05-03', 'release-group': { 'primary-type': 'Album', 'secondary-types': [] } }] }] : [] } });
    }
    if (m && m[1] === 'recording') return route.fulfill({ json: { id: m[2], relations: [{ type: 'performance', work: { id: 'demo-work-salt', title: 'Saltwater Shuffle' } }] } });
    route.fulfill({ json: { relations: m && m[2] === 'demo-work-salt' ? [{ type: 'lyrics', url: { resource: LYRICS } }] : [] } });
  });
}
// The page a play button opens: a neutral stand-in for a video page (no logo, no YouTube look), answered by the test.
// It shows the version's own picture, title and channel, and a playing bar. Filmed on Pat's phone with Pat's badge.
async function videoStandIn(ctx) {
  const v = Object.fromEntries(YT[0].list.map((x) => [x.id, x]));
  await ctx.route('https://www.youtube.com/watch**', (route) => {
    const x = v[new URL(route.request().url()).searchParams.get('v')] || YT[0].list[0];
    route.fulfill({ contentType: 'text/html', body: `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${x.yt}</title>
<style>html,body{margin:0;background:#0f0f10;color:#f1f1f1;font:16px/1.4 -apple-system,system-ui,sans-serif}#standin-player{position:relative;margin-top:96px;aspect-ratio:16/9;background:#000}
#standin-player img{width:100%;height:100%;object-fit:cover;display:block}.bar{position:absolute;left:0;right:0;bottom:0;height:4px;background:rgba(255,255,255,.25)}
.bar i{display:block;height:100%;width:0;background:#f5c518;animation:p 60s linear forwards}@keyframes p{to{width:100%}}h1{font-size:19px;font-weight:600;margin:14px 16px 4px}p{margin:0 16px;color:#aaa;font-size:14px}</style></head>
<body><div id="standin-player"><img src="https://i.ytimg.com/vi/${x.id}/hqdefault.jpg" alt=""><div class="bar"><i></i></div></div><h1>${x.yt}</h1><p>${x.channel} · ${x.len.replace(/^PT(\d+)M(\d+)S$/, (m, a, b) => a + ':' + b.padStart(2, '0'))}</p></body></html>` });
  });
}
/** Footage only (page code; a person would swipe): glide the scroll area that holds `first` so `first`..`last` sit
 *  inside its visible part, below the sheet's sticky header and `margin` px clear of either edge, eased over `ms`
 *  (as tutorial-pay's glide). Frame review (Dec 23): the save line scrolled the form four times in 1.3 s, and Length
 *  was jumped to; now each is one glide before its line, and the rings walk without scrolling. Returns the px moved. */
async function glideSpan(p, first, last, { ms = 320, margin = 24, ring = null } = {}) {
  const lastEl = await last.elementHandle(), ringEl = ring ? await ring.elementHandle() : null;
  try {
    return await first.evaluate((el, [lastEl, ringEl, ms, margin]) => {
      let sc = el.parentElement;
      for (; sc && sc !== document.body; sc = sc.parentElement) { const o = getComputedStyle(sc).overflowY; if ((o === 'auto' || o === 'scroll') && sc.scrollHeight > sc.clientHeight + 1) break; }
      if (!sc || sc === document.body) sc = document.scrollingElement;
      const view = sc === document.scrollingElement ? { top: 0, bottom: innerHeight } : sc.getBoundingClientRect();
      const head = sc.querySelector('.moh'), hb = head && head.getBoundingClientRect();
      // Take-21 review: the form's box runs past the phone's bottom edge; the visible part ends at the window's.
      const lo = Math.max(view.top, hb && hb.bottom > view.top && hb.top < view.bottom ? hb.bottom : view.top) + margin, hi = Math.min(view.bottom, innerHeight) - margin;
      const a = el.getBoundingClientRect(), b = lastEl.getBoundingClientRect();
      let dy = a.top < lo ? a.top - lo : b.bottom > hi ? Math.min(b.bottom - hi, a.top - lo) : 0;
      const s0 = sc.scrollTop;
      dy = Math.max(-s0, Math.min(sc.scrollHeight - sc.clientHeight - s0, dy));
      if (Math.abs(dy) < 1) return 0;
      return new Promise((done) => {
        let t0 = null;
        const f = (now) => {
          if (t0 == null) t0 = now;
          const k = ms ? Math.min(1, (now - t0) / ms) : 1, e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
          sc.scrollTo({ top: s0 + dy * e, behavior: 'instant' });
          if (ringEl && ringEl.isConnected && window.__spot && document.getElementById('__spot')) window.__spot(ringEl.getBoundingClientRect());
          if (k < 1) requestAnimationFrame(f); else done(Math.round(dy));
        };
        requestAnimationFrame(f);
      });
    }, [lastEl, ringEl, ms, margin]);
  } finally { await lastEl.dispose(); if (ringEl) await ringEl.dispose(); }
}
/** Is `loc` wholly in its scroll area's visible part, below the sticky header (so a ring needs no scroll)? */
const shown = (loc) => loc.evaluate((el) => {
  let sc = el.parentElement;
  for (; sc && sc !== document.body; sc = sc.parentElement) { const o = getComputedStyle(sc).overflowY; if ((o === 'auto' || o === 'scroll') && sc.scrollHeight > sc.clientHeight + 1) break; }
  if (!sc || sc === document.body) sc = document.scrollingElement;
  const view = sc === document.scrollingElement ? { top: 0, bottom: innerHeight } : sc.getBoundingClientRect();
  const head = sc.querySelector('.moh'), hb = head && head.getBoundingClientRect(), r = el.getBoundingClientRect();
  const top = Math.max(view.top, hb && hb.bottom > view.top && hb.top < view.bottom ? hb.bottom : view.top);
  return r.top >= top - 1 && r.bottom <= Math.min(view.bottom, innerHeight) + 1;
});
/** Waits until the words before `before` in line `id` are said, plus `pad` s (negative: that much before). */
async function untilWordAt(R, id, before, pad = 0) {
  const i = L.LINE[id].text.indexOf(before); assert.ok(i > 0, `"${id}" says "${before}"`);
  const t = L.wordEnd ? L.wordEnd(id, i) : null;
  await R.until(Math.max(0, (t != null ? t : L.dur(id) * i / L.LINE[id].text.length) + pad) / L.dur(id), 0);
}
/** Take-21 review (TUT-RING-FLICKER): a line's things ringed in turn, each as its word starts (measured word times),
 *  and the last ring LEFT UP, so the next line's ring (or a tap's) moves from it with no undimmed frame between.
 *  `here`: put the ring where the thing is, with no scroll (the kit's spot scrolls; the save line snapped 62 px). */
async function walk(R, s, id, pairs, { tail = 300, here = false } = {}) {
  const text = L.LINE[id].text; let from = 0;
  const at = pairs.map(([, w]) => { const i = text.indexOf(w, from); assert.ok(i >= 0, `"${id}" says "${w}"`); from = i + w.length; return i; });
  for (const [l] of pairs) await l.waitFor({ state: 'visible', timeout: 15000 });
  if (!RECORD) return;
  for (let k = 0; k < pairs.length; k++) {
    const ws = L.wordStart ? L.wordStart(id, at[k]) : null;
    const t = ws != null ? Math.max(0, ws - 0.05) : L.dur(id) * at[k] / text.length;
    if (t > 0) await R.until(t / L.dur(id), 0);
    if (here) { await pairs[k][0].evaluate((e) => window.__spot(e.getBoundingClientRect())); R.commit(true); }
    else await R.spot(s, pairs[k][0]);
  }
  await R.until(1, 0); await s.page.waitForTimeout(tail);
}
/** A tap issued by the test (footage: the mark put down first, __premark, as tutorial-action.mjs does), `at` s from
 *  the line's measured last word (take-21 review: the kit's taps on Find and the Key box landed 0.17 s early). */
async function tapAt(R, p, loc, at) {
  if (RECORD) { await R.untilWords(at - 0.12); const b = await loc.boundingBox(); await p.evaluate(([x, y]) => window.__premark && window.__premark(x, y), [b.x + b.width / 2, b.y + b.height / 2]); await p.waitForTimeout(120); }
  await loc.click();
}
const sheetBtn = (page, label) => page.locator('.songs-sheet-btn').filter({ has: page.locator('.songs-sheet-btn-label', { hasText: new RegExp('^' + label + '$') }) }).first();

test('TUT-ADD Add a song with its recording and lyrics: Pat finds three versions, picks one, the blanks fill with their sources, saves the band\'s tempo; Sam has it', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const pat = await J.phone('TUTADD-pat', [], L.INIT, L.VCTX);
  pat.t0 = Date.now();
  await fakeYouTube(pat.ctx, YT); await musicBrainz(pat.ctx);   // SHORTCUT: the lookups answered by the test
  await videoStandIn(pat.ctx);   // SHORTCUT: the page a play button opens is a stand-in answered by the test
  // The opened page gets the same footage helpers (ring, ripple, clock) as the app's page; only that page.
  if (L.INIT) await pat.ctx.addInitScript({ content: 'if (location.hostname === "www.youtube.com") {\n' + L.INIT + '\n}' });
  CAST.patyt = { ...CAST.pat };   // the opened page is on Pat's phone: Pat's badge
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTADD-sam', [], L.INIT, L.VCTX);
  sam.t0 = Date.now();
  await fakeYouTube(sam.ctx, YT);
  const sp = sam.page;
  // Off camera: the lesson band (Harbor Street Band with its 44 songs and history, and The Low Tide Trio).
  const { bands } = await lessonBand(J, testEnv, { pat, sam });
  const B = bands.harbor, SONGS_AT_REST = HARBOR_SONGS.length;   // 44
  // Review r1-B (Dec 17): "Forgot a song?" means the band has songs; with songs, the big yellow Add new song button is
  // gone (the app shows it only on an empty list), so the lesson goes through the three dots, as a band does.
  await J.openTab(p, 'songs', '#library-list');
  await p.waitForFunction((n) => document.querySelectorAll('#library-list .song-lib-card').length === n, SONGS_AT_REST, { timeout: 20000 });
  await J.openTab(sp, 'home', '#home-menu-btn');
  await artShows(sp);
  await J.openTab(sp, 'songs', '#song-search');
  await sp.waitForFunction((n) => document.querySelectorAll('#library-list .song-lib-card').length === n, SONGS_AT_REST, { timeout: 20000 });
  await J.openTab(p, 'home', '#home-menu-btn');
  await artShows(p);   // rule 7 and 10: the video starts on Home, with its logo and photo
  if (RECORD) await p.waitForTimeout(6500);   // the "saved" toasts have gone

  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);
  R.say(pat, 'hook');
  // Frame review (Dec 23): the hook doesn't name Songs, so nothing is ringed under it; the tab's own line rings it.
  await P.settle(pat);
  R.say(pat, 'tab');
  await P.quick(pat, p.locator('#tb-songs'));
  await p.waitForSelector('#songs-menu-btn', { state: 'visible' });
  // Review r1-B (Dec 17): the band has songs, so Add new song is in the three dots menu: opened, seen, then tapped.
  assert.equal(await p.locator('.oot-first-song').count(), 0, 'no big yellow button once the band has songs');
  R.say(pat, 'add');
  await P.quick(pat, p.locator('#songs-menu-btn'));
  await p.locator('#songs-action-sheet .songs-sheet-btn').first().waitFor({ state: 'visible', timeout: 10000 });
  R.say(pat, 'more');   // MENU-RULE (the bandleader, Dec 17): the open menu is seen, its options neither listed nor ringed
  await P.settle(pat);
  const addItem = sheetBtn(p, 'Add new song');
  R.say(pat, 'tapadd');
  // Take-23 review (MENU-SHEET-GAP): one frame of the bare Songs page between the menu and the Add new song sheet, an
  // app gap; the Songs ⋮ menu now stays up until the sheet is in (js/oot-app.js _ootMenuHandOff). Every frame from the
  // tap until the sheet has been up 5 frames is logged: neither (bare) and the menu coming back (menuBack) must be 0.
  await p.evaluate(() => {
    const log = window.__gapLog = { frames: 0, bare: 0, menuBack: 0, done: false }; let gone = false, up = 0;
    const tick = () => { log.frames++; const m = document.getElementById('songs-action-backdrop'), sh = document.querySelector('#song-info-modal.on');
      if (!m) gone = true; else if (gone) log.menuBack++;
      if (!m && !sh) log.bare++;
      if (sh && ++up >= 5) { log.done = true; return; }
      if (log.frames < 600) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  await P.tap(pat, addItem, 'Add new song', addItem.locator('.songs-sheet-btn-label'));
  await p.waitForSelector('#song-info-modal.on #si-find .af-q');
  await p.waitForFunction(() => window.__gapLog && window.__gapLog.done, null, { timeout: 10000 });
  { const gl = await p.evaluate(() => window.__gapLog); console.log('[TUT-ADD menu to sheet frames]', JSON.stringify(gl));
    assert.equal(gl.bare, 0, 'TAKE-23 (MENU-SHEET-GAP): no frame of the bare Songs page between the menu and Add new song: ' + JSON.stringify(gl));
    assert.equal(gl.menuBack, 0, 'the menu does not come back once it has gone: ' + JSON.stringify(gl)); }
  // NO DEAD AIR (lead, Dec 13: nothing silent over 3.5 s): the Find tap has its own line, said as Find is ringed,
  // so the ring-hold before the tap is spoken over; the typing (28 keys at 50 ms) ends inside its line (request 88).
  R.say(pat, 'find');
  // Frame review (Dec 23): the search box is ringed while the song is typed; the ring moves straight on to Find.
  if (RECORD) await R.spot(pat, p.locator('#si-find .af-q'));
  await R.type(pat, p.locator('#si-find .af-q'), 'saltwater shuffle tidewaters', 50);
  await R.until();
  R.say(pat, 'go');
  // Take-21 review: the kit's tap landed 0.17 s before "Find" ended, mid-word. Find is ringed from the line's start
  // (the ring moves straight from the search box) and pressed just after the word.
  const findBtn = p.locator('#si-find .af-go');
  await R.sameLabel(pat, findBtn, 'Find');
  if (RECORD) await R.spot(pat, findBtn);
  await tapAt(R, p, findBtn, 0.03);   // the mark ~0.1 s before the word's end (take 21: 0.22 s before), the press 0.03 s after
  if (RECORD) await R.unspot(pat);
  await p.waitForFunction(() => document.querySelectorAll('#si-find .af-result').length === 3 && Array.from(document.querySelectorAll('#si-find .af-rlen')).every((s) => /^\d+:\d\d$/.test(s.textContent)), null, { timeout: 10000 });
  assert.deepEqual((await p.locator('#si-find .af-result').allInnerTexts()).map(flat), [
    'The Tidewaters - Saltwater Shuffle (Official Video) Tidewaters Official 3:41',
    'Saltwater Shuffle The Tidewaters - Topic 3:29',
    'The Tidewaters - Saltwater Shuffle (Live at the Pier) Pier Street Sessions 4:18']);
  R.say(pat, 'versions');
  // Review r1-B: the three together (one version ringed alone read as "this one"; the first is picked later).
  // Take-23 review: the ring dropped 4 frames between the list and the first play button; it stays up and moves.
  await walk(R, pat, 'versions', [[p.locator('#si-find .af-results'), 'three versions']]);
  // REQUEST 138 (Rich): picking a version is a process: listen to each, then come back and pick. Calsongs review
  // (Dec 14): "Each play button opens it on YouTube", and show it. Each play button is rung; the first is tapped and
  // the page it opens is filmed on Pat's phone (a neutral stand-in, named in the shortcuts), then back to the app.
  await R.until();
  R.say(pat, 'listen');
  const plays = p.locator('#si-find .af-rlisten');
  // Take-21 review: the dim lifted between the third play button and the tap on the first; the rings now move without
  // being taken away, and the tap's ring moves from the last.
  for (let i = 0, n = Math.min(3, await plays.count()); i < n; i++) { await plays.nth(i).waitFor({ state: 'visible' }); if (RECORD) { await R.spot(pat, plays.nth(i)); await p.waitForTimeout(1000); } }
  await R.until(1, 0);   // NO DEAD AIR: the three rings fit inside the line (a 4 s gap in the first take)
  R.say(pat, 'tapplay');
  const opened = pat.ctx.waitForEvent('page', { timeout: 15000 });
  // Take-21 review: the app sat 2.5 s unchanged after this tap; the opened page is cut to as soon as it's there.
  if (RECORD) R.afterNextTap(async () => { const pg = await opened; await pg.waitForSelector('#standin-player', { timeout: 15000 }); });
  await P.quick(pat, plays.first());
  const pop = await opened;
  const yt = { page: pop, ctx: pat.ctx, t0: Date.now() };
  await pop.waitForSelector('#standin-player', { timeout: 15000 });
  assert.match(pop.url(), /^https:\/\/www\.youtube\.com\/watch\?v=J0LZUAevhoh/, 'the play button opens that version on YouTube');
  // TRUTH (content audit, Dec 24): the line names what the page shows (the version's picture, title and channel), and
  // claims no playback.
  assert.equal(flat(await pop.innerText('h1')), YT[0].list[0].yt);
  R.seg.end(g, pat);
  g = R.seg.start(yt, 'patyt');
  // VIDEO-DRIFT (take 22 abort): the kit's splice needs ~1.2 s after a segment's start; the cut to YouTube comes sooner
  // by the wait before it (the play-button tap's hold ends as soon as the page is up), not by this hold.
  await P.hold(yt, 1200);
  R.say(yt, 'yt');
  await RR.along(yt, 'yt', [[pop.locator('#standin-player'), 'That version'], [pop.locator('h1'), 'title']]);
  await R.until(1, 0);
  await P.hold(yt, 500);
  R.seg.end(g, yt);
  if (RECORD) await pop.waitForTimeout(1500);   // its end marker is painted before the page closes
  const vy = RECORD ? await pop.video().path() : null;
  await pop.close();
  // Take-21 review asked for the line to start with the cut back to the app; the kit's VIDEO-DRIFT rule (take 22 abort)
  // needs ~1.2 s after the segment's start, so the app shows 1.2 s before it. The results' ring stays up into the pick.
  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);   // VIDEO-DRIFT (take 22 abort): ~1.2 s after a segment's start, for the kit's splice
  R.say(pat, 'back');
  await walk(R, pat, 'back', [[p.locator('#si-find .af-results'), 'right where']]);
  R.say(pat, 'pick');
  // Frame review (Dec 23): the "lookup" line rang nothing (the "Looking it up online" card had gone by then). The
  // lookup's last answer is held (mbHold, named in the shortcuts) and the line starts as soon as the card is up, so
  // the card is ringed while "The app looks the song up online." is said; Found it is ringed as it comes.
  mbHold = gate();
  const busy = p.locator('#si-find .lk-panel[data-state="busy"]');
  R.afterNextTap(() => busy.waitFor({ state: 'visible', timeout: 10000 }));
  // Take-23 review: the lookup card showed undimmed for a frame before its ring; a plain dim is held from the tap until
  // the card is ringed (tutorial-holddim.mjs).
  if (RECORD) await holdDim(p, '#si-find .lk-panel[data-state="busy"]', '#song-info-modal');
  await P.quick(pat, p.locator('#si-find .af-result').first());
  await busy.waitFor({ state: 'visible', timeout: 10000 });
  assert.equal(flat(await busy.locator('.fr-h').innerText()), 'Looking it up online', 'the card the line names');
  R.say(pat, 'lookup');
  if (RECORD) await R.spot(pat, busy);
  else { await p.addScriptTag({ content: FOOTAGE2 }); await busy.evaluate((e) => window.__spot(e.getBoundingClientRect())); }   // the plain run's proof below
  await untilWordAt(R, 'lookup', ' online');
  // Take-21 review: when Found it replaced the card, the ring kept the old card's size across Found it and Length
  // 0.43 s, then rang Found it (never named) 0.7 s. The ring now comes off in the same frame the card changes (a
  // MutationObserver, footage only) and a plain dim is held (tutorial-holddim.mjs) until the details line rings Length.
  await holdDim(p, '#si-find .lk-panel[data-state="done"] .fr-head', '#song-info-modal');
  await p.evaluate(() => {
    const host = document.getElementById('si-find'); if (!host) return;
    const mo = new MutationObserver(() => { if (host.querySelector('.lk-panel[data-state="done"]')) { mo.disconnect(); if (document.getElementById('__spot')) window.__spot(null); } });
    mo.observe(host, { childList: true, subtree: true });
  });
  const heldAt = Date.now(); mbHold.open(); mbHold = null;
  await p.waitForSelector('#si-find .lk-panel[data-state="done"]', { timeout: 20000 });
  console.log("[TUT-ADD found it after the hold, ms]", Date.now() - heldAt);
  if (!RECORD) await holdDimProof(p, '#si-find .lk-panel .lk-row[data-f="dur"]', 'Found it', 'TUT-ADD');
  await R.until(1, 0); await P.hold(pat, 300);
  assert.deepEqual(await Promise.all(['#si-title-edit', '#si-artist-edit', '#si-dur', '#si-lyrics'].map((s) => p.inputValue(s))), ['Saltwater Shuffle', ART, '3:29', LYRICS]);
  assert.match(flat(await p.innerText('#si-find .lk-row[data-f="dur"]')), /^Length ✓ Added 3:29 from MusicBrainz ▶ Video runs 3:41 on YouTube/);
  assert.equal(flat(await p.innerText('#si-find .lk-panel .fr-h')), 'Found it 🙂');
  // SHOW-EACH (rule 16): length, lyrics page, title and artist, rung in the order said.
  // Frame review (Dec 23): Length was ringed 0.2 s (its ring waited for the word's start, then Lyrics came at the
  // comma). Length is ringed from the line's start (the ring moves straight from Found it) and held to the end of
  // "length," (over 0.6 s), then each ring moves as its own word comes: Lyrics, Title, Artist.
  const lkRow = (f) => p.locator(`#si-find .lk-panel .lk-row[data-f="${f}"]`);
  for (const f of ['dur', 'lyrics', 'title', 'artist']) await lkRow(f).waitFor({ state: 'visible', timeout: 15000 });
  R.say(pat, 'details');
  if (RECORD) await R.spot(pat, lkRow('dur'));
  const lenAt = Date.now();
  await untilWordAt(R, 'details', ' lyrics page', 0.08);
  if (RECORD) { const left = 650 - (Date.now() - lenAt); if (left > 0) await p.waitForTimeout(left); await R.spot(pat, lkRow('lyrics')); }
  await untilWordAt(R, 'details', ' title', 0.05);
  if (RECORD) await R.spot(pat, lkRow('title'));
  await untilWordAt(R, 'details', ' artist', 0.05);
  if (RECORD) await R.spot(pat, lkRow('artist'));
  await R.until(1, 0); await P.hold(pat, 300);
  R.say(pat, 'sources');
  const srcs = p.locator('#si-find .lk-panel .fr-src');
  for (let i = 0, n = Math.min(2, await srcs.count()); i < n; i++) { await srcs.nth(i).waitFor({ state: 'visible' }); if (RECORD) { await R.spot(pat, srcs.nth(i)); await p.waitForTimeout(1100); } }   // no dead air (Dec 13)
  await R.until(1, 0); await P.hold(pat, 300);   // the ring moves on to the runtime (take 21: no dim lift between)
  R.say(pat, 'runtime');
  assert.match(flat(await p.innerText('#si-find .lk-runtime')), /^▶ Video runs 3:41 on YouTube · not used as the length \(videos can add intros\)/);
  const runtime = p.locator('#si-find .lk-runtime');
  await walk(R, pat, 'runtime', [[runtime, 'The video runs 3:41']], { tail: 200 });
  // Frame review (Dec 23): Length was jumped to from the Found it panel; the form glides there first (footage only).
  // Take-23 review: that scroll still snapped (80–140 px a frame) and the runtime's ring rode over the sheet's header.
  // The ring gives way to a plain dim (held until Length is ringed), and the form glides 0.7 s (tutorial-holddim).
  if (RECORD) { await holdDim(p, '#si-dur', '#song-info-modal'); await R.unspot(pat); }
  // Take-24 review: the kit's ring then scrolled the form a further ~254 px in one frame. The glide is slower (≤ ~25 px
  // a frame) and Length is ringed where the glide left it (`here`), with the form's scroll checked unchanged.
  console.log('[TUT-ADD glide to Length px]', await glide(p, p.locator('#si-dur'), { margin: 64, ms: RECORD ? 1700 : 100, maxMs: 1800 }));
  const lenBoxTop = () => p.locator('#si-dur').evaluate((el) => Math.round(el.getBoundingClientRect().top));
  const lenBoxAt = await lenBoxTop();
  R.say(pat, 'length');
  assert.equal(await p.inputValue('#si-dur'), '3:29', 'the Length box says 3:29, as said');
  await walk(R, pat, 'length', [[p.locator('#si-dur'), 'Length']], { here: true });
  assert.ok(Math.abs(await lenBoxTop() - lenBoxAt) <= 2, 'the form does not move when Length is ringed');
  // Lead, Dec 13 (as request 110): a detail that isn't found leaves its box empty. The Key box is empty here
  // (no key is looked up); the BPM lines after it show an empty box being filled.
  const key = p.locator('#song-info-modal #si-key');
  assert.equal(await key.inputValue(), '', 'the Key box is empty');
  R.say(pat, 'miss');
  // Take-21 review: the Key box's ring blinked off and on between this line and the next; it now stays up.
  // Take-23 review: the ring stayed on Length (3:29) through "its box stays empty"; it moves to the empty Key box there.
  await walk(R, pat, 'miss', [[key, 'its box stays empty']], { tail: 200 });
  // REQUEST 139 (Rich): an empty box can be typed in. The Key box is tapped, "A" is typed inside the line
  // (TYPE-IN-LINE) and the box is rung with what's in it; the saved song carries key A (asserted below).
  // The kit's tap presses at the end of its line, which put the typing after the words (4.4 s of dead air); here the
  // box is rung from the line's start, tapped as "tap the Key box" ends (THE SHORT TAP) and A typed as "A" is said.
  assert.equal(await p.locator('#song-info-modal .si-flabel', { hasText: /^Key$/ }).count(), 1, 'the box is labelled Key');
  R.say(pat, 'typein');
  R.commit();   // the Key box is still ringed from the line before: the voice starts now
  // Frame review (Dec 23): the tap landed 0.20 s after "Key box" (the click lands ~0.3 s after it's issued under the
  // recorder). As P.tap does (tutorial-action.mjs), the mark goes down on the box 0.3 s before "box" ends (__premark,
  // footage only) and the press follows 0.12 s later. Take-21 review: that landed 0.18 s early; now 0.18 s before.
  await untilWordAt(R, 'typein', ' and type', -0.18);
  if (RECORD) { const b = await key.boundingBox(); await p.evaluate(([x, y]) => window.__premark && window.__premark(x, y), [b.x + b.width / 2, b.y + b.height / 2]); await p.waitForTimeout(120); }
  await key.click();
  await RR.untilWord(pat, 'typein', ' A.');
  await R.type(pat, key, 'A', 120);
  assert.equal(await key.inputValue(), 'A', 'the Key box now says A');
  // Frame review (Dec 23): the app's gold focus outline stayed on the box through the tempo line (a second ring).
  // Take-23 review: the tap on the empty Key row that let it go showed on camera, unnamed; it is let go with blur()
  // (a phone's Done key, unseen; named in the shortcuts).
  if (RECORD) await p.waitForTimeout(150);
  await key.blur();
  assert.notEqual(await p.evaluate(() => document.activeElement && document.activeElement.id), 'si-key', 'the Key box is let go before the tempo line');
  assert.equal(await key.inputValue(), 'A', 'the Key box still says A');
  await R.until(1, 0); await P.hold(pat, 300);   // the ring moves on to the BPM box (take 21: no dim lift between)
  R.say(pat, 'tempo');
  const tt = p.locator('#si-tap-tempo');
  assert.equal(await p.inputValue('#si-bpm'), '', 'no tempo was found');
  assert.equal(flat(await tt.innerText()).replace(/^\W+/, ''), 'Tap tempo');   // the button rung as the line is said
  // Take-23 review: Tap tempo was ringed only 0.77 s before its first tap; it is ringed from "so use Tap tempo" (just
  // after "empty too"), over 1 s before.
  await walk(R, pat, 'tempo', [[p.locator('#si-bpm'), 'beats per minute box'], [tt, 'so use Tap tempo']], { tail: 150 });   // language review: the empty box, then Tap tempo
  // NO DEAD AIR (lead, Dec 13): the taps have their own line, said while they run.
  R.say(pat, 'tapping');
  R.commit();   // Tap tempo is still ringed from the line before (take 21: it blinked off and on): the voice starts now
  // Take-21 review: eight taps ran 1 s past this line and the readings swung. Five taps, 625 ms apart (96 BPM, not the
  // box's own 120 placeholder: calsongs review, Dec 14), start on "Tap" and end inside the line (2.5 s). Each is timed
  // from the first and pressed at the button's centre with the mouse (no per-click checks), so the beat stays even.
  const ttBox = await tt.boundingBox(), TAPS = 5;
  { const t0 = Date.now(); for (let i = 0; i < TAPS; i++) { const left = t0 + i * 625 - Date.now(); if (left > 0) await p.waitForTimeout(left); await p.mouse.click(ttBox.x + ttBox.width / 2, ttBox.y + ttBox.height / 2); } }
  const bpm = Number(await p.inputValue('#si-bpm'));
  console.log('[TUT-ADD tapped BPM]', bpm);
  assert.ok(bpm >= 93 && bpm <= 99, 'Tap tempo filled in about 96 BPM: ' + bpm);
  await R.until(1, 0); await P.hold(pat, 300);
  R.say(pat, 'bpm');
  await walk(R, pat, 'bpm', [[p.locator('#si-bpm'), 'beats per minute box']], { tail: 200 });   // the BPM it filled in, ringed as it's said
  // Frame review (Dec 23): the save line scrolled the form four times in 1.3 s under 0.3–0.5 s rings. The form glides
  // once, before the line, to where Title..Length are all in view (asserted in the plain run too); then each ring
  // moves on its word with nothing scrolling.
  // Take-21 review: the glide worked, but the kit's ring then scrolled the form 62 px on Title and 69 px back on Length
  // (its scroll-into-view). The glide now clears the sticky header and the window's bottom edge, and the rings go up
  // where the things are with no scroll (walk's `here`); the form's scroll position must not change from the glide's
  // end to Save (asserted). The BPM box's ring moves with the glide (no dim lift before the line).
  const saveRows = ['#si-title-edit', '#si-artist-edit', '#si-key', '#si-bpm', '#si-dur'].map((c) => p.locator(c));
  console.log('[TUT-ADD glide to Title..Length px]', await glideSpan(p, saveRows[0], saveRows[4], { ms: RECORD ? 360 : 0, ring: RECORD ? saveRows[3] : null }));
  await P.hold(pat, 150);
  assert.deepEqual(await Promise.all(saveRows.map(shown)), [true, true, true, true, true], 'Title, artist, key, tempo and length are all in view before the save line');
  const formTop = () => saveRows[0].evaluate((el) => { let sc = el.parentElement; for (; sc && sc !== document.body; sc = sc.parentElement) { const o = getComputedStyle(sc).overflowY; if ((o === 'auto' || o === 'scroll') && sc.scrollHeight > sc.clientHeight + 1) break; } return Math.round((sc && sc !== document.body ? sc : document.scrollingElement).scrollTop); });
  const top0 = await formTop();
  R.say(pat, 'save');
  // Rich, Dec 13: before the Save, what it saves is ringed as it's said.
  // Request 139 follow-up (Rich): the key just typed in is named and rung too; the Save tap has its own line.
  // Take-21 review: Key was ringed only 0.23 s. It is ringed as "artist," ends and held at least 0.5 s before Tempo.
  if (RECORD) {
    const ringHere = async (l) => { await l.evaluate((e) => window.__spot(e.getBoundingClientRect())); R.commit(true); };
    await ringHere(saveRows[0]);
    await untilWordAt(R, 'save', ' artist', 0.03); await ringHere(saveRows[1]);
    await untilWordAt(R, 'save', ' key', 0.03);   // as "artist," ends
    await ringHere(saveRows[2]); const keyAt = Date.now();
    await untilWordAt(R, 'save', ' tempo', 0.05);
    { const left = 500 - (Date.now() - keyAt); if (left > 0) await p.waitForTimeout(left); }
    await ringHere(saveRows[3]);
    await untilWordAt(R, 'save', ' length', 0.03); await ringHere(saveRows[4]);
    await R.until(1, 0); await p.waitForTimeout(200);
  }
  else await walk(R, pat, 'save', [[saveRows[0], 'Title'], [saveRows[1], 'artist'], [saveRows[2], 'key'], [saveRows[3], 'tempo'], [saveRows[4], 'length']]);   // the plain run: the words are said, the things shown
  assert.equal(await formTop(), top0, 'TAKE-21: the form does not scroll from the glide\'s end to Save');
  R.say(pat, 'tapsave');
  await toastTap(R, P, pat, '#si-save-btn', 'Save', 'added', /^Saltwater Shuffle added · 3:29$/);
  await J.openTab(p, 'songs', '#song-search');
  const card = p.locator('#library-list .song-lib-card', { hasText: 'Saltwater Shuffle' }).first();
  await card.waitFor({ state: 'attached', timeout: 10000 });
  // 45 songs: the new one is mid-list, so the list glides to it before it's named (a person would swipe; R2).
  assert.equal(await p.locator('#library-list .song-lib-card').count(), SONGS_AT_REST + 1, 'TRUTH: song 45 is in Songs');
  await glide(p, card, { ms: RECORD ? 900 : 0, margin: 120, maxMs: 1200 });
  await card.waitFor({ state: 'visible', timeout: 10000 });
  assert.match(flat(await card.innerText()), /Saltwater Shuffle/);
  R.say(pat, 'result');
  await RR.along(pat, 'result', [[card, 'Saltwater Shuffle']]);   // frame review (Dec 23): ringed on its name
  await P.settle(pat);
  R.seg.end(g, pat);

  // ── Sam's phone. ──
  const scard = sp.locator('#library-list .song-lib-card', { hasText: 'Saltwater Shuffle' }).first();
  await scard.waitFor({ state: 'attached', timeout: 20000 });
  assert.equal(await sp.locator('#library-list .song-lib-card').count(), SONGS_AT_REST + 1, 'TRUTH: Sam has the same 45 songs');
  await glide(sp, scard, { ms: 0, margin: 120 });   // off camera: Sam's list is where the new song is when Sam's phone is shown
  await scard.waitFor({ state: 'visible', timeout: 20000 });
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);
  R.say(sam, 'sam');
  await RR.along(sam, 'sam', [[scard, 'Here it is']]);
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
  const vp = RECORD ? await p.video().path() : null, vy2 = vy, vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) keepCut(L, { pat: vp, patyt: vy2, sam: vs }, R);   // the footage and cut plan, kept for a later re-cut (recut-kept.mjs)
  if (RECORD) console.log('[TUT-ADD cut]', JSON.stringify(cut2(L, { pat: vp, patyt: vy2, sam: vs }, R.cues, R.segs, R.zooms)));
});
