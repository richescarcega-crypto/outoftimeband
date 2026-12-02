/**
 * Chat search and Shared items (private bands). Pure helpers; the app reads the messages the signed-in musician
 * may see (the band chat and their own direct threads — the rules allow nothing else) and passes them here.
 * Browser global window.OOT_CHAT_SEARCH; also a CommonJS module for tests.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_CHAT_SEARCH = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  function str(v) { return v == null ? '' : String(v); }
  /** Lower case, accents off, curly quotes straight: "Café" matches "cafe", "Don’t" matches "don't". */
  function norm(t) {
    var s = str(t).toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
    try { s = s.normalize('NFD').replace(/[̀-ͯ]/g, ''); } catch (e) {}
    return s;
  }
  function words(q) { return norm(q).split(/\s+/).filter(Boolean); }
  /** Every word of the query appears in the text (any order). */
  function matches(text, q) {
    var w = words(q); if (!w.length) return false;
    var t = norm(text);
    return w.every(function (x) { return t.indexOf(x) >= 0; });
  }
  /** A short piece of the text around the first word found: { before, hit, after } (for <mark>). */
  function snippet(text, q, width) {
    width = width || 90;
    var t = str(text).replace(/\s+/g, ' ').trim(), n = norm(t), w = words(q);
    var at = -1, len = 0;
    w.forEach(function (x) { var i = n.indexOf(x); if (i >= 0 && (at < 0 || i < at)) { at = i; len = x.length; } });
    if (at < 0) return { before: t.slice(0, width), hit: '', after: t.length > width ? '…' : '' };
    var start = Math.max(0, at - Math.floor((width - len) / 2)), end = Math.min(t.length, start + width);
    return { before: (start > 0 ? '…' : '') + t.slice(start, at), hit: t.slice(at, at + len), after: t.slice(at + len, end) + (end < t.length ? '…' : '') };
  }
  function linksIn(text) { return (str(text).match(/https?:\/\/[^\s<>"')]+/g) || []).map(function (u) { return u.replace(/[.,;:!?]+$/, ''); }); }
  /** What a shared message is: setlist · setlists · flyer · songs · schedule · link · '' (an ordinary message). */
  function sharedKind(m) {
    var t = str(m && m.shareType);
    if (/^setlist:/.test(t)) return 'setlist';
    if (t === 'setlists') return 'setlists';
    if (/^flyer:/.test(t)) return 'flyer';
    if (t === 'songs') return 'songs';
    if (t === 'schedule' || t === 'events') return 'schedule';
    if (linksIn(m && m.txt).length) return 'link';
    return '';
  }
  function tsMs(m) {
    var ts = m && m.ts;
    if (ts && typeof ts.toMillis === 'function') return ts.toMillis();
    if (ts && typeof ts.seconds === 'number') return ts.seconds * 1000;
    if (ts && typeof ts.__ts === 'number') return ts.__ts;
    return Number(ts || (m && m.createdAt) || 0);
  }
  /** Newest first: [{ m, thread }] for the query (all words, any order). */
  function search(rows, q, limit) {
    return (rows || []).filter(function (r) { return matches(r.m.txt, q) || matches(r.m.exportFilename || '', q); })
      .sort(function (a, b) { return tsMs(b.m) - tsMs(a.m); }).slice(0, limit || 60);
  }
  /** Shared items, newest first, grouped by kind: { setlist:[...], flyer:[...], link:[...], other:[...] }. */
  function shared(rows) {
    var g = { setlist: [], flyer: [], link: [], other: [] };
    (rows || []).slice().sort(function (a, b) { return tsMs(b.m) - tsMs(a.m); }).forEach(function (r) {
      var k = sharedKind(r.m); if (!k) return;
      (k === 'setlist' || k === 'setlists' ? g.setlist : k === 'flyer' ? g.flyer : k === 'link' ? g.link : g.other).push(Object.assign({ kind: k, links: linksIn(r.m.txt) }, r));
    });
    return g;
  }
  return { norm: norm, matches: matches, snippet: snippet, linksIn: linksIn, sharedKind: sharedKind, tsMs: tsMs, search: search, shared: shared };
});
