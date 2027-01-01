/**
 * OOT_LYRICS (STAGE-LYRICS, approved Dec 24: on-stage lyrics, phases 1-3). The band's own words for each song, and
 * the timing that lets Stage mode move the gold line by itself.
 *
 *  Where they live: bands/{b}/lyrics/{songId}, one record per song, read only when it's needed (Song details, Stage
 *  mode), never in the song details every phone listens to. { songId, text, parts: [{ label, lines: [..], inst? }],
 *  timing: null | { t: [seconds from the first sung line, one per stage line], n, t0, src: 'yt' | 'live', yt, by, at },
 *  updatedBy, updatedAt }. Members read them (subs too: they see the setlist); whoever can edit songs edits them.
 *  Private to the band: never in a public share, a notification, the share-setlist text or the feedback form.
 *
 *  Pure (unit-tested): parse(text), toText(parts), expandRepeats(parts), lines(parts), follower(times).
 *  Plain text throughout: shown exactly as typed, always through textContent (SAFE-TEXT), never as HTML.
 */
(function (root) {
  'use strict';

  var MAX_TEXT = 20000, MAX_PARTS = 80, MAX_LINES = 600;
  var WORDS = '(?:pre[- ]?chorus|post[- ]?chorus|verse|chorus|bridge|intro|outro|refrain|hook|tag|coda|vamp|ending|interlude|break(?:down)?|' +
    'instrumental|(?:guitar |keys |keyboard |piano |sax |bass |drum |harmonica |fiddle |organ )?solo|middle 8|turnaround|ad[- ]?lib)';
  // "Verse 2:", "CHORUS", "Chorus x2", "Chorus (x2)", "Guitar solo - 16 bars"
  var RE_WORD = new RegExp('^\\s*(' + WORDS + '(?:\\s*\\d{1,2})?)\\s*(?:\\s*[-–]\\s*([^x×(:]{1,30}?))?\\s*(?:\\(?\\s*[x×]\\s*(\\d)\\s*\\)?)?\\s*:?\\s*$', 'i');
  // "[Verse 1]", "[Chorus: Mira Holt]", "[Chorus x2]", "(Chorus)", "(Repeat chorus x2)"
  var RE_BRACKET = /^\s*\[\s*([^\]]{1,60}?)\s*\]\s*(?:\(?\s*[x×]\s*(\d)\s*\)?)?\s*$/;
  var RE_PAREN = new RegExp('^\\s*\\(\\s*((?:repeat\\s+)?' + WORDS + '(?:\\s*\\d{1,2})?)\\s*(?:[x×]\\s*(\\d))?\\s*\\)\\s*(?:[x×]\\s*(\\d))?\\s*$', 'i');
  var RE_REPEAT = new RegExp('^\\s*[\\[(]?\\s*repeat\\s+(' + WORDS + '(?:\\s*\\d{1,2})?)\\s*(?:[x×]\\s*(\\d))?\\s*[\\])]?\\s*$', 'i');
  // "Chorus: Harbor lights are burning low" (a label with the first line after it)
  var RE_INLINE = new RegExp('^\\s*(' + WORDS + '(?:\\s*\\d{1,2})?)\\s*:\\s*(\\S.*)$', 'i');
  var RE_INST = /solo|instrumental|intro|outro|interlude|break|turnaround|vamp/i;
  var JUNK = [/^\d*\s*embed$/i, /^you might also like$/i, /^\d+\s+contributors?\b/i, /^translations?$/i];

  function str(v) { return v == null ? '' : String(v); }
  function rtrim(s) { var i = s.length; while (i && /\s/.test(s.charAt(i - 1))) i--; return s.slice(0, i); }   // not a pattern: slow on long runs of spaces
  function clean(s) { return rtrim(str(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')); }
  function cap(s) { s = str(s).trim(); return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function norm(l) { return str(l).toLowerCase().replace(/\s+/g, ' ').replace(/[^a-z0-9 ]/g, '').trim(); }

  var RE_SHORT_PART = /^(?:v|vs|vrs|ch|chs|pc|br|brg|br?dg|inst|instr|instrmntl|gtr|rpt|trn)\d{0,2}$/i;
  var RE_SUNG_CAPS = /^(?:HM+|MM+|SH+|PS+T|TSK|GR+|BR+)$/, RE_CAPS_CHORD = /^(?:NC|[A-H]M\d*)$/;   // [FM7], [NC]
  /** IMPORT-WORDS: a performer's own mark, [RD] or [HH]: a few capitals that make no word and aren't a part's short name
   *  or a chord. Alone on a line it's a note there, not a part. */
  function isMark(inner) {
    var t = str(inner).trim();
    return /^[B-DF-HJ-NP-TV-Z]{2,4}\d?$/.test(t) && !RE_SHORT_PART.test(t) && !RE_SUNG_CAPS.test(t) && !RE_CAPS_CHORD.test(t);
  }
  /** IMPORT-WORDS: "[Chorus: Mira Holt]" is the Chorus, and " Mira Holt" is what the name leaves out. In "[Harbor: lights]"
   *  nothing names a part, so the name keeps every word. → { label, left } or null when there is nothing after a colon. */
  function labelTail(line, label) {
    var m = str(line).match(RE_BRACKET), i = m ? m[1].indexOf(':') : -1;
    if (i < 0 || !m[1].slice(i + 1).trim()) return null;
    var tail = m[1].slice(i + 1).trim(); if (/^\(?\d?\s*[x×]\s*\d?\)?$/.test(tail)) tail = '';   // [Chorus: 2x]
    if (/^repeat\s/i.test(m[1])) return { label: label, left: tail };
    if (RE_WORD.test(m[1].slice(0, i))) return { label: label, left: tail };
    return { label: cap(m[1].replace(/:/g, ',')), left: '' };
  }

  /** One line of pasted text as a label: { label, times, repeat, rest } or null when it's a sung line. */
  function labelOf(line) {
    if (line.length > 2000) return null;   // no part's name, and slow to look at
    if (/\s{20}/.test(line)) line = line.replace(/\s+/g, ' ');
    var m = line.match(RE_REPEAT);
    if (m) return { label: cap(m[1]), times: Number(m[2]) || 1, repeat: true };
    m = line.match(RE_BRACKET);
    if (m) {
      var inner = m[1], times = Number(m[2]) || 1, x = inner.match(/^(.*?)\s*[x×]\s*(\d)$/);
      if (x) { inner = x[1]; times = Number(x[2]) || times; }
      var r = inner.match(/^repeat\s+(.+)$/i);
      if (r) return { label: cap(r[1].split(':')[0]), times: times, repeat: true };
      return { label: cap(inner.split(':')[0].trim()) || 'Part', times: times };
    }
    m = line.match(RE_PAREN);
    if (m) {
      var rp = m[1].match(/^repeat\s+(.+)$/i);
      return { label: cap(rp ? rp[1] : m[1]), times: Number(m[2] || m[3]) || 1, repeat: !!rp };
    }
    m = line.match(RE_INLINE);
    if (m) return { label: cap(m[1]), times: 1, rest: m[2] };
    m = line.match(RE_WORD);
    if (m) return { label: cap(m[1] + (m[2] ? ' - ' + m[2].trim() : '')), times: Number(m[3]) || 1 };
    return null;
  }

  /**
   * Pasted or typed text → parts. Blank lines separate parts; a label line ([Chorus], "Verse 2:", "Chorus x2") starts
   * one. A label on its own that names an earlier part ("[Chorus]", "Repeat chorus") repeats that part's lines; any
   * other label on its own is an instrumental line (a solo, an intro). Parts without a label are named: a block sung
   * twice is the Chorus, the others Verse 1, Verse 2… "x2" is kept as `times` so the editor can offer to write it out.
   */
  /** imp (an import only, IMPORT-WORDS): { left: [] } collects what isn't brought in ({ why, text }), [RD] alone on a line
   *  becomes a note, and nothing is cut at a limit (the import page names the limit instead). */
  function parse(text, imp) {
    var pend = [];
    var rows = str(text).replace(/\r\n?/g, '\n').split('\n').map(clean);
    var raw = [], cur = null;
    function flush() { if (cur && (cur.lines.length || cur.label)) raw.push(cur); cur = null; }
    function begin(o) { if (pend.length) o.notes = pend.splice(0); return o; }
    rows.forEach(function (line) {
      if (!line.trim()) { flush(); return; }
      if (JUNK.some(function (re) { return re.test(line.trim()); })) { if (imp) imp.left.push({ why: 'site', text: line.trim() }); return; }
      var mk = imp && line.match(/^\s*\[([^\]]+)\]\s*$/);
      if (mk && isMark(mk[1])) {
        var n = { at: cur ? cur.lines.length : 0, text: mk[1].trim() };
        if (cur) (cur.notes = cur.notes || []).push(n); else pend.push(n);
        return;
      }
      var lab = labelOf(line);
      if (lab) {
        var tail = imp && labelTail(line, lab.label);
        if (tail) { lab.label = tail.label; if (tail.left) imp.left.push({ why: 'label', text: tail.left }); }
        flush();
        cur = begin({ label: lab.label, lines: [], times: lab.times, repeat: !!lab.repeat, labelled: true });
        if (lab.rest) cur.lines.push(lab.rest.trim());
        return;
      }
      if (!cur) cur = begin({ label: '', lines: [], times: 1, labelled: false });
      cur.lines.push(line.replace(/^\s+/, ''));
    });
    flush();
    // Label-only parts: a repeat of an earlier part, or an instrumental line.
    var out = [], last = {}, lastFam = {}, fam = function (n) { return n.replace(/\s*\d+$/, ''); };
    raw.forEach(function (p) {
      if (!p.lines.length) {
        var want = norm(p.label).replace(/^repeat /, ''), src = last['$' + want] || lastFam['$' + fam(want)];
        if (src) p = { label: src.label, lines: src.lines.slice(), times: p.times, labelled: true, notes: p.notes };
        else p = { label: p.label, lines: [], inst: true, times: 1, labelled: true, notes: p.notes };
      }
      out.push(p);
      if (!p.inst && p.lines.length) { var n = norm(p.label); last['$' + n] = p; lastFam['$' + fam(n)] = p; }
    });
    // Unlabelled blocks: the same words as a labelled part take its label; sung twice → Chorus; else Verse n.
    var verses = out.filter(function (p) { return p.labelled && /^verse\b/i.test(p.label); }).length, same = {};
    var keys = out.map(function (p) { var k = '$' + p.lines.map(norm).join('|'), g = same[k] = same[k] || { n: 0, name: '' }; g.n++; if (p.labelled && !g.name) g.name = p.label; return k; });
    out.forEach(function (p, i) {
      if (p.labelled) return;
      var g = same[keys[i]];
      if (g.name) p.label = g.name;
      else if (g.n > 1) p.label = g.name = 'Chorus';
      else p.label = 'Verse ' + (++verses);
    });
    if (pend.length) {   // marks after the last line
      var lp = out[out.length - 1];
      pend.forEach(function (n) { if (lp) (lp.notes = lp.notes || []).push({ at: lp.lines.length, text: n.text }); else imp.left.push({ why: 'note', text: n.text }); });
    }
    return (imp ? out : out.slice(0, MAX_PARTS)).map(function (p) {
      var o = { label: str(p.label).slice(0, 60), lines: imp ? p.lines : p.lines.slice(0, MAX_LINES) };
      if (p.inst) o.inst = true;
      if (p.notes) o.notes = p.notes;
      if (p.times > 1) o.times = Math.min(p.times, 9);
      return o;
    });
  }

  /** Parts → text, in the form parse() reads back the same way (labels in brackets, a blank line between parts). */
  function toText(parts) {
    return (parts || []).map(function (p) {
      var head = '[' + str(p.label || 'Part').replace(/[\[\]]/g, '') + ']' + (p.times > 1 ? ' x' + p.times : '');
      return [head].concat(p.inst ? [] : (p.lines || [])).join('\n');
    }).join('\n\n');
  }

  /** A part copied with what a ChordPro import adds (STAGE-LYRICS-CHORDPRO): fmt (per line: '', 'b' bold, 'h'
   *  highlighted, 'i' italic, or a mix), chords (per line: the line with its [G] chords, kept for the later chords
   *  feature and never shown yet) and notes (performer notes: [{ at: the line they come before, text, s }]). */
  function copyPart(p) {
    var c = { label: p.label, lines: (p.lines || []).slice() };
    if (p.inst) c.inst = true;
    if (p.fmt) c.fmt = p.fmt.slice();
    if (p.chords) c.chords = p.chords.slice();
    if (p.notes) c.notes = p.notes.map(function (n) { return Object.assign({}, n); });
    return c;
  }
  /** "Chorus x2" written out: the part twice, in the order it's sung. */
  function expandRepeats(parts) {
    var out = [];
    (parts || []).forEach(function (p) {
      var n = Math.max(1, Number(p.times) || 1);
      for (var i = 0; i < n; i++) out.push(copyPart(p));
    });
    return out;
  }
  /** "Chorus x2" kept once: the x2 is dropped. */
  function keepOnce(parts) { return (parts || []).map(copyPart); }
  /**
   * The editor's text holds only the words, so after an edit the formatting, chords and notes an import brought are
   * carried over to every line that is still there (same part name, same words); a changed line loses them.
   */
  function carry(oldParts, newParts) {
    var olds = (oldParts || []).filter(function (p) { return p.fmt || p.chords || p.notes; });
    if (!olds.length) return newParts;
    var used = [];
    return (newParts || []).map(function (np) {
      var k = -1;
      for (var j = 0; j < olds.length; j++) if (used.indexOf(j) < 0 && norm(olds[j].label) === norm(np.label)) { k = j; break; }
      if (k < 0) for (var j2 = 0; j2 < olds.length; j2++) if (norm(olds[j2].label) === norm(np.label)) { k = j2; break; }
      if (k < 0) return np;
      used.push(k);
      var op = olds[k], c = copyPart(np), map = {};
      delete c.fmt; delete c.chords; delete c.notes;
      var taken = {};
      (op.lines || []).forEach(function (l, oi) { for (var ni = 0; ni < c.lines.length; ni++) if (c.lines[ni] === l && !taken[ni]) { map[oi] = ni; taken[ni] = 1; break; } });
      var mapped = function (oi) { return Object.prototype.hasOwnProperty.call(map, oi) ? map[oi] : -1; };
      if (op.fmt) { var f = c.lines.map(function () { return ''; }); op.fmt.forEach(function (v, oi) { var ni = mapped(oi); if (ni >= 0) f[ni] = v; }); if (f.some(Boolean)) c.fmt = f; }
      if (op.chords) {
        if (np.inst && op.inst) c.chords = op.chords.slice();
        else { var ch = c.lines.map(function () { return ''; }); op.chords.forEach(function (v, oi) { var ni = mapped(oi); if (ni >= 0) ch[ni] = v; }); if (ch.some(Boolean)) c.chords = ch; }
      }
      if (op.notes) {
        var ns = [];
        op.notes.forEach(function (n) {
          var at = n.at >= (op.lines || []).length ? c.lines.length : (n.at === 0 ? 0 : mapped(n.at));
          if (at >= 0) ns.push(Object.assign({}, n, { at: at }));
        });
        if (ns.length) c.notes = ns;
      }
      return c;
    });
  }

  /** The lines Stage mode steps through, in order: a sung line each, and one line for each instrumental part. */
  function lines(parts) {
    var out = [];
    (parts || []).forEach(function (p, pi) {
      var label = str(p.label) + (p.times > 1 ? ' ×' + p.times : '');
      var notesAt = function (li) { return (p.notes || []).filter(function (n) { return n && n.text && (n.at === li || (li === 0 && !(n.at > 0))); }); };
      if (p.inst || !(p.lines || []).length) {
        var o = { text: str(p.label), part: pi, label: label, first: true, inst: true };
        var all = (p.notes || []).filter(function (n) { return n && n.text; }); if (all.length) o.notes = all;
        out.push(o); return;
      }
      var nl = p.lines.length;
      p.lines.forEach(function (l, li) {
        var o = { text: str(l), part: pi, label: label, first: li === 0 };
        var f = p.fmt && p.fmt[li]; if (f) o.fmt = f;
        var ns = notesAt(li); if (ns.length) o.notes = ns;
        if (li === nl - 1) { var after = (p.notes || []).filter(function (n) { return n && n.text && n.at >= nl; }); if (after.length) o.after = after; }
        out.push(o);
      });
    });
    return out;
  }
  /** Where each part starts: [{ label, at }] (at = index in lines()). */
  function partStarts(parts) {
    return lines(parts).map(function (l, i) { return l.first ? { label: l.label, at: i, part: l.part, inst: !!l.inst } : null; }).filter(Boolean);
  }
  /** Counts for the song card: "4 parts · 22 lines". */
  function summary(parts) {
    var ls = lines(parts), sung = ls.filter(function (l) { return !l.inst; }).length;
    return { parts: (parts || []).length, lines: sung, steps: ls.length };
  }
  /** Saved timing that still fits these lyrics (one time per stage line), else null. */
  function timingFor(doc) {
    if (!doc || !doc.timing || !Array.isArray(doc.timing.t)) return null;
    var n = lines(doc.parts).length;
    if (doc.timing.t.length !== n || n < 1) return null;
    if (doc.timing.t.some(function (x) { return typeof x !== 'number' || !isFinite(x); })) return null;
    return doc.timing;
  }
  /**
   * When each line starts, in seconds from the song's start (beat 1 after the count-in), at tonight's BPM. The map is
   * kept in beats when the song had a BPM, so a song played at its BPM (with the click) lines up whatever the record's
   * speed; with no BPM it's the seconds as tapped.
   */
  function timesAt(timing, bpm) {
    if (!timing) return null;
    bpm = Number(bpm) || 0;
    if (Array.isArray(timing.b) && timing.b.length === timing.t.length && bpm > 0) return timing.b.map(function (b) { return Math.round(b * 60 / bpm * 1000) / 1000; });
    return timing.t.slice();
  }
  /** Tap-along taps → the saved map: `start` is the recording's time at the song's first downbeat, `taps` each line's. */
  function mapFromTaps(start, taps, bpm) {
    bpm = Number(bpm) || 0;
    var t = taps.map(function (x) { return Math.round((x - start) * 100) / 100; });
    var out = { t: t, n: t.length, start: Math.round(start * 100) / 100, bpm: bpm > 0 ? bpm : 0 };
    if (bpm > 0) out.b = t.map(function (x) { return Math.round(x * bpm / 60 * 100) / 100; });
    return out;
  }
  /**
   * The count-in before the song starts (STAGE-GIG-FIXES, Rich Dec 25: "The Count in is too short. it's on me too
   * fast. i need two more bars of count in."). The cue bar (READY · SET · 3 · 4) and then the count-in the singer says
   * to the band (1 · 2 · 3 · 4), one click each, on the song's meter. The count-in is 1 to 8 bars: this device's Stage
   * setting (devBars), 3 bars unless changed (it was 1). A song's own saved count-in (countBars, 1 or 2 from the timing
   * screen) is a floor: a song set to 2 bars never gets fewer, and a song saved with 1 (the timing screen's old default,
   * never a real choice) takes the device's. With no BPM: a plain countdown in seconds (default 3).
   */
  var COUNT_BARS = 3;
  function countBarsFor(doc, devBars) {
    var dev = devBars != null && devBars !== '' && isFinite(Number(devBars)) ? Math.max(1, Math.min(8, Math.round(Number(devBars)))) : COUNT_BARS;
    var own = Number(doc && doc.countBars) === 2 ? 2 : 1;
    return Math.max(dev, own);
  }
  function countIn(doc, beatMs, clicks, devBars) {
    beatMs = Number(beatMs) || 0; clicks = Math.max(1, Math.min(16, Math.round(Number(clicks) || 4)));
    var bars = countBarsFor(doc, devBars);
    var secs = Math.max(0, Math.min(15, doc && doc.countSec != null ? Number(doc.countSec) || 0 : 3));
    if (!(beatMs > 0)) return { bars: 0, clicks: 0, beatMs: 1000, cueMs: 0, ms: secs * 1000, secs: secs };
    return { bars: bars, clicks: clicks, beatMs: beatMs, cueMs: clicks * beatMs, ms: bars * clicks * beatMs };
  }
  /** "3:45" (or plain seconds) as seconds; 0 when unknown. */
  function durSec(d) {
    var s = String(d == null ? '' : d).trim(), m = /^(\d{1,3}):([0-5]\d)$/.exec(s);
    if (m) return Number(m[1]) * 60 + Number(m[2]);
    return /^\d{2,4}$/.test(s) ? Number(s) : 0;
  }
  /**
   * STAGE-GIG-FIXES (Rich Dec 25: "there will hardly ever be a time during a live gig when i'll be able to reach for
   * the screen to tap it"). A song with no timing yet still moves by itself: an even pace from the song's start (beat
   * 1 after the count-in). An instrumental line (a solo) counts as 4 sung lines. The pace comes from the song's length
   * when it's known (the last line ends with the song), else 2 bars a line at the BPM, else 4 seconds a line.
   * -> { times: [seconds per line], unit (seconds a sung line), from: 'length' | 'bpm' | 'default' }
   */
  function evenTimes(ls, o) {
    o = o || {};
    var w = (ls || []).map(function (l) { return l && l.inst ? 4 : 1; });
    var sum = w.reduce(function (a, b) { return a + b; }, 0);
    if (!sum) return { times: [], unit: 0, from: 'default' };
    var dur = Number(o.dur) || 0, beatMs = Number(o.beatMs) || 0, clicks = Number(o.clicks) || 4, unit, from;
    if (dur >= 30 && dur <= 1800) { unit = dur / sum; from = 'length'; }
    else if (beatMs > 0) { unit = 2 * clicks * beatMs / 1000; from = 'bpm'; }
    else { unit = 4; from = 'default'; }
    unit = Math.max(1.5, Math.min(20, unit));
    var t = 0, times = w.map(function (x) { var at = Math.round(t * 1000) / 1000; t += x * unit; return at; });
    return { times: times, unit: Math.round(unit * 1000) / 1000, from: from };
  }
  /** The words on each click of the cue bar and the count-in: READY, SET, 3, 4 … then 1 2 3 4, 2 2 3 4, 3 2 3 4: each bar
   *  starts with its own number (Dec 31: "so I know when we're gonna start"). */
  function cueWords(clicks, bars) {
    var cue = [], cnt = [];
    for (var i = 1; i <= clicks; i++) cue.push(i === 1 ? 'READY' : i === 2 ? 'SET' : String(i));
    for (var b = 0; b < bars; b++) for (var j = 1; j <= clicks; j++) cnt.push(String(j === 1 ? b + 1 : j));
    return { cue: cue, count: cnt };
  }
  /** The record as saved: plain strings, sizes checked. */
  function record(songId, parts, by, timing, extra) {
    var ps = (parts || []).slice(0, MAX_PARTS).map(function (p) {
      var o = { label: str(p.label).slice(0, 60), lines: (p.lines || []).slice(0, MAX_LINES).map(function (l) { return str(l).slice(0, 300); }) };
      if (p.inst) { o.inst = true; o.lines = []; }
      if (p.times > 1) o.times = Math.min(9, Math.floor(p.times));
      // ChordPro extras (plain strings, sizes checked): formatting per line, chords kept hidden, performer notes.
      if (!p.inst && Array.isArray(p.fmt)) { var fm = o.lines.map(function (x, i) { var f = str(p.fmt[i]); return /^[bhi]{0,3}$/.test(f) ? f : ''; }); if (fm.some(Boolean)) o.fmt = fm; }
      if (Array.isArray(p.chords) && p.chords.some(Boolean)) o.chords = p.inst ? p.chords.slice(0, 64).map(function (c) { return str(c).slice(0, 400); }) : o.lines.map(function (x, i) { return str(p.chords[i] || '').slice(0, 400); });
      if (Array.isArray(p.notes) && p.notes.length) {
        o.notes = p.notes.filter(function (n) { return n && str(n.text).trim(); }).slice(0, 40).map(function (n) {
          var r = { at: Math.max(0, Math.min(o.lines.length, Math.floor(Number(n.at) || 0))), text: str(n.text).trim().slice(0, 200) };
          if (n.s === 'i' || n.s === 'h' || n.s === 'b') r.s = n.s;
          return r;
        });
        if (!o.notes.length) delete o.notes;
      }
      return o;
    });
    var r = { songId: String(songId), text: toText(ps).slice(0, MAX_TEXT), parts: ps, timing: timing || null, updatedBy: String(by || '') };
    if (extra && extra.countBars != null) r.countBars = Number(extra.countBars) === 2 ? 2 : 1;
    if (extra && (extra.countBy === 'each' || extra.countBy === 'pulse')) r.countBy = extra.countBy;
    if (extra && extra.countSec != null) r.countSec = Math.max(0, Math.min(15, Number(extra.countSec) || 0));
    if (extra && extra.settleBars != null && extra.settleBars !== '' && isFinite(Number(extra.settleBars))) r.settleBars = Math.max(0, Math.min(4, Math.round(Number(extra.settleBars))));
    return r;
  }

  /**
   * The line follower (pure: every call is given the time, in ms). `times` are seconds from the song's start.
   *  - start(t): the song starts at t (the end of the count-in, on the metronome's clock). Before the first line's time
   *    it's the intro: at() says -1.
   *  - at(now): { i, guessing } — the line the map says is being sung; guessing once 3 lines have gone by with no tap.
   *  - snap(i, now, opts): "I'm on line i now" (a pedal press, a tap on a line). Moving on by a normal stretch re-learns
   *    tonight's tempo gently (a scale on the map, between 0.75x and 1.33x); a jump (a part label, going back, a long
   *    stop) only moves the place.
   */
  function follower(times) {
    var T = (times || []).slice(), n = T.length;
    var s = { started: false, anchorI: -1, anchorT: 0, clock: 0, scale: 1, learned: 0 };
    function clampI(i) { return Math.max(0, Math.min(n - 1, i)); }
    function mapTime(now) { return s.anchorT + (now - s.clock) / 1000 / s.scale; }
    function lineAt(t) { var i = -1; while (i + 1 < n && T[i + 1] <= t + 1e-6) i++; return i; }
    var api = {
      start: function (t) { s.started = true; s.anchorI = -1; s.anchorT = 0; s.clock = t; s.scale = 1; return api.at(t); },
      started: function () { return s.started; },
      at: function (now) {
        if (!s.started) return { i: -1, guessing: false, scale: s.scale };
        var i = Math.max(s.anchorI, lineAt(mapTime(now)));
        return { i: i, guessing: i - Math.max(s.anchorI, -1) >= GUESS_AFTER, scale: s.scale };
      },
      /** Seconds until line i on the map, at tonight's tempo (the intro countdown). */
      until: function (i, now) { return s.started ? (T[clampI(i)] - mapTime(now)) * s.scale : null; },
      snap: function (i, now, opts) {
        i = clampI(i);
        var jump = !!(opts && opts.jump);
        if (s.started && !jump && i > s.anchorI) {
          var dMap = T[i] - s.anchorT, dReal = (now - s.clock) / 1000;
          if (dMap >= 1.5 && dReal > 0) {
            var seen = dReal / dMap;
            if (seen >= 0.6 && seen <= 1.6) {
              seen = Math.max(0.75, Math.min(1.33, seen));
              s.scale = Math.max(0.75, Math.min(1.33, s.scale + 0.5 * (seen - s.scale)));
              s.learned++;
            }
          }
        }
        s.started = true; s.anchorI = i; s.anchorT = T[i]; s.clock = now;
        return api.at(now);
      },
      state: function () { return { started: s.started, anchor: s.anchorI, scale: s.scale, learned: s.learned }; }
    };
    return api;
  }
  var GUESS_AFTER = 3;

  /** Seconds as "1:05.25" for the timing list. */
  function fmtTime(sec) {
    if (typeof sec !== 'number' || !isFinite(sec)) return '—';
    var neg = sec < 0; sec = Math.abs(sec);
    var m = Math.floor(sec / 60), r = sec - m * 60;
    return (neg ? '−' : '') + m + ':' + (r < 10 ? '0' : '') + r.toFixed(2);
  }

  var api = { parse: parse, toText: toText, expandRepeats: expandRepeats, keepOnce: keepOnce, copyPart: copyPart, carry: carry, lines: lines, partStarts: partStarts, summary: summary,
    isMark: isMark, labelTail: labelTail, timingFor: timingFor, timesAt: timesAt, mapFromTaps: mapFromTaps, countIn: countIn, countBarsFor: countBarsFor, COUNT_BARS: COUNT_BARS, durSec: durSec, evenTimes: evenTimes, cueWords: cueWords, record: record, follower: follower, fmtTime: fmtTime, labelOf: labelOf, MAX_TEXT: MAX_TEXT, MAX_PARTS: MAX_PARTS, MAX_LINES: MAX_LINES };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_LYRICS = Object.assign(root.OOT_LYRICS || {}, api);
})(typeof self !== 'undefined' ? self : this);
