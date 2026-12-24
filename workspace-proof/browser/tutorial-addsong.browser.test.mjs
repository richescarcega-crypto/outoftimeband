// Browser story TUT-ADD (TUT-RECUT lesson 9, Dec 12): "Add a song with its recording and lyrics", in template 2,
// paced by tutorial-paced.mjs. Made from the first half of the old find-recording lesson (that test stays for now).
// Harbor Street Band has its five people, its logo and band photo, and its four songs (set off camera).
// Pat: Songs → ⋮ (the menu seen, not listed: HARD RULE 1) → Add new song → Find "saltwater shuffle tidewaters" → three versions with their running
// times → the first play button opens that version on YouTube (filmed) → back in the app, the official video → title,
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
//   - the invitation links are handed between phones by the test, off camera; Ed, Jo and Dana join on phones that are
//     closed straight after; the logo and band photo are set off camera with setInputFiles (tutorial-paced.mjs);
//   - the band's four songs are added off camera through Songs ⋮ → Add new song;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the test holds the lookup's last MusicBrainz answer (the work's lyrics page) until "The app looks the song up
//     online." has been said, so the "Looking it up online" card is seen and ringed while the line names it (on a phone
//     the lookup takes its own few seconds);
//   - the form is glided (its scroll position set each frame by page code; a person would swipe) to Length before its
//     line and to Title..Length before the save line, so no ring jumps the form (frame review, Dec 23);
//   - the Key box is left by tapping the empty middle of its row (a real tap; on a phone it closes the keyboard);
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
import { RECORD, lesson, recorder, cut2, fakeYouTube, flat, harborStreet, clockScript, CLOCK, CAST } from './tutorial-kit.mjs';
import { bandArt, artShows, paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';
import { SONGS as BAND_SONGS } from './tutorial-setlistband.mjs';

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
async function glideSpan(p, first, last, { ms = 320, margin = 24 } = {}) {
  const lastEl = await last.elementHandle();
  try {
    return await first.evaluate((el, [lastEl, ms, margin]) => {
      let sc = el.parentElement;
      for (; sc && sc !== document.body; sc = sc.parentElement) { const o = getComputedStyle(sc).overflowY; if ((o === 'auto' || o === 'scroll') && sc.scrollHeight > sc.clientHeight + 1) break; }
      if (!sc || sc === document.body) sc = document.scrollingElement;
      const view = sc === document.scrollingElement ? { top: 0, bottom: innerHeight } : sc.getBoundingClientRect();
      const head = sc.querySelector('.moh'), hb = head && head.getBoundingClientRect();
      const lo = Math.max(view.top, hb && hb.bottom > view.top && hb.top < view.bottom ? hb.bottom : view.top) + margin, hi = view.bottom - margin;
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
          if (k < 1) requestAnimationFrame(f); else done(Math.round(dy));
        };
        requestAnimationFrame(f);
      });
    }, [lastEl, ms, margin]);
  } finally { await lastEl.dispose(); }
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
const sheetBtn = (page, label) => page.locator('.songs-sheet-btn').filter({ has: page.locator('.songs-sheet-btn-label', { hasText: new RegExp('^' + label + '$') }) }).first();

test('TUT-ADD Add a song with its recording and lyrics: Pat finds three versions, picks one, the blanks fill with their sources, saves the band\'s tempo; Sam has it', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const init = L.INIT;   // every phone, filmed or not: the kit's clock and the New here? banner dismissed (kit 8a1f457)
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
  await harborStreet(J, pat, sam, { init });
  await bandArt(J, p);
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  // Off camera (review r1-B, Dec 17: "Forgot a song?" means the band has songs): the band's four songs, as in the
  // setlist lessons (tutorial-setlistband.mjs), through Songs ⋮ → Add new song. With songs, the big yellow Add new song
  // button is gone (the app shows it only on an empty list), so the lesson goes through the three dots, as a band does.
  await J.openTab(p, 'songs', '#library-list');
  for (const [title, key, dur] of BAND_SONGS) {
    await p.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
    await sheetBtn(p, 'Add new song').click();
    await p.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
    await p.fill('#si-title-edit', title); await p.fill('#si-key', key); await p.fill('#si-dur', dur);
    await p.click('#si-save-btn');
    await p.waitForFunction((t) => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes(t)), title, { timeout: 15000 });
  }
  await J.openTab(sp, 'home', '#home-menu-btn');
  await artShows(sp);
  await J.openTab(sp, 'songs', '#song-search');
  await sp.waitForFunction((n) => document.querySelectorAll('#library-list .song-lib-card').length === n, BAND_SONGS.length, { timeout: 20000 });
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
  await P.tap(pat, addItem, 'Add new song', addItem.locator('.songs-sheet-btn-label'));
  await p.waitForSelector('#song-info-modal.on #si-find .af-q');
  // NO DEAD AIR (lead, Dec 13: nothing silent over 3.5 s): the Find tap has its own line, said as Find is ringed,
  // so the ring-hold before the tap is spoken over; the typing (28 keys at 50 ms) ends inside its line (request 88).
  R.say(pat, 'find');
  // Frame review (Dec 23): the search box is ringed while the song is typed; the ring moves straight on to Find.
  if (RECORD) await R.spot(pat, p.locator('#si-find .af-q'));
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
  // Review r1-B: the three together (one version ringed alone read as "this one"; the first is picked later).
  await RR.along(pat, 'versions', [[p.locator('#si-find .af-results'), 'three versions']]);
  // REQUEST 138 (Rich): picking a version is a process: listen to each, then come back and pick. Calsongs review
  // (Dec 14): "Each play button opens it on YouTube", and show it. Each play button is rung; the first is tapped and
  // the page it opens is filmed on Pat's phone (a neutral stand-in, named in the shortcuts), then back to the app.
  await R.until();
  R.say(pat, 'listen');
  const plays = p.locator('#si-find .af-rlisten');
  await R.showEach(pat, Array.from({ length: Math.min(3, await plays.count()) }, (_, i) => plays.nth(i)), 1000);
  await R.until(1, 0);   // NO DEAD AIR: the three rings fit inside the line (a 4 s gap in the first take)
  R.say(pat, 'tapplay');
  const opened = pat.ctx.waitForEvent('page', { timeout: 15000 });
  await P.quick(pat, plays.first());
  const pop = await opened;
  const yt = { page: pop, ctx: pat.ctx, t0: Date.now() };
  await pop.waitForSelector('#standin-player', { timeout: 15000 });
  assert.match(pop.url(), /^https:\/\/www\.youtube\.com\/watch\?v=J0LZUAevhoh/, 'the play button opens that version on YouTube');
  R.seg.end(g, pat);
  g = R.seg.start(yt, 'patyt');
  await P.hold(yt, 1200);
  R.say(yt, 'yt');
  await RR.along(yt, 'yt', [[pop.locator('#standin-player'), 'video']]);
  await R.until(1, 0);
  await P.hold(yt, 500);
  R.seg.end(g, yt);
  if (RECORD) await pop.waitForTimeout(1500);   // its end marker is painted before the page closes
  const vy = RECORD ? await pop.video().path() : null;
  await pop.close();
  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 600);
  R.say(pat, 'back');
  await RR.along(pat, 'back', [[p.locator('#si-find .af-results'), 'right where']]);
  R.say(pat, 'pick');
  // Frame review (Dec 23): the "lookup" line rang nothing (the "Looking it up online" card had gone by then). The
  // lookup's last answer is held (mbHold, named in the shortcuts) and the line starts as soon as the card is up, so
  // the card is ringed while "The app looks the song up online." is said; Found it is ringed as it comes.
  mbHold = gate();
  const busy = p.locator('#si-find .lk-panel[data-state="busy"]');
  R.afterNextTap(() => busy.waitFor({ state: 'visible', timeout: 10000 }));
  await P.quick(pat, p.locator('#si-find .af-result').first());
  await busy.waitFor({ state: 'visible', timeout: 10000 });
  assert.equal(flat(await busy.locator('.fr-h').innerText()), 'Looking it up online', 'the card the line names');
  R.say(pat, 'lookup');
  if (RECORD) await R.spot(pat, busy);
  await untilWordAt(R, 'lookup', ' online');
  const heldAt = Date.now(); mbHold.open(); mbHold = null;
  await p.waitForSelector('#si-find .lk-panel[data-state="done"]', { timeout: 20000 });
  console.log("[TUT-ADD found it after the hold, ms]", Date.now() - heldAt);
  if (RECORD) await R.spot(pat, p.locator('#si-find .lk-panel .fr-head'));
  await R.until(1, 0); await P.hold(pat, 500);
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
  await R.showEach(pat, Array.from({ length: Math.min(2, await srcs.count()) }, (_, i) => srcs.nth(i)), 1100);   // no dead air (Dec 13)
  R.say(pat, 'runtime');
  assert.match(flat(await p.innerText('#si-find .lk-runtime')), /^▶ Video runs 3:41 on YouTube · not used as the length \(videos can add intros\)/);
  await RR.along(pat, 'runtime', [[p.locator('#si-find .lk-runtime'), 'The video runs 3:41']]);
  // Frame review (Dec 23): Length was jumped to from the Found it panel; the form glides there first (footage only).
  if (RECORD) { await P.hold(pat, 200); console.log('[TUT-ADD glide to Length px]', await glideSpan(p, p.locator('#si-dur'), p.locator('#si-dur'), { margin: 64 })); }
  R.say(pat, 'length');
  assert.equal(await p.inputValue('#si-dur'), '3:29', 'the Length box says 3:29, as said');
  await RR.along(pat, 'length', [[p.locator('#si-dur'), 'Length']]);
  // Lead, Dec 13 (as request 110): a detail that isn't found leaves its box empty. The Key box is empty here
  // (no key is looked up); the BPM lines after it show an empty box being filled.
  const key = p.locator('#song-info-modal #si-key');
  assert.equal(await key.inputValue(), '', 'the Key box is empty');
  R.say(pat, 'miss');
  await key.scrollIntoViewIfNeeded();
  await RR.along(pat, 'miss', [[key, 'key']]);
  // REQUEST 139 (Rich): an empty box can be typed in. The Key box is tapped, "A" is typed inside the line
  // (TYPE-IN-LINE) and the box is rung with what's in it; the saved song carries key A (asserted below).
  // The kit's tap presses at the end of its line, which put the typing after the words (4.4 s of dead air); here the
  // box is rung from the line's start, tapped as "tap the Key box" ends (THE SHORT TAP) and A typed as "A" is said.
  assert.equal(await p.locator('#song-info-modal .si-flabel', { hasText: /^Key$/ }).count(), 1, 'the box is labelled Key');
  R.say(pat, 'typein');
  if (RECORD) await R.spot(pat, key);
  // Frame review (Dec 23): the tap landed 0.20 s after "Key box" (the click lands ~0.3 s after it's issued under the
  // recorder). As P.tap does (tutorial-action.mjs), the mark goes down on the box 0.3 s before "box" ends (__premark,
  // footage only) and the press follows 0.12 s later.
  await untilWordAt(R, 'typein', ' and type', -0.3);
  if (RECORD) { const b = await key.boundingBox(); await p.evaluate(([x, y]) => window.__premark && window.__premark(x, y), [b.x + b.width / 2, b.y + b.height / 2]); await p.waitForTimeout(120); }
  await key.click();
  await RR.untilWord(pat, 'typein', ' A.');
  await R.type(pat, key, 'A', 120);
  assert.equal(await key.inputValue(), 'A', 'the Key box now says A');
  // Frame review (Dec 23): the app's gold focus outline stayed on the box through the tempo line (a second ring). As
  // a person does, the empty middle of the Key row is tapped once A is in, so the box lets go (keyboard closed).
  const keyRow = key.locator('xpath=..'), kb = await keyRow.boundingBox();
  if (RECORD) await p.waitForTimeout(150);
  await keyRow.click({ position: { x: Math.round(kb.width / 2), y: Math.round(kb.height / 2) } });
  assert.notEqual(await p.evaluate(() => document.activeElement && document.activeElement.id), 'si-key', 'the Key box is let go before the tempo line');
  assert.equal(await key.inputValue(), 'A', 'the Key box still says A');
  await R.until();
  if (RECORD) { await p.waitForTimeout(500); await R.unspot(pat); }
  R.say(pat, 'tempo');
  const tt = p.locator('#si-tap-tempo');
  await tt.scrollIntoViewIfNeeded();
  assert.equal(await p.inputValue('#si-bpm'), '', 'no tempo was found');
  assert.equal(flat(await tt.innerText()).replace(/^\W+/, ''), 'Tap tempo');   // the button rung as the line is said
  await RR.along(pat, 'tempo', [[p.locator('#si-bpm'), 'beats per minute box'], [tt, 'Tap tempo']]);   // language review: the empty box, then Tap tempo
  // NO DEAD AIR (lead, Dec 13): the eight taps (4 s) have their own line, said while they run.
  R.say(pat, 'tapping');
  // Eight taps on the beat, 625 ms apart (96 BPM, not the box's own 120 placeholder: calsongs review, Dec 14), said
  // over as the line goes on, with Tap tempo rung. Each tap is timed from the first, so a slow click doesn't stretch it.
  if (RECORD) await R.spot(pat, tt);
  { const t0 = Date.now(); for (let i = 0; i < 8; i++) { const left = t0 + i * 625 - Date.now(); if (left > 0) await p.waitForTimeout(left); await tt.click(); } }
  const bpm = Number(await p.inputValue('#si-bpm'));
  assert.ok(bpm >= 90 && bpm <= 102, 'Tap tempo filled in about 96 BPM: ' + bpm);
  await R.until();
  if (RECORD) await R.unspot(pat);
  R.say(pat, 'bpm');
  await RR.along(pat, 'bpm', [[p.locator('#si-bpm'), 'beats per minute box']]);   // the BPM it filled in, ringed as it's said
  // Frame review (Dec 23): the save line scrolled the form four times in 1.3 s under 0.3–0.5 s rings. The form glides
  // once, before the line, to where Title..Length are all in view (asserted in the plain run too); then each ring
  // moves on its word with nothing scrolling.
  const saveRows = ['#si-title-edit', '#si-artist-edit', '#si-key', '#si-bpm', '#si-dur'].map((c) => p.locator(c));
  console.log('[TUT-ADD glide to Title..Length px]', await glideSpan(p, saveRows[0], saveRows[4], { ms: RECORD ? 360 : 0 }));
  await P.hold(pat, 150);
  assert.deepEqual(await Promise.all(saveRows.map(shown)), [true, true, true, true, true], 'Title, artist, key, tempo and length are all in view before the save line');
  R.say(pat, 'save');
  // Rich, Dec 13: before the Save, what it saves is ringed as it's said.
  // Request 139 follow-up (Rich): the key just typed in is named and rung too; the Save tap has its own line.
  await RR.along(pat, 'save', [[saveRows[0], 'Title'], [saveRows[1], 'artist'], [saveRows[2], 'key'], [saveRows[3], 'tempo'], [saveRows[4], 'length']], 200);
  R.say(pat, 'tapsave');
  await toastTap(R, P, pat, '#si-save-btn', 'Save', 'added', /^Saltwater Shuffle added · 3:29$/);
  await J.openTab(p, 'songs', '#song-search');
  const card = p.locator('#library-list .song-lib-card', { hasText: 'Saltwater Shuffle' }).first();
  await card.waitFor({ state: 'visible', timeout: 10000 });
  R.say(pat, 'result');
  await RR.along(pat, 'result', [[card, 'Saltwater Shuffle']]);   // frame review (Dec 23): ringed on its name
  await P.settle(pat);
  R.seg.end(g, pat);

  // ── Sam's phone. ──
  const scard = sp.locator('#library-list .song-lib-card', { hasText: 'Saltwater Shuffle' }).first();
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
