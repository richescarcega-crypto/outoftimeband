// Footage helpers for the lessons reworded in the Dec 24 language pass (announcement, band-look, remove-member,
// cancel-invite), made from tutorial-stagesetlist's local glide() and holdDim() (its frame review) so the shared kit
// stays unchanged. Footage only (page code; a person would swipe, and nothing here changes what the app does):
//   - glide(): a sheet is scrolled by easing its scroll position each frame, the gold ring moving with it, instead of
//     the kit's one-frame jump (scrollIntoViewIfNeeded);
//   - holdDim(): from a menu item's tap until the sheet it opens has stopped moving, a plain dim is kept up every frame
//     (the menu closing showed the page bright for a frame or two before the new sheet), then the ring goes straight
//     onto the next line's first target. holdDimProof() is the plain run's check of it.
import assert from 'node:assert/strict';

/** Glide `loc`'s scroll area so `loc` sits at least `margin` px inside its visible part, eased over `ms`; `by` (px)
 *  glides that far instead. The ring is moved with the content in the same frame, onto `ring` (an element). Returns
 *  the px moved. */
export async function glide(p, loc, { ring = null, ms = 600, margin = 24, by = null } = {}) {
  const ringEl = ring ? await ring.elementHandle() : null;
  try {
    return await loc.evaluate((el, [ringEl, ms, margin, by]) => {
      let sc = el.parentElement;
      for (; sc && sc !== document.body; sc = sc.parentElement) { const o = getComputedStyle(sc).overflowY; if ((o === 'auto' || o === 'scroll') && sc.scrollHeight > sc.clientHeight + 1) break; }
      if (!sc || sc === document.body) sc = document.scrollingElement;
      const view = sc === document.scrollingElement ? { top: 0, bottom: innerHeight } : sc.getBoundingClientRect(), r = el.getBoundingClientRect();
      const s0 = sc.scrollTop;
      let dy = by != null ? by : r.bottom > view.bottom - margin ? r.bottom - (view.bottom - margin) : r.top < view.top + margin ? r.top - (view.top + margin) : 0;
      dy = Math.max(-s0, Math.min(sc.scrollHeight - sc.clientHeight - s0, dy));
      if (Math.abs(dy) < 1) return 0;
      const put = () => { if (ringEl && ringEl.isConnected && window.__spot && document.getElementById('__spot')) window.__spot(ringEl.getBoundingClientRect()); };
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
    }, [ringEl, ms, margin, by]);
  } finally { if (ringEl) await ringEl.dispose(); }
}

/** Armed just before a menu item's tap: once the ring is taken away (the tap's mark), a plain full dim (the ring's own
 *  30 %) is kept up every frame until `ringSel` has appeared inside `ovSel` and stopped moving (no running animation in
 *  `ovSel`), then the ring goes onto `ringSel` and the plain dim comes off in the same frame. Logs each frame, and
 *  frames with neither ring nor dim (gaps). */
export async function holdDim(p, ringSel, ovSel) {
  await p.evaluate(([ringSel, ovSel]) => {
    if (window.__holdStop) window.__holdStop();
    const log = window.__holdLog = { frames: 0, gaps: 0, dimmed: 0, rung: false };
    let seen = !!document.getElementById('__spot'), on = true, raf = 0, last = null, still = 0, dimAt = null;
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
      const ov = document.querySelector(ovSel), t = ov && document.querySelector(ringSel);
      if (seen && t) {
        const r = t.getBoundingClientRect(), k = [r.x, r.y, r.width, r.height].map(Math.round).join();
        const moving = ov.getAnimations({ subtree: true }).some((a) => a.playState === 'running' && a.effect && a.effect.getComputedTiming().endTime !== Infinity);
        still = k === last && !moving && r.width > 0 ? still + 1 : 0; last = k;
        // 0.3 s after the dim went up at the least: the kit's tap clears its ring (window.__spot(null)) just after the click.
        if (still >= 3 && dimAt != null && performance.now() - dimAt > 300) {
          if (window.__spot) window.__spot(r);
          if (document.getElementById('__spot')) { dimOff(); log.rung = true; stop(); return; }
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }, [ringSel, ovSel]);
}

/** The plain run: the kit's ring put on the menu item before the tap (FOOTAGE2 added by the caller). */
export async function holdDimPrep(p, item) {
  await item.scrollIntoViewIfNeeded();
  await item.evaluate((e) => window.__spot(e.getBoundingClientRect()));
}

/** The plain run's proof of holdDim: no frame without a dim between the tap and the new sheet, and the ring on `ringSel`. */
export async function holdDimProof(p, ringSel, label, tag) {
  await p.waitForFunction(() => window.__holdLog && window.__holdLog.rung, null, { timeout: 15000 });
  const log = await p.evaluate(() => window.__holdLog);
  const on = await p.locator(ringSel).first().evaluate((t) => { const a = document.getElementById('__spot'); if (!a) return false; const r = a.getBoundingClientRect(), g = t.getBoundingClientRect(); return Math.abs(r.left + 7 - Math.max(g.left, 13)) < 2 && Math.abs(r.top + 7 - Math.max(g.top, 13)) < 2; });
  console.log(`[${tag} hold dim ${label}]`, JSON.stringify({ ...log, ringOn: on }));
  assert.equal(log.gaps, 0, `FRAME-REVIEW: no bright frame between the menu and ${label}: ` + JSON.stringify(log));
  assert.ok(log.dimmed > 0 && on, `the dim was held and the ring went onto ${label}: ` + JSON.stringify(log));
  await p.evaluate(() => window.__spot(null));
}
