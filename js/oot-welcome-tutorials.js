/**
 * One-time tutorials welcome (Dec 12, the bandleader: "a one-time banner or splash screen on the homepage the next time
 * somebody opens the app after they join the beta… a message and link to the tutorials… a dismiss button… when they
 * dismiss it have another message pop up that says to view these tutorials just go to the Help menu… after the initial
 * dismissal the message doesn't come back").
 *
 * Who sees it: every musician, new or existing, the first time Home is on screen in band mode on this phone, once
 * nothing else is open (the beta terms, profile set-up, a sheet, a dialog). It waits for Home to be settled for two
 * checks in a row so it never flashes during sign-in.
 *   ▶ Watch the tutorials  → closes and opens Help & tutorials (the overview is first in the list).
 *   Not now               → a second card: "Open the ⋮ menu at the top of Home and tap Help & tutorials." → Got it.
 * Either way it is done for good on this phone (localStorage oot_tut_welcome = '1'), and the smaller "New here?" line
 * on the Home photo is switched off too, so the same message isn't shown twice.
 * The beta administrator can see it again any time: Home ⋮ → Admin → Preview tutorials welcome (nothing is saved).
 * Stored on the phone, not the account: saving it to the account would need a database-rules change (Rich approves
 * those). Someone who uses two phones sees it once on each.
 */
(function () {
  if (window._ootWelcomeTut) return;
  var KEY = 'oot_tut_welcome';
  // TUT-RENOTIFY (Dec 12, the bandleader: "any band member that already… seen the splash screen… sees it again and is told
  // hey I redid these"): the card carries the tutorials' version. Raise VERSION (and REDONE's words) when the tutorials
  // are redone: everyone who saw an older one gets the card once more, worded as an update; new members get the welcome.
  var VERSION = 1;
  var REDONE = { brand: 'THE TUTORIALS ARE NEW', title: 'We redid the tutorials', lead: 'They’re easier to follow now. Take a look.' };
  function seenVersion() { var v = Number(get(KEY)); return isFinite(v) ? v : 0; }
  var NEWHERE_OFF = 'oot_newhere_off';
  var BLOCKERS = ['oot-onboard', 'oot-help', 'app-confirm', 'name-picker-overlay', 'home-menu-popup'];
  var steady = 0;
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function shown(el) {
    if (!el || !el.getClientRects().length) return false;
    var cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05;
  }
  function homeOn() { var h = document.getElementById('sc-home'); return !!h && shown(h) && h.getBoundingClientRect().width > 0; }
  function blocked() {
    if (BLOCKERS.some(function (id) { return shown(document.getElementById(id)); })) return true;
    if (Array.prototype.some.call(document.querySelectorAll('.oot-sheet-ov, .modal.on, [role="dialog"]'), function (el) { return el.id !== 'oot-tutwelcome' && shown(el); })) return true;
    return false;
  }
  /** Should the card open now? */
  function due() {
    if (seenVersion() >= VERSION) return false;
    if (typeof window._ootIsBandMode !== 'function' || !window._ootIsBandMode()) return false;
    return homeOn() && !blocked();
  }
  function bandName() { try { return typeof window._ootBandName === 'function' ? window._ootBandName() : ''; } catch (e) { return ''; } }
  function done() { set(KEY, String(VERSION)); set(NEWHERE_OFF, '1'); var nh = document.getElementById('oot-newhere'); if (nh) nh.remove(); }
  function close() { var ov = document.getElementById('oot-tutwelcome'); if (ov) ov.remove(); }
  function card(html) {
    var ov = document.getElementById('oot-tutwelcome');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'oot-tutwelcome'; ov.className = 'oot-sheet-ov';
      ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Tutorials');
      document.body.appendChild(ov);
    }
    ov.innerHTML = '<div class="onb-card tw-card">' + html + '</div>';
    return ov;
  }
  /** opts.preview (Home ⋮ → Admin → Preview tutorials welcome): the same cards, nothing saved. */
  function open(opts) {
    var preview = !!(opts && opts.preview);
    var bn = bandName();
    var redone = (opts && opts.redone != null) ? !!opts.redone : (seenVersion() > 0 && seenVersion() < VERSION);
    var ov = card(
      '<div class="tw-art" aria-hidden="true"><span class="tw-play">▶</span></div>' +
      (redone
        ? '<div class="onb-brand">' + esc(REDONE.brand) + '</div><h1 class="onb-title">' + esc(REDONE.title) + '</h1><p class="onb-muted tw-lead">' + esc(REDONE.lead) + '</p>'
        : '<div class="onb-brand">NEW: VIDEO TUTORIALS</div>' +
          '<h1 class="onb-title">' + (bn ? 'Welcome to ' + esc(bn) + '’s app' : 'Welcome to the band’s app') + '</h1>' +
          '<p class="onb-muted tw-lead">Short videos show you how everything works: gigs, songs and setlists, rehearsals, chat and getting paid. Start with the 2-minute overview.</p>') +
      '<button type="button" class="onb-primary tw-go">▶ Watch the tutorials</button>' +
      '<button type="button" class="onb-secondary tw-later">Not now</button>');
    ov.querySelector('.tw-go').onclick = function () { if (!preview) done(); close(); try { window._ootOpenHelp(); } catch (e) {} };
    ov.querySelector('.tw-later').onclick = function () { if (!preview) done(); later(); };
  }
  function later() {
    var ov = card(
      '<div class="onb-brand">ANY TIME YOU LIKE</div>' +
      '<h1 class="onb-title">The tutorials are in Help</h1>' +
      '<p class="onb-muted tw-lead">Tap <span class="tw-dots" aria-label="the menu button">⋮</span> at the top of Home, then <b>Help &amp; tutorials</b>.</p>' +
      '<button type="button" class="onb-primary tw-ok">Got it</button>');
    ov.querySelector('.tw-ok').onclick = close;
  }
  function tick() {
    if (document.getElementById('oot-tutwelcome')) return;
    if (!due()) { steady = 0; return; }
    if (++steady < 2) return;
    open();
  }
  var css = document.createElement('style');
  css.id = 'oot-tutwelcome-css';
  css.textContent =
    '#oot-tutwelcome{align-items:center;z-index:9995;}' +
    '#oot-tutwelcome .tw-card{text-align:center;padding:24px 20px 20px;}' +
    '#oot-tutwelcome .tw-art{width:64px;height:64px;margin:0 auto 14px;border-radius:50%;background:#f5c518;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 6px rgba(245,197,24,.18);}' +
    '#oot-tutwelcome .tw-play{color:#0d2050;font-size:24px;margin-left:4px;}' +
    '#oot-tutwelcome .onb-brand{color:#f5c518;}' +
    '#oot-tutwelcome .tw-lead{font-size:15px;line-height:1.45;color:#cfe0ff;margin:0;}' +
    '#oot-tutwelcome .tw-dots{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:8px;border:1px solid rgba(74,158,255,.55);font-weight:800;color:#fff;vertical-align:middle;}';
  document.head.appendChild(css);
  setInterval(function () { try { tick(); } catch (e) {} }, 800);
  window._ootWelcomeTut = { due: due, open: open, preview: function () { open({ preview: true }); }, KEY: KEY, VERSION: VERSION };
})();
