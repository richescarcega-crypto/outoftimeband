// Browser story TUT-STAGE (TUT-RECUT lesson 15, Dec 12; re-taken Dec 14): "Print or share a setlist" (Help's title), in
// template 2, paced by tutorial-paced.mjs. It starts from the lesson band (lesson-band.mjs): Harbor Street Band with its
// 44 songs and history, Pier Street Social on Saturday Dec 19 and its 12-song Pier Street Set in two sets, sent to the
// band and sent again as revision 2 (Last Call first). Pat is also an Admin in The Low Tide Trio.
// Pat (a Bandleader lesson): Home → Setlists → open the setlist → ⋮ → Printable setlist → Version, Layout, Include, the page's
// revision, Print and the download buttons → Phone → the X → ⋮ → Share setlist → the message and its nine buttons.
// Ends: "Next: Band chat and direct messages."
//
// Words for the next take (review of dfc446d8, Dec 29; the script keeps the film's words until then):
//   open:    "The next gig's setlist has 12 songs. To open it, tap Pier Street Set."
//   save:    "Or download the setlist: Save as images, Text, or Spreadsheet."
//   message: "Here's the message it sends. Scroll down in the box to see all 12 songs." and scroll the box on camera.
// And for the revision line: a closer view of the page (the kit's zoom), keeping the normal ring, so that it clears the
// letters above and below; a thinner ring would look unlike every other lesson.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - SEEDED DATA: the bands' history (songs, gigs, the Pier Street Set and its two published revisions with every
//     notice read, pay, chat, contacts) is written straight to the emulator database with admin access
//     (lesson-band.mjs seedHistory); join stamps and colours rewritten (joinOrder);
//   - the invitation links are handed between phones by the test; Sam, Eli, Jo, Dana and Maya join on phones that are
//     closed straight after; the logos, band photos and profile photos are handed to the pickers with setInputFiles;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - nothing is sent from the share sheet: the line points at its choices;
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut;
//   - footage only (page code; frame review): the Printable setlist sheet and the ⋮ menu are glided by setting their scroll
//     position each frame (glide(), glideMenuThrough(); a person would swipe), the ring moving with the sheet; a plain
//     dim is held from the Printable setlist and Share setlist taps until the new sheet is open (holdDim()). The plain run
//     puts the kit's ring up itself (FOOTAGE2) to prove no frame goes without a dim.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { keepCut } from './tutorial-recut.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, clockScript, CLOCK, CTX2, FOOTAGE2 } from './tutorial-kit.mjs';
import { artShows, paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';
import { lessonBand, SETLISTS, catalogue, setRows } from './lesson-band.mjs';

// The Pier Street Set at rest: revision 2, its 12 songs (Last Call first) in two sets, and its running time.
const PIER_SET = SETLISTS.find((x) => x.rid === 'set-pier'), CAT = catalogue();
const SET = PIER_SET.name;
const SONGS = PIER_SET.songs.filter((x) => x !== '|').map((slug) => [CAT[slug].title, CAT[slug].key, CAT[slug].dur]);
const SET_SECS = SONGS.reduce((a, [, , d]) => { const [m, ss] = d.split(':').map(Number); return a + m * 60 + ss; }, 0);

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('stage-setlist', { v2: true });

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

/** Footage only (page code; a person would swipe): glide `loc`'s scroll area so `loc` sits at least `margin` px inside
 *  its visible part, eased over `ms` (as tutorial-pay's glide). The scroll position is set every animation frame and,
 *  in the same frame, the gold ring is moved with the content: onto `ring` (an element) or onto `box` (a fixed box,
 *  e.g. the Include check marks' ring, shifted by the distance scrolled), so the ring never sits on the old spot and
 *  the dim never lifts. `to` (px) glides to that scroll position instead. Frame review (stage-setlist): five jumps of
 *  the sheet in one frame (the kit's scrollIntoViewIfNeeded), two leaving the ring on the old spot. Returns px moved.
 *  Take-22 review: the visible part starts below a sheet's pinned (sticky) header, and a ring moved with the content is
 *  cut off just below that header (the Include ring rode up over the title and X); a long glide is slowed to ~2 ms per
 *  px (up to 1.2 s) so no frame steps more than a few px (580 px in 0.6 s stepped 108–148 px); `short` stops a glide
 *  that px before the end of the scroll area. */
async function glide(p, loc, { ring = null, box = null, ms = 650, margin = 24, to = null, short = 0 } = {}) {
  const ringEl = ring ? await ring.elementHandle() : null;
  try {
    return await loc.evaluate((el, [ringEl, box, ms, margin, to, short]) => {
      let sc = el.parentElement;
      for (; sc && sc !== document.body; sc = sc.parentElement) { const o = getComputedStyle(sc).overflowY; if ((o === 'auto' || o === 'scroll') && sc.scrollHeight > sc.clientHeight + 1) break; }
      if (!sc || sc === document.body) sc = document.scrollingElement;
      const view = sc === document.scrollingElement ? { top: 0, bottom: innerHeight } : sc.getBoundingClientRect(), r = el.getBoundingClientRect();
      // The pinned header's bottom (a sticky child of the scroll area), or the area's own top.
      const headBottom = () => Math.max(view.top, ...[...sc.children].filter((c) => getComputedStyle(c).position === 'sticky').map((c) => c.getBoundingClientRect().bottom));
      const top = headBottom(), s0 = sc.scrollTop;
      let dy = to != null ? to - s0 : r.bottom > view.bottom - margin ? r.bottom - (view.bottom - margin) : r.top < top + margin ? r.top - (top + margin) : 0;
      dy = Math.max(-s0, Math.min(sc.scrollHeight - sc.clientHeight - s0 - (dy > 0 ? short : 0), dy));
      if (Math.abs(dy) < 1) return 0;
      if (ms >= 300) ms = Math.min(1200, Math.max(ms, 2 * Math.abs(dy)));
      // The ring is kept 9 px below the header (its outline sits 7 px outside the box).
      const clip = (b) => { const hb = headBottom() + 9; if (b.y >= hb || b.y + b.height - hb < 8) return b; return { x: b.x, y: hb, width: b.width, height: b.y + b.height - hb }; };
      const put = () => {
        if (!window.__spot || !document.getElementById('__spot')) return;
        if (ringEl && ringEl.isConnected) window.__spot(clip(ringEl.getBoundingClientRect()));
        else if (box) window.__spot(clip({ x: box.x, y: box.y - (sc.scrollTop - s0), width: box.width, height: box.height }));
      };
      return new Promise((done) => {
        let t0 = null;
        const f = (now) => {
          if (t0 == null) t0 = now;
          const k = Math.min(1, (now - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
          sc.scrollTo({ top: s0 + dy * e, behavior: 'instant' });
          put();
          if (k < 1) requestAnimationFrame(f); else done(Math.round(dy));
        };
        requestAnimationFrame(f);
      });
    }, [ringEl, box, ms, margin, to, short]);
  } finally { if (ringEl) await ringEl.dispose(); }
}

/** Is `loc` wholly inside its scroll area's visible part (so the kit's scrollIntoViewIfNeeded has nothing to do)?
 *  Take-22 review: the visible part starts below a pinned (sticky) header; `loc` inside that header counts as seen. */
const inView = (loc, margin = 0) => loc.evaluate((el, margin) => {
  let sc = el.parentElement;
  for (; sc && sc !== document.body; sc = sc.parentElement) { const o = getComputedStyle(sc).overflowY; if ((o === 'auto' || o === 'scroll') && sc.scrollHeight > sc.clientHeight + 1) break; }
  const v = !sc || sc === document.body ? { top: 0, bottom: innerHeight } : sc.getBoundingClientRect(), r = el.getBoundingClientRect();
  const heads = sc && sc !== document.body ? [...sc.children].filter((c) => getComputedStyle(c).position === 'sticky') : [];
  const top = heads.some((h) => h.contains(el)) ? v.top : Math.max(v.top, ...heads.map((h) => h.getBoundingClientRect().bottom));
  return r.top >= top + margin - 0.5 && r.bottom <= v.bottom - margin + 0.5 && r.bottom <= innerHeight + 0.5;
}, margin);

/** A ring's box with breathing room (take-22 review: the message ring touched "The message" above it, and the heading
 *  rings touched the buttons under them): its top and bottom are pulled in so the ring's outline (7 px outside the box)
 *  stays `gap` px clear of the elements just before and after it. → a function for ringAlong. */
const padBox = (loc, gap = 3) => () => loc.first().evaluate((el, gap) => {
  const r = el.getBoundingClientRect(), pr = el.previousElementSibling && el.previousElementSibling.getBoundingClientRect(), nx = el.nextElementSibling && el.nextElementSibling.getBoundingClientRect();
  // Never pulled in past the words themselves: the ring's 3 px line (4–7 px outside the box) stays off the letters.
  const rg = document.createRange(); rg.selectNodeContents(el); const tx = rg.getBoundingClientRect();
  let t = r.top, b = r.bottom;
  if (pr && pr.height) t = Math.max(t, pr.bottom + 7 + gap);
  if (nx && nx.height) b = Math.min(b, nx.top - 7 - gap);
  if (tx.height && el.scrollHeight <= el.clientHeight + 1) { t = Math.min(t, tx.top + 4); b = Math.max(b, tx.bottom - 4); }
  if (b - t < 8) { t = r.top; b = r.bottom; }
  return { x: r.left, y: t, width: r.width, height: b - t, clearAbove: pr ? Math.round(t - 7 - pr.bottom) : null, clearBelow: nx ? Math.round(nx.top - b - 7) : null };
}, gap);

/** One box round several things (a heading and the buttons under it): what the line names is all inside the ring. */
const unionBox = (fns) => async () => {
  const bs = []; for (const f of fns) bs.push(await f());
  const x = Math.min(...bs.map((b) => b.x)), y = Math.min(...bs.map((b) => b.y));
  return { x, y, width: Math.max(...bs.map((b) => b.x + b.width)) - x, height: Math.max(...bs.map((b) => b.y + b.height)) - y };
};
const boxOf = (loc) => () => loc.first().boundingBox();

/** Footage only (page code): take the ring and its dim away together, at once, before the sheet scrolls; the next ring
 *  brings both back once it stops. Dec 29 timing review: this kept a plain dim up with nothing lit, 0.7 to 1.3 s at five
 *  scrolls, over the 0.35 s rule (9B). The bright moment is only the scroll itself (take-22 review disliked 1.2 s). */
const ringOff = (p) => p.evaluate(() => window.__spot(null, true));

/** Footage check (page code): the largest move of `sel`'s element from one frame to the next, from now until it leaves
 *  the page (a redraw) or stop is read. Take-22 review: a one-frame jump of 176 px at the Phone ring. */
const frameWatch = (p, sel) => p.evaluate((sel) => {
  const el = document.querySelector(sel), w = window.__fw = { max: 0, frames: 0, on: true };
  let last = el.getBoundingClientRect().top;
  const f = () => { if (!w.on || !el.isConnected) return; const y = el.getBoundingClientRect().top; w.max = Math.max(w.max, Math.abs(y - last)); last = y; w.frames++; requestAnimationFrame(f); };
  requestAnimationFrame(f);
}, sel);

/** The box (viewport px) of the revision line the app draws on a stage page, under its title (js/oot-app.js
 *  _ootDrawStagePage: at y = m + 46k, 26k px "Exo 2"), measured with the page's own canvas and font. */
// Take-23 review: the ring's top edge ran through the page title just above; the box now hugs the revision line's own
// letters (measured glyph bounds) and its top is kept 9 px below the title's letters (8 px touched the comma after "Sat": Dec 29 review), so the ring's line (4-7 px outside
// the box) clears the title. `titleGap`: px between the title's letters and the ring's outer edge.
const revLine = (canvas, text) => canvas.evaluate((c, text) => {
  const W = c.width, k = W / 1080, m = Math.round(60 * k), s = c.getBoundingClientRect().width / W, r = c.getBoundingClientRect();
  const x = c.getContext('2d'); x.textBaseline = 'top';
  x.font = '700 ' + Math.round(34 * k) + 'px "Russo One",Arial,sans-serif';
  const tm = x.measureText('Harbor Street Band · Pier Street Social · Sat, Dec 19 gjpqy'), titleBottom = r.top + (m + tm.actualBoundingBoxDescent) * s;
  x.font = '600 ' + Math.round(26 * k) + 'px "Exo 2",Arial,sans-serif';
  const rm = x.measureText(text), y0 = m + Math.round(46 * k);
  const w = Math.min(rm.width, W - 2 * m), gTop = r.top + (y0 - rm.actualBoundingBoxAscent) * s, gBottom = r.top + (y0 + rm.actualBoundingBoxDescent) * s;
  const top = Math.max(gTop - 2, titleBottom + 9), bottom = gBottom + 2;
  return { x: r.left + m * s - 4, y: top, width: w * s + 8, height: bottom - top, titleGap: Math.round((top - 7 - titleBottom) * 10) / 10, overLetters: Math.round((top - 4 - gTop) * 10) / 10 };
}, text);

/** Footage only (page code): hold the dim through a change of screen. Frame review (stage-setlist, ~24.5 s and ~72.3 s):
 *  a tap takes the ring and its dim away (the kit's tap mark), the ⋮ menu closes, and the Setlists page showed bright for
 *  one or two frames before the new sheet opened (at 72.3 s the menu even showed again for a frame). Armed just before
 *  the tap: from the moment the ring is taken away, a plain full dim (the ring's own 30 %, no outline) is kept up every
 *  frame, through the new sheet's opening, until the next ring goes up (the next line's first ring, put up as that line
 *  starts); the plain dim comes off in the same task the ring goes up (a MutationObserver, before anything is painted).
 *  Take-21 review: the ring went onto the sheet's first item as soon as it opened, 2.3 s and 2.9 s before its line;
 *  now it waits for its line. Logs each frame: frames with neither (gaps), the sheet's arrival (sheetUp, once the sheet
 *  holding `sheetSel` has stopped moving), and frames where the menu came back after closing (menuBack). */
async function holdDim(p, sheetSel) {
  await p.evaluate((sheetSel) => {
    if (window.__holdStop) window.__holdStop();
    const log = window.__holdLog = { frames: 0, gaps: 0, bare: 0, dimmed: 0, menuBack: 0, sheetUp: false, released: false };
    let seen = !!document.getElementById('__spot'), on = true, raf = 0, last = null, still = 0, menuGone = false, dimAt = null;
    const dimOn = () => { if (document.getElementById('__holddim')) return; if (dimAt == null) dimAt = performance.now(); const d = document.createElement('div'); d.id = '__holddim'; d.style.cssText = 'position:fixed;inset:0;z-index:2147483645;pointer-events:none;background:rgba(0,0,0,.3)'; document.body.appendChild(d); };
    const dimOff = () => { const d = document.getElementById('__holddim'); if (d) d.remove(); };
    // Runs in the same task as the change (a MutationObserver's microtask), before anything is painted. A ring that goes
    // up once the dim is held (dimAt) is the next line's: the plain dim comes off and the hold ends.
    const check = () => {
      if (!on) return;
      if (document.getElementById('__spot')) { if (dimAt != null) { dimOff(); log.released = true; stop(); } else seen = true; }
      else if (seen && dimAt == null) dimAt = performance.now();   // TAKE-QA B (Dec 27): the dim lifts as the tap lands; only the sheet's arrival is tracked
    };
    const mo = new MutationObserver(check); mo.observe(document.body, { childList: true });
    const stop = () => { on = false; mo.disconnect(); cancelAnimationFrame(raf); clearTimeout(safety); window.__holdStop = null; };
    const safety = setTimeout(() => { stop(); dimOff(); }, 15000);
    window.__holdStop = () => { stop(); dimOff(); };
    const tick = () => {
      if (!on) return;
      check();
      if (!on) return;
      log.frames++;
      const s = document.getElementById('__spot'), d = document.getElementById('__holddim');
      if (seen && !s && !d) log.gaps++;
      if (d) log.dimmed++;
      if (!document.getElementById('setlist-expanded-action-backdrop')) menuGone = true; else if (menuGone) log.menuBack++;
      // MENU-SHEET-GAP (take-23 review): the app's own screen, with or without the footage dim: a frame with neither the
      // menu nor the new sheet shows the bare Setlists page (what any bandleader would see between the two).
      if (!document.getElementById('setlist-expanded-action-backdrop') && !document.querySelector(sheetSel)) log.bare++;
      const t = document.querySelector(sheetSel), ov = t && t.closest('.oot-sheet-ov'), card = t && t.closest('.oot-sheet-card');
      if (!log.sheetUp && dimAt != null && t && card) {
        const r = card.getBoundingClientRect(), k = [r.x, r.y, r.width, r.height].map(Math.round).join();
        const moving = ov.getAnimations({ subtree: true }).some((a) => a.playState === 'running' && a.effect && a.effect.getComputedTiming().endTime !== Infinity);
        still = k === last && !moving && r.width > 0 ? still + 1 : 0; last = k;
        // 0.3 s after the dim went up at the least: the kit's tap clears its ring (window.__spot(null)) just after the click.
        if (still >= 3 && performance.now() - dimAt > 300) log.sheetUp = true;
      }
      // TAKE-QA B (timing review, Dec 27): the dim fades off (0.2 s) once the sheet has stopped, not at the next ring.
      if (log.sheetUp && !log.released) {
        const d = document.getElementById('__holddim');
        if (d) { d.style.transition = 'opacity .2s ease-out'; d.style.opacity = '0'; setTimeout(() => d.remove(), 220); }
        log.released = true; log.lifted = true; stop(); return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }, sheetSel);
}
/** The plain run's proof of holdDim: the kit's ring put on the menu item (footage-only page code, FOOTAGE2), the tap
 *  (its mark takes the ring away, as on film), the sheet up under the held dim, then the next line's first ring (put up
 *  here as the kit's R.spot does on film): no frame without a dim, the plain dim gone once the ring is up. */
async function holdDimProof(p, ringSel, label) {
  await p.waitForFunction(() => window.__holdLog && window.__holdLog.sheetUp, null, { timeout: 15000 });
  await p.waitForTimeout(300);
  const lifted = await p.evaluate(() => !document.getElementById('__holddim') && !document.getElementById('__spot'));
  await p.locator(ringSel).first().evaluate((t) => window.__spot(t.getBoundingClientRect()));
  const log = await p.evaluate(() => ({ ...window.__holdLog, plainDimLeft: !!document.getElementById('__holddim') }));
  console.log('[TUT-STAGE hold dim ' + label + ']', JSON.stringify({ ...log, lifted }));
  // TAKE-QA B (Dec 27): no plain dim over the opening now, so frames without a ring are expected.
  assert.equal(log.bare, 0, `TAKE-23 (MENU-SHEET-GAP): the menu stays up until ${label}'s sheet is in, no frame of the bare page: ` + JSON.stringify(log));
  assert.equal(log.menuBack, 0, `TAKE-23: the menu doesn't come back once it has gone (${label}): ` + JSON.stringify(log));
  assert.ok(lifted, `TAKE-QA B: once the sheet has stopped, the dim is lifted, with no ring until its line (${label})`);
  assert.ok(log.dimmed === 0 && log.sheetUp && log.lifted && !log.plainDimLeft, `the dim lifted as the tap landed (${label}): ` + JSON.stringify(log));
  await p.evaluate(() => window.__spot(null));
}

/** The ⋮ menu seen to its last option and back (MENU-SEEN, Dec 23), as the shared kit's scrollMenuThrough, but glided:
 *  frame review (stage-setlist) found its wheel steps stuttered in ~0.2 s steps. Footage only (page code; a person would
 *  swipe): the menu's scroll position is eased over ~0.7 s each way. Local to this lesson (the shared helper is
 *  unchanged). */
async function glideMenuThrough(p, anyItem, record) {
  const lastItem = anyItem.locator('xpath=../*[contains(@class,"songs-sheet-btn")][last()]');
  const vh0 = p.viewportSize().height, lb0 = await lastItem.boundingBox();
  if (lb0 && lb0.y + lb0.height <= vh0 + 1) { if (record) await p.waitForTimeout(400); return false; }   // it fits
  if (record) await p.waitForTimeout(250);
  // Take-22 review: at the very end of the scroll, clipped words of the first option ("Add song to setlist") showed
  // above the sheet's rounded top (an app gap, CHECKLIST MENU-SCROLL-TOP-CLIP), so the glide stopped 11 px short. That
  // gap is fixed (SHEET-SCROLL-ABOVE-HEADER, Dec 24): the glide now goes to the menu's very end.
  const down = await glide(p, lastItem, { ms: record ? 750 : 120, margin: 0 });
  if (record) await p.waitForTimeout(500);
  const lb = await lastItem.boundingBox(), vh = p.viewportSize().height;
  if (!(lb && lb.y + lb.height <= vh + 1)) throw new Error('the menu\'s last option did not come into view');
  const left = await lastItem.evaluate((el) => { let sc = el.parentElement; for (; sc && sc !== document.body; sc = sc.parentElement) { const o = getComputedStyle(sc).overflowY; if ((o === 'auto' || o === 'scroll') && sc.scrollHeight > sc.clientHeight + 1) break; } return sc && sc !== document.body ? Math.round(sc.scrollHeight - sc.clientHeight - sc.scrollTop) : null; });
  const fit = await lastItem.evaluate((el) => { let sc = el.parentElement; for (; sc && sc !== document.body; sc = sc.parentElement) { const o = getComputedStyle(sc).overflowY; if ((o === 'auto' || o === 'scroll') && sc.scrollHeight > sc.clientHeight + 1) break; } const v = sc.getBoundingClientRect(), r = el.getBoundingClientRect(), cs = getComputedStyle(sc); return { itemBelow: Math.round(r.bottom - v.bottom), padBottom: cs.paddingBottom, sc: sc.id || sc.className, lastTop: Math.round(r.top - v.top), h: Math.round(r.height), first: Math.round(sc.firstElementChild.getBoundingClientRect().top - v.top), firstPos: getComputedStyle(sc.firstElementChild).position, firstTxt: sc.firstElementChild.innerText.slice(0, 40) }; });
  console.log('[TUT-STAGE menu stops short of its end px]', left, JSON.stringify(fit));
  assert.ok(await inView(lastItem), 'the menu\'s last option is wholly in view');
  assert.ok(left == null || left <= 13, 'the menu is seen to its end (at most its 12 px bottom padding left): ' + left);
  const up = await glide(p, lastItem, { ms: record ? 750 : 120, to: 0 });
  console.log('[TUT-STAGE menu glide px]', down, up);
  return true;
}

test('TUT-STAGE Print or share a setlist: Pat opens the stage setlist of revision 2, its choices top to bottom, the phone layout, then the share sheet and its nine buttons', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  /** RR.along's word timing (each ring on its own word's measured start), but `keep` leaves the last ring up so the
   *  next glide can move it with the sheet (no dim lift between). */
  const ringAlong = async (id, pairs, keep = false) => {
    const text = L.LINE[id].text; let from = 0;
    const at = pairs.map(([, w]) => { const i = text.indexOf(w, from); assert.ok(i >= 0, `"${id}" says "${w}"`); from = i + w.length; return i; });
    for (const [l] of pairs) if (typeof l !== 'function') await l.waitFor({ state: 'visible', timeout: 15000 });
    if (!RECORD) return;
    const d = L.dur(id), start = (i) => { const w = L.wordStart ? L.wordStart(id, i) : null; return w != null ? w : d * i / text.length; };
    // A target may be a function returning a box (a ring drawn around part of a canvas, or around several things).
    const ring = async (l) => { if (typeof l !== 'function') return R.spot(pat, l); await sp.evaluate((b) => window.__spot(b), await l()); R.commit(true); };
    for (let k = 0; k < pairs.length; k++) { if (k) await R.until(Math.max(0, start(at[k]) - 0.05) / d, 0); await ring(pairs[k][0]); }
    await R.until(1, 0);
    if (!keep) { await pat.page.waitForTimeout(150); await R.unspot(pat); }
  };
  const init = L.INIT;   // every phone, filmed or not: the kit's clock and the New here? banner dismissed (kit 8a1f457)
  // Review (Dec 14): filmed on Pat's phone (a Bandleader lesson in Help), with revision 2, the order the lesson before
  // sent (Last Call opens the set). Sam's phone only joins the band and is closed, off camera.
  // The stand-in navigator.share (the kit's FOOTAGE2, recorded runs only) is added to plain runs too, so both show
  // Other apps… (a desktop browser has no share menu; a phone does). Shortcut a musician can't take: named in the kit.
  const SHARE = "if (!navigator.share) navigator.share = function () { return Promise.resolve(); };";
  const pat = await J.phone('TUTSTAGE-pat', [], RECORD ? L.INIT : L.INIT + '\n' + SHARE, L.VCTX);   // the filmed phone: Pat's
  pat.t0 = Date.now();
  const sp = pat.page;
  sp.on('dialog', (x) => x.dismiss().catch(() => {}));
  void init; void CTX2;
  await lessonBand(J, testEnv, { pat });   // off camera: the lesson band, Pier Street Set at revision 2
  await J.openTab(sp, 'home', '#home-menu-btn');
  await artShows(sp);   // rule 7: the filmed Home has its logo and photo
  if (RECORD) await sp.waitForTimeout(6500);   // the toasts have gone


  const g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);
  // Review r1 (Dec 17): one opening line, then the tap (REQUEST 220: a few of the many ways are shown).
  R.say(pat, 'hook');
  await P.tap(pat, '#tb-sets', 'Setlists');
  const card = sp.locator('#sll .slc', { hasText: SET }).first();
  await card.waitFor({ state: 'visible', timeout: 15000 });
  // The band has two setlists ahead (Pier Street Set, then the NYE draft), so Pier Street Set is opened with a tap.
  assert.ok(!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header'))), 'the setlist starts closed');
  R.say(pat, 'open');
  if (RECORD) R.afterNextTap(async () => { await sp.locator('.setlist-expanded-kebab').first().waitFor({ state: 'visible', timeout: 10000 }); await sp.waitForTimeout(600); });
  await P.quick(pat, card);
  const kebab = sp.locator('.setlist-expanded-kebab').first();
  await kebab.waitFor({ state: 'visible', timeout: 10000 });
  // TRUTH: the card's count and total are the fixture's (12 songs; every song has its length).
  const total = `${Math.floor(SET_SECS / 60)}:${String(SET_SECS % 60).padStart(2, '0')}`;
  console.log('[TUT-STAGE card]', flat(await card.innerText()));
  assert.ok(flat(await sp.innerText('#sll')).includes(`${SONGS.length} songs`), 'TRUTH: the card counts the set\'s ' + SONGS.length + ' songs');
  void total;
  assert.doesNotMatch(flat(await sp.innerText('#sll')), /no time/);
  R.say(pat, 'dots');
  const stage = sp.locator('button.songs-sheet-btn', { hasText: 'Printable setlist' }).first();
  // As in publish-setlist (timing review): the menu is seen to its end and back in the tap's own hold, so the next line's
  // ring comes as it starts, never late after the scroll.
  R.afterNextTap(async () => { await stage.waitFor({ state: 'visible', timeout: 10000 }); await glideMenuThrough(sp, stage, RECORD); });
  await P.quick(pat, kebab);
  await stage.waitFor({ state: 'visible', timeout: 10000 });
  if (!RECORD) await glideMenuThrough(sp, stage, false);
  // MENU RULE (bandleader, Dec 17): the menu stays open and is seen; no option is listed or rung.
  // HARD RULE 1 (request 477): nothing is said over the open menu; the tap's own 2 s hold shows it, then the item is tapped.
  await R.until(1, 0); R.say(pat, 'stage'); R.commit();   // TS-QUIET (request 477): with the menu line gone, the voice starts now and the menu is scrolled through while the tap line is said
  // Frame review: the dim is held from the tap through the Printable setlist sheet's opening until the next line rings
  // Published revision 2 as it starts (take 21). The plain run puts the kit's ring up itself (FOOTAGE2) to prove it.
  if (!RECORD) { await sp.addScriptTag({ content: FOOTAGE2 }); await stage.scrollIntoViewIfNeeded(); await stage.evaluate((e) => window.__spot(e.getBoundingClientRect())); }
  await holdDim(sp, '#oot-stage .stg-src');
  await P.tap(pat, stage, 'Printable setlist', stage.locator('.songs-sheet-btn-label'));
  await sp.waitForSelector('#oot-stage .stg-canvas');
  if (!RECORD) await holdDimProof(sp, '#oot-stage .stg-src', 'Printable setlist');
  assert.match(flat(await sp.innerText('#oot-stage .stg-count')), /^\d+ pages? · Published revision 2 · /);
  const st = (x) => sp.locator('#oot-stage ' + x);
  const sth = (t) => sp.locator('#oot-stage .onb-label', { hasText: new RegExp('^' + t + '$') });
  for (const t of ['Version', 'Layout', 'Include', 'Print or download']) assert.equal(await sth(t).count(), 1, 'the sheet has the heading ' + t);
  // Top to bottom, one way down the screen (review, Dec 14: it used to scroll down, up and down again), then up once
  // for Phone. BUTTON ROWS (request 65): each row's buttons are named in on-screen order, each ringed as it's named.
  assert.deepEqual((await st('.stg-src').allInnerTexts()).map(flat), ['Published revision 2', 'Working draft']);
  assert.equal(await st('.stg-src').first().getAttribute('aria-pressed'), 'true');
  R.say(pat, 'version');
  // Each ring with its own sentence: "Published revision 2 is chosen." takes about 2 s of the 4.8 s line.
  await ringAlong('version', [[st('.stg-src').nth(0), 'Published revision 2'], [st('.stg-src').nth(1), 'Working draft']], true);
  assert.equal(await st('.stg-fmt[data-v="print"]').getAttribute('aria-pressed'), 'true');
  assert.equal(flat(await st('.stg-fmt[data-v="print"]').innerText()), 'Print (Letter)');
  const incs = st('label.med-check');
  R.say(pat, 'layout');
  // Frame review: the ring stays on Print (Letter) and moves with the sheet as the check marks glide into view.
  // Review of dfc446d8 (Dec 29): the Layout heading is ringed on its words, then Print (Letter) alone.
  await ringAlong('layout', [[sth('Layout'), 'Under Layout'], [st('.stg-fmt[data-v="print"]'), 'Print (Letter)']], true);
  if (RECORD) await sp.waitForTimeout(400);
  // Check M: no ring is up while the sheet scrolls. Same review: here the sheet didn't move, so taking the ring off only
  // flashed the page bright for 4 frames (cut from that film); it comes off only when the glide will move the sheet.
  if (RECORD && !(await inView(incs.last(), 24))) await ringOff(sp);
  await glide(sp, incs.last(), { ms: RECORD ? 600 : 100 });
  // The Include check marks have no box of their own: one ring drawn around all five, together.
  assert.deepEqual((await incs.allInnerTexts()).map(flat), ['Keys', 'Tempos', 'Timings', 'Band song notes', 'My private cues (only on my copy)']);
  R.say(pat, 'include');
  assert.ok(await inView(sth('Include')) && await inView(incs.first()) && await inView(incs.last()), 'the heading and all five check marks are in view before their ring');
  if (RECORD) {
    // Take-21 review: the Include heading sat just outside the ring; it is inside it now.
    const bs = [...await incs.evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })), await sth('Include').evaluate((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })];
    const box = { x: Math.min(...bs.map((b) => b[0])), y: Math.min(...bs.map((b) => b[1])), width: Math.max(...bs.map((b) => b[2])) - Math.min(...bs.map((b) => b[0])), height: Math.max(...bs.map((b) => b[3])) - Math.min(...bs.map((b) => b[1])) };
    await sp.evaluate((r) => window.__spot(r), box);
    R.commit(true);   // RING-THEN-SPEAK: the line starts with the ring
    await Promise.all([R.until(1, 0), sp.waitForTimeout(2000)]);
  }
  assert.match(flat(await st('.stg-count').innerText()), /^\d+ pages? · Published revision 2 · /);
  // Frame review: the sheet glides (the Include ring moving with it) until the page and its count row are both in
  // view, so neither ring below jumps the sheet.
  if (RECORD) await ringOff(sp);
  await glide(sp, st('.stg-count'), { ms: RECORD ? 700 : 100 });
  assert.ok(await inView(st('.stg-pages')) && await inView(st('.stg-count')), 'the page and its count row are in view before their rings');
  R.say(pat, 'page');
  // SHOW-EACH (rule 16), word-timed: the page as the line starts, then (take-21 review: it was the caption under the
  // page) the page's own revision line, "Published revision 2 · …" under its title, on "which version".
  const revLabel = flat(await st('.stg-count').innerText()).replace(/^\d+ pages? · /, '');
  const revBox = () => revLine(st('.stg-canvas').first(), revLabel);
  const rb = await revBox();
  console.log('[TUT-STAGE revision line box]', JSON.stringify(rb));
  assert.ok(rb.width > 40 && rb.height > 3, 'the revision line is found on the page: ' + JSON.stringify(rb));
  assert.ok(rb.titleGap >= 2 && rb.overLetters <= 0.8, 'TAKE-23: the revision line\'s ring clears the page title, the comma after "Sat" too, and its own letters: ' + JSON.stringify(rb));
  await ringAlong('page', [[st('.stg-pages'), 'Every page'], [revBox, 'which version']], true);
  if (RECORD) { await sp.waitForTimeout(400); await ringOff(sp); }
  await glide(sp, st('.oot-view-actions'), { ms: RECORD ? 600 : 100 });
  assert.ok(await inView(st('.oot-view-actions')), 'Print and the download buttons are in view before their rings');
  // Printing is the main path (Rich, Dec 12); Print (STAGE-PRINT, Dec 13) opens the phone's own print screen, which a
  // browser can't film, so it's pointed at and said, not tapped.
  assert.equal(flat(await st('.stg-print').innerText()), '🖨 Print');
  assert.equal(flat(await st('.stg-dl').innerText()), 'Save as images');
  R.say(pat, 'print');
  await ringAlong('print', [[st('.stg-print'), 'The Print button']], true);
  if (RECORD) await sp.waitForTimeout(300);
  R.say(pat, 'save');
  // SHOW-EACH (rule 16): pictures, plain text, spreadsheet, in the order said (and on screen).
  // Language review: the buttons are named after "Or download the pages:", so each ring meets its own word.
  // Take-21 review: the dim lifted 1.2 s through "Or download the pages:"; Save as images is ringed from there.
  // Dec 29 review: each button is ringed as it's named, each for at least 0.7 s.
  await ringAlong('save', [[boxOf(st('.stg-dl')), 'Or download the pages'], [boxOf(st('.stg-txt')), 'Text'], [boxOf(st('.stg-csv')), 'Spreadsheet']], true);
  // Frame review: the sheet glides back up before Phone is ringed. Take-22 review: the ring faded and the dim lifted
  // 1.2 s, and the glide stopped with Phone under the pinned header, so the tap's scroll-into-view jumped 176 px in one
  // frame. Now the Spreadsheet ring and its dim go as the glide starts; the sheet glides to its top;
  // and from the glide's end through the Phone tap no frame moves Phone more than 40 px.
  if (RECORD) { await sp.waitForTimeout(450); await ringOff(sp); }
  console.log('[TUT-STAGE up to Phone glide px]', await glide(sp, st('.stg-fmt[data-v="phone"]'), { to: 0, ms: RECORD ? 700 : 100, maxMs: 800 }));
  assert.equal(await st('.oot-sheet-card').first().evaluate((c) => c.scrollTop), 0, 'the sheet is at its top before Phone is ringed');
  assert.ok(await inView(st('.stg-fmt[data-v="phone"]')), 'Phone is in view (below the pinned header) before its ring');
  await frameWatch(sp, '#oot-stage .stg-fmt[data-v="phone"]');
  R.say(pat, 'phone');
  // The phone layout redraws the sheet at its top; it holds a moment, then glides down to the phone page (no ring is up:
  // the tap took it away), in place of the kit's 2 s hold, so the next line's ring doesn't jump the sheet.
  const phonePage = async () => {
    await sp.waitForSelector('#oot-stage .stg-fmt[data-v="phone"][aria-pressed="true"]');
    if (RECORD) await sp.waitForTimeout(700);
    console.log('[TUT-STAGE phone page glide px]', await glide(sp, st('.stg-pages'), { ms: RECORD ? 1200 : 100 }));   // take-23 review: ~1.2 s (it ran 0.73 s)
    if (RECORD) await sp.waitForTimeout(500);
  };
  if (RECORD) R.afterNextTap(phonePage);
  await P.tap(pat, st('.stg-fmt[data-v="phone"]'), 'Phone');
  const fw = await sp.evaluate(() => { window.__fw.on = false; return window.__fw; });
  console.log('[TUT-STAGE Phone step largest frame move px]', JSON.stringify(fw));
  assert.ok((!RECORD || fw.frames > 0) && fw.max <= 40, 'TAKE-22: Phone never jumps more than 40 px in a frame through its tap: ' + JSON.stringify(fw));
  if (!RECORD) await phonePage();
  // The tap already holds the phone layout 2 s; a settle on top left 4.5 s of silence (review, Dec 14).
  // Wording review (Dec 23): "Now the page fits a phone" rings the phone page; the ring moves to the X as "To close" starts.
  R.say(pat, 'close');
  await st('.stg-pages').waitFor({ state: 'visible', timeout: 10000 });
  assert.ok(await inView(st('.stg-pages')), 'the phone page is in view before its ring');
  // Take-23 review: the phone page's ring rode the glide through "To close this screen". It's dropped as "a phone" ends
  // (its dim with it), the sheet glides up (~1 s), then the X is ringed.
  if (RECORD) { await R.spot(pat, st('.stg-pages')); await RR.untilWord(pat, 'close', ' To close'); await ringOff(sp); }
  // Frame review: the sheet glides back up to its top with the ring on the phone page moving with it, then the X is
  // ringed. Take-21 review: the X's header stays in view while the sheet is scrolled, so a glide "to the X" moved
  // nothing and the tap's scrollIntoViewIfNeeded snapped the sheet to its top in one frame (the ring left 3 frames on
  // its old spot); it now glides to the top itself, and the sheet must not move again before the X is tapped.
  const stageCard = st('.oot-sheet-card').first();
  console.log('[TUT-STAGE X glide px]', await glide(sp, st('.stg-close').first(), { to: 0, ms: RECORD ? 700 : 100 }));
  assert.equal(await stageCard.evaluate((c) => c.scrollTop), 0, 'the sheet is at its top before the X is ringed');
  assert.ok(await inView(st('.stg-close').first()), 'the X is in view before its ring');
  await stageCard.evaluate((c) => { window.__xMoved = 0; const s0 = c.scrollTop; c.addEventListener('scroll', () => { window.__xMoved = Math.max(window.__xMoved, Math.abs(c.scrollTop - s0)); }); });
  await P.quick(pat, st('.stg-close').first());
  await sp.waitForSelector('#oot-stage', { state: 'detached' });
  const xMoved = await sp.evaluate(() => window.__xMoved);
  console.log('[TUT-STAGE X step sheet moved px]', xMoved);
  assert.equal(xMoved, 0, 'TAKE-21: the sheet does not scroll while the X is ringed and tapped');
  R.say(pat, 'dots2');
  await kebab.waitFor({ state: 'visible', timeout: 10000 });
  const share = sp.locator('button.songs-sheet-btn', { hasText: 'Share setlist' }).first();
  // Request 345 (Dec 20): the menu line was said earlier in this lesson, so it isn't said again; the menu stays
  // open a moment so the viewer sees it, then the next line taps the item. Frame review: it sat 4.1 s (the kit's 2 s
  // after the tap, 1.2 s and a settle); now ~1.3 s: the menu's arrival, 0.5 s, and the settle's 0.8 s.
  if (RECORD) R.afterNextTap(async () => { await share.waitFor({ state: 'visible', timeout: 10000 }); await sp.waitForTimeout(500); });
  await P.quick(pat, kebab);
  await share.waitFor({ state: 'visible', timeout: 10000 });
  await R.settle();
  R.say(pat, 'share');
  // Frame review: the dim is held from the tap through the share sheet's opening until the next line rings the message
  // as it starts (take 21: it was ringed 2.9 s before its line).
  if (!RECORD) { await share.scrollIntoViewIfNeeded(); await share.evaluate((e) => window.__spot(e.getBoundingClientRect())); }
  await holdDim(sp, '#oot-share-pv .spv-text');
  await P.tap(pat, share, 'Share setlist', share.locator('.songs-sheet-btn-label'));
  await sp.waitForSelector('#oot-share-pv .spv-text');
  if (!RECORD) await holdDimProof(sp, '#oot-share-pv .spv-text', 'Share setlist');
  const text = flat(await sp.innerText('#oot-share-pv .spv-text'));
  SONGS.forEach(([t]) => assert.ok(text.includes(t), 'the message lists ' + t));
  assert.match(text, /1\. Last Call/, 'revision 2: Last Call opens the set');
  // Review (Dec 29): "with the first songs" was untrue: the message holds the whole set, and only the preview box clips. The
  // line's count is held to the text the app sends: the preview's own text, which Text message, Email and Copy text use as
  // is. Every song of revision 2 is numbered 1 to 12, in the set's order, with nothing after the last.
  { const m = sp.locator('#oot-share-pv .spv-text'), sent = await m.evaluate((e) => e.textContent), rows = setRows('set-pier', 2).filter((x) => !/^Set \d/.test(x));
    const nums = [...sent.matchAll(/^\s*(\d+)\. (.+)$/gm)].map((x) => [Number(x[1]), flat(x[2])]);
    assert.equal(rows.length, 12, 'revision 2 has 12 songs');
    assert.deepEqual(nums.map((x) => x[0]), rows.map((_, i) => i + 1), 'the message numbers every song, 1 to 12');
    rows.forEach((t, i) => assert.ok(nums[i][1].startsWith(t), `song ${i + 1} in the message is ${t}: ${nums[i][1]}`));
    assert.match(L.LINE.message.text, new RegExp(`all ${rows.length} songs in order`), 'the line gives the number of songs the message holds');
    const fit = await m.evaluate((el) => { const r = el.getBoundingClientRect(); return { clipped: el.scrollHeight > el.clientHeight + 1, scrollTop: el.scrollTop, top: r.top, bottom: r.bottom, inner: innerHeight }; });
    console.log('[TUT-STAGE message fit]', JSON.stringify(fit));
    assert.ok(fit.scrollTop === 0 && fit.top >= 0 && fit.bottom <= fit.inner, 'the message box is on screen from its top'); }
  R.say(pat, 'message');
  // Take-21 review: the message stays ringed (no dim lift) until the next line rings its group's heading.
  if (RECORD) { await sp.evaluate((b) => window.__spot(b), await unionBox([boxOf(sp.locator('#oot-share-pv .onb-label', { hasText: /^The message$/ })), padBox(sp.locator('#oot-share-pv .spv-text'))])()); R.commit(true); await Promise.all([R.until(1, 0), sp.waitForTimeout(1500)]); await sp.waitForTimeout(800); }
  // BUTTON ROWS (request 65; lead, Dec 14): all nine buttons named briskly, in on-screen order, in three lines, each
  // ringed as it's named: the message group, the band app's, then the files.
  const pv = (x) => sp.locator('#oot-share-pv ' + x);
  const label = async (x) => flat(await pv(x).innerText()).replace(/^[^\p{L}]+/u, '').replace(/…$/, '');
  assert.deepEqual([await label('.spv-sms'), await label('.spv-email'), await label('.spv-other'), await label('.spv-copy')], ['Text message', 'Email', 'Other apps', 'Copy text']);
  assert.deepEqual([await label('.spv-chat'), await label('.spv-dm')], ['Send to Harbor Street Band chat', 'Send to a member']);
  assert.deepEqual((await pv('.spv-file').allInnerTexts()).map((t) => flat(t).replace(/ \(.*$/, '')), ['Spreadsheet', 'Word document', 'Text file']);
  const head = (t) => sp.locator('#oot-share-pv .onb-label', { hasText: new RegExp('^' + t + '$') });
  assert.equal(await head('Send as a message').count(), 1, 'the group is headed Send as a message');
  assert.equal(await head('In the band app').count(), 1, 'the group is headed In the band app');
  const fileHead = head('A file \\(spreadsheet, document or printout\\)');
  assert.equal(await fileHead.count(), 1, 'the group is headed A file (spreadsheet, document or printout)');
  // Lesson band (Dec 24): the 12-song message is taller, so the file group sits below the fold until the sheet is
  // glided to it before its line (footage: page code; a person would swipe), the ring moving with the sheet.
  assert.ok(await inView(head('Send as a message')) && await inView(head('In the band app')), 'the first two headings are in view');
  // No ring below may jump the sheet: every button is already in view (the kit's ring scrolls only when one isn't).
  for (const x of ['.spv-sms', '.spv-email', '.spv-other', '.spv-copy', '.spv-chat', '.spv-dm']) assert.ok(await inView(pv(x)), x + ' is in view');
  // Take-22 review: the padded rings keep clear of what's above and below them.
  for (const [n, l] of [['message', sp.locator('#oot-share-pv .spv-text')], ['Send as a message', head('Send as a message')], ['In the band app', head('In the band app')], ['A file', fileHead]]) {
    const b = await padBox(l)(), raw = await l.first().boundingBox();
    console.log('[TUT-STAGE padded ring ' + n + ']', JSON.stringify({ top: Math.round(b.y - raw.y), bottom: Math.round(raw.y + raw.height - b.y - b.height), height: Math.round(b.height), clearAbove: b.clearAbove, clearBelow: b.clearBelow }));
    assert.ok(b.height >= 8, n + ' keeps a ring box');
  }
  R.say(pat, 'ways2');
  // Wording review (Dec 23): each button is ringed as its own name is said (measured word starts), in on-screen order.
  // Frame review: the group's heading is ringed on its own words first.
  await ringAlong('ways2', [[unionBox([padBox(head('Send as a message')), ...['.spv-sms', '.spv-email', '.spv-other', '.spv-copy'].map((x) => boxOf(pv(x)))]), 'Send as a message']], true);   // kept up until the next line's first ring (no dim lift between)
  R.say(pat, 'ways');
  // Frame review: word-timed (it was fixed 1.5 s holds): the heading on "In the band app", the chat button on its name,
  // the member button on "Send to a member".
  await ringAlong('ways', [[unionBox([padBox(head('In the band app')), boxOf(pv('.spv-chat')), boxOf(pv('.spv-dm'))]), 'In the band app']], true);
  console.log('[TUT-STAGE glide to the file group px]', await (async () => { if (RECORD) { await sp.waitForTimeout(300); await ringOff(sp); } return glide(sp, pv('.spv-file').nth(2), { ms: RECORD ? 700 : 1, margin: 24 }); })());
  assert.ok(await inView(fileHead), 'the file group\'s heading is in view');
  const where = (loc) => loc.evaluate((el) => {
    let sc = el.parentElement;
    for (; sc && sc !== document.body; sc = sc.parentElement) { const o = getComputedStyle(sc).overflowY; if ((o === 'auto' || o === 'scroll') && sc.scrollHeight > sc.clientHeight + 1) break; }
    const r = el.getBoundingClientRect(), v = sc && sc !== document.body ? sc.getBoundingClientRect() : null;
    return { el: [Math.round(r.top), Math.round(r.bottom)], view: v && [Math.round(v.top), Math.round(v.bottom)], inner: innerHeight, sc: sc && sc !== document.body ? [sc.id || sc.className, sc.scrollTop, sc.scrollHeight, sc.clientHeight] : null };
  });
  if (!(await inView(pv('.spv-file').nth(2)))) console.log('[TUT-STAGE file button 2 after the glide]', JSON.stringify(await where(pv('.spv-file').nth(2))));
  for (let i = 0; i < 3; i++) assert.ok(await inView(pv('.spv-file').nth(i)), 'file button ' + i + ' is in view');
  R.say(pat, 'ways3');
  // Frame review: the file rings ran ~0.5 s ahead of their words; word-timed now, and the Text file ring is dropped
  // as the line ends (no tail into the closing line). Take-21 review: "Or as a file" rings its group's heading (the dim
  // lifted 0.5 s there), then the ring moves straight to Spreadsheet.
  await ringAlong('ways3', [[unionBox([padBox(fileHead), boxOf(pv('.spv-file').nth(0)), boxOf(pv('.spv-file').nth(1)), boxOf(pv('.spv-file').nth(2))]), 'Or as a file']]);
  if (RECORD) { await sp.evaluate(() => window.__spot(null, true)); await sp.waitForTimeout(450); }   // the ring is gone before the Up next card fades in
  await R.closing(pat, 'next');
  R.seg.end(g, pat);
  R.allQuotedChecked();
  console.log('[TUT-STAGE taps]', JSON.stringify(P.taps()));
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phone closes
  const vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close();
  if (RECORD) keepCut(L, { pat: vs }, R);   // the footage and cut plan, kept for a later re-cut (recut-kept.mjs)
  if (RECORD) console.log('[TUT-STAGE cut]', JSON.stringify(cut2(L, { pat: vs }, R.cues, R.segs, R.zooms)));
});
