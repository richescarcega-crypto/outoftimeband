// Browser story TUT-ADD (TUT-RECUT lesson 9, Dec 12): "Add a song with its recording and lyrics", in template 2,
// paced by tutorial-paced.mjs. Made from the first half of the old find-recording lesson (that test stays for now).
// It starts from the lesson band (lesson-band.mjs): Harbor Street Band's five people with photos, its 44 songs and its
// history; Saltwater Shuffle becomes song 45. Pat is also an Admin in The Low Tide Trio.
// Pat: Songs → ⋮ (the menu seen, not listed: HARD RULE 1) → Add new song → Find "saltwater shuffle tidewaters" → three versions with their running
// times → the play buttons ringed (each opens that version on YouTube, outside the band app; not tapped: take-20 review,
// nothing outside the app is filmed) → the official video picked → title, artist, length for setlists and lyrics page fill
// in with their sources, the video's own running time kept apart, the length the studio recording's → the key typed in →
// Tap tempo (96 BPM) → Save. Sam: the song is in their Songs. Ends: "Next: Fill in missing song details."
//
// It also proves what it shows: the song is stored with the studio length (not the video's), the band's tempo, the
// lyrics page and the recording, once (SONG-PAGE).
//
// Demo data only: The Tidewaters and their songs are made up, and so is every video, length and lyrics address (the
// lyrics page is on the lyrics site Import or paste songs also finds: genius.com, request 480).
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - YouTube and MusicBrainz are answered by the test (context.route) with made-up recordings; nothing leaves the
//     machine; the YouTube search key is injected (addInitScript) as a build configures it;
//   - SEEDED DATA: the bands' history (the 44 songs, gigs, setlists, pay, chat, contacts) is written straight to the
//     emulator database with admin access (lesson-band.mjs seedHistory); join stamps and colours rewritten (joinOrder);
//   - the invitation links are handed between phones by the test, off camera; Eli, Jo, Dana and Maya join on phones
//     that are closed straight after; the logos, band photos and profile photos are handed to the app's pickers
//     (setInputFiles);
//   - the song list is glided (page code; a person would swipe) to Saltwater Shuffle before it's named, on both phones,
//     on camera (take-20 review: Sam's list snapped in one frame);
//   - the Add new song sheet is held where it is while a box has focus (a style rule, footage and plain run alike): the
//     app's keyboard layout (#song-info-modal:has(input:focus)) moved the sheet 6 px up and back on each focus in a window
//     with no on-screen keyboard (take-20 review); on a phone the keyboard comes up there and the sheet makes room;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the test holds the lookup's last MusicBrainz answer (the work's lyrics page) until "The app looks the song up
//     online." has been said, so the "Looking it up online" card is seen and ringed while the line names it (on a phone
//     the lookup takes its own few seconds);
//   - the form is glided (its scroll position set each frame by page code; a person would swipe) to Length before its
//     line and to Title..Length before the save line, so no ring jumps the form (frame review, Dec 23);
//   - the Key box is let go with blur() once A is in and ringed (take-23 review: a tap on its row showed on camera; on a
//     phone the keyboard's Done does this, unseen);
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { keepCut, saveToast } from './tutorial-recut.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, fakeYouTube, flat, FOOTAGE2, cleanScreen } from './tutorial-kit.mjs';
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
// Request 480 (Dec 27 review F5): the lyrics page is on a lyrics site, the same one Import or paste songs finds for the
// band's other fictional songs (tutorial-songfakes.mjs: genius.com/<Artist>-<song>-lyrics), not the band's own domain.
const LYRICS = 'https://genius.com/The-tidewaters-saltwater-shuffle-lyrics';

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
/** Take-20 review: the sheet moved ~6 px up when a box took focus and back when it let go (Find typed, Find tapped, the
 *  Key box). The app's keyboard layout (#song-info-modal:has(input:focus): less padding above, a taller sheet) is for a
 *  phone whose keyboard comes up; this window has none. With the sheet open and nothing in it focused, its unfocused
 *  padding and height are read and held for the focused state too (a style rule; named in the shortcuts). */
async function pinSheet(p) {
  const r = await p.evaluate(() => {
    const ov = document.getElementById('song-info-modal'), mo = ov && ov.querySelector('.mo'), a = document.activeElement;
    if (!mo) return 'no sheet';
    if (a && ov.contains(a) && a.matches('input, textarea, select')) return 'a box has focus';
    const o = getComputedStyle(ov), m = getComputedStyle(mo), has = '#song-info-modal.ov:has(input:focus, textarea:focus, select:focus)';
    const st = document.createElement('style'); st.id = '__pinsheet';
    st.textContent = `${has}{padding-top:${o.paddingTop} !important;padding-bottom:${o.paddingBottom} !important}` +
      `${has} .mo{max-height:${m.maxHeight} !important;padding-bottom:${m.paddingBottom} !important}`;
    document.head.appendChild(st);
    return 'held';
  });
  assert.equal(r, 'held', 'the sheet\'s unfocused layout is read with nothing in it focused');
}
/** The sheet's top and height, every frame from sheetWatch() to sheetStill(): neither may change (take-20 review). */
const sheetWatch = (p) => p.evaluate(() => {
  const mo = document.querySelector('#song-info-modal .mo'), r0 = mo.getBoundingClientRect();
  const w = window.__sw = { on: true, frames: 0, max: 0 };
  const f = () => { if (!w.on) return; const r = mo.getBoundingClientRect(); w.max = Math.max(w.max, Math.abs(r.top - r0.top), Math.abs(r.height - r0.height)); w.frames++; requestAnimationFrame(f); };
  requestAnimationFrame(f);
});
async function sheetStill(p, what) {
  const w = await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => { window.__sw.on = false; r(window.__sw); })));
  console.log(`[TUT-ADD sheet move px, ${what}]`, JSON.stringify(w));
  assert.ok(w.max <= 0.5, `TAKE-20: the sheet does not move ${what}: ` + JSON.stringify(w));
}
const sheetBtn = (page, label) => page.locator('.songs-sheet-btn').filter({ has: page.locator('.songs-sheet-btn-label', { hasText: new RegExp('^' + label + '$') }) }).first();

test('TUT-ADD Add a song with its recording and lyrics: Pat finds three versions, picks one, the blanks fill with their sources, saves the band\'s tempo; Sam has it', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const pat = await J.phone('TUTADD-pat', [], L.INIT, L.VCTX);
  pat.t0 = Date.now();
  await fakeYouTube(pat.ctx, YT); await musicBrainz(pat.ctx);   // SHORTCUT: the lookups answered by the test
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
  if (RECORD) { await cleanScreen(p); await p.waitForTimeout(6500); }   // the "saved" toasts have gone; no off-camera tap's mark (K)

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
  // HARD RULE 1 (request 477): nothing is said over the open menu; the tap's own 2 s hold shows it, then the item is tapped.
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
  // Take-20 review: the tap's mark landed 0.23 s before "Add new song" ended, so it was armed 0.2 s later. Take of Dec 29
  // (F): with the kit's own aim since (TAP_EARLY), that made it 0.23 s late; the kit's timing alone is used.
  await P.tap(pat, addItem, 'Add new song', addItem.locator('.songs-sheet-btn-label'));
  await p.waitForSelector('#song-info-modal.on #si-find .af-q');
  await pinSheet(p);   // SHORTCUT (named above): the sheet stays put when a box takes focus
  await p.waitForFunction(() => window.__gapLog && window.__gapLog.done, null, { timeout: 10000 });
  { const gl = await p.evaluate(() => window.__gapLog); console.log('[TUT-ADD menu to sheet frames]', JSON.stringify(gl));
    assert.equal(gl.bare, 0, 'TAKE-23 (MENU-SHEET-GAP): no frame of the bare Songs page between the menu and Add new song: ' + JSON.stringify(gl));
    assert.equal(gl.menuBack, 0, 'the menu does not come back once it has gone: ' + JSON.stringify(gl)); }
  // NO DEAD AIR (lead, Dec 13: nothing silent over 3.5 s): the Find tap has its own line, said as Find is ringed,
  // so the ring-hold before the tap is spoken over; the typing (28 keys at 50 ms) ends inside its line (request 88).
  R.say(pat, 'find');
  await sheetWatch(p);   // take-20 review: the sheet moved ~4 px as the typing started, and ~6 px as the results came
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
  // Take-20 review: the screen went bright between the tap on Find and the results. The tap takes the ring away; a
  // plain dim is held from then until the next line rings the results, as they land (tutorial-holddim.mjs).
  if (RECORD) await holdDim(p, '#si-find .af-results', '#song-info-modal');
  await tapAt(R, p, findBtn, 0.03);   // the mark ~0.1 s before the word's end (take 21: 0.22 s before), the press 0.03 s after
  await p.waitForFunction(() => document.querySelectorAll('#si-find .af-result').length === 3 && Array.from(document.querySelectorAll('#si-find .af-rlen')).every((s) => /^\d+:\d\d$/.test(s.textContent)), null, { timeout: 10000 });
  assert.deepEqual((await p.locator('#si-find .af-result').allInnerTexts()).map(flat), [
    'The Tidewaters - Saltwater Shuffle (Official Video) Tidewaters Official 3:41',
    'Saltwater Shuffle The Tidewaters - Topic 3:29',
    'The Tidewaters - Saltwater Shuffle (Live at the Pier) Pier Street Sessions 4:18']);
  R.say(pat, 'versions');
  // Review r1-B: the three together (one version ringed alone read as "this one"; the first is picked later).
  // Take-23 review: the ring dropped 4 frames between the list and the first play button; it stays up and moves.
  // Take-20 review: the results are ringed as they land (the line starts then), taking over from the held dim.
  await walk(R, pat, 'versions', [[p.locator('#si-find .af-results'), 'The app finds']]);
  await sheetStill(p, 'from the typing to the results');
  // REQUEST 138 (Rich): picking a version is a process: listen, then pick. Take-20 review: the page a play button
  // opens is not filmed (it is outside the band app); each play button is ringed as the line says what it does, and
  // none is tapped. The pick follows.
  await R.until();
  R.say(pat, 'plays');
  const plays = p.locator('#si-find .af-rlisten');
  assert.equal(await plays.count(), 3, 'a play button on each version');
  assert.deepEqual(await plays.evaluateAll((b) => b.map((x) => x.getAttribute('aria-label'))), YT[0].list.map((v) => 'Listen on YouTube: ' + v.yt), 'each play button opens that version on YouTube');
  // Take-21 review: the dim lifted between rings; they move without being taken away, the last left up for the pick.
  await untilWordAt(R, 'plays', ' play button', -0.05);
  for (let i = 0; i < 3; i++) { await plays.nth(i).waitFor({ state: 'visible' }); if (RECORD) { await R.spot(pat, plays.nth(i)); await p.waitForTimeout(900); } }
  await R.until(1, 0);   // NO DEAD AIR: the three rings fit inside the line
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
    // Take-20 review: a pale frame the size of the old card showed 0.3 s around Found it. It was this ring: the kit's
    // __spot(null) drops the outline but keeps the ring's box (its dim, with the old card's hole) 260 ms. The ring is
    // removed outright here, and the held dim covers the whole screen in the same frame.
    const mo = new MutationObserver(() => { if (host.querySelector('.lk-panel[data-state="done"]')) { mo.disconnect(); clearTimeout(window.__spotOff); const sp = document.getElementById('__spot'); if (sp) sp.remove(); } });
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
  await walk(R, pat, 'runtime', [[runtime, 'The YouTube video runs 3:41']], { tail: 200 });
  // Frame review (Dec 23): Length was jumped to from the Found it panel; the form glides there first (footage only).
  // Take-23 review: that scroll still snapped (80–140 px a frame) and the runtime's ring rode over the sheet's header.
  // The ring gives way to a plain dim (held until Length is ringed), and the form glides 0.7 s (tutorial-holddim).
  // Take-20 review (as Found it): the kit's unspot keeps the ring's box, with its hole, 260 ms; it is removed outright.
  if (RECORD) { await holdDim(p, '#si-dur', '#song-info-modal'); await p.evaluate(() => { clearTimeout(window.__spotOff); const sp = document.getElementById('__spot'); if (sp) sp.remove(); }); }
  // Take-24 review: the kit's ring then scrolled the form a further ~254 px in one frame. The glide is slower (≤ ~25 px
  // a frame) and Length is ringed where the glide left it (`here`), with the form's scroll checked unchanged.
  console.log('[TUT-ADD glide to Length px]', await glide(p, p.locator('#si-dur'), { margin: 64, ms: RECORD ? 1700 : 100, maxMs: 1800 }));
  const lenBoxTop = () => p.locator('#si-dur').evaluate((el) => Math.round(el.getBoundingClientRect().top));
  const lenBoxAt = await lenBoxTop();
  R.say(pat, 'length');
  assert.equal(await p.inputValue('#si-dur'), '3:29', 'the Length box says 3:29, as said');
  await walk(R, pat, 'length', [[p.locator('#si-dur'), 'So the app']], { here: true });   // timing review polish (55.2 s): ringed from the line's start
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
  await sheetWatch(p);   // take-20 review: the sheet moved ~4 px up and back as the Key box took focus and let it go
  // Frame review (Dec 23): the tap landed 0.20 s after "Key box" (the click lands ~0.3 s after it's issued under the
  // recorder). As P.tap does (tutorial-action.mjs), the mark goes down on the box 0.3 s before "box" ends (__premark,
  // footage only) and the press follows 0.12 s later. Take-21 review: that landed 0.18 s early; now 0.18 s before.
  await untilWordAt(R, 'typein', ' and type', -0.18);
  // Take-20 review: the dim lifted for the tap (the tap takes the ring away). A plain dim is held from the tap until the
  // typed A is ringed (tutorial-holddim.mjs).
  if (RECORD) await holdDim(p, '#si-key', '#song-info-modal');
  if (RECORD) { const b = await key.boundingBox(); await p.evaluate(([x, y]) => window.__premark && window.__premark(x, y), [b.x + b.width / 2, b.y + b.height / 2]); await p.waitForTimeout(120); }
  await key.click();
  await RR.untilWord(pat, 'typein', ' A.');
  await R.type(pat, key, 'A', 120);
  assert.equal(await key.inputValue(), 'A', 'the Key box now says A');
  // Take-20 review: the typed A is ringed (where it is: no scroll) and held about 1.5 s before the ring moves to BPM.
  if (RECORD) { await key.evaluate((e) => window.__spot(e.getBoundingClientRect())); await p.waitForTimeout(1500); }
  // Frame review (Dec 23): the app's gold focus outline stayed on the box through the tempo line (a second ring).
  // Take-23 review: the tap on the empty Key row that let it go showed on camera, unnamed; it is let go with blur()
  // (a phone's Done key, unseen; named in the shortcuts).
  await key.blur();
  await sheetStill(p, 'as the Key box takes focus and lets it go');
  assert.notEqual(await p.evaluate(() => document.activeElement && document.activeElement.id), 'si-key', 'the Key box is let go before the tempo line');
  assert.equal(await key.inputValue(), 'A', 'the Key box still says A');
  await R.until(1, 0); await P.hold(pat, 300);   // the ring moves on to the BPM box (take 21: no dim lift between)
  R.say(pat, 'tempo');
  const tt = p.locator('#si-tap-tempo');
  assert.equal(await p.inputValue('#si-bpm'), '', 'no tempo was found');
  assert.equal(flat(await tt.innerText()).replace(/^\W+/, ''), 'Tap');   // the song page's button reads Tap (then Again)   // the button rung as the line is said
  // Take-23 review: Tap tempo was ringed only 0.77 s before its first tap; it is ringed from "so use Tap tempo" (just
  // after "empty too"), over 1 s before.
  await walk(R, pat, 'tempo', [[p.locator('#si-bpm'), 'beats per minute box'], [tt, 'the Tap button']], { tail: 150 });   // language review: the empty box, then Tap tempo
  // NO DEAD AIR (lead, Dec 13): the taps have their own line, said while they run.
  // Take of Dec 29 (G: first ring 2.68 s into this line): Tap tempo's ring from the line before had come down by then;
  // it is put up again as this line starts.
  if (RECORD) await R.spot(pat, tt);
  R.say(pat, 'tapping');
  R.commit();   // Tap tempo is still ringed from the line before (take 21: it blinked off and on): the voice starts now
  // Take-21 review: eight taps ran 1 s past this line and the readings swung. Five taps, 625 ms apart (96 BPM, not the
  // box's own 120 placeholder: calsongs review, Dec 14), start on "Tap" and end inside the line (2.5 s). Each is timed
  // from the first and pressed at the button's centre with the mouse (no per-click checks), so the beat stays even.
  const ttBox = await tt.boundingBox(), TAPS = 5;
  // Take of Dec 29 (G again, 2.63 s: the first tap's press takes the ring down, at the line's start): the taps start on
  // "Tap along" (0.7 s in), Tap tempo ringed until then; they end by "shows" (3.2 s), and the box with 96 is ringed on it.
  if (RECORD) await untilWordAt(R, 'tapping', ' on', 0.07);
  // Take-61/62 review: on film the box read 95 twice: the app times the first tap to the last, and the last wait ran
  // 13 ms+ long under the recorder. Each tap now waits to 30 ms short of its beat, then holds to the beat exactly.
  // Take 2 of Dec 29 (95 again, the machine busier): each tap is timed on the page's own clock against the app's own
  // reading of the first press (pointerdown's timeStamp), and the click's delay is measured and allowed for each time.
  { await tt.evaluate((b) => { window.__tts = []; b.addEventListener('pointerdown', (e) => window.__tts.push(e.timeStamp), true); });
    const cx = ttBox.x + ttBox.width / 2, cy = ttBox.y + ttBox.height / 2; let lag = 0, first = null;
    for (let i = 0; i < TAPS; i++) {
      let woke = null;
      if (i) woke = await p.evaluate(({ at }) => new Promise((r) => { const f = () => { const left = at - performance.now(); if (left > 12) setTimeout(f, left - 10); else { while (performance.now() < at) { /* the last few ms */ } r(performance.now()); } }; f(); }), { at: first + i * 625 - lag });
      await p.mouse.click(cx, cy);
      const tts = await p.evaluate(() => window.__tts.slice());
      if (!i) first = tts[0]; else lag = Math.max(0, Math.min(60, tts[i] - woke));
    }
    console.log('[TUT-ADD tap gaps ms]', JSON.stringify(await p.evaluate(() => window.__tts.slice(1).map((t, k) => Math.round(t - window.__tts[k]))))); }
  const bpm = Number(await p.inputValue('#si-bpm'));
  console.log('[TUT-ADD tapped BPM]', bpm);
  // Take-20 review: the value didn't change between taps, so the line no longer says it does; it says 96, and the box
  // must say 96 on film. (The plain run's clicks aren't paced by a recorder; there, about 96.)
  if (RECORD) assert.equal(bpm, 96, 'TRUTH: "the tempo shows 96", as the box says');
  else assert.ok(bpm >= 93 && bpm <= 99, 'Tap tempo filled in about 96 BPM: ' + bpm);
  // The BPM box, with 96 in it, is ringed as "the tempo shows 96" is said (once the taps are done).
  await untilWordAt(R, 'tapping', ' the tempo', -0.05);
  if (RECORD) { await p.locator('#si-bpm').evaluate((e) => window.__spot(e.getBoundingClientRect())); R.commit(true); }
  await R.until(1, 0); await P.hold(pat, 600);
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
  // As toastTap (tutorial-recut.mjs): the green note's line starts as it shows, ringed while said, and checked still up
  // 0.3 s after its words. Take-20 review: 3.7 s of silence followed (the kit's clip tail and its 0.8 s settle, then a
  // 0.9 s glide); the list now glides as soon as the note's words are checked.
  // Check S (Dec 29): the film cuts from the press to the saved screen with its note up, and the note's line starts as
  // it shows (saveToast; its TOAST-HELD check is toastLine's). Take 1 of Dec 29: a hand-made wait after the cut let the
  // note go before its line ended.
  const h = { g };
  // TOAST-HELD diagnosis (take of Dec 29, the fourth to fail on it): when the note shows and goes, against the tap.
  await pat.page.evaluate(() => { const T = window.__toastLog = []; const t0 = T.t0 = performance.now(); const el = document.getElementById('app-toast');
    let was = null; (function f() { const on = !!el && el.getClientRects().length > 0 && +getComputedStyle(el).opacity > 0.5;
      if (on !== was) { T.push([Math.round(performance.now() - t0), on, el ? el.textContent.trim() : '']); was = on; } if (T.length < 40) requestAnimationFrame(f); })(); });
  // Marks on the same page clock: the press (segment end), the footage again (segment start), the line, the ring.
  const mark = (k) => pat.page.evaluate((k) => { const T = window.__toastLog; if (T) T.push([Math.round(performance.now() - T.t0), k]); }, k).catch(() => {});
  const w = { end: R.seg.end, start: R.seg.start, say: R.say, spot: R.spot };
  R.seg.end = (g2, s2) => { if (s2 === pat) mark('press'); return w.end(g2, s2); };
  R.seg.start = (s2, who) => { if (s2 === pat) mark('footage'); return w.start(s2, who); };
  R.say = (s2, id, ...a) => { if (id === 'added') mark('line'); return w.say(s2, id, ...a); };
  R.spot = (s2, ...a) => { if (s2 === pat) mark('ring'); return w.spot(s2, ...a); };
  // The note's line, then 0.8 s on its screen (not the usual 2 s hold): QUIET-PLAN, take of Dec 29.
  const P2 = { ...P, settle: async (s2) => { await R.until(1, 0); if (RECORD) await s2.page.waitForTimeout(800); } };
  const t0 = Date.now();
  // Trial of Dec 29 (page clock, ms from the note showing): footage again +1389, line +1699, ring and voice +2092, note
  // gone +4867; the line ended 0.4 s before the note went, under the 0.5 s asked. The note was up 1.4 s before the
  // footage came back, so its line and ring now start at once (opts.settled); the note's own time is the app's.
  try { await saveToast(R, P2, pat, h, '#si-save-btn', 'Save', 'added', /^Saltwater Shuffle added · 3:29$/, () => !document.querySelector('#song-info-modal.on'), null, undefined, { settled: true }); await mark('ok'); }
  finally { await mark('after'); Object.assign(R.seg, { end: w.end, start: w.start }); R.say = w.say; R.spot = w.spot;
    console.log('[TUT-ADD toast log ms]', JSON.stringify(await pat.page.evaluate(() => window.__toastLog)), 'node ms', Date.now() - t0); }
  // Short trial (coordinator, Dec 29): OOT_TUT_TRIAL_UNTIL=added stops right after the note's line; never a take.
  if (process.env.OOT_TUT_TRIAL_UNTIL === 'added') { console.log('# TRIAL stopped after "added": nothing is cut or installed'); return; }
  g = h.g;
  await J.openTab(p, 'songs', '#song-search');
  const card = p.locator('#library-list .song-lib-card', { hasText: 'Saltwater Shuffle' }).first();
  await card.waitFor({ state: 'attached', timeout: 10000 });
  // 45 songs: the new one is mid-list, so the list glides to it before it's named (a person would swipe; R2).
  assert.equal(await p.locator('#library-list .song-lib-card').count(), SONGS_AT_REST + 1, 'TRUTH: song 45 is in Songs');
  // QUIET-PLAN, take of Dec 29: 3.66 s of quiet from "added" to "result" and 4.16 s from "result" to Sam. The note's
  // screen now holds 0.8 s after its words, not the tap's 2 s (P2 above); the glide is 0.7 s and "It's in Songs now"
  // starts once the list is still (rule 9: no moving text read). Pat's screen holds 1 s after the words, and Sam's scene
  // starts 0.4 s before its line.
  console.log('[TUT-ADD Pat list glide px]', await glide(p, card, { ms: RECORD ? 700 : 0, margin: 120, maxMs: 900 }));
  await card.waitFor({ state: 'visible', timeout: 10000 });
  assert.match(flat(await card.innerText()), /Saltwater Shuffle/);
  R.say(pat, 'result');
  await RR.along(pat, 'result', [[card, 'It']]);   // frame review (Dec 23): ringed as the line names it
  await R.until(1, 0); if (RECORD) await p.waitForTimeout(1000);
  R.seg.end(g, pat);

  // ── Sam's phone. ──
  const scard = sp.locator('#library-list .song-lib-card', { hasText: 'Saltwater Shuffle' }).first();
  await scard.waitFor({ state: 'attached', timeout: 20000 });
  assert.equal(await sp.locator('#library-list .song-lib-card').count(), SONGS_AT_REST + 1, 'TRUTH: Sam has the same 45 songs');
  if (RECORD) { await cleanScreen(sp); await sp.waitForTimeout(1500); }   // K: no off-camera tap's mark. The short-videos lane (Dec 29): a scene starting under ~1 s after off-camera work can show its end; 1.5 s off camera
  g = R.seg.start(sam, 'sam');
  // Take of Dec 29 (G: the line's first ring 1.09 s in, after the glide): as on Pat's phone, the list glides first and
  // the line starts on a still list (rule 9), its song ringed at "Here it is".
  console.log('[TUT-ADD Sam list glide px]', await glide(sp, scard, { ms: RECORD ? 700 : 0, margin: 120, maxMs: 900 }));
  await scard.waitFor({ state: 'visible', timeout: 20000 });
  R.say(sam, 'sam');
  await RR.along(sam, 'sam', [[scard, 'Here it is']]);
  await P.settle(sam);
  await R.closing(sam, 'next');
  R.seg.end(g, sam);
  R.allQuotedChecked();
  console.log('[TUT-ADD taps]', JSON.stringify(P.taps()));
  // Dry take (coordinator, Dec 29): OOT_TUT_TRIAL_UNTIL=checks records the whole lesson and runs its checks (F, QUIET-PLAN...), then stops: nothing is cut or installed.
  if (process.env.OOT_TUT_TRIAL_UNTIL === 'checks') { console.log('# TRIAL stopped after the checks: nothing is cut or installed'); return; }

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
  assert.equal(det.practice || '', '', 'the version picked is saved once, as the YouTube link');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient|ERR_ABORTED/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) keepCut(L, { pat: vp, sam: vs }, R);   // the footage and cut plan, kept for a later re-cut (recut-kept.mjs)
  if (RECORD) console.log('[TUT-ADD cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs, R.zooms)));
});
