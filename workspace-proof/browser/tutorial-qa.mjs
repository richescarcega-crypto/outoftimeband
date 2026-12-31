// TAKE-QA (request 480, the Dec 27 timing review of 14 lessons): checks run while a lesson is filmed, for the faults the
// reviewers found again and again. Footage only: the page part is added to the footage script (FOOTAGE2), and the kit
// reads its log as the lesson runs; the cut (cut2) fails a take whose kept footage shows any of them.
//   A  RING-LABEL  the ring goes round a form field but leaves the field's own label out.
//   A  RING-TEXT   the gold ring's border (or its dark outline) crosses words that aren't inside the ring: a label above,
//                  a time beside, the line below. The ring's padding now shrinks, side by side, to the free gap (0–7 px);
//                  when even that crosses words, ring the whole row or card instead.
//   B  DIM-UNLIT   the screen is dimmed with nothing lit for more than 0.7 s (a tap opened a new screen and the dim stayed).
//   C  NOT-LOADED  a picture that appears late on screen (it took over 150 ms to load where it was already shown), a
//                  photo that replaces its initials placeholder, or "Loading…" words on screen.
//   D  RING-CLIPPED the ringed thing isn't wholly in view: cut off by its sheet's edge, a pinned header or footer, or the
//                  screen, for 0.25 s or more.
//   H  RING-SHORT  a word or small picture of the ringed box lies outside the ring's inner edge (the ring is cut short).
//   T  RING-ON-TABS a ring runs onto the tab bar round something that isn't in it (a note floating over the bar).
//   I  SETUP-TEXT  words the app shows only when a part of it hasn't been set up ("recording lengths aren't set up here"): the
//                  test phone lacks a key a customer's app has, so no customer sees them. Give the lesson the key and a
//                  stand-in answer (fakeYouTube); never excused.
//   J  MENU-SEEN   a menu with more than one choice is on screen, undimmed, for 0.8 s before a ring dims it (HARD RULE 1).
//   E  END-HOLD    (in cut2, on the mixed audio) the picture holds 1.5–3 s after the last word.
//   F  TAP-TIME    (in the recorder) every narrated tap lands within 0.15 s of its line's last word.
// Times in the page log are wall-clock ms (performance.timeOrigin + now: the lesson clock only changes Date).
import assert from 'node:assert/strict';

/** JUMP: 40 px of film (20 px of the page) in one frame. */
export const QA_PAGE = String.raw`
(function () {
  var JUMP = 20;
  // The page's own monotonic clock (the lesson fakes Date.now()). The kit converts it to its clock at each read
  // (pageClock), as it drifts from the kit's wall clock by tenths of a second.
  var now = window.__qaNow = function () { return performance.timeOrigin + performance.now(); };
  var log = window.__qaLog = [], open = {}, seq = 0;
  addEventListener('scroll', function () { window.__scrolledAt = now(); }, true);   // check M
  // A page that paints no frames (its window behind another phone's: add-song trials, Dec 30, a ring in the DOM for a whole
  // line and never on film) runs no animation frames either. A gap of over 0.25 s between two frames that saw a thing
  // ends it there: it wasn't seen in between (Z RING-LOST then counts the gap).
  function begin(key, k, info) { var t = now(); if (open[key] && t - open[key].b > 250) { var o = open[key]; log.push({ id: o.id, k: o.k, a: o.a, b: o.b, info: o.info }); delete open[key]; }
    if (!open[key]) open[key] = { id: ++seq, k: k, a: t, info: info }; open[key].b = t; open[key].seen = true; }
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
  // Words kept for screen readers only: a box of at most 1 × 1 px round them clips all they say (a closed setlist's gig line, whose
  // date is drawn in the strip above; stage-mode trial, Dec 30: in the app's own font that unseen line ran past the ring).
  function unseen(p) {
    for (var e = p; e && e !== document.body; e = e.parentElement) { var b = e.getBoundingClientRect(); if (b.width > 1 || b.height > 1 || b.width === 0) continue; var cs = getComputedStyle(e); if (cs.position !== 'static' && cs.overflowX !== 'visible' && cs.overflowY !== 'visible') return true; }
    return false;
  }
  // Words on screen near a box, as glyph boxes (the text's line box, trimmed of its leading), with what they say.
  function words(r, near) {
    var out = [], L = r.x - near, T = r.y - near, R = r.x + r.width + near, B = r.y + r.height + near;
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: function (n) { return /\S/.test(n.nodeValue) ? 1 : 3; } });
    var range = document.createRange(), seen = new Map();
    // Words under the app's note (it lets taps through, so elementFromPoint finds what's beneath it) are hidden by it:
    // the tab labels beside a two-line note over the tab bar (band-look, Dec 28).
    var toast = document.getElementById('app-toast'), tr = null;
    if (toast && getComputedStyle(toast).display !== 'none' && +getComputedStyle(toast).opacity > 0.05) tr = toast.getBoundingClientRect();
    for (var n = w.nextNode(); n; n = w.nextNode()) {
      var p = n.parentElement; if (!p || p.closest('#__spot, .__ripple, script, style, [aria-hidden="true"] svg')) continue;
      if (unseen(p)) continue;
      var pb = seen.get(p); if (!pb) { pb = p.getBoundingClientRect(); seen.set(p, pb); }
      if (pb.right < L || pb.left > R || pb.bottom < T || pb.top > B) continue;
      range.selectNodeContents(n);
      var rs = range.getClientRects();
      for (var i = 0; i < rs.length; i++) {
        var q = rs[i]; if (q.width < 2 || q.height < 4) continue;
        var g = { x: q.left + 1, y: q.top + q.height * 0.18, r: q.right - 1, b: q.bottom - q.height * 0.12, t: n.nodeValue.trim().slice(0, 40), el: p };
        // Stage-setlist take 2 (Dec 29): the share message scrolls inside its own box; its lines past the box's edge aren't on
        // screen, so a ring round the box doesn't cross them. Only the part of a line inside the box counts.
        if ((g.b > pb.bottom + 1 || g.y < pb.top - 1) && getComputedStyle(p).overflowY !== 'visible') { g.b = Math.min(g.b, pb.bottom); g.y = Math.max(g.y, pb.top); if (g.b - g.y < 2) continue; }
        if (g.r < L || g.x > R || g.b < T || g.y > B) continue;
        // Timing review (Dec 28): a word partly under the app's note shows beyond the note's edge, and a ring there
        // crosses it. Only the part outside the note counts (check A missed "Home" and "Pay" beside a saved note).
        if (tr && !toast.contains(p) && g.r > tr.left && g.x < tr.right && g.b > tr.top && g.y < tr.bottom) {
          var vis = [];
          if (g.x < tr.left - 1) vis.push({ x: g.x, y: g.y, r: tr.left, b: g.b });
          if (g.r > tr.right + 1) vis.push({ x: tr.right, y: g.y, r: g.r, b: g.b });
          if (g.y < tr.top - 1) vis.push({ x: g.x, y: g.y, r: g.r, b: tr.top });
          if (g.b > tr.bottom + 1) vis.push({ x: g.x, y: tr.bottom, r: g.r, b: g.b });
          if (!vis.length) continue;
          vis.sort(function (u, v) { return (v.r - v.x) * (v.b - v.y) - (u.r - u.x) * (u.b - u.y); });
          g.x = vis[0].x; g.y = vis[0].y; g.r = vis[0].r; g.b = vis[0].b;
        }
        var cx = Math.min(innerWidth - 1, Math.max(0, (g.x + g.r) / 2)), cy = Math.min(innerHeight - 1, Math.max(0, (g.y + g.b) / 2));
        // The app's note (#app-toast) lets taps through, so it is never what elementFromPoint finds,
        // though it is on top. H RING-SHORT missed the cut "Band logo saved" this way (Dec 27). Its words count as shown.
        var h = document.elementFromPoint(cx, cy); var tst = p.closest('#app-toast'); if (!(tst && getComputedStyle(tst).display !== 'none' && +getComputedStyle(tst).opacity > 0.05) && (!h || !(h === p || p.contains(h) || h.contains(p)))) continue;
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
  // H RING-SHORT (truth and timing reviews of the re-filmed test takes, Dec 27): the ring cut through the 18th's silver
  // mark, the 19th's gold ticket and the words of two saved notes. Every word and small picture of the box asked to be
  // ringed (window.__ringAsk), in the part of it that shows, must sit inside the ring's inner edge.
  function seen(el) {   // the visible part of an element: cut by its scrolling or clipping containers and the screen
    var b = el.getBoundingClientRect(), v = { x: b.left, y: b.top, r: b.right, b: b.bottom };
    for (var e = el.parentElement; e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
      var cs = getComputedStyle(e); if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
      var c = e.getBoundingClientRect(); v = { x: Math.max(v.x, c.left), y: Math.max(v.y, c.top), r: Math.min(v.r, c.right), b: Math.min(v.b, c.bottom) };
    }
    v = { x: Math.max(v.x, 0), y: Math.max(v.y, 0), r: Math.min(v.r, innerWidth), b: Math.min(v.b, innerHeight) };
    return v.r - v.x >= 2 && v.b - v.y >= 2 ? v : null;
  }
  window.__ringMiss = function () {
    var s = document.getElementById('__spot'), a = window.__ringAsk; if (!s || !a || s.style.borderColor === 'transparent') return [];
    var k = s.getBoundingClientRect(), x = k.left + 3 - 1, y = k.top + 3 - 1, R = k.right - 3 + 1, B = k.bottom - 3 + 1, out = [];
    var inAsk = function (g) { var cx = (g.x + g.r) / 2, cy = (g.y + g.b) / 2; return cx >= a.x && cx <= a.x + a.width && cy >= a.y && cy <= a.y + a.height; };
    words(a, 0).forEach(function (g) { if (inAsk(g) && !inside(g, x, y, R, B)) out.push('"' + g.t + '"'); });
    var tabs = document.getElementById('tabs');
    document.querySelectorAll('img, svg, canvas, [class*="icon"], [class*="mark"], [class*="badge"], [class*="dot"]').forEach(function (el) {
      if (el.closest('#__spot, .__ripple') || (el.closest('svg') && el.closest('svg') !== el)) return;
      var b = el.getBoundingClientRect(); if (b.width < 4 || b.height < 4 || b.width > 64 || b.height > 64 || !shown(el)) return;
      var v = seen(el); if (!v || !inAsk(v)) return;
      if (tabs && tabs.contains(el) && !(a.y > tabs.getBoundingClientRect().top - 2)) return;   // a tab icon under a box that runs past the bar
      if (!inside(v, x, y, R, B)) out.push((el.getAttribute('aria-label') || el.className.baseVal || el.className || el.tagName).toString().slice(0, 40));
    });
    return out;
  };
  // A: each side's padding, up to 7 px, shrinks to the free gap to the nearest words outside the box on that side.
  window.__ringPad = function (r) {
    var ws = words(r, 14), x = r.x, y = r.y, R = r.x + r.width, B = r.y + r.height, gap = { l: 99, t: 99, r: 99, b: 99 }, ins = { l: 99, t: 99, r: 99, b: 99 };
    ws.forEach(function (g) {
      // The box's own words: inside it, or centred in it while their line box runs past its edge (a small pill such as
      // cancel-invite's Pending, Dec 28: H and A at 34.8 s, the ring was drawn inside the pill, through its word).
      var cx = (g.x + g.r) / 2, cy = (g.y + g.b) / 2;
      if (inside(g, x, y, R, B) || (cx > x && cx < R && cy > y && cy < B)) { ins.l = Math.min(ins.l, g.x - x); ins.t = Math.min(ins.t, g.y - y); ins.r = Math.min(ins.r, R - g.r); ins.b = Math.min(ins.b, B - g.b); return; }
      var hov = g.r > x - 9 && g.x < R + 9, vov = g.b > y - 9 && g.y < B + 9;
      if (hov && g.b <= y + 0.5) gap.t = Math.min(gap.t, y - g.b);
      if (hov && g.y >= B - 0.5) gap.b = Math.min(gap.b, g.y - B);
      if (vov && g.r <= x + 0.5) gap.l = Math.min(gap.l, x - g.r);
      if (vov && g.x >= R - 0.5) gap.r = Math.min(gap.r, g.x - R);
      // Words that run under the box's edge (the tab labels beside a note over the tab bar): treated as touching it.
      // Only words over the box itself (not beside it on the same line, like the rest of a row after a pill).
      var over = g.r > x + 0.5 && g.x < R - 0.5;
      if (over && g.y < B - 0.5 && g.b > B && g.y > y) gap.b = Math.min(gap.b, 0);
      if (over && g.b > y + 0.5 && g.y < y && g.b < B) gap.t = Math.min(gap.t, 0);
    });
    // The box's own small pictures (icons, marks) count like its words, so an inset ring never cuts one (H RING-SHORT,
    // sub-gig Dec 28: the gig icon in Calendar's Next gig shortcut at 96.8 s).
    document.querySelectorAll('img, svg, canvas, [class*="icon"], [class*="ico"], [class*="mark"], [class*="badge"], [class*="dot"]').forEach(function (el) {
      if (el.closest('#__spot, .__ripple') || (el.closest('svg') && el.closest('svg') !== el)) return;
      var b = el.getBoundingClientRect(); if (b.width < 4 || b.height < 4 || b.width > 64 || b.height > 64 || !shown(el)) return;
      var v = seen(el); if (!v) return;
      var cx = (v.x + v.r) / 2, cy = (v.y + v.b) / 2; if (!(cx > x && cx < R && cy > y && cy < B)) return;
      ins.l = Math.min(ins.l, v.x - x); ins.t = Math.min(ins.t, v.y - y); ins.r = Math.min(ins.r, R - v.r); ins.b = Math.min(ins.b, B - v.b);
    });
    // Timing review (Dec 28): rings lay on the edges of the boxes beside them (Home's shortcut cards, the buttons above a
    // note, a three-dots button beside an X). Boxes just outside the ring that show an edge (a border or their own
    // background) count like words: sampled 2–12 px out along each side.
    var seenEl = new Set();
    var edgeOf = function (e) {
      if (!e || seenEl.has(e) || e.id === '__spot' || e.closest('#__spot')) return; seenEl.add(e);
      var b = e.getBoundingClientRect(); if (b.right > x + 0.5 && b.left < R - 0.5 && b.bottom > y + 0.5 && b.top < B - 0.5) return;   // it overlaps the box
      var cs = getComputedStyle(e), bg = cs.backgroundColor, hasBg = bg && !/rgba\([^)]*,\s*0\)$/.test(bg) && bg !== 'transparent';
      var bw = function (side) { return parseFloat(cs['border' + side + 'Width']) > 0 && !/rgba\([^)]*,\s*0\)$/.test(cs['border' + side + 'Color']); };
      var hov = b.right > x - 9 && b.left < R + 9, vov = b.bottom > y - 9 && b.top < B + 9;
      if (hov && b.top >= B - 0.5 && (hasBg || bw('Top'))) gap.b = Math.min(gap.b, b.top - B);
      if (hov && b.bottom <= y + 0.5 && (hasBg || bw('Bottom'))) gap.t = Math.min(gap.t, y - b.bottom);
      if (vov && b.left >= R - 0.5 && (hasBg || bw('Left'))) gap.r = Math.min(gap.r, b.left - R);
      if (vov && b.right <= x + 0.5 && (hasBg || bw('Right'))) gap.l = Math.min(gap.l, x - b.right);
    };
    [2, 5, 8, 12].forEach(function (d) {
      [0.1, 0.3, 0.5, 0.7, 0.9].forEach(function (f) {
        var px = x + r.width * f, py = y + r.height * f;
        [[px, B + d], [px, y - d], [x - d, py], [R + d, py]].forEach(function (q) {
          if (q[0] < 0 || q[1] < 0 || q[0] >= innerWidth || q[1] >= innerHeight) return;
          for (var e = document.elementFromPoint(q[0], q[1]); e && e !== document.body && e !== document.documentElement; e = e.parentElement) edgeOf(e);
        });
      });
    });
    // The ring's outer edge (with its 2 px dark outline) keeps 2 px clear of words outside; where that leaves no room,
    // the ring is drawn inside the box, but never over its own words (its 3 px border keeps 2 px clear of them):
    // H RING-SHORT (Dec 27) caught an inset that cut through a saved note's words. The timing review asked for a gap
    // under the photo box's ring above "Zoom" (band-look 82.9 and 93.4).
    // Own words past the box's edge (ins < 0): the ring goes out far enough to hold them inside its 3 px border, first.
    var p = function (k) {
      // The gold border is 3 px wide: what's within 3 px of the edge (or past it) needs the ring out by the difference.
      var own = ins[k] < 3 ? Math.ceil(3 - ins[k] + 1) : -99;
      var want = Math.min(7, Math.floor(gap[k] - 4)), most = Math.max(0, Math.floor(ins[k] - 5)); return Math.max(own, Math.max(-most, Math.min(7, want)));
    };
    return { l: p('l'), t: p('t'), r: p('r'), b: p('b') };

  };
  // The ring's drawn band: from 2 px outside its box (the dark outline) to 3 px inside (the gold border).
  function logoHits(s) {
    var b = s.getBoundingClientRect(), o = { l: b.left - 2, t: b.top - 2, r: b.right + 2, b: b.bottom + 2 }, i = { l: b.left + 3, t: b.top + 3, r: b.right - 3, b: b.bottom - 3 }, out = [];
    document.querySelectorAll('img').forEach(function (im) {
      var tag = ((im.className && im.className.baseVal == null ? im.className : '') + ' ' + (im.alt || '') + ' ' + (im.id || '') + ' ' + (im.closest('[id*="logo"],[class*="logo"]') ? 'logo' : '')).toLowerCase();
      if (!/logo|hero-mark|brand/.test(tag)) return;
      var r = im.getBoundingClientRect(); if (r.width < 20 || r.height < 20 || !shown(im)) return;
      var meetsO = r.left < o.r && r.right > o.l && r.top < o.b && r.bottom > o.t;
      var inI = r.left >= i.l && r.right <= i.r && r.top >= i.t && r.bottom <= i.b;
      var holds = r.left <= o.l && r.right >= o.r && r.top <= o.t && r.bottom >= o.b;   // a ring drawn inside the picture
      // A logo the ring is round (most of the picture inside it; band-look's hero logo, whose foot is under the cards)
      // is what's ringed, not crossed.
      var ov = Math.max(0, Math.min(r.right, i.r) - Math.max(r.left, i.l)) * Math.max(0, Math.min(r.bottom, i.b) - Math.max(r.top, i.t));
      if (ov >= 0.85 * r.width * r.height) return;
      if (!meetsO || inI || holds) return;
      // Only where the picture is on top there (not under a sheet): the middle of the overlap is the picture's.
      var cx = (Math.max(r.left, o.l) + Math.min(r.right, o.r)) / 2, cy = (Math.max(r.top, o.t) + Math.min(r.bottom, o.b)) / 2;
      var e = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, cx)), Math.min(innerHeight - 1, Math.max(0, cy)));
      if (e && (e === im || e.contains(im) && e.getBoundingClientRect().width <= r.width + 8)) out.push('logo picture (' + (im.id || im.className || im.alt || 'img') + ')');
    });
    return out;
  }
  function plainCover() {
    return [].some.call(document.body.children, function (e) {
      if (e.firstElementChild) return false;   // it holds something (an app sheet in its own backdrop)
      var cs = getComputedStyle(e); if (cs.position !== 'fixed' || cs.pointerEvents !== 'none' || cs.display === 'none' || cs.visibility === 'hidden') return false;
      var c = cs.backgroundColor.match(/[\d.]+/g); if (!c) return false;
      var a = (c.length > 3 ? +c[3] : 1) * +cs.opacity; if (a < 0.1 || a > 0.95 || Math.max(+c[0], +c[1], +c[2]) > 60) return false;
      var r = e.getBoundingClientRect(); if (!(r.left <= 1 && r.top <= 1 && r.right >= innerWidth - 1 && r.bottom >= innerHeight - 1)) return false;
      // It lies over everything taught: an open sheet's own backdrop, dark behind a bright sheet, holds the sheet (above) or is
      // under it, and is not a dim (cancel-invite, Dec 29).
      var z = function (x) { return parseInt(getComputedStyle(x).zIndex, 10) || 0; };
      return [0.1, 0.3, 0.5, 0.7, 0.9].every(function (f) {
        var u = document.elementFromPoint(innerWidth / 2, innerHeight * f); while (u && u.parentElement && u.parentElement !== document.body) u = u.parentElement;
        return !u || u === document.body || u === document.documentElement || u !== e && !e.contains(u) && (z(e) > z(u) || z(e) === z(u) && !!(u.compareDocumentPosition(e) & 4));
      });
    });
  }
  // A, boxes (sub-gig review, Dec 28: the "all of this" ring's foot cut straight across the Directions button): a ring's edge
  // may not run through a button or a card on the page. Walked along each edge: the box on top there that reaches
  // 10 px past the edge on both sides, isn't mostly inside the ring (what's ringed) and doesn't hold the whole ring.
  function boxHits(s) {
    var b = s.getBoundingClientRect(), out = {}, vw = innerWidth, vh = innerHeight;
    var isBox = function (e) {
      if (!e || e === document.body || e === document.documentElement || (e.id || '').indexOf('__') === 0) return false;
      if (/^(BUTTON|A|INPUT|SELECT|TEXTAREA)$/.test(e.tagName) || e.getAttribute('role') === 'button') return true;
      var cs = getComputedStyle(e), bg = cs.backgroundColor.match(/[\d.]+/g), a = bg ? (bg.length > 3 ? +bg[3] : 1) : 0;
      return (a > 0.05 && cs.backgroundColor !== 'transparent' || parseFloat(cs.borderTopWidth) > 0.5 && cs.borderTopStyle !== 'none') && parseFloat(cs.borderTopLeftRadius) > 2;
    };
    var mostlyIn = function (r) {
      var l = Math.max(r.left, 0), t = Math.max(r.top, 0), R = Math.min(r.right, vw), B = Math.min(r.bottom, vh), area = Math.max(0, R - l) * Math.max(0, B - t);
      var ov = Math.max(0, Math.min(R, b.right) - Math.max(l, b.left)) * Math.max(0, Math.min(B, b.bottom) - Math.max(t, b.top));
      return area > 0 && ov >= 0.85 * area;
    };
    // A box the ring sits in (its sides may stand up to 8 px past it: a menu row's ring over its card's edge) holds it.
    var holds = function (r) { return r.left <= b.left + 8 && r.right >= b.right - 8 && r.top <= b.top + 8 && r.bottom >= b.bottom - 8; };
    // The app's note lets taps through (pointer-events none), so the point test reads what's under it: where a showing
    // note covers the edge, the edge is on the note.
    var nt = document.getElementById('app-toast'), ncs = nt && getComputedStyle(nt), nr = nt && ncs.display !== 'none' && +ncs.opacity > 0.05 ? nt.getBoundingClientRect() : null;
    var probe = function (x, y, horiz) {
      if (x < 1 || y < 1 || x > vw - 2 || y > vh - 2) return;
      if (nr && x >= nr.left - 1 && x <= nr.right + 1 && y >= nr.top - 1 && y <= nr.bottom + 1) return;
      for (var e = document.elementFromPoint(x, y); e && e !== document.body; e = e.parentElement) {
        if (!isBox(e)) continue;
        var r = e.getBoundingClientRect();
        if (r.width < 24 || r.height < 18 || holds(r) || mostlyIn(r)) return;
        var across = horiz ? (r.top < y - 10 && r.bottom > y + 10) : (r.left < x - 10 && r.right > x + 10);   // through it, not along its rim (a list row's padding under a neighbour's ring)
        if (across) out[(e.innerText || e.getAttribute('aria-label') || e.className || e.tagName).toString().trim().split('\n')[0].slice(0, 30)] = 1;
        return;
      }
    };
    for (var x = b.left + 8; x < b.right - 8; x += 6) { probe(x, b.top, true); probe(x, b.bottom, true); }
    for (var y = b.top + 8; y < b.bottom - 8; y += 6) { probe(b.left, y, false); probe(b.right, y, false); }
    return Object.keys(out);
  }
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
        // Band-look re-take (Dec 28): a clipping box that starts inside the ring and runs on below it under a card on top
        // (the hero's logo box, whose foot the shortcut cards cover) is part of what's ringed too; H checks its contents.
        // Band-look re-take (Dec 28): a clipping box mostly inside the ring (85 % of it), whose foot runs on under the
        // shortcut cards, is part of what's ringed too; H checks its contents.
        var ovA = Math.max(0, Math.min(v.right, r.x + r.width) - Math.max(v.left, r.x)) * Math.max(0, Math.min(v.bottom, r.y + r.height) - Math.max(v.top, r.y));
        if (ovA >= 0.85 * v.width * v.height) continue;
        [].forEach.call(a.children, function (k) { var ks = getComputedStyle(k); if (ks.position !== 'sticky' || k.contains(c)) return; var kb = k.getBoundingClientRect(); if (ks.top !== 'auto' && kb.bottom > top && kb.top <= v.top + 2) top = kb.bottom; if (ks.bottom !== 'auto' && kb.top < bot && kb.bottom >= v.bottom - 2) bot = kb.top; });
        if (r.y < top - 3 || r.y + r.height > bot + 3 || r.x < v.left - 3 || r.x + r.width > v.right + 3) return 'cut off by ' + (a.id ? '#' + a.id : a.className ? '.' + String(a.className).split(' ')[0] : a.tagName) + ' (box ' + Math.round(r.y) + '–' + Math.round(r.y + r.height) + ', visible ' + Math.round(top) + '–' + Math.round(bot) + ')';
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
    window.__qaDownAt = now();   // the press: a trimmed tap's segment ends here (trimNextTap)
    log.push({ id: ++seq, k: 'press', a: window.__qaDownAt, b: window.__qaDownAt + 30, info: '' });   // Y: every press, for a tap the recorder doesn't time (untimedTaps)
    var f = window.__qaFreshFn, arg = window.__qaFreshArg;
    // S, a save the kit doesn't know of (review of change-role and cancel-invite, Dec 28): a press the app answers with
    // its note is a save. Remembered here; the note's arrival is checked in the tick below.
    window.__qaPress = { t: window.__qaDownAt, armed: !!f };
    if (!f) return;
    window.__qaFreshOk = false;
    window.__qaFreshFn = null;
    // Timing review of the test takes (Dec 27): 1–5 frames of the old screen still showed after the press. From the
    // press on, no frame may show until the screen is up to date.
    var a = now();
    (function poll() {
      var ok = false; try { ok = !!f(arg); } catch (e) {}
      if (!ok) { requestAnimationFrame(poll); return; }
      var b = now(); window.__qaFreshOk = true; if (b > a) log.push({ id: ++seq, k: 'stale', a: a, b: b, info: 'the screen from before the save or pick shows for up to ' + Math.round(b - a) + ' ms after the press' });
    })();
  }, true);
  // U ADDRESS-SHOWN (sub-gig review, Dec 28: the invitation box showed http://127.0.0.1:38313/?accounts=1&join=… for 0.77 s):
  // no painted frame may show the test machine's address, a port or the test build's accounts=1. Read on every frame
  // (requestAnimationFrame): shown text when the page changed, and every shown box's typed value.
  // Cheap enough for every frame (the timing screen redraws its clock each frame; reading the whole page's text then
  // made taps late): only text that changed is read, and only a match is checked for being on screen. Matches stay
  // watched while they're shown.
  // I SETUP-TEXT (lyrics-timing and musicians reviews, Dec 29): "Type the length (recording lengths aren't set up here)." reached
  // two films. Every such message in js/ says "isn't/aren't/is not/are not/not set up"; one such message is about broken
  // storage ("not set up correctly") and is as wrong in a film. Watched the same way.
  var SETUP = /\b(?:(?:is|are)n[’']?t|not)(?: been)? set up\b|\b(?:is|are)n[’']?t configured\b|\bnot configured\b/i;
  var ADDR = /127\.0\.0\.1|localhost|\b(?:[a-z0-9-]+\.)*[a-z0-9-]+:\d{4,5}\b|accounts=1/i, changed = [], live = [];
  var onScreen = function (el) { if (!el || !el.getClientRects || !el.getClientRects().length || !shown(el)) return false; var r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
  var amo = new MutationObserver(function (ms) { ms.forEach(function (m) { if (m.type === 'characterData') changed.push(m.target); else m.addedNodes.forEach(function (n) { changed.push(n); }); }); });
  var awatch = function () { amo.observe(document.documentElement, { childList: true, subtree: true, characterData: true }); if (document.body) changed.push(document.body); };
  if (document.documentElement) awatch(); else document.addEventListener('readystatechange', awatch, { once: true });
  var addrFrame = function () {
    if (document.body) {
      var batch = changed; changed = [];
      batch.forEach(function (n) {
        var t = n.nodeType === 3 ? n.data : n.nodeType === 1 && n.id !== '__spot' ? n.textContent : ''; if (!t || !ADDR.test(t) && !/set up|configured/i.test(t)) return;   // a page's text runs together ("LengthNot set up"), so a loose first look
        var els = n.nodeType === 3 ? [n.parentElement] : [n].concat([].slice.call(n.querySelectorAll('*')).filter(function (e) { return [].some.call(e.childNodes, function (c) { return c.nodeType === 3 && (ADDR.test(c.data) || SETUP.test(c.data)); }); }));
        els.forEach(function (e) { if (e && live.indexOf(e) < 0) live.push(e); });
      });
      var hit = '';
      live = live.filter(function (e) { return e.isConnected; });
      live.forEach(function (e) { if (!hit && onScreen(e) && ADDR.test(e.innerText || '')) hit = (e.innerText.match(ADDR) || [''])[0]; });
      if (!hit) { var fs = document.querySelectorAll('input,textarea'); for (var i = 0; i < fs.length && !hit; i++) { var v = fs[i].value; if (v && ADDR.test(v) && onScreen(fs[i])) hit = v.match(ADDR)[0]; } }
      if (hit) begin('addr', 'addr', 'the screen shows the test address "' + hit + '"');
      var set = ''; live.forEach(function (e) { if (set) return; var own = [].map.call(e.childNodes, function (c) { return c.nodeType === 3 ? c.data : ''; }).join(' ').replace(/\s+/g, ' ').trim(); if (SETUP.test(own) && onScreen(e)) set = own; });   // its own words only: a page that holds the message out of sight isn't showing it
      if (!set) { var hs = document.querySelectorAll('input,textarea'); for (var hi = 0; hi < hs.length && !set; hi++) { var hv = hs[hi].value || hs[hi].placeholder; if (hv && SETUP.test(hv) && onScreen(hs[hi])) set = hv; } }
      if (set) { var sm = set.search(SETUP), sf = Math.max(0, sm - 50); begin('setup', 'setup', 'the screen says "' + set.slice(sf, sm + 40).trim() + '", which a customer never sees: give the lesson its key and a stand-in answer'); }
    }
    requestAnimationFrame(addrFrame);
  };
  requestAnimationFrame(addrFrame);
  // J MENU-SEEN (musicians timing review, Dec 29: two menus were dimmed 0.33 and 0.23 s after they opened, before a viewer
  // could see their choices): each opening of a menu (a sheet with two or more of the app's menu rows), from its first
  // clear frame to the first ring that goes up over it, less any time it was dimmed in between (less, s). The kit
  // counts what's kept in the film.
  var menu = null, MENU = '.oot-action-sheet, .oot-sheet-card, [role="dialog"], [role="menu"]';
  var menuFrame = function () {
    if (document.body) {
      var t = now(), rows = document.getElementsByClassName('songs-sheet-btn'), box = null, n = 0;
      for (var i = rows.length - 1; i >= 0; i--) {   // the sheet opened last
        var r = rows[i], b = r.closest(MENU); if (!b || box && b !== box || !r.getClientRects().length) continue;
        if (!box) { var br = b.getBoundingClientRect(), cs = getComputedStyle(b); if (br.top >= innerHeight - 40 || br.bottom <= 40 || cs.visibility === 'hidden' || +cs.opacity < 0.9 || !shown(b)) continue; box = b; }
        n++;
      }
      var name = box && n > 1 ? (box.getAttribute('aria-label') || (box.innerText || '').trim().split('\n')[0]).slice(0, 40) : '';
      if (name || box && n > 1) {
        // The app may draw an open menu again (a new element, the same choices): the same opening.
        if (!menu || menu.name !== name || t - menu.last > 250) menu = { name: name, open: t, a: null, last: t, prev: t, less: 0, told: false };
        var sp = document.getElementById('__spot'), up = sp && sp.style.borderColor !== 'transparent', ringAt = window.__ringT == null ? 0 : performance.timeOrigin + window.__ringT;
        var dark = !!sp || plainCover();
        if (!dark && menu.a == null) menu.a = t;
        if (dark && menu.a != null && !(up && ringAt >= menu.open)) menu.less += t - menu.prev;
        // The opening tap's own ring, still going, isn't a ring over the menu.
        if (up && ringAt >= menu.open && !menu.told) { menu.told = true; log.push({ id: ++seq, k: 'menu', a: menu.a == null ? t : menu.a, b: t, less: menu.less / 1000, n: n, info: name }); }
        menu.last = menu.prev = t;
      }
    }
    requestAnimationFrame(menuFrame);
  };
  requestAnimationFrame(menuFrame);
  // M JUMP (Dec 29, two timing reviews: musicians 1:08.9, the song page moved 280 px of film in one frame with a ring up;
  // overview 2:10.2, the menu went from its foot to its top in one frame with none). Check M above reads every 0.1 s, so
  // it never saw one. Every frame, what scrolls under three points of the screen is compared with the frame before. Under
  // a ring any such step counts. With no ring, a step on its own counts: a glide moves in the frames beside it too, and
  // a new screen just after a tap may start at its top.
  var jp = new Map();
  var jumpFrame = function () {
    if (document.body) {
      var sp = document.getElementById('__spot'), up = !!sp && sp.style.borderColor !== 'transparent', seen = new Map(), t = now();
      [0.25, 0.5, 0.75].forEach(function (f) {
        for (var e = document.elementFromPoint(innerWidth / 2, innerHeight * f); e; e = e.parentElement) if (!seen.has(e) && e.scrollHeight > e.clientHeight + 1) seen.set(e, e.scrollTop);
      });
      var next = new Map();
      seen.forEach(function (y, e) {
        var p = jp.get(e), d = p ? Math.abs(y - p.y) : 0;
        var tell = function (px, at, ring) { log.push({ id: ++seq, k: 'jump', a: at, b: at + 100, info: 'the page moves ' + Math.round(px) + ' px in one frame' + (ring ? ' under a ring' : '') + ' (glide it, then ring)' }); };
        if (p && p.wait && d < 2) tell(p.wait, p.at, false);
        var fresh = window.__qaDownAt && t - window.__qaDownAt < 700, wait = 0;
        if (d > JUMP) { if (up) tell(d, t, true); else if (p.d < 2 && !fresh) wait = d; }
        next.set(e, { y: y, d: d, wait: wait, at: t });
      });
      jp = next;
    }
    requestAnimationFrame(jumpFrame);
  };
  requestAnimationFrame(jumpFrame);
  var tick = 0, noteWas = '';
  setInterval(function () {
    if (!document.body) return;
    tick++;
    // The app's note: each time one shows (or its words change), log it ('note': the result-line check R in the kit),
    // and if it came within 4 s of a press the kit didn't arm as a save ('unarmed': check S in the kit).
    var nt = document.getElementById('app-toast'), ncs = nt && getComputedStyle(nt);
    // Only a note on screen counts (phone-calendar take, Dec 28: a note slid away or parked off screen was read as shown).
    var nrc = nt && nt.isConnected ? nt.getBoundingClientRect() : null;
    var onScr = !!nrc && nrc.width > 0 && nrc.height > 0 && nrc.bottom > 0 && nrc.top < innerHeight && nrc.right > 0 && nrc.left < innerWidth;
    // ...and not under something drawn over it (phone-calendar's illustration covers the download's note as it fades).
    if (onScr) { var zOf = function (el) { var z = 0; for (var q = el; q && q !== document.documentElement; q = q.parentElement) { var zz = parseInt(getComputedStyle(q).zIndex, 10); if (!isNaN(zz)) z = Math.max(z, zz); } return z; };
      var top = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, (nrc.left + nrc.right) / 2)), Math.min(innerHeight - 1, Math.max(0, (nrc.top + nrc.bottom) / 2)));
      if (top && !nt.contains(top) && top.id !== '__spot' && zOf(top) > zOf(nt)) onScr = false; }
    var nowNote = onScr && ncs.display !== 'none' && ncs.visibility !== 'hidden' && +ncs.opacity > 0.05 ? (nt.textContent || '').trim() : '';
    if (nowNote && nowNote !== noteWas) {
      var nT = now(), pr = window.__qaPress;
      log.push({ id: ++seq, k: 'note', a: nT, b: nT, info: nowNote });
      if (pr && nT - pr.t < 4000 && !pr.armed) log.push({ id: ++seq, k: 'unarmed', a: pr.t, b: nT, info: 'a tap the app answers with its note "' + nowNote.slice(0, 60) + '" (' + Math.round(nT - pr.t) + ' ms later) is a save, but the film neither cuts to its result (saveCut) nor says why not (R.noSaveCut)' });
      if (pr) pr.armed = true;   // one note per press
    }
    noteWas = nowNote;
    // P PHOTO-BARS (the bandleader, Dec 28: the band photo had blurred bars left and right): a filmed band photo fills
    // its frame. On the photo screen the app says "Slide Zoom to fill" exactly when the whole photo leaves bars (its
    // minimum zoom is under the frame's fill); on Home, a photo shown whole (object-fit contain) whose shape isn't the
    // frame's leaves bars.
    var mh = document.querySelector('#oot-media .med2-hint');
    if (mh && !mh.hidden && shown(mh) && /Slide Zoom to fill/.test(mh.textContent)) begin('bars:sheet', 'bars', 'the photo screen shows the photo with bars ("Slide Zoom to fill")');
    var hi = document.querySelector('#oot-home-photo img.oot-home-photo-img');
    if (hi && hi.naturalWidth && shown(hi) && getComputedStyle(hi).objectFit === 'contain') {
      var hb = hi.getBoundingClientRect(), ia = hi.naturalWidth / hi.naturalHeight, ba = hb.width / hb.height;
      if (hb.height > 40 && Math.abs(ia - ba) / ba > 0.015) begin('bars:home', 'bars', 'Home shows the band photo with bars (photo ' + ia.toFixed(2) + ', frame ' + ba.toFixed(2) + ')');
    }
    var s = document.getElementById('__spot'), lit = s && s.style.borderColor !== 'transparent';
    // O RING-AFTER-NOTE (band-look timing review, Dec 28: the ring stayed round empty space for 0.4 s after "Band photo
    // saved" slid away): a ring round a short note ends before the note starts to move, fade or go.
    var nt = document.getElementById('app-toast');
    if (nt) {
      var ncs = getComputedStyle(nt), nrc = nt.getBoundingClientRect(), up = ncs.display !== 'none' && ncs.visibility !== 'hidden' && nrc.height > 0;
      var still = up && +ncs.opacity >= 0.99 && window.__noteLast && Math.abs(nrc.top - window.__noteLast.top) < 0.5;
      if (still) window.__noteRest = { l: nrc.left, t: nrc.top, r: nrc.right, b: nrc.bottom };
      window.__noteLast = up ? { top: nrc.top } : null;
      var nr = window.__noteRest, rr = window.__ringR;
      if (nr && !still && lit && rr) {
        var cx = (nr.l + nr.r) / 2, cy = (nr.t + nr.b) / 2;
        if (cx > rr.x && cx < rr.x + rr.width && cy > rr.y && cy < rr.y + rr.height && rr.height < (nr.b - nr.t) + 80) begin('noteleft', 'noteleft', 'the ring stays round the note\'s place after the note starts to go');
      }
      if (!up) window.__noteRest = null;
    }
    if (lit && window.__ringR) {
      ringHits(s).forEach(function (t) { begin('ring:' + t, 'ring', 'the ring crosses "' + t + '"'); });
      // A, pictures (review of phone-calendar, Dec 28: the key's ring cut through "Band" in the band's logo): check A reads
      // only text, so a ring's band crossing a logo picture (the band's, or the app's) fails too.
      logoHits(s).forEach(function (t) { begin('ring:' + t, 'ring', 'the ring crosses the ' + t); });
      boxHits(s).forEach(function (t) { begin('ringbox:' + t, 'ring', 'the ring\'s edge cuts across the box "' + t + '"'); });
      // The app's note lets touches through, so the list row under it was taken for the sheet that holds it (republish-setlist,
      // Dec 28). A ring just inside the note's own box is checked against the screen's edges only.
      var na = window.__ringAsk, onNote = nt && na && nrc.height > 0 && na.x >= nrc.left - 1 && na.y >= nrc.top - 1 && na.x + na.width <= nrc.right + 1 && na.y + na.height <= nrc.bottom + 1;
      var c = onNote ? (nrc.top < 0 || nrc.bottom > innerHeight ? 'cut off by the screen' : null) : clipped(window.__ringR); if (c) begin('clip', 'clip', 'the ringed box is ' + c);
      window.__ringMiss().forEach(function (t) { begin('short:' + t, 'short', 'the ring leaves out ' + t); });
      // T RING-ON-TABS (timing review, Dec 28): a ring round a note floating over the tab bar crossed "Home" and "Pay".
      // A ring may cross into the tab bar only when what it rings is in the bar (a tab).
      var tabs = document.getElementById('tabs'), a = window.__ringAsk;
      if (tabs && a && tabs.getClientRects().length) {
        var tb = tabs.getBoundingClientRect(), k = s.getBoundingClientRect();
        // Only where the bar shows (a sheet over it hides it): some point of the ring's band over the bar is the bar's.
        var onBar = false, yb = Math.min(innerHeight - 1, k.bottom - 1);
        for (var f = 0; f <= 1.0001 && !onBar; f += 0.05) { var xb = k.left + (k.width - 1) * f, e = document.elementFromPoint(xb, Math.max(tb.top + 1, yb)); if (e && tabs.contains(e)) onBar = true; }
        // A ring drawn just inside a note on top (band-look, Dec 28: the saved note over the bar, ringed as it's said)
        // crosses none of the bar's words.
        var inNote = false; if (nowNote) { var nb = nt.getBoundingClientRect(); inNote = k.left >= nb.left - 1 && k.right <= nb.right + 1 && k.top >= nb.top - 1 && k.bottom <= nb.bottom + 1; }
        if (!inNote && onBar && a.y < tb.top - 2 && k.bottom + 2 > tb.top + 1 && k.right > tb.left && k.left < tb.right) begin('tabs', 'tabs', 'the ring runs onto the tab bar (' + Math.round(k.bottom + 2 - tb.top) + ' px)');
      }
    }
    if (lit && window.__ringR) {
      // N RING-ON-NOTE (review of sub-gig, Dec 28: Rosa's tab bar was ringed while "You joined… (Guest)" still covered
      // it, and the ring cut through the note's words): a ring, or the box it rings, may not overlap the app's note while
      // the note shows, unless the ring goes round the note itself (a result line ringing the note).
      if (nowNote) {
        var nr = nt.getBoundingClientRect(), q = window.__ringR, k2 = s.getBoundingClientRect();
        var ovl = function (A) { return A.left < nr.right - 1 && A.right > nr.left + 1 && A.top < nr.bottom - 1 && A.bottom > nr.top + 1; };
        var round = q.x <= nr.left + 3 && q.y <= nr.top + 3 && q.x + q.width >= nr.right - 3 && q.y + q.height >= nr.bottom - 3;
        // …or just inside its edge (the ring drawn within the note, toastLine inside): the note is what's ringed.
        var kk = s.getBoundingClientRect(); if (kk.left >= nr.left - 1 && kk.right <= nr.right + 1 && kk.top >= nr.top - 1 && kk.bottom <= nr.bottom + 1 && kk.width >= nr.width - 16) round = true;
        if (!round && (ovl({ left: k2.left - 2, top: k2.top - 2, right: k2.right + 2, bottom: k2.bottom + 2 }) || ovl({ left: q.x, top: q.y, right: q.x + q.width, bottom: q.y + q.height })))
          begin('noteover', 'noteover', 'a ring overlaps the app\'s note "' + nowNote.slice(0, 50) + '"');
      }
      // W RING-BRIEF (same review: place and directions were ringed for 0.4–0.5 s): each ring's time up, by its box.
      var q2 = window.__ringR;
      // A RING-LABEL: a field inside the ring whose own label the ring leaves out (musicians timing review, Dec 30, 2:09.9: the
      // other ways to be paid were ringed from the first box down, with "Cash App" dimmed just above it).
      var qk = [q2.x, q2.y, q2.width, q2.height].map(Math.round).join(',');
      if (window.__labelAt !== qk) { window.__labelAt = qk; window.__labelOut = !window.__fieldLabel ? [] : Array.prototype.filter.call(document.querySelectorAll('input, textarea, select'), function (e) {
        var r = e.getBoundingClientRect(), l = shown(e) && window.__fieldLabel(e); if (!l || r.width < 4 || r.height < 4) return false;
        if (r.left < q2.x - 2 || r.right > q2.x + q2.width + 2 || r.top < q2.y - 2 || r.bottom > q2.y + q2.height + 2) return false;
        // A label that wraps its field: where its first words are, not the whole box.
        var g = document.createRange(), t = document.createTreeWalker(l, 4), n; while ((n = t.nextNode()) && !n.textContent.trim()); if (!n) return false;
        g.selectNodeContents(n); var w = g.getBoundingClientRect(); return w.height > 0 && w.bottom <= r.top + 4 && w.top < q2.y - 2;
      }).map(function (e) { return (window.__fieldLabel(e).innerText || '').trim().split(String.fromCharCode(10))[0].trim(); }); }
      window.__labelOut.forEach(function (t) { begin('label:' + t, 'label', 'the ring goes round a field but leaves out its label "' + t + '"'); });
      begin('span:' + Math.round(q2.x) + ',' + Math.round(q2.y) + ',' + Math.round(q2.width) + ',' + Math.round(q2.height), 'span', 'the ring at ' + Math.round(q2.x) + ',' + Math.round(q2.y) + ' (' + Math.round(q2.width) + '×' + Math.round(q2.height) + ' px)');
    }
    // M SCROLL-UNDER-RING (sub-gig review, Dec 28: Rosa's gig page glided while "place" was lit): nothing scrolls while
    // a ring is up (scroll first, then ring).
    if (lit && window.__ringR && window.__scrolledAt && now() - window.__scrolledAt < 120) begin('scrollring', 'scrollring', 'the page scrolls under a ring');
    // Any dim laid over the whole screen counts, whatever it's called (stage-setlist, Dec 29: the recorder's own plain dim,
    // up for 0.7 to 1.3 s while the sheet scrolled, wasn't the one name looked for): fixed, dark, see-through, and letting
    // taps through (the app's own backdrops take them).
    if (!lit && (s || plainCover())) begin('dim', 'dim', 'dimmed with nothing lit');
    if (document.querySelector('.__ripple')) begin('mark', 'mark', '');   // K: when a tap's mark is up (markProblems)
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
// S: no frame of a save's or pick's old screen may stay after the press.
const LIMIT = { noteleft: 0.001, bars: 0.001, addr: 0.001, setup: 0.001, scrollring: 0.1, jump: 0.05, ring: 0.1, clip: 0.25, dim: 0.35, pop: 0.07, swap: 0.07, loading: 0.07, stale: 0.001, short: 0.1, tabs: 0.1, noteover: 0.1, label: 0.1 };
const NAME = { noteleft: 'O RING-AFTER-NOTE', bars: 'P PHOTO-BARS', addr: 'U ADDRESS-SHOWN', setup: 'I SETUP-TEXT', scrollring: 'M SCROLL-UNDER-RING', jump: 'M JUMP', ring: 'A RING-TEXT', clip: 'D RING-CLIPPED', dim: 'B DIM-UNLIT', pop: 'C NOT-LOADED', swap: 'C NOT-LOADED', loading: 'C NOT-LOADED', stale: 'S STALE-AFTER-SAVE', short: 'H RING-SHORT', tabs: 'T RING-ON-TABS', noteover: 'N RING-ON-NOTE', label: 'A RING-LABEL' };

/** The kit's side: read each phone's log as the lesson runs (fire and forget; `wait` to await it). */
/** A page-clock time (ms) read now, in the kit's clock (ms). */
export async function pageClock(page, expr) {
  const t1 = Date.now();
  const r = await page.evaluate(`({ pt: window.__qaNow ? window.__qaNow() : 0, v: (${expr}) })`).catch(() => null);
  if (!r || r.v == null || !r.pt) return null;
  return r.v + (t1 + Date.now()) / 2 - r.pt;
}
export function qaCollector() {
  const items = new Map(), whoOf = new WeakMap();
  const drain = (s) => {
    if (!s || !s.page || s.page.isClosed()) return Promise.resolve();
    const t1 = Date.now();
    return s.page.evaluate(() => ({ load: performance.timeOrigin, pt: window.__qaNow ? window.__qaNow() : 0, xs: window.__qaDrain ? window.__qaDrain() : [] })).then(({ load, pt, xs }) => {
      const off = (t1 + Date.now()) / 2 - pt;   // page clock → the kit's
      // A page numbers its faults from 1 at each load: keyed by the load too, a reload mid-film keeps the earlier ones.
      for (const x of xs) items.set(s.t0 + ':' + load + ':' + x.id, { ...x, s, a: (x.a + off - s.t0) / 1000, b: (x.b + off - s.t0) / 1000 });
    }).catch(() => {});
  };
  return { drain, whoOf, items };
}

/** The kept footage's faults: for each phone segment [g.s, g.e] (phone-clock s), each logged fault overlapping it by
 *  more than its limit, with its time in the film (cut2 shifts the log with the segments on a VIDEO-OFFSET). */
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

/** K MARK-AT-START (musicians timing review, Dec 29, 1:21.8: a scene opened with the gold mark of a tap made off camera): no
 *  tap's mark is up as a kept segment starts. MARK_LAG: the footage shows the page a little late. */
export const MARK_LAG = 0.25;
export function markProblems(qa, plan) {
  if (!qa) return [];
  const out = [];
  let off = 0;
  for (const g of plan) {
    for (const x of qa.items.values()) if (x.k === 'mark' && qa.whoOf.get(x.s) === g.who && x.a < g.s && x.b > g.s - MARK_LAG) out.push(`K MARK-AT-START ${g.who} at film ${off.toFixed(1)} s: the scene opens with the mark of a tap made before it (clear it, and wait 0.5 s more, before the scene starts)`);
    off += g.e - g.s;
  }
  return [...new Set(out)];
}
/** J MENU-SEEN (HARD RULE 1; musicians timing review, Dec 29): the time each menu shows in the kept footage, undimmed, before
 *  the first ring over it. A menu whose ring goes up off camera isn't judged. MENU_SLACK: the log's frame and the film's. */
export const MENU_MIN = 0.8, MENU_SLACK = 0.05;
export function menuSeenProblems(qa, plan) {
  if (!qa) return [];
  const out = [];
  let off = 0;
  const offs = plan.map((g) => { const o = off; off += g.e - g.s; return o; });
  for (const x of qa.items.values()) {
    if (x.k !== 'menu') continue;
    const who = qa.whoOf.get(x.s), at = plan.findIndex((g) => g.who === who && x.b >= g.s && x.b <= g.e);
    if (at < 0) continue;
    const seen = plan.reduce((s, g) => (g.who === who ? s + Math.max(0, Math.min(x.b, g.e) - Math.max(x.a, g.s)) : s), 0) - (x.less || 0);
    if (seen < MENU_MIN - MENU_SLACK) out.push(`J MENU-SEEN ${who} at film ${(offs[at] + x.b - plan[at].s).toFixed(1)} s: the menu "${x.info}" (${x.n} choices) shows for ${Math.max(0, seen).toFixed(2)} s before a ring dims it (at least ${MENU_MIN} s)`);
  }
  return out;
}

/** W RING-BRIEF, a warning (review of sub-gig, Dec 28): a ring kept up for less than `min` s of the kept footage is
 *  too quick to follow. Warns only; a ring cut short by a segment's end counts as the viewer sees it. */
export const RING_MIN = 0.7;
export function ringBriefWarnings(qa, plan, min = RING_MIN) {
  if (!qa) return [];
  const out = [];
  let off = 0;
  const offs = plan.map((g) => { const o = off; off += g.e - g.s; return o; });
  // A ring that follows its field as the form moves (RING-FIELD; assistant take, Dec 28: Gig name shifted as typing began)
  // is one ring: boxes that follow on within 0.12 s and share at least 70% of the smaller are counted together.
  const box = (x) => { const m = String(x.info).match(/(-?\d+),(-?\d+) \((\d+)×(\d+)/); return m ? m.slice(1).map(Number) : null; };
  const same = (p, q) => { const a = box(p), b = box(q); if (!a || !b) return false; const w = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]), h = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]); return w > 0 && h > 0 && w * h >= 0.7 * Math.min(a[2] * a[3], b[2] * b[3]); };
  const spans = [];
  for (const x of [...qa.items.values()].filter((y) => y.k === 'span').sort((p, q) => p.a - q.a)) {
    const prev = spans.find((y) => y.s === x.s && x.a - y.b < 0.12 && x.a >= y.a && same(y.last, x));
    if (prev) { prev.b = Math.max(prev.b, x.b); prev.last = x; } else spans.push({ s: x.s, a: x.a, b: x.b, info: x.info, last: x });
  }
  for (const x of spans) {
    const who = qa.whoOf.get(x.s);
    plan.forEach((g, i) => {
      if (g.who !== who) return;
      const a = Math.max(x.a, g.s), b = Math.min(x.b, g.e);
      if (b > a && b - a < min) out.push(`W RING-BRIEF ${who} at film ${(offs[i] + a - g.s).toFixed(1)} s: ${x.info} is up ${(b - a).toFixed(2)} s (under ${min} s)`);
    });
  }
  return out;
}

/** G (book-gig review, Dec 27: Sam's Next gig card had no ring for the first 2.4 s of the line about it): a line that
 *  rings anything has a ring up by RING_START s after its voice starts. `cues` carry {id, who, t} (phone clock), `dur(id)`
 *  the line's length; a ring counts once it has been up 0.1 s (the log's step). */
export const RING_START = 0.5;
/** Z RING-LOST (timing review of add-song 709bf905, Dec 30: "It's in Songs now…" asked for a ring on its song and none
 *  ever showed, and every check passed: Z NO-RING allows 3 s unringed and the line was 2.9 s). Every ring the test asks
 *  for (R.spot, RR.along, or R.ringAsked after drawing one itself) is up, lit, from 0.3 s after the ask until its line's
 *  words end, or until the next ring is asked, a ring is taken away (unspot), or a tap's mark goes down on that phone,
 *  whichever comes first. More than 0.3 s of that time unlit fails. `asks`: [{ s, t, off }] on the cues' clock. */
export function ringLostProblems(qa, asks, cues, spoken) {
  if (!qa || !asks || !asks.length) return [];
  const lit = {}, marks = {}, out = [];
  for (const x of qa.items.values()) {
    const who = qa.whoOf.get(x.s);
    if (x.k === 'lit') (lit[who] = lit[who] || []).push(x);
    if (x.k === 'mark') (marks[who] = marks[who] || []).push(x.a);
  }
  const byWho = {};
  for (const a of asks) { const who = qa.whoOf.get(a.s); if (who) (byWho[who] = byWho[who] || []).push({ ...a, who }); }
  for (const [who, list] of Object.entries(byWho)) {
    list.sort((p, q) => p.t - q.t);
    const cs = cues.filter((c) => c.who === who && c.t != null).sort((p, q) => p.t - q.t);
    list.forEach((a, i) => {
      if (a.off) return;
      // The ask's line: the one being said, or the next one starting within 2 s (a ring put up just before its line).
      const c = cs.find((x) => a.t >= x.t - 0.05 && a.t < x.t + spoken(x.id)) || cs.find((x) => x.t > a.t && x.t - a.t <= 2);
      if (!c) return;
      let end = c.t + spoken(c.id);
      if (list[i + 1]) end = Math.min(end, list[i + 1].t);
      for (const m of marks[who] || []) if (m > a.t) end = Math.min(end, m);
      const from = a.t + 0.3;
      if (end - from < 0.3) return;
      const xs = (lit[who] || []).filter((x) => x.b > from && x.a < end).sort((p, q) => p.a - q.a);
      let up = 0, to = from;
      for (const x of xs) { const s0 = Math.max(x.a, to), s1 = Math.min(x.b, end); if (s1 > s0) { up += s1 - s0; to = s1; } }
      const gone = (end - from) - up;
      if (gone > 0.3) out.push(`Z RING-LOST ${who} ${c.id}: the ring asked at ${a.t.toFixed(1)} s is up ${up.toFixed(1)} of ${(end - from).toFixed(1)} s (a ring asked for shows until its words end)`);
    });
  }
  return out;
}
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

/** Z NO-RING (remove-member timing review, Dec 28): a line said over the screen for more than NO_RING s on end with nothing
 *  ringed. Runs on across lines that follow within 1 s on the same phone. Not counted: the opening line, "Next: …", and
 *  lines the recorder marks as unringed on purpose (L.__noRing[id] = why). `spoken(id)`: the words' length. */
export const NO_RING = 3;
export function noRingProblems(qa, cues, spoken, textOf, allowed = {}) {
  if (!qa) return [];
  const lit = {}, out = [];
  for (const x of qa.items.values()) if (x.k === 'lit') { const who = qa.whoOf.get(x.s); (lit[who] = lit[who] || []).push(x); }
  const cs = cues.filter((c) => c.t != null);
  let run = null;
  cs.forEach((c, i) => {
    const skip = i === 0 || /^Next:/.test(textOf(c.id)) || allowed[c.id];
    if (skip) { run = null; return; }
    const a = c.t, b = c.t + spoken(c.id), xs = (lit[c.who] || []).filter((x) => x.b > a && x.a < b).sort((p, q) => p.a - q.a);
    let from = run && run.who === c.who && a - run.to < 1 ? run.from : a, ids = run && from !== a ? run.ids.concat(c.id) : [c.id], worst = 0, to = a;
    for (const x of xs) { if (x.a > to) worst = Math.max(worst, x.a - from); if (x.b >= to) { to = Math.max(to, x.b); from = to; } }
    if (to < b) worst = Math.max(worst, b - from);
    if (worst > NO_RING) out.push(`Z NO-RING ${ids.join(' + ')}: ${worst.toFixed(1)} s said with nothing ringed (at most ${NO_RING} s, or say why it's on purpose: L.__noRing)`);
    run = to < b ? { who: c.who, from, to: b, ids: xs.length ? [c.id] : ids } : null;
  });
  return out;
}
/** S, unarmed saves (Dec 28): a press the app answered with its note within 4 s, made in the kept footage (or as the
 *  tap that ends a kept segment), that the kit neither cut to its result (saveCut) nor excused (R.noSaveCut(why), whose
 *  time is in `whys`: {s, t} (the phone, its clock in s), matched within 6 s before the press). */
export function unarmedSaveProblems(qa, plan, whys = []) {
  if (!qa) return [];
  const out = [];
  for (const x of qa.items.values()) {
    if (x.k !== 'unarmed') continue;
    const who = qa.whoOf.get(x.s);
    if (!plan.some((g) => g.who === who && x.a >= g.s - 0.05 && x.a <= g.e + 0.4)) continue;   // off camera
    if (whys.some((w) => qa.whoOf.get(w.s) === who && w.t <= x.a + 0.05 && x.a - w.t < 6)) continue;
    out.push(`S SAVE-UNARMED ${who} at phone ${x.a.toFixed(1)} s: ${x.info}`);
  }
  return out;
}
/** R RESULT-UNRINGED (Dec 28): a line that starts within 2 s of the app's note showing tells the result, so something
 *  is ringed during it: the note, or (a note over the tab bar isn't ringed, check T) the change itself on screen. */
export function resultRingProblems(qa, cues, dur) {
  if (!qa) return [];
  const lit = {}, notes = {};
  for (const x of qa.items.values()) {
    const who = qa.whoOf.get(x.s);
    if (x.k === 'lit') (lit[who] = lit[who] || []).push(x);
    if (x.k === 'note') (notes[who] = notes[who] || []).push(x);
  }
  const out = [];
  for (const c of cues) {
    if (c.t == null) continue;
    const n = (notes[c.who] || []).find((x) => c.t >= x.a - 0.3 && c.t - x.a <= 2);
    if (!n) continue;
    const e = c.t + dur(c.id);
    if ((lit[c.who] || []).some((x) => x.b > c.t + 0.2 && x.a < e - 0.3)) continue;
    out.push(`R RESULT-UNRINGED ${c.id}: said as the note "${n.info.slice(0, 50)}" shows, with nothing ringed (ring the note, or the change itself)`);
  }
  return out;
}
/** F: a narrated tap lands within 0.15 s of its line's last word (the press; its mark shows ~0.12 s before). */
export const TAP_TOL = 0.15;
export function tapProblems(taps) {
  return taps.filter((t) => !t.free && Math.abs(t.d) > TAP_TOL).map((t) => `F TAP-TIME ${t.line}: the tap lands ${t.d > 0 ? (t.d.toFixed(2) + ' s after') : ((-t.d).toFixed(2) + ' s before')} the line's last word` + (t.d > 0 && t.ringUp < 1.0 ? ` (its ring went up only ${t.ringUp.toFixed(2)} s before the words ended: ring it earlier in the line)` : ''));
}

/** F, for a tap named inside a line ("tap its three dots, then…"): against its own words (`own`, s). Musicians timing review
 *  (Dec 29): such taps were logged against the line's END and marked "(free)", so "tap Got it", 1.1 s late, passed unseen.
 *  From 0.5 s a viewer waits for it. A closing X with no words of its own has no `own` and isn't judged. */
export const OWN_TOL = 0.5, OWN_WARN = 0.3;
/** From 0.3 s: printed, to put right before the film is filed. */
export const ownTapWarnings = (taps) => taps.filter((t) => t.own != null && Math.abs(t.own) >= OWN_WARN && Math.abs(t.own) < OWN_TOL).map((t) => `TAP-OWN-WARN ${t.line}: the tap on "${t.word}" lands ${Math.abs(t.own).toFixed(2)} s ${t.own > 0 ? 'after' : 'before'} those words (aim for under ${OWN_WARN} s)`);
export function ownTapProblems(taps) {
  return taps.filter((t) => t.own != null && Math.abs(t.own) >= OWN_TOL).map((t) => `F TAP-OWN ${t.line}: the tap on "${t.word}" lands ${Math.abs(t.own).toFixed(2)} s ${t.own > 0 ? 'after' : 'before'} those words (under ${OWN_TOL} s: a pause after the words before it, or its own sentence)`);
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
  // Musicians timing review (Dec 29, 1:08.9): the browser's own scroll-into-view came first, and it jumps, up to half a
  // screen in one frame, even for a box already in view. In footage only the glide moves the page, with no ring up.
  const footage = await page.evaluate(() => !!window.__qaClip).catch(() => false);
  if (!footage) await loc.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {});
  const why = await loc.evaluate((el) => (window.__qaClip ? window.__qaClip(el.getBoundingClientRect()) : null)).catch(() => null);
  if (!why) return null;
  await page.evaluate(() => { if (document.getElementById('__spot')) window.__spot(null, true); });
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
