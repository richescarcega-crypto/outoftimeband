/**
 * "Set up your band · 1 of 4 done · Next: book a gig" on Home, for a new band's owner or admins (NL-NEXT-STEP below).
 * This file also held the "New here? Watch the quick overview" line (Dec 10): retired with WELCOME-PAGE (Dec 31), because
 * the Welcome page now says how often it comes back and where it lives, so Home said the same thing twice.
 */
(function () {
  if (window._ootNewHere) return;
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  /** On a tablet (TABLET-APP) it is a card in Home's column, off the band photo; on a phone it sits on the photo. */
  function tab() { return !!(window._ootTab && window._ootTab()); }
  function host(row) { return tab() ? row.parentNode : row; }
  function inHost(row, el) {
    var h = host(row); if (el.parentNode === h) return;
    if (h === row) row.appendChild(el); else h.insertBefore(el, document.getElementById('oot-twin') || row);
  }
  // NL-NEXT-STEP (new bandleader walk; the bandleader's yes, Dec 29): "Set up your band · 1 of 4 done / Next: book a gig ›"
  // on the band photo. A band's owner or admin, for a band they joined after this shipped and less than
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
    x = document.createElement('button'); x.type = 'button'; x.className = 'su-x';
    x.setAttribute('aria-label', 'Close the setup reminder'); x.textContent = '✕';
    x.onclick = function (e) {
      e.stopPropagation(); set(SETUP_OFF + String(window._ootBandIdNow ? window._ootBandIdNow() : ''), '1'); renderSetup();
    };
    el.appendChild(x);
  }
  function placeSetup(row, el) {
    var box = row.querySelector('.oot-home-photo-add');
    if (box) box.style.transform = '';
    if (tab()) { el.style.top = el.style.visibility = ''; setupClose(el, !!row.querySelector('.oot-home-photo-img')); return; }
    var rb = row.getBoundingClientRect(), h = el.offsetHeight;
    var ctl = Array.prototype.filter.call(row.querySelectorAll('button, a, [role="button"]'), function (c) {
      return !el.contains(c) && c !== box && c.getClientRects().length > 0;
    }).map(function (c) { return c.getBoundingClientRect(); });
    var bx = box && box.getBoundingClientRect();
    // The band's social buttons, with the clear rim they keep for a thumb: the line stays 8 px or more away from it, so a
    // tap a little high on Facebook never opens a setup step (HK2).
    var pad = row.querySelector('.oot-home-links'), pb = pad && pad.getClientRects().length ? pad.getBoundingClientRect() : null;
    if (pb) ctl.push({ left: pb.left, right: pb.right, top: pb.top - 8, bottom: pb.bottom + 8 });
    var above = pb ? pb.top - rb.top - h - 9 : rb.height - h - 64;
    var tops = [8, 48, rb.height - h - 8, above];
    // NL-SETUP-PHOTO: over the band's own photo it goes along the bottom, below the faces, and has a ✕.
    var photo = !!row.querySelector('.oot-home-photo-img');
    setupClose(el, photo);
    // On a short panel, above the social buttons would be right across the faces: the top edge is better there.
    if (photo) tops = (above > rb.height / 2 ? [rb.height - h - 8, above] : [rb.height - h - 8]).concat(tops);
    for (var i = 0; i < tops.length; i++) {
      var t = rb.top + tops[i], b = t + h, shift = 0;
      if (tops[i] < 0 || b > rb.bottom) continue;
      if (ctl.some(function (c) { return c.left < rb.right - 8 && c.right > rb.left + 8 && c.top < b && c.bottom > t; })) continue;
      if (bx && bx.top < b + 8 && bx.bottom > t) {
        shift = b + 12 - bx.top;
        var nb = bx.bottom + shift;
        if (nb > rb.bottom - 6 || ctl.some(function (c) { return c.top < nb && c.bottom > bx.top + shift && c.left < bx.right && c.right > bx.left; })) continue;
      }
      el.style.top = tops[i] + 'px'; el.style.visibility = '';
      if (box && shift) box.style.transform = 'translateY(' + Math.round(shift) + 'px)';
      return;
    }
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
  // The photo, the social buttons or the screen's size changed: the line moves with them at once, so it never sits on a
  // button that has just appeared. TAP-SPEED: it is measured only then, and only while Home shows (a change while it is
  // hidden is measured as Home comes back, before it is drawn). A clock used to measure the whole page every 1.5 seconds,
  // on every tab, and a tap that landed on it waited.
  var panel = null, queued = false, dirty = true, watching = null;
  function ours(n) { n = n && n.nodeType === 1 ? n : n && n.parentNode; return !!(n && n.closest && n.closest('#oot-setup')); }
  function measure() {
    var row = document.getElementById('home-social-row'), sc = document.getElementById('sc-home');
    var su = document.getElementById('oot-setup');
    if (!dirty || !row || !su || !sc || !sc.classList.contains('on') || !row.getClientRects().length) return;
    dirty = false;
    placeSetup(row, su);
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
    // NEWHERE-CLOSE-DARK (Dec 25 audit): the shared close (js/oot-close.js) is see-through in dark mode, which over the
    // band photo read faint (about 3:1). Over a photo it is solid, as in light mode: the dark sheets' quiet colour, opaque.
    ':root:not(#_1):not(#_2):not(#_3):not(#_4):not(#_5):not(#_6):not(#_7):not(#_8):not(#_9):not(#_10):not(#_11):not(#_12):not(#_13) body:not(.light) #oot-setup button.oot-close{background:#2b3c58 !important;box-shadow:0 4px 14px rgba(0,0,0,.35) !important;}' +
    '#oot-setup button.oot-close{align-self:center;}' +
    '#oot-setup{position:absolute;left:8px;right:8px;z-index:6;display:flex;gap:6px;align-items:stretch;}' +
    '#oot-setup .su-main{flex:1 1 auto;min-width:0;display:flex;align-items:center;gap:10px;min-height:48px;padding:8px 12px;box-sizing:border-box;border:1px solid #f5c518;border-radius:10px;background:#0d1e3c;color:#fff;-webkit-text-fill-color:currentColor;text-align:left;font:600 14px "Exo 2",sans-serif;cursor:pointer;}' +
    '#oot-setup .su-x{flex:0 0 44px;min-height:44px;border-radius:12px;border:1px solid rgba(74,158,255,.55);background:rgba(6,14,28,.86);color:#e8f0ff;font-size:15px;cursor:pointer;}' +
    '#oot-setup .su-t{flex:1 1 auto;min-width:0;}#oot-setup .su-n{display:block;color:#f5c518;font-size:13px;}#oot-setup .su-next{display:block;}#oot-setup .su-go{font-size:20px;}';
  document.head.appendChild(css);
  setInterval(function () { try { renderSetup(); } catch (e) {} }, 1500);
  if (window.OOT_TABLET) window.OOT_TABLET.changed(function () { dirty = true; try { renderSetup(); } catch (e) {} });
  window._ootNewHere = { render: renderSetup };
})();
