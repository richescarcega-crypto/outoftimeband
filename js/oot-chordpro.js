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
 *  - # lines (ChordPro's own comments, a commented-out "# [G]old line" too) and other directives ({define}, {columns},
 *    {textsize} …) are left out. "#1 in my heart" is sung.
 *  - IMPORT-WORDS (Dec 31): no sung word is lost, and no chord is sung. A line is one { } only when that { } is the whole
 *    line. A bare {words} the app doesn't know is a performer note; {name: value} is not, and is quoted. Words in [ ] stay
 *    in the line only when they are plainly words (kindOf below); a chord in any spelling is out, and what could be either
 *    is out and quoted. {key change} is words, not the key. [RD] or [HH] alone on a line is a note, not a part. What isn't
 *    brought in is in `left` ([{ why, text }]) for the import page to say. Nothing is cut at a limit here:
 *    OOT_LYRICS_FILES.limits names it. Every pattern is safe on hostile input (IW10).
 * Plain text out: tags are removed, never rendered (SAFE-TEXT).
 */
(function (root) {
  'use strict';
  var L = root.OOT_LYRICS || (typeof require === 'function' ? require('./oot-lyrics.js') : null);

  // Chords, as many ways as bands write them: Dma7, D/F♯, CΔ7, Fis, F#o, A7alt, G/B/D, (Am), Am(x2), G~ …
  var ROOT = '(?:[A-H](?:##?|bb?|♯|♭|is|es)?|As|Es)', low = '(?:[a-h](?:##?|bb?|♯|♭|is|es)?|as|es)', SOLF = '(?:do|re|mi|fa|sol|la|si|ti)(?:#|b|♯|♭)?';
  var QUAL = '(?:maj|Maj|MAJ|MA|Ma|ma|min|Min|MIN|MI|Mi|mi|m|M|dim|Dim|aug|Aug|dom|sus|alt|[°øΔ△+^-]|o(?=\\d|$|\\/))?';
  var MODS = '(?:\\d{1,2}M?|(?:maj|Maj|M|min|m|sus|add|alt|aug|dim|no|omit|#|b|♯|♭|-|\\/|,|\\+)\\d{1,2}|sus|alt|aug|dim|maj|[()+°ø-])*';
  var AFTER = '[.~!?*\'"’“”↓↑\\\\&_|)\\]\\/-]*$', BEFORE = '^[\\^_*(\\/\\[>|]*';
  var RE_CHORD = new RegExp(BEFORE + ROOT + QUAL + MODS + '(?:\\/(?:' + ROOT + '|' + low + ')(?:m|7|m7)?)*' + AFTER);
  var RE_LOW = new RegExp(BEFORE + low + QUAL + MODS + '(?:\\/(?:' + ROOT + '|' + low + ')(?:m|7|m7)?)*' + AFTER);
  var RE_NUM = new RegExp(BEFORE + '[b#♭♯]?[1-7]' + QUAL + MODS + '(?:\\/[b#♭♯]?[1-7][b#♭♯]?)*' + AFTER);
  var RE_SOLFEGE = new RegExp(BEFORE + SOLF + QUAL.toLowerCase().replace('|o(?=\\d|$|\\/)', '') + MODS + '(?:\\/' + SOLF + ')*' + AFTER, 'i');
  var RE_ROMAN = /^[#b♯♭]?(?:IV|VI{0,2}|I{1,3}|iv|vi{0,2}|i{1,3}|[\u2160-\u217f])(?:°|ø|\+|m|M|maj|dim|sus|\d|\/[b#]?[1-7IViv]+)*$/;
  var RE_NC = /^\(?(?:n\.?\s?c\.?|no chords?|tacet)\)?$/i;
  var EXT = /\.(cho|chopro|chordpro|pro|crd|txt)$/i;
  var SECTION = { soc: 'chorus', sov: 'verse', sob: 'bridge', sot: 'tab', sog: 'grid' };
  var END = { eoc: 'chorus', eov: 'verse', eob: 'bridge', eot: 'tab', eog: 'grid' };
  var COMMENT = { comment: '', c: '', comment_italic: 'i', ci: 'i', comment_box: 'h', cb: 'h', highlight: 'h' };
  var META = { title: 'title', t: 'title', artist: 'artist', subtitle: 'subtitle', st: 'subtitle', key: 'key', tempo: 'tempo', time: 'time', capo: 'capo' };
  var KNOWN = /^(title|t|subtitle|st|artist|key|tempo|time|capo|comment|c|ci|cb|comment_italic|comment_box|highlight|chorus|start_of_\w+|end_of_\w+|so[cvbtg]|eo[cvbtg]|new_song|ns|album|composer|lyricist|year|duration|define|columns|col|new_page|np|textfont|textsize|chordfont|chordsize)$/i;

  // ChordPro's settings: about the page, the sound or the paperwork, never words to sing.
  // UNSUNG: bookkeeping no one would type as words, with or without a colon.
  var UNSUNG = /^(keywords?|url|midi|midi-index|musicpath|original_key|original_artist|restrictions|publisher|copyright|ccli|duration|sorttitle|sortartist|columns|col|colb|transpose|diagrams|pagetype)$/i;
  var SETTING = /^(keywords?|url|book|genre|rating|midi|pitch|publisher|original_key|original_artist|footer|header|number|id|topic|theme|flow|restrictions|musicpath|lang|language|source|style|mood|scale|album|composer|lyricist|arranger|copyright|year|duration|sorttitle|sortartist|meta|tag|ccli|define|chord|chords|transpose|columns|col|colb|column_break|new_page|np|new_physical_page|npp|grid|g|no_grid|ng|diagrams|titles|pagetype|image|soh|eoh|(?:text|chord|tab|chorus|label|toc|title|footer|grid|comment|cb|ci|c|t|s)(?:font|size|colou?r)|x_[\w-]*)$/i;
  // [G] {key: E flat minor} → Ebm. rest: what else it says ("then up to A").
  var RE_KEY = /^(do|re|mi|fa|sol|la|si|[a-h])(?:[\s-]*(flat|sharp)|(#|♯|b|♭|is|es|s))?(?:-(?!\s*\w)|[\s-]*(minor|major|min|maj|moll|dur|mixolydian|mixo|dorian|lydian|phrygian|aeolian|ionian|locrian|mi|ma|m))?(?![a-z0-9#♯♭])/i;
  var REST_OF_KEY = /^\s*(?:$|\(|[-–—→>;.]|to\b|then\b|capo\b|pentatonic|blues|natural|harmonic|melodic|\d)/i;
  function readKey(arg) {
    var t = str(arg).trim().replace(/^key\s+/i, '').replace(/^(?:of|in)\s+/i, ''), m = t.length > 200 ? null : t.match(RE_KEY);
    if (/^[A-H](?:#|b)?m?\/[A-H](?:#|b)?m?$/.test(t)) return { key: t, rest: '' };   // G/Em
    if (!m || (/^s$/i.test(m[3] || '') && !/^[ae]$/i.test(m[1]))) return null;
    var rest = t.slice(m[0].length); if (!REST_OF_KEY.test(rest) && !((m[4] || '').length > 2 && !/^\s*(?:or|and|,|&|\/)/i.test(rest))) return null;     // "G or A": the page says so, the key stays empty
    var acc = /^(?:flat|es|s|b|♭)$/i.test(m[2] || m[3] || '') ? 'b' : m[2] || m[3] ? '#' : '', mode = m[4] || (/-$/.test(m[0]) ? 'm' : '');
    mode = mode === 'M' || /^(?:major|maj|dur|ma)$/i.test(mode) ? '' : /^(?:minor|min|moll|mi|m)$/i.test(mode) ? 'm' : /^mixo/i.test(mode) ? ' Mixolydian' : mode && ' ' + cap(mode.toLowerCase());
    return { key: cap(m[1].toLowerCase()) + acc + mode, rest: rest.trim() };
  }
  var RE_TAG = /^<\/?(?:b|i|u|s|em|strong|strike|del|span|font|mark|highlight|sub|sup|small|big|tt|br|p|div|code|h[1-6]|a|img|script|style|center|svg|table|tbody|tr|td|th|ul|ol|li|hr|pre|blockquote|iframe|html|head|body)(?:\s+[\w:-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))*\s*\/?>$/i;
  /** Every <…> of a line, given to fn one at a time (never a pattern that starts over at each "<"). */
  function tags(s, fn) { return s.indexOf('<') < 0 ? s : s.replace(/<[^<>]*>/g, fn); }
  function noTags(s) { return tags(s, function (t) { return RE_TAG.test(t) ? '' : t; }); }
  /** Every [ ] of a line: fn(inside, whole) says what takes its place. */
  function brackets(s, fn) {
    var out = '', i = 0;
    for (;;) {
      var a = s.indexOf('[', i), b = a < 0 ? -1 : s.indexOf(']', a);
      if (b < 0) return out + s.slice(i);
      out += s.slice(i, a) + fn(s.slice(a + 1, b), s.slice(a, b + 1)); i = b + 1;
    }
  }
  function inBrackets(s) { var l = []; brackets(s, function (c) { l.push(c); return ''; }); return l; }

  /** "{name: value}", "{name value}" or "{name}" → [line, name, value after a colon, value after a space], else null. */
  function dir(raw) {
    var t = str(raw).trim(); if (t.charAt(0) !== '{' || t.charAt(t.length - 1) !== '}' || t.length < 3) return null;
    var inn = t.slice(1, -1).trim(), m = inn.match(/^[a-zA-Z_][\w-]*/); if (!m) return null;
    var rest = inn.slice(m[0].length), v = rest.trim();
    if (!v) return [raw, m[0], undefined, undefined];
    if (v.charAt(0) === ':') return [raw, m[0], v.slice(1).trim(), undefined];
    return /^\s/.test(rest) ? [raw, m[0], undefined, v] : null;
  }
  /** A line that is one { } and nothing else → what dir() says, else null. "{c: HH} Harbor lights {STOP}" is a sung line. */
  function dirOf(raw) {
    var t = str(raw).trim(), d = 0;
    if (t.charAt(0) !== '{' || t.charAt(t.length - 1) !== '}') return null;
    for (var i = 0; i < t.length; i++) {
      if (t.charAt(i) === '{') d++;
      else if (t.charAt(i) === '}' && --d === 0 && i < t.length - 1) return null;
    }
    return dir(t);
  }
  /** "{soc}{c: softly}": several directives on one line and nothing else are read as lines of their own. */
  function lineOut(raw) {
    var bits = /^\s*(?:\{[^{}]*\}\s*){2,}$/.test(raw) ? raw.match(/\{[^{}]*\}/g) : null;
    return bits && bits.every(function (b) { var m = dir(b); return m && KNOWN.test(m[1]); }) ? bits : [raw];
  }
  var RE_LETTER = /[a-z\u00c0-\u024f\u0370-\u1fff\u3040-\ud7ff]/i, RE_OTHER_SCRIPT = /[\u0370-\u1fff\u3040-\ud7ff]/;
  var RE_HUM = /^(?:h+m+|m+|s+h+|p+s+t+|t+s+k+|b+r+|g+r+|hmph|psst)$/i, RE_QUALITY = /^(?:sus|aug|maj|min|add|dim|dom|alt|omit)$/i;
  var RE_ALSO_WORD = /^(?:Des|Bes|Bis|Dis|Ges|Ces|Fes|His|Ais|Es|As|Ama|Ami|Ema|Emi|Ebb|[A-H]o)$/, RE_PLAIN_WORD = /^(?:go|ho|ebb|halt|Halt)$/, RE_LOW_SURE = /[\d#♯♭\/]|^(?:[c-gb]|[b-g]m|fis|gis|cis)$|(?:min|maj|dim|sus|aug)$/;
  var CAPS_WORDS = /^(?:GO|HO|HA|HE|HI|BE|BY|AN|AT|AH|ALL|AND|ARE|ANY|BUT|BYE|BAD|BIG|BOY|CAN|CRY|DAY|DID|EVE|EYE|FAR|FLY|FOR|FUN|GET|GOD|GOT|HAD|HAS|HER|HEY|HIM|HIS|HOT|HOW)$/;
  function strip(w) { var a = 0, b = w.length, on = /[\w\u00c0-\u024f\u0370-\u1fff\u3040-\ud7ff]/; while (a < b && !on.test(w.charAt(a))) a++; while (b > a && !on.test(w.charAt(b - 1))) b--; return w.slice(a, b); }
  /** One word inside [ ]: 'chord' · 'num' (6m, IV) · 'solf' / 'low' / 'also' / 'one' (could be either) · 'word' · 'sign' · '' (no idea). */
  function token(w, i) {
    if (!w || w.length > 60) return w ? 'word' : 'sign';
    if (/^\(?\d?[x×]\d?\)?$/.test(w) || !RE_LETTER.test(w) && !/\d/.test(w)) return 'sign';
    if (i > 0 && /^[#b♯♭+(-]*(?:add|sus|maj|min|m|no|omit)?\d+\)*$/.test(w)) return 'sign';
    var c = w.replace(/\(?[x×]\s?\d\)?$/, '') || w, bare = strip(c);
    if (c.length <= 24) {
      if (RE_NC.test(c)) return 'chord';
      if (/^(?:Go|Ho)$/.test(bare) || RE_PLAIN_WORD.test(bare)) return 'word';
      if (/^dos$/i.test(bare)) return '';
      var said = c.replace(/^([\^_*(]*[A-Ha-h])-?(flat|sharp)/i, function (m, a, b) { return a.toUpperCase() + (/f/i.test(b) ? 'b' : '#'); }).replace(/^([A-H])\.(m|maj|min)(?=\.|$)/, '$1$2');   // Bflat, A.m.
      if (said !== c && RE_CHORD.test(said)) return 'chord';
      if (RE_CHORD.test(c) && bare !== 'Do') return RE_ALSO_WORD.test(bare) ? 'also' : 'chord';
      if (RE_NUM.test(c)) return 'num';
      if (RE_ROMAN.test(bare)) return /^[IiVv]$/.test(bare) ? 'one' : 'num';
      if (RE_SOLFEGE.test(c)) return /[\d#♯♭\/]/.test(c) ? 'chord' : 'solf';
      if (RE_LOW.test(c)) return RE_LOW_SURE.test(bare) ? 'chord' : 'low';
    }
    if (/\d/.test(bare)) return '';
    if (RE_OTHER_SCRIPT.test(bare)) return 'word';
    if (bare.length < 2) return 'one';
    if (RE_QUALITY.test(bare) || /^[A-H][#b♯♭]?(?:aj|mj|mja|mai|sus|dim|aug|min|maj)/.test(bare) || (/^[A-H][A-Z]{1,2}$/.test(bare) && !CAPS_WORDS.test(bare))) return '';   // a chord with a slip in it
    return /[aeiouy\u00c0-\u024f]/i.test(bare) || RE_HUM.test(bare) ? 'word' : '';
  }
  function tokensOf(t) {
    var one = token(t, 0); if (one === 'chord' || one === 'num') return [{ w: t, k: one }];
    return t.split(/(?:->|→|[\s|,_:>–—-])+/).filter(Boolean).map(function (w, i) { return { w: w, k: token(w, i) }; });
  }
  function solfRoot(w) { var m = strip(w).toLowerCase().match(/^(?:do|re|mi|fa|sol|la|si|ti)/); return m ? m[0] : ''; }
  /** What the song's own brackets settle: does it use letters, small letters, German names, Do Re Mi, or numbers? */
  function namesIn(text) {
    var n = { letters: 0, low: 0, german: 0, num: 0, solfege: false }, so = {}, seen = {};
    str(text).split('\n').forEach(function (row) {
      if (row.indexOf('[') < 0) return;
      inBrackets(row).forEach(function (c) {
        c = c.trim(); if (!c || c.length > 60 || seen['$' + c]) return; seen['$' + c] = 1;
        var ts = tokensOf(c); if (ts.some(function (t) { return t.k === 'word' || t.k === ''; })) return;
        ts.forEach(function (t) {
          var root = solfRoot(t.w);
          if (t.k === 'solf' || (t.k === 'chord' && root && RE_SOLFEGE.test(t.w))) { if (ts.length === 1 || !ts.every(function (x) { return solfRoot(x.w) === root; })) so[root] = 1; }
          else if (t.k === 'chord') { n.letters++; if (/^[a-h]/.test(strip(t.w))) n.low++; if (/^(?:H|[A-H]is|[A-H]es|Asm|Esm)/.test(strip(t.w))) n.german++; }
          else if (t.k === 'num' || (t.k === 'one' && RE_ROMAN.test(strip(t.w)))) n.num++;
        });
      });
    });
    var k = Object.keys(so).length; n.solfege = k > 1 && k > n.letters;
    return n;
  }
  /**
   * A [ ] of a song: 'chord' (or 'num': numbers) · 'mark' [RD] · 'remark' [*Riff] · 'sign' [x2] · 'words', sung · 'unsure', which
   * is never put on stage and is quoted on the import page. names: namesIn(the song), which settles [am], [La], [Es] and [I].
   */
  function kindOf(inner, names) {
    var t = str(inner).trim(), n = names || {}, key = '$' + t;
    if (n._k && n._k[key]) return n._k[key];
    var k = kind1(t, n); if (names) { names._k = names._k || {}; names._k[key] = k; }
    return k;
  }
  function kind1(t, n) {
    if (/^\*/.test(t)) return 'remark';
    if (!t || (!RE_LETTER.test(t) && !/\d/.test(t))) return 'sign';
    if (L.isMark(t)) return 'mark';
    if (RE_NC.test(t)) return 'chord';
    if (L.labelOf(t) || /\d\s*(?:bars?|measures?|beats?|times?|x)\b/i.test(t)) return 'unsure';   // "[Chorus] Harbor…", "[8 bars]": about the song
    var ts = tokensOf(t).filter(function (x) { return x.k !== 'sign'; });
    if (!ts.length) return 'sign';
    var has = function (k) { return ts.some(function (x) { return x.k === k; }); };
    if (!has('word')) {
      if (has('')) return /^\d{1,2}$/.test(t) ? 'sign' : 'unsure';
      var root = solfRoot(ts[0].w);
      if (ts.length > 1 && root === 'la' && ts.every(function (x) { return /^\W*la\W*$/i.test(x.w); })) return 'words';   // [la la la]
      var ok = ts.every(function (x) {
        return x.k === 'chord' || x.k === 'num' || (x.k === 'solf' && n.solfege) || (x.k === 'low' && n.low) ||
          (x.k === 'also' && n.german) || (x.k === 'one' && n.num > 1 && RE_ROMAN.test(strip(x.w)));
      });
      return !ok ? 'unsure' : has('num') && !has('chord') ? 'num' : 'chord';
    }
    if (ts.some(function (x) { return x.k === 'chord' && !/^(?:A|Am)$/.test(strip(x.w)) || x.k === 'num'; })) return 'unsure';   // "[D hold]"
    return 'words';
  }
  /** Is this [ ] kept out of the sung line? */
  function notWords(inner, names) { return kindOf(inner, names) !== 'words'; }

  function rtrim(s) { var i = s.length; while (i && /\s/.test(s.charAt(i - 1))) i--; return s.slice(0, i); }
  function str(v) { return v == null ? '' : String(v); }
  function cap(s) { s = str(s).trim(); return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function norm(s) { return str(s).toLowerCase().replace(/\s+/g, ' ').replace(/[^a-z0-9 ]/g, '').trim(); }
  /** A chord by letters, sure without the rest of the song (or N.C.). */
  function isChord(s) {
    var t = str(s).replace(/^\*/, '').trim(); if (/^n\.?c\.?$/i.test(t)) return true;
    return t.length <= 60 && tokensOf(t).every(function (x, i, a) { return x.k === 'chord' || (x.k === 'sign' && a.length > 1); }) && RE_LETTER.test(t);
  }

  /** One line of a song → { text, chords (the line as written, when it has chords), fmt, chordOnly, hid: the [ ] it wasn't sure of }. */
  function lyricLine(raw, names) {
    var line = str(raw);
    var hasChords = false;
    var fmt = '';
    var tg = []; tags(line, function (t) { tg.push(t); return t; });
    var any = function (re) { return tg.some(function (t) { return re.test(t); }); };
    if (any(/^<\s*(b|strong)\b/i)) fmt += 'b';
    if (any(/^<\s*(mark|highlight)\b|^<\s*span\b.*background\s*=/i) || /\{\s*soh\s*\}/i.test(line)) fmt += 'h';
    if (any(/^<\s*(i|em)\b/i)) fmt += 'i';
    var keep = noTags(line.replace(/\{\s*(soh|eoh)\s*\}/gi, '')), hid = [];
    // Nothing but [ ], one of them a chord: chords to play. The words among them are said beside the line, never sung.
    var bare = keep.indexOf('[') >= 0 && !brackets(keep, function () { return ''; }).trim(), all = bare ? inBrackets(keep) : [], cues = [];
    bare = bare && all.length > 1 && all.some(function (c) { var k = kindOf(c, names); return k === 'chord' || k === 'num' || (k === 'unsure' && !L.labelOf(c) && !/\s/.test(c.trim())); });
    var text = brackets(keep, function (c, m) {
      var k = kindOf(c, names); if (k === 'words') { if (!bare) return m; cues.push(c.trim()); return ''; }
      hasChords = true; if (k === 'unsure') hid.push(m); return '';
    });
    text = text.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
    return { text: text, chords: hasChords ? rtrim(keep) : '', fmt: text ? fmt : '', chordOnly: hasChords && !text, hid: hid, cues: cues };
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
      var m = dir(l); if (m && KNOWN.test(m[1])) dirs++;
      if (chords < 3 && l.indexOf('[') >= 0) inBrackets(l).forEach(function (c) { if (chords < 3 && c.length < 13 && isChord(c)) chords++; });
    });
    return dirs >= 1 || chords >= 3;
  }

  function parse(text) {
    var rows = str(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/[^\S\n]{40,}/g, '                                        ').split('\n');
    var meta = {}, parts = [], ignored = {}, stats = { chords: 0, notes: 0, skipped: 0 };
    var sec = null, cur = null, pending = [], left = [], names = namesIn(text), byName = {}, chorusAt = null, afterTab = false;
    function leave(why, t) { t = str(t).replace(/\s+/g, ' ').trim(); if (t) left.push({ why: why, text: t }); }
    var counts = { verse: 0 };

    function block(label, kind, extra) {
      return Object.assign({ label: label || '', kind: kind || '', lines: [], chords: [], fmt: [], notes: pending.splice(0), chordLines: [], labelled: !!label, times: 1 }, extra || {});
    }
    function findPart(label) { return byName['$' + norm(label)] || null; }
    function lastChorus() { return chorusAt; }
    function repeatOf(p, label) {
      var c = L.copyPart(p); c.label = label || p.label; c._kind = p._kind; delete c.notes;
      return c;
    }
    function push(p) { parts.push(p); if (p.inst) return; byName['$' + norm(p.label)] = p; if (p._kind === 'chorus' || /chorus/i.test(p.label)) chorusAt = p; }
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
      var t = noTags(str(textN)).trim();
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
    /** Does this row of a tab or grid say anything in words (not strings, bars or chords)? */
    function wordy(raw) {
      var bl = raw.match(/^\s*\[([^\[\]]{1,60})\]/); if (bl && L.labelOf(bl[1])) return true;   // [Verse 1]
      return brackets(raw, function (c) { return kindOf(c, names) === 'words' ? c : ' '; }).split(/[\s|]+/).some(function (w) { return token(w, 0) === 'word'; });
    }
    /** Strings and frets: "e|--3--5--|", "E -3-5-7-". */
    function tabRow(raw) {
      var t = str(raw).replace(/\s+/g, ''), d = t.split('-').length - 1, b = t.split('|').length - 1;
      return (d > 2 || b > 1) && t.replace(/[-|\d~.\/\\hpbrx()=*^<>:]/gi, '').length <= t.length / 2;
    }
    /** "Intro riff" just above its strings belongs to the tab. */
    function overTab(i) { for (var k = i + 1; k < rows.length && k < i + 4 && rows[k].trim(); k++) if (tabRow(rows[k])) return true; return false; }
    function partName(t) { var l = t.length < 80 && L.labelOf(t); return l && !l.rest ? l : null; }
    /** A key, tempo, time … the song can use? Else null, and it is quoted. */
    function fit(slot, arg, colon) {
      var k;
      if (slot === 'key') { k = readKey(arg); return k && (colon || !k.rest) ? k : null; }
      if (slot === 'tempo') { k = Math.round(parseFloat(arg)); return k >= 30 && k <= 300 ? {} : null; }
      if (slot === 'time') { k = arg.match(/^(\d{1,2})\s*\/\s*(\d{1,2})$/); return k && +k[1] > 0 && [2, 4, 8, 16].indexOf(+k[2]) >= 0 ? {} : null; }
      return slot !== 'capo' || /\d/.test(arg) ? {} : null;
    }

    var one = rows; rows = []; one.forEach(function (x) { lineOut(x).forEach(function (y) { rows.push(y); }); });
    /** The block that follows is this part. */
    function named(lab) {
      if (!lab) return false;
      flush(); cur = block(lab.label, '', { times: lab.times || 1, repeat: !!lab.repeat, fromComment: true });
      return true;
    }
    rows.forEach(function (raw, ri) {
      // ChordPro's own comment lines, a commented-out "# [G]old line" too. "#1 in my heart" is sung, "#1 verse" is a heading.
      if (/^\s*#/.test(raw)) { var no1 = raw.match(/^\s*#\d+\s+([a-z].*)$/i); if (!no1 || partName(no1[1])) { leave('comment', raw); return; } }
      var m = dirOf(raw);
      if (m) {
        var name = m[1].toLowerCase(), colon = m[2] != null, arg = str(colon ? m[2] : m[3]).trim();
        var whole = raw.trim().slice(1, -1).trim();
        if (META[name]) {
          var slot = META[name]; if (!arg) return;
          var f = fit(slot, arg, colon), val = f && f.key || arg;
          if (f && !meta[slot]) { meta[slot] = val; if (f.rest) leave('brace', raw); return; }
          // {key change}: words for the band, not the song's key. {key: E} after another, or {tempo: Slowly}: said on the import page.
          if (!colon) note(whole); else if (meta[slot] !== val || f && f.rest) leave('brace', raw);
          return;
        }
        if (Object.prototype.hasOwnProperty.call(COMMENT, name)) {
          if (!sec && named(partName(arg))) return;
          note(arg, COMMENT[name]);
          return;
        }
        var so = name.match(/^start_of_(\w+)$/), eo = name.match(/^end_of_(\w+)$/);
        if (SECTION[name] || so) {
          flush();
          var kind = SECTION[name] || so[1].toLowerCase(); var code = /^(abc|ly|svg|musicxml)$/.test(kind); if (code) kind = 'tab';   // notation for other programs: never words
          var given = labelArg(arg); if (given.length > 60) { note(given); given = ''; }
          var gl = given && L.labelOf ? L.labelOf(given) : null;
          sec = { kind: kind, code: code, open: (kind === 'tab' || kind === 'grid') && !closed(ri) };
          cur = block(gl ? gl.label : cap(given), kind, { times: gl && gl.times > 1 ? gl.times : 1 });
          if (kind === 'tab' || kind === 'grid') stats.skipped++;
          return;
        }
        if (END[name] || eo) { flush(); sec = null; note(arg); return; }
        if (name === 'chorus') {
          flush();
          var ch = lastChorus(), xn = arg.match(/^\(?(?:[x×]\s*(\d)|(\d)\s*[x×])\)?$/i);
          if (xn && ch) { var cx = repeatOf(ch, ch.label); if (+(xn[1] || xn[2]) > 1) cx.times = +(xn[1] || xn[2]); push(cx); return; }
          if (xn && named(partName(whole))) return;
          if (ch) push(repeatOf(ch, labelArg(arg) || ch.label));
          else if (arg) note(whole); else leave('setting', raw);
          return;
        }
        if (name === 'new_song' || name === 'ns') return;
        if (!colon && !sec && named(partName(whole))) return;   // {Pre-Chorus}, {Verse 1}, {Tag}
        ignored[name] = (ignored[name] || 0) + 1;
        if (/^(soh|eoh)$/.test(name)) return;
        var base = name.split('-')[0], forOne = name !== base && (KNOWN.test(base) || SETTING.test(base)) && (colon || !arg);   // {comment-guitar: …}: for one instrument
        if (UNSUNG.test(name) || forOne || (SETTING.test(name) && (colon || !arg || /^(define|chord|meta|image|(?:text|chord|tab)(?:font|size|colou?r))$/.test(name) || /^\d/.test(arg)))) leave('setting', raw);
        else if (colon) leave('brace', raw); else note(whole);
        return;
      }
      if (sec && (sec.kind === 'tab' || sec.kind === 'grid')) {
        if (!wordy(raw) || (sec.code && !sec.open)) return;
        if (!sec.open || tabRow(raw) || overTab(ri)) { leave('tab', raw); return; }
        flush(); sec = null; afterTab = true;   // the tab has no end of its own: the words after it are the song again
      }
      if (afterTab && raw.indexOf('[') < 0 && tabRow(raw)) { if (wordy(raw)) leave('tab', raw); return; }
      // "[Chorus]" or "[Verse 2] x2" alone on a line is a part name, not a chord.
      var bl = raw.match(/^\s*\[([^\]]+)\]\s*(?:\(?\s*[x×]\s*\d\s*\)?)?\s*$/);
      if (bl && L.isMark(bl[1])) { note(raw.trim().replace(/^\[\s*|\s*\]/g, '')); return; }
      if (bl && L.labelOf && L.labelOf(raw) && (!isChord(bl[1]) && kindOf(bl[1], names) !== 'chord' || /^\s*\(?tacet/i.test(bl[1]))) {
        flush();
        var lb2 = L.labelOf(raw), tail = L.labelTail(raw, lb2.label);
        if (tail) { lb2.label = tail.label; if (tail.left) leave('label', tail.left); }
        cur = block(lb2.label, sec ? sec.kind : '', { times: lb2.times || 1, repeat: !!lb2.repeat, fromLabel: true });
        return;
      }
      var ln = lyricLine(raw, names);
      ln.hid.forEach(function (b) { leave(L.labelOf(b.slice(1, -1)) ? 'name' : 'bracket', b); });
      if (ln.cues.length) note(ln.cues.join(' '));
      if (ln.chords.indexOf('*') >= 0) inBrackets(ln.chords).forEach(function (c) { var t = c.trim().replace(/^\*+/, ''); if (/^\s*\*/.test(c) && RE_LETTER.test(t) && !isChord(t)) leave('remark', '[' + c + ']'); });
      if (!ln.text && !ln.chordOnly) {   // a blank line
        if (!sec) flush();
        return;
      }
      if (ln.chordOnly) {
        var inside = inBrackets(raw).map(function (c) { return c.trim(); }), marks = inside.filter(L.isMark);
        if (marks.length) { note(marks.join(' ')); if (marks.length === inside.filter(Boolean).length) return; }
        stats.chords += inside.length;
        if (!cur) cur = block('', '');
        cur.chordLines.push(ln.chords);
        return;
      }
      // "[Chorus]" or "Verse 2:" outside a section, with no chords in it: a label, as in pasted lyrics.
      if (!sec && !ln.chords && L.labelOf) {
        var lb = L.labelOf(noTags(raw));
        if (lb) {
          flush();
          cur = block(lb.label, '', { times: lb.times || 1, repeat: !!lb.repeat, fromLabel: true });
          if (lb.rest) { cur.lines.push(lb.rest.trim()); cur.chords.push(''); cur.fmt.push(''); }
          return;
        }
      }
      if (ln.chords) stats.chords += inBrackets(ln.chords).length;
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
    if (meta.artist && meta.subtitle && meta.subtitle !== meta.artist) leave('brace', '{subtitle: ' + meta.subtitle + '}');
    if (meta.key) out.key = meta.key;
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
