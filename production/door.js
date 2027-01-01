/* FIRST-DOOR (FIRST-OPEN-SPEED, Dec 29): a phone opening the app for the first time sees the opening picture and the
   sign-in screen at once, while the rest of the app arrives behind them. production/door.mjs puts this at the top of the
   published page; it runs only on a phone with nothing saved, at the plain address (an invitation or alert link has its own
   first screen). It draws what js/oot-app.js _ootOnbWelcome draws (DOOR1 compares them, picture against picture). A tap is
   kept and passed to the real screen the moment that is up. */
(function () {
  try { if (location.search || location.hash || localStorage.length || navigator.onLine === false) return; } catch (e) { return; }
  var MIN = 1800, t0 = Date.now(), want = null;
  window.__ootDoor = true;
  document.write('<body><style>' +
    '#oot-door{position:fixed;inset:0;z-index:2147483000;overflow:auto;box-sizing:border-box;display:flex;align-items:flex-start;justify-content:center;padding:28px 16px 40px;background:#17439a;color:#fff;font:16px "Exo 2",sans-serif;-webkit-text-size-adjust:100%;}' +
    '#oot-door *{box-sizing:border-box;}' +
    '#oot-door .d-card{width:min(440px,100%);background:#1f51ab;border:1px solid transparent;border-radius:20px;padding:20px;}' +
    '#oot-door .d-logo{display:block;width:148px;height:148px;margin:2px auto 14px;border-radius:22px;box-shadow:0 10px 30px rgba(0,0,0,.45),0 0 0 1px rgba(245,197,24,.35);}' +
    '#oot-door .d-brand{font:700 12.5px/16.25px "Exo 2",sans-serif;letter-spacing:.5px;color:#d8e4f8;margin-bottom:6px;}' +
    '#oot-door h1{font:400 22px/27.5px "Russo One","Exo 2",sans-serif;letter-spacing:.44px;color:#f5c518;margin:0 0 10px;}' +
    '#oot-door p{font-size:13.5px;line-height:20.25px;color:#d8e4f8;margin:6px 0;}' +
    '#oot-door button{display:block;cursor:pointer;touch-action:manipulation;}' +
    '#oot-door .d-create{width:100%;min-height:48px;margin-top:16px;padding:13px;border:0;border-radius:12px;background:#f5c518;color:#0b1a36;font:700 16px "Exo 2",sans-serif;letter-spacing:.16px;}' +
    '#oot-door .d-signin{width:100%;min-height:44px;margin-top:10px;padding:12px;border:1px solid rgba(206,226,255,.82);border-radius:12px;background:transparent;color:#e6f0ff;font:600 15px "Exo 2",sans-serif;}' +
    '#oot-door details{margin-top:14px;font-size:13px;line-height:19.5px;color:#d8e4f8;}#oot-door details div{margin-top:6px;}' +
    '#oot-door summary,#oot-door .d-link{cursor:pointer;color:#e6effc;font-weight:600;text-decoration:underline rgba(255,255,255,.52);text-underline-offset:3px;}' +
    '#oot-door .d-links{display:flex;justify-content:center;gap:18px;margin-top:16px;}#oot-door .d-link{margin:0;padding:12px 4px;min-height:44px;border:0;background:none;font:600 14px "Exo 2",sans-serif;}' +
    '#oot-door .d-busy{opacity:.75;}' +
    '#oot-door-pic{position:fixed;inset:0;z-index:2147483001;pointer-events:none;display:flex;align-items:center;justify-content:center;padding:max(6vw,16px);background:radial-gradient(circle at 50% 30%,rgba(40,90,190,.55),transparent 60%),linear-gradient(180deg,#0b1f4d 0%,#08163a 55%,#050d26 100%);transition:opacity .45s ease;}' +
    '#oot-door-pic img{width:min(70vw,300px);aspect-ratio:1;border-radius:28px;display:block;box-shadow:0 0 0 2px rgba(245,197,24,.55),0 10px 34px rgba(245,197,24,.28);}' +
    '@media (prefers-reduced-motion:reduce){#oot-door-pic{transition:none;}}' +
    '</style><div id="oot-door"><div class="d-card"><img class="d-logo" fetchpriority="high" src="brand/GigLine-stacked-gold-480.webp" onerror="this.onerror=null;this.src=\'brand/GigLine-stacked-gold-480.png\'" alt="GigLine"><div class="d-brand">YOUR BAND, IN ONE PLACE</div>' +
    '<h1>Schedules, setlists and chat for your band</h1><p>Plan gigs and rehearsals, share setlists, and see who can make it — on every bandmate\'s phone.</p>' +
    '<button type="button" class="d-create" data-for=".onb-go-create">Create an account</button><button type="button" class="d-signin" data-for=".onb-go-signin">I already have an account</button>' +
    '<details><summary>Joining a band someone else set up?</summary><div>Open the invitation link your bandleader sent you. It brings you straight to their band after you sign in.</div></details>' +
    '<div class="d-links"><button type="button" class="d-link" data-for=".onb-legal[data-k=terms]">Terms</button><button type="button" class="d-link" data-for=".onb-legal[data-k=privacy]">Privacy policy</button></div></div></div>' +
    '<div id="oot-door-pic" aria-hidden="true"><img fetchpriority="high" src="brand/GigLine-stacked-gold-480.webp" onerror="this.onerror=null;this.src=\'brand/GigLine-stacked-gold-480.png\'" alt=""></div>');
  var door = document.getElementById('oot-door'), pic = document.getElementById('oot-door-pic');
  door.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('button[data-for]'); if (!b || want) return;
    want = b.getAttribute('data-for'); b.classList.add('d-busy'); b.setAttribute('aria-busy', 'true'); b.textContent = 'One moment…';
    pass();
  });
  setTimeout(function () { pic.style.opacity = '0'; setTimeout(function () { pic.remove(); }, 500); }, MIN);
  function real() { var o = document.getElementById('oot-onboard'); return o && o.style.display !== 'none' && o.querySelector('.onb-card') && o.getAttribute('data-onb') !== 'loading' ? o : null; }
  function gone() { clearInterval(timer); door.remove(); if (pic.parentNode) pic.remove(); window.__ootDoor = false; }
  /** The real screen is up: hand over what was tapped or opened, then step away. */
  function pass() {
    var o = real(); if (!o || Date.now() - t0 < MIN + 450) return;
    var open = door.querySelector('details').open, d = o.querySelector('details.onb-help'); if (open && d) d.open = true;
    var b = want && o.querySelector(want);
    gone(); if (b) b.click();
  }
  var timer = setInterval(pass, 60);
  // The app never came up (it says why itself, underneath): don't stand in front of it.
  window.addEventListener('load', function () { setTimeout(function () { if (door.parentNode) gone(); }, 15000); });
})();
