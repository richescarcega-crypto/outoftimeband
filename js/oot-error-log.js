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
 */
(function (root) {
  var KEY = 'oot_err_log', MAX = 8, MSG = 160;
  var IGNORE = /ResizeObserver loop|^Script error\.?$|chrome-extension:|moz-extension:|safari-extension:/i;

  function scrub(s) {
    return String(s == null ? '' : s)
      .replace(/[^\s@]+@[^\s@]+\.[a-z]{2,}/gi, '[email]')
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

  var api = { KEY: KEY, MAX: MAX, entry: entry, add: add, lines: lines, appendTo: appendTo, scrub: scrub };

  if (typeof window !== 'undefined' && root === window) {
    var store = function () { try { return JSON.parse(localStorage.getItem(KEY) || '[]') || []; } catch (x) { return []; } };
    var save = function (l) { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch (x) {} };
    var TABS = { home: 'Home', cal: 'Calendar', songs: 'Songs', sets: 'Setlists', chat: 'Chat', band: 'Mates', pay: 'Pay' };
    var screen = function () { try { var on = document.querySelector('.sc.on'), id = on ? on.id.replace(/^sc-/, '') : ''; return TABS[id] || id; } catch (x) { return ''; } };
    var note = function (p) {
      try {
        p.screen = screen(); p.at = Date.now(); p.build = root.OOT_APP_BUILD || '';
        var e = entry(p, location.origin);
        if (e) save(add(store(), e));
      } catch (x) {}
    };
    root.addEventListener('error', function (ev) {
      if (!ev || ev.target !== root) return;   // a missing image is not an app error
      note({ message: ev.message || (ev.error && ev.error.message), source: ev.filename, line: ev.lineno });
    });
    root.addEventListener('unhandledrejection', function (ev) {
      var r = ev && ev.reason, msg = r && (r.message || r.code) ? String(r.message || r.code) : String(r || '');
      if (/permission|insufficient|unavailable|offline|network/i.test(msg)) return;   // connection and access notices are shown on screen already
      var stack = r && r.stack ? String(r.stack) : '';
      var m = stack.match(/(https?:\/\/[^\s)]+?):(\d+):\d+/);
      note({ message: 'Unhandled: ' + msg, source: m ? m[1] : '', line: m ? Number(m[2]) : 0 });
    });
    api.list = store;
    api.clear = function () { save([]); };
    api.record = note;
  }
  root.OOT_ERROR_LOG = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
