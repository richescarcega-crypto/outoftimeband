// Shared by the lesson recorders (TUT2–TUT8): one way to drive a lesson at the pace of its narration, outline each
// control as it is named, check every quoted label against the screen, and cut the clip.
//
// Two formats. The lessons recorded before Dec 9 use the first (lesson(slug)): a 412×770 phone recorded at 2×, captions
// burned into a band under the phone, cards between scenes. Every re-recording uses TEMPLATE 2 (lesson(slug, { v2: true }),
// the instructional designer's spec, tutorial-review eval3 §7):
//   - 824×1780 at 30 fps, H.264, +faststart; the frame is the phone screen (412×850 at 2×) under an 80 px bar that holds
//     the whose-phone badge ("BANDLEADER · Pat's phone" in gold, "BANDMATE · Sam's phone" in blue, "SUB · Rosa's phone" in purple: the narration's own words, Dec 13; "ADMIN"/"MEMBER 1" were jargon and ADMIN contradicted Pat's Owner pill), so the badge never covers the app;
//   - no captions in the picture: the .vtt is written (cues of at most 2 lines × 42 characters, 1.5–6 s each) and the
//     Help player shows it; no cards: a tip is a line said over the live screen;
//   - every tap: the ring stays on the target at least 1.8 s (longer while the line is still naming it) before the tap,
//     and the screen it opens holds at least 2 s before the next step (tutorial-action.mjs); the recorder prints and
//     asserts the shortest of each (TIMING);
//   - one highlight: a 3 px gold ring around the target (never on it) with the rest of the screen dimmed 30 %, then a tap
//     ripple; a target under 32 px is zoomed 1.6× (2× under 20 px) in the cut; toasts are cleared before each tap;
//   - the phones' clock reads Thursday, Dec 10, 6:20 PM (Chicago) and runs from there;
//   - the cast is Harbor Street Band: Pat Rivera (bandleader), Sam Okafor (musician), Ed Brooks, Jo Marsh and Dana Reyes
//     (harborStreet() makes the band and its four musicians off camera, through the app's own sign-up and invitations);
//   - the script is checked before anything is recorded: at most 15 words a line, none of the banned words (rev,
//     MusicBrainz, sync, console, "copy from the original app"), every quoted label tapped and on screen (sameLabel).
//
// OOT_RECORD_TUTORIAL=1 records; OOT_TUTORIAL_NARRATION_ROOT=<dir> holds each lesson's narration (<dir>/<slug>/, made by
// tools/tutorials/narrate.py). The finished clip goes to docs/.../samples/tutorials/<slug>/ and, with narration, to
// tutorials/ (with its poster). OOT_TUTORIAL_OUT=<dir> sends a template-2 cut to <dir>/<slug>/ instead and leaves
// tutorials/ alone (a trial recording). Without narration a template-2 cut is silent, paced at reading speed.
//
// Shortcuts the recorders take (named, per CLAUDE.md): the emulator test build stands in for staging and the phones are
// emulated; setup that isn't the lesson happens off camera through the app's own screens; links are handed from one
// phone to the other by the test; the band's logo and Home photo are handed to the app's own pickers off camera
// (setInputFiles, and the logo's size slider set directly: bandArt); YouTube is answered by the test with fictional recordings (page.route) and its search
// key injected as a deploy configures it; footage only (never in the plain run): tap rings, the gold ring and dim drawn
// with page.evaluate, toasts hidden before a tap (template 2) or when one lies over what a line points at, zoom and name badges added in the cut, and a stand-in navigator.share
// so the Share button a Galaxy shows appears. Template 2 also sets the phones' clock with an init script (both runs).
// Seeding: template 2's phones (L.INIT) start with Home's "New here?" banner already dismissed (localStorage
// oot_newhere_off, as its ✕ leaves it), so it never covers a lesson; a lesson that shows the banner opts out with L.INIT_NEWHERE.
import { flashProblems, lateAnswers, markerProblems, phoneAnswered, withNext } from './tutorial-flash.mjs';
import { ringFilm } from './tutorial-ringfilm.mjs';
import { readTapped, saidReport } from './tutorial-saidlabel.mjs';
import { readScene, fontProblems, fitChanges } from './appfonts.mjs';
import { measureTaps, tapShifts, lateTapProblems, untimedTaps, LATE_TAP, WARN_TAP } from './tutorial-align.mjs';
import { READ_LABELS, isAppLabel } from './tutorial-labels.mjs';
import { brandStamp, photoStamp } from './tutorial-logo.mjs';   // TS-LOGO, TS-PHOTO: the logo pack and band photos this take was filmed with
import { performLessonTap, pointerStyle, tapRipple, HOLD_MS } from './tutorial-action.mjs';
import { QA_PAGE, pageClock, qaCollector, qaProblems, ringLostProblems, unarmedSaveProblems, resultRingProblems, ringBriefWarnings, ringLateProblems, noRingProblems, menuSeenProblems, markProblems, ownTapProblems, ownTapWarnings, tapProblems, endHoldProblem, intoView, imagesReady } from './tutorial-qa.mjs';
import { glide } from './tutorial-holddim.mjs';
export { imagesReady };
// OOT_TUTORIAL_LISTALL=1 (a check sweep's trial takes only, Dec 28): the take checks print every fault and fail at the
// end, instead of stopping at the first, so one trial lists them all. Normal takes stop at the first, as before.
const LISTALL = process.env.OOT_TUTORIAL_LISTALL === '1';
const listed = [];
function takeCheck(got, msg) {
  if (!LISTALL) { assert.deepEqual(got, [], msg); return; }
  for (const x of got) { console.log('# LISTALL ' + (typeof x === 'string' ? x : JSON.stringify(x))); listed.push(x); }
}
export function listedFaults() { return listed.slice(); }
import fs from 'node:fs';
import os from 'node:os';
import crypto from 'node:crypto';
import path from 'node:path';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { softFrames, withoutSoft } from './tutorial-soft.mjs';
import { REPO_ROOT } from './test-app-server.mjs';
import { makePoster } from '../../tools/tutorials/posters.mjs';
import { waitForToast } from './app-page.mjs';
import { mediaLogo, mediaPick, mediaFill } from './journeys.mjs';
/** Seeding shortcut (named in the header): Home's "New here?" banner starts dismissed, as its ✕ leaves it. */
const NEWHERE_OFF = "try { localStorage.setItem('oot_newhere_off', '1'); } catch (e) {}";

export const RECORD = process.env.OOT_RECORD_TUTORIAL === '1';
export const W = 824, H = 1540, BAND_H = 250;
export const CTX = { appFonts: true, viewport: { width: 412, height: 770 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
export const flat = (s) => String(s).replace(/\s+/g, ' ').trim();
const SAMPLES = path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'tutorials');

/** A lesson's script, narration timings and video folder. */
export function lesson(slug, opts = {}) {
  const v2 = !!opts.v2;
  const OUT = v2 && process.env.OOT_TUTORIAL_OUT ? path.join(process.env.OOT_TUTORIAL_OUT, slug) : path.join(SAMPLES, slug);
  const SCRIPT = JSON.parse(fs.readFileSync(path.join(SAMPLES, slug, 'script.json'), 'utf8'));
  if (v2) checkScript(SCRIPT, slug);
  const root = process.env.OOT_TUTORIAL_NARRATION_ROOT || '';
  const NARR = root ? path.join(root, slug) : '';
  const DURS = NARR && fs.existsSync(path.join(NARR, 'durations.json')) ? JSON.parse(fs.readFileSync(path.join(NARR, 'durations.json'), 'utf8')) : {};
  const VOICES = Object.keys(DURS);
  const LINE = Object.fromEntries(SCRIPT.lines.map((l) => [l.id, l]));
  // How long a line holds the screen: its narration, or reading speed (2.6 words a second) without narration.
  const dur = (id) => Math.max(0, ...VOICES.map(v => DURS[v][id] || 0)) || LINE[id].text.split(/\s+/).length / 2.6;
  // Lesson review (Dec 23): where a line's words really end. A clip carries 0.2–1.5 s of quiet after its last word, so a
  // tap timed from the clip's length landed after the voice. Measured once per clip (ffmpeg silencedetect).
  const SPOKEN = {};
  const spoken = (id) => {
    if (id in SPOKEN) return SPOKEN[id];
    let end = dur(id);
    for (const v of VOICES) {
      const f = path.join(NARR, v, id + '.wav');
      if (!fs.existsSync(f)) continue;
      const r = spawnSync('ffmpeg', ['-hide_banner', '-i', f, '-af', 'silencedetect=n=-40dB:d=0.15', '-f', 'null', '-'], { encoding: 'utf8' });
      // Only the quiet that runs to the clip's end counts (review r9: a pause mid-sentence was taken for the end).
      const err = String(r.stderr || ''), starts = [...err.matchAll(/silence_start: ([0-9.]+)/g)].map((x) => +x[1]);
      const ends = [...err.matchAll(/silence_end: ([0-9.]+)/g)].map((x) => +x[1]);
      const k = starts.length - 1, total = dur(id);
      const last = k >= 0 && starts[k] > 0.3 && (ends.length <= k || ends[k] >= total - 0.05) ? starts[k] : null;
      if (last != null && last < end) end = last;
    }
    return (SPOKEN[id] = end);
  };
  const VID = fs.mkdtempSync(path.join(os.tmpdir(), 'oot-tut-' + slug + '-'));
  const base = v2 ? CTX2 : CTX;
  const VCTX = RECORD ? Object.assign({}, base, { recordVideo: { dir: VID, size: v2 ? CTX2.viewport : { width: W / 2, height: H / 2 } } }) : base;
  // Template 2: the fixed clock in every run; the footage helpers only when recording.
  const INIT_NEWHERE = v2 ? clockScript(CLOCK) + (RECORD ? '\n' + FOOTAGE2 : '') : (RECORD ? FOOTAGE : null);
  const INIT = v2 ? INIT_NEWHERE + '\n' + NEWHERE_OFF : INIT_NEWHERE;
  // Lesson review r11 (Dec 23): the pauses inside a line (between phrases), measured from its clip, so a ring can move
  // on at the pause after the words that name it instead of at a guessed fraction of the line. [[start, end], …] in s.
  const PAUSES = {};
  const pauses = (id) => {
    if (id in PAUSES) return PAUSES[id];
    let out = [];
    for (const v of VOICES) {
      const f = path.join(NARR, v, id + '.wav');
      if (!fs.existsSync(f)) continue;
      const err = String(spawnSync('ffmpeg', ['-hide_banner', '-i', f, '-af', 'silencedetect=n=-40dB:d=0.12', '-f', 'null', '-'], { encoding: 'utf8' }).stderr || '');
      const st = [...err.matchAll(/silence_start: ([0-9.]+)/g)].map((x) => +x[1]), en = [...err.matchAll(/silence_end: ([0-9.]+)/g)].map((x) => +x[1]);
      out = st.map((a, i) => [a, en[i]]).filter(([a, b]) => a > 0.2 && b != null && b < spoken(id) - 0.05);
      break;
    }
    return (PAUSES[id] = out);
  };
  // Lesson reviews (Dec 23): where each word of a line ends in its clip (tools/tutorials/wordtimes.py), when measured.
  const WORDS = {};
  for (const v of VOICES) { const f = path.join(NARR, v, 'words.json'); if (fs.existsSync(f)) Object.assign(WORDS, JSON.parse(fs.readFileSync(f, 'utf8'))); }
  /** Seconds into line `id` at which the word ending at or after character `i` is finished being said, or null. */
  // Pay-me take-5 review (Dec 23): measured word ends stop before punctuation ("Venmo," ends at the "o"), so a point
  // just after a comma or full stop ran one word late; trailing spaces and punctuation are stepped back over first.
  const wordEnd = (id, i) => {
    const w = WORDS[id]; if (!w) return null;
    const t = (LINE[id] || {}).text || '';
    while (i > 0 && /[\s.,;:!?—–"')]/.test(t[i - 1] || '')) i--;
    const e = w.find(([c]) => c >= i); return e ? e[1] : null;
  };
  /** When the word starting at character i begins: the end of the word before it (0 for the first word). */
  const wordStart = (id, i) => { const w = WORDS[id]; if (!w) return null; const e = w.filter(([c]) => c < i).pop(); return e ? e[1] : 0; };
  return { slug, v2, OUT, SCRIPT, NARR, VOICES, LINE, dur, spoken, pauses, wordEnd, wordStart, VID, VCTX, INIT, INIT_NEWHERE };
}

export const FOOTAGE = `${tapRipple('rgba(255,255,255,.35)', '3px solid rgba(255,215,94,.95)')}
if (!navigator.share) navigator.share = function () { return Promise.resolve(); };
document.addEventListener('DOMContentLoaded', function () {
  var st = document.createElement('style');
  st.textContent = '@keyframes __tick{from{transform:translateX(0)}to{transform:translateX(-2px)}}@keyframes __pulse{0%,100%{box-shadow:0 0 0 3px rgba(255,215,94,.95),0 0 0 9px rgba(255,215,94,.25)}50%{box-shadow:0 0 0 3px rgba(255,215,94,.95),0 0 0 15px rgba(255,215,94,.08)}}';
  st.textContent += ${JSON.stringify(pointerStyle)};
  document.head.appendChild(st);
  var k = document.createElement('div'); k.style.cssText = 'position:fixed;right:0;bottom:0;width:2px;height:2px;opacity:.02;z-index:2147483647;pointer-events:none;animation:__tick 1s steps(10) infinite'; document.body.appendChild(k);
});
window.__spot = function (r) {
  var s = document.getElementById('__spot');
  if (!r) { if (s) s.remove(); return; }
  if (!s) { s = document.createElement('div'); s.id = '__spot'; (document.body || document.documentElement).appendChild(s); }
  s.toggleAttribute('data-below', r.y < 23);
  s.style.cssText = 'position:fixed;z-index:2147483646;pointer-events:none;border-radius:12px;animation:__pulse 1s ease-in-out infinite;left:' + (r.x - 5) + 'px;top:' + (r.y - 5) + 'px;width:' + (r.width + 10) + 'px;height:' + (r.height + 10) + 'px';
};`;

const thumb = (title, hue) => `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},70%,28%)"/><stop offset="1" stop-color="hsl(${hue + 40},70%,14%)"/></linearGradient></defs><rect width="320" height="180" fill="url(#g)"/><circle cx="160" cy="80" r="34" fill="none" stroke="#ffd75e" stroke-width="4"/><path d="M150 64 L176 80 L150 96 Z" fill="#ffd75e"/><text x="160" y="150" font-family="sans-serif" font-size="18" fill="#fff" text-anchor="middle">${title}</text></svg>`;
/** YouTube answered by the test: `catalogue` maps a search (regex source) to recordings {id, yt, channel, len, hue}; any
 *  other search gets one fictional live recording with a length of its own. */
export async function fakeYouTube(ctx, catalogue = []) {
  const vids = {};
  for (const c of catalogue) for (const v of c.list.concat(c.more || [])) vids[v.id] = v;
  await ctx.addInitScript(() => { window.OOT_YT_SEARCH_KEY = 'test-key'; });
  const other = (q) => { let h = 7; for (const ch of q) h = (h * 31 + ch.charCodeAt(0)) % 1e9; const id = ('Fx' + h.toString(36) + 'xxxxxxxxx').slice(0, 11); vids[id] = { id, yt: q + ' (Live)', channel: 'Live Sessions', len: `PT${3 + (h % 2)}M${String(5 + (h % 50)).padStart(2, '0')}S`, hue: h % 360 }; return [vids[id]]; };
  await ctx.route('https://www.googleapis.com/youtube/v3/search**', (route) => {
    const q = new URL(route.request().url()).searchParams.get('q') || '';
    const hit = catalogue.find((c) => new RegExp(c.match, 'i').test(q));
    // A catalogue entry with `more` has a second page (More results): YouTube's pageToken / nextPageToken.
    const page2 = !!new URL(route.request().url()).searchParams.get('pageToken');
    const list = hit ? (page2 ? hit.more || [] : hit.list) : other(q);
    route.fulfill({ json: { kind: 'youtube#searchListResponse', ...(hit && hit.more && !page2 ? { nextPageToken: 'p2' } : {}), items: list.map((v) => ({ id: { kind: 'youtube#video', videoId: v.id }, snippet: { title: v.yt, channelTitle: v.channel, thumbnails: { medium: { url: `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg` } } } })) } });
  });
  await ctx.route('https://www.googleapis.com/youtube/v3/videos**', (route) => { const ids = (new URL(route.request().url()).searchParams.get('id') || '').split(','); route.fulfill({ json: { items: ids.filter((i) => vids[i]).map((i) => ({ id: i, contentDetails: { duration: vids[i].len } })) } }); });
  await ctx.route('https://www.youtube.com/oembed**', (route) => { const m = /v=([A-Za-z0-9_-]{11})/.exec(new URL(route.request().url()).searchParams.get('url') || ''); const v = m && vids[m[1]]; return v ? route.fulfill({ json: { title: v.yt, author_name: v.channel, thumbnail_url: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`, type: 'video' } }) : route.fulfill({ status: 404, body: 'Not Found' }); });
  await ctx.route('https://i.ytimg.com/**', (route) => { const m = /vi\/([^/]+)\//.exec(route.request().url()); const v = m && vids[m[1]]; return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: thumb(v ? (v.label || v.yt.slice(0, 26)) : 'Live', v ? (v.hue || 210) : 210) }); });
}

/** The narration-paced driver for one lesson: say a line, outline and tap what it names, let the result sit. */
/** Recording only (footage, page.evaluate): remove the tap ripple once the screen it was tapped on is gone, so it
 *  never sits over a sheet that opened, or a screen that closed, under it (bandleader's review of book-gig, Dec 14). */
export async function clearTapRing(page) {
  if (!RECORD) return;
  await page.evaluate(() => document.querySelectorAll('.__tapring, .__ripple').forEach((d) => d.remove()));
}
/** Before a scene, off camera: no tap's mark, and the screen drawn afresh. Musicians timing review (Dec 29, 1:21.8): the
 *  mark of a tap made 7 s earlier had gone from the page, but the recording never got the frame without it, and showed it
 *  until the next change. Wait 0.6 s or more after this before R.seg.start. */
export async function cleanScreen(page) {
  if (!RECORD) return;
  await clearTapRing(page);
  await page.evaluate(() => new Promise((ok) => {
    const d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;z-index:2147483646;pointer-events:none;background:#000;opacity:.004'; document.body.appendChild(d);
    let n = 0; const f = () => { d.style.opacity = n % 2 ? '.004' : '.008'; if (++n < 12) requestAnimationFrame(f); else { d.remove(); ok(); } }; requestAnimationFrame(f);
  }));
}
/** Rich, Dec 13: a toast is never hidden by the kit; a tap waits for the app's toast to fade on its own. */
/** NOTE-CLEAR: a target (its ring included) clear of the app's note, above it or below. */
export const NOTE_GAP = 24;
export const clearOfNote = (b, n) => !!b && !!n && (b.y >= n.y + n.height + NOTE_GAP || b.y + b.height + NOTE_GAP <= n.y);
export async function toastsGone(page) {
  if (!RECORD) return;
  await page.waitForFunction(() => { const t = document.getElementById('app-toast'); const c = t && getComputedStyle(t); return !t || c.display === 'none' || c.visibility === 'hidden' || c.opacity === '0' || !t.isConnected; }, null, { timeout: 12000 }).catch(() => {});
}
/** Request 480 (Dec 27 review S5): closing a screen opened from a menu puts that menu back (CLOSE-BACK-ALL, js/oot-back.js
 *  marks it data-oot-returned). A lesson that says "Tap the X to close this screen" then closes the menu on its own line,
 *  so it never ends on an open menu. Returns the menu and its X, or throws when none came back. */
export async function returnedMenu(page, timeout = 6000) {
  const m = page.locator('[data-oot-returned]').last();
  await m.waitFor({ state: 'visible', timeout });
  return { menu: m, x: m.locator('.songs-sheet-x, .oot-close, [aria-label^="Close"]').first(),
    // Take 1 (change-role): the returned menu's node went, but a menu stayed drawn for ~6 s. Gone means no menu sheet
    // is drawn at all, checked for 0.5 s; it fails the take otherwise.
    gone: async () => {
      await m.waitFor({ state: 'detached', timeout: 10000 });
      const drawn = () => page.evaluate(() => [...document.querySelectorAll('.oot-action-backdrop, [data-oot-returned]')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && Number(getComputedStyle(e).opacity) > 0.05).map((e) => e.id || e.className).join(' | '));
      await page.waitForFunction(() => ![...document.querySelectorAll('.oot-action-backdrop, [data-oot-returned]')].some((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && Number(getComputedStyle(e).opacity) > 0.05), null, { timeout: 8000 }).catch(async () => { throw new Error('a menu is still drawn after its X: ' + await drawn()); });
      await page.waitForTimeout(500);
      const left = await drawn(); if (left) throw new Error('a menu came back after its X: ' + left);
    } };
}
/** Request 480 (Dec 27 review S9, the trims): the next tap's loading frames (a blank editor, a half-drawn Home after a
 *  band switch) are cut. Just after the tap the phone's segment ends; `ready` is awaited off camera; then a new segment
 *  starts on the finished screen (after the kit's end marker has gone). `holder.g` is the segment, replaced in place.
 *  Footage only: a plain run just waits for `ready`. */
export function trimNextTap(R, s, holder, ready) {
  // A plain run never calls a tap's afterNextTap; it still waits for `ready` after the tap (so its wait is tested).
  if (!RECORD) { R.plainNextTap(ready); return; }
  R.afterNextTap(async () => {
    if (!RECORD) { await ready(); return; }
    // Timing review of the test takes (Dec 27): the segment ends at the press itself (its mark is already seen ~0.12 s
    // before), not 0.12 s after, so no frame of the old screen follows the tap.
    R.seg.end(holder.g, s);
    const down = await pageClock(s.page, 'window.__qaDownAt || null');
    if (down) holder.g.e = Math.min(holder.g.e, (down - s.t0) / 1000 - 0.02);
    const endAt = Date.now();
    await ready();
    // The end marker shows 0.3–0.7 s after the end, and a segment starts 0.5 s before seg.start: 1.25 s keeps it out.
    // A segment keeps 0.5 s from before its seg.start: 0.6 s at least after `ready`, or the cut screen shows again
    // (book-gig review, Dec 27: a stale frame after a save).
    const left = Math.max(900, 1250 - (Date.now() - endAt));   // 0.9 s: the clocks agree to about 0.2 s
    await s.page.waitForTimeout(left);
    // MARKER-ON-FILM (remove-member review, Dec 28: the magenta marker showed for 2 frames after Remove). A busy page
    // paints and removes the marker late, so a fixed wait isn't enough: the footage starts again only 0.65 s after the
    // marker is known to be gone (a segment keeps the 0.5 s before its start).
    const mark = holder.g.endMark;
    if (mark) { for (let k = 0; k < 100 && mark.off == null; k++) await s.page.waitForTimeout(50);
      if (mark.off != null) await s.page.waitForTimeout(Math.max(0, 650 - (Date.now() - s.t0 - mark.off * 1000))); }
    holder.g = R.seg.start(s, holder.g.who);
    await s.page.waitForTimeout(300);
  });
}
/** QUIET-PLAN (Dec 29, report only: no timing, picture or check changes): the quiet between one line's last word and the
 *  next line's start, from the times the recorder laid the lines to and their measured word ends, so a take that would
 *  fail TS-QUIET-AUDIO (3.5 s of sound under -40 dB, measured on the filed video) shows it before it is filed. Flags
 *  anything over QUIET_WARN (0.3 s of margin). QUIET_LEAD: the quiet at the start of a clip before its first sound
 *  (take 5 of pay-me: 0.04 s). Plain runs don't wait for the voice, so they have no times to measure. */
export const QUIET_WARN = 3.2, QUIET_LEAD = 0.05;
/** The cut's own laying of lines onto film time: segments in order, each line at its segment's offset. */
export function layCues(segs, cues) {
  let off = 0; const timed = [];
  for (const g of segs) {
    for (const c of cues) if (c.t != null && c.who === g.who && c.t >= g.s && c.t < g.e) timed.push({ id: c.id, at: off + (c.t - g.s) });
    off += g.e - g.s;
  }
  return { timed: timed.sort((a, b) => a.at - b.at), end: off };
}
/** Every gap between a line's last word and the next line's first sound, and from the last line to the end. */
export function quietGaps(timed, spoken, end, limit = QUIET_WARN) {
  const gaps = timed.map((c, i) => { const from = c.at + spoken(c.id), next = timed[i + 1];
    const to = next ? next.at + QUIET_LEAD : end; return { after: c.id, before: next ? next.id : '(end)', from, to, len: to - from }; });
  return { gaps, over: gaps.filter((g) => g.len > limit) };
}
export function quietReport(slug, timed, spoken, end, how) {
  const { gaps, over } = quietGaps(timed, spoken, end);
  const worst = gaps.reduce((m, g) => (g.len > m.len ? g : m), { len: 0 });
  console.log(`# QUIET-PLAN ${slug} (${how}): longest quiet ${worst.len.toFixed(2)} s${worst.after ? ` after "${worst.after}"` : ''}; over ${QUIET_WARN} s: ` +
    (over.length ? over.map((g) => `${g.len.toFixed(2)} s at ${g.from.toFixed(1)}–${g.to.toFixed(1)} (${g.after} → ${g.before})`).join(', ') : 'none'));
  return over;
}
/** TAKE-QA S (book-gig review, Dec 27: after Add gig, the Calendar showed a frame without the gig just saved): the next
 *  tap is a save, cut to its updated screen. `fresh` is a page function (source text, or a function with no closure)
 *  that is true once the screen shows the change, called with `arg`. The page logs any stale time after the tap (the
 *  check), and the footage is trimmed until `fresh` holds (trimNextTap). A plain run just waits for it. */
export function saveCut(R, s, holder, fresh, arg = null, then = null) {
  const src = typeof fresh === 'function' ? fresh.toString() : fresh, expr = `(${src})(${JSON.stringify(arg)})`;
  R.saveArmed();
  if (RECORD) s.page.evaluate(`window.__qaFreshFn = (${src}); window.__qaFreshArg = ${JSON.stringify(arg)};`).catch(() => {});
  // Footage: the cut also waits for the page's own watch to see the updated screen (it's what check S measures).
  const ready = async () => { await s.page.waitForFunction(expr, null, { timeout: 15000, polling: 'raf' }); if (RECORD) await s.page.waitForFunction(() => window.__qaFreshOk === true, null, { timeout: 15000 }); if (then) await then(); };
  // A plain run never calls a tap's afterNextTap; the updated screen is still waited for, so the check runs there too.
  trimNextTap(R, s, holder, ready);
}
/** FAILED-KEEP (Dec 29): when a fault stops a take in allQuotedChecked, everything a re-cut needs is kept first (under
 *  OOT_TUTORIAL_KEEP/<slug>, as keepCut does), marked failed, with the fault. The run still fails, and nothing of the take
 *  is installed. The footage is copied when the process ends (the phones' videos are only whole once closed); until then
 *  cut.json points at the phones' own files. A re-cut of a failed take must pass every check again (F, LATE-TAP...). */
/** The other half of keepFailed: the kept log, put back as the kit reads it (one stand-in object per phone). */
export function restoreFailed(L, kept) {
  const phones = {}, ph = (who) => (phones[who] = phones[who] || { who });
  const whoOf = new WeakMap(), items = new Map();
  (kept.qa || []).forEach((x, i) => { const s = ph(x.who); whoOf.set(s, x.who); items.set('k' + i, { ...x, s }); });
  L.__qaC = kept.qa ? { items, whoOf, drain: () => Promise.resolve() } : undefined;
  L.__whys = (kept.whys || []).map((x) => ({ ...x, s: ph(x.who) }));
  L.__noRing = kept.noRing || {}; L.__tapRaw = kept.tapRaw || []; L.__refTaps = kept.tapTimes || [];
}
/** Runs `run`; if it throws, `keep(err)` first, then the same error is thrown again (the run still fails). */
export function keepOnFault(run, keep) { try { return run(); } catch (e) { try { keep(e); } catch (x) { console.log('# FAILED-KEEP could not keep the take: ' + x.message); } throw e; } }
export function keepFailed(L, vidPaths, plan, err, dir = process.env.OOT_TUTORIAL_KEEP) {
  if (!dir) return null;
  const d = path.join(dir, L.slug); fs.mkdirSync(d, { recursive: true });
  const src = Object.fromEntries(Object.entries(vidPaths).filter(([, f]) => f));
  const cast = Object.fromEntries(Object.keys(vidPaths).map((who) => [who, CAST[who]]));
  // The pages' ring and fault log (check A, G, H, W, Z, S...), each entry with its phone's name in place of the phone.
  const qc = L.__qaC, qa = qc ? [...qc.items.values()].map(({ s, ...x }) => ({ ...x, who: qc.whoOf.get(s) })) : null;
  const whys = (L.__whys || []).map(({ s, ...x }) => ({ ...x, who: qc ? qc.whoOf.get(s) : null }));
  const base = { failed: true, fault: String((err && err.message) || err).slice(0, 4000), cues: plan.cues, segs: plan.segs, tapRaw: plan.tapRaw || [], tapTimes: plan.tapTimes || [], qa, whys, noRing: L.__noRing || {}, anchors: anchors(), cast };
  const f = path.join(d, 'cut.json');
  fs.writeFileSync(f, JSON.stringify({ ...base, src }, null, 1));
  process.once('exit', () => { try {
    const kept = {};
    for (const [who, v] of Object.entries(src)) if (fs.existsSync(v)) { kept[who] = path.join(d, who + path.extname(v)); fs.copyFileSync(v, kept[who]); }
    fs.writeFileSync(f, JSON.stringify({ ...base, src: kept }, null, 1));
  } catch (x) { /* the cut.json above still names the phones' files */ } });
  return f;
}
export function recorder(L) {
  const { LINE, dur } = L; const spoken = L.spoken || dur;
  const cues = [], segs = [];
  let cur = null;
  const at = (s) => (Date.now() - s.t0) / 1000;
  // Timing, measured as it records: how long each ring stayed up before its tap, and how long the screen a tap opened
  // stayed before the next line or the cut to the other phone.
  const holds = [], afters = []; let lastTap = null;
  // TAKE-QA (request 480): each phone's fault log (tutorial-qa.mjs), read as the lesson runs; each narrated tap's time
  // against its line's last word (F).
  const qa = L.__qaC = qaCollector(), tapTimes = [];
  let freeTap = false, ownNext = null;
  // F TAP-OWN: `own` = { word, at }: the words this tap goes with, and when they've been said (s into the line).
  const freeNextTap = (own = null) => { freeTap = true; ownNext = own; };
  const after = () => { if (lastTap) { afters.push({ line: lastTap.line, ms: Date.now() - lastTap.tapAt }); lastTap = null; } };
  // RING-THEN-SPEAK (Dec 14; reviewers often saw the ring arrive a line late): a line's voice starts when the ring
  // for what it names goes up, not when say() is called. Between the two the test may still be waiting (a toast
  // fading, a sheet sliding in, a scroll), and the voice used to run over that wait with nothing ringed. So say() only
  // notes the line; its time is fixed by the first of: a ring going up (spot, show, showEach, the kit's tap: the voice
  // starts with the ring, RING_LEAD after it; 0, so a toast's line, said while the toast is up, isn't pushed past the
  // toast's own time), or anything that waits on the line or moves on (until,
  // settle, hold, type, the next say, a segment's end), which keeps the old time, the moment say() was called. A ring
  // that comes more than RING_WAIT_MAX after say() also keeps the old time (something else is wrong; don't hide it).
  const RING_LEAD = 0, RING_WAIT_MAX = 15;
  const commit = (ring = false, lead = 0) => {
    if (!cur || cur.c.t != null) return;
    const now = at(cur.s);
    cur.c.t = cur.t = ring && now - cur.said <= RING_WAIT_MAX ? now + RING_LEAD + lead : cur.said;
  };
  // A tap's press lands TAP_EARLY s before its line's last word ends. A short line ("Tap the logo.") would be over before
  // the ring's 1.8 s hold, so its voice starts a beat after the ring (lead), and the words and the press meet.
  // Timing review (Dec 28): taps the kit timed at −0.06 to −0.08 s were seen 0.17–0.22 s before the words ended, as
  // the voice's last sound runs past its measured word end; the press now aims 0.04 s ahead.
  const TAP_EARLY = 0.04;
  const tapLead = () => Math.max(0, HOLD_MS / 1000 - (spoken(cur.id) - TAP_EARLY));
  // Until the line's last word has been said (its measured end, not the clip's quiet tail).
  const untilWords = async (pad = 0) => { commit(); if (!RECORD) return; const left = cur.t + spoken(cur.id) + pad - at(cur.s); if (left > 0) await cur.s.page.waitForTimeout(left * 1000); };
  const untilSpoken = async () => { commit(); if (!RECORD) return; const left = cur.t + spoken(cur.id) - TAP_EARLY - 0.18 - at(cur.s); if (left > 0) await cur.s.page.waitForTimeout(left * 1000); };
  // LABEL-DRIFT (request 480): the words on the screen's controls at every line, kept for the cut's stamp.
  const labelsSeen = L.__labels = new Set();
  const say = (s, id) => { assert.ok(LINE[id], 'script has line ' + id); commit(); after(); const c = { id, who: LINE[id].who, t: null }; cur = { id, s, said: at(s), t: null, c }; cues.push(c);
    if (RECORD) { s.page.evaluate(READ_LABELS).then((a) => a.forEach((t) => labelsSeen.add(t))).catch(() => {}); qa.drain(s); } };
  /** Wait until the middle of the line's n-th pause (0-based), or `fallback` of the line when it has no such pause. */
  const untilPause = async (n, fallback) => { commit(); if (!RECORD) return; const ps = (L.pauses || (() => []))(cur.id); const t = ps[n] ? (ps[n][0] + ps[n][1]) / 2 : dur(cur.id) * fallback; const left = cur.t + t - at(cur.s); if (left > 0) await cur.s.page.waitForTimeout(left * 1000); };
  const until = async (frac = 1, pad = 0.5) => { commit(); if (!RECORD) return; const left = cur.t + dur(cur.id) * frac + (frac === 1 ? pad : 0) - at(cur.s); if (left > 0) await cur.s.page.waitForTimeout(left * 1000); };
  const SEEN = 0.8;   // after a tap's result (and its own 2 s), the new screen holds still this long more
  /** The label a line quotes must be the control's own words (a leading icon or "+" aside; letter case is styling). */
  const sameLabel = async (s, sel, label) => {
    assert.ok(LINE[cur.id].text.includes(label), `line "${cur.id}" says "${label}"`);
    const loc = typeof sel === 'string' ? s.page.locator(sel).first() : sel;
    const shown = flat(await loc.innerText()).replace(/^[^\p{L}\p{N}]+/u, '').replace(/[^\p{L}\p{N}…)]+$/u, '');
    if (!shown) {
      // Artwork or an icon (e.g. Suggest a song's Listen): no words on it, so its accessible name is what a person hears.
      const name = flat((await loc.getAttribute('aria-label')) || (await loc.getAttribute('title')) || '');
      assert.ok(name.toLowerCase().startsWith(label.toLowerCase()), `the control's accessible name starts "${label}": "${name}"`);
      return;
    }
    // A trailing "…" ("Share…": it opens more choices) isn't spoken, so "Share" names it.
    const said = label.endsWith('…') ? shown : shown.replace(/…$/, '');
    assert.equal(said.toLowerCase(), label.toLowerCase(), `the control reads "${label}"`);
  };
  // Z RING-LOST (Dec 30): each ring asked for, on the cues' clock (ringLostProblems checks it stays up).
  const ringAsked = (s) => { if (RECORD) (L.__ringAsks = L.__ringAsks || []).push({ s, t: at(s) }); };
  // A ring the test's own page code took away on purpose (the thing ringed was replaced): Z RING-LOST stops counting there.
  const ringOff = (s) => { if (RECORD) (L.__ringAsks = L.__ringAsks || []).push({ s, t: at(s), off: true }); };
  const spot = async (s, loc) => {
    if (!RECORD) return;
    for (let k = 0; ; k++) {
      try { await intoView(s.page, loc, glide); const b = await loc.boundingBox({ timeout: 3000 });
        // RING-PAD (see tutorial-action.mjs): data-tut-ring-pad="t,r,b,l" on the thing ringed.
        // RING-FIELD: a form field's label is in its ring, and the ring follows the field (see __ringBox).
        const done = await loc.evaluate((el) => { if (!window.__ringBox || !window.__fieldLabel(el)) return false; window.__spot(window.__ringBox(el)); window.__ringFollow(el); return true; });
        if (done) { commit(true); ringAsked(s); return; }
        const pd = ((await loc.getAttribute('data-tut-ring-pad', { timeout: 1000 }).catch(() => null)) || '0,0,0,0').split(',').map(Number);
        if (b) { b.x -= pd[3]; b.y -= pd[0]; b.width += pd[1] + pd[3]; b.height += pd[0] + pd[2]; }
        await s.page.evaluate((x) => window.__spot(x), b); commit(true); ringAsked(s); return; }
      catch (e) { if (k === 2) throw e; await s.page.waitForTimeout(400); }
    }
  };
  // Timing review (Dec 27): a ring taken away with nothing after it goes with its lit patch in the same frame.
  // Phone-calendar review (Dec 28): between back-to-back rings the dim went and came back, a bright blink. A ring taken
  // away now stays lit up to UNSPOT_BRIDGE s: if the next ring comes in that time it moves straight there (dim kept up);
  // if not, ring and dim go together, as before.
  const unspot = async (s) => { if (RECORD) (L.__ringAsks = L.__ringAsks || []).push({ s, t: at(s), off: true }); if (RECORD) await s.page.evaluate((ms) => { if (window.__unspotLater) window.__unspotLater(ms); else window.__spot(null, true); }, UNSPOT_BRIDGE * 1000); };
  /** Outline, then tap after the spoken line. `labelSel` is where the words are, when not the control itself. */
  const zooms = [];
  /** Template 2, recording only: wait for any toast to fade, and note a zoom on a target under 32 px for the cut. */
  // A tap whose result is a toast: the next tap waits only until that toast is up (toastTap in tutorial-recut.mjs).
  let nextSettle = null;
  const afterNextTap = (fn) => { nextSettle = fn; };
  // A frame review's "the tap lands +0.15 s after its words": the next tap's press is armed `sec` earlier (one tap only).
  let nextEarly = 0;
  // HAND-SHIFT (Dec 29, add-song: a -0.2 s shift from take 20, made before the kit aimed taps itself (TAP_EARLY), made
  // the tap 0.23 s late). A hand shift is refused on camera unless its second argument says it was measured with TAP_EARLY on.
  const earlyNextTap = (sec, measured) => {
    if (RECORD && TAP_EARLY && !/TAP_EARLY/.test(String(measured || ''))) throw new Error(`HAND-SHIFT: earlyNextTap(${sec}) needs a note that it was measured with TAP_EARLY on (e.g. 'TAP_EARLY: take of Dec 29, F +0.16 s'); a shift from before it doubles the kit's own aim`);
    nextEarly = sec; };
  // First-films timing review (Dec 29): a tap named in a line's first words landed 0.2–0.6 s after them, the ring's own
  // time being longer than the words. The next tap's line starts `sec` after its ring goes up (one tap only).
  let nextLead = 0;
  const leadNextTap = (sec) => { nextLead = Math.max(0, sec); };
  // NOTE-CLEAR (short films, Dec 29): a tap waits for the app's note to fade first, 3 to 6 s of silence when the line after
  // a save goes straight on. The next tap (one only) may be made while a note shows, if it's well clear of the note.
  let nextClear = false;
  const clearOfNoteNextTap = () => { nextClear = true; };
  const noteAway = async (s, el) => {
    const asked = nextClear; nextClear = false;
    if (asked && RECORD) {
      const n = await s.page.evaluate(() => { const t = document.getElementById('app-toast'), c = t && getComputedStyle(t); if (!t || c.display === 'none' || c.visibility === 'hidden' || c.opacity === '0') return null; const r = t.getBoundingClientRect(); return { y: r.y, height: r.height }; });
      if (n) { const b = await el.boundingBox(); assert.ok(clearOfNote(b, n), `NOTE-CLEAR ${cur && cur.id}: the tap's target is at least ${NOTE_GAP} px from the app's note`); }
      return;
    }
    await toastsGone(s.page);
  };
  let badgeAtTap = null;
  const pressed = async (s, el) => {
    const settleFn = nextSettle; nextSettle = null;
    const early = nextEarly; nextEarly = 0;
    const askedLead = nextLead; nextLead = 0;
    const finish = early ? async () => { commit(); if (!RECORD) return; const left = cur.t + spoken(cur.id) - TAP_EARLY - 0.18 - early - at(cur.s); if (left > 0) await cur.s.page.waitForTimeout(left * 1000); } : untilSpoken;
    // A toast tap (settleFn) isn't timed for the after-hold: its toast's line starts at once, over the new screen.
    const free = freeTap, own = ownNext; freeTap = false; ownNext = null;
    const t = (r) => {
      holds.push({ line: cur.id, ms: r.tapAt - r.ringAt }); lastTap = settleFn ? null : { line: cur.id, tapAt: r.tapAt };
      if (RECORD) (L.__tapRaw = L.__tapRaw || []).push({ who: LINE[cur.id] ? LINE[cur.id].who : null, t: (r.tapAt - s.t0) / 1000, line: cur.id, free });   // check L
      if (RECORD && cur.t != null) { const end = cur.t + spoken(cur.id); tapTimes.push({ line: cur.id, d: (r.tapAt - s.t0) / 1000 - end, ringUp: end - (r.ringAt - s.t0) / 1000, free, own: own ? (r.tapAt - s.t0) / 1000 - (cur.t + own.at) : null, word: own && own.word }); }
      if (badgeAtTap && badgeAtTap.s === s) { (badgeAtTap.g.badges = badgeAtTap.g.badges || []).push({ t: (r.tapAt - s.t0) / 1000, text: badgeAtTap.text }); badgeAtTap = null; }
      return r;
    };
    const fresh = cur && cur.c.t == null, lead = fresh ? Math.max(tapLead(), askedLead) : 0;
    const rung = () => commit(true, lead);
    // Lesson review (Dec 23): the press lands on the line's last words, not after them (it ran 0.5–1 s past the voice).
    if (!L.v2) return t(await performLessonTap(s.page, el, finish, settleFn, rung));
    await noteAway(s, el);
    await intoView(s.page, el, glide);   // TAKE-QA D: wholly in view in its sheet before it's ringed
    const b = await el.boundingBox();
    const small = b && Math.min(b.width, b.height) < 32;
    const z = small ? { who: LINE[cur.id].who, a: at(s), z: Math.min(b.width, b.height) < 20 ? 2 : 1.6, cx: b.x + b.width / 2, cy: b.y + b.height / 2 } : null;
    t(await performLessonTap(s.page, el, finish, settleFn, rung, !!L.steadyTaps));
    if (z) { await s.page.waitForTimeout(500); z.b = at(s); zooms.push(z); }
  };
  // Every tap on camera, by the line it was said under (one line, one tap: no tap happens in silence).
  const tapsBy = {};
  const count = () => { if (cur) tapsBy[cur.id] = (tapsBy[cur.id] || 0) + 1; };
  // TAKE-QA S: a narrated save (Save, Add gig/contact/song…, Send, Publish, Update, Create, Confirm, Done) is cut to its updated screen
  // (saveCut), or says why it needs no cut (R.noSaveCut(reason): e.g. its result is a toast over the same screen).
  let saveOk = null; const unsaved = []; const vidPaths = {};
  const saveArmed = () => { saveOk = 'cut'; };
  const noResultRing = (id, why) => { (L.__noRing = L.__noRing || {})[id] = why; };   // check R's stated exception
  const noSaveCut = (why) => { saveOk = why; if (cur && cur.s) (L.__whys = L.__whys || []).push({ s: cur.s, t: (Date.now() - cur.s.t0) / 1000, why }); };
  const SAVE_WORDS = /^(Choose from phone|Save|Add (gig|contact|song|rehearsal|entry|it)\b|Send\b|Publish|Update|Create|Confirm|Book it|Done$)/i;
  const saveCheck = (label) => {
    if (RECORD && SAVE_WORDS.test(label)) { if (!saveOk) unsaved.push(`${cur && cur.id}: "${label}"`); else if (saveOk !== 'cut') console.log(`# SAVE-NO-CUT ${L.slug} ${cur && cur.id} "${label}": ${saveOk}`); }
    saveOk = null;
  };
  // TAP-SAID (HARD RULE 3; report only): the words on every control tapped on camera, read before its tap, and its line.
  const saidTaps = [];
  const readTap = (loc) => { if (!cur) return; const i = cues.length - 1, before = i > 0 ? LINE[cues[i - 1].id].text : '', x = { line: cur.id, text: LINE[cur.id].text, before }, n = saidTaps.push(x) - 1;
    loc.evaluate(readTapped, null, { timeout: 5000 }).then((c) => { saidTaps[n].ctl = c; }).catch(() => {}); };
  let plainNext = null;
  const plainNextTap = (fn) => { plainNext = fn; };
  const plainAfter = async () => { const f = plainNext; plainNext = null; if (f) await f(); };
  const tap = async (s, sel, label, frac = 0.85, labelSel) => {
    if (label) saveCheck(label);
    count();
    const el = typeof sel === 'string' ? s.page.locator(sel).first() : sel;
    await el.waitFor({ state: 'visible', timeout: 15000 });
    if (label) await sameLabel(s, labelSel || el, label);
    readTap(el);
    if (RECORD) await pressed(s, el);
    else { await el.click(); await plainAfter(); }
  };
  /** A tap the line doesn't name (a ⋮, a row): a short outline so the eye can follow. */
  const quick = async (s, loc) => { count(); await loc.waitFor({ state: 'visible', timeout: 15000 }); readTap(loc); if (RECORD) await pressed(s, loc); else { await loc.click(); await plainAfter(); } };
  /** Request 322 (the bandleader, Dec 19): closing a screen needs no line of its own ("no need to tell the viewer to tap
   *  the X"). The tap is still shown (outline and ripple), but it doesn't count as the current line's tap. Use it only
   *  for closing (an X, a Back, the same pill again), never for a step the lesson teaches. */
  const closeTap = async (s, loc) => { await loc.waitFor({ state: 'visible', timeout: 15000 }); readTap(loc); freeTap = true; if (RECORD) await pressed(s, loc); else await loc.click(); freeTap = false; };   // TAKE-QA F: a close with no line isn't timed to one
  /** Point at something the line talks about without tapping it. */
  /** Recording only: if a toast lies over what the line points at, wait for it to fade (Rich: never hide a toast). */
  const uncover = async (s, loc) => {
    const r = await loc.boundingBox({ timeout: 3000 }).catch(() => null);
    if (r && await s.page.evaluate((r) => { const t = document.getElementById('app-toast'); if (!t || t.style.display === 'none' || getComputedStyle(t).opacity === '0') return false; const b = t.getBoundingClientRect(); return b.right > r.x && b.x < r.x + r.width && b.bottom > r.y && b.y < r.y + r.height; }, r)) await toastsGone(s.page);   // waits; never hides
  };
  const show = async (s, loc, frac = 0.7) => { await loc.waitFor({ state: 'visible', timeout: 15000 }); if (RECORD) { await uncover(s, loc); await spot(s, loc); await until(1, 0); await s.page.waitForTimeout(400); await unspot(s); } };
  /** SHOW-EACH (Rich, Dec 12): when a line names several things on screen ("recording, BPM and length, all filled in"),
   *  ring each one in turn, in the order said, and hold on it (at least `ms`, default 1.8 s) so the eye gets there; the
   *  line is spoken in full first if it's longer. */
  const showEach = async (s, locs, ms = 1800) => {
    for (const loc of locs) await loc.waitFor({ state: 'visible', timeout: 15000 });
    if (!RECORD) return;
    for (const loc of locs) { await uncover(s, loc); await spot(s, loc); await s.page.waitForTimeout(ms); }
    await until(1, 0); await s.page.waitForTimeout(400); await unspot(s);
  };
  const settle = async () => { await until(1, 0); if (RECORD) await cur.s.page.waitForTimeout(SEEN * 1000); };
  const hold = (s, ms) => { commit(); return RECORD ? s.page.waitForTimeout(ms) : Promise.resolve(); };
  // ms: the per-key delay on camera (70 ms reads as typing; a form of several fields uses less, so each field is done
  // by the time its words end: Rich, request 88).
  // Book-gig review (Dec 27): a box is ringed 0.5 s before its first key, and keys come at least 45 ms apart.
  const type = async (s, sel, text, ms = 70) => {
    commit(); const loc = typeof sel === 'string' ? s.page.locator(sel) : sel;
    if (RECORD) { const age = await s.page.evaluate(() => (window.__ringT == null || !document.getElementById('__spot') ? null : performance.now() - window.__ringT)).catch(() => null); if (age != null && age < 500) await s.page.waitForTimeout(500 - age); }
    return loc.pressSequentially(text, { delay: RECORD ? Math.max(45, ms) : 0 });
  };
  for (const k of Object.keys(ANCHORS)) delete ANCHORS[k];
  // VIDEO-DRIFT anchor: right after a segment ends (off camera), flash the marker and log the phone-clock time it is
  // up. Not awaited, so callers stay unchanged; the marker is gone ANCHOR_MS later.
  // The marker: painted, logged at the phone-clock time it is up, removed ANCHOR_MS later (and that time logged too).
  // `mark` is filled in as it happens; not awaited, so callers stay unchanged.
  const flash = (s, who, mark, gapMs) => {
    (ANCHORS[who] = ANCHORS[who] || []).push(mark);
    s.page.waitForTimeout(gapMs).then(() => s.page.evaluate((px) => {
      const m = document.createElement('div'); m.id = 'oot-drift-anchor';
      m.style.cssText = `position:fixed;left:0;top:0;width:${px}px;height:${px}px;background:#ff00ff;z-index:2147483647;pointer-events:none`;
      document.documentElement.appendChild(m);
      return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }, ANCHOR_PX)).then(() => {
      mark.t = at(s);
      return s.page.waitForTimeout(ANCHOR_MS).then(() => s.page.evaluate(() => { const m = document.getElementById('oot-drift-anchor'); if (m) m.remove(); })).then(() => { mark.off = at(s); });
    }).catch(() => {});
  };
  // At the start of each phone's first segment (so every phone has a marker before and after its footage: a constant
  // offset can then be told from drift), and ANCHOR_GAP_MS after every segment's end (so jitter can't reach the cut).
  const seen = new Set();
  const fontsSeen = [];
  // FONT-FIT (report): what the app's own lettering cuts off or wraps, once per label, on a plain run asked for it.
  const fitSaid = new Set(); let fitN = 0;
  const fontFit = (s) => { if (RECORD || !process.env.OOT_TAPS_AUDIT) return; s.page.evaluate(fitChanges).then((l) => { fitN += l.n; console.log(`# FONT-FIT-READ ${L.slug} labels=${fitN}`); for (const x of l.out) { const k = x.kind + '|' + x.text; if (!fitSaid.has(k)) { fitSaid.add(k); console.log(`# FONT-FIT ${L.slug} ${x.kind}: "${x.text}"`); } } }).catch((e) => console.log(`# FONT-FIT-UNREAD ${L.slug}: ${String(e.message).split('\n')[0]}`)); };
  const seg = {
    start: (s, who) => {
      // Add-song trials (Dec 30): a phone whose window sat behind the other's painted only when the kit forced a frame, so
      // its rings and scrolls reached the film seconds late or never. Its window comes to the front as its scene starts
      // (a test can await s.page.bringToFront() itself before off-camera work it wants painted).
      if (RECORD) s.page.bringToFront().catch(() => {});
      const g = { who, s: at(s) - 0.5 };
      { const f = { who, n: fontsSeen.length + 1, missing: null }; fontsSeen.push(f); fontFit(s); f.read = readScene(s.page).then((m) => { f.missing = m; f.done = true; }); }   // REAL-FONTS, every scene, plain runs too
      qa.whoOf.set(s, who);
      if (RECORD && !seen.has(who)) { seen.add(who); g.startMark = { kind: 'start', who }; flash(s, who, g.startMark, 0); }
      // FAILED-KEEP (Dec 29): each phone's footage path, read now, so a take stopped by a fault can still be kept.
      if (RECORD && !(who in vidPaths)) { vidPaths[who] = null; const v = s.page.video && s.page.video(); if (v) v.path().then((f) => { vidPaths[who] = f; }).catch(() => {}); }
      // SPLASH-PREROLL: is the app's opening screen still in the page, or did it leave less than the 0.5 s pre-roll ago?
      // Read now, checked in the cut (splashProblems). Not awaited, so callers stay unchanged.
      if (RECORD) s.page.evaluate(() => { window.__tickOn = true; }).catch(() => {});
      if (RECORD) s.page.evaluate(() => ({ up: !!document.getElementById('oot-splash'), ago: window.__splashGone == null ? null : Math.round(performance.now() - window.__splashGone), tap: window.__lastTap || null })).then((r) => { g.splash = r; g.lastTap = r.tap; }).catch(() => {});
      return g;
    },
    end: (g, s) => { commit(); after(); g.e = at(s); segs.push(g); fontFit(s); if (RECORD) { s.page.evaluate(() => { window.__tickOn = false; }).catch(() => {}); qa.whoOf.set(s, g.who); qa.drain(s); flash(s, g.who, g.endMark = { kind: 'end', e: g.e }, ANCHOR_GAP_MS); } },
    /** BADGE-OVERRIDE (Rich, Dec 13): from now on in this segment the badge reads `text` (e.g. Sam is the bandleader of the
     *  band he just started: "BANDLEADER · Sam's phone"). Its colours are that role's (CAST). Call it once the new screen is up. An empty `text` shows no badge (the overview's GigLine logo card). */
    badge: (g, s, text) => { (g.badges = g.badges || []).push({ t: at(s), text }); },
    /** The same, from the moment of the next tap on this phone (the tap that makes it so, e.g. Create my band). */
    badgeAtNextTap: (g, s, text) => { badgeAtTap = { g, s, text }; }
  };
  /** Recording only: the shortest ring-before-tap and screen-after-tap, printed for the report and held to the rule. */
  const timing = () => {
    if (!RECORD) return null;
    const min = (a) => a.reduce((m, x) => (x.ms < m.ms ? x : m), { ms: Infinity });
    const h = min(holds), a = min(afters);
    console.log(`TIMING ${L.slug} taps=${holds.length} shortestHold=${h.ms}ms (${h.line}) shortestAfter=${a.ms}ms (${a.line})`);
    // Dec 23: a tap lands as its words end (reviews); a target ringed late in its line is held at least ~1 s, not 1.7 s.
    assert.ok(h.ms >= 950 && a.ms >= 1900, 'every tap target is held about 1 s before the tap, and every new screen 1.9 s after it');
    return { h, a };
  };
  /** The closing line, said over the app's own screen for the topic (no end card): `loc`, when given, is pointed at
   *  while it is said, if it is on screen. */
  const closing = async (s, id, loc) => {
    say(s, id);
    if (loc && await loc.first().isVisible().catch(() => false)) await show(s, loc.first());
    await settle();
    if (RECORD) await s.page.waitForTimeout(1200);   // the last screen stays a moment after the last word
    if (RECORD) await qa.drain(s);
  };
  /** Every quoted label in the script was said by a line that tapped it (checked by sameLabel as it ran). */
  /** One line, one tap: every tap has its own line, said just before it. */
  const narratedTaps = () => {
    const n = Object.values(tapsBy).reduce((a, b) => a + b, 0), multi = Object.entries(tapsBy).filter(([, k]) => k > 1);
    console.log(`TAPS ${L.slug} taps=${n} narrated=${n - multi.reduce((a, [, k]) => a + k - 1, 0)}` + (multi.length ? ' shared: ' + multi.map(([id, k]) => id + '×' + k).join(' ') : ''));
    if (!process.env.OOT_TAPS_AUDIT) assert.deepEqual(multi, [], 'every tap has its own line');
  };
  // A plain run doesn't wait in a scene, so its last one can still be being read here; a filmed scene is always read by now.
  const allQuotedChecked = () => keepOnFault(() => { commit(); assert.deepEqual(fontProblems(fontsSeen.filter((f) => RECORD || f.done)), [], "REAL-FONTS: every scene shows the app in its own lettering"); for (const x of saidReport(L.slug, saidTaps.filter((y) => y.ctl))) console.log('# ' + x); narratedTaps(); timing();
    if (RECORD) { const lc = layCues(segs, cues); quietReport(L.slug, lc.timed, spoken, lc.end, 'recorder clock, before the cut'); } else console.log(`# QUIET-PLAN ${L.slug}: not measured on a plain run (it doesn't wait for the voice)`);
    takeCheck(unsaved.map((u) => 'S SAVE-LABEL ' + u), 'TAKE-QA S: each narrated save is cut to its updated screen (saveCut) or says why not (R.noSaveCut)');
    if (RECORD) { for (const x of tapTimes) console.log(`TAP-TIME ${L.slug} ${x.line} ${x.d >= 0 ? '+' : ''}${x.d.toFixed(2)} s (ring up ${x.ringUp.toFixed(2)} s before the words ended)${x.own != null ? ` (its own words, "${x.word}": ${x.own >= 0 ? '+' : ''}${x.own.toFixed(2)} s)` : x.free ? ' (free: no words of its own)' : ''}`); for (const x of ownTapWarnings(tapTimes)) console.log('# ' + x); takeCheck(ownTapProblems(tapTimes), 'TAKE-QA F: every tap named inside a line lands within 0.5 s of its own words'); takeCheck(tapProblems(tapTimes), 'TAKE-QA F: every narrated tap lands within 0.15 s of its line\'s last word'); } for (const l of L.SCRIPT.lines) for (const t of l.taps || []) assert.ok(l.text.includes(t), l.id + ' quotes ' + t); }
    , (e) => { if (RECORD) keepFailed(L, vidPaths, { cues, segs, tapRaw: L.__tapRaw || [], tapTimes }, e); });
  /** TAKE-QA: read every phone's fault log now (await it before a phone is closed early). */
  const qaDrain = (s) => (RECORD ? qa.drain(s) : Promise.resolve());
  // TOAST-HELD on the clock (Dec 31): when the current line's words end, in Date.now() ms (null before it's placed).
  const wordsEndMs = () => (cur && cur.t != null ? cur.s.t0 + (cur.t + spoken(cur.id)) * 1000 : null);
  return { wordsEndMs, clearOfNoteNextTap, at, say, commit, closing, until, untilWords, untilPause, sameLabel, spot, unspot, ringAsked, ringOff, tap, quick, closeTap, show, showEach, settle, hold, type, seg, cues, segs, zooms, allQuotedChecked, afterNextTap, earlyNextTap, leadNextTap, freeNextTap, qaDrain, saveArmed, noSaveCut, noResultRing, saveCheck, plainNextTap };
}

// ── Cutting the clip (footage only): phone segments in story order, a name label when the phone changes, a closing
//    card, captions burned into the band under the phone and written as .vtt, Voice A narration mixed in. ─────────────
const FONT = '/usr/share/fonts/opentype/inter/Inter-Bold.otf';
const ff = (args) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args]);
const vtt = (s) => { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${x.toFixed(3).padStart(6, '0')}`; };
const ass = (s) => { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return `${h}:${String(m).padStart(2, '0')}:${x.toFixed(2).padStart(5, '0')}`; };
const assEsc = (t) => t.replace(/\n/g, '\\N');
/** Card text in lines of at most `n` characters (the card's 50px font fits about 28 across the phone). */
const wrap = (s, n) => s.split(' ').reduce((ls, w) => { const l = ls[ls.length - 1]; if (l && (l + ' ' + w).length <= n) ls[ls.length - 1] = l + ' ' + w; else ls.push(w); return ls; }, []).join('\n');

export function cut(L, src, cues, plan) {
  const { OUT, SCRIPT, LINE, dur, VID, VOICES, NARR, slug } = L;
  fs.mkdirSync(OUT, { recursive: true });
  let off = 0;
  plan.forEach((g, i) => {
    g.name = 's' + i + '.mp4'; g.off = off;
    if (g.card) {
      g.len = dur(g.card) + 1.1;
      const txt = path.join(VID, g.card + '.txt'); fs.writeFileSync(txt, wrap(LINE[g.card].text, 26));
      ff(['-f', 'lavfi', '-i', `color=c=0x0a1020:s=${W}x${H + BAND_H}:r=30:d=${g.len}`, '-vf', `drawtext=fontfile=${FONT}:textfile=${txt}:fontcolor=0xffd75e:fontsize=50:line_spacing=18:x=(w-text_w)/2:y=(${H}-text_h)/2,fade=t=in:st=0:d=0.3,fade=t=out:st=${g.len - 0.3}:d=0.3`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '23', path.join(VID, g.name)]);
    } else {
      g.s = Math.max(0, g.s); g.len = g.e - g.s;
      const prev = plan.slice(0, i).reverse().find((x) => !x.card);
      let label = '';
      if (SCRIPT.labels && SCRIPT.labels[g.who] && (!prev || prev.who !== g.who)) {
        const lf = path.join(VID, 'label' + i + '.txt'); fs.writeFileSync(lf, SCRIPT.labels[g.who]);
        label = `,drawtext=fontfile=${FONT}:textfile=${lf}:fontcolor=0xffd75e:fontsize=40:box=1:boxcolor=0x0a1020@0.9:boxborderw=22:x=(w-text_w)/2:y=170:alpha='if(lt(t,0.2),t/0.2,if(lt(t,2.2),1,max(0,(2.5-t)/0.3)))'`;
        g.label = SCRIPT.labels[g.who];
      }
      ff(['-ss', String(g.s), '-to', String(g.e), '-i', src[g.who], '-an', '-vf', `scale=${W}:${H}:flags=lanczos,fps=30,pad=${W}:${H + BAND_H}:0:0:0x0a1020${label}`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '23', path.join(VID, g.name)]);
      // A section past the end of its phone's recording comes out empty: stop rather than publish a lesson missing it.
      const got = Number(String(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path.join(VID, g.name)])).trim());
      assert.ok(got > g.len - 1, `${g.who}'s section ${i} (${g.s.toFixed(1)}–${g.e.toFixed(1)} s) is ${got || 0} s long: the phone's recording doesn't reach it`);
    }
    off += g.len;
  });
  fs.writeFileSync(path.join(VID, 'list.txt'), plan.map((x) => `file '${x.name}'`).join('\n'));
  const silent = path.join(VID, 'silent.mp4');
  ff(['-f', 'concat', '-safe', '0', '-i', path.join(VID, 'list.txt'), '-c', 'copy', silent]);
  const timed = [];
  for (const c of cues) { const g = plan.find((x) => !x.card && x.who === c.who && c.t >= x.s && c.t < x.e); if (g) timed.push({ id: c.id, at: g.off + (c.t - g.s) }); }
  for (const g of plan) if (g.card) timed.push({ id: g.card, at: g.off + 0.3 });
  timed.sort((a, b) => a.at - b.at);
  // A caption goes when its voice does (Dec 12): the tap after a line comes once the line is said, so no caption sits over the screen the tap opens.
  timed.forEach((c, i) => { c.end = Math.min(i + 1 < timed.length ? timed[i + 1].at - 0.05 : off, c.at + dur(c.id) + 0.15); });
  fs.writeFileSync(path.join(OUT, slug + '.vtt'), 'WEBVTT\n\n' + timed.map((c) => `${vtt(c.at)} --> ${vtt(c.end)}\n${LINE[c.id].text}\n`).join('\n'));
  const assFile = path.join(VID, 'cap.ass');
  fs.writeFileSync(assFile, `[Script Info]\nScriptType: v4.00+\nPlayResX: ${W}\nPlayResY: ${H + BAND_H}\nWrapStyle: 0\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Cap,Inter,36,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,1,0,0,0,100,100,0,0,1,0,0,2,40,40,${Math.round(BAND_H / 2 - 40)},1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n` + timed.filter((c) => LINE[c.id].who !== 'card').map((c) => `Dialogue: 0,${ass(c.at)},${ass(c.end)},Cap,,0,0,0,,${assEsc(LINE[c.id].text)}`).join('\n') + '\n');
  const base = path.join(OUT, slug);
  const captioned = VOICES.length ? path.join(VID, 'captioned.mp4') : base + '-captions-only.mp4';
  ff(['-i', silent, '-vf', `ass=${assFile}`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '24', '-movflags', '+faststart', captioned]);
  for (const v of VOICES.slice(0, 1)) {
    const ins = [], parts = [];
    timed.forEach((c, i) => { ins.push('-i', path.join(NARR, v, c.id + '.wav')); const ms = Math.round(c.at * 1000); parts.push(`[${i + 1}:a]adelay=${ms}|${ms},aresample=44100[a${i}]`); });
    const mix = parts.join(';') + ';' + timed.map((_, i) => `[a${i}]`).join('') + `amix=inputs=${timed.length}:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=44100,apad[a]`;
    ff(['-i', captioned, ...ins, '-filter_complex', mix, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', base + '.mp4']);
    // The app plays the lesson from tutorials/ (published with the app).
    fs.copyFileSync(base + '.mp4', path.join(REPO_ROOT, 'tutorials', slug + '.mp4'));
    fs.copyFileSync(base + '.vtt', path.join(REPO_ROOT, 'tutorials', slug + '.vtt'));
  }
  fs.writeFileSync(path.join(OUT, slug + '.json'), JSON.stringify({ seconds: Math.round(off * 10) / 10, voices: VOICES, cues: timed, segments: plan.map((g) => ({ card: g.card, who: g.who, label: g.label, off: Math.round(g.off * 10) / 10, len: Math.round(g.len * 10) / 10 })) }, null, 1));
}

// ── Template 2 (eval3 §7, Dec 9): see the top of this file. ─────────────────────────────────────────────────────────
/** SECTION-TIME (short films, Dec 29): how many frames a section gets, so that where it starts on film never drifts from
 *  the times the voice is laid to. Cut one by one, each section came out up to a frame long: 0.4 s late by the 15th. */
export const sectionFrames = (off, len, fps = 30) => Math.round((off + len) * fps) - Math.round(off * fps);
export const T2 = { W: 824, H: 1780, BAR: 80, PHONE_H: 1700, FPS: 30, CAP_CHARS: 42, CAP_LINES: 2, CUE_MIN: 1.5, CUE_MAX: 6, WORDS: 15, CARD_MAX: 2 };
export const CTX2 = { appFonts: true, viewport: { width: 412, height: 850 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: 'America/Chicago', locale: 'en-US' };
export const CLOCK = '2026-12-10T18:20:00-06:00';
/** SHORTCUT (Dec 18, INVITE-CLOCK): the phones run on CLOCK, so an invitation's expiresAt is CLOCK + 7 days, but the
 *  Firestore rules check it against the real time. Once the real date passes that, every join would fail. While a
 *  lesson runs against the emulator, the kit moves any active invitation that has expired (or is about to, by the
 *  real clock) to 6 hours past the real time, through the emulator's admin access, just before each join. A customer's invitation is made on
 *  a phone showing the real date, so it never needs this. Side effect: a "works until" date read from the invitation
 *  after this shows the real date. */
export async function freshenInvites(link) {
  const host = process.env.FIRESTORE_EMULATOR_HOST; if (!host) return;
  const base = `http://${host}/v1/projects/demo-oot-workspace/databases/(default)/documents`;
  const H = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
  try {
    const r = await fetch(base + ':runQuery', { method: 'POST', headers: H, body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'invites', allDescendants: true }] } }) });
    const now = Date.now();
    for (const row of await r.json()) {
      const d = row.document; if (!d) continue;
      const f = d.fields || {}, exp = Number((f.expiresAt || {}).integerValue ?? (f.expiresAt || {}).doubleValue ?? 0);
      if ((f.status || {}).stringValue !== 'active' || exp > now + 3600e3) continue;
      // Only the invitation being used (Dec 18): another pending invite on camera keeps its story date.
      if (link && !String(link).includes(d.name.split('/').pop())) continue;
      await fetch(`http://${host}/v1/${d.name}?updateMask.fieldPaths=expiresAt`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: { expiresAt: { integerValue: String(now + 6 * 3600e3) } } }) });
    }
  } catch (e) { /* the emulator isn't up yet, or is shutting down */ }
}
// Not on a timer (Dec 18): a pending invitation on camera keeps its story date ("works until Dec 17"); it is moved
// only just before someone joins (J.join, harborStreet, or a lesson's own await freshenInvites()).
globalThis.__ootBeforeJoin = freshenInvites;   // every J.join awaits it first (journeys.mjs)
   // Thursday, Dec 10, 6:20 PM in Chicago
export const BAND = 'Harbor Street Band';
/** The band's demo gig, one story across the lessons (Dec 14): Pier Street Social at Pier Street Hall on Saturday Dec 19,
 *  with every detail filled, so Calendar → Gig details, the show view and a sub's view never read "Not set". Load-in is
 *  5:30 PM: booked at 6:00 (Book a gig), moved to 5:30 (Change or cancel a gig; the announcement says the same). A lesson
 *  that films an earlier or later step overrides the field it changes (change-gig's 6:00, gig-day's day-of 5:00).
 *  Spread it into J.addGig: J.addGig(p, { months: 0, day: PIER.day, ...PIER }). */
export const PIER = { day: 19, name: 'Pier Street Social', venue: 'Pier Street Hall', street: '200 Pier Road', city: 'Port Fiction', loadin: '5:30 PM', sc: '6:30 PM', settime: '8:00 PM', notes: 'Use the side door on Pier Road' };
/** The rehearsal before it (phone-calendar), with a focus and notes, so its details never read "No focus, songs or notes yet". */
export const PIER_REH = { focus: 'Run the Pier Street Set top to bottom, with the new ending on Harbor Lights', notes: 'Bring the in-ear packs' };
/** VIDEO-DRIFT anchors, by cast key: the phone-clock times at which the kit flashed its off-camera marker. */
const ANCHORS = {};
/** The logged VIDEO-DRIFT markers ({who: [{kind, t, off?, e?}]}): read to keep a take; set to re-cut a kept take. */
export function anchors(set) {
  if (set) { for (const k of Object.keys(ANCHORS)) delete ANCHORS[k]; Object.assign(ANCHORS, set); }
  return ANCHORS;
}
/** The marker: a magenta square in the phone's top-left corner, painted for ANCHOR_MS just after each of that phone's
 *  segments ends (so it is never inside a cut), then found again in the raw recording by cut2. */
const ANCHOR_MS = 400, ANCHOR_PX = 24, ANCHOR_GAP_MS = 300;
export const CAST = {
  pat: { name: 'Pat Rivera', email: 'pat@example.com', badge: "BANDLEADER · Pat's phone", bg: '0xf5c518', ink: '0x0d2050' },
  sam: { name: 'Sam Okafor', email: 'sam@example.com', badge: "BANDMATE · Sam's phone", bg: '0x4a9eff', ink: '0xffffff' },
  ed: { name: 'Ed Brooks', email: 'ed@example.com', badge: "BANDMATE · Ed's phone", bg: '0x4a9eff', ink: '0xffffff' },
  jo: { name: 'Jo Marsh', email: 'jo@example.com', badge: "BANDMATE · Jo's phone", bg: '0x4a9eff', ink: '0xffffff' },
  dana: { name: 'Dana Reyes', email: 'dana@example.com', badge: "BANDMATE · Dana's phone", bg: '0x4a9eff', ink: '0xffffff' },
  rosa: { name: 'Rosa Diaz', email: 'rosa@example.com', badge: "SUB · Rosa's phone", bg: '0xc47dff', ink: '0xffffff' },
  // The lesson band's names (lesson-band.mjs CAST): a script's "who" may be eli or maya, for the whose-phone badge.
  eli: { name: 'Eli Brooks', email: 'eli@example.com', badge: "BANDMATE · Eli's phone", bg: '0x4a9eff', ink: '0xffffff' },
  maya: { name: 'Maya Torres', email: 'maya@example.com', badge: "BANDMATE · Maya's phone", bg: '0x4a9eff', ink: '0xffffff' }
};
export const BANNED = [[/\brevs?\b/i, 'rev'], [/musicbrainz/i, 'MusicBrainz'], [/\bsync/i, 'sync'], [/\bconsole\b/i, 'console'], [/copy from the original app/i, 'copy from the original app'], [/\bcross\b/i, 'cross (say "the X")'], [/\bHome (says|shows|has)\b/i, 'Home says/shows/has (Rich: say "a banner shows up on Home", or what is on Home, plainly)'],
  // TUTORIAL-STYLE 8 (request 174): the voice reads "live"/"lives" as the adjective (rhymes with five), even where it's the verb.
  [/\blives?\b/i, 'live/lives (the voice may read it as the adjective: reword, e.g. "This page has all the gig\'s details.")']];

export const UNSPOT_BRIDGE = 0.6;   // s a taken-away ring waits for the next one (no blink between them)
/** The phones' clock: Date reads `iso` when the page loads and runs on from there (timers are untouched). */
export function clockScript(iso) {
  return `(function () { var R = Date, off = R.parse(${JSON.stringify(iso)}) - R.now();
  function D() { if (!(this instanceof D)) return new R(R.now() + off).toString(); var a = Array.prototype.slice.call(arguments); return a.length ? new (Function.prototype.bind.apply(R, [null].concat(a)))() : new R(R.now() + off); }
  D.prototype = R.prototype; D.now = function () { return R.now() + off; }; D.UTC = R.UTC; D.parse = R.parse; window.Date = D; })();`;
}

/** Footage helpers for template 2: the gold ring with the 30 % dim, the tap ripple, toast clearing, a stand-in share. */
export const FOOTAGE2 = `${tapRipple('rgba(245,197,24,.28)', '3px solid #f5c518')}
if (!navigator.share) navigator.share = function () { return Promise.resolve(); };
document.addEventListener('DOMContentLoaded', function () {
  var st = document.createElement('style'); st.textContent = '@keyframes __tick{from{transform:translateX(0)}to{transform:translateX(-2px)}}'; document.head.appendChild(st);
  var k = document.createElement('div'); k.style.cssText = 'position:fixed;right:0;bottom:0;width:2px;height:2px;opacity:.02;z-index:2147483647;pointer-events:none;animation:__tick 1s steps(10) infinite'; document.body.appendChild(k);
  // Timing review (Dec 27, band-look 11.1 and 115.7): Home's "No gig yet" line turned over mid-line. Filming holds it.
  window.OOT_NO_GIG_ROTATE_MS = 1e13;
  // SPLASH-PREROLL: when the app's opening screen (#oot-splash) leaves the page (read by seg.start; see splashProblems).
  var sp = document.getElementById('oot-splash');
  if (sp) new MutationObserver(function (m, o) { if (!sp.isConnected) { window.__splashGone = performance.now(); o.disconnect(); } }).observe(document.body, { childList: true });
});
window.__spot = function (r) {
  var s = document.getElementById('__spot');
  // TUT-RING-FLICKER (lesson review, Dec 23): taking a ring away drops its outline at once but keeps the dimming a moment,
  // so when the next ring follows straight on, the screen doesn't flash bright for a few frames in between.
  clearTimeout(window.__spotOff);
  window.__ringAsk = r ? { x: r.x, y: r.y, width: r.width, height: r.height } : null;   // H RING-SHORT: the box as asked
  if (!r) { if (s) { if (arguments[1]) { s.remove(); return; } s.style.borderColor = 'transparent'; window.__spotOff = setTimeout(function () { var x = document.getElementById('__spot'); if (x) x.remove(); }, 260); } return; }
  // Lesson review r10: a ring on something as wide as the screen (the band photo) is pulled inside the screen, 6 px in,
  // so all four sides show (it hugged the edges and only its bottom line was seen).
  // TAKE-QA A (band-look take, Dec 27): a box running under the pinned tab bar or another fixed bar (Home's band photo)
  // was ringed through the tab labels; the ring stops above the bar where the bar covers the box's foot.
  // Truth and timing reviews of the re-filmed takes (Dec 27, H RING-SHORT): the ring was cut short three ways. A clip
  // step took the first clipping element under the box, even a date's own icon row, and cut the 18th's silver mark and
  // the 19th's gold ticket; a note over the tab bar was cut above the bar it covers. Now a bar counts only where it is
  // on top at the box's foot, and a scroll area only when it holds the box's whole width and top and really scrolls.
  (function () {
    var foot = Math.min(innerHeight - 1, r.y + r.height - 2);
    var xs = [r.x + r.width / 2, r.x + 8, r.x + r.width - 8].map(function (x) { return Math.min(innerWidth - 1, Math.max(0, x)); });
    var cut = null;
    xs.forEach(function (x) {
      for (var e = document.elementFromPoint(x, foot); e && e !== document.body; e = e.parentElement) {
        if (e.id === '__spot') break;
        if (getComputedStyle(e).position === 'fixed') {
          var bt = e.getBoundingClientRect().top;
          // A fixed note that is itself the box (it starts at the box's top) is not a bar over it.
          if (bt > r.y + 40 && bt < r.y + r.height) cut = cut == null ? bt : Math.min(cut, bt);
          break;
        }
      }
    });
    if (cut != null) r = { x: r.x, y: r.y, width: r.width, height: cut - 10 - r.y };   // 10 px clear of the bar's words
  })();
  (function () {
    var e0 = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.x + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.y + Math.min(r.height / 2, 40))));
    for (var e = e0; e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
      var cs = getComputedStyle(e); if (cs.overflowY === 'visible') continue;
      var v = e.getBoundingClientRect();
      if (v.left > r.x + 1 || v.right < r.x + r.width - 1 || v.top > r.y + 1) continue;   // doesn't hold the whole box
      if (e.scrollHeight <= e.clientHeight + 1) continue;                                  // doesn't scroll
      if (v.bottom < r.y + r.height - 1 && v.bottom > r.y + 40) r = { x: r.x, y: r.y, width: r.width, height: v.bottom - 6 - r.y };
    }
  })();
  window.__ringR = { x: r.x, y: r.y, width: r.width, height: r.height };   // TAKE-QA D: the box as asked, before the pull-in
  window.__ringT = performance.now();   // when this ring went up (typeInLine waits 0.5 s on it before typing)
  // TAKE-QA A (timing review, Dec 27): the 7 px padding covered the words above or below a one-line box (a label, a
  // time, "Sent Dec 10"). Each side now shrinks to the free gap to the nearest words outside the box (0–7 px).
  var pd = window.__ringPad ? window.__ringPad(r) : { l: 7, t: 7, r: 7, b: 7 };
  // RING-SET (sub-gig review, Dec 28: a ring sat on a button's border with a thin gap under it): a lesson can fix a side's
  // padding for a box whose edge is at a given place (footage only): [{ top | bottom: px, t | b: pad }].
  (window.__ringSetFor || []).forEach(function (q) {
    if (q.bottom != null && Math.abs(r.y + r.height - q.bottom) < 2 && q.b != null) pd.b = q.b;
    if (q.top != null && Math.abs(r.y - q.top) < 2 && q.t != null) pd.t = q.t;
  });
  // The ring's outer edge stays 4 px inside the screen (it was pulled 13 px in, which put a tab's ring through its own
  // label, e.g. "Calendar" at the bottom).
  var vw = innerWidth, vh = innerHeight, L0 = Math.max(r.x, pd.l + 4), T0 = Math.max(r.y, pd.t + 4), R0 = Math.min(r.x + r.width, vw - pd.r - 4), B0 = Math.min(r.y + r.height, vh - pd.b - 4);
  if (R0 > L0 && B0 > T0) r = { x: L0, y: T0, width: R0 - L0, height: B0 - T0 };
  if (!s) { s = document.createElement('div'); s.id = '__spot'; (document.body || document.documentElement).appendChild(s); }
  s.style.cssText = 'position:fixed;z-index:2147483646;pointer-events:none;box-sizing:border-box;border-radius:' + Math.max(6, Math.min(12, Math.min(pd.l, pd.t, pd.r, pd.b) + 6)) + 'px;border:3px solid #f5c518;box-shadow:0 0 0 2px rgba(13,32,80,.85),0 0 0 200vmax rgba(0,0,0,.3);left:' + (r.x - pd.l) + 'px;top:' + (r.y - pd.t) + 'px;width:' + (r.width + pd.l + pd.r) + 'px;height:' + (r.height + pd.t + pd.b) + 'px';
};
// RING-FIELD (assistant review, Dec 28; every lesson): a ring on a form field takes in the field's label as well as its box.
// The label is the one that names it (for=), one that wraps it (a search box with its magnifier), or the one just above it.
window.__fieldLabel = function (el) {
  if (!/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || /^(checkbox|radio|range|file|button|submit)$/.test(el.type || '')) return null;
  var r = el.getBoundingClientRect(), ok = function (l) {
    if (!l || !l.getClientRects().length || getComputedStyle(l).visibility === 'hidden' || !(l.innerText || '').trim()) return false;
    var q = l.getBoundingClientRect(); return q.bottom <= r.top + 4 && r.top - q.bottom < 24 && q.height <= 44; };
  var wrap = el.closest('label');
  if (wrap && wrap.getBoundingClientRect().height <= r.height + 40) return wrap;
  var byFor = el.id ? document.querySelector('label[for="' + CSS.escape(el.id) + '"]') : null; if (ok(byFor)) return byFor;
  for (var n = el, k = 0; n && k < 2; n = n.parentElement, k++) { var v = n.previousElementSibling; if (v && v.tagName === 'LABEL' && ok(v)) return v; }
  return null;
};
// The box a ring goes round: the thing's own box, its footage-only inset and pad, and a field's label.
window.__ringBox = function (el) {
  var r = el.getBoundingClientRect(), n = +(el.getAttribute('data-tut-ring-inset') || 0), pd = (el.getAttribute('data-tut-ring-pad') || '0,0,0,0').split(',').map(Number);
  var x = r.x + n - pd[3], y = r.y + n - pd[0], x1 = r.right - n + pd[1], y1 = r.bottom - n + pd[2];
  var l = window.__fieldLabel(el);
  if (l) { var q = l.getBoundingClientRect(); x = Math.min(x, q.x); y = Math.min(y, q.y); x1 = Math.max(x1, Math.min(q.right, Math.max(x1, r.right))); y1 = Math.max(y1, q.bottom); if (l.contains(el)) x1 = Math.max(x1, q.right); }
  return { x: x, y: y, width: x1 - x, height: y1 - y, left: x, top: y, right: x1, bottom: y1 };
};
// A field's ring follows it: when the form moves under the ring (a "Required" pill goes as the first key is typed), the
// ring is drawn again where the field is now.
window.__ringFollow = function (el) {
  var ask = window.__ringAsk;
  if (!el || !window.__fieldLabel(el)) return;
  (function look() {
    if (!ask || window.__ringAsk !== ask || !el.isConnected || !document.getElementById('__spot')) return;
    var b = window.__ringBox(el);
    if (b.width > 0 && (Math.abs(b.x - ask.x) > 0.5 || Math.abs(b.y - ask.y) > 0.5 || Math.abs(b.width - ask.width) > 0.5 || Math.abs(b.height - ask.height) > 0.5)) {
      var t = window.__ringT; window.__spot(b); window.__ringT = t; ask = window.__ringAsk; }
    requestAnimationFrame(look);
  })();
};
window.__unspotLater = function (ms) { clearTimeout(window.__spotOff); window.__spotOff = setTimeout(function () { window.__spot(null, true); }, ms); };
window.__clearToasts = function () { var t = document.getElementById('app-toast'); if (t) { t.style.opacity = '0'; t.style.display = 'none'; } };
// FRAME-TICK (Dec 30, add-song 4582ce4d and 709bf905): the page drew the result ring and its own frame log saw it lit for
// the whole line, yet the phone's recording kept the frame from before the ring until the kit's next marker forced a
// paint (157.5 s, the scene's end). The recording only gets a frame when something on screen changes; a frame lost
// there is never sent again on a still screen. A 1 px dot in the corner keeps changing (opacity 0.02 / 0.03 over
// the screen's dark edge: invisible), so a lost frame is soon replaced by the next.
// Only while its phone is in a scene (window.__tickOn, set by seg.start and cleared by seg.end): with five phones open, all
// repainting every frame, the overview's sign-ups and picture saves timed out twice in their off-camera setup (Dec 30).
// Every sixth frame (about 0.1 s): measured with five phones recording, a change on every frame made each tap 20 to 40%
// slower (53 ms to 63 and 73 ms) and overview 479496f5 ran 12 s long with its taps late; every sixth cost nothing.
(function tick() {
  if (window.__frameTick) return; window.__frameTick = true;
  var start = function () { var d = document.createElement('div'); d.id = '__tick';
    d.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:1px;z-index:2147483647;pointer-events:none;background:#000';
    (document.body || document.documentElement).appendChild(d); var n = 0;
    (function f() { if (!d.isConnected) (document.body || document.documentElement).appendChild(d); if (window.__tickOn && ++n % 6 === 0) d.style.opacity = (n % 12) ? '0.02' : '0.03'; requestAnimationFrame(f); })(); };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
${QA_PAGE}`;

/** The script rules, checked before anything is recorded. */
/** Does a line say "calendar" without saying which? The app's tab, capitalised and used as the tab ("Tap Calendar",
 *  "Calendar at the bottom", "the Calendar tab"), names itself; otherwise "GigLine's Calendar" (request 477, Dec 27; the
 *  older "the band app's Calendar" still names it), "your phone's calendar app" (request 477: never "native calendar"),
 *  the iPhone's or Google Calendar, or a calendar file; "your personal calendar" (the band app used personally, Rich's
 *  phrase for Personal events) names it too. Lowercase "calendar" alone fails. */
export function calendarUnqualified(text) {
  if (/GigLine|band app|band's|native|iPhone|Google|calendar file|phone's calendar/i.test(text)) return false;
  const rest = text.replace(/\btap Calendar\b/gi, '').replace(/\bCalendar at the bottom\b/g, '').replace(/\b(the )?Calendar tab\b/g, '').replace(/\bpersonal calendar\b/gi, '');
  return /calendar/i.test(rest);
}
/** Does a "Tap the X" sentence say what the X does? Tapping it closes the screen, so it must say "close", "go back" or (An announcement's X tucks it away instead: "tuck"/"hide" say so.)
 *  "back to" ("Tap the X to close this screen." Rich, Dec 14: the voice stumbles on "at the top right", so leave it out). "to finish", "to leave", "to be done" are wrong (Rich, Dec 13).
 *  Returns the problem, or ''. */
export function closeXWrong(text) {
  for (const sen of text.split(/(?<=[.?!])\s+/)) {
    if (!/\btaps? the X\b/i.test(sen)) continue;
    if (/\bto (finish|leave|be done)\b/i.test(sen)) return `"${sen}": tapping the X closes the screen; say "Tap the X to close this screen."`;
    if (!/\bclose|\bgo back\b|\bback to\b|\btuck|\bhide/i.test(sen)) return `"${sen}": say what the X does ("to close this screen", "to go back to …")`;
  }
  return '';
}
/** HARD RULE 1 (the bandleader, request 317, Dec 17; changed by request 477, Dec 27: "For the menu line delete it."): a
 *  lesson never lists or rings a menu's options. A line opens the menu (it taps the three dots, or is marked "menu": true),
 *  the menu stays on screen a moment so the viewer sees every option, and the very next line taps the one item the lesson
 *  needs. Nothing is said about the other options: the old menu line (MENU_INTRO, "You can explore the other options any
 *  time, or find lessons in Help & tutorials.") is retired and fails wherever it is said. The overview's menu tour (lines
 *  marked "menuTour": true, request 322) names what a menu holds instead of tapping straight away.
 *  A menu with a single item (its opener marked "menuOneItem": true, Dec 18) may first say what that item allows, as the
 *  contacts lesson does. The old "menuAgain" mark (request 345: the menu line once per video) no longer changes anything. */
export const MENU_INTRO = 'You can explore the other options any time, or find lessons in Help & tutorials.';
/** Lessons whose video still says the retired menu line until they are re-filmed (request 477). Each re-film removes the
 *  line from its script and its id from here; unit test TK-MENU-PENDING fails on an id whose script no longer says it. */
export const MENU_LINE_PENDING = new Set([
  'beta-invite'   // Rich's beta video, not a Help lesson (BETA-INVITE-FILM); re-filmed with the next beta change
]);
const MENU_LINE_RE = /\bexplore the other options\b/i;
export const MENU_LINE_RETIRED = 'the menu line is retired (request 477): leave the menu on screen and tap the item on the next line';
const opensMenu = (l) => l.menu === true || /\btaps?\b[^.]*\bthree dots\b/i.test(l.text);
/** id: the lesson's slug. A lesson still in MENU_LINE_PENDING (its video, not yet re-filmed, says the line) may keep it
 *  until its re-film; every other check still runs on it. */
export function menuRuleProblems(lines, id) {
  const bad = [];
  const pending = id != null && MENU_LINE_PENDING.has(id);
  lines.forEach((l, i) => {
    if (MENU_LINE_RE.test(l.text)) { if (!pending) bad.push(`${l.id}: ${MENU_LINE_RETIRED}`); return; }
    if (!opensMenu(l) || l.menuOneItem === true) return;
    const next = lines[i + 1];
    if (next && next.menuTour === true) return;
    // The menu line still in a pending script: the tap is checked on the line after it.
    const tap = next && MENU_LINE_RE.test(next.text) ? lines[i + 2] : next;
    if (!tap || !/\btaps?\b/i.test(tap.text)) bad.push(`${l.id}: opens a menu, so the next line taps the one item the lesson needs (never list the options)`);
    else if (/\b(close|closes|dismiss(es)?)\b|\bthe X\b/i.test(tap.text)) bad.push(`${tap.id}: after a menu opens, tap one of the menu's items, not close the menu`);
  });
  return bad;
}
export function checkScript(SCRIPT, id) {
  const bad = SCRIPT.retired ? [] : menuRuleProblems(SCRIPT.lines, id);
  // The viewer is whoever the opener is said to (the first line's phone). On anyone else's phone the narration says
  // who does what ("Sam taps Join band."): a bare "Tap …/Type …/Pick …" there tells the viewer to do it (Dec 13).
  const viewer = (SCRIPT.lines[0] || {}).who;
  SCRIPT.lines.forEach((l) => {
    if (l.who !== viewer && l.who !== 'card') for (const sen of l.text.split(/(?<=[.?!:])\s+/)) if (/^(Tap|Type|Pick)\b/.test(sen)) bad.push(`${l.id}: "${sen}" is a bare instruction on ${l.who}'s phone (the viewer is ${viewer}): say who does it`);
    if (l.who === 'card') bad.push(`${l.id}: template 2 has no cards; say the tip over the live screen`);
    const words = l.text.split(/\s+/).filter(Boolean).length;
    if (words > T2.WORDS) bad.push(`${l.id}: ${words} words (at most ${T2.WORDS})`);
    for (const [re, w] of BANNED) if (re.test(l.text)) bad.push(`${l.id}: says "${w}"`);
    if (calendarUnqualified(l.text)) bad.push(`${l.id}: says "calendar" without saying which (GigLine's Calendar, or your phone's calendar app)`);
    const x = closeXWrong(l.text); if (x) bad.push(`${l.id}: ${x}`);
    for (const t of l.taps || []) if (!l.text.includes(t)) bad.push(`${l.id}: quotes "${t}" but doesn't say it`);
  });
  assert.deepEqual(bad, [], 'the script follows template 2');
}

/** A line's words as caption cues: lines of at most 42 characters, two lines a cue, the line's time shared by length.
 *  `ends` (optional): when each whitespace-separated word of `text` is finished being said, in seconds from `at`
 *  (words.json, via L.wordEnd). See SLOW-LINE below. */
/** Words a caption never breaks inside: every tapped label, and any the script lists in `keep` (a label said in part, or on another phone). */
export const keepWhole = (script) => [...script.lines.flatMap((x) => x.taps || []), ...(script.keep || [])];
export function captionCues(text, at, end, ends, labels = []) {
  // NAME-BREAK (remove-member review, Dec 28): a caption never breaks inside a name ("Harbor Street / Band"), a date, "From
  // Home" or "but / can't": those words are held together while the lines are made up.
  // LABEL-BREAK (invite timing review, Dec 28: "tap Create / invitation link"): nor inside the label of anything the lesson
  // taps, when it fits on one line.
  const inLabel = new Set();
  for (const lb of labels) { if (lb.length > T2.CAP_CHARS - 2) continue; for (let p = text.indexOf(lb); p >= 0; p = text.indexOf(lb, p + 1)) { const n = text.slice(0, p).split(/\s+/).length - 1; for (let q = 1; q < lb.split(/\s+/).length; q++) inLabel.add(n + q); } }
  const hold = (() => { const w = text.split(/\s+/); let out = w[0], run = w[0].length;
    for (let i = 1; i < w.length; i++) { const a = w[i - 1], b = w[i];
      const tie = inLabel.has(i) || !/[.,:;!?]$/.test(a) && ((/^[\p{Lu}]/u.test(a) && /^([\p{Lu}]|\d)/u.test(b)) || (/\d$/.test(a) && /^[AP]M\b/.test(b)) || (/^but$/i.test(a) && /(n['’]t|not)$/i.test(b.replace(/\W+$/, '')))) && run + 1 + b.length <= 26;
      run = tie ? run + 1 + b.length : b.length; out += (tie ? '\u00a0' : ' ') + b; }
    return out; })();
  const wrap = (max) => hold.split(/ +/).reduce((ls, w) => { const l = ls[ls.length - 1]; if (l && (l + ' ' + w).length <= max) ls[ls.length - 1] = l + ' ' + w; else ls.push(w); return ls; }, []);
  let lines = wrap(T2.CAP_CHARS);
  // An odd count leaves the last cue one short line (a lone "feedback." flashed for 0.6 s, Dec 16): wrap narrower so the
  // last cue is two lines too, when the words allow it.
  // The closing line, when it needs two rows, breaks after "Next:" and keeps the title whole (bandmate-busy review, Dec 29).
  const nx = /^Next: (.+)$/.exec(text);
  if (nx && lines.length === 2 && nx[1].length <= T2.CAP_CHARS) return [{ at, end, text: 'Next:\n' + nx[1] }];
  // ROW-BALANCE (change-gig review, Dec 28: "A canceled gig stays on the / band's calendar, marked" then "Canceled, and the
  // band is / told."): narrowing the wrap left uneven rows and a lone short word. The rows are now shared out as evenly as
  // the words allow, no row a single short word when there's room, a new cue starting after a comma or full stop if it can.
  // CUE-SENTENCE (stage-setlist review, Dec 29: "Published revision 2 is / chosen. Working draft" then "shows changes…"): a
  // cue doesn't end a few words into a new sentence when its rows can be shared out to end at the full stop.
  const lone = (r) => !/[ \u00a0]/.test(r) && r.length < 12;
  if (lines.length > 1 && ((lines.length > 2 && lines.length % 2) || lines.some(lone))) {
    const w = hold.split(/ +/), n = lines.length > 2 && lines.length % 2 ? lines.length + 1 : lines.length, mean = (hold.length + 1) / n - 1, best = new Map();
    const from = (k, rows) => {   // the best way to set words k… in `rows` rows: { cost, ls }
      if (k === w.length || !rows) return k === w.length && !rows ? { cost: 0, ls: [] } : null;
      const key = k + ':' + rows; if (best.has(key)) return best.get(key);
      let b = null;
      for (let e = k + 1; e <= w.length; e++) {
        const row = w.slice(k, e).join(' '); if (row.length > T2.CAP_CHARS) break;
        const rest = from(e, rows - 1); if (!rest) continue;
        const cueEnds = (n - rows) % T2.CAP_LINES === T2.CAP_LINES - 1 && rows > 1;
        const cost = (row.length - mean) ** 2 + (lone(row) ? 1000 : 0) + (cueEnds && !/[.,:;!?]$/.test(row) ? 40 : 0) + (cueEnds && /[.!?] /.test(row) && !/[.!?]$/.test(row) ? 400 : 0) + rest.cost;
        if (!b || cost < b.cost) b = { cost, ls: [row, ...rest.ls] };
      }
      best.set(key, b); return b;
    };
    const even = from(0, n); if (even) lines = even.ls;
  }
  const groups = []; for (let i = 0; i < lines.length; i += T2.CAP_LINES) groups.push(lines.slice(i, i + T2.CAP_LINES).join('\n').replace(/\u00a0/g, ' '));
  const total = groups.reduce((n, g) => n + g.length, 0); let t = at;
  const cues = groups.map((g, i) => { const e = i === groups.length - 1 ? end : t + (end - at) * g.length / total; const c = { at: t, end: e, text: g }; t = e; return c; });
  // SLOW-LINE (pay review, Dec 23): a cue leaves after CUE_MAX (6 s), and the split above goes by length only, so a short
  // but slowly said line ("Each share comes to $200. Sam gets $300, and Rosa gets $150 flat.": 66 characters, 7.24 s)
  // lost its last words' caption ("$150 flat" is said at 6.87–7.24 s). When the measured word ends show a word said
  // after its cue would be cut off, the line is re-cut at word boundaries, timed by those ends; lines that fit keep
  // their cues exactly.
  const words = text.split(/\s+/).filter(Boolean);
  if (!Array.isArray(ends) || ends.length !== words.length || ends.some((e) => typeof e !== 'number')) return cues;
  let k = 0;
  const loses = cues.some((c) => { k += c.text.split(/\s+/).filter(Boolean).length; return c.end - c.at > T2.CUE_MAX + 1e-6 && at + ends[k - 1] > c.at + T2.CUE_MAX + 1e-6; });
  return loses ? slowCues(words, ends.map((e) => at + e), at, end) : cues;
}
/** SLOW-LINE: cues of whole words, each at most 2 lines of 42 characters and CUE_MAX on screen, each shown from the end of
 *  the word before it until its own last word is said (the last until the line's end, capped). Prefers whole wrapped
 *  rows (one-row cues are fine), then the fewest words moved, so every cue is at least CUE_MIN where the speech allows. */
function slowCues(words, endAt, at, end) {
  const rows = (ws) => ws.reduce((ls, w) => { const l = ls[ls.length - 1]; if (l && (l + ' ' + w).length <= T2.CAP_CHARS) ls[ls.length - 1] = l + ' ' + w; else ls.push(w); return ls; }, []);
  const n = words.length, eps = 1e-6;
  // Cut points: index of the first word of each cue. Greedy: each cue takes as many words as fit its rows and the cap,
  // ending where possible at a row break of the line's own wrap.
  const lineRows = rows(words), rowEnd = new Set(); let w = 0; for (const r of lineRows) { w += r.split(' ').length; rowEnd.add(w); }
  const starts = [0];
  for (let i = 0; i < n;) {
    const s = i ? endAt[i - 1] : at; let j = i;
    while (j < n && rows(words.slice(i, j + 1)).length <= T2.CAP_LINES && endAt[j] - s <= T2.CUE_MAX + eps) j++;
    if (j === i) j = i + 1;   // one word said for longer than CUE_MAX: shown alone (the cap below ends it)
    if (j < n) { for (let b = j; b > i; b--) if (rowEnd.has(b)) { j = b; break; } starts.push(j); }
    i = j;
  }
  const build = () => starts.map((a, c) => {
    const b = c + 1 < starts.length ? starts[c + 1] : n, s = a ? endAt[a - 1] : at;
    const e = c + 1 < starts.length ? endAt[b - 1] : Math.max(endAt[n - 1], Math.min(end, s + T2.CUE_MAX));
    return { at: s, end: e, text: rows(words.slice(a, b)).join('\n') };
  });
  // A cue under CUE_MIN takes words from the cue before it, while that one stays at least CUE_MIN.
  for (let c = starts.length - 1; c >= 1; c--) {
    let cs = build();
    while (cs[c].end - cs[c].at < T2.CUE_MIN - eps && starts[c] - 1 > starts[c - 1]) {
      starts[c]--; const t = build();
      if (t[c - 1].end - t[c - 1].at < T2.CUE_MIN - eps || t[c].end - t[c].at > T2.CUE_MAX + eps || t[c].text.split('\n').length > T2.CAP_LINES) { starts[c]++; break; }
      cs = t;
    }
  }
  return build();
}
/** Every cue: at most 2 lines of at most 42 characters, on screen 1.5–6 s. */
export function checkCaptions(cues) {
  const bad = [];
  for (const c of cues) {
    const ls = c.text.split('\n'), d = c.end - c.at;
    if (ls.length > T2.CAP_LINES || ls.some((l) => l.length > T2.CAP_CHARS)) bad.push(`"${c.text}": more than ${T2.CAP_LINES} lines or ${T2.CAP_CHARS} characters a line`);
    if (d < T2.CUE_MIN - 1e-6 || d > T2.CUE_MAX + 1e-6) bad.push(`"${c.text}": ${d.toFixed(2)} s on screen (${T2.CUE_MIN}–${T2.CUE_MAX})`);
  }
  assert.deepEqual(bad, [], 'the captions follow template 2');
}

export const ART = path.join(SAMPLES, 'overview', 'art');
/** Off camera, through the app's own pickers: Harbor Street Band's logo (a round badge) and its Home band photo, so
 *  every Home and tab header on camera shows the band's own art. The files are handed to the picker (setInputFiles),
 *  and the logo's size slider is set directly; a musician picks a file and drags the slider. */
export async function bandArt(J, page) {
  await J.openTab(page, 'home', '#oot-home-logo');
  await page.click('#oot-home-logo .oot-logo-add, #oot-home-logo .oot-logo-edit');
  await mediaLogo(page, path.join(ART, 'harbor-street-logo.png'), { round: true, size: 0.7 });
  await page.click('#oot-media .med-save');
  await waitForToast(page, (t) => t.text === 'Band logo saved');
  await page.click('#oot-home-photo .oot-home-photo-add');
  await page.waitForSelector('#oot-media[data-slot="home"]');
  await mediaPick(page, path.join(ART, 'harbor-street-stage.jpg'));
  await mediaFill(page);   // as before MEDIA-SHEET-SIMPLE: the photo fills Home's frame
  await page.click('#oot-media .med-save');
  await waitForToast(page, (t) => t.text.startsWith('Band photo saved'));
  await page.waitForSelector('#oot-home-photo img.oot-home-photo-img');
  await page.waitForSelector('#oot-band-logo', { state: 'attached' });
  // The "saved" toast runs out by itself before anything is filmed.
  if (RECORD) await page.waitForFunction(() => { const t = document.getElementById('app-toast'); const c = t && getComputedStyle(t); return !t || c.display === 'none' || c.visibility === 'hidden' || c.opacity === '0' || !t.isConnected; }, null, { timeout: 15000 }).catch(() => {});
}

/** The cast's own profile photos (the bandleader's pictures, Dec 12), so no bubble on Mates or Chat is empty.
 *  harborStreet adds them for the five members; a test that brings in Rosa (the sub) calls myPhoto(J, page, 'rosa') on her phone. */
export const PORTRAITS = { pat: 'pat-portrait.jpg', sam: 'sam-portrait.jpg', ed: 'ed-portrait.jpg', jo: 'jo-portrait.jpg', dana: 'dana-portrait.jpg', rosa: 'rosa-portrait.jpg' };
/** Off camera, the way a musician does it on their own phone: Mates ⋮ → My profile photo → choose a photo → Save. */
export async function myPhoto(J, page, k) {
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  await page.click('#band-roster-menu-btn');
  await page.click('#band-roster-action-sheet .rm-photo');
  await page.waitForSelector('#oot-media .med-file-any', { state: 'attached' });
  await page.setInputFiles('#oot-media .med-file-any', path.join(ART, PORTRAITS[k]));
  await page.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await page.click('#oot-media .med-save');
  await page.waitForSelector('#oot-media', { state: 'detached' });
  // Mates then shows "How your bandmates see you" (BANDVIEW) until Done; a person reads it and taps Done.
  const done = page.locator('#oot-bv-card .oot-bv-done');
  await done.waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
  if (await done.count()) { await done.click(); await page.waitForSelector('#oot-bv-card', { state: 'detached' }).catch(() => {}); }
  await J.openTab(page, 'home', '#home-menu-btn');
}

/** Harbor Street Band with all five people (each with their profile photo), off camera, through the app's own sign-up and invitations: Pat starts the
 *  band; Sam (on the phone passed in) and Ed, Jo and Dana (on phones closed straight after) join by their links.
 *  opts.noArt: no logo or band photo yet. */
export async function harborStreet(J, pat, sam, opts = {}) {
  await J.startBand(pat, CAST.pat.name, CAST.pat.email, BAND);
  if (!opts.noArt) await bandArt(J, pat.page);   // noArt: a brand-new band's Home, with its Add buttons (band-look)
  await myPhoto(J, pat.page, 'pat');
  for (const k of ['sam', 'ed', 'jo', 'dana']) {
    const link = await J.inviteLink(pat.page);
    const s = k === 'sam' ? sam : await J.phone('cast-' + k, [], opts.init || null, CTX2);
    await freshenInvites();   // INVITE-CLOCK: awaited here, so the 1 s poll can't miss an invitation joined right away
    await J.join(s, link, CAST[k].name, CAST[k].email, BAND);
    if (PORTRAITS[k]) await myPhoto(J, s.page, k);
    if (k !== 'sam') await s.ctx.close();
  }
  await setInstruments(J, pat.page);
}

/** What each of the cast plays: shown under their name on Mates (MATES-INSTRUMENT). */
export const INSTRUMENTS = { 'Pat Rivera': 'Guitar & vocals', 'Sam Okafor': 'Bass', 'Ed Brooks': 'Drums', 'Jo Marsh': 'Keys', 'Dana Reyes': 'Saxophone', 'Rosa Diaz': 'Bass' };
/** Off camera, the way a bandleader does it: Mates → a bandmate's ⋮ → Edit name & instrument → Save, for each
 *  member listed (by default everyone on Mates who is in INSTRUMENTS), then back to Home. */
export async function setInstruments(J, page, names = null) {
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  for (const [name, inst] of Object.entries(INSTRUMENTS)) {
    if (names && !names.includes(name)) continue;
    const row = page.locator('#ml [data-mid]', { hasText: name }).first();
    if (!names && !(await row.count())) continue;
    await row.waitFor({ state: 'visible', timeout: 15000 });
    await row.locator('.oot-pop-kebab').click();
    await page.click('.cal-ev-menu .mbr-edit');
    await page.fill('#oot-mbr-edit .me-inst', inst);
    await page.click('#oot-mbr-edit .me-save');
    await waitForToast(page, (t) => t.text.includes('· ' + inst));
    await page.waitForSelector('#oot-mbr-edit', { state: 'detached' }).catch(() => {});
    // A screen closed here that was opened from a ⋮ brings that ⋮ back at once (MENU-RETURN-FLASH): its ×.
    await page.waitForTimeout(150);
    for (let i = 0; i < 3 && await page.locator('.oot-action-backdrop[data-oot-returned] .songs-sheet-x').count(); i++) await page.locator('.oot-action-backdrop[data-oot-returned] .songs-sheet-x').first().click();
  }
  await J.openTab(page, 'home', '#home-menu-btn');
}

/** Is the file's moov atom ahead of its mdat (+faststart)? */
export function fastStart(file) {
  const b = fs.readFileSync(file); let i = 0;
  while (i + 8 <= b.length) { const size = b.readUInt32BE(i), type = b.toString('latin1', i + 4, i + 8); if (type === 'moov') return true; if (type === 'mdat') return false; if (size < 8) return false; i += size; }
  return false;
}
const probe = (file) => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height,r_frame_rate:format=duration', '-of', 'json', file], { encoding: 'utf8' }));
/** ffmpeg's zoompan for the zooms in one segment (times relative to the segment), or '' for none. */
function zoomFilter(zs) {
  if (!zs.length) return '';
  const r = (x) => x.toFixed(3), ramp = 0.4;
  const Z = '1' + zs.map((z) => `+${z.z - 1}*clip(min((it-${r(z.a)})/${ramp}\\,(${r(z.b + ramp)}-it)/${ramp})\\,0\\,1)`).join('');
  const pick = (k, dflt) => zs.reduceRight((acc, z) => `if(between(it\\,${r(z.a)}\\,${r(z.b + ramp)})\\,${Math.round(z[k] * 2)}\\,${acc})`, dflt);
  return `,zoompan=z='${Z}':x='max(0\\,min(iw-iw/zoom\\,${pick('cx', 'iw/2')}-iw/zoom/2))':y='max(0\\,min(ih-ih/zoom\\,${pick('cy', 'ih/2')}-ih/zoom/2))':d=1:s=${T2.W}x${T2.PHONE_H}:fps=${T2.FPS}`;
}

/** Cut a template-2 lesson: phone segments in story order, each under its whose-phone badge, zooms applied; the .vtt
 *  in short cues; narration mixed in when there is some; a poster; then the format is checked. Returns the summary. */
/** The start times (s) of each run of frames showing the VIDEO-DRIFT marker in a raw phone recording: the mean of
 *  the top-left square, in YUV, is magenta (U and V both high; the app never paints that corner magenta). */
/** K, in the picture itself: is a tap's gold ring drawn round (x, y) in this frame? (rgb: 3 bytes a pixel; the ring is
 *  52 px across and grows to 88.) The page can have dropped a mark that the recording still shows (musicians, Dec 29). */
export function tapMarkIn(rgb, w, h, x, y) {
  const warm = (px, py) => { const i = 3 * (Math.round(py) * w + Math.round(px)); return px < 0 || py < 0 || px > w - 1 || py > h - 1 ? null : rgb[i] - rgb[i + 2]; };
  for (let r = 22; r <= 46; r += 1) {
    let n = 0, hit = 0;
    for (let k = 0; k < 72; k++) { const c = Math.cos(k * Math.PI / 36), s = Math.sin(k * Math.PI / 36), on = warm(x + r * c, y + r * s), out = warm(x + (r + 6) * c, y + (r + 6) * s);
      if (on == null || out == null) continue; n++; if (on > 45 && on - out > 25) hit++; }
    if (n >= 24 && hit / n >= 0.75) return r;
  }
  return 0;
}
/** Each kept segment's first frame, read from the phone's own recording, at the place of the last tap before it. */
export function firstFrameMarks(plan, src) {
  const { width: w, height: h } = CTX2.viewport, out = [];
  let off = 0;
  for (const g of plan) {
    if (g.lastTap && src[g.who]) {
      const r = spawnSync('ffmpeg', ['-v', 'error', '-ss', String(Math.max(0, g.s + 0.02)), '-i', src[g.who], '-frames:v', '1', '-vf', `scale=${w}:${h}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 26 });
      if (r.stdout && r.stdout.length >= w * h * 3 && tapMarkIn(r.stdout, w, h, g.lastTap.x, g.lastTap.y)) out.push(`K MARK-AT-START ${g.who} at film ${off.toFixed(1)} s: the recording's first frame shows the mark of a tap made before the scene (cleanScreen(page), then 0.6 s, before R.seg.start)`);
    }
    off += g.e - g.s;
  }
  return out;
}
export function markerTimes(file) {
  const half = Math.round(ANCHOR_PX / 2);
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-vf', `crop=${half}:${half}:2:2,showinfo`, '-an', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 28 });
  // Hits within ANCHOR_MS + 0.2 s of a run's start are the same marker (Dec 17: a busy recorder showed one marker as
  // two flashes 0.4 s apart in the overview take; real markers are seconds apart).
  const runs = []; let on = false, last = -9;
  for (const line of String(r.stderr).split('\n')) {
    const t = /pts_time:\s*([\d.]+)/.exec(line), m = /mean:\[(\d+) (\d+) (\d+)\]/.exec(line);
    if (!t || !m) continue;
    const hit = Number(m[2]) > 180 && Number(m[3]) > 180, at = Number(t[1]);
    if (hit && !on && at - last > ANCHOR_MS / 1000 + 0.2) { runs.push(at); last = at; }
    on = hit;
  }
  return runs;
}
/** SPLASH-PREROLL (cancel-invite take-2 frame review, Dec 24): the app's big gold opening screen showed at full strength
 *  at the start of Lee's section, then faded over the page. NO-SPLASH compares the cut with the phone's own recording,
 *  so it can't see something the app itself drew. Each segment's start reads the page (seg.start): the opening screen
 *  must have left it (it goes 0.5 s after its fade starts) at least the 0.5 s pre-roll before. → the problems, or []. */
export const SPLASH_PREROLL_MS = 500;
export function splashProblems(plan) {
  const out = [];
  plan.forEach((g, i) => {
    const r = g.splash;
    if (!r) return;
    // A phone's first segment starts in the cut only once its start marker has gone (cut2), so it has no pre-roll.
    if (r.up) out.push(`section ${i} (${g.who}): the app's opening screen is still up as it starts`);
    else if (!g.startMark && r.ago != null && r.ago < SPLASH_PREROLL_MS) out.push(`section ${i} (${g.who}): the app's opening screen left only ${r.ago} ms before it starts (its fade shows in the ${SPLASH_PREROLL_MS} ms pre-roll)`);
  });
  return out;
}
/** Seconds from the last sound louder than -45 dB to the file's end (null: no sound at all). */
export function audioTail(file) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'silencedetect=noise=-45dB:d=0.2', '-vn', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const dur = Number(probe(file).format.duration), txt = r.stderr || '';
  const starts = [...txt.matchAll(/silence_start: ([\d.]+)/g)].map((m) => +m[1]), ends = [...txt.matchAll(/silence_end: ([\d.]+)/g)].map((m) => +m[1]);
  if (!starts.length) return 0;
  const s = starts[starts.length - 1];
  if (ends.length >= starts.length && ends[ends.length - 1] < dur - 0.1) return 0;   // sound up to the end
  return s <= 0.01 ? null : dur - s;
}
export function cut2(L, src, cues, plan, zooms = []) {
  // VIDEO-DRIFT (Dec 13): on a busy machine a phone's recording drops frames, and the raw .webm also gets a tail pad
  // while the phones close, so its length says nothing. The cut assumes webm time == phone-clock time; if they part,
  // every line lands late or early (a 7 s drift put Mates on screen before "From Home, tap Mates."). Each phone flashed
  // a marker at the start of its first segment and after every segment's end, at logged phone-clock times; here each
  // is found in the raw recording.
  //   - 2+ markers whose offsets (found − logged) agree within 0.3 s: frames were lost before the footage (off-camera
  //     setup), not during it. That phone's segments and cues are shifted by the mean offset: VIDEO-OFFSET.
  //   - offsets that disagree by more than 0.3 s: real drift during the footage. Fail.
  //   - a single marker: it must be within 1 s.
  // Then no marker may show inside the footage (0.3 s margin at each edge).
  cues = cues.map((c) => ({ ...c }));
  // TAKE-QA G (book-gig review, Dec 27): a line that rings something has its ring up as it starts.
  { const rl = ringLateProblems(L.__qaC, cues, L.dur); for (const x of rl) console.log('# ' + x); takeCheck(rl, `TAKE-QA ${L.slug}: a line's ring comes late (tutorial-qa.mjs G)`); }
  { const rl = ringLostProblems(L.__qaC, L.__ringAsks, cues, L.spoken || L.dur); for (const x of rl) console.log('# ' + x); takeCheck(rl, `TAKE-QA ${L.slug}: a ring asked for doesn't show to its line's end (tutorial-qa.mjs Z RING-LOST)`); }
  for (const [who, f] of Object.entries(src)) {
    const mine = plan.filter((g) => g.who === who);
    if (!mine.length) continue;
    const marks = (ANCHORS[who] || []).slice().sort((a, b) => a.t - b.t);
    assert.ok(marks.every((m) => typeof m.t === 'number'), `VIDEO-DRIFT ${who}: a marker was never painted (the phone closed too soon after its last segment?)`);
    const got = markerTimes(f);
    console.log(`# VIDEO-DRIFT ${L.slug} ${who}: markers logged at ${marks.map((m) => m.t.toFixed(2)).join(', ')} s; found in the recording at ${got.map((t) => t.toFixed(2)).join(', ')} s`);
    assert.equal(got.length, marks.length, `VIDEO-DRIFT ${who}: ${marks.length} marker(s) flashed, ${got.length} found in the recording`);
    for (const m of marks.filter((x) => x.kind === 'end')) assert.ok(m.t - m.e >= ANCHOR_GAP_MS / 1000 - 0.02, `VIDEO-DRIFT ${who}: a marker was painted ${(m.t - m.e).toFixed(2)} s after its segment ended (at least ${ANCHOR_GAP_MS} ms expected)`);
    const offs = marks.map((m, k) => got[k] - m.t);
    let shift = 0;
    if (offs.length >= 2) {
      const spread = Math.max(...offs) - Math.min(...offs);
      assert.ok(spread <= 0.3, `VIDEO-DRIFT ${who}: the markers are ${offs.map((o) => o.toFixed(2)).join(', ')} s off (spread ${spread.toFixed(2)} s): frames were dropped during the footage (machine too busy), so the lines would not land on what they name. Record again.`);
      shift = offs.reduce((a, b) => a + b, 0) / offs.length;
      console.log(`# VIDEO-OFFSET ${who}: shifted ${shift.toFixed(2)} s (markers agree)`);
    } else {
      assert.ok(Math.abs(offs[0]) <= 1, `VIDEO-DRIFT ${who}: the marker is ${offs[0].toFixed(2)} s off in the recording: frames were dropped (machine too busy). Record again.`);
    }
    // The first segment starts once its start marker is gone (the first line is said after the screen's hold).
    for (const g of mine) {
      if (g.startMark && typeof g.startMark.off === 'number') {
        const from = g.startMark.off + 0.1;
        const first = cues.filter((c) => c.who === who && c.t >= g.s && c.t < g.e).map((c) => c.t).sort((a, b) => a - b)[0];
        assert.ok(first === undefined || first >= from + 0.3, `VIDEO-DRIFT ${who}: the first line comes ${(first - g.startMark.t).toFixed(2)} s after the segment's start marker; hold the screen ~1.2 s (P.hold) after R.seg.start before the first line`);
        g.s = Math.max(g.s, from);
      }
    }
    if (shift) {
      for (const x of L.__tapRaw || []) if (x.who === who) x.t += shift;
      for (const g of mine) { g.s += shift; g.e += shift; for (const b of g.badges || []) b.t += shift; }
      for (const c of cues) if (c.who === who) c.t += shift;
      // TAKE-QA's log is in the phone's clock too: unshifted, a phone that lost frames before its footage was checked at
      // the wrong seconds (profile-photo, Dec 28: 8.7 s off, three false faults, and the real footage unchecked).
      const qc = L.__qaC;
      if (qc) for (const x of qc.items.values()) if (qc.whoOf.get(x.s) === who) { x.a += shift; x.b += shift; }
      if (qc) for (const w of L.__whys || []) if (qc.whoOf.get(w.s) === who && typeof w.t === 'number') w.t += shift;
    }
    for (const g of mine) assert.ok(got.every((t) => t <= g.s + 0.3 || t >= g.e - 0.3), `VIDEO-DRIFT ${who}: a marker (at ${got.map((t) => t.toFixed(2)).join(', ')} s) is inside the footage ${g.s.toFixed(2)}–${g.e.toFixed(2)} s`);
  }
  // TAKE-QA A–D (request 480, timing review of Dec 27): nothing the reviewers flagged shows in the kept footage.
  // W RING-BRIEF fails the take from Dec 28 (sub-gig review: things named with their ring up 0.25–0.5 s): a named
  // thing's ring is up 0.7 s at least.
  { const w = ringBriefWarnings(L.__qaC, plan); for (const x of w) console.log('# ' + x); takeCheck(w, `TAKE-QA ${L.slug}: a ring is up under 0.7 s (W)`); }
  // J MENU-SEEN (musicians review, Dec 29): a menu's choices are seen before a ring dims them (HARD RULE 1).
  { const ms = menuSeenProblems(L.__qaC, plan); for (const x of ms) console.log('# ' + x); takeCheck(ms, `TAKE-QA ${L.slug}: a menu is dimmed before its choices are seen (J)`); }
  { const mk = [...markProblems(L.__qaC, plan), ...firstFrameMarks(plan, src)]; for (const x of mk) console.log('# ' + x); takeCheck(mk, `TAKE-QA ${L.slug}: a scene opens with an off-camera tap's mark (K)`); }
  { const qp = qaProblems(L.__qaC, plan); for (const x of qp) console.log('# ' + x); takeCheck(qp, `TAKE-QA ${L.slug}: the kept footage shows a fault (tutorial-qa.mjs)`); }
  // Dec 28 (change-role and cancel-invite failed review): a save the app answers with its note is cut to its result or
  // excused (S), and the line telling its result rings something (R).
  for (const w of L.__whys || []) console.log(`# SAVE-EXCUSED ${L.slug} ${w.why}`);
  for (const [id, why] of Object.entries(L.__noRing || {})) console.log(`# RESULT-RING-EXCUSED ${L.slug} ${id}: ${why}`);
  // Both are worked out and printed before either fails the take, so one run lists every fault.
  const us = unarmedSaveProblems(L.__qaC, plan, L.__whys || []), rr = resultRingProblems(L.__qaC, cues.filter((c) => !(L.__noRing || {})[c.id]), L.dur);
  for (const x of [...us, ...rr]) console.log('# ' + x);
  takeCheck([...us, ...rr], `TAKE-QA ${L.slug}: a save isn't cut to its result (S) or a result line rings nothing (R) (tutorial-qa.mjs)`);
  // Z NO-RING (remove-member timing review, Dec 28: 8 s about Jo's bands over a still screen with nothing ringed).
  { const nr = noRingProblems(L.__qaC, cues, L.spoken || L.dur, (id) => L.LINE[id].text, L.__noRing || {}); for (const x of nr) console.log('# ' + x); takeCheck(nr, `TAKE-QA ${L.slug}: a line names something with nothing ringed (Z)`); }
  // OOT_TUTORIAL_KEEPCUT=1 with a trial folder (OOT_TUTORIAL_OUT): the faulty trial is still cut, so its frames can be
  // looked at. It never reaches tutorials/, and the faults stay listed above.
  if (LISTALL && process.env.OOT_TUTORIAL_KEEPCUT === '1' && process.env.OOT_TUTORIAL_OUT) console.log(`# LISTALL ${L.slug}: ${listed.length} fault(s); the trial is cut anyway`);
  else if (LISTALL) assert.deepEqual(listed, [], `TAKE-QA ${L.slug}: faults listed above (LISTALL)`);
  // NO-ZOOM (Rich, Dec 12): "no zooming like that". The screen is never zoomed; the whole phone stays in view.
  if (zooms.length) console.log(`NO-ZOOM ${L.slug}: ignoring ${zooms.length} zoom(s)`);
  zooms = [];
  const { OUT, LINE, dur, VID, VOICES, NARR, slug } = L; const spoken = L.spoken || dur;
  assert.ok(plan.every((g) => !g.card), 'template 2 has no cards');
  assert.deepEqual(splashProblems(plan), [], `SPLASH-PREROLL ${slug}: wait for #oot-splash to be detached, and ~0.7 s more, before R.seg.start`);
  fs.mkdirSync(OUT, { recursive: true });
  let off = 0;
  // SOFT-FRAMES: the recorder's blurred frames are left out of the cut (tutorial-soft.mjs).
  const soft = Object.fromEntries([...new Set(plan.map((g) => g.who))].map((who) => [who, softFrames(src[who])]));
  plan.forEach((g, i) => {
    g.name = 's' + i + '.mp4'; g.off = off; g.s = Math.max(0, g.s); g.len = g.e - g.s;
    const who = CAST[g.who];
    const zs = zooms.filter((z) => z.who === g.who && z.b > g.s && z.a < g.e).map((z) => ({ ...z, a: z.a - g.s, b: z.b - g.s }));
    // The badge: CAST's, or a BADGE-OVERRIDE from its moment on (section time), each in its role's colours.
    const looks = [{ a: 0, text: who.badge }].concat((g.badges || []).map((b) => ({ a: Math.max(0, b.t - g.s), text: b.text })));
    const badge = looks.map((k, j) => {
      if (!k.text) return null;   // BADGE-OVERRIDE '' (Dec 18): no badge, e.g. over the overview's full-screen GigLine logo
      const role = k.text.split(' ')[0], look = Object.values(CAST).find((c) => c.badge.split(' ')[0] === role) || who;
      const lf = path.join(VID, 'badge' + i + '-' + j + '.txt'); fs.writeFileSync(lf, k.text);
      const b = j + 1 < looks.length ? looks[j + 1].a : null;
      const when = looks.length > 1 ? `:enable='${b == null ? `gte(t,${k.a.toFixed(2)})` : `between(t,${k.a.toFixed(2)},${(b - 0.001).toFixed(3)})`}'` : '';
      return `drawtext=fontfile=${FONT}:textfile=${lf}:fontcolor=${look.ink}:fontsize=32:box=1:boxcolor=${look.bg}:boxborderw=12:x=(w-text_w)/2:y=(${T2.BAR}-text_h)/2${when}`;
    }).filter(Boolean).join(',');
    // NO-SPLASH (Rich, Dec 13): no big whose-phone banner when the phone changes; the badge at the top already says
    // whose phone it is (the Dec 12 WHOSE-PHONE splash is gone). Checked on the file below.
    ff(['-ss', String(g.s), '-to', String(g.e), '-i', src[g.who], '-an', '-vf', `${withoutSoft(soft[g.who], g.s, g.e)}fps=${T2.FPS}:start_time=0,tpad=stop_mode=clone:stop=6,scale=${T2.W}:${T2.PHONE_H}:flags=lanczos${zoomFilter(zs)},pad=${T2.W}:${T2.H}:0:${T2.BAR}:0x0a1020${badge ? ',' + badge : ''}`, '-r', String(T2.FPS), '-frames:v', String(sectionFrames(g.off, g.len, T2.FPS)), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'slow', path.join(VID, g.name)]);
    const got = Number(probe(path.join(VID, g.name)).format.duration);
    assert.ok(got > g.len - 1, `${g.who}'s section ${i} (${g.s.toFixed(1)}–${g.e.toFixed(1)} s) is ${got || 0} s long: the phone's recording doesn't reach it`);
    g.zooms = zs.length; off += g.len;
  });
  fs.writeFileSync(path.join(VID, 'list.txt'), plan.map((x) => `file '${x.name}'`).join('\n'));
  const silent = path.join(VID, 'silent.mp4');
  ff(['-f', 'concat', '-safe', '0', '-i', path.join(VID, 'list.txt'), '-c', 'copy', silent]);
  { const got = Number(probe(silent).format.duration); console.log(`# SECTION-TIME ${slug}: ${plan.length} sections, ${got.toFixed(2)} s on film, ${off.toFixed(2)} s by the clock`);
    assert.ok(Math.abs(got - off) < 0.07, `SECTION-TIME ${slug}: the picture is ${(got - off).toFixed(2)} s off the times the voice is laid to`); }
  const timed = [];
  for (const c of cues) { const g = plan.find((x) => x.who === c.who && c.t >= x.s && c.t < x.e); if (g) timed.push({ id: c.id, at: g.off + (c.t - g.s) }); }
  timed.sort((a, b) => a.at - b.at);
  assert.ok(timed.length && timed[0].at <= 4, 'the hook is said in the first 4 s');
  // NO-OVERLAP (Dec 13): each line's whole clip must end before the next line starts (0.05 s tolerance), and the
  // last before the video ends. Lines are mixed at their cue times and the mix doesn't stop a clip early, so a line said
  // while the one before is still playing puts two voices on top of each other (build-setlist: ~3 s of both).
  // A failure here means the test moved on too soon after a line: add P.settle (or until) before the next R.say.
  const OVERLAP_TOL = 0.05;
  const over = timed.map((c, i) => ({ c, end: c.at + Math.min(dur(c.id), spoken(c.id) + 0.12),   // a clip's quiet tail may run under the next line; its words may not
    next: i + 1 < timed.length ? timed[i + 1] : null }))
    .filter(({ end, next }) => end > (next ? next.at : off) + OVERLAP_TOL)
    .map(({ c, end, next }) => `${c.id} (${c.at.toFixed(2)}–${end.toFixed(2)} s) runs ${(end - (next ? next.at : off)).toFixed(2)} s into ${next ? next.id + ' at ' + next.at.toFixed(2) + ' s' : 'the end of the video'}`);
  assert.deepEqual(over, [], `NO-OVERLAP ${slug}: two lines would play at once`);
  console.log(`# NO-OVERLAP ${slug}: ${timed.length} lines, none overlaps (tolerance ${OVERLAP_TOL} s)`);
  quietReport(slug, timed, spoken, off, 'the cut');
  timed.forEach((c, i) => { c.end = Math.min(i + 1 < timed.length ? timed[i + 1].at - 0.05 : off, c.at + dur(c.id) + 0.6); });
  // UP-NEXT (Rich, Dec 12): "Next: …" is also shown, in a designed card over the last screen, so it registers by eye as well as ear.
  const nextCue = timed.find((c) => /^Next:\s*/.test(LINE[c.id].text));
  if (nextCue) {
    const title = wrap(LINE[nextCue.id].text.replace(/^Next:\s*/, '').replace(/\.$/, ''), 22);
    // UP-NEXT-B (Rich, Dec 12): a designed card (gold gradient, navy Russo One), rendered once as a PNG and faded in.
    // UP-NEXT-AT (phone-calendar timing review, Dec 29: the card cut through the last row of a list): a lesson whose last
    // screen has its content where the card goes sets L.upNextAt (a fraction of the height) to put it in empty space.
    const card = path.join(VID, 'upnext-card.png'), by = Math.round(T2.H * (L.upNextAt || 0.36)), t0 = nextCue.at;
    execFileSync(process.execPath, [path.join(REPO_ROOT, 'tools/tutorials/upnext-card.cjs'), title, card, String(T2.W - 100)], { stdio: 'pipe' });
    const withNext = path.join(VID, 'silent-next.mp4');
    ff(['-i', silent, '-loop', '1', '-i', card, '-filter_complex',
      `[1:v]format=rgba,fade=t=in:st=${t0.toFixed(2)}:d=0.3:alpha=1[c];[0:v][c]overlay=x=20:y=${by - 10}:shortest=1:enable='gte(t,${t0.toFixed(2)})'`,
      '-r', String(T2.FPS), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'slow', withNext]);
    fs.renameSync(withNext, silent);
  }
  // SLOW-LINE: each word's measured end (words.json), so a slowly said line's caption is cut by when its words are said.
  // TAP-ALIGN (tutorial-align.mjs): each tap's line is moved so its last word ends as the tap's mark shows on the film.
  // Measured on a first mix, whose loudness is the finished film's.
  const mixTo = (video, to) => { const v = VOICES[0], ins = [], parts = [];
    timed.forEach((c, i) => { ins.push('-i', path.join(NARR, v, c.id + '.wav')); const ms = Math.round(c.at * 1000); parts.push(`[${i + 1}:a]adelay=${ms}|${ms},aresample=44100[a${i}]`); });
    const mix = parts.join(';') + ';' + timed.map((_, i) => `[a${i}]`).join('') + `amix=inputs=${timed.length}:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=44100,apad[a]`;
    ff(['-i', video, ...ins, '-filter_complex', mix, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', to]); };
  const namedTaps = (L.__tapRaw || []).filter((x) => !x.free).map((x) => { const g = plan.find((y) => y.who === x.who && x.t >= y.s - 0.1 && x.t < y.e + 0.3); return g ? { line: x.line, t: g.off + Math.min(x.t, g.e) - g.s } : null; }).filter(Boolean);
  // Y: taps pressed straight on the page (eight on a beat) have no TAP-TIME; their lines are aligned and checked as well.
  if (VOICES.length && L.__qaC) {
    const presses = [...L.__qaC.items.values()].filter((x) => x.k === 'press').map((x) => { const who = L.__qaC.whoOf.get(x.s), g = plan.find((y) => y.who === who && x.a >= y.s - 0.1 && x.a < y.e + 0.3); return g ? g.off + Math.min(x.a, g.e) - g.s : null; }).filter((x) => x != null);
    const more = untimedTaps(timed, new Set((L.__tapRaw || []).map((x) => x.line)), presses, (id) => LINE[id].text, (c) => c.at + spoken(c.id));
    if (more.length) console.log(`# TAP-UNTIMED ${slug} ${more.map((x) => x.line + ' ' + x.t.toFixed(2)).join(', ')}`);
    namedTaps.push(...more);
    for (const x of namedTaps) if ((L.tapUnder || {})[x.line]) { x.under = L.tapUnder[x.line]; console.log(`# TAP-UNDER ${slug} ${x.line}: its mark is looked for below ${x.under} px (the screen flashes above)`); }
  }
  if (VOICES.length && namedTaps.length) {
    const first = path.join(VID, 'first-mix.mp4'); mixTo(silent, first);
    const sh = tapShifts(timed, measureTaps(first, timed, namedTaps, dur), (c) => c.at + spoken(c.id));
    for (const c of timed) if (sh[c.id]) { c.at += sh[c.id]; c.end += sh[c.id]; }
    timed.forEach((c, i) => { if (i + 1 < timed.length) c.end = Math.min(c.end, timed[i + 1].at - 0.05); });
    console.log(`# TAP-ALIGN ${slug}: ${JSON.stringify(sh)}`);
    // FAILED-KEEP (Dec 29): a re-cut of a take that failed F is checked by F again, at the same limit, with each tap
    // measured against its line as moved here (and by LATE-TAP on the finished film below).
    if (L.__refTaps) { const f = tapProblems(L.__refTaps.map((t) => ({ ...t, d: t.d - (sh[t.line] || 0) }))); for (const x of f) console.log('# ' + x); takeCheck(f, `TAKE-QA ${slug} F (re-cut of a failed take): every narrated tap lands within 0.15 s of its line's last word`); }
  } else if (L.__refTaps) takeCheck(['F: a failed take can only be re-cut when its taps can be aligned (voices and named taps)'], `TAKE-QA ${slug} F (re-cut)`);
  const endsOf = (id) => { if (!L.wordEnd) return null; const t = LINE[id].text, r = []; for (const m of t.matchAll(/\S+/g)) r.push(L.wordEnd(id, m.index + m[0].length)); return r.every((e) => typeof e === 'number') ? r : null; };
  const caps = timed.flatMap((c) => captionCues(LINE[c.id].text, c.at, c.end, endsOf(c.id), keepWhole(L.SCRIPT)));
  for (const c of caps) if (c.end - c.at > T2.CUE_MAX) c.end = c.at + T2.CUE_MAX;   // a long pause: the cue leaves after 6 s
  checkCaptions(caps);
  fs.writeFileSync(path.join(OUT, slug + '.vtt'), 'WEBVTT\n\n' + caps.map((c) => `${vtt(c.at)} --> ${vtt(c.end)}\n${c.text}\n`).join('\n'));
  const final = path.join(OUT, slug + '.mp4');
  if (VOICES.length) {
    mixTo(silent, final);
  } else ff(['-i', silent, '-c', 'copy', '-movflags', '+faststart', final]);
  // HARD RULE (send under 20 MB, shown inline): a long lesson re-encodes its picture a step smaller until it fits
  // (second-band, Dec 23: 23.0 MB at crf 22). The sound and timing are copied unchanged.
  for (const crf of [25, 28, 31]) {
    if (fs.statSync(final).size < 19.5e6) break;
    const smaller = path.join(VID, 'smaller.mp4');
    ff(['-i', final, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', String(crf), '-preset', 'slow', '-c:a', 'copy', '-movflags', '+faststart', smaller]);
    fs.renameSync(smaller, final);
    console.log(`[SIZE] ${slug}: re-encoded at crf ${crf} → ${(fs.statSync(final).size / 1e6).toFixed(1)} MB`);
  }
  // Overview re-film (Dec 26, about 10 minutes with the Assistant section): still over at crf 31, where the narration (128 kb/s
  // stereo) is about 40% of the file. One voice needs neither: the sound is re-encoded mono at 48 kb/s (19.6 MB at 64), the picture copied.
  if (fs.statSync(final).size >= 19.5e6) {
    const smaller = path.join(VID, 'smaller.mp4');
    ff(['-i', final, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '48k', '-ac', '1', '-movflags', '+faststart', smaller]);
    fs.renameSync(smaller, final);
    console.log(`[SIZE] ${slug}: sound re-encoded mono 48 kb/s → ${(fs.statSync(final).size / 1e6).toFixed(1)} MB`);
  }
  assert.ok(fs.statSync(final).size < 20e6, `SIZE: ${slug}.mp4 is ${(fs.statSync(final).size / 1e6).toFixed(1)} MB; the limit is 20 MB`);
  // TAKE-QA K and L (Dec 28, phone-calendar 0:40.5): read from the finished film. K: a frame that blinks away and back;
  // L: a tap mark with no answer on screen for over a second (the phone's recorder lagging behind the app).
  { const taps = (L.__tapRaw || []).map((x) => { const g = plan.find((y) => y.who === x.who && x.t >= y.s && x.t < y.e); return g ? { line: x.line, t: g.off + (x.t - g.s) } : null; }).filter(Boolean);
    // Film times of what the pages logged: presses, and rings going up.
    const onFilm = (kind) => (L.__qaC ? [...L.__qaC.items.values()] : []).filter((x) => x.k === kind).map((x) => { const who = L.__qaC.whoOf.get(x.s), g = plan.find((y) => y.who === who && x.a >= y.s && x.a < y.e); return g ? g.off + (x.a - g.s) : null; }).filter((x) => x != null);
    const tapsSeen = VOICES.length ? measureTaps(final, timed, namedTaps, dur) : [];
    console.log(`# TAP-SEEN ${slug} ${tapsSeen.map((m) => `${m.line} ${m.d == null ? '?' : (m.d >= 0 ? '+' : '') + m.d.toFixed(2)}`).join(', ')}`);
    // When words of a line end on the film (PHONE_ANSWERS' ceiling); null, and so no exception, when they aren't in the line.
    const saidBy = (id, words) => { const c = timed.find((x) => x.id === id), k = LINE[id] ? LINE[id].text.indexOf(words) : -1, e = k < 0 ? null : L.wordEnd(id, k + words.length); return c && e != null ? c.at + e : null; };
    const kl = [...flashProblems(final), ...markerProblems(final), ...lateAnswers(final, phoneAnswered(slug, withNext(taps, onFilm('press').concat(taps.map((x) => x.t)), onFilm('span')), saidBy)), ...lateTapProblems(tapsSeen)];
    for (const x of kl) console.log('# ' + x);
    for (const m of tapsSeen) if (m.d != null && Math.abs(m.d) > WARN_TAP && Math.abs(m.d) <= LATE_TAP) console.log(`# WARN LATE-TAP ${m.line} ${m.d.toFixed(2)} s`);
    takeCheck(kl, `TAKE-QA ${slug}: the film blinks (K), a tap isn't answered on screen (L) or lands off its words (Y) or the drift marker shows (X) (tutorial-flash.mjs)`); }
  // BADGE-EVERYWHERE (Rich, Dec 12): whose phone it is shows on every section, the closing screen included. Checked on
  // the file: the badge strip at the top is lit (not the plain dark bar) mid-way through and at the end of each section.
  const lit = (t) => { const b = execFileSync('ffmpeg', ['-loglevel', 'error', '-ss', t.toFixed(2), '-i', final, '-frames:v', '1', '-vf', `crop=240:${T2.BAR - 30}:(iw-240)/2:15,scale=1:1`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']); return (b[0] + b[1] + b[2]) / 3; };
  // The badge in force at cut time t: CAST's, or the last BADGE-OVERRIDE before t ('' = no badge on purpose, e.g. the
  // overview's GigLine logo card, so nothing is checked there).
  const badgeAt = (g, t) => (g.badges || []).filter((b) => g.off + Math.max(0, b.t - g.s) <= t).reduce((x, b) => b.text, CAST[g.who].badge);
  for (const g of plan) for (const t of [g.off + g.len / 2, g.off + g.len - 0.4]) if (badgeAt(g, t)) assert.ok(lit(Math.max(0, t)) > 60, `${badgeAt(g, t)} shows at ${t.toFixed(1)} s`);
  // NO-SPLASH, checked on the file: just after each phone change, the middle 40% of the screen matches that phone's own
  // recording (nothing drawn over the phone). A banner moves >10% of those pixels; encoding noise moves well under 1%.
  const band = (args) => execFileSync('ffmpeg', ['-loglevel', 'error', ...args, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 24 });
  const y0 = Math.round(T2.H * 0.3), bh = Math.round(T2.H * 0.4), small = `scale=${T2.W / 4}:${Math.round(bh / 4)}`;
  plan.forEach((g, i) => {
    if (i === 0 || plan[i - 1].who === g.who) return;
    for (const d of [0.6, 1.4, 2.2].filter((x) => x < g.len - 0.3 && (!nextCue || g.off + x < nextCue.at - 0.2))) {
      const out = band(['-ss', (g.off + d).toFixed(2), '-i', final, '-vf', `crop=${T2.W}:${bh}:0:${y0},${small}`]);
      // Compared with the recording's frame at d and one frame either side, keeping the closest: the cut and the recording
      // can sit a frame apart, and a sample that lands on a ring or dim change then read as "covered" (band-look take 3,
      // 7.3% at the logo → photo hand-off). A real banner is there on all three frames, so it is still caught.
      let moved = Infinity;
      for (const j of [0, -1, 1]) {
        const raw = band(['-ss', Math.max(0, g.s + d + j / T2.FPS).toFixed(3), '-i', src[g.who], '-vf', `fps=${T2.FPS},scale=${T2.W}:${T2.PHONE_H}:flags=lanczos,crop=${T2.W}:${bh}:0:${y0 - T2.BAR},${small}`]);
        let m = 0; for (let k = 0; k < out.length; k++) if (Math.abs(out[k] - raw[k]) > 60) m++;
        moved = Math.min(moved, m); if (moved / out.length < 0.04) break;
      }
      assert.ok(moved / out.length < 0.04, `NO-SPLASH: ${(100 * moved / out.length).toFixed(1)}% of the middle of the screen is covered ${d} s into ${CAST[g.who].badge} (section ${i}, film ${(g.off + d).toFixed(2)} s, recording ${(g.s + d).toFixed(3)} s); nothing may be drawn over the phone at a phone change`);
    }
  });
  // The format, checked on the file itself.
  const p = probe(final), vs = p.streams.find((x) => x.codec_type === 'video');
  assert.deepEqual([vs.width, vs.height, vs.r_frame_rate], [T2.W, T2.H, `${T2.FPS}/1`], 'template 2 is 824×1780 at 30 fps');
  assert.ok(fastStart(final), '+faststart: the index comes first, so Help starts playing before the whole file arrives');
  // TAKE-QA E (request 480): the picture holds 1.5–3 s after the last word, measured on the finished file's audio.
  { const e = endHoldProblem(audioTail(final)); assert.equal(e, null, `TAKE-QA ${slug}: ${e}`); }
  const last = plan[plan.length - 1];
  const poster = path.join(OUT, 'posters', slug + '.jpg');
  // The payoff screen just before the UP NEXT card fades in (a poster of the card would show the next lesson's title).
  makePoster(final, nextCue ? Math.max(0, nextCue.at - 0.3) : Math.max(0, last.off + last.len - 1), poster);
  // LEN-FLOOR (Dec 27): the length is the finished file's own duration, rounded down as a player shows it (it was the
  // timeline's, rounded: 9:11 for a 9:10 video); js/oot-help.js copies it (HELP-U2 checks both against the file).
  const fileSec = Math.floor(Number(p.format && p.format.duration) || off);
  const summary = { seconds: Math.round(off * 10) / 10, voices: VOICES, len: Math.floor(fileSec / 60) + ':' + String(fileSec % 60).padStart(2, '0'),
    rev: crypto.createHash('sha1').update(fs.readFileSync(final)).digest('hex').slice(0, 8), logo: brandStamp(), photo: photoStamp(), cues: caps.length, zooms: zooms.length,
    segments: plan.map((g) => ({ who: g.who, off: Math.round(g.off * 10) / 10, len: Math.round(g.len * 10) / 10, zooms: g.zooms })),
    // LABEL-DRIFT: the app's own fixed words seen on screen while filming (TS-LABELS checks they're still in the app).
    labels: [...(L.__labels || [])].filter((t) => isAppLabel(t)).sort() };
  fs.writeFileSync(path.join(OUT, slug + '.json'), JSON.stringify(summary, null, 1));
  // The take's own log, kept beside a trial (OOT_TUTORIAL_OUT): the lines, rings, notes and taps in film seconds, so a check
  // can be run again, or the voice laid again (tutorial-align.mjs), without filming.
  // Z RING-ON-FILM (Dec 30): the take's log is kept beside every film now (strict takes too), and every ring span in
  // it is looked for in the finished film's pixels (tutorial-ringfilm.mjs); a ring drawn on the page but missing from
  // the film fails the take before anything is installed.
  {
    const film = (who, a, b) => plan.filter((g) => g.who === who && a < g.e && b > g.s).map((g) => [+(g.off + Math.max(a, g.s) - g.s).toFixed(3), +(g.off + Math.min(b, g.e) - g.s).toFixed(3)]);
    fs.writeFileSync(path.join(OUT, slug + '.take.json'), JSON.stringify({ lines: timed.map((c) => ({ id: c.id, at: +c.at.toFixed(3) })), taps: namedTaps,
      sections: plan.map((g) => ({ who: g.who, off: g.off, len: g.len })), log: L.__qaC ? [...L.__qaC.items.values()].flatMap((x) => film(L.__qaC.whoOf.get(x.s), x.a, x.b).map(([a, b]) => ({ k: x.k, who: L.__qaC.whoOf.get(x.s), a, b, info: x.info }))) : [] }));
    const tj = JSON.parse(fs.readFileSync(path.join(OUT, slug + '.take.json'), 'utf8'));
    const rf = ringFilm(final, tj.log);
    for (const x of [...rf.problems, ...rf.warnings]) console.log('# ' + x);
    console.log(`# RING-ON-FILM ${slug}: ${rf.rows.length} ring spans read from the film, ${rf.problems.length} missing`);
    takeCheck(rf.problems, `TAKE-QA ${slug}: a ring drawn on the page is missing from the finished film (tutorial-ringfilm.mjs Z RING-ON-FILM)`);
  }
  // With narration, and not a trial: the app plays it from tutorials/ (then copy len and rev into js/oot-help.js).
  if (VOICES.length && !process.env.OOT_TUTORIAL_OUT) {
    fs.copyFileSync(final, path.join(REPO_ROOT, 'tutorials', slug + '.mp4'));
    fs.copyFileSync(path.join(OUT, slug + '.vtt'), path.join(REPO_ROOT, 'tutorials', slug + '.vtt'));
    fs.copyFileSync(poster, path.join(REPO_ROOT, 'tutorials', 'posters', slug + '.jpg'));
  }
  return summary;
}
