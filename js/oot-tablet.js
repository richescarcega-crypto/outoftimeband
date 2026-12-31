/**
 * OOT_TABLET — the one place that decides "tablet layout" (TABLET-APP; the bandleader's "Build it", request 539).
 *
 *   The rule    the window is at least 700 px wide AND the device's shorter side is at least 600 px. A phone never gets
 *               it (its shorter side is under 600 whichever way it is held); a narrow split-screen window on a tablet gets
 *               the phone's layout.
 *   Touch       only on a device that is touched. An iPad with a keyboard and trackpad still is one, though it calls itself
 *               a Mac. A computer without touch keeps the phone column it has today until its own layout is approved;
 *               COMPUTERS below is the one switch for that. A laptop with a touch screen gets the tablet layout.
 *   The classes html.oot-tablet            the tablet layout is on. Every tablet style is under it, in css/oot-tablet.css.
 *               html.oot-tablet.oot-side   held sideways: the tabs run down the left edge. Without it, along the bottom.
 *   When        set here, in <head>, before the first paint; again on resize and on turning. A window that only got
 *               shorter while someone types is the keyboard, not a turn: nothing moves.
 *   The place   turning or resizing keeps what is open, what is typed and the row at the top of the screen.
 *
 * Old browsers Its styles are in a cascade layer; a browser from before those (Safari 15.3, Chrome 98) keeps the phone's layout.
 *
 * Phones: neither class is ever set and this file changes nothing on the page.
 * Screens that arrange themselves differently ask OOT_TABLET.on() and listen with OOT_TABLET.changed(fn); one that
 * is only different upright and sideways listens with OOT_TABLET.turned(fn, hold): hold() reads what it needs before the turn, fn(that) arranges after it.
 * The rule itself (decide) is pure and has a unit test: workspace-proof/test/tablet-rule.unit.test.mjs.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else api._start(root);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var WIDE = 700, SHORT_SIDE = 600, SIDE = 900;
  var COMPUTERS = false;   // true: computers without touch get this layout too (CHECKLIST DESKTOP-LAYOUT)

  /**
   * w, h: the window; sw, sh: the device's screen; touch: the device is touched; typing: a text box has the keyboard; was: the last answer (or null).
   * -> { on, side }
   */
  function decide(o) {
    var short = Math.min(o.sw, o.sh), long = Math.max(o.sw, o.sh);
    // A desktop browser's window can be a pixel or two off its screen; a tablet's full-width window is exactly one side of it.
    if (!(o.touch || COMPUTERS) || !(o.w >= WIDE && short >= SHORT_SIDE)) return { on: false, side: false };
    var side;
    if (o.w < SIDE) side = false;                                    // too narrow for the tabs, a list and a page side by side
    else if (long > short && Math.abs(o.w - long) < 2) side = true;  // the whole screen, on its side: whatever the keyboard leaves
    else if (long > short && Math.abs(o.w - short) < 2) side = false;
    else if (o.typing && o.was && o.was.on && o.was.w === o.w) side = o.was.side;
    else side = o.w > o.h;
    return { on: true, side: side };
  }

  var W, D, now = { on: false, side: false, w: 0 }, fns = [], turns = [], place = null;

  function no() { return false; }
  function typing() { var a = D.activeElement; return !!(a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))); }
  /** Both say so: some computers claim one or the other. Asked by what the device can do, never by its name. */
  function touch() { return !!(W.matchMedia && W.matchMedia('(any-pointer: coarse)').matches && navigator.maxTouchPoints > 0); }
  // A page zoomed with two fingers keeps its layout width. Not zoomed, the window says it without the page being laid out first, the old way round.
  function width() { var r = D.documentElement, v = W.visualViewport; if (v && Math.abs(v.scale - 1) < .01) return W.innerWidth; return W.matchMedia && W.matchMedia('(min-width:' + WIDE + 'px)').matches ? Math.max(r.clientWidth, WIDE) : Math.min(r.clientWidth || W.innerWidth, WIDE - 1); }

  function apply() {
    var w = width(), n = decide({ w: w, h: W.innerHeight, sw: screen.width, sh: screen.height, touch: touch(), typing: typing(), was: now });
    var same = n.on === now.on && n.side === now.side;
    var from = now; now = { on: n.on, side: n.side, w: w };
    if (same) { if (n.on && from.w !== w) keep(); return; }
    // Read before anything is written: the browser has just laid the page out for the new size, so this costs nothing.
    var held = from.on === n.on ? turns.map(function (t) { try { return t.hold(); } catch (e) { return null; } }) : [];
    var c = D.documentElement.classList;
    c.toggle('oot-tablet', n.on); c.toggle('oot-side', n.side);
    phoneSideways();
    var warn = function (e) { try { console.warn('[tablet]', e); } catch (x) {} };
    if (from.on !== n.on) fns.forEach(function (f) { try { f(n.on); } catch (e) { warn(e); } });
    else turns.forEach(function (t, i) { try { t.fn(held[i]); } catch (e) { warn(e); } });
    keep();
  }
  /** css/oot-sideways.css is for a phone held sideways, by the window's height: a tablet with its keyboard open looks the same to it. */
  function phoneSideways() { var l = D.getElementById('oot-css-sideways'); var m = now.on ? 'not all' : 'all'; if (l && l.media !== m) l.media = m; }

  // ── The place on the page ──────────────────────────────────────────────────────────────────────────────────────
  // While a list scrolls, remember the row at its top; when the layout changes, bring that row back there. The row is
  // known by its data-keep (a list that is drawn again) or by the element itself.
  function box(e) { return e.getBoundingClientRect(); }
  function note(e) {
    var s = e.target;
    if (!s || s.nodeType !== 1 || !s.closest || !s.closest('#cnt') || s.scrollHeight <= s.clientHeight + 1) return;
    var top = box(s).top, rows = s.querySelectorAll('[data-keep]'), list = rows.length ? rows : s.children, r = null;
    for (var i = 0; i < list.length; i++) { var b = box(list[i]); if (b.height && b.bottom > top + 1) { r = list[i]; break; } }
    place = r ? { at: s.scrollTop, end: s.scrollTop + s.clientHeight >= s.scrollHeight - 4, s: s, row: r, key: r.getAttribute('data-keep'), off: box(r).top - top } : null;
  }
  function scroller(e) { for (var p = e.parentElement; p && p !== D.body; p = p.parentElement) { if (/auto|scroll/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight + 1) return p; } return null; }
  function keep() {
    var p = place; if (!p || !p.at) return;
    var back = function () {
      var r = p.key ? Array.prototype.find.call(D.querySelectorAll('[data-keep]'), function (x) { return x.getAttribute('data-keep') === p.key && x.getClientRects().length; }) : p.row;
      if (!r || !r.isConnected || !r.getClientRects().length) return;
      var s = scroller(r); if (!s) return;
      s.scrollTop += p.end && s === p.s ? s.scrollHeight : box(r).top - box(s).top - p.off;
    };
    back(); if (W.requestAnimationFrame) W.requestAnimationFrame(back);
  }

  function start(w) {
    W = w; D = w.document;
    if (!W.CSSLayerBlockRule) { W.OOT_TABLET = { on: no, side: no, changed: no, turned: no, decide: decide }; return; }
    apply();
    W.addEventListener('resize', apply);
    W.addEventListener('orientationchange', function () { apply(); setTimeout(apply, 250); });
    D.addEventListener('scroll', note, { capture: true, passive: true });
    // The box that had the keyboard is done with: a split-screen window measured while typing is measured again.
    D.addEventListener('focusout', function () { if (now.on) setTimeout(apply, 350); });
    W.OOT_TABLET = { on: function () { return now.on; }, side: function () { return now.side; }, changed: function (f) { fns.push(f); }, turned: function (f, hold) { turns.push({ fn: f, hold: hold || no }); }, decide: decide };
  }
  return { decide: decide, _start: start, WIDE: WIDE, SHORT_SIDE: SHORT_SIDE };
});
