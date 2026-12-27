/**
 * OOT_SETLIST_PUBLISH — a working setlist vs the published one musicians are expected to play.
 *
 * Published versions are write-once: bands/{b}/setlistPubs/{setlistId}__r{rev}
 *   { setlistId, gigId, rev, name, songs:[{id, libId, t, k, d, divider}], summary:[...], by, byName, at }
 * Set breaks and the encore are divider rows in the setlist ({ divider:true, t:'Set 2' | 'Encore' }).
 * summarize() describes a revision in musician language; stage() lays out a print/phone export
 * with the band, gig, date and revision on every page.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_SETLIST_PUBLISH = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  function str(v) { return v == null ? '' : String(v).replace(/\s+/g, ' ').trim(); }
  function isDivider(s) { return !!(s && (s.divider === true)); }
  function keyOf(s) { return String(s.libId != null && s.libId !== '' ? 'lib:' + s.libId : 'id:' + s.id); }
  /** The fields musicians play from (no notes: those are looked up live, with their own privacy). */
  function snapshot(songs) {
    return (songs || []).map(function (s) {
      var o = { id: String(s.id), t: str(s.t), k: str(s.k), d: str(s.d) };
      if (s.libId != null && s.libId !== '') o.libId = String(s.libId);
      if (isDivider(s)) o.divider = true;
      return o;
    });
  }
  /** Sections: [{ title, songs:[...] }]. The first section is "Set 1" when there are dividers. */
  function sections(songs) {
    var out = [], cur = null;
    (songs || []).forEach(function (s) {
      if (isDivider(s)) { cur = { title: str(s.t) || 'Set break', songs: [] }; out.push(cur); return; }
      if (!cur) { cur = { title: '', songs: [] }; out.push(cur); }
      cur.songs.push(s);
    });
    if (out.length > 1 && !out[0].title) out[0].title = 'Set 1';
    return out.filter(function (sec) { return sec.songs.length || sec.title; });
  }
  /** Longest increasing subsequence: { index: true } for the positions in it. */
  function lis(a) {
    var n = a.length, len = new Array(n), prev = new Array(n), best = -1;
    for (var i = 0; i < n; i++) {
      len[i] = 1; prev[i] = -1;
      for (var j = 0; j < i; j++) if (a[j] < a[i] && len[j] + 1 > len[i]) { len[i] = len[j] + 1; prev[i] = j; }
      if (best < 0 || len[i] > len[best]) best = i;
    }
    var keep = {}; for (var k = best; k >= 0; k = prev[k]) keep[k] = true;
    return keep;
  }
  function ordinal(n) { return n === 1 ? 'the opener' : 'number ' + n; }
  /**
   * Musician-language summary of what changed between two published versions:
   * "Last Call moved to the opener", "Valerie changed from G to A", "Encore removed",
   * "Added Harbor Static (Set 2)", "Removed Midnight Ferry".
   */
  function summarize(prev, next) {
    prev = prev || []; next = next || [];
    if (!prev.length) return ['First published version: ' + next.filter(function (s) { return !isDivider(s); }).length + ' songs'];
    var out = [];
    var pSongs = prev.filter(function (s) { return !isDivider(s); }), nSongs = next.filter(function (s) { return !isDivider(s); });
    var pIdx = {}, nIdx = {};
    pSongs.forEach(function (s, i) { pIdx[keyOf(s)] = { s: s, i: i }; });
    nSongs.forEach(function (s, i) { nIdx[keyOf(s)] = { s: s, i: i }; });
    var pDiv = prev.filter(isDivider).map(function (s) { return str(s.t); }), nDiv = next.filter(isDivider).map(function (s) { return str(s.t); });
    pDiv.forEach(function (t) { if (nDiv.indexOf(t) < 0) out.push(t + ' removed'); });
    nDiv.forEach(function (t) { if (pDiv.indexOf(t) < 0) out.push(t + ' added'); });
    // Removed / added songs.
    pSongs.forEach(function (s) { if (!nIdx[keyOf(s)]) out.push('Removed ' + s.t); });
    nSongs.forEach(function (s, i) { if (!pIdx[keyOf(s)]) out.push('Added ' + s.t + ' (' + ordinal(i + 1) + ')'); });
    // Moves: songs whose position among the songs both versions share changed (not caused by additions/removals alone).
    var commonP = pSongs.filter(function (s) { return nIdx[keyOf(s)]; }).map(keyOf);
    var commonN = nSongs.filter(function (s) { return pIdx[keyOf(s)]; }).map(keyOf);
    // Songs that moved = those outside the longest run still in their old relative order.
    var seq = commonN.map(function (k) { return commonP.indexOf(k); });
    var keep = lis(seq);
    var moved = {};
    commonN.forEach(function (k, i) { if (!keep[i]) moved[k] = true; });
    Object.keys(moved).forEach(function (k) {
      var i = nIdx[k].i;
      out.push(nIdx[k].s.t + ' moved to ' + (i === 0 ? 'the opener' : (i === nSongs.length - 1 ? 'the closer' : ordinal(i + 1))));
    });
    // Key changes.
    nSongs.forEach(function (s) {
      var p = pIdx[keyOf(s)];
      if (p && str(p.s.k) !== str(s.k)) out.push(s.t + ' changed from ' + (str(p.s.k) || 'no key') + ' to ' + (str(s.k) || 'no key'));
    });
    return out.length ? out : ['No changes to songs, order or keys'];
  }
  function sameSongs(a, b) { return JSON.stringify(snapshot(a)) === JSON.stringify(snapshot(b)); }

  /**
   * Stage setlist layout (pure). opts: { band, gig, date, revLabel, format:'print'|'phone',
   *   include:{ keys, tempos, timings, bandNotes, myCues }, lookup(song) -> { key, bpm, dur, bandNote, myCue } }
   * Returns pages: [{ lines:[{kind:'header'|'section'|'song'|'note'|'cue', text, sub}] }], with a page break
   * before a section that wouldn't fit and every page carrying the header and "Page n of N".
   * STAGE-WRAP (Dec 27): opts.span(row) → 2 for a song whose title needs two lines on the page (the drawing measures
   * it); that song takes two rows ("span": 2), so a long title wraps instead of being cut ("Don't Stop Beli…").
   */
  function stage(songs, opts) {
    opts = opts || {};
    var inc = opts.include || {};
    var perPage = opts.format === 'phone' ? 14 : 22;     // rows per page at legible sizes
    var rows = [];
    var n = 0;
    sections(songs).forEach(function (sec) {
      if (sec.title) rows.push({ kind: 'section', text: sec.title.toUpperCase() });
      sec.songs.forEach(function (s) {
        n++;
        var l = (opts.lookup ? opts.lookup(s) : {}) || {};
        var sub = [];
        if (inc.keys && (s.k || l.key)) sub.push(s.k || l.key);
        if (inc.tempos && l.bpm) sub.push(l.bpm + ' bpm');
        if (inc.timings && (l.dur || s.d)) sub.push(l.dur || s.d);
        var row = { kind: 'song', num: n, text: str(s.t), sub: sub.join(' · ') };
        if (opts.span && opts.span(row) > 1) row.span = 2;
        rows.push(row);
        if (inc.bandNotes && l.bandNote) rows.push({ kind: 'note', text: str(l.bandNote) });
        if (inc.myCues && l.myCue) rows.push({ kind: 'cue', text: str(l.myCue) });
      });
    });
    var pages = [], cur = [], used = 0, section = '';
    var size = function (r) { return r && r.span > 1 ? r.span : 1; };
    rows.forEach(function (r, i) {
      // Keep a section title with its first song; keep notes with their song; a set that runs
      // onto the next page is labelled "(continued)" there.
      var needs = r.kind === 'section' ? 1 + size(rows[i + 1]) : size(r);
      if (used + needs > perPage && (r.kind === 'section' || r.kind === 'song')) {
        pages.push(cur); cur = []; used = 0;
        if (r.kind === 'song' && section) { cur.push({ kind: 'section', text: section + ' (CONTINUED)', continued: true }); used = 1; }
      }
      if (r.kind === 'section') section = r.text;
      cur.push(r); used += size(r);
    });
    if (cur.length || !pages.length) pages.push(cur);
    var header = [str(opts.band), str(opts.gig), str(opts.date)].filter(Boolean).join(' · ');
    return pages.map(function (p, i) { return { header: header, revLabel: str(opts.revLabel), page: i + 1, pages: pages.length, rows: p }; });
  }
  /** Plain text (phone / text message). Personal cues only when asked (my copy). */
  function text(songs, opts) {
    var pages = stage(songs, Object.assign({}, opts, { format: 'phone' }));
    var out = [pages[0].header, pages[0].revLabel, ''];
    pages.forEach(function (p) { p.rows.forEach(function (r) {
      if (r.kind === 'section') out.push('', '— ' + r.text + ' —');
      else if (r.kind === 'song') out.push(r.num + '. ' + r.text + (r.sub ? '  [' + r.sub + ']' : ''));
      else if (r.kind === 'note') out.push('   ' + r.text);
      else if (r.kind === 'cue') out.push('   (my cue) ' + r.text);
    }); });
    return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }
  function csvCell(v) { v = String(v == null ? '' : v); if (/^[=+\-@]/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  /** Spreadsheet: one row per song with its section; revision in the first rows. */
  function csv(songs, opts) {
    var lines = [['Band', opts.band], ['Gig', opts.gig], ['Date', opts.date], ['Version', opts.revLabel], [], ['#', 'Section', 'Song', 'Key', 'BPM', 'Time', 'Band note']];
    var n = 0;
    sections(songs).forEach(function (sec) { sec.songs.forEach(function (s) {
      n++; var l = (opts.lookup ? opts.lookup(s) : {}) || {};
      lines.push([n, sec.title, s.t, s.k || l.key || '', l.bpm || '', l.dur || s.d || '', (opts.include && opts.include.bandNotes) ? (l.bandNote || '') : '']);
    }); });
    return lines.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n') + '\r\n';
  }
  return { snapshot: snapshot, sections: sections, summarize: summarize, sameSongs: sameSongs, stage: stage, text: text, csv: csv, isDivider: isDivider };
});
