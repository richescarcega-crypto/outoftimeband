/* OFFLINE-SHOW (SHOW-1, COM-4): the app opens with no signal.
 *
 * Imported by the app's one service worker (OneSignalSDKWorker.js), because a page can only have one service worker
 * and the push one is already there. This file keeps a copy of the app's own files (the page, its scripts and styles,
 * the Firebase library) so a reload at a venue with no signal still opens the app. The band's data (gigs, setlists,
 * songs) is NOT kept here: Firestore keeps that on the device itself, and the app clears it on sign-out.
 *
 * Never traps anyone on an old version:
 *  - Network first, always. With a signal every file comes from the server, as it would with no service worker; the
 *    copy is only used when the network fails (or the page takes more than NAV_WAIT_MS with a copy to fall back to).
 *  - A page opened from the copy gets the rest of its files from the copy too, so an old page never mixes with new
 *    scripts. The next load with a signal is the new version, and the app's update banner still clears this cache.
 *  - Only GET requests for this app's own files and the Firebase library. Firestore, sign-in, pushes, photos and
 *    anything with a query string (the update check) are never touched, except the published page's own version stamp
 *    (`?v=<commit>`, production/build-live.mjs), which every script and style link carries on the live app: without it
 *    the live copy kept only the page and no script, so a reload with no signal opened a blank app (OFFLINE-LIVE-STAMP).
 *    Each fresh page drops the stamped files of older versions from the copy, so it doesn't grow with every release.
 *  - The page is always asked of the server afresh (cache: no-cache), never taken from the browser's own 10-minute
 *    cache, and the update banner's reload (`?_v=`) never opens the copy while the server is still answering: only
 *    with no signal at all (UPD-STUCK, Dec 26).
 */
/* eslint-env serviceworker */
(function (sw) {
  'use strict';
  var CACHE = 'oot-shell-v1';
  var NAV_WAIT_MS = 6000;   // lie-fi: a page that hasn't answered in 6 s opens from the copy (when there is one)
  var SCOPE = (sw.registration && sw.registration.scope) || new URL('./', sw.location.href).href;
  var INDEX = SCOPE;   // the page is kept under the app's address, with or without index.html or ?query
  var offlineClients = {};   // pages opened from the copy: their files come from the copy too (one version)
  var STAMP = /^\?v=[0-9a-f]{7,40}$/;   // the published page's version stamp on its own scripts and styles

  /** Requests this file handles: GET, this app's own files (no query string) or the Firebase library. */
  function handles(req) {
    if (req.method !== 'GET') return false;
    var u = new URL(req.url);
    if (req.mode === 'navigate') return u.origin + u.pathname === SCOPE || u.origin + u.pathname === SCOPE + 'index.html';   // the app, not its other pages
    if (req.headers.get('range')) return false;   // videos
    if (u.origin === 'https://www.gstatic.com' && u.pathname.indexOf('/firebasejs/') === 0) return true;
    if (u.href.indexOf(SCOPE) !== 0 || (u.search && !STAMP.test(u.search))) return false;
    return /\.(js|css|png|jpg|jpeg|svg|webp|ico|json|woff2?)$/i.test(u.pathname);
  }
  function keyFor(req) {
    if (req.mode === 'navigate') return INDEX;
    return req.url;
  }
  function keep(key, res) {
    if (!res || (res.type !== 'opaque' && !res.ok)) return;
    var copy = res.clone();
    caches.open(CACHE).then(function (c) { return c.put(key, copy); }).catch(function () {});
  }
  function fromCopy(key) { return caches.open(CACHE).then(function (c) { return c.match(key); }); }
  /** After a fresh page is kept: forget stamped files (?v=…) that this page no longer loads (older versions). */
  function prune(html) {
    var wanted = shellList(html);
    return caches.open(CACHE).then(function (c) {
      return c.keys().then(function (keys) {
        return Promise.all(keys.filter(function (k) { return /[?&]v=/.test(k.url) && wanted.indexOf(k.url) < 0; }).map(function (k) { return c.delete(k); }));
      });
    }).catch(function () {});
  }

  /** The page: network first; the copy when the network fails, or answers too slowly and a copy exists. */
  function page(e) {
    // UPD-STUCK: revalidate with the server (GitHub Pages lets a browser reuse the page for 10 minutes, so a phone could
    // reopen the build it just left), and the update's own reload waits for the network however slow.
    var update = /[?&]_v=/.test(new URL(e.request.url).search), req;
    try { req = new Request(e.request, { cache: 'no-cache' }); } catch (x) { req = e.request; }
    var net = fetch(req).then(function (res) {
      if (res && res.ok && /text\/html/.test(res.headers.get('content-type') || '')) { keep(INDEX, res); res.clone().text().then(prune, function () {}); }
      return res;
    });
    var copy = function () {
      return fromCopy(INDEX).then(function (hit) {
        if (!hit) return null;
        if (e.resultingClientId) offlineClients[e.resultingClientId] = Date.now();
        return hit;
      });
    };
    return new Promise(function (resolve, reject) {
      var done = false;
      var timer = update ? null : setTimeout(function () { copy().then(function (hit) { if (hit && !done) { done = true; resolve(hit); } }); }, NAV_WAIT_MS);
      net.then(function (res) { if (!done) { done = true; clearTimeout(timer); resolve(res); } }, function (err) {
        clearTimeout(timer);
        copy().then(function (hit) { if (done) return; done = true; if (hit) resolve(hit); else reject(err); }, function () { if (!done) { done = true; reject(err); } });
      });
    });
  }
  /** Scripts, styles, icons: network first (kept up to date); the copy with no signal, or for a page opened from it. */
  function file(e) {
    var key = keyFor(e.request);
    var network = function () { return fetch(e.request).then(function (res) { keep(key, res); return res; }); };
    // FAST-OPEN: a file stamped with its version (?v=<commit>) belongs to that version only, so the copy opens at once
    // instead of asking the server about 120 files each time. It is still fetched again a little later, so a copy taken
    // while a publish was spreading puts itself right by the next opening. The page itself always comes from the server.
    if (STAMP.test(new URL(e.request.url).search)) {
      return fromCopy(key).then(function (hit) {
        if (!hit) return network();
        e.waitUntil(new Promise(function (done) { setTimeout(done, 4000); }).then(network).catch(function () {}));
        return hit;
      }, network);
    }
    if (e.clientId && offlineClients[e.clientId]) {
      return fromCopy(key).then(function (hit) { return hit || network(); });
    }
    return network().catch(function (err) { return fromCopy(key).then(function (hit) { if (hit) return hit; throw err; }); });
  }

  /** On install: the page and every script and style it loads, so the first reload with no signal already works. */
  function shellList(html) {
    var out = [INDEX], re = /<(?:script[^>]+src|link[^>]+href)=["']([^"']+)["']/gi, m;
    while ((m = re.exec(html))) {
      var u;
      try { u = new URL(m[1], SCOPE); } catch (x) { continue; }
      var req = new Request(u.href);
      if (handles(req) && out.indexOf(u.href) < 0) out.push(u.href);
    }
    return out;
  }
  sw.addEventListener('install', function (e) {
    e.waitUntil(fetch(INDEX, { cache: 'no-store' }).then(function (res) {
      if (!res.ok) return null;
      return res.clone().text().then(function (html) {
        return caches.open(CACHE).then(function (c) {
          return c.put(INDEX, res).then(function () {
            return Promise.all(shellList(html).slice(1).map(function (url) {
              var cross = url.indexOf(SCOPE) !== 0;
              return fetch(url, cross ? { mode: 'no-cors' } : {}).then(function (r) { if (r.ok || r.type === 'opaque') return c.put(url, r); }).catch(function () {});
            }));
          });
        });
      });
    }).catch(function () {}).then(function () { return sw.skipWaiting(); }));
  });
  sw.addEventListener('activate', function (e) {
    e.waitUntil(caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return /^oot-shell-/.test(k) && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return sw.clients.claim(); }));
  });
  sw.addEventListener('fetch', function (e) {
    if (!handles(e.request)) return;
    e.respondWith(e.request.mode === 'navigate' ? page(e) : file(e));
  });
  sw.addEventListener('message', function (e) {
    // The app's sign-out and update paths: forget the copy of the app (it holds no band data, but start clean).
    if (e.data && e.data.oot === 'forget-shell') e.waitUntil(caches.delete(CACHE));
  });
})(self);
