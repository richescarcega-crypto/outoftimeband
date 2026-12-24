// Browser story TUT-STAGE (TUT-RECUT lesson 15, Dec 12; re-taken Dec 14): "Print or share a setlist" (Help's title), in
// template 2, paced by tutorial-paced.mjs. Harbor Street Band has its five people, logo and band photo, four songs, the
// gig Pier Street Social on Saturday Dec 19 and its setlist Pier Street Set with its set break, sent to the band, then
// reordered (Last Call first) and sent again as revision 2 (all off camera: tutorial-setlistband.mjs).
// Pat (a Bandleader lesson): Home → Setlists → the setlist → ⋮ → Stage setlist → Version, Layout, Include, the page's
// revision, Print and the download buttons → Phone → the X → ⋮ → Share setlist → the message and its nine buttons.
// Ends: "Next: Band chat and direct messages."
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the band, songs, gig and setlist are made off camera through the app's own screens (tutorial-setlistband.mjs);
//     the invitation links are handed between phones by the test; Ed, Jo and Dana join on phones that are closed
//     straight after; the logo and band photo are set with setInputFiles; the gig is chosen with selectOption; the
//     setlist is published, reordered (a touch drag sent through DevTools: fingerDrag) and published again off camera,
//     through the screens the lessons "Send the setlist to the band" and "Change the order and send it again" show;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - nothing is sent from the share sheet: the line points at its choices;
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut;
//   - footage only (page code; frame review): the Stage setlist sheet and the ⋮ menu are glided by setting their scroll
//     position each frame (glide(), glideMenuThrough(); a person would swipe), the ring moving with the sheet; a plain
//     dim is held from the Stage setlist and Share setlist taps until the new sheet is open (holdDim()). The plain run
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
import { SET, SONGS, setlistBand, publishOff, gotItOff, reorderOff } from './tutorial-setlistband.mjs';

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
 *  the sheet in one frame (the kit's scrollIntoViewIfNeeded), two leaving the ring on the old spot. Returns px moved. */
async function glide(p, loc, { ring = null, box = null, ms = 650, margin = 24, to = null } = {}) {
  const ringEl = ring ? await ring.elementHandle() : null;
  try {
    return await loc.evaluate((el, [ringEl, box, ms, margin, to]) => {
      let sc = el.parentElement;
      for (; sc && sc !== document.body; sc = sc.parentElement) { const o = getComputedStyle(sc).overflowY; if ((o === 'auto' || o === 'scroll') && sc.scrollHeight > sc.clientHeight + 1) break; }
      if (!sc || sc === document.body) sc = document.scrollingElement;
      const view = sc === document.scrollingElement ? { top: 0, bottom: innerHeight } : sc.getBoundingClientRect(), r = el.getBoundingClientRect();
      const s0 = sc.scrollTop;
      let dy = to != null ? to - s0 : r.bottom > view.bottom - margin ? r.bottom - (view.bottom - margin) : r.top < view.top + margin ? r.top - (view.top + margin) : 0;
      dy = Math.max(-s0, Math.min(sc.scrollHeight - sc.clientHeight - s0, dy));
      if (Math.abs(dy) < 1) return 0;
      const put = () => {
        if (!window.__spot || !document.getElementById('__spot')) return;
        if (ringEl && ringEl.isConnected) window.__spot(ringEl.getBoundingClientRect());
        else if (box) window.__spot({ x: box.x, y: box.y - (sc.scrollTop - s0), width: box.width, height: box.height });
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
    }, [ringEl, box, ms, margin, to]);
  } finally { if (ringEl) await ringEl.dispose(); }
}

/** Is `loc` wholly inside its scroll area's visible part (so the kit's scrollIntoViewIfNeeded has nothing to do)? */
const inView = (loc) => loc.evaluate((el) => {
  let sc = el.parentElement;
  for (; sc && sc !== document.body; sc = sc.parentElement) { const o = getComputedStyle(sc).overflowY; if ((o === 'auto' || o === 'scroll') && sc.scrollHeight > sc.clientHeight + 1) break; }
  const v = !sc || sc === document.body ? { top: 0, bottom: innerHeight } : sc.getBoundingClientRect(), r = el.getBoundingClientRect();
  return r.top >= v.top - 0.5 && r.bottom <= v.bottom + 0.5 && r.bottom <= innerHeight + 0.5;
});

/** Footage only (page code): hold the dim through a change of screen. Frame review (stage-setlist, ~24.5 s and ~72.3 s):
 *  a tap takes the ring and its dim away (the kit's tap mark), the ⋮ menu closes, and the Setlists page showed bright for
 *  one or two frames before the new sheet opened (at 72.3 s the menu even showed again for a frame). Armed just before
 *  the tap: from the moment the ring is taken away, a plain full dim (the ring's own 30 %, no outline) is kept up every
 *  frame until the new sheet (the one holding `ringSel`) has stopped moving, then the ring goes straight onto `ringSel`
 *  and the plain dim comes off in the same frame. Logs each frame: frames with neither (gaps), and frames where the
 *  menu came back after closing (menuBack). */
async function holdDim(p, ringSel) {
  await p.evaluate((ringSel) => {
    if (window.__holdStop) window.__holdStop();
    const log = window.__holdLog = { frames: 0, gaps: 0, dimmed: 0, menuBack: 0, rung: false };
    let seen = !!document.getElementById('__spot'), on = true, raf = 0, last = null, still = 0, menuGone = false, dimAt = null;
    const dimOn = () => { if (document.getElementById('__holddim')) return; if (dimAt == null) dimAt = performance.now(); const d = document.createElement('div'); d.id = '__holddim'; d.style.cssText = 'position:fixed;inset:0;z-index:2147483645;pointer-events:none;background:rgba(0,0,0,.3)'; document.body.appendChild(d); };
    const dimOff = () => { const d = document.getElementById('__holddim'); if (d) d.remove(); };
    // Runs in the same task as the change (a MutationObserver's microtask), before anything is painted.
    const check = () => { if (!on) return; if (document.getElementById('__spot')) seen = true; else if (seen) dimOn(); };
    const mo = new MutationObserver(check); mo.observe(document.body, { childList: true });
    const stop = () => { on = false; mo.disconnect(); cancelAnimationFrame(raf); clearTimeout(safety); window.__holdStop = null; };
    const safety = setTimeout(() => { stop(); dimOff(); }, 12000);
    window.__holdStop = () => { stop(); dimOff(); };
    const tick = () => {
      if (!on) return;
      check();
      log.frames++;
      const s = document.getElementById('__spot'), d = document.getElementById('__holddim');
      if (seen && !s && !d) log.gaps++;
      if (d) log.dimmed++;
      if (!document.getElementById('setlist-expanded-action-backdrop')) menuGone = true; else if (menuGone) log.menuBack++;
      const t = document.querySelector(ringSel), ov = t && t.closest('.oot-sheet-ov'), card = t && t.closest('.oot-sheet-card');
      if (seen && t && card) {
        const r = card.getBoundingClientRect(), k = [r.x, r.y, r.width, r.height].map(Math.round).join();
        const moving = ov.getAnimations({ subtree: true }).some((a) => a.playState === 'running' && a.effect && a.effect.getComputedTiming().endTime !== Infinity);
        still = k === last && !moving && r.width > 0 ? still + 1 : 0; last = k;
        // 0.3 s after the dim went up at the least: the kit's tap clears its ring (window.__spot(null)) just after the click.
        if (still >= 3 && dimAt != null && performance.now() - dimAt > 300) {
          if (window.__spot) window.__spot(t.getBoundingClientRect());
          if (document.getElementById('__spot')) { dimOff(); log.rung = true; stop(); return; }
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }, ringSel);
}
/** The plain run's proof of holdDim: the kit's ring put on the menu item (footage-only page code, FOOTAGE2), the tap
 *  (its mark takes the ring away, as on film), then: no frame without a dim, and the ring on `ringSel`. */
async function holdDimProof(p, ringSel, label) {
  await p.waitForFunction(() => window.__holdLog && window.__holdLog.rung, null, { timeout: 15000 });
  const log = await p.evaluate(() => window.__holdLog);
  const on = await p.locator(ringSel).first().evaluate((t) => { const a = document.getElementById('__spot'); if (!a) return false; const r = a.getBoundingClientRect(), g = t.getBoundingClientRect(); return Math.abs(r.left + 7 - g.left) < 2 && Math.abs(r.top + 7 - g.top) < 2; });
  console.log('[TUT-STAGE hold dim ' + label + ']', JSON.stringify({ ...log, ringOn: on }));
  assert.equal(log.gaps, 0, `FRAME-REVIEW: no bright frame between the menu and ${label}: ` + JSON.stringify(log));
  assert.ok(log.dimmed > 0 && on, `the dim was held and the ring went onto ${label}: ` + JSON.stringify(log));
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
  if (record) await p.waitForTimeout(900);
  const down = await glide(p, lastItem, { ms: record ? 750 : 120, margin: 16 });
  if (record) await p.waitForTimeout(1600);
  const lb = await lastItem.boundingBox(), vh = p.viewportSize().height;
  if (!(lb && lb.y + lb.height <= vh + 1)) throw new Error('the menu\'s last option did not come into view');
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
    for (const [l] of pairs) await l.waitFor({ state: 'visible', timeout: 15000 });
    if (!RECORD) return;
    const d = L.dur(id), start = (i) => { const w = L.wordStart ? L.wordStart(id, i) : null; return w != null ? w : d * i / text.length; };
    for (let k = 0; k < pairs.length; k++) { if (k) await R.until(Math.max(0, start(at[k]) - 0.05) / d, 0); await R.spot(pat, pairs[k][0]); }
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
  const other = await J.phone('TUTSTAGE-sam', [], init, CTX2);   // Sam's, off camera
  await setlistBand(J, pat, other, init);
  await publishOff(J, sp, 1);
  await gotItOff(J, other.page, 1);
  await reorderOff(J, sp);
  await publishOff(J, sp, 2);
  await other.ctx.close();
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
  R.say(pat, 'open');
  // Language review (request 410): the only setlist opens by itself, and the line says so (no tap is claimed).
  assert.ok(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')), 'the only setlist is already open');
  await P.show(pat, card);
  const kebab = sp.locator('.setlist-expanded-kebab').first();
  await kebab.waitFor({ state: 'visible', timeout: 10000 });
  assert.match(flat(await sp.innerText('#sll')), /4 songs · 15:55/, 'every song has its length, and the card shows the total');
  assert.doesNotMatch(flat(await sp.innerText('#sll')), /no time/);
  R.say(pat, 'dots');
  await P.quick(pat, kebab);
  const stage = sp.locator('button.songs-sheet-btn', { hasText: 'Stage setlist' }).first();
  await stage.waitFor({ state: 'visible', timeout: 10000 });
  // MENU RULE (bandleader, Dec 17): the menu stays open and is seen; no option is listed or rung.
  R.say(pat, 'more');
  await glideMenuThrough(sp, stage, RECORD);   // MENU-SEEN (Dec 23), glided (frame review)
  await R.settle();
  R.say(pat, 'stage');
  // Frame review: the dim is held from the tap until the Stage setlist sheet has opened, then the ring goes onto
  // Published revision 2 (the next line's first ring). The plain run puts the kit's ring up itself (FOOTAGE2) to prove it.
  if (!RECORD) { await sp.addScriptTag({ content: FOOTAGE2 }); await stage.scrollIntoViewIfNeeded(); await stage.evaluate((e) => window.__spot(e.getBoundingClientRect())); }
  await holdDim(sp, '#oot-stage .stg-src');
  await P.tap(pat, stage, 'Stage setlist', stage.locator('.songs-sheet-btn-label'));
  await sp.waitForSelector('#oot-stage .stg-canvas');
  if (!RECORD) await holdDimProof(sp, '#oot-stage .stg-src', 'Stage setlist');
  assert.match(flat(await sp.innerText('#oot-stage .stg-count')), /^1 page · Published revision 2 · /);
  const st = (x) => sp.locator('#oot-stage ' + x);
  // Top to bottom, one way down the screen (review, Dec 14: it used to scroll down, up and down again), then up once
  // for Phone. BUTTON ROWS (request 65): each row's buttons are named in on-screen order, each ringed as it's named.
  assert.deepEqual((await st('.stg-src').allInnerTexts()).map(flat), ['Published revision 2', 'Working draft']);
  assert.equal(await st('.stg-src').first().getAttribute('aria-pressed'), 'true');
  R.say(pat, 'version');
  // Each ring with its own sentence: "Published revision 2 is chosen." takes about 2 s of the 4.8 s line.
  if (RECORD) { await R.spot(pat, st('.stg-src').nth(0)); await P.hold(pat, 2300); }
  await R.showEach(pat, [st('.stg-src').nth(1)], 1400);
  assert.equal(await st('.stg-fmt[data-v="print"]').getAttribute('aria-pressed'), 'true');
  assert.equal(flat(await st('.stg-fmt[data-v="print"]').innerText()), 'Print (Letter)');
  const incs = st('label.med-check');
  R.say(pat, 'layout');
  // Frame review: the ring stays on Print (Letter) and moves with the sheet as the check marks glide into view.
  if (RECORD) { await R.spot(pat, st('.stg-fmt[data-v="print"]')); await sp.waitForTimeout(1500); await R.until(1, 0); await sp.waitForTimeout(400); }
  await glide(sp, incs.last(), { ring: st('.stg-fmt[data-v="print"]'), ms: RECORD ? 600 : 100 });
  // The Include check marks have no box of their own: one ring drawn around all five, together.
  assert.deepEqual((await incs.allInnerTexts()).map(flat), ['Keys', 'Tempos', 'Timings', 'Band song notes', 'My private cues (only on my copy)']);
  R.say(pat, 'include');
  assert.ok(await inView(incs.first()) && await inView(incs.last()), 'all five check marks are in view before their ring');
  let incBox = null;
  if (RECORD) {
    const bs = await incs.evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }));
    const box = { x: Math.min(...bs.map((b) => b[0])), y: Math.min(...bs.map((b) => b[1])), width: Math.max(...bs.map((b) => b[2])) - Math.min(...bs.map((b) => b[0])), height: Math.max(...bs.map((b) => b[3])) - Math.min(...bs.map((b) => b[1])) };
    await sp.evaluate((r) => window.__spot(r), box);
    R.commit(true);   // RING-THEN-SPEAK: the line starts with the ring
    await Promise.all([R.until(1, 0), sp.waitForTimeout(2000)]);
    await sp.waitForTimeout(400);
    incBox = box;
  }
  assert.match(flat(await st('.stg-count').innerText()), /^1 page · Published revision 2 · /);
  // Frame review: the sheet glides (the Include ring moving with it) until the page and its count row are both in
  // view, so neither ring below jumps the sheet.
  await glide(sp, st('.stg-count'), { box: incBox, ms: RECORD ? 700 : 100 });
  assert.ok(await inView(st('.stg-pages')) && await inView(st('.stg-count')), 'the page and its count row are in view before their rings');
  R.say(pat, 'page');
  // SHOW-EACH (rule 16), word-timed: the page as the line starts, the count row ("Published revision 2") on "its revision".
  await ringAlong('page', [[st('.stg-pages'), 'Every page'], [st('.stg-count'), 'its revision number']], true);
  if (RECORD) await sp.waitForTimeout(300);
  await glide(sp, st('.oot-view-actions'), { ring: st('.stg-count'), ms: RECORD ? 600 : 100 });   // the ring on the count row moves with the sheet
  assert.ok(await inView(st('.oot-view-actions')), 'Print and the download buttons are in view before their rings');
  // Printing is the main path (Rich, Dec 12); Print (STAGE-PRINT, Dec 13) opens the phone's own print screen, which a
  // browser can't film, so it's pointed at and said, not tapped.
  assert.equal(flat(await st('.stg-print').innerText()), '🖨 Print');
  assert.equal(flat(await st('.stg-dl').innerText()), 'Save as pictures');
  R.say(pat, 'print');
  await R.showEach(pat, [st('.stg-print')]);
  R.say(pat, 'save');
  // SHOW-EACH (rule 16): pictures, plain text, spreadsheet, in the order said (and on screen).
  // Language review: the buttons are named after "Or download the pages:", so each ring meets its own word.
  await RR.along(pat, 'save', [[st('.stg-dl'), 'Save as pictures'], [st('.stg-txt'), 'Text'], [st('.stg-csv'), 'Spreadsheet']]);
  // Frame review: the sheet glides back up to Layout (no ring is up; the last one has faded) before Phone is ringed.
  if (RECORD) await sp.waitForTimeout(300);
  await glide(sp, st('.stg-fmt[data-v="phone"]'), { ms: RECORD ? 650 : 100 });
  assert.ok(await inView(st('.stg-fmt[data-v="phone"]')), 'Phone is in view before its ring');
  R.say(pat, 'phone');
  // The phone layout redraws the sheet at its top; it holds a moment, then glides down to the phone page (no ring is up:
  // the tap took it away), in place of the kit's 2 s hold, so the next line's ring doesn't jump the sheet.
  const phonePage = async () => {
    await sp.waitForSelector('#oot-stage .stg-fmt[data-v="phone"][aria-pressed="true"]');
    if (RECORD) await sp.waitForTimeout(700);
    console.log('[TUT-STAGE phone page glide px]', await glide(sp, st('.stg-pages'), { ms: RECORD ? 700 : 100 }));
    if (RECORD) await sp.waitForTimeout(500);
  };
  if (RECORD) R.afterNextTap(phonePage);
  await P.tap(pat, st('.stg-fmt[data-v="phone"]'), 'Phone');
  if (!RECORD) await phonePage();
  // The tap already holds the phone layout 2 s; a settle on top left 4.5 s of silence (review, Dec 14).
  // Wording review (Dec 23): "Now the page fits a phone" rings the phone page; the ring moves to the X as "To close" starts.
  R.say(pat, 'close');
  await st('.stg-pages').waitFor({ state: 'visible', timeout: 10000 });
  assert.ok(await inView(st('.stg-pages')), 'the phone page is in view before its ring');
  if (RECORD) { await R.spot(pat, st('.stg-pages')); await RR.untilWord(pat, 'close', ' To close'); }
  // Frame review: the sheet glides back up to the X with the ring on the phone page moving with it, then the X is ringed.
  await glide(sp, st('.stg-close').first(), { ring: st('.stg-pages'), ms: RECORD ? 600 : 100 });
  assert.ok(await inView(st('.stg-close').first()), 'the X is in view before its ring');
  await P.quick(pat, st('.stg-close').first());
  await sp.waitForSelector('#oot-stage', { state: 'detached' });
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
  // Frame review: the dim is held from the tap until the share sheet has opened, then the ring goes onto the message.
  if (!RECORD) { await share.scrollIntoViewIfNeeded(); await share.evaluate((e) => window.__spot(e.getBoundingClientRect())); }
  await holdDim(sp, '#oot-share-pv .spv-text');
  await P.tap(pat, share, 'Share setlist', share.locator('.songs-sheet-btn-label'));
  await sp.waitForSelector('#oot-share-pv .spv-text');
  if (!RECORD) await holdDimProof(sp, '#oot-share-pv .spv-text', 'Share setlist');
  const text = flat(await sp.innerText('#oot-share-pv .spv-text'));
  SONGS.forEach(([t]) => assert.ok(text.includes(t), 'the message lists ' + t));
  assert.match(text, /1\. Last Call/, 'revision 2: Last Call opens the set');
  R.say(pat, 'message');
  await P.show(pat, sp.locator('#oot-share-pv .spv-text'));
  await P.settle(pat);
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
  // No ring below may jump the sheet: every button is already in view (the kit's ring scrolls only when one isn't).
  for (const x of ['.spv-sms', '.spv-email', '.spv-other', '.spv-copy', '.spv-chat', '.spv-dm']) assert.ok(await inView(pv(x)), x + ' is in view');
  for (let i = 0; i < 3; i++) assert.ok(await inView(pv('.spv-file').nth(i)), 'file button ' + i + ' is in view');
  R.say(pat, 'ways2');
  // Wording review (Dec 23): each button is ringed as its own name is said (measured word starts), in on-screen order.
  // Frame review: the group's heading is ringed on its own words first.
  await RR.along(pat, 'ways2', [[head('Send as a message'), 'Send as a message'], [pv('.spv-sms'), 'Text message'], [pv('.spv-email'), 'Email'], [pv('.spv-other'), 'Other apps'], [pv('.spv-copy'), 'Copy text']]);
  R.say(pat, 'ways');
  // Frame review: word-timed (it was fixed 1.5 s holds): the heading on "In the band app", the chat button on its name,
  // the member button on "Send to a member".
  await RR.along(pat, 'ways', [[head('In the band app'), 'In the band app'], [pv('.spv-chat'), 'Send to Harbor Street Band chat'], [pv('.spv-dm'), 'Send to a member']]);
  R.say(pat, 'ways3');
  // Frame review: the file rings ran ~0.5 s ahead of their words; word-timed now, and the Text file ring is dropped
  // as the line ends (no tail into the closing line).
  await RR.along(pat, 'ways3', [[pv('.spv-file').nth(0), 'Spreadsheet'], [pv('.spv-file').nth(1), 'Word document'], [pv('.spv-file').nth(2), 'Text file']], 0);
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
