/**
 * OOT_ERROR_LOG — the app problems this phone noticed (CRASH-CAPTURE, beta plan Dec 21).
 *
 * Why: when a tester's screen breaks, we never heard about it unless they wrote in. The phone now keeps a short list
 * of the app's own errors (last 8, on this phone only), and Send feedback offers to include them, ticked, with the
 * exact lines shown before sending. Nothing is sent on its own: no new database records and no outside service.
 *
 * Kept: the error's message (cut to 160 characters), the app file and line, the screen it happened on, the time and
 * the build. Not kept: anything typed, chat text, names or band data (messages are scrubbed of e-mail addresses and
 * long numbers). Errors from other sites' scripts ("Script error."), browser extensions and harmless browser notices
 * (ResizeObserver) are ignored. The same error twice in a row counts once, with a count.
 *
 * ERROR-REPORTS (Dec 24): the phone also sends each new app error on its own, so a breakage is known even when nobody
 * writes in. A report (errorReports/{id}, write-only: firestore.rules) holds no account id, name or email: the message
 * and a short stack of the app's own file names, both scrubbed (emails, phone numbers, long numbers, sign-in tokens and
 * codes, quoted text, and the names this phone knows: bandmates, bands, the account's own name and email), the tab, the
 * build and the browser family. Signed-in phones only; at most 5 per page load and 20 per account per day (the rules
 * count them in errorGate/{uid}). A failed send is dropped quietly: reporting never adds an error of its own.
 * Rich reads them with his own key: workspace-proof/migration/error-reports.mjs.
 */
(function (root) {
  var KEY = 'oot_err_log', MAX = 8, MSG = 160;
  var IGNORE = /ResizeObserver loop|^Script error\.?$|chrome-extension:|moz-extension:|safari-extension:/i;

  function scrub(s) {
    return String(s == null ? '' : s)
      .replace(/[^\s@'"()<>]+@[^\s@'"()<>]+\.[a-z]{2,}/gi, '[email]')
      .replace(/\d{6,}/g, '[number]')
      .replace(/\s+/g, ' ').trim().slice(0, MSG);
  }
  function fileOf(src, origin) {
    var s = String(src || '');
    if (!s) return '';
    if (/^(chrome|moz|safari)-extension:/i.test(s)) return null;
    if (origin && s.indexOf(origin) !== 0 && /^https?:/i.test(s)) return null;   // another site's script
    return s.replace(/[?#].*$/, '').split('/').pop() || 'page';
  }
  /** Pure: an entry from an error event's parts, or null when it isn't ours to report. */
  function entry(p, origin) {
    p = p || {};
    var msg = scrub(p.message);
    if (!msg || IGNORE.test(msg) || IGNORE.test(String(p.source || ''))) return null;
    var file = fileOf(p.source, origin);
    if (file === null) return null;
    return { m: msg, f: file ? file + (p.line ? ':' + p.line : '') : '', s: String(p.screen || '').slice(0, 30), t: Math.round(Number(p.at) || 0), b: String(p.build || '').slice(0, 40), n: 1 };
  }
  /** Pure: the list after adding e (newest last; a repeat of the newest only counts up). */
  function add(list, e) {
    list = Array.isArray(list) ? list.slice() : [];
    if (!e) return list;
    var last = list[list.length - 1];
    if (last && last.m === e.m && last.f === e.f) { last = Object.assign({}, last, { n: (last.n || 1) + 1, t: e.t }); list[list.length - 1] = last; return list; }
    list.push(e);
    return list.slice(-MAX);
  }
  function fmt(t) {
    try { return new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (x) { return ''; }
  }
  /** Pure: the lines a tester sees and sends, newest first. */
  function lines(list) {
    return (list || []).slice().reverse().map(function (e) {
      return fmt(e.t) + (e.s ? ' · ' + e.s : '') + ' · ' + e.m + (e.f ? ' (' + e.f + ')' : '') + (e.n > 1 ? ' ×' + e.n : '') + (e.b ? ' · ' + e.b : '');
    });
  }
  /** Pure: the tester's words with the problems after them, kept within max characters (oldest problems dropped first). */
  function appendTo(text, list, max) {
    text = String(text || '').trim();
    var ls = lines(list);
    var head = '\n\n— App problems this phone noticed —';
    while (ls.length) {
      var out = text + head + '\n' + ls.join('\n');
      if (out.length <= max) return out;
      ls.pop();
    }
    return text;
  }

  // ── ERROR-REPORTS: what is sent automatically ──
  var REP = { m: 200, st: 1200, frames: 6, perLoad: 5, perDay: 20 };
  var COMMON = /^(the|and|band|for|with|from|of|our|your)$/i;   // words too common to scrub on their own
  function escRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  /** Pure: text with personal details and secrets taken out. names: words this phone knows are people or bands. */
  function clean(s, names, max) {
    var out = String(s == null ? '' : s)
      .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]*)?/g, '[token]')                 // sign-in tokens (JWT)
      .replace(/\b(Bearer|token|key|apiKey|password|code|oobCode|sig|auth)([=:\s]+)[^\s&"',)]+/gi, '$1$2[token]')
      .replace(/\?[^\s)'"]*/g, function (q) { return q.length > 1 ? '' : q; })                    // query strings
      .replace(/[^\s@'"()<>]+@[^\s@'"()<>]+\.[a-z]{2,}/gi, '[email]')
      .replace(/\+?\d[\d\s().-]{6,}\d/g, '[number]')
      .replace(/\d{6,}/g, '[number]')
      .replace(/[A-Za-z0-9_-]{24,}/g, '[id]');                                                  // account ids, codes, keys
    // Names this phone knows (bandmates, bands, the account's own): the whole name, then each longer word of it.
    (names || []).map(function (n) { return String(n || '').trim(); }).filter(function (n) { return n.length >= 2 && n.indexOf('@') < 0; })
      .sort(function (a, b) { return b.length - a.length; })
      .forEach(function (n) {
        out = out.replace(new RegExp(escRe(n), 'gi'), '[name]');
        n.split(/\s+/).forEach(function (w) { if (w.length >= 3 && !COMMON.test(w)) out = out.replace(new RegExp('\\b' + escRe(w) + '\\b', 'gi'), '[name]'); });
      });
    out = out
      .replace(/"[^"]*"|\u201c[^\u201d]*\u201d/g, '"[text]"')
      .replace(/'([^']*)'/g, function (all, inner) { return /^[A-Za-z_$][\w$.]{0,40}$/.test(inner) ? all : "'[text]'"; });
    return out.replace(/\s+/g, ' ').trim().slice(0, max || REP.m);
  }
  /** Pure: the app's own stack frames, as "function (file.js:line)", at most 6, other sites' frames left out. */
  function stackOf(stack, origin, names) {
    var lines = String(stack || '').split('\n'), out = [];
    for (var i = 0; i < lines.length && out.length < REP.frames; i++) {
      var l = lines[i], m = l.match(/(https?:\/\/[^\s)]+?):(\d+):(\d+)/);
      if (!m) continue;
      var file = fileOf(m[1], origin);
      if (!file) continue;
      var fn = (l.match(/at\s+([A-Za-z0-9_$.<>]+)\s+\(/) || l.match(/^\s*([A-Za-z0-9_$.<>]+)@/) || [])[1] || '';
      out.push((fn ? fn + ' ' : '') + '(' + file + ':' + m[2] + ')');
    }
    return clean(out.join('\n').replace(/\n/g, ' | '), names, REP.st).replace(/ \| /g, '\n');
  }
  /** Pure: the browser family and system, never the full user-agent ("Chrome 120 · Android"). */
  function browserOf(ua) {
    ua = String(ua || '');
    var b = /Edg\/(\d+)/.exec(ua) ? 'Edge ' + /Edg\/(\d+)/.exec(ua)[1]
      : /SamsungBrowser\/(\d+)/.exec(ua) ? 'Samsung ' + /SamsungBrowser\/(\d+)/.exec(ua)[1]
      : /(?:Chrome|CriOS)\/(\d+)/.exec(ua) ? 'Chrome ' + /(?:Chrome|CriOS)\/(\d+)/.exec(ua)[1]
      : /(?:Firefox|FxiOS)\/(\d+)/.exec(ua) ? 'Firefox ' + /(?:Firefox|FxiOS)\/(\d+)/.exec(ua)[1]
      : /Version\/(\d+)[\d.]* .*Safari/.exec(ua) ? 'Safari ' + /Version\/(\d+)/.exec(ua)[1] : 'Other';
    var os = /Android/.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'Other';
    return (b + ' \u00b7 ' + os).slice(0, 40);
  }
  /** Pure: the report the phone sends for an entry (fields as firestore.rules errorReports allows). */
  function reportOf(e, o) {
    o = o || {};
    return { m: clean(e.m, o.names, REP.m) || 'Error', f: String(e.f || '').slice(0, 80), st: stackOf(o.stack, o.origin, o.names),
      s: String(e.s || '').slice(0, 30), b: String(e.b || '').slice(0, 40), br: browserOf(o.ua), n: Math.max(1, Math.min(9999, Math.round(Number(e.n) || 1))) };
  }
  /** UTC day as the rules write it ("2026-12-24" → "2026-12-24", "2027-01-05" → "2027-1-5"). */
  function utcDay(t) { var d = new Date(t); return d.getUTCFullYear() + '-' + (d.getUTCMonth() + 1) + '-' + d.getUTCDate(); }
  /**
   * Send one report: in one batch with this account's errorGate entry (the day's count, and this report's id).
   * Resolves true when sent, false when today's 20 are used. serverTime: FieldValue.serverTimestamp().
   */
  function send(db, uid, rep, serverTime, nowMs) {
    var gate = db.doc('errorGate/' + uid), ref = db.collection('errorReports').doc();
    var own = function (go) { return typeof OOT_DB_GUARD === 'object' ? OOT_DB_GUARD.background(go) : go(); };   // the app's own record, not something the person did (js/oot-db-guard.js)
    return own(function () { return gate.get(); }).then(function (g) {
      var day = utcDay(nowMs || Date.now()), cur = g.exists ? (g.data() || {}) : null;
      var c = cur && cur.d === day ? (Number(cur.c) || 0) + 1 : 1;
      if (c > REP.perDay) return false;
      var b = db.batch();
      b.set(ref, Object.assign({}, rep, { at: serverTime }));
      b.set(gate, { d: day, c: c, last: ref.id });
      return own(function () { return b.commit(); }).then(function () { return true; });
    });
  }

  var api = { KEY: KEY, MAX: MAX, REP: REP, entry: entry, add: add, lines: lines, appendTo: appendTo, scrub: scrub,
    clean: clean, stackOf: stackOf, browserOf: browserOf, reportOf: reportOf, utcDay: utcDay, send: send };

  if (typeof window !== 'undefined' && root === window) {
    var store = function () { try { return JSON.parse(localStorage.getItem(KEY) || '[]') || []; } catch (x) { return []; } };
    var save = function (l) { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch (x) {} };
    var TABS = { home: 'Home', cal: 'Calendar', songs: 'Songs', sets: 'Setlists', chat: 'Chat', band: 'Mates', pay: 'Pay' };
    var screen = function () { try { var on = document.querySelector('.sc.on'), id = on ? on.id.replace(/^sc-/, '') : ''; return TABS[id] || id; } catch (x) { return ''; } };
    // ERROR-REPORTS: names this phone knows (scrubbed from reports), and the automatic send.
    var known = function () {
      var out = [];
      try { (root.members || []).forEach(function (m) { if (m && m.name) out.push(m.name); }); } catch (x) {}
      try { var O = root.OOT_ONB; if (O && O.user) out.push(O.user.displayName, O.user.email); if (O && O.bands) O.bands.forEach(function (b) { out.push(b && b.name); }); } catch (x) {}
      try { if (typeof root._ootBandName === 'function') out.push(root._ootBandName()); } catch (x) {}
      return out.filter(Boolean);
    };
    // One send at a time: each reads and bumps the daily count, so two at once would collide (the rules refuse one).
    var sent = {}, sentN = 0, chain = Promise.resolve();
    var queue = function (e, stack) {
      try {
        var key = e.m + '|' + e.f;
        if (sent[key] || sentN >= REP.perLoad) return;
        var fb = root.firebase, user = fb && fb.apps && fb.apps.length && fb.auth().currentUser;
        if (!user) return;
        sent[key] = true; sentN++;
        var rep = reportOf(e, { stack: stack, origin: location.origin, ua: navigator.userAgent, names: known() });
        // A moment's wait: the same error repeating straight away is counted in this one report.
        setTimeout(function () {
          chain = chain.then(function () {
            var last = store()[store().length - 1];
            if (last && last.m + '|' + last.f === key) rep.n = Math.max(rep.n, Math.min(9999, last.n || 1));
            return send(fb.firestore(), user.uid, rep, fb.firestore.FieldValue.serverTimestamp()).then(function (ok) { api.lastSent = ok ? rep : null; });
          }).catch(function () {});
        }, 1500);
      } catch (x) {}
    };
    var note = function (p, stack) {
      try {
        p.screen = screen(); p.at = Date.now(); p.build = root.OOT_APP_BUILD || '';
        var e = entry(p, location.origin);
        if (e) { save(add(store(), e)); queue(e, stack); }
      } catch (x) {}
    };
    root.addEventListener('error', function (ev) {
      if (!ev || ev.target !== root) return;   // a missing image is not an app error
      note({ message: ev.message || (ev.error && ev.error.message), source: ev.filename, line: ev.lineno }, ev.error && ev.error.stack);
    });
    root.addEventListener('unhandledrejection', function (ev) {
      var r = ev && ev.reason, msg = r && (r.message || r.code) ? String(r.message || r.code) : String(r || '');
      if (/permission|insufficient|unavailable|offline|network/i.test(msg)) return;   // connection and access notices are shown on screen already
      var stack = r && r.stack ? String(r.stack) : '';
      var m = stack.match(/(https?:\/\/[^\s)]+?):(\d+):\d+/);
      note({ message: 'Unhandled: ' + msg, source: m ? m[1] : '', line: m ? Number(m[2]) : 0 }, stack);
    });
    api.list = store;
    api.clear = function () { save([]); };
    api.record = note;
  }
  root.OOT_ERROR_LOG = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
