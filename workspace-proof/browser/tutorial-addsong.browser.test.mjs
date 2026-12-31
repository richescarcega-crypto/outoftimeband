// Browser story TUT-ADD (TUT-RECUT lesson 9, Dec 12): "Add a song with its recording and lyrics", in template 2,
// paced by tutorial-paced.mjs. Made from the first half of the old find-recording lesson (that test stays for now).
// It starts from the lesson band (lesson-band.mjs): Harbor Street Band's five people with photos, its 44 songs and its
// history; Saltwater Shuffle becomes song 45. Pat is also an Admin in The Low Tide Trio.
// Pat: Songs → ⋮ (the menu seen, not listed: HARD RULE 1) → Add new song → Find "saltwater shuffle tidewaters" → three versions with their running
// times → the play buttons ringed (each opens that version on YouTube, outside the band app; not tapped: take-20 review,
// nothing outside the app is filmed) → the official video picked → title, artist, length for setlists and lyrics page fill
// in with their sources, the video's own running time kept apart, the length the studio recording's → the key typed in →
// the found tempo (96 BPM, from Deezer; the Tap button is named for a band that plays it faster or slower, not pressed)
// → Save. Sam: the song is in their Songs. Ends: "Next: Fill in missing song details."
//
// It also proves what it shows: the song is stored with the studio length (not the video's), the band's tempo, the
// lyrics page and the recording, once (SONG-PAGE).
//
// Demo data only: The Tidewaters and their songs are made up, and so is every video, length and lyrics address (the
// lyrics page is on the lyrics site Import or paste songs also finds: genius.com, request 480).
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - YouTube and the band's song helper (its /song: Deezer's length and tempo, Genius's lyrics page, as the live helper
//     answers, ver 3) are answered by the test (context.route) with a made-up recording; nothing leaves the machine;
//     the YouTube search key and the helper's address (window.OOT_LYRICS_URL, which every live build sets) are injected
//     (addInitScript) as a build configures them. MusicBrainz is not asked by the live app once the helper answers: a
//     call to it fails the run (the old route, retake of Dec 30);
//   - SEEDED DATA: the bands' history (the 44 songs, gigs, setlists, pay, chat, contacts) is written straight to the
//     emulator database with admin access (lesson-band.mjs seedHistory); join stamps and colours rewritten (joinOrder);
//   - the invitation links are handed between phones by the test, off camera; Eli, Jo, Dana and Maya join on phones
//     that are closed straight after; the logos, band photos and profile photos are handed to the app's pickers
//     (setInputFiles);
//   - the song list is glided (page code; a person would swipe) to Saltwater Shuffle before it's named on Pat's phone,
//     on camera; Sam's list is scrolled to it off camera (timing review of 709bf905: his scene opened mid-scroll);
//   - the Add new song sheet is held where it is while a box has focus (a style rule, footage and plain run alike): the
//     app's keyboard layout (#song-info-modal:has(input:focus)) moved the sheet 6 px up and back on each focus in a window
//     with no on-screen keyboard (take-20 review); on a phone the keyboard comes up there and the sheet makes room;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the versions are kept hidden (a style, footage only) until all three have their length and picture, then shown in
//     one frame (timing review of 4582ce4d: two frames of blank pictures and no lengths); on a phone they fill in as they come;
//   - the test holds the helper's /song answer until "The app looks the song up online." has been said, so the "Looking it up online" card is seen and ringed while the line names it (on a phone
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
  { id: 'J0LZUAevhoh', yt: 'The Tidewaters - Saltwater Shuffle (Official Video)', channel: 'Tidewaters Official', len: 'PT3M33S', hue: 195, label: 'Saltwater Shuffle' },
  { id: 'aUmAnIhQ9Gb', yt: 'Saltwater Shuffle', channel: 'The Tidewaters - Topic', len: 'PT3M29S', hue: 160, label: 'Saltwater Shuffle' },
  { id: 'Ydz9sWv7WqJ', yt: 'The Tidewaters - Saltwater Shuffle (Live at the Pier)', channel: 'Pier Street Sessions', len: 'PT4M18S', hue: 25, label: 'Live at the Pier' }],
  // Truth review of 4582ce4d: live YouTube always has a next page, so More results shows under the three (not tapped).
  more: [
  { id: 'Kp2Acoustic9', yt: 'Saltwater Shuffle (Acoustic)', channel: 'The Tidewaters - Topic', len: 'PT3M41S', hue: 40, label: 'Acoustic' },
  { id: 'Lm7Remaster2', yt: 'Saltwater Shuffle (2021 Remaster)', channel: 'The Tidewaters - Topic', len: 'PT3M30S', hue: 210, label: 'Remaster' },
  { id: 'Nq4CoverDuo1', yt: 'Saltwater Shuffle - cover', channel: 'Harbor Lights Duo', len: 'PT3M18S', hue: 90, label: 'Cover' }] }];
// Frame review (Dec 23): the "lookup" line rang nothing; the "Looking it up online" card had come and gone. While
// `songHold` is set, the helper's /song answer waits for the test to open it.
let songHold = null;
const gate = () => { let open; const promise = new Promise((r) => { open = r; }); return { promise, open }; };
// Retake of Dec 30 (truth review of 709bf905): the recorder never set the helper, so the film showed the old MusicBrainz
// route. The live app always has the band's helper; its /song answers length and tempo from Deezer and the lyrics page
// from Genius (stand-in as LOOK10 in songlookup.browser.test.mjs, in the helper's own format, ver 3).
const HELPER = 'https://lyrics-helper.example.test', asked = { song: 0, mb: 0 };
async function songHelper(ctx) {
  await ctx.addInitScript((u) => { window.OOT_LYRICS_URL = u; }, HELPER);   // SHORTCUT (named above): as a live build sets it
  await ctx.route(HELPER + '/**', async (route) => {
    const u = new URL(route.request().url()), cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (!/^Bearer \S+/.test(route.request().headers().authorization || '')) return route.fulfill({ status: 401, headers: cors, json: { ok: false, error: 'sign-in' } });
    if (u.pathname !== '/song') return route.fulfill({ headers: cors, json: u.pathname === '/bpm' ? { ok: true, source: 'deezer', ver: 2, found: false, why: 'no-match' } : { ok: true, found: false } });
    asked.song++;
    if (songHold) await songHold.promise;
    const hit = /saltwater shuffle/i.test(u.searchParams.get('title') || '');
    route.fulfill({ headers: cors, json: hit ? { ok: true, source: 'deezer', ver: 3, found: true,
      match: { title: 'Saltwater Shuffle', artist: ART, url: 'https://www.deezer.com/track/900209' }, artist: { state: 'same', value: ART },
      dur: { state: 'found', value: 209 }, bpm: { state: 'found', value: 96 }, lyrics: { state: 'found', url: LYRICS } }
      : { ok: true, source: 'deezer', ver: 3, found: false, why: 'no-match', lyrics: { state: 'none', why: 'no-match' } } });
  });
  // A film that falls back to the old route fails: MusicBrainz is never asked once the helper answers.
  await ctx.route('https://musicbrainz.org/**', (route) => { asked.mb++; route.abort(); });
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
/** One ring round several things at once (the add-song LISTALL trial, Dec 29: five rings in 2 s were too quick to
 *  follow, W). A form field's box takes in its label, as a ring of its own would (RING-FIELD). */
async function ringAll(R, page, locs, s = null) {
  if (!RECORD) return;
  const hs = await Promise.all(locs.map((l) => l.elementHandle()));
  await page.evaluate((els) => {
    const rs = els.map((el) => (window.__ringBox && window.__fieldLabel && window.__fieldLabel(el) ? window.__ringBox(el) : el.getBoundingClientRect()));
    const x = Math.min(...rs.map((r) => r.x)), y = Math.min(...rs.map((r) => r.y));
    const r = Math.max(...rs.map((q) => q.x + q.width)), b = Math.max(...rs.map((q) => q.y + q.height));
    window.__spot({ x, y, width: r - x, height: b - y });
  }, hs);
  R.commit(true); if (s && R.ringAsked) R.ringAsked(s);   // Z RING-LOST: it stays up to its words' end
}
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
    if (here) { await pairs[k][0].evaluate((e) => window.__spot(e.getBoundingClientRect())); R.commit(true); R.ringAsked(s); }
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

// Request 549 (Dec 31): the films show the app as it is live, with Riffley on (the live build's switch; its follow-up
// questions stay off: window.OOT_RIFFLEY_TALK is only set by staging). SHORTCUT (named): nothing in these films asks
// Riffley, so any call to its address is answered 503 here and logged.
const RIFFLEY_URL = 'https://oot-assist-live.lessons.workers.dev';
const RIFFLEY_LIVE = `window.OOT_ASSIST_LIVE = true; window.OOT_ASSIST_URL = ${JSON.stringify(RIFFLEY_URL)};`;
async function riffleyQuiet(ctx) {
  await ctx.route(RIFFLEY_URL + '/**', (r) => { console.log('[RIFFLEY call]', r.request().method(), r.request().url()); return r.fulfill({ status: 503, body: '' }); });
}

test('TUT-ADD Add a song with its recording and lyrics: Pat finds three versions, picks one, the blanks fill with their sources, saves the band\'s tempo; Sam has it', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const pat = await J.phone('TUTADD-pat', [], L.INIT + '\n' + RIFFLEY_LIVE, L.VCTX);
  await riffleyQuiet(pat.ctx);
  pat.t0 = Date.now();
  await fakeYouTube(pat.ctx, YT); await songHelper(pat.ctx);   // SHORTCUT: the lookups answered by the test
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTADD-sam', [], L.INIT + '\n' + RIFFLEY_LIVE, L.VCTX);
  await riffleyQuiet(sam.ctx);
  sam.t0 = Date.now();
  await fakeYouTube(sam.ctx, YT); await songHelper(sam.ctx);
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
  // Truth review of 709bf905: who can add songs is said before the menu (owners, admins and members; a sub can't:
  // library.create in js/oot-band-access.js and the database rules).
  // Trial 8 (QUIET-PLAN 4.24 s from "tab" to "who"): the tap's own hold is the pause; the line follows it at once.
  R.say(pat, 'who');
  L.__noRing = Object.assign(L.__noRing || {}, { who: 'names who may add songs; nothing on screen shows it' });
  await P.settle(pat);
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
  // Request 549 (the bandleader, Dec 31): the Riffley link at the top of the form is named once, where the form opens,
  // and ringed on "Riffley" (rule 5); the song is still typed by hand.
  const riff = p.locator('#song-info-modal button.rl');
  assert.equal(flat(await riff.innerText()), 'Auto-fill form', 'the form has its Riffley link');
  await untilWordAt(R, 'find', ' Riffley', 0.05);
  if (RECORD) await R.spot(pat, riff);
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
  // Timing review of 4582ce4d (0:31.50-31.57): the versions showed for 2 frames with blank pictures and no lengths
  // before they filled in. Footage only (page code, named in the shortcuts): the list is kept hidden until all three
  // have their length and picture, and shown in the same frame.
  if (RECORD) await p.evaluate(() => {
    const st = document.createElement('style'); st.id = '__hideRes'; st.textContent = '#si-find .af-results{visibility:hidden!important}'; document.head.appendChild(st);
    const ready = () => { const rs = document.querySelectorAll('#si-find .af-result'); if (rs.length < 3) return false;
      const lens = [...document.querySelectorAll('#si-find .af-rlen')]; if (lens.length < 3 || !lens.every((x) => /^\d+:\d\d$/.test(x.textContent))) return false;
      return [...document.querySelectorAll('#si-find .af-results img')].every((i) => i.complete && i.naturalWidth > 0); };
    (function f() { if (ready()) { st.remove(); window.__resShownAt = performance.now(); } else requestAnimationFrame(f); })();
  });
  await tapAt(R, p, findBtn, 0.03);   // the mark ~0.1 s before the word's end (take 21: 0.22 s before), the press 0.03 s after
  await p.waitForFunction(() => document.querySelectorAll('#si-find .af-result').length === 3 && Array.from(document.querySelectorAll('#si-find .af-rlen')).every((s) => /^\d+:\d\d$/.test(s.textContent)), null, { timeout: 10000 });
  assert.deepEqual((await p.locator('#si-find .af-result').allInnerTexts()).map(flat), [
    'The Tidewaters - Saltwater Shuffle (Official Video) Tidewaters Official 3:33',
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
  if (RECORD) await p.waitForTimeout(450);   // timing review of 709bf905: a little more air after "outside GigLine."
  R.say(pat, 'pick');
  // Frame review (Dec 23): the "lookup" line rang nothing (the "Looking it up online" card had gone by then). The
  // lookup's answer is held (songHold, named in the shortcuts) and the line starts as soon as the card is up, so
  // the card is ringed while "The app looks the song up online." is said; Found it is ringed as it comes.
  songHold = gate();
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
  const heldAt = Date.now(); songHold.open(); songHold = null;
  await p.waitForSelector('#si-find .lk-panel[data-state="done"]', { timeout: 20000 });
  R.ringOff(pat);   // Z RING-LOST: the card's ring went with the card (the observer above), on purpose
  console.log("[TUT-ADD found it after the hold, ms]", Date.now() - heldAt);
  if (!RECORD) await holdDimProof(p, '#si-find .lk-panel .lk-row[data-f="dur"]', 'Found it', 'TUT-ADD');
  await R.until(1, 0); await P.hold(pat, 300);
  assert.deepEqual(await Promise.all(['#si-title-edit', '#si-artist-edit', '#si-dur', '#si-bpm', '#si-lyrics'].map((s) => p.inputValue(s))), ['Saltwater Shuffle', ART, '3:29', '96', LYRICS]);
  assert.equal(asked.mb, 0, 'TRUTH: the live route (the helper\'s /song), never MusicBrainz');
  assert.ok(asked.song >= 1, 'the helper\'s /song was asked');
  console.log('[TUT-ADD Found it rows]', JSON.stringify(await p.locator('#si-find .lk-panel .lk-row').evaluateAll((rs) => rs.map((r) => [r.getAttribute('data-f'), r.innerText.replace(/\s+/g, ' ').trim()]))));
  console.log('[TUT-ADD Found it runtime]', JSON.stringify(await p.locator('#si-find .lk-runtime').allInnerTexts()));
  assert.equal(flat(await p.innerText('#si-find .lk-panel .fr-h')), 'Found it 🙂');
  // Truth review of 709bf905: the line names the length, tempo and lyrics page, ringed together for the whole line.
  const lkRow = (f) => p.locator(`#si-find .lk-panel .lk-row[data-f="${f}"]`);
  for (const f of ['dur', 'bpm', 'lyrics']) await lkRow(f).waitFor({ state: 'visible', timeout: 15000 });
  R.say(pat, 'details');
  // The add-song LISTALL trial (Dec 29, W): Length, Lyrics, Title and Artist each ringed in turn were up under 0.7 s. The
  // four filled rows are ringed once, together, for the whole line.
  await ringAll(R, p, ['dur', 'bpm', 'lyrics'].map(lkRow), pat);
  await R.until(1, 0); await P.hold(pat, 300);
  R.say(pat, 'sources');
  const srcs = p.locator('#si-find .lk-panel .fr-src');
  // Truth and timing reviews of 4582ce4d: all three sources are ringed, Lyrics' "from Genius" too, a little further from
  // their words (RING-PAD), each up 0.9 s.
  assert.equal(await srcs.count(), 3, 'a source under each of the three details');
  for (let i = 0; i < 3; i++) { await srcs.nth(i).waitFor({ state: 'visible' }); if (RECORD) { await srcs.nth(i).evaluate((e) => e.setAttribute('data-tut-ring-pad', '3,5,3,5')); await R.spot(pat, srcs.nth(i)); await p.waitForTimeout(900); } }
  await R.until(1, 0);   // the ring moves on to the runtime (take 21: no dim lift between); trial 11 (QUIET 3.32 s): no breath
  // Frame review (Dec 23): Length was jumped to from the Found it panel; the form glides there first (footage only).
  // Take-23 review: that scroll still snapped (80–140 px a frame) and the runtime's ring rode over the sheet's header.
  // The ring gives way to a plain dim (held until Length is ringed), and the form glides 0.7 s (tutorial-holddim).
  // Take-20 review (as Found it): the kit's unspot keeps the ring's box, with its hole, 260 ms; it is removed outright.
  if (RECORD) { await holdDim(p, '#si-dur', '#song-info-modal'); await p.evaluate(() => { clearTimeout(window.__spotOff); const sp = document.getElementById('__spot'); if (sp) sp.remove(); }); }
  // Take-24 review: the kit's ring then scrolled the form a further ~254 px in one frame. The glide is slower (≤ ~25 px
  // a frame) and Length is ringed where the glide left it (`here`), with the form's scroll checked unchanged.
  console.log('[TUT-ADD glide to Length px]', await glide(p, p.locator('#si-dur'), { margin: 64, ms: RECORD ? 1300 : 100, maxMs: 1400 }));
  const lenBoxTop = () => p.locator('#si-dur').evaluate((el) => Math.round(el.getBoundingClientRect().top));
  const lenBoxAt = await lenBoxTop();
  R.say(pat, 'length');
  assert.equal(await p.inputValue('#si-dur'), '3:29', 'the Length box says 3:29, as said');
  // Timing review of 4582ce4d (0:51.7): the "Length" label goes in the ring with its box.
  const lenLabel = p.locator('#song-info-modal .si-flabel', { hasText: /^Length$/ }).first();
  assert.equal(await lenLabel.count(), 1, 'the Length box has its label');
  if (RECORD) { await ringAll(R, p, [lenLabel, p.locator('#si-dur')], pat); await R.until(1, 0); await p.waitForTimeout(300); }
  else await walk(R, pat, 'length', [[p.locator('#si-dur'), 'The app']], { here: true });
  assert.ok(Math.abs(await lenBoxTop() - lenBoxAt) <= 2, 'the form does not move when Length is ringed');
  // Lead, Dec 13 (as request 110): a detail that isn't found leaves its box empty. The Key box is empty here
  // (no key is looked up); the BPM lines after it show an empty box being filled.
  const key = p.locator('#song-info-modal #si-key');
  assert.equal(await key.inputValue(), '', 'the Key box is empty');
  // Trials on the mid-screen windows (Dec 29, M JUMP 166 px and 142 px at "tap the Key box"): the song form keeps
  // focused fields 190 px clear of its bottom (scroll-padding, for a phone's keyboard), so the page jumped as the Key
  // box took focus. The form glides first, with no ring up (M: a page never scrolls under a ring), until the Key box is
  // clear of that padding; the Key box is then ringed as the next line starts.
  // Trial 3: the ring's bridge kept Length lit as the glide began (M, A); it is taken down at once, and the glide
  // runs 750 ms (a 450 ms glide moved 39 px in its fastest frame).
  if (RECORD) { await p.evaluate(() => window.__spot && window.__spot(null, true)); await p.waitForTimeout(300); }
  console.log('[TUT-ADD glide to the Key box px]', await glideSpan(p, key, key, { ms: RECORD ? 750 : 0, margin: 215 }));
  if (RECORD) await p.waitForTimeout(250);
  R.say(pat, 'miss');
  // Take-21 review: the Key box's ring blinked off and on between this line and the next; it now stays up.
  // Take-23 review: the ring stayed on Length (3:29) through "its box stays empty"; it moves to the empty Key box there.
  await walk(R, pat, 'miss', [[key, 'The app']], { tail: 200 });   // ringed from the line's start, after the glide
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
  // Y LATE-TAP (fill-details review, Dec 29) measures a line that tells a tap and has no timed tap against its last
  // word; this tap is named mid-line ("tap the Key box"), so it is logged as the line's own tap, freed from the line's
  // end, and checked here against its own words as TAP-OWN does (fails from 0.5 s off, warns from 0.3 s).
  if (RECORD) {
    const t = R.at(pat), c = R.cues.find((x) => x.id === 'typein'), i = L.LINE.typein.text.indexOf(' and type');
    const d = t - (c.t + L.wordEnd('typein', i));
    (L.__tapRaw = L.__tapRaw || []).push({ who: 'pat', t, line: 'typein', free: true });
    console.log(`# TAP-OWN-KEY add-song typein: the press is ${d >= 0 ? '+' : ''}${d.toFixed(2)} s from "Key box"`);
    assert.ok(Math.abs(d) <= 0.5, `TAP-OWN typein: the Key box is pressed ${d.toFixed(2)} s from "Key box" (at most 0.5 s)`);
  }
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
  // Truth review of 709bf905: the app fills the tempo in from the recording (Deezer); the Tap button is shown for a band
  // that plays it at another speed (not tapped: the found tempo stays).
  const tt = p.locator('#si-tap-tempo'), bpm = '96';
  assert.equal(await p.inputValue('#si-bpm'), bpm, 'TRUTH: "96 beats per minute", as the box says');
  R.say(pat, 'tempo');
  await walk(R, pat, 'tempo', [[p.locator('#si-bpm'), 'The app found']], { tail: 150 });
  R.say(pat, 'tapping');
  await R.sameLabel(pat, tt, 'Tap');
  // Trial 8 (A: a ring round the Tap button alone crossed the "96" beside it): the BPM field, Tap and all, stays ringed
  // from the tempo line through this one.
  // Timing review of 4582ce4d (1:11.2) asked for the ring to tighten to the Tap button as it's named. Trials 11-13: any
  // ring round Tap alone crosses the BPM box's words (A): the box's text area runs under Tap (its padding-right is 12 px;
  // the stylesheet's 66 px rule doesn't take), so the BPM box, Tap inside it, stays ringed for the line (as 4582ce4d).
  console.log('[TUT-ADD BPM words vs Tap]', JSON.stringify(await p.evaluate(() => { const i = document.getElementById('si-bpm'), t = document.getElementById('si-tap-tempo'), cs = getComputedStyle(i), b = i.getBoundingClientRect(), tb = t.getBoundingClientRect();
    return { input: [b.left, b.right].map(Math.round), wordsRight: Math.round(b.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth)), padR: cs.paddingRight, tap: [tb.left, tb.right].map(Math.round) }; })));
  await walk(R, pat, 'tapping', [[p.locator('#si-bpm'), 'If your band']], { tail: 300 });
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
  // The add-song LISTALL trial (Dec 29, W): five rings in 2 s (0.29-0.46 s each) were too quick to follow. Title to
  // Length are ringed once, together, for the whole line; the BPM ring before it moves straight to this one.
  if (RECORD) { await ringAll(R, p, saveRows, pat); await R.until(1, 0); await p.waitForTimeout(200); }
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
  // Timing review of 4582ce4d (1:22.0) asked for the note's ring outside its own outline. Trial 11: drawn outside, it cuts
  // across the Songs cards under the note (A: "Get Lucky"'s picture and the next card's), so it stays just inside the
  // outline (`within`) until that's decided.
  try { await saveToast(R, P2, pat, h, '#si-save-btn', 'Save', 'added', /^Saltwater Shuffle added · 3:29$/, () => !document.querySelector('#song-info-modal.on'), null, undefined, { settled: true, within: true }); await mark('ok'); }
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
  // Trial 5 on the published app files (K FLASH-FRAME at 92.5 s): 1435 px in 0.9 s moved ~70 px a frame and one frame
  // read as a blink. It glides over 1.5 s.
  console.log('[TUT-ADD Pat list glide px]', await glide(p, card, { ms: RECORD ? 700 : 0, margin: 120, maxMs: 1500 }));
  await card.waitFor({ state: 'visible', timeout: 10000 });
  assert.match(flat(await card.innerText()), /Saltwater Shuffle/);
  R.say(pat, 'result');
  await RR.along(pat, 'result', [[card, "It's in Songs"]], 400, true);   // ringed for the whole line (rule 5), once the glide has stopped
  if (RECORD) console.log('[TUT-ADD result ring]', JSON.stringify(await p.evaluate(() => { const s = document.getElementById('__spot'); const k = s && s.getBoundingClientRect(); return { on: !!s, css: s && s.style.cssText.slice(0, 200), rect: k && [k.x, k.y, k.width, k.height].map(Math.round), ask: window.__ringAsk, r: window.__ringR }; })));
  await R.until(1, 0); if (RECORD) await p.waitForTimeout(1000);
  R.seg.end(g, pat);

  // ── Sam's phone. ──
  const scard = sp.locator('#library-list .song-lib-card', { hasText: 'Saltwater Shuffle' }).first();
  await scard.waitFor({ state: 'attached', timeout: 20000 });
  assert.equal(await sp.locator('#library-list .song-lib-card').count(), SONGS_AT_REST + 1, 'TRUTH: Sam has the same 45 songs');
  // Timing review of 709bf905: Sam's scene opened mid-glide (up to ~250 film px a frame). His list is scrolled to the song
  // off camera; the scene opens on a still list with it in view, and the ring, dim and voice come after a moment.
  // Trial 8: Sam's recording ran 11 s behind (frames came only when the kit forced a paint): the off-camera scroll and
  // his ring were painted seconds late, the scroll on camera and the ring after the scene. His window is brought to the
  // front first (footage only), and the list is scrolled at once, without waiting on animation frames.
  if (RECORD) await sp.bringToFront();
  console.log('[TUT-ADD Sam list scroll px, off camera]', await scard.evaluate((el) => { let sc = el.parentElement;
    for (; sc && sc !== document.body; sc = sc.parentElement) { const o = getComputedStyle(sc).overflowY; if ((o === 'auto' || o === 'scroll') && sc.scrollHeight > sc.clientHeight + 1) break; }
    if (!sc || sc === document.body) sc = document.scrollingElement;
    const r = el.getBoundingClientRect(), y0 = sc.scrollTop; sc.scrollTop += r.top + r.height / 2 - innerHeight * 0.55; return Math.round(sc.scrollTop - y0); }));
  assert.ok(await shown(scard), 'Saltwater Shuffle is in view on Sam\'s phone before his scene opens');
  if (RECORD) { await cleanScreen(sp); await sp.waitForTimeout(1500); }   // K: no off-camera tap's mark. The short-videos lane (Dec 29): a scene starting under ~1 s after off-camera work can show its end; 1.5 s off camera
  g = R.seg.start(sam, 'sam');
  // A moment on the still list (VIDEO-DRIFT: 1.2 s after the scene's marker), then the song is ringed and the line starts.
  await P.hold(sam, 1200);
  if (RECORD) await R.spot(sam, scard);
  // Take of Dec 29 (G: the line's first ring 1.09 s in, after the glide): as on Pat's phone, the list glides first and
  // the line starts on a still list (rule 9), its song ringed at "Here it is".
  await scard.waitFor({ state: 'visible', timeout: 20000 });
  R.say(sam, 'sam');
  await RR.along(sam, 'sam', [[scard, 'Everyone']], 400, true);   // ringed from the line's start, as the scene opened on it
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
  assert.deepEqual([row.artist, row.dur, row.bpm, det.lyrics, det.ytLen, det.yt], [ART, '3:29', Number(bpm), LYRICS, '3:33', 'https://www.youtube.com/watch?v=J0LZUAevhoh']);
  assert.equal(asked.mb, 0, 'TRUTH: MusicBrainz was never asked (the live route)');
  assert.equal(det.practice || '', '', 'the version picked is saved once, as the YouTube link');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient|ERR_ABORTED/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) keepCut(L, { pat: vp, sam: vs }, R);   // the footage and cut plan, kept for a later re-cut (recut-kept.mjs)
  if (RECORD) console.log('[TUT-ADD cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs, R.zooms)));
});
