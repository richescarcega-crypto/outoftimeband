// Footage helpers for the lessons reworded in the Dec 24 language pass (announcement, band-look, remove-member,
// cancel-invite), made from tutorial-stagesetlist's local glide() and holdDim() (its frame review) so the shared kit
// stays unchanged. Footage only (page code; a person would swipe, and nothing here changes what the app does):
//   - glide(): a sheet is scrolled by easing its scroll position each frame, the gold ring moving with it, instead of
//     the kit's one-frame jump (scrollIntoViewIfNeeded);
//   - holdDim(): from a menu item's tap, through the new sheet's opening, a plain dim is kept up every frame (the menu
//     closing showed the page bright for a frame or two before the new sheet) until the next line puts up its first
//     ring; the plain dim comes off in the same task (stage-setlist take-21 review: a ring put on the sheet as soon as it
//     opened came seconds before its line). holdDimProof() is the plain run's check of it;
//   - xStill(): a close X in a sticky sheet header is tapped only once the sheet has been glided to its top, and the
//     sheet must not scroll while the X is ringed and tapped (take-21: the tap's scroll-into-view snapped it in a frame);
//   - take-22 (stage-setlist): glides measure below a pinned header, keep a moving ring under it, slow to ~2 ms per px,
//     and no frame moves more than 40 px around a glide or a tap (glideStep(), frameWatch()/frameStop(), inView()).
import assert from 'node:assert/strict';

/** Glide `loc`'s scroll area so `loc` sits at least `margin` px inside its visible part, eased over `ms`; `by` (px)
 *  glides that far instead, `to` (px) to that scroll position. The ring is moved with the content in the same frame,
 *  onto `ring` (an element). Take-22 review (stage-setlist): the visible part starts below a sheet's pinned (sticky)
 *  header; a ring moved with the content is cut off 9 px below that header; a long glide (`ms` ≥ 300, i.e. on film) is
 *  slowed to ~2 ms per px, up to 1.2 s, so no frame steps far (the recording drops frames). The largest one-frame step
 *  is kept in window.__glideStep (glideStep()). Returns the px moved. */
export async function glide(p, loc, { ring = null, ms = 600, margin = 24, by = null, to = null, maxMs = 1200 } = {}) {
  const ringEl = ring ? await ring.elementHandle() : null;
  try {
    return await loc.evaluate((el, [ringEl, ms, margin, by, to, maxMs]) => {
      window.__glideStep = 0;
      let sc = el.parentElement;
      for (; sc && sc !== document.body; sc = sc.parentElement) { const o = getComputedStyle(sc).overflowY; if ((o === 'auto' || o === 'scroll') && sc.scrollHeight > sc.clientHeight + 1) break; }
      if (!sc || sc === document.body) sc = document.scrollingElement;
      const view = sc === document.scrollingElement ? { top: 0, bottom: innerHeight } : sc.getBoundingClientRect(), r = el.getBoundingClientRect();
      // The pinned header's bottom (a sticky child of the scroll area, pinned at its top: a bar pinned at the bottom,
      // like the logo editor's Use this framing, is not a header), or the area's own top.
      const headBottom = () => Math.max(view.top, ...[...sc.children].filter((c) => (getComputedStyle(c).position === 'sticky' && getComputedStyle(c).top !== 'auto')).map((c) => c.getBoundingClientRect().bottom));
      // A bar pinned at the bottom covers the area's bottom the same way.
      const footTop = Math.min(view.bottom, ...[...sc.children].filter((c) => getComputedStyle(c).position === 'sticky' && getComputedStyle(c).bottom !== 'auto' && !c.contains(el)).map((c) => c.getBoundingClientRect().top));
      const top = headBottom(), s0 = sc.scrollTop;
      let dy = to != null ? to - s0 : by != null ? by : r.bottom > footTop - margin ? r.bottom - (footTop - margin) : r.top < top + margin ? r.top - (top + margin) : 0;
      dy = Math.max(-s0, Math.min(sc.scrollHeight - sc.clientHeight - s0, dy));
      if (Math.abs(dy) < 1) return 0;
      if (ms >= 300) ms = Math.min(maxMs, Math.max(ms, 2 * Math.abs(dy)));   // `maxMs`: a long glide may ask for more than 1.2 s
      // The ring is kept 9 px below the header (its outline sits 7 px outside the box).
      const clip = (b) => { const hb = headBottom() + 9; if (b.y >= hb || b.y + b.height - hb < 8) return b; return { x: b.x, y: hb, width: b.width, height: b.y + b.height - hb }; };
      const put = () => { if (ringEl && ringEl.isConnected && window.__spot && document.getElementById('__spot')) window.__spot(clip(ringEl.getBoundingClientRect())); };
      return new Promise((done) => {
        let t0 = null, last = s0;
        const f = (now) => {
          if (t0 == null) t0 = now;
          const k = Math.min(1, (now - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
          sc.scrollTo({ top: s0 + dy * e, behavior: 'instant' });
          window.__glideStep = Math.max(window.__glideStep, Math.abs(sc.scrollTop - last)); last = sc.scrollTop;
          put();
          if (k < 1) requestAnimationFrame(f); else done(Math.round(dy));
        };
        requestAnimationFrame(f);
      });
    }, [ringEl, ms, margin, by, to, maxMs]);
  } finally { if (ringEl) await ringEl.dispose(); }
}

/** The largest one-frame step of the last glide; on film it must stay under 40 px (take-22 review). */
export async function glideStep(p, record, tag, what) {
  const step = Math.round(await p.evaluate(() => window.__glideStep || 0));
  console.log(`[${tag} ${what} glide largest frame step px]`, step);
  if (record) assert.ok(step <= 40, `TAKE-22: the ${what} glide moves no more than 40 px in a frame: ${step}`);
  return step;
}

/** Is `loc` wholly inside its scroll area's visible part, below a pinned (sticky) header (so the kit's
 *  scrollIntoViewIfNeeded has nothing to do)? `loc` inside that header counts as seen. */
export const inView = (loc) => loc.evaluate((el) => {
  let sc = el.parentElement;
  for (; sc && sc !== document.body; sc = sc.parentElement) { const o = getComputedStyle(sc).overflowY; if ((o === 'auto' || o === 'scroll') && sc.scrollHeight > sc.clientHeight + 1) break; }
  const v = !sc || sc === document.body ? { top: 0, bottom: innerHeight } : sc.getBoundingClientRect(), r = el.getBoundingClientRect();
  const heads = sc && sc !== document.body ? [...sc.children].filter((c) => (getComputedStyle(c).position === 'sticky' && getComputedStyle(c).top !== 'auto')) : [];
  const top = heads.some((h) => h.contains(el)) ? v.top : Math.max(v.top, ...heads.map((h) => h.getBoundingClientRect().bottom));
  const feet = sc && sc !== document.body ? [...sc.children].filter((c) => getComputedStyle(c).position === 'sticky' && getComputedStyle(c).bottom !== 'auto' && !c.contains(el)) : [];
  const bottom = Math.min(v.bottom, ...feet.map((c) => c.getBoundingClientRect().top));
  return r.top >= top - 0.5 && r.bottom <= bottom + 0.5 && r.bottom <= innerHeight + 0.5;
});

/** Footage check: the largest move of `loc` from one frame to the next, from frameWatch() until frameStop(). Take-22
 *  review: a tap's own scroll-into-view jumped its target 176 px in one frame. */
export const frameWatch = (loc) => loc.evaluate((el) => {
  const w = window.__fw = { max: 0, frames: 0, on: true };
  let last = el.getBoundingClientRect().top;
  const f = () => { if (!w.on || !el.isConnected) return; const y = el.getBoundingClientRect().top; w.max = Math.max(w.max, Math.abs(y - last)); last = y; w.frames++; requestAnimationFrame(f); };
  requestAnimationFrame(f);
});
export async function frameStop(p, tag, what) {
  const fw = await p.evaluate(() => { window.__fw.on = false; return window.__fw; });
  console.log(`[${tag} ${what} largest frame move px]`, JSON.stringify(fw));
  assert.ok(fw.max <= 40, `TAKE-22: ${what} never jumps more than 40 px in a frame through its tap: ` + JSON.stringify(fw));
}

/** Armed just before a menu item's tap: once the ring is taken away (the tap's mark), a plain full dim (the ring's own
 *  30 %) is kept up every frame, through the opening of the sheet `ovSel`, until the next ring goes up (the next line's
 *  first ring, put up as that line starts); the plain dim comes off in the same task (a MutationObserver, before
 *  anything is painted). Logs each frame: frames with neither ring nor dim (gaps), and the sheet's arrival (sheetUp,
 *  once `sheetSel` inside it has stopped moving). */
export async function holdDim(p, sheetSel, ovSel) {
  await p.evaluate(([sheetSel, ovSel]) => {
    if (window.__holdStop) window.__holdStop();
    const log = window.__holdLog = { frames: 0, gaps: 0, dimmed: 0, sheetUp: false, released: false };
    let seen = !!document.getElementById('__spot'), on = true, raf = 0, last = null, still = 0, dimAt = null;
    const dimOn = () => { if (document.getElementById('__holddim')) return; if (dimAt == null) dimAt = performance.now(); const d = document.createElement('div'); d.id = '__holddim'; d.style.cssText = 'position:fixed;inset:0;z-index:2147483645;pointer-events:none;background:rgba(0,0,0,.3)'; document.body.appendChild(d); };
    const dimOff = () => { const d = document.getElementById('__holddim'); if (d) d.remove(); };
    // A ring that goes up once the dim is held is the next line's: the plain dim comes off and the hold ends.
    const check = () => {
      if (!on) return;
      if (document.getElementById('__spot')) { if (dimAt != null) { dimOff(); log.released = true; stop(); } else seen = true; }
      // TAKE-QA B (book-gig review, Dec 27: the dim stayed on 0.5 s while a row was tapped): the dim lifts as the tap
      // lands, as on every other tap. No plain dim is drawn; only the new sheet's arrival is still tracked (sheetUp).
      else if (seen && dimAt == null) dimAt = performance.now();
    };
    const mo = new MutationObserver(check); mo.observe(document.body, { childList: true });
    const stop = () => { on = false; mo.disconnect(); cancelAnimationFrame(raf); clearTimeout(safety); window.__holdStop = null; };
    const safety = setTimeout(() => { stop(); dimOff(); }, 20000);
    window.__holdStop = () => { stop(); dimOff(); };
    const tick = () => {
      if (!on) return;
      check();
      if (!on) return;
      log.frames++;
      const s = document.getElementById('__spot'), d = document.getElementById('__holddim');
      if (seen && !s && !d) log.gaps++;
      if (d) log.dimmed++;
      const ov = document.querySelector(ovSel), t = ov && document.querySelector(sheetSel);
      if (!log.sheetUp && dimAt != null && t) {
        const r = t.getBoundingClientRect(), k = [r.x, r.y, r.width, r.height].map(Math.round).join();
        const moving = ov.getAnimations({ subtree: true }).some((a) => a.playState === 'running' && a.effect && a.effect.getComputedTiming().endTime !== Infinity);
        still = k === last && !moving && r.width > 0 ? still + 1 : 0; last = k;
        if (still >= 3 && performance.now() - dimAt > 300) log.sheetUp = true;
      }
      // TAKE-QA B (timing review, Dec 27): the new screen arrived dark with nothing lit for 1–3 s, until the next line's
      // ring. The plain dim now fades off (0.2 s) as soon as the sheet has stopped moving.
      if (log.sheetUp && !log.released) {
        const d = document.getElementById('__holddim');
        if (d) { d.style.transition = 'opacity .2s ease-out'; d.style.opacity = '0'; setTimeout(() => d.remove(), 220); }
        log.released = true; log.lifted = true; stop(); return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }, [sheetSel, ovSel]);
}

/** The plain run: the kit's ring put on the menu item before the tap (FOOTAGE2 added by the caller). */
export async function holdDimPrep(p, item) {
  await item.scrollIntoViewIfNeeded();
  await item.evaluate((e) => window.__spot(e.getBoundingClientRect()));
}

/** The plain run's proof of holdDim: the sheet up under the held dim with no ring, then the next line's first ring (put up
 *  here on `ringSel`, as the kit's R.spot does on film): no frame without a dim, and the plain dim gone once it's up. */
export async function holdDimProof(p, ringSel, label, tag) {
  await p.waitForFunction(() => window.__holdLog && window.__holdLog.sheetUp, null, { timeout: 15000 });
  await p.waitForTimeout(300);
  const lifted = await p.evaluate(() => !document.getElementById('__holddim') && !document.getElementById('__spot'));
  await p.locator(ringSel).first().evaluate((t) => window.__spot(t.getBoundingClientRect()));
  const log = await p.evaluate(() => ({ ...window.__holdLog, plainDimLeft: !!document.getElementById('__holddim') }));
  console.log(`[${tag} hold dim ${label}]`, JSON.stringify({ ...log, lifted }));
  assert.ok(lifted, `TAKE-QA B: once the sheet has stopped, nothing is dimmed or ringed until its line (${label})`);
  assert.ok(log.dimmed === 0 && log.sheetUp && log.lifted && !log.plainDimLeft, `TAKE-QA B: the dim lifted as the tap landed, with no plain dim over the opening (${label}): ` + JSON.stringify(log));
  await p.evaluate(() => window.__spot(null));
}

/** A close X in a sticky header (take-21 review, stage-setlist): the sheet (the X's scroll area) is glided to its top
 *  first (the ring on `ring`, if one is up, moving with it), then `tapX()` (the line's ringed tap) runs with the sheet
 *  watched: it must not scroll while the X is ringed and tapped. */
export async function xStill(p, x, tapX, { ring = null, record = false, tag = '' } = {}) {
  console.log(`[${tag} X glide px]`, await glide(p, x, { ring, to: 0, ms: record ? 650 : 100 }));
  await glideStep(p, record, tag, 'X');
  const top = await x.evaluate((el) => {
    let sc = el.parentElement;
    for (; sc && sc !== document.body; sc = sc.parentElement) { const o = getComputedStyle(sc).overflowY; if ((o === 'auto' || o === 'scroll') && sc.scrollHeight > sc.clientHeight + 1) break; }
    if (!sc || sc === document.body) sc = document.scrollingElement;
    window.__xMoved = 0; const s0 = sc.scrollTop;
    sc.addEventListener('scroll', () => { window.__xMoved = Math.max(window.__xMoved, Math.abs(sc.scrollTop - s0)); });
    return s0;
  });
  assert.equal(top, 0, 'the sheet is at its top before the X is ringed');
  await tapX();
  const moved = await p.evaluate(() => window.__xMoved);
  console.log(`[${tag} X step sheet moved px]`, moved);
  assert.equal(moved, 0, 'TAKE-21: the sheet does not scroll while the X is ringed and tapped');
}

/** Waits until `loc` has not moved or resized for `ms` (measured each frame), so a ring goes onto a settled sheet
 *  (band-look take-1 review: the sheet shrank, regrew and scrolled after a pick, and a ring went up mid-move). */
export async function stillFor(p, loc, ms = 300, timeout = 8000) {
  await loc.waitFor({ state: 'visible', timeout });
  return loc.evaluate((el, [ms, timeout]) => new Promise((done) => {
    const t0 = performance.now(); let last = null, since = t0;
    const f = (now) => {
      const r = el.getBoundingClientRect(), k = [r.x, r.y, r.width, r.height].map(Math.round).join();
      if (k !== last) { last = k; since = now; }
      if (now - since >= ms || now - t0 > timeout) done(Math.round(now - t0)); else requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  }), [ms, timeout]);
}
