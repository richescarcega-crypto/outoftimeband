/**
 * The Welcome page (WELCOME-PAGE, the bandleader, Dec 31: "the welcom page... i like"; first asked for Dec 12: "a one-time
 * banner or splash screen on the homepage the next time somebody opens the app after they join"). A full page: a gold band
 * with the whole logo and "Welcome to / [band] / on [the app]", then the app's special features, best first
 * (js/oot-features.js, the same list Help shows under the overview), then the gold button and Not now, always on screen.
 *
 * When: the first time Home is on screen in band mode on this phone, once nothing else is open (the beta terms, profile
 * set-up, a sheet, a dialog). It waits for Home to be settled for two checks in a row so it never flashes during sign-in.
 *   A feature opens in place, one at a time; its See how plays its film over the page, and closing the film comes back here.
 *   The gold button      Your first steps, in Help, open. Once the overview is short (SHORT_S), it is Watch the overview with
 *                        the film's own length: the nine-minute one isn't offered here (the bandleader, request 588).
 *   Not now              a small card: how many more times it opens, and who wants them to look. The phone's Back means Not now.
 *   Done                 what Not now becomes once a feature has been opened.
 *
 * SHOW-3-TIMES (Dec 26, the bandleader: "show it for the next three times they open it and when they try to close it you
 * can say it's going to open two more times because Rich really wants you to look at it and if they click through it you
 * don't have to show it again"): up to 3 app opens (a fresh start, or back after 30 minutes or more away), once per
 * open. Opening any feature, or the gold button, ends it for good. After the third Not now it says where this lives.
 * Everyone gets the same page, subs too (request 596): a feature's words say who does the job. Only the words and the gold
 * button may fit the person.
 *
 * Kept on the phone, not the account (saving it to the account would need a database-rules change): someone with two
 * phones sees it on each. Anyone who finished the old card (version 2) doesn't see it again for the new look.
 * The beta administrator can open it any time: Home ⋮ → Admin → Preview tutorials welcome (nothing is saved).
 */
(function () {
  if (window._ootWelcomeTut) return;
  var KEY = 'oot_tut_welcome';
  // Raise VERSION only to show the page again to everyone, those who finished it included.
  var VERSION = 2;
  var TIMES = 3;                          // how many app opens it shows on before it stops by itself
  var SHOWS = 'oot_tut_welcome_shows';    // "<version>:<count>" — how many opens it has shown on for this version
  var AWAY_MS = 30 * 60 * 1000;           // back after this long away counts as opening the app again
  var shownThisOpen = false, hiddenAt = 0;
  function shows() { var m = String(get(SHOWS) || '').split(':'); return Number(m[0]) === VERSION ? (Number(m[1]) || 0) : 0; }
  function countShow() { set(SHOWS, VERSION + ':' + (shows() + 1)); }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (hiddenAt && Date.now() - hiddenAt >= AWAY_MS && !document.getElementById('oot-tutwelcome')) shownThisOpen = false;   // left open: it is still the same one
    hiddenAt = 0;
  });
  /** The bandleader's first name (the band's owner on the roster), or '' if it isn't known or it's me. */
  function leaderFirst() {
    try {
      var list = (typeof members !== 'undefined' && members) || [];
      var me = typeof ME !== 'undefined' ? String(ME) : '';
      var o = list.find(function (m) { return m && m.role === 'owner'; });
      if (!o || String(o.id) === me) return '';
      return String(o.name || '').trim().split(/\s+/)[0] || '';
    } catch (e) { return ''; }
  }
  function role() { try { return (typeof _ootMyBandRole === 'function' && _ootMyBandRole()) || ''; } catch (e) { return ''; } }
  function iAmLeader() { var r = role(); return r === 'owner' || r === 'admin'; }
  function seenVersion() { var v = Number(get(KEY)); return isFinite(v) ? v : 0; }
  // A note on screen (#app-toast, e.g. "Welcome to … Start with your logo and band photo." after starting a band) waits
  // too: the note sits over the top of the card, so the card opens once it has gone (a few seconds).
  var BLOCKERS = ['oot-onboard', 'oot-help', 'app-confirm', 'name-picker-overlay', 'home-menu-popup', 'app-toast'];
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
    if (Array.prototype.some.call(document.querySelectorAll('.oot-sheet-ov, .modal.on, .ov.on:not(.oot-docked), #oot-show, [role="dialog"]'), function (el) { return el.id !== 'oot-tutwelcome' && shown(el); })) return true;
    return false;
  }
  /** Should the card open now? */
  function due() {
    if (seenVersion() >= VERSION) return false;
    if (shownThisOpen || shows() >= TIMES) return false;
    if (window._ootTabWaiting) return false;   // a tab was just tapped and opens in a moment: not over that one
    if (typeof window._ootIsBandMode !== 'function' || !window._ootIsBandMode()) return false;
    if (!role()) return false;   // the page is worded for the role: wait until it's known
    return homeOn() && !blocked();
  }
  function bandName() { try { return typeof window._ootBandName === 'function' ? window._ootBandName() : ''; } catch (e) { return ''; } }
  function done() { set(KEY, String(VERSION)); }
  function close() { var ov = document.getElementById('oot-tutwelcome'); if (ov) ov.remove(); }
  function help(opts) { try { window._ootOpenHelp(opts); } catch (e) {} }
  /** The page (cls 'wg') or the small card after it ('wg2'), in one layer. */
  function layer(cls, label, html) {
    var ov = document.getElementById('oot-tutwelcome');
    if (!ov) {
      ov = document.createElement('div'); ov.id = 'oot-tutwelcome';
      ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.tabIndex = -1;
      document.body.appendChild(ov);
    }
    ov.className = 'oot-sheet-ov ' + cls; ov.setAttribute('aria-label', label); ov.innerHTML = html;
    try { ov.focus({ preventScroll: true }); } catch (e) {}
    return ov;
  }
  /** "9 minutes", from the overview's own length (OOT_HELP), so the button never states a length the film doesn't have. */
  function lengthLine() {
    var l = window.OOT_HELP && OOT_HELP.TUTORIALS.overview, m = /^(\d+):(\d\d)$/.exec((l && l.len) || ''); if (!m) return '';
    var min = Number(m[1]), sec = Number(m[2]);
    if (min >= 5) { min += sec >= 30 ? 1 : 0; sec = 0; }
    return min ? min + (sec ? ' min ' + sec + ' sec' : min === 1 ? ' minute' : ' minutes') : sec + ' seconds';
  }
  var SHORT_S = 180;   // a film a newcomer will sit through: up to 3 minutes
  /** The gold button is the overview only when the film the app has is a short one. */
  function film() { var l = window.OOT_HELP && OOT_HELP.TUTORIALS.overview, m = /^(\d+):(\d\d)$/.exec((l && l.len) || ''); return !!(l && l.file && m && Number(m[1]) * 60 + Number(m[2]) <= SHORT_S); }
  function logo(big) { return '<img class="wg-logo" src="brand/GigLine-stacked-gold' + (big ? '.png' : '-480.webp') + '" alt="' + esc(OOT_BRAND.name) + '">'; }
  /** The name beside the logo needs more height than the logo has: the gold band makes room (.tall), until the window changes size. */
  function fitName(ov) {
    var gold = ov.querySelector('.wg-gold'), hi = ov.querySelector('.wg-hi'), logo = ov.querySelector('.wg-logo'), w = 0;
    var fit = function () {
      if (!ov.isConnected) return;
      if (w !== window.innerWidth) { w = window.innerWidth; ov.classList.remove('tall'); }
      if (!ov.classList.contains('tall') && getComputedStyle(gold).flexDirection === 'row' && hi.offsetHeight > logo.offsetHeight - 20) ov.classList.add('tall');
    };
    fit(); if (window.ResizeObserver) new ResizeObserver(fit).observe(hi);
  }
  /** opts.preview: nothing saved. opts.back: the same open again, from the small card (not counted twice). */
  function open(opts) {
    opts = opts || {};
    var preview = !!opts.preview, F = window.OOT_FEATURES, r = role() || 'member', bn = bandName(), name = esc(OOT_BRAND.name);
    if (!preview && !opts.back) { shownThisOpen = true; countShow(); }
    var ov = layer('wg', 'Welcome',
      '<div class="wg-gold">' + logo(window.innerWidth >= 700) + '<div class="wg-hi"><small>Welcome to</small>' +
        '<h1 class="' + (bn.length > 34 ? 'long' : bn.length > 22 ? 'mid' : '') + '">' + (bn ? esc(bn) : name) + '</h1>' + (bn ? '<small>on ' + name + '</small>' : '') + '</div></div>' +
      '<div class="wg-main"><div class="wg-lab"><h2>' + esc(F.TITLE) + '</h2><span>Tap to read more</span></div>' + F.html(r, 'wg') + (window.OOT_DEVICES ? '<p class="dv-line">' + esc(OOT_DEVICES.LINE) + '</p>' : '') + '</div>' +
      '<div class="wg-foot"><button type="button" class="wg-go tw-go">' + (film() ? '<b>▶ Watch the overview</b><small>' + esc(lengthLine()) + '</small>' : '<b>Your first steps</b><small>Get set up, one step at a time</small>') + '</button>' +
        '<button type="button" class="wg-no tw-later wg-close">Not now</button></div>');   // …-close: what the phone's Back taps (_ootBackOne)
    fitName(ov);
    var main = ov.querySelector('.wg-main'), no = ov.querySelector('.tw-later'), opened = false;
    var edge = function () { main.classList.toggle('more', main.scrollHeight - main.scrollTop - main.clientHeight > 3); };
    main.addEventListener('scroll', edge, { passive: true });
    F.wire(ov, {
      scroller: function () { return { el: main, head: 0 }; }, changed: edge,
      onOpen: function () { opened = true; no.textContent = 'Done'; if (!preview) done(); },
      play: function (id) { help({ play: id }); }   // over the page: closing the film comes back to the open feature
    });
    if (window.ResizeObserver) new ResizeObserver(edge).observe(main);
    setTimeout(edge, 0);
    ov.querySelector('.tw-go').onclick = function () { if (!preview) done(); close(); help(film() ? { play: 'overview' } : { groups: ['start'] }); };
    no.onclick = function () {
      if (opened) return close();
      var left = preview ? TIMES - 1 : TIMES - shows();
      if (left > 0) return again(left, preview);
      if (!preview) done();
      last();
    };
  }
  function small(label, title, words, yes, more, then) {
    var ov = layer('wg2', label, '<div class="c"><div class="g">' + logo(false) + '</div><div class="b"><h1>' + title + '</h1><p>' + words + '</p>' +
      '<button type="button" class="p tw-ok wg-close">' + yes + '</button><button type="button" class="s tw-more">' + more + '</button></div></div>');
    ov.querySelector('.tw-ok').onclick = close;
    ov.querySelector('.tw-more').onclick = then;
  }
  /** Not now, with more opens to go: how many, and who wants them to look. */
  function again(left, preview) {
    var who = leaderFirst();
    small('Not now', who ? esc(who) + ' really wants you to see these' : iAmLeader() ? 'Worth a few minutes' : 'Your bandleader really wants you to see these',
      'This page opens ' + (left === 1 ? 'one more time' : left === 2 ? 'two more times' : left + ' more times') + '. Open any feature' + (film() ? ', or watch the overview,' : '') + ' and it won’t come back.',
      'Got it', 'Show me the features', function () { open({ preview: preview, back: true }); });
  }
  /** After the last Not now: where it all is. */
  function last() {
    small('Where to find it', 'It’s all in Help', 'Tap <span class="wg-dots" aria-label="the menu button">⋮</span> at the top of Home, then <b>Help &amp; tutorials</b>. This list is under the overview, as <b>' + esc(OOT_FEATURES.TITLE) + '</b>.',
      'Got it', 'Show me', function () { close(); help({ groups: ['special'] }); });
  }
  function tick() {
    if (document.getElementById('oot-tutwelcome')) return;
    if (!due()) { steady = 0; return; }
    if (++steady < 2) return;
    open();
  }
  // Gold: the logo file's own edge, sampled down its height, so the logo and the band are one piece.
  var GOLD = 'linear-gradient(180deg,#f8cf1a 0%,#f8ce1f 8.3%,#f7cc1d 16.7%,#f6ca1b 25%,#f5c816 33.3%,#f5c618 41.7%,#f4c415 50%,#f3c314 58.3%,#f2c110 66.7%,#f2bf0e 75%,#f1bd0d 83.3%,#f0bb09 91.7%,#f0ba09 100%)';
  var css = document.createElement('style');
  css.id = 'oot-tutwelcome-css';
  css.textContent = [
    '#oot-tutwelcome{z-index:9995;outline:0;font-family:"Exo 2",sans-serif;--g:172px;--st:env(safe-area-inset-top,0px);--sb:env(safe-area-inset-bottom,0px);}',
    '#oot-tutwelcome *{box-sizing:border-box;}',
    '#oot-tutwelcome.wg{display:flex;flex-direction:column;align-items:stretch;justify-content:flex-start;padding:0;background:var(--sh-bg);color:var(--sh-value);}',
    '.wg-gold{flex:0 0 calc(var(--g) + var(--st));padding-top:var(--st);display:flex;align-items:center;background:' + GOLD + ' 0 50%/100% var(--g) no-repeat content-box border-box,linear-gradient(#f8cf1a 50%,#f0ba09 50%);box-shadow:0 3px 12px rgba(4,20,60,.35);position:relative;z-index:1;}',
    // A name too tall for the band (a long one, or large letters): the band grows around the logo in the logo's own two
    // edge colors, so there is no seam; on a phone the logo steps down to give the words more room.
    '.wg.tall .wg-hi{padding-top:14px;padding-bottom:14px;} @media (max-width:699px) and (orientation:portrait){#oot-tutwelcome.wg.tall{--g:112px;}.wg.tall .wg-hi{padding-left:8px;}}',
    '.wg .wg-logo{display:block;flex:0 0 var(--g);width:var(--g);height:var(--g);}',
    '.wg-hi{flex:1;min-width:0;padding:0 14px 0 2px;color:#0b1a36;}',
    '.wg-hi small{display:block;font:700 16px/1.25 "Exo 2",sans-serif;color:#0b1a36;}',
    '.wg-hi h1{margin:2px 0 3px;font:400 26px/1.12 "Russo One",sans-serif;color:#0b1a36;letter-spacing:0;text-wrap:balance;overflow-wrap:break-word;} .wg-hi h1.mid{font-size:22px;} .wg-hi h1.long{font-size:19px;line-height:1.15;}',
    '.wg-main{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:14px 12px 12px;display:flex;flex-direction:column;}',
    '.wg-main.more{-webkit-mask-image:linear-gradient(#000 calc(100% - 26px),transparent);mask-image:linear-gradient(#000 calc(100% - 26px),transparent);}',
    '.wg-lab{flex:0 0 auto;display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:3px 10px;margin:0 4px 11px;} .wg-lab h2{margin:0;font:400 18px/1.2 "Russo One",sans-serif;color:#ffd84a;} .wg-lab span{font:600 14.5px/1.2 "Exo 2",sans-serif;color:var(--sh-value);}',
    '.wg-foot{flex:0 0 auto;display:flex;gap:10px;padding:11px 12px calc(13px + var(--sb));border-top:1px solid var(--sh-line);background:var(--sh-bg);}',
    '#oot-tutwelcome button{cursor:pointer;-webkit-tap-highlight-color:transparent;}',
    '#oot-tutwelcome :is(.wg-foot,.b) button:focus-visible{outline:3px solid #fff;outline-offset:2px;} body.light #oot-tutwelcome :is(.wg-foot,.b) button:focus-visible{outline-color:#12346e;}',
    '#oot-tutwelcome .wg-go{flex:1 1 auto;min-width:0;min-height:56px;border:0;border-radius:14px;background:#f5c518;color:#0b1a36;padding:6px 8px;}',
    '.wg-go b{display:block;font:400 17px/1.2 "Russo One",sans-serif;color:#0b1a36;} .wg-go small{display:block;font:700 14px/1.25 "Exo 2",sans-serif;color:#0b1a36;margin-top:2px;}',
    '#oot-tutwelcome .wg-no{flex:0 0 100px;min-height:56px;border:1.5px solid var(--sh-secondary-line);border-radius:14px;background:transparent;color:var(--sh-secondary-ink);font:700 16.5px/1.15 "Exo 2",sans-serif;padding:4px;}',
    'body.light .wg-lab h2{color:#12346e;} body.light .wg-foot{background:#fff;}',
    '@media (max-height:850px) and (max-width:699px){#oot-tutwelcome.wg{--g:140px;}.wg .ft{gap:6px;}.wg button.ft-b{min-height:48px;}}',
    '@media (max-height:700px) and (max-width:699px){#oot-tutwelcome.wg{--g:118px;}.wg-hi h1{font-size:21px;}.wg-hi h1.mid{font-size:19px;}.wg-hi h1.long{font-size:17px;}.wg-hi small{font-size:14.5px;}.wg-main{padding-top:11px;}.wg-lab{margin-bottom:8px;}.wg-foot{padding:8px 12px calc(9px + var(--sb));}#oot-tutwelcome :is(.wg-go,.wg-no){min-height:52px;}}',
    '@media (max-width:379px){.wg-lab h2{font-size:16.5px;}.wg-lab span{font-size:14px;}#oot-tutwelcome .wg-no{flex-basis:84px;font-size:15.5px;}}',
    '@media (min-height:880px) and (max-width:699px){.wg button.ft-b{min-height:53px;}}',
    '#oot-tutwelcome .dv-line{padding:9px 4px 0;color:var(--sh-value);}@media (min-width:700px){#oot-tutwelcome .dv-line{font-size:18px;}}',
    // A phone held sideways: the band gives its height to the list.
    '@media (max-height:480px) and (orientation:landscape){#oot-tutwelcome.wg{--g:72px;}.wg-hi{display:flex;align-items:baseline;gap:7px;padding-left:10px;}.wg-hi h1,.wg-hi h1.mid,.wg-hi h1.long{margin:0;font-size:20px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}.wg-hi small{flex:none;font-size:16px;}.wg-foot{padding:6px 12px calc(7px + var(--sb));}#oot-tutwelcome :is(.wg-go,.wg-no){min-height:46px;}.wg-go b,.wg-go small{display:inline;margin:0 4px;}}',
    // A tablet held upright.
    '@media (min-width:700px) and (min-height:481px){#oot-tutwelcome.wg{--g:230px;}.wg-gold{justify-content:center;gap:14px;}.wg-hi{flex:0 1 430px;}.wg-hi small{font-size:21px;}.wg-hi h1,.wg-hi h1.mid{font-size:39px;}.wg-hi h1.long{font-size:31px;}',
    '.wg-main{padding:26px 60px 16px;}.wg-lab{margin-bottom:16px;}.wg-lab h2{font-size:24px;}.wg-lab span{font-size:18px;}.wg .ft{gap:9px;}.wg button.ft-b{min-height:66px;font-size:20px;gap:15px;padding:8px 18px 8px 14px;}.wg .ft-i{flex-basis:42px;height:42px;}.wg .ft-p{flex-basis:26px;height:26px;}',
    '.wg .ft-n{padding:0 20px 20px 71px;}.wg .ft-n p{font-size:18.5px;}.wg button.ft-see{font-size:18px;min-height:50px;}.wg-foot{padding:16px 60px calc(20px + var(--sb));gap:14px;}#oot-tutwelcome :is(.wg-go,.wg-no){min-height:66px;}.wg-go b{font-size:21px;}.wg-go small{font-size:16.5px;}#oot-tutwelcome .wg-no{flex-basis:170px;font-size:20px;}',
    '.wg .ft-side{display:grid;grid-template-columns:300px 1fr;gap:0 20px;align-items:start;}.wg .ft-pic{margin:3px 0 0;}.wg .ft-side.aft{grid-template-columns:1fr 340px;grid-template-rows:auto 1fr;}.wg .ft-side.aft .ft-pic{grid-column:2;grid-row:1/3;margin:3px 0 0;}}',
    // A tablet held sideways: the logo's gold is the left panel.
    '@media (min-width:900px) and (min-height:481px) and (orientation:landscape){#oot-tutwelcome.wg{--g:372px;display:grid;grid-template-columns:372px 1fr;grid-template-rows:minmax(0,1fr) auto;}',
    '.wg-gold{grid-row:1/3;flex-direction:column;justify-content:flex-start;gap:0;background:' + GOLD + ' 0 var(--st)/100% var(--g) no-repeat #f0ba09;box-shadow:3px 0 12px rgba(4,20,60,.3);}.wg-hi{flex:0 0 auto;width:100%;padding:40px 26px 0;text-align:center;}',
    '.wg-main{padding:calc(22px + var(--st)) 26px 14px;}.wg-foot{padding:14px 26px calc(18px + var(--sb));}.wg .ft{gap:7px;}.wg button.ft-b{min-height:59px;font-size:19px;}.wg-lab{margin-bottom:12px;}.wg-lab h2{font-size:23px;}.wg .ft-n p{font-size:17.5px;}}',
    // The small card after Not now.
    '#oot-tutwelcome.wg2{padding:16px;background:rgba(6,24,74,.62);}',
    '.wg2 .c{width:min(400px,100%);max-height:100%;overflow:auto;border-radius:20px;background:var(--sh-bg);box-shadow:0 0 0 1px var(--sh-edge),0 18px 50px rgba(2,12,40,.45);}',
    '.wg2 .g{height:120px;background:' + GOLD + ';display:flex;justify-content:center;} .wg2 .wg-logo{display:block;width:120px;height:120px;}',
    '.wg2 .b{padding:20px 18px 18px;text-align:center;} .wg2 h1{margin:0 0 9px;font:400 23px/1.2 "Russo One",sans-serif;color:var(--sh-value);text-wrap:balance;} .wg2 p{margin:0;font:500 17px/1.45 "Exo 2",sans-serif;color:var(--sh-value);text-wrap:pretty;}',
    '#oot-tutwelcome.wg2 button{display:block;width:100%;min-height:52px;margin-top:11px;border-radius:14px;font:400 17px/1.2 "Russo One",sans-serif;} #oot-tutwelcome.wg2 .p{border:0;background:#f5c518;color:#0b1a36;margin-top:18px;} #oot-tutwelcome.wg2 .s{border:1.5px solid var(--sh-secondary-line);background:transparent;color:var(--sh-secondary-ink);}',
    '.wg-dots{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:8px;border:1px solid var(--sh-secondary-line);font-weight:800;vertical-align:middle;}'
  ].join('\n');
  document.head.appendChild(css);
  OOT_FEATURES.css(document);
  setInterval(function () { try { tick(); } catch (e) {} }, 800);
  window._ootWelcomeTut = { due: due, open: open, preview: function () { open({ preview: true }); }, lengthLine: lengthLine, film: film, KEY: KEY, VERSION: VERSION, SHOWS: SHOWS, TIMES: TIMES };
})();
