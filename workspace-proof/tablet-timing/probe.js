/* Tablet timing test only: the clock inside the page. It reads when things happened; it never taps anything.
 * The same moments as the slowed desktop measurements, all counted from the finger touching the glass:
 *   light   the tab's button is lit
 *   drawn   the page of that tab has been worked out and handed to be painted (the desktop's "shows")
 *   glass   that picture is on the screen (the browser's own time for it). Desktop runs had no such number.
 *   usable  drawn, and then a fifth of a second with no piece of work over 50 ms: a tap would be answered
 *   songs   on Songs only: every song is in the list */
(function () {
  'use strict';
  var T = window.__t = { dn: 0, target: '', pg: [], lg: [], rs: [], lt: [], glass: {}, songs: 0 }, n = 0, fr = null;
  var now = function () { return performance.now(); };
  /** f(the moment this frame's own work is done) */
  function afterFrame(f) { requestAnimationFrame(function () { var c = new MessageChannel(); c.port1.onmessage = function () { f(now()); }; c.port2.postMessage(0); }); }
  /** One letter in a small frame of its own, outside the app's page, changes in the same picture as what is being timed; the browser says when that
   *  picture reached the screen. (In the app's own page it would set off the very work being measured.) */
  function stamp(key) {
    if (!fr || !fr.contentWindow) return; var d = fr.contentDocument, s = d.createElement('div'); s.setAttribute('elementtiming', key); s.textContent = 'x' + (++n % 10);
    while (d.body.firstChild) d.body.removeChild(d.body.firstChild); d.body.appendChild(s);
  }
  function frame() {
    fr = document.createElement('iframe'); fr.setAttribute('aria-hidden', 'true'); fr.tabIndex = -1;
    fr.style.cssText = 'position:fixed;right:0;bottom:0;width:16px;height:12px;border:0;z-index:2147483000;pointer-events:none;background:#101828';
    document.documentElement.appendChild(fr); fr.contentDocument.body.style.cssText = 'margin:0;font:8px/12px sans-serif;color:#6b7c93;background:#101828';
    var w = fr.contentWindow, off = w.performance.timeOrigin - performance.timeOrigin;
    new w.PerformanceObserver(function (l) { l.getEntries().forEach(function (e) { if (e.renderTime) T.glass[e.identifier] = e.renderTime + off; }); }).observe({ type: 'element', buffered: true });
  }
  window.addEventListener('pointerdown', function (e) { T.dn = T.dn || e.timeStamp; T.last = [e.clientX, e.clientY]; var b = e.target.closest && e.target.closest('[id]'); T.target = T.target || (b ? b.id : ''); }, { capture: true, passive: true });
  window.addEventListener('resize', function () { var w = innerWidth, k = 'turn' + (++n); stamp(k); afterFrame(function (t) { T.rs.push([w, t, k]); }); });
  new PerformanceObserver(function (l) { l.getEntries().forEach(function (e) { T.lt.push([e.startTime, e.duration]); }); }).observe({ entryTypes: ['longtask'] });
  document.addEventListener('DOMContentLoaded', function () {
    frame();
    var on = '', lit = '';
    new MutationObserver(function (ms) {
      var s = document.querySelector('.sc.on'); if (!s || s.id === on || !ms.some(function (m) { return m.target.classList && m.target.classList.contains('sc'); })) return;
      on = s.id; var id = on, k = id + '-' + (++n); stamp(k); afterFrame(function (t) { T.pg.push([id, t, k]); });
    }).observe(document.getElementById('cnt') || document.body, { attributes: true, subtree: true, attributeFilter: ['class'] });
    new MutationObserver(function () {
      var b = Array.from(document.querySelectorAll('#tabs .tb.on')).map(function (x) { return x.id.slice(3); }).join('+'); if (b === lit) return;
      lit = b; afterFrame(function (t) { T.lg.push([b, t]); });
    }).observe(document.getElementById('tabs'), { attributes: true, subtree: true, attributeFilter: ['class'] });
    var l = document.getElementById('library-list');
    if (l) new MutationObserver(function () { if (!T.songs && l.querySelectorAll(':scope > .song-lib-card').length >= library.length) afterFrame(function (t) { T.songs = T.songs || t; }); }).observe(l, { childList: true });
  });
  var rest = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  /** Until nothing over 50 ms has run for 1.2 s (given up after most ms: the version before has a clock of its own on Home). */
  T.quiet = async function (most) { var t0 = now(); for (;;) { var l = T.lt[T.lt.length - 1]; if (now() - (l ? l[0] + l[1] : 0) > 1200 && now() - t0 > 300) return true; if (now() - t0 > (most || 8000)) return false; await rest(200); } };
  T.reset = function () { T.dn = 0; T.target = ''; T.pg.length = T.lg.length = T.rs.length = T.lt.length = 0; T.glass = {}; T.songs = 0; return Date.now() - now(); };
  function usable(p) { var e = p; T.lt.forEach(function (l) { if (l[0] + l[1] > p && l[0] < e + 200) e = Math.max(e, l[0] + l[1]); }); return e; }
  async function until(f, ms) { var t0 = now(); while (!f()) { if (now() - t0 > ms) return false; await rest(100); } return true; }
  var ms = function (t, from) { return t ? Math.round(t - from) : null; };
  /** After a tap on a tab: its times, or what went wrong. */
  T.tab = async function (t) {
    if (!await until(function () { return T.dn; }, 8000)) return { miss: 'no touch arrived' };
    if (T.target !== 'tb-' + t && !(document.getElementById('tb-' + t) || document).contains(document.getElementById(T.target))) return { miss: 'the touch landed on ' + (T.target || 'nothing') };
    var ok = await until(function () { return T.pg.some(function (p) { return p[0] === 'sc-' + t; }) && T.lg.some(function (l) { return l[0] === t; }); }, 60000);
    if (!ok) return { miss: 'over 60 s', slow: true };
    var q = await T.quiet(), p = T.pg.find(function (x) { return x[0] === 'sc-' + t; }), l = T.lg.find(function (x) { return x[0] === t; }), r = { light: ms(l[1], T.dn), drawn: ms(p[1], T.dn), glass: ms(T.glass[p[2]], T.dn), usable: ms(usable(p[1]), T.dn) };
    if (t === 'songs') { var here = document.querySelectorAll('#library-list > .song-lib-card').length >= library.length; r.songs = here ? Math.max(r.drawn, T.songs ? ms(T.songs, T.dn) : 0) : null; }
    if (!q) r.restless = true; return r;
  };
  /** After the tablet was turned; at = the tablet's own clock just before. */
  T.turned = async function (wide, at) {
    var z = Date.now() - now(), t0 = at - z;
    if (!await until(function () { return T.rs.length && (innerWidth > innerHeight) === wide; }, 60000)) return { miss: 'did not turn' };
    var q = await T.quiet(), p = T.rs.filter(function (x) { return x[0] === innerWidth; })[0] || T.rs[T.rs.length - 1], r = { drawn: ms(p[1], t0), glass: ms(T.glass[p[2]], t0), usable: ms(usable(p[1]), t0) };
    if (!q) r.restless = true; return r;
  };
  /** The app is open, signed in and the whole band is there. */
  T.ready = async function (c, name) {
    var ok = await until(function () { try { return (document.querySelector('#sc-home .hero-tagline') || {}).textContent === name && document.body.getAttribute('data-band-role') && library.length >= c.songs && contacts.length >= c.contacts && sets.length >= c.sets && msgs.length >= 100 && !document.getElementById('oot-splash'); } catch (e) { return false; } }, 90000);
    if (!ok) { var o = document.getElementById('oot-onboard'); return { ok: false, step: o && o.getAttribute('data-onb'), songs: typeof library === 'undefined' ? -1 : library.length, tagline: (document.querySelector('#sc-home .hero-tagline') || {}).textContent, role: document.body.getAttribute('data-band-role') }; }
    return { ok: true, faster: typeof window._ootTabTap === 'function', w: innerWidth, h: innerHeight, dpr: devicePixelRatio, layout: document.documentElement.className };
  };
  /** Pictures the size a real band has (a 600 KB photo, a 400 KB logo, a cover for every song): made up, drawn once on the tablet, kept by the computer for the next opening. The slowed desktop runs had the same ones. */
  T.pictures = async function () {
    var mk = function (wd, h, bytes) { var c = document.createElement('canvas'); c.width = wd; c.height = h; var x = c.getContext('2d'), d = x.createImageData(wd, h), i, r;
      for (i = 0; i < d.data.length; i += 4) { r = Math.random() * 60; d.data[i] = (i / 4 % wd) / wd * 190 + r; d.data[i + 1] = i / d.data.length * 190 + r; d.data[i + 2] = 90 + r; d.data[i + 3] = 255; }
      x.putImageData(d, 0, 0); var u = c.toDataURL('image/jpeg', .5), q = .5; while (u.length < bytes && q < .95) u = c.toDataURL('image/jpeg', q += .07); return u; };
    var got = await fetch('/__t/pictures').then(function (r) { return r.ok ? r.json() : null; });
    if (!got) {
      got = { home: mk(1600, 1200, 6e5), logo: mk(1000, 700, 4e5), icon: mk(192, 192, 3e4), faces: members.map(function () { return mk(480, 480, 9e4); }) };
      var c = document.createElement('canvas'), x; c.width = c.height = 300; x = c.getContext('2d'); for (var i = 0; i < 900; i++) { x.fillStyle = 'hsl(' + i % 360 + ' 70% 50%)'; x.fillRect(Math.random() * 300, Math.random() * 300, 40, 40); } got.cover = c.toDataURL('image/jpeg', .85);
      await fetch('/__t/pictures', { method: 'POST', body: JSON.stringify(got) });
    }
    _ootBrand.homeSrc = got.home; _ootBrand.logoSrc = got.logo; _ootBrand.iconSrc = got.icon; _ootBrand.ready = true;
    members.forEach(function (m, i) { m.portraitAssetId = 'p' + i; _ootBrand.portraits['p' + i] = got.faces[i % got.faces.length]; });
    library.forEach(function (s, i) { _songArtCache[_songArtKey(s)] = location.origin + '/__t/cover/' + i + '.jpg'; }); localStorage.setItem('oot_song_art_cache', JSON.stringify(_songArtCache));
    _ootRenderBandHomeImages(); return [got.home.length, got.logo.length, got.faces.length];
  };
  /** Where to touch, in the page's own units; null when it isn't there to be touched. */
  T.at = function (sel) {
    var e = Array.from(document.querySelectorAll(sel)).find(function (x) { return x.getClientRects().length && getComputedStyle(x).visibility !== 'hidden'; }); if (!e) return null;
    e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); var b = e.getBoundingClientRect(), p = [b.left + b.width / 2, b.top + b.height / 2], h = document.elementFromPoint(p[0], p[1]); return h && (e.contains(h) || h.contains(e)) ? p : null;
  };
  T.seen = function (sel) { return Array.from(document.querySelectorAll(sel)).some(function (e) { return e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden'; }); };
  T.wait = function (sel, gone, ms) { return until(function () { return T.seen(sel) !== !!gone; }, ms || 20000); };
  /** The app's own note. (By code, not by saving something: the same function the app's Save calls.) */
  T.note = async function () { toast('Saved', { tone: 'success' }); return until(function () { return document.getElementById('app-toast').style.display === 'none'; }, 30000); };
  /** What the person at the tablet reads between the timed parts. Nothing of it is on the page while anything is timed. */
  T.say = function (title, line) { T.unsay(); var d = document.createElement('div'); d.id = 't-say'; d.style.cssText = 'position:fixed;inset:0;z-index:2147483600;background:#0b1526;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;font:400 20px/1.5 system-ui,sans-serif;text-align:center;padding:24px'; var h = document.createElement('div'), p = document.createElement('div'); h.style.cssText = 'font-size:32px;font-weight:700'; h.textContent = title; p.textContent = line || ''; d.append(h, p); ['pointerdown', 'click', 'touchstart'].forEach(function (x) { d.addEventListener(x, function (e) { e.stopPropagation(); }); }); document.documentElement.appendChild(d); };
  T.unsay = function () { var d = document.getElementById('t-say'); if (d) d.remove(); };
})();
