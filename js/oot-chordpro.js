/**
 * OOT_CHORDPRO (STAGE-LYRICS-CHORDPRO, Rich Dec 24: "I use Songbook by Linkesoft"). Reads a ChordPro song (.cho,
 * .chopro, .chordpro, .pro, .crd, or a .txt with ChordPro in it) into the band's lyrics parts (js/oot-lyrics.js).
 * Pure: no screens, no storage (unit-tested in test/stage-lyrics.unit.test.mjs).
 *
 *  parse(text) -> { meta: { title, artist, key, tempo, time, capo }, parts: [...], stats, ignored, chordPro }
 *  split(text) -> [text, …]   one per song ({new_song} / {ns} separate songs in one file)
 *  looksLike(text) -> bool    ChordPro directives or chords in brackets (the editor offers the import on a paste)
 *
 * What maps to what:
 *  - {title:} {t:}, {artist:} (or {subtitle:} {st:} when there's no artist), {key:}, {tempo:} (30–300 BPM), {time:}
 *    (n/d, e.g. 3/4), {capo:} (shown in the preview only).
 *  - Sections: {start_of_chorus}/{soc} … {end_of_chorus}/{eoc}, {sov}/{eov} verse, {sob}/{eob} bridge, any other
 *    {start_of_x}; a label from the argument ({soc: Chorus 2}) or label="…". Tab and grid sections are left out.
 *    {chorus} repeats the last chorus. Outside sections a blank line starts a new part, and "Verse 2:" or [Chorus]
 *    lines are labels, as when lyrics are pasted.
 *  - Performer notes: {comment:}/{c:}, {comment_italic:}/{ci:} (italic), {comment_box:}/{cb:} and {highlight:}
 *    (highlighted). A comment that is only a part name ({c: Chorus}) names the part that follows it, or repeats that
 *    part when nothing follows ({c: Chorus} again later), or is an instrumental part ({c: Guitar solo}).
 *  - Formatting, per line: <b>/<strong> bold; <i>/<em> italic; highlighted with <mark>, <span background=…>,
 *    <highlight>, or Songbook's {soh}…{eoh}. A line with any bold or highlighted words is shown bold or highlighted.
 *  - Chords [G] are taken out of the words and kept, line by line, for the later chords-with-transpose feature.
 *    A part with only chords (an intro riff) becomes an instrumental part.
 *  - # lines (ChordPro's own comments) and other directives ({define}, {columns}, {textsize} …) are skipped and counted.
 * Plain text out: tags are removed, never rendered (SAFE-TEXT).
 */
(function (root) {
  'use strict';
  var L = root.OOT_LYRICS || (typeof require === 'function' ? require('./oot-lyrics.js') : null);

  var RE_DIR = /^\s*\{\s*([a-zA-Z_][\w-]*)\s*(?::\s*([\s\S]*?)|\s+([\s\S]*?))?\s*\}\s*$/;
  var RE_CHORD = /^\s*(?:N\.?C\.?|[A-G](?:#|b|♯|♭)?(?:maj|min|dim|aug|sus|add|m|M|°|ø|\+|-|\d|\(|\)|#|b|\/)*(?:\/[A-G](?:#|b)?)?\*?)\s*$/;
  var EXT = /\.(cho|chopro|chordpro|pro|crd|txt)$/i;
  var SECTION = { soc: 'chorus', sov: 'verse', sob: 'bridge', sot: 'tab', sog: 'grid' };
  var END = { eoc: 'chorus', eov: 'verse', eob: 'bridge', eot: 'tab', eog: 'grid' };
  var COMMENT = { comment: '', c: '', comment_italic: 'i', ci: 'i', comment_box: 'h', cb: 'h', highlight: 'h' };
  var META = { title: 'title', t: 'title', artist: 'artist', subtitle: 'subtitle', st: 'subtitle', key: 'key', tempo: 'tempo', time: 'time', capo: 'capo' };
  var KNOWN = /^(title|t|subtitle|st|artist|key|tempo|time|capo|comment|c|ci|cb|comment_italic|comment_box|highlight|chorus|start_of_\w+|end_of_\w+|so[cvbtg]|eo[cvbtg]|new_song|ns|album|composer|lyricist|year|duration|define|columns|col|new_page|np|textfont|textsize|chordfont|chordsize)$/i;

  function str(v) { return v == null ? '' : String(v); }
  function cap(s) { s = str(s).trim(); return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function norm(s) { return str(s).toLowerCase().replace(/\s+/g, ' ').replace(/[^a-z0-9 ]/g, '').trim(); }
  function isChord(s) { return RE_CHORD.test(str(s).replace(/^\*/, '')); }

  /** One line of a song → { text, chords (the line as written, when it has chords), fmt, chordOnly }. */
  function lyricLine(raw) {
    var line = str(raw);
    var hasChords = false;
    var fmt = '';
    var bold = /<\s*(b|strong)\b[^>]*>/i.test(line);
    var hi = /<\s*(mark|highlight)\b[^>]*>|<\s*span\b[^>]*background\s*=/i.test(line) || /\{\s*soh\s*\}/i.test(line);
    var it = /<\s*(i|em)\b[^>]*>/i.test(line);
    if (bold) fmt += 'b';
    if (hi) fmt += 'h';
    if (it) fmt += 'i';
    var keep = line.replace(/\{\s*(soh|eoh)\s*\}/gi, '').replace(/<\/?[a-zA-Z][^>]*>/g, '');
    var text = keep.replace(/\[([^\]]*)\]/g, function (m, c) { hasChords = true; return ''; });
    text = text.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
    return { text: text, chords: hasChords ? keep.replace(/\s+$/, '') : '', fmt: text ? fmt : '', chordOnly: hasChords && !text };
  }

  function labelArg(arg) {
    arg = str(arg).trim();
    var m = arg.match(/label\s*=\s*"([^"]*)"/i) || arg.match(/label\s*=\s*'([^']*)'/i);
    return (m ? m[1] : arg).trim();
  }

  /** Songs in one file: {new_song} / {ns} start the next one. */
  function split(text) {
    var out = [], cur = [];
    str(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n').forEach(function (l) {
      var m = l.match(RE_DIR);
      if (m && /^(new_song|ns)$/i.test(m[1])) { if (cur.join('').trim()) out.push(cur.join('\n')); cur = []; return; }
      cur.push(l);
    });
    if (cur.join('').trim()) out.push(cur.join('\n'));
    return out;
  }

  function looksLike(text) {
    var t = str(text), dirs = 0, chords = 0;
    t.split(/\r?\n/).forEach(function (l) {
      var m = l.match(RE_DIR); if (m && KNOWN.test(m[1])) dirs++;
      (l.match(/\[([^\]]{1,12})\]/g) || []).forEach(function (b) { if (isChord(b.slice(1, -1))) chords++; });
    });
    return dirs >= 1 || chords >= 3;
  }

  function parse(text) {
    var rows = str(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
    var meta = {}, parts = [], ignored = {}, stats = { chords: 0, notes: 0, skipped: 0 };
    var sec = null, cur = null, pending = [];
    var counts = { verse: 0 };

    function block(label, kind, extra) {
      return Object.assign({ label: label || '', kind: kind || '', lines: [], chords: [], fmt: [], notes: pending.splice(0), chordLines: [], labelled: !!label, times: 1 }, extra || {});
    }
    function findPart(label) {
      var n = norm(label);
      for (var i = parts.length - 1; i >= 0; i--) if (!parts[i].inst && norm(parts[i].label) === n) return parts[i];
      return null;
    }
    function lastChorus() {
      for (var i = parts.length - 1; i >= 0; i--) if (!parts[i].inst && (parts[i]._kind === 'chorus' || /chorus/i.test(parts[i].label))) return parts[i];
      return null;
    }
    function repeatOf(p, label) {
      var c = L.copyPart(p); c.label = label || p.label; c._kind = p._kind; delete c.notes;
      return c;
    }
    function push(p) { if (parts.length < (L.MAX_PARTS || 80)) parts.push(p); }
    function flush() {
      var b = cur; cur = null;
      if (!b || b.kind === 'tab' || b.kind === 'grid') { if (b && b.notes.length) pending = b.notes.concat(pending); return; }
      if (b.lines.length) {
        var p = { label: b.label, lines: b.lines, _kind: b.kind, _auto: !b.labelled };
        if (b.times > 1) p.times = b.times;
        if (b.fmt.some(Boolean)) p.fmt = b.fmt;
        if (b.chords.some(Boolean)) p.chords = b.chords;
        if (b.notes.length) p.notes = b.notes;
        push(p);
        return;
      }
      if (b.labelled) {
        var same = b.repeat || b.fromComment || b.fromLabel ? findPart(b.label) : null;
        if (same) { var r = repeatOf(same, b.label); if (b.times > 1) r.times = b.times; if (b.notes.length) r.notes = b.notes; push(r); return; }
        var inst = { label: b.label, lines: [], inst: true, _kind: b.kind };
        if (b.chordLines.length) inst.chords = b.chordLines;
        if (b.notes.length) inst.notes = b.notes;
        push(inst);
        return;
      }
      if (b.chordLines.length) {
        var ip = { label: parts.length ? 'Instrumental' : 'Intro', lines: [], inst: true, chords: b.chordLines };
        if (b.notes.length) ip.notes = b.notes;
        push(ip);
        return;
      }
      if (b.notes.length) pending = b.notes.concat(pending);
    }
    function note(textN, style) {
      var t = str(textN).replace(/<\/?[a-zA-Z][^>]*>/g, '').trim();
      if (!t) return;
      stats.notes++;
      var n = { at: cur ? cur.lines.length : 0, text: t };
      if (style) n.s = style;
      if (cur) cur.notes.push(n); else pending.push(n);
    }

    rows.forEach(function (raw) {
      if (/^\s*#/.test(raw)) return;   // ChordPro's own comment lines
      var m = raw.match(RE_DIR);
      if (m) {
        var name = m[1].toLowerCase(), arg = str(m[2] != null ? m[2] : m[3]).trim();
        if (META[name]) { if (arg && !meta[META[name]]) meta[META[name]] = arg; return; }
        if (Object.prototype.hasOwnProperty.call(COMMENT, name)) {
          var lab = !sec && L.labelOf ? L.labelOf(arg) : null;
          if (lab && !lab.rest) {
            flush();
            cur = block(lab.label, '', { times: lab.times || 1, repeat: !!lab.repeat, fromComment: true });
            return;
          }
          note(arg, COMMENT[name]);
          return;
        }
        var so = name.match(/^start_of_(\w+)$/), eo = name.match(/^end_of_(\w+)$/);
        if (SECTION[name] || so) {
          flush();
          var kind = SECTION[name] || so[1].toLowerCase();
          var given = labelArg(arg), gl = given && L.labelOf ? L.labelOf(given) : null;
          sec = { kind: kind };
          cur = block(gl ? gl.label : cap(given), kind, { times: gl && gl.times > 1 ? gl.times : 1 });
          if (kind === 'tab' || kind === 'grid') stats.skipped++;
          return;
        }
        if (END[name] || eo) { flush(); sec = null; return; }
        if (name === 'chorus') {
          flush();
          var ch = lastChorus();
          if (ch) push(repeatOf(ch, labelArg(arg) || ch.label));
          return;
        }
        if (name === 'new_song' || name === 'ns') return;
        ignored[name] = (ignored[name] || 0) + 1;
        return;
      }
      if (sec && (sec.kind === 'tab' || sec.kind === 'grid')) return;
      // "[Chorus]" or "[Verse 2] x2" alone on a line is a part name, not a chord.
      var bl = raw.match(/^\s*\[([^\]]+)\]\s*(?:\(?\s*[x×]\s*\d\s*\)?)?\s*$/);
      if (bl && !isChord(bl[1]) && L.labelOf && L.labelOf(raw)) {
        flush();
        var lb2 = L.labelOf(raw);
        cur = block(lb2.label, sec ? sec.kind : '', { times: lb2.times || 1, repeat: !!lb2.repeat, fromLabel: true });
        return;
      }
      var ln = lyricLine(raw);
      if (!ln.text && !ln.chordOnly) {   // a blank line
        if (!sec) flush();
        return;
      }
      if (ln.chordOnly) {
        stats.chords += (raw.match(/\[[^\]]*\]/g) || []).length;
        if (!cur) cur = block('', '');
        cur.chordLines.push(ln.chords);
        return;
      }
      // "[Chorus]" or "Verse 2:" outside a section, with no chords in it: a label, as in pasted lyrics.
      if (!sec && !ln.chords && L.labelOf) {
        var lb = L.labelOf(raw.replace(/<\/?[a-zA-Z][^>]*>/g, ''));
        if (lb) {
          flush();
          cur = block(lb.label, '', { times: lb.times || 1, repeat: !!lb.repeat, fromLabel: true });
          if (lb.rest) { cur.lines.push(lb.rest.trim()); cur.chords.push(''); cur.fmt.push(''); }
          return;
        }
      }
      if (ln.chords) stats.chords += (ln.chords.match(/\[[^\]]*\]/g) || []).length;
      if (!cur) cur = block('', sec ? sec.kind : '');
      if (cur.lines.length < (L.MAX_LINES || 600)) { cur.lines.push(ln.text); cur.chords.push(ln.chords); cur.fmt.push(ln.fmt); }
    });
    flush();
    if (pending.length && parts.length) {   // notes after the last part
      var lp = parts[parts.length - 1];
      lp.notes = (lp.notes || []).concat(pending.map(function (n) { return Object.assign({}, n, { at: lp.lines.length }); }));
    }

    // Names for parts without one: a block sung twice is the Chorus; the rest are Verse 1, Verse 2… (as when pasting).
    var seen = {}, usedN = {};
    parts.forEach(function (p) { var mm = /^verse\s*(\d+)$/i.exec(p.label || ''); if (mm) usedN[Number(mm[1])] = 1; });
    parts.forEach(function (p) { if (p._auto) { var k = p.lines.map(norm).join('|'); seen[k] = (seen[k] || 0) + 1; } });
    parts.forEach(function (p) {
      if (p.label) return;
      if (p._kind === 'chorus') p.label = 'Chorus';
      else if (p._kind === 'bridge') p.label = 'Bridge';
      else if (p._kind && p._kind !== 'verse') p.label = cap(p._kind.replace(/_/g, ' '));
      else if (seen[p.lines.map(norm).join('|')] > 1) p.label = 'Chorus';
      else { do { counts.verse++; } while (usedN[counts.verse]); p.label = 'Verse ' + counts.verse; }
    });
    parts.forEach(function (p) { delete p._kind; delete p._auto; });

    var out = {};
    if (meta.title) out.title = meta.title.slice(0, 120);
    if (meta.artist || meta.subtitle) out.artist = str(meta.artist || meta.subtitle).slice(0, 120);
    if (meta.key) out.key = meta.key.replace(/\s+/g, '').slice(0, 8);
    var bpm = Math.round(parseFloat(meta.tempo));
    if (bpm >= 30 && bpm <= 300) out.tempo = bpm;
    var ts = str(meta.time).match(/^\s*(\d{1,2})\s*\/\s*(\d{1,2})\s*$/);
    if (ts && Number(ts[1]) > 0 && [2, 4, 8, 16].indexOf(Number(ts[2])) >= 0) out.time = Number(ts[1]) + '/' + Number(ts[2]);
    if (meta.capo) out.capo = str(meta.capo).slice(0, 4);
    return { meta: out, parts: parts, stats: stats, ignored: ignored, chordPro: looksLike(text) };
  }

  var api = { parse: parse, split: split, looksLike: looksLike, lyricLine: lyricLine, isChord: isChord, EXT: EXT,
    ACCEPT: '.cho,.chopro,.chordpro,.pro,.crd,.txt,text/plain' };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_CHORDPRO = api;
})(typeof self !== 'undefined' ? self : this);
