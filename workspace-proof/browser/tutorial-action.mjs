// Recording only. Ring the control, hold on it while the line names it (at least HOLD_MS, so a viewer finds it before
// anything moves), tap, then let the new screen sit (AFTER_MS) before the next step. Returns when the ring went up and
// when the tap landed (ms), so the recorder can report the shortest hold.
export const HOLD_MS = 1800, AFTER_MS = 2000;
/** `settle`, when given, replaces the AFTER_MS hold: e.g. wait only until the toast the tap brings is up, so its line
 *  can start at once (Rich: a toast is spoken about while it's up). */
export async function performLessonTap(page, target, finishLine, settle = null, onRing = null) {

  await target.scrollIntoViewIfNeeded();
  const pointAtTarget = () => target.evaluate(el => window.__spot(el.getBoundingClientRect()));
  await pointAtTarget();
  const ringAt = Date.now();
  // RING-THEN-SPEAK: the recorder starts the line's voice from the moment the ring is up (recorder: say/commit).
  if (onRing) onRing();
  let tapAt;
  try {
    await Promise.all([finishLine(), page.waitForTimeout(HOLD_MS - 180)]);
    await pointAtTarget();
    await page.waitForTimeout(60);
    // The mark goes down on the named button ~0.12 s before the press, so it's seen there before the screen reacts.
    const b = await target.boundingBox();
    if (b) await page.evaluate(([x, y]) => window.__premark && window.__premark(x, y), [b.x + b.width / 2, b.y + b.height / 2]);
    await page.waitForTimeout(120);
    tapAt = Date.now();
    await target.click();
  } finally {
    await page.evaluate(() => window.__spot(null));
  }
  if (settle) await settle(); else await page.waitForTimeout(AFTER_MS);
  return { ringAt, tapAt };
}

export const pointerStyle = `
#__spot {
  box-sizing:border-box;
  outline:3px solid #61ffe4;
  box-shadow:0 0 0 5px #112238!important;
  animation:none!important;
}
#__spot::after {
  content:"";
  position:absolute;
  top:-18px;
  left:50%;
  transform:translateX(-50%);
  border:8px solid transparent;
  border-top:14px solid #61ffe4;
  border-bottom:0;
  filter:drop-shadow(0 1px 1px #112238);
}
#__spot[data-below]::after {
  top:auto;
  bottom:-18px;
  transform:translateX(-50%) rotate(180deg);
}`;

/** The footage's tap ripple, as an init-script snippet (recording only). A tap ends the ring at once: the gold ring
 *  and dim (#__spot) go on pointerdown, so nothing is left outlining the old spot. The ripple then plays out (0.9 s)
 *  only while the screen it was tapped on is still there: from 0.12 s on, as soon as the screen changes under it (a
 *  sheet, modal or new screen now covers the tap point, the tapped control is gone, hidden or moved, or the page
 *  navigates), it is removed that frame. Before Dec 14 it always stayed 0.9 s and read as a second tap on whatever
 *  opened over it (reviewers, every lesson). `fill`/`border`: the ripple's CSS colours. */
export const tapRipple = (fill, border, size = 52, grow = 1.7) => `(function () {
function mark(x, y, el) {
  var sp = document.getElementById('__spot'); if (sp) sp.remove();
  var d = document.createElement('div'), t0 = performance.now(), gone = false;
  d.className = '__ripple';
  d.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;left:' + (x - ${size / 2}) + 'px;top:' + (y - ${size / 2}) + 'px;width:${size}px;height:${size}px;border-radius:50%;background:${fill};border:${border};box-shadow:0 0 0 2px rgba(10,22,48,.9);transition:transform .6s ease-out,opacity .6s ease-out;';
  (document.body || document.documentElement).appendChild(d);
  var r0 = el && el.getBoundingClientRect ? el.getBoundingClientRect() : null;
  function clear() { if (gone) return; gone = true; d.remove(); removeEventListener('hashchange', clear); removeEventListener('popstate', clear); removeEventListener('pagehide', clear); }
  function moved() {
    if (!el || !el.isConnected || !r0) return true;
    var r = el.getBoundingClientRect();
    if (!r.width || !r.height || Math.abs(r.left - r0.left) > 4 || Math.abs(r.top - r0.top) > 4) return true;
    var cs = getComputedStyle(el); if (cs.visibility === 'hidden' || +cs.opacity === 0) return true;
    var h = document.elementFromPoint(x, y);
    return !!h && h !== el && !el.contains(h) && !h.contains(el);
  }
  function watch() {
    if (gone) return;
    var t = performance.now() - t0;
    if (t >= 900 || (t >= 120 && moved())) { clear(); return; }
    requestAnimationFrame(watch);
  }
  addEventListener('hashchange', clear); addEventListener('popstate', clear); addEventListener('pagehide', clear);
  setTimeout(function () { if (!gone) { d.style.transform = 'scale(${grow})'; d.style.opacity = '0'; } }, 150);
  setTimeout(clear, 900);
  requestAnimationFrame(watch);
}
// Lesson review r10 (Dec 23): the mark is drawn a few frames BEFORE the press (__premark), on the button the line names,
// over the screen it's on. Drawn on pointerdown, it first showed in the same frame as the new screen, on another control.
window.__premark = function (x, y) { var el = document.elementFromPoint(x, y); window.__pre = { x: x, y: y, at: performance.now() }; mark(x, y, el); };
addEventListener('pointerdown', function (e) {
  var p = window.__pre; window.__pre = null;
  if (p && performance.now() - p.at < 700 && Math.abs(p.x - e.clientX) < 40 && Math.abs(p.y - e.clientY) < 40) return;
  mark(e.clientX, e.clientY, e.target);
}, true);
})();`;
