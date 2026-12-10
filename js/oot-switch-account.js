/**
 * STAGING-SWITCH: switch which account this phone is signed in as — staging build only.
 *
 * The bandleader tests on one phone as himself and as a test musician. Home ⋮ → "Switch account (staging)" opens a
 * sheet: who is signed in (name · role, email), the accounts used on this phone (email and name only), and
 * "Sign out and switch". Tapping an account signs out through the app's own sign-out (_ootAccountSignOut: drafts,
 * trail and the last band are cleared, the page reloads) and opens the sign-in form with that email filled in, so the
 * phone's password manager offers the password. No password is ever stored or shown here.
 *
 * The gate is the staging build's own flag: staging/build-staging.mjs writes `window.OOT_STAGING = true`; the live
 * build and the plain index.html never set it. Not `?samples=1` (a link anyone can type on the live site).
 */
(function () {
  if (window.OOT_SWITCH) return;
  var W = window;
  var KEY = 'oot_staging_accounts';        // localStorage: [{ email, name }], newest first
  var PENDING = 'oot_staging_switch_to';   // sessionStorage: the email to fill in after the reload ('' = blank form)
  var MAX = 6;

  function on() { return W.OOT_STAGING === true; }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clean(e) { return String(e || '').trim().toLowerCase().slice(0, 120); }

  function list() {
    try {
      var a = JSON.parse(localStorage.getItem(KEY) || '[]');
      return Array.isArray(a) ? a.filter(function (x) { return x && typeof x.email === 'string' && x.email; }).slice(0, MAX) : [];
    } catch (e) { return []; }
  }
  function save(a) { try { localStorage.setItem(KEY, JSON.stringify(a.slice(0, MAX).map(function (x) { return { email: x.email, name: x.name || '' }; }))); } catch (e) {} }
  /** Remember an account used on this phone (staging only). A name only replaces a blank one unless `name` is given anew. */
  function remember(email, name) {
    if (!on()) return;
    email = clean(email); if (!email) return;
    var a = list(), old = a.filter(function (x) { return x.email === email; })[0];
    a = a.filter(function (x) { return x.email !== email; });
    a.unshift({ email: email, name: String(name || (old && old.name) || '').trim().slice(0, 60) });
    save(a);
  }
  function forget(email) { email = clean(email); save(list().filter(function (x) { return x.email !== email; })); }

  function user() { var o = W.OOT_ONB; return (o && o.user) || null; }
  function offered() { try { return on() && W.OOT_ACCOUNTS === true && !!user(); } catch (e) { return false; } }

  /** Called on every sign-in state change (index.html _ootOnboardBoot). */
  function signedIn(u) { if (u && u.email) remember(u.email, u.displayName || ''); }

  function me() {
    var name = '', role = '';
    try { name = String(W.myName || '') || (user() && user().displayName) || ''; } catch (e) {}
    try { role = typeof W._ootMyBandRole === 'function' ? (W._ootMyBandRole() || '') : ''; } catch (e) {}
    var label = { owner: 'Owner', admin: 'Admin', member: 'Musician', musician: 'Musician', guest: 'Guest' }[role] || (role ? role.charAt(0).toUpperCase() + role.slice(1) : '');
    return { name: name, role: label, email: (user() && user().email) || '' };
  }

  /** Sign out with the app's own path; after the reload the sign-in form opens with `email` filled in. */
  function switchTo(email) {
    if (!on()) return;
    try { sessionStorage.setItem(PENDING, clean(email)); } catch (e) {}
    if (typeof W._ootAccountSignOut === 'function') W._ootAccountSignOut();
  }

  /** On the welcome screen after a switch: open Sign in with the chosen email. Returns true if it did. */
  function resume() {
    if (!on()) return false;
    var email = null;
    try { email = sessionStorage.getItem(PENDING); sessionStorage.removeItem(PENDING); } catch (e) {}
    if (email == null || typeof W._ootOnbAuth !== 'function') return false;
    W._ootOnbAuth('signin');
    var card = document.querySelector('#oot-onboard .onb-card');
    var em = card && card.querySelector('.onb-email'), pw = card && card.querySelector('.onb-password');
    if (em) em.value = email;
    var focus = email ? pw : em;
    if (focus) setTimeout(function () { try { focus.focus(); } catch (e) {} }, 60);
    return true;
  }

  function open() {
    if (!offered()) return;
    var m = me();
    if (m.email) remember(m.email, m.name);   // the band's name for you, once you're in a band
    var ov = document.getElementById('oot-switch'); if (ov) ov.remove();
    ov = document.createElement('div'); ov.id = 'oot-switch'; ov.className = 'oot-sheet-ov';
    document.body.appendChild(ov);
    var others = list();
    var rows = others.map(function (a) {
      var cur = a.email === clean(m.email);
      return '<div class="sw-row" data-email="' + esc(a.email) + '" style="display:flex;align-items:center;gap:8px;margin:0 0 8px">' +
        '<button type="button" class="onb-secondary sw-acct" ' + (cur ? 'disabled aria-current="true" ' : '') + 'style="flex:1;margin:0;text-align:left;display:block;padding:10px 12px;text-transform:none;letter-spacing:0">' +
          '<b style="display:block">' + esc(a.name || a.email) + (cur ? ' <span style="font-weight:400;opacity:.75">· signed in</span>' : '') + '</b>' +
          '<span style="display:block;font-size:12px;opacity:.8;overflow-wrap:anywhere">' + esc(a.email) + '</span></button>' +
        (cur ? '' : '<button type="button" class="sw-forget" aria-label="Forget ' + esc(a.email) + ' on this phone" style="flex:0 0 auto;width:36px;height:36px;border-radius:50%;border:1px solid var(--sh-line, #2a4a8a);background:transparent;color:inherit;font-size:18px;line-height:1;cursor:pointer">×</button>') +
        '</div>';
    }).join('');
    var close = typeof W._ootCloseBtn === 'function' ? W._ootCloseBtn('sw-close') : '<button type="button" class="oot-x oot-close sw-close" aria-label="Close">×</button>';
    ov.innerHTML = '<div class="onb-card oot-sheet-card">' +
      // The title bar is pinned by js/oot-close.js (.oot-sheet-card > div:first-child, top: minus the card's padding). Not
      // .oot-sheet-head: its top:0 would push this bar down by the card's padding over the first line.
      '<div class="sw-head" style="display:flex;align-items:center;gap:8px"><div class="onb-brand" style="flex:1;margin:0">Switch account (staging)</div>' + close + '</div>' +
      '<div class="sw-me" style="margin:0 0 12px"><div>Signed in as <b class="sw-me-name">' + esc(m.name || m.email) + '</b>' + (m.role ? ' · <span class="sw-me-role">' + esc(m.role) + '</span>' : '') + '</div>' +
        '<div class="onb-muted sw-me-email" style="overflow-wrap:anywhere">' + esc(m.email) + '</div></div>' +
      '<div class="onb-label" style="margin:0 0 8px">Accounts used on this phone</div>' +
      '<div class="sw-list">' + (rows || '<div class="onb-muted">None yet.</div>') + '</div>' +
      '<div class="onb-muted" style="margin:4px 0 12px">Tap one to sign out and sign in as them. Your phone\'s password manager fills the password; this app never keeps it.</div>' +
      '<button type="button" class="onb-primary sw-signout">Sign out and switch</button></div>';
    var q = function (s) { return ov.querySelector(s); };
    q('.sw-close').onclick = function () { ov.remove(); };
    ov.onclick = function (e) { if (e.target === ov) ov.remove(); };
    q('.sw-signout').onclick = function () { ov.remove(); switchTo(''); };
    Array.prototype.forEach.call(ov.querySelectorAll('.sw-row'), function (r) {
      var email = r.getAttribute('data-email');
      var b = r.querySelector('.sw-acct'); if (b && !b.disabled) b.onclick = function () { ov.remove(); switchTo(email); };
      var x = r.querySelector('.sw-forget'); if (x) x.onclick = function () { forget(email); r.remove(); };
    });
  }

  W.OOT_SWITCH = { on: on, offered: offered, list: list, remember: remember, forget: forget, signedIn: signedIn, open: open, switchTo: switchTo, resume: resume, KEY: KEY, PENDING: PENDING };
})();
