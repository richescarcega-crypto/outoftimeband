// TAKE-QA (request 480, the Dec 27 timing review of 14 lessons): checks run while a lesson is filmed, for the faults the
// reviewers found again and again. Footage only: the page part is added to the footage script (FOOTAGE2), and the kit
// reads its log as the lesson runs; the cut (cut2) fails a take whose kept footage shows any of them.
//   A  RING-TEXT   the gold ring's border (or its dark outline) crosses words that aren't inside the ring: a label above,
//                  a time beside, the line below. The ring's padding now shrinks, side by side, to the free gap (0–7 px);
//                  when even that crosses words, ring the whole row or card instead.
//   B  DIM-UNLIT   the screen is dimmed with nothing lit for more than 0.7 s (a tap opened a new screen and the dim stayed).
//   C  NOT-LOADED  a picture that appears late on screen (it took over 150 ms to load where it was already shown), a
//                  photo that replaces its initials placeholder, or "Loading…" words on screen.
//   D  RING-CLIPPED the ringed thing isn't wholly in view: cut off by its sheet's edge, a pinned header or footer, or the
//                  screen, for 0.25 s or more.
//   E  END-HOLD    (in cut2, on the mixed audio) the picture holds 1.5–3 s after the last word.
//   F  TAP-TIME    (in the recorder) every narrated tap lands within 0.15 s of its line's last word.
// Times in the page log are wall-clock ms (performance.timeOrigin + now: the lesson clock only changes Date).
import assert from 'node:assert/strict';

export const QA_PAGE = String.raw`
(function () {
  // Date.now(), the same wall clock as the kit's (performance.timeOrigin + now() drifts from it by tenths of a second).
  var now = function () { return Date.now(); };
  var log = window.__qaLog = [], open = {}, seq = 0;
  function begin(key, k, info) { if (!open[key]) open[key] = { id: ++seq, k: k, a: now(), info: info }; open[key].b = now(); open[key].seen = true; }
  function sweep() { for (var key in open) { var o = open[key]; if (!o.seen) { log.push({ id: o.id, k: o.k, a: o.a, b: o.b, info: o.info }); delete open[key]; } else o.seen = false; } }
  window.__qaDrain = function () { var out = log.splice(0); for (var key in open) { var o = open[key]; out.push({ id: o.id, k: o.k, a: o.a, b: now(), info: o.info, open: true }); } return out; };
  function shown(el) {
    if (!el || !el.isConnected) return false;
    var cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none') return false;
    var r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1 || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) return false;
    var x = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), y = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2));
    var h = document.elementFromPoint(x, y);
    return !!h && (h === el || el.contains(h) || h.contains(el));
  }
  // Words on screen near a box, as glyph boxes (the text's line box, trimmed of its leading), with what they say.
  function words(r, near) {
    var out = [], L = r.x - near, T = r.y - near, R = r.x + r.width + near, B = r.y + r.height + near;
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: function (n) { return /\S/.test(n.nodeValue) ? 1 : 3; } });
    var range = document.createRange(), seen = new Map();
    for (var n = w.nextNode(); n; n = w.nextNode()) {
      var p = n.parentElement; if (!p || p.closest('#__spot, .__ripple, script, style, [aria-hidden="true"] svg')) continue;
      var pb = seen.get(p); if (!pb) { pb = p.getBoundingClientRect(); seen.set(p, pb); }
      if (pb.right < L || pb.left > R || pb.bottom < T || pb.top > B) continue;
      range.selectNodeContents(n);
      var rs = range.getClientRects();
      for (var i = 0; i < rs.length; i++) {
        var q = rs[i]; if (q.width < 2 || q.height < 4) continue;
        var g = { x: q.left + 1, y: q.top + q.height * 0.18, r: q.right - 1, b: q.bottom - q.height * 0.12, t: n.nodeValue.trim().slice(0, 40), el: p };
        if (g.r < L || g.x > R || g.b < T || g.y > B) continue;
        var cx = Math.min(innerWidth - 1, Math.max(0, (g.x + g.r) / 2)), cy = Math.min(innerHeight - 1, Math.max(0, (g.y + g.b) / 2));
        var h = document.elementFromPoint(cx, cy); if (!h || !(h === p || p.contains(h) || h.contains(p))) continue;
        out.push(g);
      }
    }
    document.querySelectorAll('input, textarea, select').forEach(function (el) {
      var t = el.tagName === 'SELECT' ? (el.selectedOptions[0] || {}).text : (el.value || el.placeholder);
      if (!t || el.type === 'hidden' || el.type === 'checkbox' || el.type === 'radio' || el.type === 'range') return;
      var b = el.getBoundingClientRect(); if (b.right < L || b.left > R || b.bottom < T || b.top > B || !shown(el)) return;
      var cs = getComputedStyle(el), pl = parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth), pt = parseFloat(cs.paddingTop) + parseFloat(cs.borderTopWidth);
      var pr = parseFloat(cs.paddingRight) + parseFloat(cs.borderRightWidth), pbm = parseFloat(cs.paddingBottom) + parseFloat(cs.borderBottomWidth);
      var h = b.height - pt - pbm; if (h < 4) return;
      out.push({ x: b.left + pl, y: b.top + pt + h * 0.18, r: b.right - pr, b: b.bottom - pbm - h * 0.12, t: String(t).trim().slice(0, 40), el: el });
    });
    return out;
  }
  var inside = function (g, x, y, r, b) { return g.x >= x - 0.5 && g.y >= y - 0.5 && g.r <= r + 0.5 && g.b <= b + 0.5; };
  var meets = function (g, x, y, r, b) { return g.r > x && g.x < r && g.b > y && g.y < b; };
  // A: each side's padding, up to 7 px, shrinks to the free gap to the nearest words outside the box on that side.
  window.__ringPad = function (r) {
    var ws = words(r, 14), x = r.x, y = r.y, R = r.x + r.width, B = r.y + r.height, gap = { l: 99, t: 99, r: 99, b: 99 };
    ws.forEach(function (g) {
      if (inside(g, x, y, R, B)) return;
      var hov = g.r > x - 9 && g.x < R + 9, vov = g.b > y - 9 && g.y < B + 9;
      if (hov && g.b <= y + 0.5) gap.t = Math.min(gap.t, y - g.b);
      if (hov && g.y >= B - 0.5) gap.b = Math.min(gap.b, g.y - B);
      if (vov && g.r <= x + 0.5) gap.l = Math.min(gap.l, x - g.r);
      if (vov && g.x >= R - 0.5) gap.r = Math.min(gap.r, g.x - R);
    });
    var p = function (v) { return Math.max(0, Math.min(7, Math.floor(v - 3))); };
    return { l: p(gap.l), t: p(gap.t), r: p(gap.r), b: p(gap.b) };
  };
  // The ring's drawn band: from 2 px outside its box (the dark outline) to 3 px inside (the gold border).
  function ringHits(s) {
    var b = s.getBoundingClientRect(), ox = b.left - 2, oy = b.top - 2, oR = b.right + 2, oB = b.bottom + 2, ix = b.left + 3, iy = b.top + 3, iR = b.right - 3, iB = b.bottom - 3;
    return words({ x: b.left, y: b.top, width: b.width, height: b.height }, 4).filter(function (g) {
      return meets(g, ox, oy, oR, oB) && !inside(g, ix, iy, iR, iB);
    }).map(function (g) { return g.t; });
  }
  // D: the visible part of the ringed box's scroll area (its sheet), below a pinned header and above a pinned footer.
  function clipped(r) {
    if (!r || r.width < 1) return null;
    if (r.y < -1 || r.x < -1 || r.y + r.height > innerHeight + 1 || r.x + r.width > innerWidth + 1) return 'off the screen';
    var pts = [[r.x + r.width / 2, r.y + r.height / 2], [r.x + 2, r.y + 2], [r.x + r.width - 2, r.y + 2], [r.x + 2, r.y + r.height - 2], [r.x + r.width - 2, r.y + r.height - 2]];
    var hits = pts.map(function (q) { return document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, q[0])), Math.min(innerHeight - 1, Math.max(0, q[1]))); }).filter(function (h) { return h && h !== document.body && h !== document.documentElement && !h.closest('#__spot, .__ripple'); });
    if (!hits.length) return 'nothing under it';
    // The ringed thing's own containers only: a corner can fall past a rounded edge onto the page beneath (a toast over
    // a sheet), whose sheet doesn't hold what's ringed.
    var c0 = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.x + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.y + r.height / 2)));
    for (var hi = 0; hi < hits.length; hi++) {
      var c = hits[hi];
      for (var a = c; a && a !== document.body && a !== document.documentElement; a = a.parentElement) {
        if (c0 && !a.contains(c0)) continue;
        var cs = getComputedStyle(a); if (cs.overflowY === 'visible' && cs.overflowX === 'visible') continue;
        var v = a.getBoundingClientRect(), top = v.top, bot = v.bottom;
        // A clipping box inside the ringed box is part of what's ringed (a day cell's icon strip), not its sheet.
        if (v.left >= r.x - 3 && v.top >= r.y - 3 && v.right <= r.x + r.width + 3 && v.bottom <= r.y + r.height + 3) continue;
        [].forEach.call(a.children, function (k) { var ks = getComputedStyle(k); if (ks.position !== 'sticky' || k.contains(c)) return; var kb = k.getBoundingClientRect(); if (ks.top !== 'auto' && kb.bottom > top && kb.top <= v.top + 2) top = kb.bottom; if (ks.bottom !== 'auto' && kb.top < bot && kb.bottom >= v.bottom - 2) bot = kb.top; });
        if (r.y < top - 1.5 || r.y + r.height > bot + 1.5 || r.x < v.left - 1.5 || r.x + r.width > v.right + 1.5) return 'cut off by ' + (a.id ? '#' + a.id : a.className ? '.' + String(a.className).split(' ')[0] : a.tagName) + ' (box ' + Math.round(r.y) + '–' + Math.round(r.y + r.height) + ', visible ' + Math.round(top) + '–' + Math.round(bot) + ')';
      }
    }
    return null;
  }
  window.__qaClip = clipped;
  // C: pictures, by when they were put on the page and when they finished loading.
  var born = new WeakMap(), ph = new WeakMap();
  var PH = '.oot-initials, .oot-bv-ini';
  function note(n) {
    if (n.nodeType !== 1) return;
    if (n.tagName === 'IMG') born.set(n, now());
    if (n.querySelectorAll) n.querySelectorAll('img').forEach(function (i) { born.set(i, now()); });
  }
  var keyOf = function (el) { if (!el || !el.closest) return null; var k = el.closest('[data-mid],[data-uid],[data-member],[data-id],[data-cid]'); return k ? ['data-mid', 'data-uid', 'data-member', 'data-id', 'data-cid'].map(function (a) { var v = k.getAttribute(a); return v ? '[' + a + '="' + v + '"]' : ''; }).join('') : null; };
  var mo = new MutationObserver(function (ms) {
    var gone = [];
    ms.forEach(function (m) {
      if (m.type === 'attributes') { if (m.target.tagName === 'IMG') born.set(m.target, now()); return; }
      m.addedNodes.forEach(note);
      m.removedNodes.forEach(function (n) { if (n.nodeType !== 1) return; var list = n.matches && n.matches(PH) ? [n] : [].slice.call(n.querySelectorAll ? n.querySelectorAll(PH) : []); list.forEach(function (e) { var s = ph.get(e); if (s) gone.push({ e: e, s: s, k: keyOf(m.target) || keyOf(e) }); }); });
    });
    gone.forEach(function (x) { var k = x.k; if (k && document.querySelector(k + ' img')) log.push({ id: ++seq, k: 'swap', a: x.s.a, b: x.s.b, info: 'a photo replaced its initials "' + x.e.textContent.trim() + (x.e.dataset.i || '') + '"' }); });
  });
  var watch = function () { mo.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] }); };
  if (document.documentElement) watch(); else document.addEventListener('readystatechange', watch, { once: true });
  document.addEventListener('load', function (e) {
    var i = e.target; if (!i || i.tagName !== 'IMG') return;
    var b0 = born.get(i), t = now();
    if (b0 == null) { var en = performance.getEntriesByName(i.currentSrc || i.src)[0]; if (en) b0 = performance.timeOrigin + en.startTime; }
    if (b0 == null || t - b0 < 150) return;
    var r = i.getBoundingClientRect(); if (r.width < 12 || r.height < 12 || !shown(i)) return;
    log.push({ id: ++seq, k: 'pop', a: b0, b: t, info: 'a picture loaded ' + Math.round(t - b0) + ' ms after it was put on screen (' + (i.className || i.alt || 'img') + ')' });
  }, true);
  // S (book-gig review, Dec 27: after Add gig the Calendar showed a frame without the new gig): a save's tap, armed by
  // the kit (window.__qaFreshFn, a page function true once the screen shows the change), logs the time from just after
  // the press (its mark, 0.15 s) until the screen is up to date. The kit cuts that time; any of it left fails the take.
  document.addEventListener('pointerdown', function () {
    var f = window.__qaFreshFn, arg = window.__qaFreshArg; if (!f) return;
    window.__qaFreshFn = null;
    var a = now() + 150;
    (function poll() {
      var ok = false; try { ok = !!f(arg); } catch (e) {}
      if (!ok) { requestAnimationFrame(poll); return; }
      var b = now(); if (b > a) log.push({ id: ++seq, k: 'stale', a: a, b: b, info: 'the screen from before the save still shows ' + Math.round(b - a + 150) + ' ms after the tap' });
    })();
  }, true);
  var tick = 0;
  setInterval(function () {
    if (!document.body) return;
    tick++;
    var s = document.getElementById('__spot'), lit = s && s.style.borderColor !== 'transparent';
    if (lit && window.__ringR) {
      ringHits(s).forEach(function (t) { begin('ring:' + t, 'ring', 'the ring crosses "' + t + '"'); });
      var c = clipped(window.__ringR); if (c) begin('clip', 'clip', 'the ringed box is ' + c);
    }
    if ((document.getElementById('__holddim') && !s) || (s && !lit)) begin('dim', 'dim', 'dimmed with nothing lit');
    if (lit) begin('lit', 'lit', '');   // G: when a ring is up (for the ring-at-line-start check)
    document.querySelectorAll(PH).forEach(function (e) { if (shown(e)) { var v = ph.get(e); if (!v) ph.set(e, v = { a: now() }); v.b = now(); } });
    {
      var x = document.evaluate('//text()[contains(., "Loading")]', document.body, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
      for (var j = 0; j < x.snapshotLength; j++) { var p = x.snapshotItem(j).parentElement; if (p && shown(p) && /Loading\b/.test(p.textContent)) begin('loading:' + p.textContent.trim().slice(0, 30), 'loading', '"' + p.textContent.trim().slice(0, 40) + '" on screen'); }
    }
    sweep();
  }, 100);
})();`;

// How long a fault may show in the kept footage before the take fails (s).
// B: a ring taken away keeps its dim 0.26 s (TUT-RING-FLICKER), so 0.35 s; the book-gig review (Dec 27) flagged 0.53 s.
// S: none of a save's stale screen may stay (one frame at most).
const LIMIT = { ring: 0.1, clip: 0.25, dim: 0.35, pop: 0.07, swap: 0.07, loading: 0.07, stale: 0.04 };
const NAME = { ring: 'A RING-TEXT', clip: 'D RING-CLIPPED', dim: 'B DIM-UNLIT', pop: 'C NOT-LOADED', swap: 'C NOT-LOADED', loading: 'C NOT-LOADED', stale: 'S STALE-AFTER-SAVE' };

/** The kit's side: read each phone's log as the lesson runs (fire and forget; `wait` to await it). */
export function qaCollector() {
  const items = new Map(), whoOf = new WeakMap();
  const drain = (s) => {
    if (!s || !s.page || s.page.isClosed()) return Promise.resolve();
    return s.page.evaluate(() => (window.__qaDrain ? window.__qaDrain() : [])).then((xs) => {
      for (const x of xs) items.set(s.t0 + ':' + x.id, { ...x, s, a: (x.a - s.t0) / 1000, b: (x.b - s.t0) / 1000 });
    }).catch(() => {});
  };
  return { drain, whoOf, items };
}

/** The kept footage's faults: for each phone segment [g.s, g.e] (phone-clock s), each logged fault overlapping it by
 *  more than its limit, with its time in the film (before any VIDEO-OFFSET shift). */
export function qaProblems(qa, plan) {
  if (!qa) return [];
  const out = [];
  let off = 0;
  const offs = plan.map((g) => { const o = off; off += g.e - g.s; return o; });
  for (const x of qa.items.values()) {
    const who = qa.whoOf.get(x.s);
    if (!(x.k in LIMIT)) continue;
    plan.forEach((g, i) => {
      if (g.who !== who) return;
      const a = Math.max(x.a, g.s), b = Math.min(x.b, g.e);
      if (b - a > LIMIT[x.k]) out.push(`${NAME[x.k]} ${who} at film ${(offs[i] + a - g.s).toFixed(1)}–${(offs[i] + b - g.s).toFixed(1)} s (${(b - a).toFixed(2)} s): ${x.info}`);
    });
  }
  return out;
}

/** G (book-gig review, Dec 27: Sam's Next gig card had no ring for the first 2.4 s of the line about it): a line that
 *  rings anything has a ring up by RING_START s after its voice starts. `cues` carry {id, who, t} (phone clock), `dur(id)`
 *  the line's length; a ring counts once it has been up 0.1 s (the log's step). */
export const RING_START = 0.5;
export function ringLateProblems(qa, cues, dur) {
  if (!qa) return [];
  const lit = {};
  for (const x of qa.items.values()) if (x.k === 'lit') { const who = qa.whoOf.get(x.s); (lit[who] = lit[who] || []).push(x); }
  const out = [];
  for (const c of cues) {
    if (c.t == null) continue;
    const xs = lit[c.who] || [], a = c.t + RING_START, e = c.t + dur(c.id);
    if (!xs.some((x) => x.b > a && x.a < e - 0.2)) continue;   // nothing ringed during the line
    if (xs.some((x) => x.a <= a + 0.1 && x.b >= a)) continue;
    const first = Math.min(...xs.filter((x) => x.b > a && x.a < e).map((x) => x.a));
    out.push(`G RING-LATE ${c.id}: its first ring goes up ${(first - c.t).toFixed(2)} s into the line (by ${RING_START} s: ring what it's about as it starts)`);
  }
  return out;
}

/** F: a narrated tap lands within 0.15 s of its line's last word (the press; its mark shows ~0.12 s before). */
export const TAP_TOL = 0.15;
export function tapProblems(taps) {
  return taps.filter((t) => !t.free && Math.abs(t.d) > TAP_TOL).map((t) => `F TAP-TIME ${t.line}: the tap lands ${t.d > 0 ? (t.d.toFixed(2) + ' s after') : ((-t.d).toFixed(2) + ' s before')} the line's last word` + (t.d > 0 && t.ringUp < 1.0 ? ` (its ring went up only ${t.ringUp.toFixed(2)} s before the words ended: ring it earlier in the line)` : ''));
}

/** E: the picture holds 1.5–3 s after the last word, measured on the mixed audio of the finished file. */
export function endHoldProblem(tail) {
  if (tail == null) return 'E END-HOLD: no speech found in the audio';
  return tail >= 1.5 && tail <= 3.0 ? null : `E END-HOLD: the picture holds ${tail.toFixed(2)} s after the last word (1.5–3 s)`;
}
export { assert };

/** D, before a ring goes up: if `loc` is not wholly in view in its sheet (an edge, a pinned header or footer), glide it
 *  in (eased, the way a person scrolls), so its line never starts on a half-hidden control. */
export async function intoView(page, loc, glide) {
  await loc.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {});
  const why = await loc.evaluate((el) => (window.__qaClip ? window.__qaClip(el.getBoundingClientRect()) : null)).catch(() => null);
  if (!why) return null;
  await glide(page, loc, { margin: 24, ms: 600 });
  return why;
}

/** C: wait until every picture on screen has loaded and no "Loading…" words show (footage only; a plain run returns). */
export async function imagesReady(page, timeout = 8000) {
  await page.waitForFunction(() => {
    const vis = (el) => { const r = el.getBoundingClientRect(); if (r.width < 12 || r.height < 12 || r.bottom <= 0 || r.top >= innerHeight) return false; const h = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2))); return !!h && (h === el || el.contains(h) || h.contains(el)); };
    if ([...document.images].some((i) => i.getAttribute('src') && vis(i) && !(i.complete && i.naturalWidth > 0))) return false;
    const x = document.evaluate('//text()[contains(., "Loading")]', document.body, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
    for (let j = 0; j < x.snapshotLength; j++) { const p = x.snapshotItem(j).parentElement; if (p && vis(p)) return false; }
    return true;
  }, null, { timeout, polling: 50 });
}
