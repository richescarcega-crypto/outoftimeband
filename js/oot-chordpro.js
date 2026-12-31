/**
 * OOT_CHORDPRO (STAGE-LYRICS-CHORDPRO, Rich Dec 24: "I use Songbook by Linkesoft"). Reads a ChordPro song (.cho,
 * .chopro, .chordpro, .pro, .crd, or a .txt with ChordPro in it) into the band's lyrics parts (js/oot-lyrics.js).
 * Pure: no screens, no storage (unit-tested in test/stage-lyrics.unit.test.mjs).
 *
 *  parse(text) -> { meta: { title, artist, key, tempo, time, capo }, parts: [...], stats, ignored, left, chordPro }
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
 *  - IMPORT-WORDS (Dec 31): no sung word is lost. A line is one { } only when that { } is the whole line, so a line with
 *    a note at each end stays a line. Words in a { } the app doesn't know become a performer note; words in [ ] that are
 *    no chord stay in the line; {key change} and {time to breathe} are words, not the song's key or time. [RD] or [HH]
 *    alone on a line is a note, not a part. What isn't brought in is listed in `left` ([{ why, text }]) for the import
 *    page to say. Nothing is cut at a limit here: OOT_LYRICS_FILES.limits names it.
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

  // ChordPro's settings: about the page, the sound or the paperwork, never words to sing.
  var SETTING = /^(album|composer|lyricist|arranger|copyright|year|duration|sorttitle|sortartist|meta|tag|ccli|define|chord|chords|transpose|columns|col|colb|column_break|new_page|np|new_physical_page|npp|grid|g|no_grid|ng|diagrams|titles|pagetype|image|soh|eoh|(?:text|chord|tab|chorus|label|toc|title|footer|grid|comment|cb|ci|c|t|s)(?:font|size|colou?r)|x_[\w-]*|[\w]+-[\w-]+)$/i;
  var KEY_NAME = '(?:[A-H](?:#|b|♯|♭)?|do|re|mi|fa|sol|la|si)\\s*-?\\s*(?:minor|major|min|maj|moll|dur|mixolydian|dorian|lydian|phrygian|aeolian|ionian|locrian|m)?';
  var KEY_ONLY = new RegExp('^' + KEY_NAME + '$', 'i'), KEY_FIRST = new RegExp('^(?!(?:[A-H]|do|re|mi|fa|sol|la|si)\\s+(?!m|to\\b|capo)[a-z]{2})' + KEY_NAME + '(?![a-z]).*$', 'i');
  var RE_TAG = /<\/?(?:b|i|u|s|em|strong|strike|del|span|font|mark|highlight|sub|sup|small|big|tt|br|p|div|code|h[1-6]|a|img|script|style)(?:\s+[\w:-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))*\s*\/?>/gi;

  /** A line that is one { } and nothing else → its RE_DIR match, else null. "{c: HH} Harbor lights {STOP}" is a sung line. */
  function dirOf(raw) {
    var t = str(raw).trim(), d = 0;
    if (t.charAt(0) !== '{' || t.charAt(t.length - 1) !== '}') return null;
    for (var i = 0; i < t.length; i++) {
      if (t.charAt(i) === '{') d++;
      else if (t.charAt(i) === '}' && --d === 0 && i < t.length - 1) return null;
    }
    return t.match(RE_DIR);
  }
  /** "{soc}{c: softly}": several directives on one line and nothing else are read as lines of their own. */
  function lineOut(raw) {
    var bits = /^\s*(?:\{[^{}]*\}\s*){2,}$/.test(raw) ? raw.match(/\{[^{}]*\}/g) : null;
    return bits && bits.every(function (b) { var m = b.match(RE_DIR); return m && KNOWN.test(m[1]); }) ? bits : [raw];
  }
  /** Which chord names a song uses besides letters: Do Re Mi, or I IV V (else [La] and [I] are words to sing). */
  var RE_SOLFEGE = /^(?:Do|Re|Mi|Fa|Sol|La|Si)(?:#|b|m|maj|min|dim|aug|sus|add|\d|\/)*$/, RE_ROMAN = /^[#b]?(?:IV|VI{0,2}|I{1,3}|iv|vi{0,2}|i{1,3})(?:°|ø|\+|m|maj|dim|sus|\d)*$/;
  function namesIn(text) {
    var so = {}, ro = {};
    (str(text).match(/\[[^\]]*\]/g) || []).forEach(function (b) { var c = b.slice(1, -1).trim(); if (RE_SOLFEGE.test(c)) so[c.slice(0, 2)] = 1; else if (RE_ROMAN.test(c)) ro[c] = 1; });
    return { solfege: Object.keys(so).length > 2, roman: Object.keys(ro).length > 2 };
  }
  /** Is this [ ] kept out of the sung line: a chord, a few chords, or a mark such as [RD]? Anything else is words. */
  function notWords(inner, names) {
    var t = str(inner).trim();
    if (/^\*/.test(t)) return true;   // ChordPro's own remark above a line, [*Riff]: out of the words, quoted on the import page
    if (!/[a-z\u00c0-\uffff]/i.test(t) || L.isMark(t)) return true;
    return t.split(/[\s|,–-]+/).filter(Boolean).every(function (w, i) {
      w = w.replace(/\(?(?:no|omit)\d\)?/g, '').replace(/^H/, 'B');
      return !w || isChord(w) || (i > 0 && /^\(?(?:add|sus|maj|m)?\d+\)?$/.test(w)) || (names && ((names.solfege && RE_SOLFEGE.test(w)) || (names.roman && RE_ROMAN.test(w)))) || /^[x×]?\d*$/.test(w);
    });
  }

  function str(v) { return v == null ? '' : String(v); }
  function cap(s) { s = str(s).trim(); return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function norm(s) { return str(s).toLowerCase().replace(/\s+/g, ' ').replace(/[^a-z0-9 ]/g, '').trim(); }
  function isChord(s) { return RE_CHORD.test(str(s).replace(/^\*/, '')); }

  /** One line of a song → { text, chords (the line as written, when it has chords), fmt, chordOnly }. */
  function lyricLine(raw, names) {
    var line = str(raw);
    var hasChords = false;
    var fmt = '';
    var bold = /<\s*(b|strong)\b[^>]*>/i.test(line);
    var hi = /<\s*(mark|highlight)\b[^>]*>|<\s*span\b[^>]*background\s*=/i.test(line) || /\{\s*soh\s*\}/i.test(line);
    var it = /<\s*(i|em)\b[^>]*>/i.test(line);
    if (bold) fmt += 'b';
    if (hi) fmt += 'h';
    if (it) fmt += 'i';
    var keep = line.replace(/\{\s*(soh|eoh)\s*\}/gi, '').replace(RE_TAG, '');
    var text = keep.replace(/\[([^\]]*)\]/g, function (m, c) { if (!notWords(c, names)) return m; hasChords = true; return ''; });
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
      var m = dirOf(l);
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
    var sec = null, cur = null, pending = [], left = [], names = namesIn(text);
    function leave(why, t) { t = str(t).replace(/\s+/g, ' ').trim(); if (t) left.push({ why: why, text: t }); }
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
    function push(p) { parts.push(p); }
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
      var t = str(textN).replace(RE_TAG, '').trim();
      if (!t) return;
      stats.notes++;
      while (t) {   // a note holds 200 characters: a longer one goes on in the next
        var cut = t.length <= 200 ? t.length : t.lastIndexOf(' ', 200) > 0 ? t.lastIndexOf(' ', 200) : 200;
        var n = { at: cur ? cur.lines.length : 0, text: t.slice(0, cut) };
        if (style) n.s = style;
        if (cur) cur.notes.push(n); else pending.push(n);
        t = t.slice(cut).trim();
      }
    }
    /** Does a tab or grid that starts at row i have its end before the next section? */
    function closed(i) {
      for (var k = i + 1; k < rows.length; k++) {
        var m = dirOf(rows[k]), nm = m ? m[1].toLowerCase() : '';
        if (END[nm] || /^end_of_/.test(nm)) return true;
        if (SECTION[nm] || /^start_of_/.test(nm)) return false;
      }
      return false;
    }
    /** A row of a tab or grid with words in it (not strings, bars or chords). */
    function wordy(raw) {
      if (/\||--/.test(raw)) return false;
      return raw.replace(/\[([^\]]*)\]/g, function (m, c) { return notWords(c, names) ? ' ' : c; }).split(/\s+/).some(function (w) { w = w.replace(/^[^\w\u00c0-\uffff]+|[^\w\u00c0-\uffff]+$/g, ''); return /[a-z\u00c0-\uffff]{2}/i.test(w) && !isChord(w); });
    }

    rows = rows.reduce(function (a, r) { return a.concat(lineOut(r)); }, []);
    rows.forEach(function (raw, ri) {
      // ChordPro's own comment lines. "#1 in my heart" is sung, and so is "#[G]Harbor lights": a chord is on it.
      if (/^\s*#/.test(raw) && !/^\s*#\d+\s+[a-z]/i.test(raw)) {
        if (!(raw.match(/\[([^\]]+)\]/g) || []).some(function (b) { return isChord(b.slice(1, -1)); })) { leave('comment', raw); return; }
        raw = raw.replace(/^\s*#+\s*/, '');
      }
      var m = dirOf(raw);
      if (m) {
        var name = m[1].toLowerCase(), colon = m[2] != null, arg = str(colon ? m[2] : m[3]).trim();
        var whole = raw.trim().slice(1, -1).trim();
        if (META[name]) {
          var slot = META[name], fits = !arg || (slot === 'key' ? (colon ? KEY_FIRST : KEY_ONLY).test(arg) : slot === 'time' ? /^\d{1,2}\s*\/\s*\d{1,2}$/.test(arg) : slot === 'tempo' ? parseFloat(arg) > 0 : slot === 'capo' ? /\d/.test(arg) : true);
          if (!arg) return;
          if (fits && !meta[slot]) { meta[slot] = arg; return; }
          // {key change}: words for the band, not the song's key. {key: D} again, or {tempo: Slowly}: said on the import page.
          if (!colon) note(whole); else if (meta[slot] !== arg) leave('setting', raw);
          return;
        }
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
          var given = labelArg(arg); if (given.length > 60) { note(given); given = ''; }
          var gl = given && L.labelOf ? L.labelOf(given) : null;
          sec = { kind: kind, open: (kind === 'tab' || kind === 'grid') && !closed(ri) };
          cur = block(gl ? gl.label : cap(given), kind, { times: gl && gl.times > 1 ? gl.times : 1 });
          if (kind === 'tab' || kind === 'grid') stats.skipped++;
          return;
        }
        if (END[name] || eo) { flush(); sec = null; note(arg); return; }
        if (name === 'chorus') {
          flush();
          var ch = lastChorus();
          if (ch) push(repeatOf(ch, labelArg(arg) || ch.label));
          else if (arg) note(whole); else leave('setting', raw);
          return;
        }
        if (name === 'new_song' || name === 'ns') return;
        ignored[name] = (ignored[name] || 0) + 1;
        if (!SETTING.test(name) || (!colon && arg && !/^(define|chord|meta|image|(?:text|chord|tab)(?:font|size|colou?r))$/.test(name) && !/^\d/.test(arg))) note(whole);
        else if (!/^(soh|eoh)$/.test(name)) leave('setting', raw);
        return;
      }
      if (sec && (sec.kind === 'tab' || sec.kind === 'grid')) {
        if (!wordy(raw)) return;
        if (!sec.open) { leave('tab', raw); return; }
        flush(); sec = null;   // the tab has no end of its own: the words after it are the song again
      }
      // "[Chorus]" or "[Verse 2] x2" alone on a line is a part name, not a chord.
      var bl = raw.match(/^\s*\[([^\]]+)\]\s*(?:\(?\s*[x×]\s*\d\s*\)?)?\s*$/);
      if (bl && L.isMark(bl[1])) { note(raw.trim().replace(/^\[\s*|\s*\]/g, '')); return; }
      if (bl && !isChord(bl[1]) && L.labelOf && L.labelOf(raw)) {
        flush();
        var lb2 = L.labelOf(raw), tail = L.labelTail(raw, lb2.label);
        if (tail) { lb2.label = tail.label; if (tail.left) leave('label', tail.left); }
        cur = block(lb2.label, sec ? sec.kind : '', { times: lb2.times || 1, repeat: !!lb2.repeat, fromLabel: true });
        return;
      }
      var ln = lyricLine(raw, names);
      (ln.chords.match(/\[\s*\*[^\]]*\]/g) || []).forEach(function (b) { var t = b.replace(/[\[\]*]/g, ''); if (/[a-z\u00c0-\uffff]{2}/i.test(t) && !isChord(t)) leave('remark', b); });
      if (!ln.text && !ln.chordOnly) {   // a blank line
        if (!sec) flush();
        return;
      }
      if (ln.chordOnly) {
        var inside = (raw.match(/\[[^\]]*\]/g) || []).map(function (b) { return b.slice(1, -1).trim(); }), marks = inside.filter(L.isMark);
        if (marks.length) { note(marks.join(' ')); if (marks.length === inside.filter(Boolean).length) return; }
        stats.chords += (raw.match(/\[[^\]]*\]/g) || []).length;
        if (!cur) cur = block('', '');
        cur.chordLines.push(ln.chords);
        return;
      }
      // "[Chorus]" or "Verse 2:" outside a section, with no chords in it: a label, as in pasted lyrics.
      if (!sec && !ln.chords && L.labelOf) {
        var lb = L.labelOf(raw.replace(RE_TAG, ''));
        if (lb) {
          flush();
          cur = block(lb.label, '', { times: lb.times || 1, repeat: !!lb.repeat, fromLabel: true });
          if (lb.rest) { cur.lines.push(lb.rest.trim()); cur.chords.push(''); cur.fmt.push(''); }
          return;
        }
      }
      if (ln.chords) stats.chords += (ln.chords.match(/\[[^\]]*\]/g) || []).length;
      if (!cur) cur = block('', sec ? sec.kind : '');
      cur.lines.push(ln.text); cur.chords.push(ln.chords); cur.fmt.push(ln.fmt);
    });
    flush();
    if (pending.length && parts.length) {   // notes after the last part
      var lp = parts[parts.length - 1];
      lp.notes = (lp.notes || []).concat(pending.map(function (n) { return Object.assign({}, n, { at: lp.lines.length }); }));
    } else pending.forEach(function (n) { leave('note', n.text); });
    parts.forEach(function (p) { if (p.notes && p.notes.length > 40) p.notes.splice(40).forEach(function (n) { leave('note', n.text); }); });   // a part holds 40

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
    return { meta: out, parts: parts, stats: stats, ignored: ignored, left: left, chordPro: looksLike(text) };
  }

  var api = { parse: parse, split: split, looksLike: looksLike, lyricLine: lyricLine, isChord: isChord, EXT: EXT,
    ACCEPT: '.cho,.chopro,.chordpro,.pro,.crd,.txt,text/plain' };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_CHORDPRO = api;
})(typeof self !== 'undefined' ? self : this);
