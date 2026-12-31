// Recording only. Ring the control, hold on it while the line names it (at least HOLD_MS, so a viewer finds it before
// anything moves), tap, then let the new screen sit (AFTER_MS) before the next step. Returns when the ring went up and
// when the tap landed (ms), so the recorder can report the shortest hold.
export const HOLD_MS = 1800, AFTER_MS = 2000;
/** `settle`, when given, replaces the AFTER_MS hold: e.g. wait only until the toast the tap brings is up, so its line
 *  can start at once (Rich: a toast is spoken about while it's up). */
/** STEADY-TAP (Riffley trial, Dec 30: nine taps 0.13 to 0.45 s late, as the page was asked five things between the words' end and
 *  the press, each slow over a blurred sheet): with `steady`, one question finds where to press, checks nothing covers it and
 *  puts the mark down; the press follows 0.11 s later. A lesson asks for it with L.steadyTaps. */
export async function performLessonTap(page, target, finishLine, settle = null, onRing = null, steady = false) {

  await target.scrollIntoViewIfNeeded();
  // RING-INSET (Dec 28, phone-calendar's key beside the logo): a footage-only data-tut-ring-inset="N" on the target rings
  // N px inside its box (a rotated icon's box is wider than the icon itself).
  // RING-PAD (sub-gig review, Dec 28: a title's ring reached past its words to the card's edge): data-tut-ring-pad="t,r,b,l"
  // grows (or, negative, shrinks) each side of the ring's box.
  const pointAtTarget = () => target.evaluate(el => {
    if (window.__ringBox && window.__fieldLabel(el)) { window.__spot(window.__ringBox(el)); window.__ringFollow(el); return; }   // RING-FIELD: with its label
    const r = el.getBoundingClientRect(), n = +(el.getAttribute('data-tut-ring-inset') || 0);
    const pd = (el.getAttribute('data-tut-ring-pad') || '0,0,0,0').split(',').map(Number);
    const x = r.x + n - pd[3], y = r.y + n - pd[0], w = r.width - 2 * n + pd[1] + pd[3], h = r.height - 2 * n + pd[0] + pd[2];
    window.__spot({ x, y, width: w, height: h, left: x, top: y, right: x + w, bottom: y + h }); });
  await pointAtTarget();
  const ringAt = Date.now();
  // RING-THEN-SPEAK: the recorder starts the line's voice from the moment the ring is up (recorder: say/commit).
  if (onRing) onRing();
  let tapAt;
  try {
    // Contacts/pay-me reviews (Dec 23): a target ringed at its own word near the line's end was still held the full
    // HOLD_MS, so the tap came 1–1.6 s after the words. The line is waited for; after it, the ring holds only until it
    // has been up 1 s (a viewer still finds it), and never more than 0.15 s past the words.
    await finishLine();
    const up = Date.now() - ringAt;
    if (steady) {
      if (up < 1000) await page.waitForTimeout(1000 - up);   // a viewer finds the ring first
      const t0 = Date.now();
      const at = await target.evaluate((el) => {
        const o = el.getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(el); const t = r.getBoundingClientRect();
        const w = t.width && t.height && t.width <= o.width * 0.7 ? t : o, x = w.left + w.width / 2, y = w.top + w.height / 2, h = document.elementFromPoint(x, y);
        if (!h || !(el === h || el.contains(h) || h.contains(el))) return null;
        if (window.__premark) window.__premark(x, y);
        return [x, y];
      });
      if (!at) throw new Error('STEADY-TAP: something covers the control');
      await page.waitForTimeout(Math.max(40, 130 - (Date.now() - t0)));
      tapAt = Date.now();
      await page.mouse.click(at[0], at[1]);
      await page.mouse.move(0, 0);
    } else {
    await page.waitForTimeout(Math.max(0, Math.min(HOLD_MS - 180 - up, Math.max(1000 - up, 150))));
    await pointAtTarget();
    await page.waitForTimeout(60);
    // The mark goes down on the named button ~0.12 s before the press, so it's seen there before the screen reacts.
    const b = await target.boundingBox();
    // Phone-calendar take-2 review: a full-width row or label was tapped in its middle, on blank space beside its words.
    // When the words fill well under the box, the finger (and its mark) goes on the words; the ring stays on the box.
    const words = await target.evaluate((el) => {
      const r = document.createRange(); r.selectNodeContents(el); const t = r.getBoundingClientRect(), o = el.getBoundingClientRect();
      if (!t.width || !t.height || t.width > o.width * 0.7) return null;
      return { x: t.left - o.left + t.width / 2, y: t.top - o.top + t.height / 2 };
    }).catch(() => null);
    const at = words && b ? { x: b.x + words.x, y: b.y + words.y } : b ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null;
    if (at) await page.evaluate(([x, y]) => window.__premark && window.__premark(x, y), [at.x, at.y]);
    await page.waitForTimeout(120);
    tapAt = Date.now();
    await target.click(words ? { position: words } : undefined);
    // A finger leaves the screen: the pointer goes to the corner, so nothing the tap opens under it takes a hover (the
    // day sheet's Blackout row sat 2 px over, Dec 28).
    await page.mouse.move(0, 0);
    }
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
  d.className = '__ripple'; window.__lastTap = { x: x, y: y };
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
// GESTURE (profile-photo take-2 review, Dec 24): a slide or drag isn't a tap. While a test has set window.__gesture
// (gesture(page, true), footage only), a press keeps the ring and dim, and its finger dot follows the pointer for the
// whole gesture, fading only once it lifts (it faded 0.5 s in, and the ring dropped, as if the control moved by itself).
function follow(e) {
  var d = document.createElement('div');
  d.className = '__ripple __finger';
  d.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;left:' + (e.clientX - ${size / 2}) + 'px;top:' + (e.clientY - ${size / 2}) + 'px;width:${size}px;height:${size}px;border-radius:50%;background:${fill};border:${border};box-shadow:0 0 0 2px rgba(10,22,48,.9);transition:opacity .3s ease-out;';
  (document.body || document.documentElement).appendChild(d);
  function mv(ev) { d.style.left = (ev.clientX - ${size / 2}) + 'px'; d.style.top = (ev.clientY - ${size / 2}) + 'px'; }
  function up() { removeEventListener('pointermove', mv, true); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); d.style.opacity = '0'; setTimeout(function () { d.remove(); }, 320); }
  addEventListener('pointermove', mv, true); addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
}
addEventListener('pointerdown', function (e) {
  if (window.__gesture) { window.__pre = null; follow(e); return; }
  var p = window.__pre; window.__pre = null;
  if (p && performance.now() - p.at < 700 && Math.abs(p.x - e.clientX) < 40 && Math.abs(p.y - e.clientY) < 40) return;
  mark(e.clientX, e.clientY, e.target);
}, true);
})();`;

/** GESTURE: footage only. Between gesture(page, true) and gesture(page, false), a press is a slide or drag: the ring and
 *  dim stay up and the finger dot follows the pointer until it lifts (tapRipple). No effect without the footage script. */
export const gesture = (page, on) => page.evaluate((v) => { window.__gesture = v; }, !!on);
