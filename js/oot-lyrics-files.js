/**
 * OOT_LYRICS_FILES (LYR-FOLDER, Rich Dec 25: "can I just point the app at that folder, have it imported and identify
 * each with a song?"). The pure half of Songs ⋮ → Import lyrics files: reading a file's words out of plain text,
 * ChordPro, Word (.docx), RTF and PDF text, and matching each file to a song in the band's library.
 * No screens, no storage (unit-tested in test/lyrics-files.unit.test.mjs); the screens are js/oot-lyrics-import.js.
 *
 *  cleanName(fileName)          -> 'Harbor Lights'            extension, track numbers, "lyrics", underscores gone
 *  candidates(fileName, meta)   -> [{ title, artist }]       the file's title (ChordPro {title:}, else the name), and
 *                                                              "Artist - Title" / "Title - Artist" read both ways
 *  normTitle(s), similarity(a, b) (0..1), match(cands, library) -> { song, score, exact, sure, second }
 *  assign(rows)                 two files that point at the same song: the weaker one has to be picked by hand
 *  fromText(name, text)         -> [{ title, artist, parts, meta, chordPro }]   plain text or ChordPro ({ns} = more songs)
 *  docxText(documentXml)        -> { text, title }   paragraphs kept; a bold or heading line is a part name
 *  rtfText(rtf)                 -> plain text
 *  pdfText(pages)               -> { text, chars }  lines rebuilt from the text's positions; two columns read in turn
 *  limits(parts)                -> null | { why }   what the lyrics rule can't hold (never cut quietly)
 *  leftText(left, tabs)         -> ['Lines starting with #: …', …]   what an import didn't bring in, in plain words
 *  kindOf(fileName)             -> 'text' | 'chordpro' | 'docx' | 'pdf' | 'rtf' | 'csv' | 'xlsx', the ones to save another way first
 *                                  ('doc' | 'sheet' | 'word'), or null
 *  csvRows(text)                -> [[cell, …], …]   commas, semicolons or tabs; quoted cells keep their line breaks
 *  xlsxRows(sheetXml, sharedXml)-> the same, from an Excel sheet
 *  fromRows(name, rows)         -> the songs in a spreadsheet: a row per song under Title / Artist / Lyrics headings, else one
 *                                  song, a line of lyrics per row; { bad } when it's a song list with no lyrics in it
 * Lyrics are the band's own (copied from wherever they have the right to): nothing here goes to the internet.
 */
(function (root) {
  'use strict';
  var L = root.OOT_LYRICS || (typeof require === 'function' ? require('./oot-lyrics.js') : null);
  var C = root.OOT_CHORDPRO || (typeof require === 'function' ? require('./oot-chordpro.js') : null);

  var ACCEPT = '.pdf,.docx,.doc,.txt,.text,.rtf,.csv,.tsv,.xlsx,.xls,.numbers,.ods,.pages,.odt,.cho,.chopro,.chordpro,.pro,.crd,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/plain,text/csv';
  function str(v) { return v == null ? '' : String(v); }

  function kindOf(name) {
    var m = /\.([a-z0-9]+)$/i.exec(str(name)); var ext = m ? m[1].toLowerCase() : '';
    if (ext === 'txt' || ext === 'text') return 'text';
    if (/^(cho|chopro|chordpro|pro|crd)$/.test(ext)) return 'chordpro';
    if (ext === 'docx') return 'docx';
    if (ext === 'pdf') return 'pdf';
    if (ext === 'rtf') return 'rtf';
    if (ext === 'doc') return 'doc';
    if (ext === 'csv' || ext === 'tsv') return 'csv';
    if (ext === 'xlsx') return 'xlsx';
    if (/^(xls|numbers|ods)$/.test(ext)) return 'sheet';   // named, with what to do
    if (/^(pages|odt)$/.test(ext)) return 'word';
    return null;
  }

  // ── Names and matching ───────────────────────────────────────────────────────────────────────────────────
  /** A file name as a song title: "03 - Harbor_Lights (Lyrics).txt" → "Harbor Lights". */
  function cleanName(name) {
    var s = str(name).replace(/^.*[\\/]/, '').replace(/\.[a-z0-9]{1,8}$/i, '');
    s = s.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
    s = s.replace(/^(?:track\s*)?\d{1,3}\s*(?:[-.)_:]\s*|\s+)(?=\S)/i, '');          // 03 - , 3. , 12) , Track 4
    s = s.replace(/[([]\s*(?:official\s+)?(?:lyrics?|chords?|lyric sheet|words)\s*[)\]]/gi, ' ');
    s = s.replace(/\s*[-–]\s*(?:lyrics?|chords?|words)\s*$/i, '').replace(/\s+(?:lyrics?|chords?|words)$/i, '');
    s = s.replace(/^(?:lyrics?|words)\s*[-–:]\s*/i, '');
    return s.replace(/\s+/g, ' ').replace(/^[\s\-–.]+|[\s\-–.]+$/g, '');
  }
  function deaccent(s) { try { return str(s).normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) { return str(s); } }
  /** Forgiving form of a title: case, accents, punctuation, "the", "&"/"and", and (live)/[remastered] tags. */
  function normTitle(s) {
    s = deaccent(s).toLowerCase();
    s = s.replace(/\((?:[^)]*?\b(?:live|remaster(?:ed)?|version|edit|mix|acoustic|demo|mono|stereo|feat\.?|ft\.?)\b[^)]*)\)|\[[^\]]*\]/g, ' ');
    s = s.replace(/&|\+/g, ' and ').replace(/['’`]/g, '').replace(/[^a-z0-9]+/g, ' ');
    s = (' ' + s + ' ').replace(/ (?:the|a|an|and|n) /g, ' ').replace(/ (?:the|a|an|and|n) /g, ' ');
    return s.replace(/\s+/g, ' ').trim();
  }
  function lev(a, b) {
    if (a === b) return 0;
    var m = a.length, n = b.length; if (!m) return n; if (!n) return m;
    var prev = new Array(n + 1), cur = new Array(n + 1), i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur[0] = i;
      for (j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1));
      var t = prev; prev = cur; cur = t;
    }
    return prev[n];
  }
  /** 0..1: the edit distance on the forgiving forms, or the words in common, whichever is kinder. */
  function similarity(a, b) {
    var x = normTitle(a), y = normTitle(b);
    if (!x || !y) return 0;
    if (x === y) return 1;
    var nx = x.replace(/ /g, ''), ny = y.replace(/ /g, '');
    if (nx === ny) return 0.99;
    var ed = 1 - lev(nx, ny) / Math.max(nx.length, ny.length);
    var wx = x.split(' '), wy = y.split(' '), common = 0;
    wx.forEach(function (w) { if (wy.indexOf(w) >= 0) common++; });
    var words = (2 * common) / (wx.length + wy.length);
    return Math.max(ed, words * 0.95);
  }
  /** The titles a file could be: its own title, else its cleaned name, "Artist - Title" read both ways. */
  function candidates(name, meta) {
    var out = [], seen = {};
    function add(t, a) { t = str(t).trim(); a = str(a).trim(); if (!t) return; var k = normTitle(t) + '|' + normTitle(a); if (seen[k]) return; seen[k] = 1; out.push({ title: t, artist: a }); }
    meta = meta || {};
    if (meta.title) add(meta.title, meta.artist);
    var base = cleanName(name);
    add(base, meta.artist);
    var parts = base.split(/\s+[-–—]\s+|\s+by\s+/i);
    if (parts.length === 2) { add(parts[1], parts[0]); add(parts[0], parts[1]); }
    if (meta.first && meta.first !== base) { add(meta.first, meta.artist); if (out.length) out[out.length - 1].weak = true; }   // a first line that may be the title
    return out;
  }
  /**
   * The best song for a file. sure: an exact match, or a close one (0.9+, or 0.8+ well ahead of the next song). Otherwise the
   * closest is a suggestion only (0.6+) or nothing. The artist, when both have one, breaks ties.
   */
  function match(cands, library) {
    var best = null, second = null;
    (library || []).forEach(function (song) {
      if (!song || !song.title) return;
      var sc = 0, ex = false;
      (cands || []).forEach(function (c) {
        var s = similarity(c.title, song.title) * (c.weak ? 0.92 : 1);
        if (c.artist && song.artist) {
          var as = similarity(c.artist, song.artist);
          if (as >= 0.8) s += 0.04; else if (as < 0.5) s -= 0.04;
        }
        if (!c.weak && normTitle(c.title) === normTitle(song.title)) ex = true;
        if (s > sc) sc = s;
      });
      var r = { song: song, score: Math.round(sc * 1000) / 1000, exact: ex };
      if (!best || r.score > best.score) { second = best; best = r; }
      else if (!second || r.score > second.score) second = r;
    });
    if (!best || best.score < 0.6) return { song: null, score: best ? best.score : 0, guess: null, sure: false };
    var margin = best.score - (second ? second.score : 0);
    var exactTie = best.exact && second && second.exact && Math.abs(margin) < 0.03;   // two songs with the same name, no artist to tell them apart
    var sure = (best.exact && !exactTie) || (best.score >= 0.9 && margin >= 0.05) || (best.score >= 0.8 && margin >= 0.12);
    return { song: sure ? best.song : null, guess: best.song, score: best.score, exact: best.exact, sure: sure, second: second ? second.song : null };
  }
  /** Rows [{ songId, score }]: when two point at the same song, the stronger keeps it; the others need a pick. */
  function assign(rows) {
    var by = {};
    rows.forEach(function (r, i) { if (r.songId == null || r.songId === '') return; var k = String(r.songId); (by[k] = by[k] || []).push(i); });
    Object.keys(by).forEach(function (k) {
      var list = by[k]; if (list.length < 2) return;
      list.sort(function (a, b) { return (rows[b].score || 0) - (rows[a].score || 0); });
      list.slice(1).forEach(function (i) { rows[i].clash = rows[list[0]].name || true; rows[i].songId = ''; });
    });
    return rows;
  }

  // ── Words out of each kind of file ──────────────────────────────────────────────────────────────────────
  function firstLine(text) { var m = str(text).replace(/^\uFEFF/, '').match(/^\s*([^\n]*\S)/); return m ? m[1].trim() : ''; }
  /** "Harbor Lights Lyrics", "Harbor Lights - Mira Holt", "Harbor Lights by Mira Holt": the title line of a copy. */
  function titleLine(line, name) {
    if (str(line).length > 2000) return null;
    var t = str(line).replace(/\s+lyrics$/i, '').trim();
    if (!t || t.length > 80 || (L && L.labelOf(t))) return null;
    var base = cleanName(name), pieces = t.split(/\s+[-–—]\s+|\s+by\s+/i);
    var hit = function (x) { return x && similarity(x, base) >= 0.9; };
    if (hit(t)) return { title: t };
    if (pieces.length === 2 && hit(pieces[0])) return { title: pieces[0], artist: pieces[1] };
    if (pieces.length === 2 && hit(pieces[1])) return { title: pieces[1], artist: pieces[0] };
    if (/\s+lyrics$/i.test(line)) return { title: t };   // a lyrics site's own heading
    return null;
  }
  /**
   * A text file's songs. ChordPro (directives or [G] chords, or a ChordPro file name) goes through the ChordPro
   * reader; plain text through the paste-and-split. A plain file whose first line is the song's title (as copied from
   * a lyrics site) loses that line from the words.
   */
  function fromText(name, text) {
    text = str(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    var kind = kindOf(name);
    if (C && (kind === 'chordpro' || C.looksLike(text))) {
      return C.split(text).map(function (one) {
        var r = C.parse(one);
        return { title: r.meta.title || '', artist: r.meta.artist || '', parts: r.parts, meta: r.meta, chordPro: true, text: one, left: r.left, tabs: r.stats.skipped };
      }).filter(function (x) { return x.parts.length || x.title; });
    }
    var fl = firstLine(text), tl = titleLine(fl, name), body = text;
    if (tl) body = text.replace(/^\s*[^\n]*\n?/, '');
    var imp = { left: [] };
    return [{ title: tl ? tl.title : '', artist: tl && tl.artist ? tl.artist : '', parts: L.parse(body, imp), meta: { first: tl ? '' : (fl.length <= 60 ? fl : '') }, chordPro: false, text: body, left: imp.left }];
  }

  // ── Spreadsheets ─────────────────────────────────────────────────────────────────────────────────────────
  function csvRows(text) {
    text = str(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    var top = text.split('\n')[0].replace(/"[^"]*"/g, ''), n = function (c) { return top.split(c).length; };
    var sep = n('\t') > n(',') && n('\t') > n(';') ? '\t' : n(';') > n(',') ? ';' : ',';
    var rows = [], row = [], cell = '', q = false, i = 0;
    for (; i < text.length; i++) {
      var ch = text.charAt(i);
      if (q) { if (ch !== '"') cell += ch; else if (text.charAt(i + 1) === '"') { cell += '"'; i++; } else q = false; }
      else if (ch === '"' && !cell.trim()) { q = true; cell = ''; }
      else if (ch === sep) { row.push(cell); cell = ''; }
      else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }
  /** Excel's sheet1.xml and sharedStrings.xml → rows. */
  function xlsxRows(sheet, shared) {
    var words = function (x) { var t = '', m, re = /<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g; x = x.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, ''); while ((m = re.exec(x))) t += xmlDecode(m[1]); return t.replace(/\r\n?/g, '\n'); };
    var list = (str(shared).match(/<(?:\w+:)?si\b[\s\S]*?<\/(?:\w+:)?si>/g) || []).map(words), rows = [];
    (str(sheet).match(/<(?:\w+:)?row\b[^>]*?(?:\/>|>[\s\S]*?<\/(?:\w+:)?row>)/g) || []).forEach(function (r) {
      var at = Number((/^<[^>]*?\sr="(\d+)"/.exec(r) || [])[1]) || rows.length + 1, row = [];
      while (rows.length < at - 1 && rows.length < 5000) rows.push([]);
      (r.match(/<(?:\w+:)?c\b[^>]*?(?:\/>|>[\s\S]*?<\/(?:\w+:)?c>)/g) || []).forEach(function (c) {
        var head = /^<[^>]*>/.exec(c)[0], ref = (/\sr="([A-Z]+)\d+"/.exec(head) || [])[1], kind = (/\st="(\w+)"/.exec(head) || [])[1], col = row.length;
        if (ref) col = ref.split('').reduce(function (a, l) { return a * 26 + l.charCodeAt(0) - 64; }, 0) - 1;
        var v = (/<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/.exec(c) || [])[1];
        if (col < 200) row[col] = kind === 'inlineStr' ? words(c) : v == null ? '' : kind === 's' ? (list[Number(v)] || '') : xmlDecode(v);
      });
      for (var i = 0; i < row.length; i++) if (row[i] == null) row[i] = '';
      rows.push(row);
    });
    return rows;
  }
  function fromRows(name, rows) {
    rows = (rows || []).map(function (r) { return r.map(str); });
    var used = rows.findIndex(function (r) { return r.some(function (c) { return c.trim(); }); });
    if (used < 0) return { items: [] };
    var head = rows[used].map(function (c) { return c.trim().toLowerCase(); });
    var col = function (re) { return head.findIndex(function (h) { return re.test(h); }); };
    var ti = col(/^(song|songs|title|song title|song name|name)$/), ar = col(/^(artist|band|by|performer|original artist)$/), ly = col(/^(lyrics?|words|text|song lyrics)$/);
    if (ly >= 0 && head.length > 1) {
      return { items: rows.slice(used + 1).filter(function (r) { return str(r[ly]).trim(); }).map(function (r) {
        var body = str(r[ly]), imp = { left: [] }, it = C && C.looksLike(body) ? fromText('x.cho', body)[0] : { parts: L.parse(body, imp), meta: {}, chordPro: false, text: body, left: imp.left };
        it.title = (ti >= 0 && str(r[ti]).trim()) || it.title || ''; it.artist = (ar >= 0 && str(r[ar]).trim()) || it.artist || '';
        return it;
      }) };
    }
    if (ti >= 0 && ar >= 0) return { bad: 'This is a list of songs with no lyrics in it. To add the songs, use Songs \u22ee \u2192 Import or paste songs.' };
    var body = rows.slice(ly === 0 ? used + 1 : used).map(function (r) { return r.map(function (c) { return c.trim(); }).filter(Boolean).join(' '); }).join('\n');
    return { items: fromText(str(name).replace(/\.[a-z0-9]+$/i, '.txt'), body) };
  }

  function xmlDecode(s) {
    return str(s).replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, function (m, e) {
      var k = e.toLowerCase();
      if (k === 'amp') return '&'; if (k === 'lt') return '<'; if (k === 'gt') return '>'; if (k === 'quot') return '"'; if (k === 'apos') return "'";
      var n = k.charAt(1) === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
      try { return String.fromCodePoint(n); } catch (er) { return ''; }
    });
  }
  /**
   * Word's word/document.xml → text, a line per paragraph. An empty paragraph is a blank line (a new part); a
   * paragraph of several lines (soft line breaks) is a verse, so a blank line follows it. A short line that is all
   * bold, or in a Heading style, is a part name ("[Chorus]"); the first one, before any words, is the song's title.
   */
  function docxText(xml) {
    xml = str(xml);
    var body = (xml.match(/<w:body\b[\s\S]*<\/w:body>/) || [xml])[0];
    var paras = body.match(/<w:p\b[\s\S]*?<\/w:p>|<w:p\b[^>]*\/>/g) || [];
    var out = [], title = '', words = false;
    paras.forEach(function (p) {
      var style = (p.match(/<w:pStyle\b[^>]*w:val="([^"]*)"/) || [])[1] || '';
      var runs = p.match(/<w:r\b[\s\S]*?<\/w:r>/g) || [];
      var text = '', allBold = runs.length > 0, soft = false;
      runs.forEach(function (r) {
        var rp = (r.match(/<w:rPr>[\s\S]*?<\/w:rPr>/) || [''])[0];
        var bold = /<w:b(?:\s+w:val="(?:1|true|on)")?\s*\/>/.test(rp);
        var t = '';
        r.replace(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>|<w:t\b[^>]*\/>|<w:(tab)\b[^>]*\/>|<w:(br|cr)\b[^>]*\/>/g, function (m, tx, tab, br) {
          if (tx != null) t += xmlDecode(tx); else if (tab) t += ' '; else if (br) { t += '\n'; soft = true; }
          return m;
        });
        if (t.trim() && !bold) allBold = false;
        text += t;
      });
      text = text.replace(/[ \t\u00a0]+/g, ' ').replace(/ *\n */g, '\n').replace(/^ +| +$/g, '');
      if (!text.trim()) { out.push(''); return; }
      var heading = /^(heading|title|subtitle)/i.test(style);
      var short = text.indexOf('\n') < 0 && text.length <= 40 && !/[.,;!?]$/.test(text);
      if ((heading || (allBold && runs.length)) && short) {
        if (!words && !title && (/^(title|heading ?1)$/i.test(style) || !(L && L.labelOf(text)))) { title = text; return; }
        out.push(''); out.push('[' + text.replace(/[[\]]/g, '').replace(/:$/, '') + ']'); words = true; return;
      }
      out.push(text); words = true;
      if (soft) out.push('');
    });
    return { text: out.join('\n').replace(/\n{3,}/g, '\n\n').trim(), title: title };
  }

  /** RTF → plain text (paragraphs and line breaks kept; fonts, colours and pictures dropped). */
  function rtfText(rtf) {
    var s = str(rtf), out = '', i = 0, depth = 0, skipAt = -1, uc = 1, skipChars = 0;
    var DEST = /^(fonttbl|colortbl|stylesheet|info|pict|object|header|footer|headerl|headerr|footerl|footerr|listtable|listoverridetable|rsidtbl|generator|xmlnstbl|themedata|colorschememapping|latentstyles|datastore|fldinst)$/;
    while (i < s.length) {
      var ch = s.charAt(i);
      if (ch === '{') { depth++; i++; if (s.substr(i, 2) === '\\*' && skipAt < 0) skipAt = depth; continue; }
      if (ch === '}') { if (skipAt === depth) skipAt = -1; depth--; i++; continue; }
      if (ch === '\\') {
        var nx = s.charAt(i + 1);
        if (nx === '\\' || nx === '{' || nx === '}') { if (skipAt < 0) out += nx; i += 2; continue; }
        if (nx === "'") { var hex = s.substr(i + 2, 2); if (skipAt < 0) { if (skipChars > 0) skipChars--; else out += cp1252(parseInt(hex, 16)); } i += 4; continue; }
        if (nx === '~') { if (skipAt < 0) out += ' '; i += 2; continue; }
        if (nx === '\n' || nx === '\r') { if (skipAt < 0) out += '\n'; i += 2; continue; }
        var m = /^\\([a-zA-Z]+)(-?\d+)? ?/.exec(s.slice(i, i + 40));
        if (!m) { i += 2; continue; }
        var w = m[1], arg = m[2];
        i += m[0].length;
        if (DEST.test(w) && skipAt < 0) { skipAt = depth; continue; }
        if (skipAt >= 0) continue;
        if (w === 'par' || w === 'line' || w === 'sect' || w === 'page') out += '\n';
        else if (w === 'tab') out += ' ';
        else if (w === 'uc') uc = Number(arg) || 1;
        else if (w === 'u') { var n = Number(arg); if (n < 0) n += 65536; out += String.fromCharCode(n); skipChars = uc; }
        else if (w === 'emdash') out += '—'; else if (w === 'endash') out += '–';
        else if (w === 'lquote' || w === 'rquote') out += "'"; else if (w === 'ldblquote' || w === 'rdblquote') out += '"';
        continue;
      }
      if (ch === '\r' || ch === '\n') { i++; continue; }
      if (skipAt < 0) { if (skipChars > 0) skipChars--; else out += ch; }
      i++;
    }
    return out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  var CP = { 128: '€', 130: '‚', 132: '„', 133: '…', 145: "'", 146: "'", 147: '"', 148: '"', 150: '–', 151: '—', 153: '™' };
  function cp1252(n) { return CP[n] || String.fromCharCode(n); }

  /**
   * PDF text items (pdf.js getTextContent, per page: { width, items: [{ str, x, y, w, h }] }, y up from the bottom)
   * → lines. Items on the same baseline make a line (a space where there's a gap); a gap well over the usual line
   * spacing is a blank line (a new part). A page whose words sit in two columns with a clear gutter is read the left
   * column first. Page numbers alone on a line are dropped. chars: how much text there was (0: a picture of words).
   */
  function pdfText(pages) {
    var all = [], chars = 0;
    (pages || []).forEach(function (pg, pi) {
      var items = (pg.items || []).filter(function (it) { return it && str(it.str).trim(); }).map(function (it) {
        return { s: str(it.str), x: Number(it.x) || 0, y: Number(it.y) || 0, w: Math.max(0, Number(it.w) || 0), h: Math.max(1, Number(it.h) || 10) };
      });
      items.forEach(function (it) { chars += it.s.trim().length; });
      if (!items.length) return;
      var cols = splitColumns(items, Number(pg.width) || 612);
      var pageLines = [];
      cols.forEach(function (col, ci) { if (ci) pageLines.push(''); pageLines = pageLines.concat(linesOf(col)); });
      if (pi && all.length) all.push('');
      all = all.concat(pageLines);
    });
    var text = all.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    return { text: text, chars: chars };
  }
  function splitColumns(items, width) {
    if (items.length < 8) return [items];
    var lo = width * 0.3, hi = width * 0.7, best = null;
    for (var g = lo; g <= hi; g += width / 100) {
      var cross = 0, left = 0, right = 0;
      items.forEach(function (it) { if (it.x < g && it.x + it.w > g) cross++; else if (it.x + it.w <= g) left++; else right++; });
      if (cross === 0 && left >= items.length * 0.2 && right >= items.length * 0.2) {
        // a gutter, not just a ragged edge: the right column starts in a few places at about the same x
        var starts = items.filter(function (it) { return it.x >= g; }).map(function (it) { return it.x; });
        var minX = Math.min.apply(null, starts), aligned = starts.filter(function (x) { return x - minX < 12; }).length;
        if (aligned >= right * 0.5 && (!best || Math.abs(g - width / 2) < Math.abs(best - width / 2))) best = g;
      }
    }
    if (best == null) return [items];
    return [items.filter(function (it) { return it.x + it.w <= best; }), items.filter(function (it) { return it.x + it.w > best; })];
  }
  function linesOf(items) {
    items = items.slice().sort(function (a, b) { return b.y - a.y || a.x - b.x; });
    var rows = [];
    items.forEach(function (it) {
      var r = rows.length ? rows[rows.length - 1] : null;
      if (r && Math.abs(r.y - it.y) <= Math.max(2, Math.min(r.h, it.h) * 0.45)) { r.items.push(it); r.h = Math.max(r.h, it.h); }
      else rows.push({ y: it.y, h: it.h, items: [it] });
    });
    rows.forEach(function (r) {
      r.items.sort(function (a, b) { return a.x - b.x; });
      var t = '', end = null;
      r.items.forEach(function (it) {
        if (end != null && it.x - end > r.h * 0.15 && !/\s$/.test(t) && !/^\s/.test(it.s)) t += ' ';
        t += it.s; end = it.x + it.w;
      });
      r.text = t.replace(/\s+/g, ' ').trim();
    });
    rows = rows.filter(function (r) { return r.text && !/^(?:page\s*)?\d{1,3}(?:\s*(?:of|\/)\s*\d{1,3})?$/i.test(r.text); });
    var gaps = [];
    for (var i = 1; i < rows.length; i++) gaps.push(rows[i - 1].y - rows[i].y);
    var sorted = gaps.slice().sort(function (a, b) { return a - b; }), usual = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
    var out = [];
    rows.forEach(function (r, k) { if (k && usual > 0 && gaps[k - 1] > usual * 1.45) out.push(''); out.push(r.text); });
    return out;
  }

  /** IMPORT-WORDS: what an import didn't bring in, one sentence per kind, quoting it so a sung line can't slip away unseen.
   *  The file's own settings are only counted, and never on their own. */
  var LEFT = [['comment', 'Lines starting with #', ' If one of them is sung, take off its # and import again.'], ['tab', 'Words inside a tab or grid section', ' If they are sung, move them out of the tab and import again.'],
    ['bracket', 'Words in [ ] that may be chords', ' If they are sung, take off the [ ] and import again.'], ['brace', 'Text in { } that isn\'t lyrics', ''], ['name', 'Part names inside a line', ' Put each on its own line to name the part.'], ['note', 'Notes with no lyrics to go with', ''], ['remark', 'Remarks above a line', ''],
    ['label', 'Extra words in a part name', ''], ['site', 'Text from a lyrics site', '']];
  function leftText(left, tabs) {
    var out = [], sets = (left || []).filter(function (x) { return x.why === 'setting'; }).length;
    LEFT.forEach(function (k) {
      var seen = {}, all = (left || []).filter(function (x) { if (x.why !== k[0] || seen['$' + x.text]) return false; seen['$' + x.text] = 1; return true; }).map(function (x) { return x.text.length > 160 ? x.text.slice(0, 160).trim() + '…' : x.text; });
      if (!all.length) return;
      var show = k[0] === 'comment' || k[0] === 'tab' || k[0] === 'note' || k[0] === 'bracket' ? 12 : 4;
      out.push(k[1] + ': ' + all.slice(0, show).map(function (t) { return /^[\[{]/.test(t) ? t : '“' + t + '”'; }).join(', ') + (all.length > show ? ' and ' + (all.length - show) + ' more' : '') + '.' + k[2]);
    });
    if (tabs) out.push(tabs + ' tab or grid section' + (tabs === 1 ? '' : 's') + '.');
    if (out.length && sets) out.push(sets + ' page setting' + (sets === 1 ? '' : 's') + '.');
    return out;
  }
  /** The finish page's one short sentence, however many songs. */
  function leftSongs(titles) {
    var n = titles.length, show = titles.slice(0, 3);
    return 'Some text in ' + (n === 1 ? show[0] : n + ' songs') + ' wasn\'t brought in' + (n === 1 ? '' : ': ' + show.join(', ') + (n > 3 ? ' and ' + (n - 3) + ' more' : '')) + '. Open Edit lyrics to check the words.';
  }

  /** What the lyrics rule can't hold, said plainly (the file is flagged, never cut). */
  function limits(parts) {
    var MT = (L && L.MAX_TEXT) || 20000, MP = (L && L.MAX_PARTS) || 80, ML = (L && L.MAX_LINES) || 600;
    if (!parts || !parts.length) return { why: 'empty' };
    if (parts.length > MP) return { why: 'parts', n: parts.length, max: MP };
    var text = L.toText(parts);
    if (text.length > MT) return { why: 'text', n: text.length, max: MT };
    for (var i = 0; i < parts.length; i++) {
      if ((parts[i].lines || []).length > ML) return { why: 'lines', n: parts[i].lines.length, max: ML };
      for (var j = 0; j < (parts[i].lines || []).length; j++) if (str(parts[i].lines[j]).length > 300) return { why: 'line', n: str(parts[i].lines[j]).length, max: 300 };
    }
    return null;
  }

  /** A text file's bytes as text: UTF-8, UTF-16 (Notepad's "Unicode"), or Windows' older ANSI encoding. */
  function decode(bytes) {
    var b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
    var TD = root.TextDecoder || (typeof TextDecoder !== 'undefined' ? TextDecoder : null);
    if (!TD) return '';
    if (b[0] === 0xFF && b[1] === 0xFE) return new TD('utf-16le').decode(b.subarray(2));
    if (b[0] === 0xFE && b[1] === 0xFF) return new TD('utf-16be').decode(b.subarray(2));
    try { return new TD('utf-8', { fatal: true }).decode(b).replace(/^\uFEFF/, ''); } catch (e) {
      try { return new TD('windows-1252').decode(b); } catch (e2) { return new TD('utf-8').decode(b); }
    }
  }
  /** One file out of a .docx (a zip): resolves its bytes, or null. Uses the browser's own decompression. */
  function unzipEntry(buf, want) {
    var b = new Uint8Array(buf), dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    var eocd = -1;
    for (var i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) return Promise.resolve(null);
    var count = dv.getUint16(eocd + 10, true), off = dv.getUint32(eocd + 16, true);
    var TD = root.TextDecoder || TextDecoder;
    for (var k = 0; k < count && off + 46 <= b.length; k++) {
      if (dv.getUint32(off, true) !== 0x02014b50) break;
      var method = dv.getUint16(off + 10, true), csize = dv.getUint32(off + 20, true);
      var nlen = dv.getUint16(off + 28, true), xlen = dv.getUint16(off + 30, true), clen = dv.getUint16(off + 32, true), loc = dv.getUint32(off + 42, true);
      var nm = new TD('utf-8').decode(b.subarray(off + 46, off + 46 + nlen));
      off += 46 + nlen + xlen + clen;
      if (nm !== want) continue;
      var start = loc + 30 + dv.getUint16(loc + 26, true) + dv.getUint16(loc + 28, true);
      var data = b.subarray(start, start + csize);
      if (method === 0) return Promise.resolve(data);
      if (method !== 8) return Promise.resolve(null);
      var DS = root.DecompressionStream || (typeof DecompressionStream !== 'undefined' ? DecompressionStream : null);
      if (!DS) return Promise.reject(new Error('no-inflate'));
      var stream = new Blob([data]).stream().pipeThrough(new DS('deflate-raw'));
      return new Response(stream).arrayBuffer().then(function (ab) { return new Uint8Array(ab); });
    }
    return Promise.resolve(null);
  }

  var api = { ACCEPT: ACCEPT, kindOf: kindOf, cleanName: cleanName, normTitle: normTitle, similarity: similarity, candidates: candidates, match: match, assign: assign,
    fromText: fromText, csvRows: csvRows, xlsxRows: xlsxRows, fromRows: fromRows, titleLine: titleLine, docxText: docxText, rtfText: rtfText, pdfText: pdfText, limits: limits, leftText: leftText, leftSongs: leftSongs, decode: decode, unzipEntry: unzipEntry, xmlDecode: xmlDecode };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_LYRICS_FILES = api;
})(typeof self !== 'undefined' ? self : this);
