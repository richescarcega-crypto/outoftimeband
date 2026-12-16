/**
 * "Add <app name> to your Home Screen" on iPhone and iPad (request 256, Dec 15, the bandleader: "the How To for iphone users
 * should be up front when the app is new on their phone … maybe have the notice deploy only on iphones … so it won't
 * deploy on android").
 *
 * Why: on iPhone and iPad, a web app can only show phone alerts once it has been added to the Home Screen (Apple's rule,
 * iOS 16.4 and later). It also opens full screen, like an app. Android needs no such step, so Android never sees this.
 *
 * Who sees it: someone in a band (band mode) on an iPhone, iPad or iPod, in a browser tab (not already opened from the
 * Home Screen), once Home is on screen and nothing else is open over it. It pops up from the bottom with three steps.
 *   - "Not now" hides it for 3 days on this phone.
 *   - "I've added it" hides it for good on this phone (and it never shows when the app is opened from the Home Screen).
 *   - Inside another app's browser (Facebook, Instagram, Messenger…) the steps say to open the page in Safari first,
 *     because those browsers can't add to the Home Screen.
 * iPads that report themselves as a Mac are recognised by their touch screen.
 */
(function () {
  if (window._ootIosInstall) return;
  var LATER = 'oot_ios_install_later';   // ms timestamp: don't show before this
  var DONE = 'oot_ios_install_done';
  var DAYS3 = 3 * 24 * 3600 * 1000;
  var APP = (window.OOT_BRAND && window.OOT_BRAND.name) || 'the app';   // the product name, one place (PRODUCT-NAME)
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  /** iPhone, iPad or iPod (including an iPad that says it's a Mac). */
  function isApple(nav) {
    nav = nav || navigator;
    var ua = String(nav.userAgent || '');
    if (/iphone|ipad|ipod/i.test(ua)) return true;
    return /Macintosh/.test(ua) && Number(nav.maxTouchPoints || 0) > 1;
  }
  /** Which browser the page is in, for the wording of step 1. */
  function browser(nav) {
    var ua = String((nav || navigator).userAgent || '');
    if (/FBAN|FBAV|FB_IAB|Instagram|Messenger|Line\/|Snapchat|TikTok|musical_ly|LinkedInApp|Twitter/i.test(ua)) return 'inapp';
    if (/CriOS/i.test(ua)) return 'chrome';
    if (/FxiOS/i.test(ua)) return 'firefox';
    if (/EdgiOS/i.test(ua)) return 'edge';
    return 'safari';
  }
  function standalone() {
    try {
      if (window.navigator.standalone) return true;
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
    } catch (e) {}
    return false;
  }
  function visible(el) { return !!(el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden'); }
  /** Something else is open over Home: a sheet, sign-in or joining, a Show me guide, a video, a menu. */
  function busy() {
    var sel = '.oot-sheet-ov, #oot-onboard, #oot-help, #oot-help-ov, .gd-card, #oot-guide, .oot-video-ov, [role="dialog"], [role="menu"]';
    if (Array.prototype.some.call(document.querySelectorAll(sel), function (el) { return el.id !== 'oot-ios-install' && visible(el); })) return true;
    // A message on screen (e.g. "Welcome to …"): wait until it has gone, so the two never overlap.
    return ['app-toast', 'app-banner'].some(function (id) {
      var t = document.getElementById(id); if (!visible(t)) return false;
      var cs = getComputedStyle(t); return cs.display !== 'none' && Number(cs.opacity) > 0.05;
    });
  }
  /** Should the notice show now? (env lets tests check the rule without a phone.) */
  function due(env) {
    env = env || {};
    var now = env.now || Date.now();
    if (!(env.apple != null ? env.apple : isApple())) return false;
    if (env.standalone != null ? env.standalone : standalone()) return false;
    if (typeof window._ootIsBandMode !== 'function' || !window._ootIsBandMode()) return false;
    if (get(DONE) === '1') return false;
    if (Number(get(LATER) || 0) > now) return false;
    return true;
  }
  var SHARE = '<svg class="ii-share" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>';
  function steps(b, ipad) {
    if (b === 'inapp') {
      return '<li>This page is open inside another app, which can\'t add it to your Home Screen. Tap <b>⋯</b> and choose <b>Open in Safari</b> (or Open in browser).</li>' +
        '<li>In Safari, tap <b>Share</b> ' + SHARE + ', then <b>Add to Home Screen</b>, then <b>Add</b>.</li>';
    }
    var where = b === 'safari' ? (ipad ? 'at the top right' : 'at the bottom of the screen') : 'next to the address bar';
    return '<li>Tap <b>Share</b> ' + SHARE + ' ' + where + '.</li>' +
      '<li>Scroll down and tap <b>Add to Home Screen</b>.</li>' +
      '<li>Tap <b>Add</b>. Then open ' + APP + ' from your Home Screen.</li>';
  }
  function close(el) { if (el) el.remove(); }
  /** asked: opened by "Show me how" (the alerts offer, My notifications), so it stays until closed even after
   *  "I've added it" on an earlier day. */
  function show(asked) {
    if (document.getElementById('oot-ios-install')) return;
    var ipad = /ipad/i.test(navigator.userAgent || '') || /Macintosh/.test(navigator.userAgent || '');
    var el = document.createElement('div');
    el.id = 'oot-ios-install';
    if (asked) el.setAttribute('data-asked', '1');
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'false'); el.setAttribute('aria-labelledby', 'ii-title');
    el.innerHTML = '<div class="ii-card">' +
      '<div class="ii-head"><span class="ii-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/></svg></span><div><div id="ii-title" class="ii-title">Add ' + APP + ' to your Home Screen</div>' +
      '<div class="ii-why">On ' + (ipad ? 'iPad' : 'iPhone') + ', ' + APP + ' needs to be on your Home Screen to send you phone alerts. It also opens full screen, like an app.</div></div></div>' +
      '<ol class="ii-steps">' + steps(browser(), ipad) + '</ol>' +
      '<div class="ii-btns"><button type="button" class="ii-later">Not now</button><button type="button" class="ii-done">I\'ve added it</button></div></div>';
    document.body.appendChild(el);
    el.querySelector('.ii-later').onclick = function () {
      set(LATER, String(Date.now() + DAYS3)); close(el);
      try { if (typeof window.toast === 'function') window.toast('We\'ll remind you in a few days.'); } catch (x) {}
    };
    el.querySelector('.ii-done').onclick = function () { set(DONE, '1'); close(el); };
  }
  var homeSince = 0;
  function tick() {
    var el = document.getElementById('oot-ios-install');
    if (el && el.getAttribute('data-asked')) return;
    if (!due()) { close(el); homeSince = 0; return; }
    if (el) return;
    var home = document.getElementById('home-social-row');
    if (!visible(home) || busy()) { homeSince = 0; return; }
    if (!homeSince) { homeSince = Date.now(); return; }
    if (Date.now() - homeSince >= 2500) show();   // Home has settled for a moment: not on top of loading or a tap
  }
  var css = document.createElement('style');
  css.textContent =
    '#oot-ios-install{position:fixed;left:0;right:0;bottom:0;z-index:9000;padding:0 10px calc(10px + env(safe-area-inset-bottom,0px));pointer-events:none;}' +
    '#oot-ios-install .ii-card{pointer-events:auto;max-width:520px;margin:0 auto;background:#0d1f3c;color:#e8f0ff;border:2px solid #f5c518;border-radius:18px;padding:14px 14px 12px;box-shadow:0 -6px 30px rgba(0,0,0,.55);font:15px/1.4 "Exo 2",sans-serif;animation:iiUp .25s ease-out;}' +
    '@keyframes iiUp{from{transform:translateY(30px);opacity:0}to{transform:none;opacity:1}}' +
    '#oot-ios-install .ii-head{display:flex;gap:12px;align-items:flex-start;}' +
    '#oot-ios-install .ii-icon{flex:0 0 44px;height:44px;border-radius:11px;background:#f5c518;color:#0a1628;display:flex;align-items:center;justify-content:center;}' +
    '#oot-ios-install .ii-title{font:800 17px/1.25 "Exo 2",sans-serif;color:#fff;}' +
    '#oot-ios-install .ii-why{font-size:14px;color:#c9d6ea;margin-top:3px;}' +
    '#oot-ios-install .ii-steps{margin:10px 0 4px;padding-left:22px;font-size:15px;}' +
    '#oot-ios-install .ii-steps li{margin:5px 0;}' +
    '#oot-ios-install .ii-share{vertical-align:-3px;color:#4a9eff;}' +
    '#oot-ios-install .ii-btns{display:flex;gap:8px;margin-top:10px;}' +
    '#oot-ios-install .ii-btns button{flex:1;min-height:46px;border-radius:12px;font:700 15px "Exo 2",sans-serif;cursor:pointer;}' +
    '#oot-ios-install .ii-later{background:transparent;color:#e8f0ff;border:1px solid rgba(138,168,214,.6);}' +
    '#oot-ios-install .ii-done{background:#f5c518;color:#0a1628;border:0;}' +
    'body.light #oot-ios-install .ii-card{background:#fff;color:#1a2a4a;border-color:#c99a00;box-shadow:0 -6px 30px rgba(0,0,0,.2);}' +
    'body.light #oot-ios-install .ii-title{color:#0b2a5c;}' +
    'body.light #oot-ios-install .ii-why{color:#4a5a75;}' +
    'body.light #oot-ios-install .ii-later{color:#1a2a4a;border-color:#9fb2d4;}' +
    'body.light #oot-ios-install .ii-share{color:#1a56b0;}';
  document.head.appendChild(css);
  setInterval(function () { try { tick(); } catch (e) {} }, 1000);
  window._ootIosInstall = { due: due, isApple: isApple, browser: browser, show: show };
})();
