/* FIRST-DOOR (FIRST-OPEN-SPEED, Dec 29): a phone opening the app for the first time sees the opening picture and the
   sign-in screen at once, while the rest of the app arrives behind them. production/door.mjs puts this at the top of the
   published page; it runs only on a phone with nothing saved, at the plain address (an invitation or alert link has its own
   first screen). It draws what the app itself is about to draw: in a browser, js/oot-app.js _ootOnbWelcome; opened from the
   Home Screen icon, Sign in (_ootOnbAuth, as js/oot-devices.js land() decides), on a phone and on a tablet (the rule in
   js/oot-tablet.js). DOOR1 and DOOR2 compare them, picture against picture. A tap is kept, and so is what was typed: both
   are passed to the real screen the moment that is up. If the app never arrives, this screen stays and says so, with
   Try again (the email typed comes back; a password is never saved). */
(function () {
  var NAME = '__OOT_NAME__', AGAIN = 'oot_door_again', back = null;   // the name: production/door.mjs writes it in from js/oot-brand.js
  try { back = sessionStorage.getItem(AGAIN); sessionStorage.removeItem(AGAIN); } catch (e) {}
  try { if (location.search || location.hash || (back === null && (localStorage.length || navigator.onLine === false))) return; } catch (e) { return; }
  var MIN = 1800, t0 = Date.now(), want = null, tapAt = 0, typedAt = 0;
  var icon = false, tab = false, apple = false, ua = navigator.userAgent || '', touch = navigator.maxTouchPoints || 0;
  try { icon = !!navigator.standalone || matchMedia('(display-mode: standalone)').matches; } catch (e) {}
  try { tab = touch > 0 && matchMedia('(any-pointer: coarse)').matches && innerWidth >= 700 && Math.min(screen.width, screen.height) >= 600; } catch (e) {}
  apple = /iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && touch > 1);
  window.__ootDoor = true;
  function btn(cls, to, words) { return '<button type="button" class="' + cls + '" data-for="' + to + '">' + words + '</button>'; }
  function help(words) { return '<details><summary>Joining a band someone else set up?</summary><div>Open the invitation link your bandleader sent you. ' + words + '</div></details>'; }
  var legal = '<div class="d-links">' + btn('d-link', '.onb-legal[data-k=terms]', 'Terms') + btn('d-link', '.onb-legal[data-k=privacy]', 'Privacy policy') + '</div>';
  var straight = 'It brings you straight to their band after you sign in.';
  var body = icon
    ? '<h1>Sign in</h1><p>Already use ' + NAME + ' on another device? Sign in the same way here.</p>' +
      '<button type="button" class="d-google" data-for=".onb-google"><svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg><span>Continue with Google</span></button>' +
      '<div class="d-or"><span>or use email</span></div>' +
      '<label>Email<input class="d-email" data-to=".onb-email" type="email" autocomplete="username" inputmode="email" autocapitalize="off" spellcheck="false"></label>' +
      '<label>Password<input class="d-password" data-to=".onb-password" type="password" autocomplete="current-password"></label>' +
      btn('d-create d-submit', '.onb-submit', 'Sign in') + btn('d-under d-switch', '.onb-switch,.onb-go-create', 'New here? Create an account') + btn('d-under d-forgot', '.onb-forgot', 'Forgot your password?') +
      help(apple ? 'It opens in your browser. Join the band there, then come back and sign in here the same way.' : straight)
    : '<h1>Schedules, setlists and chat for your band</h1><p>Plan gigs and rehearsals, share setlists, and see who can make it — on every bandmate\'s phone.</p>' +
      btn('d-create', '.onb-go-create,#oot-onboard[data-onb=sign-in] .onb-switch', 'Create an account') + btn('d-signin', '.onb-go-signin', 'I already have an account') + help(straight);
  document.write('<body><style>' +
    '#oot-door{position:fixed;inset:0;z-index:2147483000;overflow:auto;box-sizing:border-box;display:flex;align-items:flex-start;justify-content:center;padding:28px 16px 40px;background:#17439a;color:#fff;font:16px "Exo 2",sans-serif;-webkit-text-size-adjust:100%;}' +
    '#oot-door *{box-sizing:border-box;}' +
    '#oot-door .d-card{position:relative;width:min(440px,100%);background:#1f51ab;border:1px solid transparent;border-radius:20px;padding:20px;}' +
    '#oot-door .d-logo{display:block;width:148px;height:148px;margin:2px auto 14px;border-radius:22px;box-shadow:0 10px 30px rgba(0,0,0,.45),0 0 0 1px rgba(245,197,24,.35);}' +
    '#oot-door .d-brand{font:700 12.5px/16.25px "Exo 2",sans-serif;letter-spacing:.5px;color:#d8e4f8;margin-bottom:6px;}' +
    '#oot-door h1{font:400 22px/1.25 "Russo One","Exo 2",sans-serif;letter-spacing:.02em;color:#f5c518;margin:0 0 10px;}' +
    '#oot-door p{font-size:13.5px;line-height:1.5;color:#d8e4f8;margin:6px 0;}' +
    '#oot-door button{display:block;cursor:pointer;touch-action:manipulation;}' +
    '#oot-door .d-create{width:100%;min-height:48px;margin-top:16px;padding:13px;border:0;border-radius:12px;background:#f5c518;color:#0b1a36;font:700 16px "Exo 2",sans-serif;letter-spacing:.01em;}' +
    '#oot-door .d-signin{width:100%;min-height:44px;margin-top:10px;padding:12px;border:1px solid rgba(206,226,255,.82);border-radius:12px;background:transparent;color:#e6f0ff;font:600 15px "Exo 2",sans-serif;}' +
    '#oot-door details{margin-top:14px;font-size:13px;line-height:1.5;color:#d8e4f8;}#oot-door details div{margin-top:6px;}' +
    '#oot-door summary,#oot-door .d-link,#oot-door .d-under{cursor:pointer;color:#e6effc;font-weight:600;text-decoration:underline rgba(255,255,255,.52);text-underline-offset:3px;}' +
    '#oot-door .d-links{display:flex;justify-content:center;gap:18px;margin-top:16px;}#oot-door .d-link{margin:0;padding:12px 4px;min-height:44px;border:0;background:none;font:600 14px "Exo 2",sans-serif;}' +
    '#oot-door .d-busy{opacity:.75;}#oot-door .d-late{margin:0 0 14px;padding:10px 12px 12px;border:1px solid #f5c518;border-radius:12px;}#oot-door .d-late p{margin:0;color:#fff;font-weight:600;}' +
    // Opened from the icon: Sign in.
    (icon ? '#oot-door .d-card{padding-top:62px;}#oot-door .d-logo{width:84px;height:84px;border-radius:16px;}' +
      '#oot-door .d-back{position:absolute;top:8px;left:8px;min-height:44px;padding:0 12px;border:0;background:none;color:#c4ddff;font:600 15px/44px "Exo 2",sans-serif;}' +
      '#oot-door .d-google{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:48px;margin:4px 0 0;padding:10px 14px;border:1px solid #8e918f;border-radius:12px;background:#131314;color:#e3e3e3;font:600 16px "Exo 2",system-ui,sans-serif;}' +
      '#oot-door .d-or{display:flex;align-items:center;gap:10px;margin:16px 0 4px;color:#d3e1f5;font-size:13px;}#oot-door .d-or:before,#oot-door .d-or:after{content:"";flex:1;height:1px;background:rgba(169,191,224,.35);}' +
      '#oot-door label{display:block;margin:12px 0 0;color:#f5c518;font:700 11.5px/1.3 "Exo 2",sans-serif;letter-spacing:.02em;}' +
      '#oot-door input{display:block;width:100%;height:44px;margin:6px 0 0;padding:12px;border:1px solid rgba(206,226,255,.62);border-radius:10px;background:#2658b6;color:#fff;font:400 16px "Exo 2",sans-serif;}' +
      '#oot-door .d-under{margin:12px 0 0;padding:6px 0;border:0;background:none;font:600 13px "Exo 2",sans-serif;}' : '') +
    // A tablet: the same card as css/oot-tablet.css draws.
    (tab ? '#oot-door{padding:12px 16px;background:linear-gradient(180deg,#1a7ff0,#1258c9 22%,#04307f 54%,#1258c9 82%,#1a7ff0);}#oot-door .d-card{width:min(480px,100%);margin:auto;padding:26px 32px 22px;border-color:rgba(160,200,255,.4);border-radius:24px;background:#17439a;box-shadow:0 18px 60px rgba(0,0,0,.4);}' +
      '#oot-door .d-brand{font-size:15px;line-height:1.3;color:#fff;}#oot-door h1{font-size:28px;line-height:1.2;margin-bottom:12px;}#oot-door p{font-size:17px;line-height:1.4;}' +
      '#oot-door .d-create,#oot-door .d-signin,#oot-door .d-google{min-height:54px;margin-top:16px;font-size:18px;}#oot-door .d-signin{margin-top:10px;}' +
      '#oot-door details{clear:both;margin-top:6px;font-size:16px;}#oot-door summary{min-height:44px;padding:11px 0;}#oot-door details div{margin:0 0 8px;}#oot-door .d-link{margin-top:2px;font-size:16px;}' +
      '#oot-door .d-back{top:18px;left:20px;font-size:16px;}#oot-door .d-or{font-size:15px;}#oot-door label{margin-top:14px;font-size:15px;letter-spacing:0;}#oot-door input{height:52px;font-size:18px;}' +
      '#oot-door .d-under{min-height:44px;margin-top:2px;font-size:16px;}#oot-door .d-switch{float:left;}#oot-door .d-forgot{float:right;}' : '') +
    '#oot-door-pic{position:fixed;inset:0;z-index:2147483001;pointer-events:none;display:flex;align-items:center;justify-content:center;padding:max(6vw,16px);background:radial-gradient(circle at 50% 30%,rgba(40,90,190,.55),transparent 60%),linear-gradient(180deg,#0b1f4d 0%,#08163a 55%,#050d26 100%);transition:opacity .45s ease;}' +
    '#oot-door-pic img{width:min(70vw,300px);aspect-ratio:1;border-radius:28px;display:block;box-shadow:0 0 0 2px rgba(245,197,24,.55),0 10px 34px rgba(245,197,24,.28);}' +
    '@media (prefers-reduced-motion:reduce){#oot-door-pic{transition:none;}}' +
    '</style><div id="oot-door"><div class="d-card">' + (icon ? '<button type="button" class="d-back" data-for=".onb-topback" aria-label="Back">‹ Back</button>' : '') + '<img class="d-logo" fetchpriority="high" src="brand/GigLine-stacked-gold-480.webp" onerror="this.onerror=null;this.src=\'brand/GigLine-stacked-gold-480.png\'" alt="' + NAME + '"><div class="d-brand">YOUR BAND, IN ONE PLACE</div>' +
    body + legal + '</div></div>' +
    '<div id="oot-door-pic" aria-hidden="true"><img fetchpriority="high" src="brand/GigLine-stacked-gold-480.webp" onerror="this.onerror=null;this.src=\'brand/GigLine-stacked-gold-480.png\'" alt=""></div>');
  var door = document.getElementById('oot-door'), pic = document.getElementById('oot-door-pic');
  var on = null, was = '';   // the button that was tapped, and its own words
  var late = null, failed = false, mail = door.querySelector('.d-email');
  if (back && mail) mail.value = back;
  /** Forget the held tap: another button, or more typing (half a password is never sent). */
  function drop() { if (on) { on.innerHTML = was; on.classList.remove('d-busy'); on.removeAttribute('aria-busy'); } on = want = null; }
  function app() { return typeof window._ootOnbRoute === 'function'; }
  /** The app's main file hasn't come. If it still does, pass() carries on and this goes with the rest. */
  function slow() {
    if (late || !door.parentNode || app()) return;
    late = document.createElement('div'); late.className = 'd-late'; late.setAttribute('role', 'alert');
    late.innerHTML = '<p>' + NAME + ' didn’t finish loading. Check your signal.</p><button type="button" class="d-signin d-again">Try again</button>';
    var h = door.querySelector('h1'); h.parentNode.insertBefore(late, h); late.scrollIntoView({ block: 'nearest' });
    try { sessionStorage.setItem(AGAIN, ''); } catch (e) {}
    late.querySelector('.d-again').onclick = function () { try { sessionStorage.setItem(AGAIN, mail ? mail.value : ''); } catch (e) {} this.textContent = 'One moment…'; location.reload(); };
  }
  /** The last tap counts: someone who changes their mind gets what they tapped last. */
  door.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('button[data-for]'); if (!b) return;
    if (b.className.indexOf('d-again') >= 0) return;
    if (failed) { late.scrollIntoView({ block: 'center' }); return; }   // nothing here to open it: the message says what to do
    drop(); on = b; was = b.innerHTML; want = b.getAttribute('data-for'); tapAt = Date.now();
    b.classList.add('d-busy'); b.setAttribute('aria-busy', 'true'); (b.querySelector('span') || b).textContent = 'One moment…';
    pass();
  });
  door.addEventListener('input', function () { typedAt = Date.now(); drop(); });
  setTimeout(function () { pic.style.opacity = '0'; setTimeout(function () { pic.remove(); }, 500); }, MIN);
  function real() { var o = document.getElementById('oot-onboard'); return o && (o.style.display === 'none' || (o.querySelector('.onb-card') && o.getAttribute('data-onb') !== 'loading')) ? o : null; }
  function gone() { clearInterval(timer); try { sessionStorage.removeItem(AGAIN); } catch (e) {} door.remove(); if (pic.parentNode) pic.remove(); window.__ootDoor = false; }
  /** The real screen is up: hand over what was tapped, typed or opened, then step away. Never in the middle of a word. */
  function pass() {
    var o = real(); if (!o || Date.now() - t0 < MIN + 450 || Date.now() - typedAt < 700) return;
    if (o.style.display === 'none') return gone();   // signed in after all: the band is open behind this
    var open = door.querySelector('details').open, d = o.querySelector('details.onb-help'); if (open && d) d.open = true;
    door.querySelectorAll('input').forEach(function (i) {
      var r = o.querySelector(i.getAttribute('data-to')); if (!r) return;
      if (i.value) r.value = i.value;
      if (document.activeElement === i) r.focus();   // while this one still has the keyboard, so it stays up
    });
    o.scrollTop = door.scrollTop;
    var b = want && o.querySelector(want);
    gone(); if (!b) return;
    // Google's window opens only straight from a tap (every browser's rule). After a wait, its own button asks for one more.
    var live = Date.now() - tapAt < 900 && !(navigator.userActivation && !navigator.userActivation.isActive);
    if (want === '.onb-google' && !live) { b.querySelector('span').textContent = 'Ready. Tap to open Google'; b.focus(); return; }
    b.click();
  }
  var timer = setInterval(pass, 60);
  setTimeout(slow, 20000);   // still on its way after 20 seconds: say so, and keep waiting
  window.addEventListener('load', function () {
    if (!app()) { failed = true; drop(); slow(); return; }   // everything else is here and the app isn't: an empty Home is behind this
    // The app is here but its first screen never came up (it says why itself, underneath): don't stand in front of it.
    setTimeout(function () { if (door.parentNode) gone(); }, 15000);
  });
})();
