/**
 * DEVICES-TOLD (the bandleader, Dec 31: "someone using the app first, on the phone, but wants to open on their tablet ...
 * gotta make that easy", "or vice versa"): Home ⋮ → Use the app on another device. The page has a code for the other
 * device's camera, then says how this person signs in there, in their own case.
 *
 * The code is drawn here, on this device (js/vendor/qrcode-generator.js), so it works with no signal. It holds the app's
 * public web address and the mark ?signin=, nothing about the person, the band or an invitation. The mark ends in five
 * characters: two drawn at random each time, and three worked out from those and the account (tag()). They don't
 * show whose code it is: about one account in 32,768 gives the same three, and two codes from one person don't match.
 * Someone who already has an account's own id could check whether a code may be that account's, and no more. A device that is already signed in works out its own
 * three, so it can tell "the same person" (say nothing) from "someone else" (ask(): say who, and offer to switch).
 *
 * What ?signin does on the other device (js/oot-app.js _ootOnbWelcome calls land()): it opens Sign in, not Create an
 * account, so nobody makes a second account by mistake. On an iPhone or iPad in a browser tab it first shows how to put the
 * app on the Home Screen: Apple keeps a Home Screen app's sign-in apart from the browser's, so signing in first would mean
 * signing in twice. Opened from its icon, a signed-out app also starts on Sign in. Android keeps one sign-in for both.
 */
(function () {
  if (window.OOT_DEVICES) return;
  var W = window, NAME = W.OOT_BRAND.name, MARK = 'signin';
  /** One line for sign-up, the Welcome page and the invitation message. */
  var LINE = 'Use ' + NAME + ' on your phone and tablet with one login.';
  var fromOther = false, landed = false, stepsFirst = false, looked = false;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function onTablet() { try { return Math.min(screen.width, screen.height) >= 600; } catch (e) { return false; } }
  /** The other device, as the page calls it. */
  function other() { return onTablet() ? 'phone' : 'tablet'; }
  function home(href) { return String(href || W.location.href).split(/[?#]/)[0].replace(/index\.html$/, ''); }
  /** Three characters from two random ones and the account: one account in 32,768 shares them, so they don't show whose code it is. */
  function tag(salt, uid) {
    var h = 2166136261, s = salt + ':' + uid;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13;
    return ((h >>> 0) % 32768 + 32768).toString(32).slice(1);
  }
  function link(href, uid) {
    if (!uid) return home(href) + '?' + MARK;
    var salt = (Math.floor(Math.random() * 1024) + 1024).toString(32).slice(1);
    return home(href) + '?' + MARK + '=' + salt + tag(salt, uid);
  }
  function standalone() { try { return !!navigator.standalone || W.matchMedia('(display-mode: standalone)').matches; } catch (e) { return false; } }
  function ios() { return W._ootIosInstall; }

  /** The code as a picture: black on white with its quiet edge, in dark and light alike. '' until the drawing part has loaded. */
  function code(text) {
    if (typeof W.qrcode !== 'function') return '';
    var q = W.qrcode(0, 'M'); q.addData(text); q.make();
    var n = q.getModuleCount(), d = '';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) d += 'M' + (c + 4) + ' ' + (r + 4) + 'h1v1h-1z';
    return '<svg viewBox="0 0 ' + (n + 8) + ' ' + (n + 8) + '" role="img" aria-label="Code to scan: opens ' + esc(NAME) + '" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h' + (n + 8) + 'v' + (n + 8) + 'H0z"/><path fill="#000" d="' + d + '"/></svg>';
  }
  /** How this person signs in: { google, password, email }. */
  function how(u) {
    var p = (u && u.providerData || []).map(function (x) { return x && x.providerId; });
    return { google: p.indexOf('google.com') >= 0, password: p.indexOf('password') >= 0, email: (u && u.email) || '' };
  }
  function signInWords(h) {
    var who = '<b class="dv-who">' + esc(h.email) + '</b>';
    if (h.google) return 'Tap <b>Continue with Google</b> and choose ' + who + '.';
    return 'Enter ' + who + ' and your password, then tap <b>Sign in</b>.';
  }
  function offered() { return !!(W.OOT_ACCOUNTS === true && W.OOT_ONB && W.OOT_ONB.user); }
  function toast(t, o) { try { W.toast(t, o); } catch (e) {} }

  function open() {
    if (!offered()) return;
    var old = document.getElementById('oot-devices'); if (old) old.remove();
    var u = W.OOT_ONB.user, h = how(u), o = other(), apple = o === 'tablet' ? 'iPad' : 'iPhone', url = link('', u.uid);
    var bands = W.OOT_ONB.bands || [], band = typeof W._ootBandName === 'function' ? W._ootBandName() : '';
    var step = function (n, words, more) { return '<li><i aria-hidden="true">' + n + '</i><div><p>' + words + '</p>' + (more || '') + '</div></li>'; };
    var ov = document.createElement('div'); ov.id = 'oot-devices'; ov.className = 'oot-sheet-ov';
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Use ' + NAME + ' on another device');
    ov.innerHTML = '<div class="onb-card oot-sheet-card">' +
      '<div style="display:flex;align-items:center;gap:8px"><div class="onb-brand" style="flex:1;margin:0">Use ' + esc(NAME) + ' on another device</div>' + W._ootCloseBtn('dv-close') + '</div>' +
      '<div class="dv-body"><div class="dv-code" role="status"><span>Drawing the code…</span></div><ol class="dv-steps">' +
        step(1, 'Point your ' + o + '’s camera at this code.') +
        step(2, 'Tap the link that comes up.', '<small>On an ' + apple + ', it first shows you how to put ' + esc(NAME) + ' on the Home Screen. Then you sign in there, once.</small>') +
        step(3, 'Sign in the same way. ' + signInWords(h), !h.google && h.password ? '<button type="button" class="onb-link dv-forgot">Forgot it? Email me a reset link</button><small class="dv-sent" role="status" hidden></small>' : '') +
        (bands.length > 1 && band ? step(4, 'Tap <b>' + esc(band) + '</b>.', '<small>You’re in ' + bands.length + ' bands, so it asks which one to open.</small>') : '') +
      '</ol></div>' +
      '<div class="dv-alt"><div class="dv-h">Can’t scan? Send yourself the link</div><input class="onb-input dv-link" readonly aria-label="The link" value="' + esc(url) + '">' +
        '<div class="dv-btns"><button type="button" class="onb-secondary dv-copy">Copy link</button>' + (navigator.share ? '<button type="button" class="onb-secondary dv-share">Share…</button>' : '') + '</div></div></div>';
    document.body.appendChild(ov);
    var q = function (s) { return ov.querySelector(s); }, close = function () { ov.remove(); };
    q('.dv-close').onclick = close; ov.onclick = function (e) { if (e.target === ov) close(); };
    var draw = function () { var c = code(url); if (c) q('.dv-code').innerHTML = c; return !!c; };
    if (!draw() && W._ootLater) W._ootLater().then(draw);
    var copied = function () { var b = q('.dv-copy'); b.textContent = '✓ Copied'; setTimeout(function () { b.textContent = 'Copy link'; }, 3000); };
    var byHand = function () { var i = q('.dv-link'); i.focus(); i.select(); var ok = false; try { ok = document.execCommand('copy'); } catch (e) {} if (ok) copied(); else toast('Press and hold the link to copy it.', { tone: 'info' }); };
    q('.dv-copy').onclick = function () { try { navigator.clipboard.writeText(url).then(copied, byHand); } catch (e) { byHand(); } };
    if (q('.dv-share')) q('.dv-share').onclick = function () { W._ootShareSheetOpen(); navigator.share({ title: NAME, url: url }).then(W._ootShareSheetClosed, W._ootShareSheetClosed); };
    if (q('.dv-forgot')) q('.dv-forgot').onclick = function () {
      var b = q('.dv-forgot'), s = q('.dv-sent'); b.disabled = true;
      W.firebase.auth().sendPasswordResetEmail(h.email, { url: home() }).then(function () {
        b.hidden = true; s.hidden = false; s.textContent = 'We emailed you a link to choose a new password. Then sign in with it on both devices.';
      }, function (err) { b.disabled = false; s.hidden = false; s.textContent = W._ootOnbAuthErrText(err); });
    };
  }

  /** This opening came from another device's code or link. */
  function mark() { try { return new URL(W.location.href).searchParams.get(MARK); } catch (e) { return null; } }
  function marked() { return mark() !== null; }
  /**
   * The app has just started from a code or link, and someone is signed in here already. The same account goes straight on.
   * Anyone else is told who is signed in, with a way to switch; the band opened with no word before. A link without the
   * five characters can't say whose it is, so it asks too. True when it asked; next() carries on.
   */
  function ask(u, next) {
    var first = !looked, m = mark(); looked = true;
    if (!first || !u || m === null) return false;
    var told = /^[0-9a-v]{5}$/.test(m);
    if (told && tag(m.slice(0, 2), u.uid) === m.slice(2)) return false;
    var who = u.displayName || u.email || 'Someone';
    var card = W._ootOnbScreen('signed-in-as', who + ' is signed in here',
      '<p class="onb-muted onb-newaddr">This device uses <b>' + esc(u.email || who) + '</b>.' + (told ? ' The code or link you opened is from a different account.' : '') + '</p>' +
      '<button class="onb-primary dv-switch" type="button">Switch accounts</button>' +
      '<button class="onb-secondary dv-stay" type="button">Keep using this account</button>' +
      '<p class="onb-muted onb-newaddr">Switching signs ' + esc(who) + ' out on this device. Then sign in the same way as on your other device.</p>');
    card.querySelector('.dv-switch').onclick = function () {
      var b = this; b.disabled = true; b.textContent = 'One moment…';
      unsent(u).then(function (what) {
        if (!what) return W._ootAccountSignOut();
        var box = document.getElementById('app-confirm'), was = box ? box.style.zIndex : ''; if (box) box.style.zIndex = '20001';   // over this screen, which is over everything else
        var asked = W.appConfirm({ title: 'Erase what isn’t sent?', message: who + ' has ' + what + ' on this device. Switching accounts erases that. To keep it, tap Stay, then Keep using this account, and send it first.', okLabel: 'Erase and switch', cancelLabel: 'Stay' });
        // A double tap on Switch accounts: its second tap can land where Erase opens, so Erase takes no tap for half a second.
        var erase = document.getElementById('app-confirm-ok');
        var hold = 0; if (erase) { erase.disabled = true; requestAnimationFrame(function () { hold = hold || setTimeout(function () { erase.disabled = false; }, 500); }); }   // counted from when it is on screen
        return asked.then(function (ok) { clearTimeout(hold); hold = -1; if (erase) erase.disabled = false; if (box) box.style.zIndex = was; if (ok) return W._ootAccountSignOut(); b.disabled = false; b.textContent = 'Switch accounts'; });
      });
    };
    card.querySelector('.dv-stay').onclick = function () { next(); };
    return true;
  }
  /** What signing this account out would erase here, in words; '' when nothing. Changes still not at the server after 3 seconds count. */
  function unsent(u) {
    var n = 0, d = null;
    try { n = W.OOT_DRAFTS.count(W.localStorage, u.uid); } catch (e) {}
    try { d = typeof db !== 'undefined' && db && db.waitForPendingWrites ? db : null; } catch (e) {}
    var wait = !d ? Promise.resolve(false) : Promise.race([d.waitForPendingWrites().then(function () { return false; }, function () { return true; }), new Promise(function (r) { setTimeout(function () { r(true); }, 3000); })]);
    return wait.then(function (late) { return [n ? (n === 1 ? 'an unsent message' : n + ' unsent messages') : '', late ? 'changes still waiting to be sent' : ''].filter(Boolean).join(' and '); });
  }
  /** Signed out, on the first screen: true when it opened Sign in (or the Home Screen steps) in place of Create an account. */
  function land() {
    if (stepsFirst) { homeScreenFirst(); return true; }   // Back from "Sign in here instead"
    if (landed || (!marked() && (!standalone() || (typeof W._ootOnbR968Name === 'function' && W._ootOnbR968Name())))) return false;   // the original app's musicians keep their own welcome
    landed = true; fromOther = true;
    if (marked() && !standalone() && ios() && ios().isApple()) { stepsFirst = true; homeScreenFirst(); } else W._ootOnbAuth('signin');
    return true;
  }
  /** Sign in, opened from the app's icon: where an invited person goes first. An iPhone or iPad opens the link in the
   *  browser, which keeps its own sign-in, so they join there and then sign in here. */
  function inviteTip() {
    if (!fromOther || !standalone()) return '';
    return W._ootOnbHelp('Joining a band someone else set up?', ios() && ios().isApple()
      ? 'Open the invitation link your bandleader sent you. It opens in your browser. Join the band there, then come back and sign in here the same way.'
      : 'Open the invitation link your bandleader sent you. It brings you straight to their band after you sign in.');
  }
  /** In a band: the mark has done its job. Until then it stays, so signing out of the wrong account leads back to Sign in. */
  function arrived() {
    fromOther = false;
    try { if (marked()) { var u = new URL(W.location.href); u.searchParams.delete(MARK); W.history.replaceState(W.history.state, '', u.toString()); } } catch (e) {}
  }
  function homeScreenFirst() {
    var pad = ios().isPad(), card = W._ootOnbScreen('home-screen-first', 'Put ' + NAME + ' on your ' + (pad ? 'iPad' : 'iPhone') + ' first',
      '<p class="onb-muted">' + (pad ? 'An iPad' : 'An iPhone') + ' keeps the Home Screen app’s sign-in apart from the browser’s. Put it there first, and you sign in once.</p><ol class="dv-ios">' + ios().steps() + '<li><b>Sign in</b> there, the same way as on your other device.</li></ol>' +
      '<button class="onb-link dv-here" type="button">Sign in here instead, in the browser</button>');
    card.querySelector('.dv-here').onclick = function () { W._ootOnbAuth('signin'); };
  }

  var css = document.createElement('style');
  css.textContent = [
    '#oot-devices .dv-code{width:min(248px,68vw);aspect-ratio:1;margin:12px auto 4px;border-radius:14px;overflow:hidden;background:#fff;color:#0b1a36;display:flex;align-items:center;justify-content:center;font:600 15px/1.3 "Exo 2",sans-serif;box-shadow:0 0 0 1px rgba(20,50,110,.25);}#oot-devices .dv-code svg{display:block;width:100%;height:100%;}',
    '#oot-devices .dv-steps{list-style:none;margin:14px 0 0;padding:0;}#oot-devices .dv-steps li{display:flex;gap:12px;align-items:flex-start;margin:0 0 14px;}#oot-devices .dv-steps li>div{flex:1;min-width:0;}',
    '#oot-devices .dv-steps i{flex:0 0 30px;height:30px;border-radius:50%;background:#f5c518;color:#0b1a36;font:400 16px/30px "Russo One",sans-serif;text-align:center;}',
    '#oot-devices .dv-steps p{margin:3px 0 0;font:600 17px/1.4 "Exo 2",sans-serif;color:var(--sh-value);overflow-wrap:anywhere;}#oot-devices .dv-steps b{font-weight:800;}',
    '#oot-devices .dv-steps small{display:block;margin-top:4px;font:500 15px/1.4 "Exo 2",sans-serif;color:var(--sh-muted);}#oot-devices small[hidden]{display:none;}',
    '#oot-devices .dv-forgot{min-height:44px;padding:0;margin:0;text-align:left;font-size:15.5px;width:auto;}#oot-devices .dv-forgot[hidden]{display:none;}',
    '#oot-devices .dv-alt{border-top:1px solid var(--sh-line);padding-top:14px;}#oot-devices .dv-h{font:700 16px/1.3 "Exo 2",sans-serif;color:var(--sh-value);margin-bottom:8px;}#oot-devices .dv-link{font-size:15px;text-overflow:ellipsis;}#oot-devices .dv-btns{display:flex;gap:10px;}#oot-devices .dv-btns button{flex:1;}',
    '#oot-onboard .dv-ios{margin:12px 0 6px;padding-left:24px;font:500 17px/1.45 "Exo 2",sans-serif;text-align:left;}#oot-onboard .dv-ios li{margin:0 0 10px;}#oot-onboard .dv-ios .ii-share{vertical-align:-3px;}',
    // A long address or name wraps on the card (the who-is-signed-in, no-band and new-address screens, and their Sign out).
    '#oot-onboard :is(.onb-newaddr,.onb-signout),#oot-onboard[data-onb="signed-in-as"] .onb-title{max-width:100%;overflow-wrap:anywhere;}#oot-onboard .onb-signout{text-align:left;}',
    '.dv-line{margin:0;text-align:center;font:600 15px/1.4 "Exo 2",sans-serif;text-wrap:balance;}#oot-onboard .dv-line{margin:12px 0 0;font-size:14.5px;}',
    // A tablet: the code big enough to scan from arm's length, upright and sideways. Any screen on its side: code left, steps right.
    '@media (min-width:600px) and (min-height:600px){#oot-devices .oot-sheet-card{max-width:620px;}#oot-devices .dv-code{width:min(400px,46vh);}}',
    '@media (orientation:landscape) and (min-width:640px){#oot-devices .oot-sheet-card{max-width:min(900px,96vw);}#oot-devices .dv-body{display:flex;gap:26px;align-items:flex-start;}#oot-devices .dv-code{flex:0 0 auto;width:min(400px,40vw,calc(88vh - 128px));margin:12px 0 8px;}#oot-devices .dv-steps{flex:1;min-width:0;}}'
  ].join('');
  document.head.appendChild(css);
  W.OOT_DEVICES = { LINE: LINE, MARK: MARK, link: link, code: code, how: how, other: other, onTablet: onTablet, open: open, offered: offered, ask: ask, tag: tag, inviteTip: inviteTip, land: land, arrived: arrived, came: function () { return fromOther; } };
})();
