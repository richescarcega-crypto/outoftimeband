/**
 * "New here?" on Home (Dec 10, Rich: "the tutorials, especially initially, are super important yet they don't stand
 * out"; design review: new members don't open ⋮ menus, so the first nudge belongs on Home).
 *
 * One line along the top of the Home photo: "New here? ▶ Watch the quick overview" and ✕ Not now (Dec 14, the bandleader: it
 * names no length, so it never states a wrong one). Tapping it opens
 * Help & tutorials and plays the overview. Who sees it: someone whose first band membership began after this shipped and
 * less than 14 days ago (OOT_ONB.bands[].joinedAt, the earliest across their bands, so joining a second band doesn't
 * count as new). It goes for good once the overview has been started on this phone (OOT_HELP.overviewWatched), once
 * Not now is tapped (a note then says where the tutorials are: Home ⋮ → Help & tutorials), or after 14 days. Existing members never see it; a brand-new leader does (they are new too).
 */
(function () {
  if (window._ootNewHere) return;
  var SHIPPED = Date.UTC(2026, 11, 10, 8, 0, 0);   // the start of Dec 10, 2026, PST
  var DAYS14 = 14 * 24 * 3600 * 1000;
  var OFF = 'oot_newhere_off';
  var BYE = 'All tutorials, including the overview, are in Home\'s three-dot menu, under Help & tutorials. You\'ll find them useful.';
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function firstJoined() {
    var bands = (window.OOT_ONB && OOT_ONB.bands) || [];
    var t = bands.map(function (b) { return Number(b.joinedAt || 0); }).filter(function (x) { return x > 0; });
    return t.length ? Math.min.apply(null, t) : 0;
  }
  /** Should this person see the line now? (now: ms, for tests of the rule.) */
  function due(now) {
    now = now || Date.now();
    if (typeof window._ootIsBandMode !== 'function' || !window._ootIsBandMode()) return false;
    if (get(OFF) === '1') return false;
    if (window.OOT_HELP && OOT_HELP.overviewWatched && OOT_HELP.overviewWatched()) return false;
    var j = firstJoined();
    return j > SHIPPED && now - j < DAYS14;
  }
  /** Never over a control on the photo panel (+ Social links, Add a band photo, the band's links): the first free spot
   *  of top, below the corner pill, bottom, above the bottom links. If none is free it sits at the top (✕ clears it). */
  var SPOTS = [{ top: '8px', bottom: 'auto' }, { top: '48px', bottom: 'auto' }, { top: 'auto', bottom: '8px' }, { top: 'auto', bottom: '64px' }];
  function place(row, el, push) {
    var box = photoBox(row);   // back where it belongs: measured from there
    if (tab()) { row.classList.remove('nh-tight'); el.style.top = el.style.bottom = ''; return true; }
    row.classList.remove('nh-tight');   // measure with the social buttons in place (same frame: nothing flickers)
    var ctl = Array.prototype.filter.call(row.querySelectorAll('button, a, [role="button"]'), function (c) {
      // The setup line finds its own place round this one, just after: where it stands now is no reason to go elsewhere.
      return !el.contains(c) && c !== box && !(c.closest && c.closest('#oot-setup')) && c.getClientRects().length > 0;
    }).map(function (c) { return c.getBoundingClientRect(); });
    var rb = row.getBoundingClientRect(), bx = box && box.getBoundingClientRect();
    for (var i = 0; i < SPOTS.length; i++) {
      el.style.top = SPOTS[i].top; el.style.bottom = SPOTS[i].bottom;
      var b = el.getBoundingClientRect();
      if (b.top < rb.top || b.bottom > rb.bottom) continue;
      var hit = ctl.some(function (c) { return c.left < b.right && c.right > b.left && c.top < b.bottom && c.bottom > b.top; });
      if (hit) continue;
      // push: the empty "Add a band photo" box moves down to make room, as it does for the setup line.
      var shift = bx && bx.top < b.bottom && bx.bottom > b.top ? b.bottom + 12 - bx.top : 0;
      if (shift && (!push || bx.bottom + shift > rb.bottom - 6 || ctl.some(function (c) { return c.top < bx.bottom + shift && c.bottom > bx.top + shift && c.left < bx.right && c.right > bx.left; }))) continue;
      if (shift) box.style.transform = 'translateY(' + Math.round(shift) + 'px)';
      return true;
    }
    // HOME-CROWDED (Dec 12): no free spot (a small phone with a busy Home): it sits at the top and the band's social
    // buttons step aside until it is dismissed or watched, rather than being covered.
    el.style.top = SPOTS[0].top; el.style.bottom = SPOTS[0].bottom;
    row.classList.add('nh-tight');
  }
  function photoBox(row) { var b = row && row.querySelector('.oot-home-photo-add'); if (b) b.style.transform = ''; return b; }
  /** On a tablet (TABLET-APP) both lines are cards in Home's column, off the band photo; on a phone they sit on the photo. */
  function tab() { return !!(window._ootTab && window._ootTab()); }
  function host(row) { return tab() ? row.parentNode : row; }
  function inHost(row, el) {
    var h = host(row); if (el.parentNode === h) return;
    if (h === row) row.appendChild(el); else h.insertBefore(el, document.getElementById('oot-twin') || row);
  }
  function render() {
    var row = document.getElementById('home-social-row');
    var el = document.getElementById('oot-newhere');
    if (!row || !due()) { if (el) { el.remove(); photoBox(row); } if (row) row.classList.remove('nh-tight'); return; }
    if (el) { inHost(row, el); watchPanel(row); measure(); return; }
    el = document.createElement('div');
    el.id = 'oot-newhere';
    el.innerHTML = '<button type="button" class="nh-go"><span class="nh-play" aria-hidden="true">▶</span><span><b>New here?</b> Watch the quick overview</span></button>' +
      '<button type="button" class="nh-x" aria-label="Not now">✕</button>';
    inHost(row, el);
    watchPanel(row); dirty = true; measure();
    el.querySelector('.nh-go').onclick = function (e) { e.stopPropagation(); el.remove(); photoBox(row); row.classList.remove('nh-tight'); try { window._ootOpenHelp({ play: 'overview' }); } catch (x) {} };
    el.querySelector('.nh-x').onclick = function (e) {
      e.stopPropagation(); set(OFF, '1'); el.remove(); photoBox(row); row.classList.remove('nh-tight');
      // Rich, Dec 13: closing it for good says where the overview and the tutorials live from now on.
      try { if (typeof window.toast === 'function') window.toast(BYE); } catch (x) {}
    };
  }
  // NL-NEXT-STEP (new bandleader walk; the bandleader's yes, Dec 29): "Set up your band · 1 of 4 done / Next: book a gig ›"
  // under the overview line, or alone. A band's owner or admin, for a band they joined after this shipped and less than
  // 30 days ago; it goes once the four steps are done (_ootSetupSteps, from the band's own records). Never over another
  // control on the panel: the empty "Add a band photo" box moves down to make room.
  var SETUP_SHIPPED = Date.UTC(2026, 11, 29, 0, 0, 0), DAYS30 = 30 * 24 * 3600 * 1000;
  var SETUP_OFF = 'oot_setup_off_';
  function setupSteps(now) {
    now = now || Date.now();
    // Band mode first: asking which band this is before one is open would fix the app's store on "none" (NL1 caught it).
    if (typeof window._ootIsBandMode !== 'function' || !window._ootIsBandMode() || typeof window._ootSetupSteps !== 'function') return null;
    var id = String(window._ootBandIdNow ? window._ootBandIdNow() : '');
    var b = ((window.OOT_ONB && OOT_ONB.bands) || []).filter(function (x) { return String(x.bandId) === id; })[0];
    var j = b ? Number(b.joinedAt || 0) : 0;
    if (get(SETUP_OFF + id) === '1') return null;   // its ✕, on this phone
    return j > SETUP_SHIPPED && now - j < DAYS30 ? window._ootSetupSteps() : null;
  }
  function setupClose(el, on) {
    var x = el.querySelector('.su-x');
    if (!on) { if (x) x.remove(); return; }
    if (x) return;
    x = document.createElement('button'); x.type = 'button'; x.className = 'nh-x su-x';
    x.setAttribute('aria-label', 'Close the setup reminder'); x.textContent = '✕';
    x.onclick = function (e) {
      e.stopPropagation(); set(SETUP_OFF + String(window._ootBandIdNow ? window._ootBandIdNow() : ''), '1'); renderSetup();
    };
    el.appendChild(x);
  }
  function placeSetup(row, el) {
    var box = photoBox(row), nh = document.getElementById('oot-newhere');
    if (tab()) { row.classList.remove('nh-tight'); el.style.top = el.style.visibility = ''; setupClose(el, !!row.querySelector('.oot-home-photo-img')); return true; }
    if (!nh) row.classList.remove('nh-tight');
    var rb = row.getBoundingClientRect(), h = el.offsetHeight;
    var ctl = Array.prototype.filter.call(row.querySelectorAll('button, a, [role="button"]'), function (c) {
      return !el.contains(c) && c !== box && c.getClientRects().length > 0;
    }).map(function (c) { return c.getBoundingClientRect(); });
    var bx = box && box.getBoundingClientRect(), nr = nh && nh.getBoundingClientRect();
    var base = bx && nr && !row.classList.contains('nh-tight') && nr.top < bx.bottom && nr.bottom > bx.top ? nr.bottom + 12 - bx.top : 0;   // what the overview line already moved it
    // The band's social buttons, with the clear rim they keep for a thumb: the line stays 8 px or more away from it, so a
    // tap a little high on Facebook never opens a setup step (HK2).
    // Riffley's button, level with them at the other corner, has the same rim.
    var pb = null;
    Array.prototype.forEach.call(row.querySelectorAll('.oot-home-links, #oot-home-riffley'), function (pad) {
      if (!pad.getClientRects().length) return;
      var r = pad.getBoundingClientRect(); ctl.push({ left: r.left, right: r.right, top: r.top - 8, bottom: r.bottom + 8 });
      if (!pb || r.top < pb.top) pb = r;
    });
    var above = pb ? pb.top - rb.top - h - 9 : rb.height - h - 64;
    var tops = [8, 48, rb.height - h - 8, above];
    if (nh) tops.unshift(nh.getBoundingClientRect().bottom - rb.top + 8);
    // NL-SETUP-PHOTO: over the band's own photo it goes along the bottom, below the faces, and has a ✕.
    var photo = !!row.querySelector('.oot-home-photo-img');
    setupClose(el, photo);
    // On a short panel, above the social buttons would be right across the faces: the top edge is better there.
    if (photo) tops = (above > rb.height / 2 ? [rb.height - h - 8, above] : [rb.height - h - 8]).concat(tops);
    for (var i = 0; i < tops.length; i++) {
      var t = rb.top + tops[i], b = t + h, shift = base;
      if (tops[i] < 0 || b > rb.bottom) continue;
      if (ctl.some(function (c) { return c.left < rb.right - 8 && c.right > rb.left + 8 && c.top < b && c.bottom > t; })) continue;
      if (bx && bx.top + shift < b + 8 && bx.bottom + shift > t) shift = b + 12 - bx.top;
      if (shift) {
        var nb = bx.bottom + shift;
        if (nb > rb.bottom - 6 || ctl.some(function (c) { return c.top < nb && c.bottom > bx.top + shift && c.left < bx.right && c.right > bx.left; })) continue;
      }
      el.style.top = tops[i] + 'px'; el.style.visibility = '';
      if (box && shift) box.style.transform = 'translateY(' + Math.round(shift) + 'px)';
      return true;
    }
    if (base) box.style.transform = 'translateY(' + Math.round(base) + 'px)';
    el.style.visibility = 'hidden';   // no free spot: it waits rather than cover something
  }
  function renderSetup() {
    var row = document.getElementById('home-social-row'), el = document.getElementById('oot-setup');
    var steps = row && setupSteps();
    if (!steps) {
      if (el) { el.remove(); var bx = row && row.querySelector('.oot-home-photo-add'); if (bx) bx.style.transform = ''; }
      return;
    }
    var fresh = !el;
    if (!el) {
      el = document.createElement('div'); el.id = 'oot-setup';
      el.innerHTML = '<button type="button" class="su-main"><span class="su-t"><span class="su-n"></span><span class="su-next"></span></span><span class="su-go" aria-hidden="true">›</span></button>';
    }
    inHost(row, el);
    var next = steps.filter(function (s) { return !s.done; })[0];
    var n = 'Set up your band · ' + steps.filter(function (s) { return s.done; }).length + ' of ' + steps.length + ' done', t = 'Next: ' + next.next;
    if (fresh) dirty = true;
    if (el.querySelector('.su-n').textContent !== n) { el.querySelector('.su-n').textContent = n; dirty = true; }
    if (el.querySelector('.su-next').textContent !== t) { el.querySelector('.su-next').textContent = t; dirty = true; }
    el.setAttribute('data-step', next.id);
    el.querySelector('.su-main').onclick = function (e) { e.stopPropagation(); next.go(); };
    watchPanel(row); measure();
  }
  // The photo, the social buttons or the screen's size changed: the lines move with them at once, so they never sit on a
  // button that has just appeared. TAP-SPEED: they are measured only then, and only while Home shows (a change while it is
  // hidden is measured as Home comes back, before it is drawn). A clock used to measure the whole page every 1.5 seconds,
  // on every tab, and a tap that landed on it waited.
  var panel = null, queued = false, dirty = true, watching = null;
  function ours(n) { n = n && n.nodeType === 1 ? n : n && n.parentNode; return !!(n && n.closest && n.closest('#oot-newhere, #oot-setup')); }
  function measure() {
    var row = document.getElementById('home-social-row'), sc = document.getElementById('sc-home');
    var nh = document.getElementById('oot-newhere'), su = document.getElementById('oot-setup');
    if (row && !(nh || su) && row.classList.contains('nh-norif')) row.classList.remove('nh-norif');
    if (!dirty || !row || !(nh || su) || !sc || !sc.classList.contains('on') || !row.getClientRects().length) return;
    dirty = false;
    // As they are; else with the empty photo box moved down for the overview line too; else without Riffley's button: a short
    // panel can't hold these lines, that box and the button (a new band with no photo yet on a small phone), so he steps
    // aside until there is room, and is still in Home ⋮. The first way that shows the most.
    var fit = function (w) { row.classList.toggle('nh-norif', w[0]); var a = !nh || place(row, nh, w[1]), b = !su || placeSetup(row, su); return (a ? 2 : 0) + (b ? 1 : 0); };
    var ways = [[false, false], [false, true]].concat(document.getElementById('oot-home-riffley') ? [[true, false], [true, true]] : []), best = -1, pick = 0, last = 0;
    for (var i = 0; i < ways.length && best < 3; i++) { var n = fit(ways[i]); last = i; if (n > best) { best = n; pick = i; } }
    if (pick !== last) fit(ways[pick]);
    if (watching) watching.takeRecords();   // our own moves are not news
  }
  function setupSoon() {
    dirty = true;
    if (queued) return; queued = true;
    requestAnimationFrame(function () { queued = false; try { measure(); } catch (e) {} });
  }
  function watchPanel(row) {
    if (panel === row) return;
    panel = row;
    watching = new MutationObserver(function (muts) { if (!muts.every(function (m) { return ours(m.target); })) setupSoon(); });
    watching.observe(row, { childList: true, subtree: true, attributes: true });
    if (window.ResizeObserver) new ResizeObserver(setupSoon).observe(row);
    window.addEventListener('resize', setupSoon);
    var sc = document.getElementById('sc-home');
    if (sc) new MutationObserver(function () { if (dirty) setupSoon(); }).observe(sc, { attributes: true, attributeFilter: ['class'] });
    try { document.fonts.addEventListener('loadingdone', setupSoon); } catch (e) {}
  }
  window.addEventListener('oot-steps', function () { try { renderSetup(); } catch (e) {} });
  var css = document.createElement('style');
  css.textContent =
    '#home-social-row.nh-tight #oot-home-photo .oot-home-links{display:none !important;}' +
    '#oot-newhere{position:absolute;left:8px;right:8px;top:8px;z-index:6;display:flex;gap:6px;align-items:stretch;}' +
    '#oot-newhere .nh-go{flex:1 1 auto;min-width:0;display:flex;align-items:center;gap:10px;text-align:left;font:600 14px "Exo 2",sans-serif;color:#0a1628;background:#f5c518;border:0;border-radius:12px;padding:9px 12px;min-height:44px;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.35);}' +
    '#oot-newhere .nh-go b{font-weight:800;}' +
    '#oot-newhere .nh-play{flex:0 0 26px;height:26px;border-radius:50%;background:#0a1628;color:#f5c518;display:flex;align-items:center;justify-content:center;font-size:12px;}' +
    '#oot-newhere .nh-x{flex:0 0 44px;min-height:44px;border-radius:12px;border:1px solid rgba(74,158,255,.55);background:rgba(6,14,28,.86);color:#e8f0ff;font-size:15px;cursor:pointer;}' +
    // NEWHERE-CLOSE-DARK (Dec 25 audit): the shared close (js/oot-close.js) is see-through in dark mode, which over the
    // band photo read faint (about 3:1). Over a photo it is solid, as in light mode: the dark sheets' quiet colour, opaque.
    ':root:not(#_1):not(#_2):not(#_3):not(#_4):not(#_5):not(#_6):not(#_7):not(#_8):not(#_9):not(#_10):not(#_11):not(#_12):not(#_13) body:not(.light) :is(#oot-newhere,#oot-setup) button.oot-close{background:#2b3c58 !important;box-shadow:0 4px 14px rgba(0,0,0,.35) !important;}' +
    ':is(#oot-newhere,#oot-setup) button.oot-close{align-self:center;}' +
    '#oot-setup{position:absolute;left:8px;right:8px;z-index:6;display:flex;gap:6px;align-items:stretch;}' +
    '#oot-setup .su-main{flex:1 1 auto;min-width:0;display:flex;align-items:center;gap:10px;min-height:48px;padding:8px 12px;box-sizing:border-box;border:1px solid #f5c518;border-radius:10px;background:#0d1e3c;color:#fff;-webkit-text-fill-color:currentColor;text-align:left;font:600 14px "Exo 2",sans-serif;cursor:pointer;}' +
    '#oot-setup .su-x{flex:0 0 44px;min-height:44px;border-radius:12px;border:1px solid rgba(74,158,255,.55);background:rgba(6,14,28,.86);color:#e8f0ff;font-size:15px;cursor:pointer;}' +
    '#oot-setup .su-t{flex:1 1 auto;min-width:0;}#oot-setup .su-n{display:block;color:#f5c518;font-size:13px;}#oot-setup .su-next{display:block;}#oot-setup .su-go{font-size:20px;}';
  document.head.appendChild(css);
  setInterval(function () { try { render(); } catch (e) {} try { renderSetup(); } catch (e) {} }, 1500);
  if (window.OOT_TABLET) window.OOT_TABLET.changed(function () { dirty = true; try { render(); renderSetup(); } catch (e) {} });
  window._ootNewHere = { render: render, due: due, SHIPPED: SHIPPED };
})();
