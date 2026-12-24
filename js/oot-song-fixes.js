/**
 * OOT_SONG_FIXES — what a song still needs, and old capitals to repair (Rich, Dec 9).
 *
 * STILL-MISSING: "I need a list that tells me what needs to be filled so I can do it manually one at a time."
 *   - After Find missing details → Fill, a "Still missing" sheet: a headline count and one row per song naming the blank
 *     fields (artist, length, BPM, lyrics page). Fill in opens the song editor at the first blank, cursor in it; after
 *     Save (or ×) the sheet comes back and a song with nothing blank has dropped off. Also Songs ⋮ → Still missing (N).
 *   - What a lookup couldn't find is remembered on the song's details record:
 *       songdetails.lookup = { at, sig, checked:[fields that were blank when looked up], notFound:[…] }
 *     sig is the song's title, artist and recording (lower case). When any of them changes the memory no longer applies
 *     (and the song editor's Save drops it), so the song counts as not looked up again.
 *   - The Songs tab (FIND-STAYS, Rich, Dec 12): "Find missing details (N)" while any song has a blank, N = those songs;
 *     under it, while some blanks were looked up and not found, "N songs need details you add yourself · Review";
 *     nothing when every song is complete. Only a blank the lookup found nothing for counts as looked up.
 *   - Tap tempo beside BPM in the song editor.
 *
 * CAPS-FIX: "Don'T Stop Believin'" was saved before CAPS-APOS (js/oot-text-case.js) and the title-case helper never lowers
 *   a capital, so saved titles stay wrong. Songs ⋮ → Fix capitals (N), owners and admins only, lists each before → after
 *   and changes nothing until the leader taps Fix. The rule lowers only a contraction ending after an apostrophe inside a
 *   word (T, S, M, D, LL, RE, VE): Don'T → Don't, I'M → I'm, Jessie'S → Jessie's. Names (O'Brien, D'Angelo, O'Shea) and
 *   titles typed all in capitals (DON'T STOP) are left alone. It repairs the library's title and artist, the setlists'
 *   copies of the title and rehearsal agendas' song lines. Published setlist versions are write-once and suggestions
 *   can't be renamed (firestore.rules), so the app shows those through the same rule (index.html _ootLoadPubs and
 *   _ootListenSuggestions).
 *
 * The pure parts load in node for unit tests (workspace-proof/test/song-fixes.unit.test.mjs).
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.OOT_SONG_FIXES = api; if (root.document) api._boot(root); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var FIELDS = ['artist', 'dur', 'bpm', 'lyrics'];
  var TRANSIENT = /busy|try again|no connection|didn.t answer|daily limit|offline|not set up|until the version/i;   // a lookup that couldn't ask, not "not found"
  var LABELS = { artist: 'Artist', dur: 'Length', bpm: 'BPM', lyrics: 'Lyrics page' };

  function str(v) { return v == null ? '' : String(v).trim(); }
  /** The blank fields of a song's current values ({ artist, dur, bpm, lyrics }); a BPM of 0 is blank. */
  function blanks(cur) {
    cur = cur || {};
    return FIELDS.filter(function (f) { var v = str(cur[f]); return !v || (f === 'bpm' && v === '0'); });
  }
  function videoKey(yt) {
    var s = str(yt), m = /(?:[?&]v=|youtu\.be\/|\/embed\/|\/shorts\/|\/live\/)([A-Za-z0-9_-]{11})/.exec(s);
    return m ? m[1] : s.toLowerCase();
  }
  /** Title, artist and recording: what a lookup searched with. Capitals don't matter (Fix capitals keeps it). */
  function sig(cur) {
    cur = cur || {};
    return [str(cur.title).toLowerCase(), str(cur.artist).toLowerCase(), videoKey(cur.yt)].join('|');
  }
  // LOOKUP-BUSY: memories from before Dec 17 (v missing) may hold "busy" answers saved as not found, so they don't count.
  var LK_V = 2;
  function valid(lookup, cur) { return !!(lookup && lookup.v >= LK_V && lookup.sig === sig(cur) && Array.isArray(lookup.checked)); }
  // BPM-RECHECK (request 331): a BPM "not found" from before the helper's ver 2 (strict search only) is not trusted.
  var BPM_V = 2;
  function trusted(lookup, f) { return f !== 'bpm' || (lookup && lookup.bv >= BPM_V); }
  /** Blanks no lookup has checked for this title, artist and recording. */
  function unchecked(cur, lookup) {
    var b = blanks(cur);
    if (!valid(lookup, cur)) return b;
    return b.filter(function (f) { return lookup.checked.indexOf(f) < 0 || !trusted(lookup, f); });
  }
  /** Fields a lookup asked about and got a real "nothing found" for (not a busy service, no connection or a limit). */
  function notFoundOf(rows) {
    return (rows || []).filter(function (r) { return r.action === 'none' && !TRANSIENT.test(String(r.note || '')); }).map(function (r) { return r.field; });
  }
  /** The memory a finished lookup leaves: the blanks it checked, and which of them it found nothing for. */
  function remember(cur, notFound, at) {
    var b = blanks(cur);
    return { v: LK_V, bv: BPM_V, at: at || Date.now(), sig: sig(cur), checked: b, notFound: (notFound || []).filter(function (f) { return b.indexOf(f) >= 0; }) };
  }
  /** The memory after a lookup's own fill changed the artist (still valid: the lookup did it). */
  function resig(lookup, cur, patch) {
    if (!valid(lookup, cur)) return null;
    var next = { title: patch && patch.title != null ? patch.title : cur.title, artist: patch && patch.artist != null ? patch.artist : cur.artist, yt: cur.yt };
    var o = { v: LK_V, at: lookup.at || Date.now(), sig: sig(next), checked: lookup.checked.slice(), notFound: (lookup.notFound || []).slice() }; if (lookup.bv) o.bv = lookup.bv; return o;
  }
  /** The song editor's Save: the memory is kept while title, artist and recording are unchanged. */
  function keepLookup(det, next) {
    var lk = det && det.lookup;
    return lk && lk.sig === sig(next) ? lk : null;
  }
  /**
   * The library's state for the Songs tab: songs with a blank (miss), and those with a blank no lookup has checked (fresh).
   * rows: [{ s, cur, lookup }] (cur as index.html's _ootBulkCur).
   */
  function summary(rows) {
    var miss = [], fresh = [];
    (rows || []).forEach(function (r) {
      var b = blanks(r.cur); if (!b.length) return;
      var u = unchecked(r.cur, r.lookup);
      var item = { s: r.s, cur: r.cur, blanks: b, unchecked: u, notFound: valid(r.lookup, r.cur) ? (r.lookup.notFound || []).filter(function (f) { return b.indexOf(f) >= 0 && trusted(r.lookup, f); }) : [] };
      miss.push(item); if (u.length) fresh.push(item);
    });
    miss.sort(function (a, b) { return str(a.s && a.s.title).localeCompare(str(b.s && b.s.title)); });
    return { miss: miss, fresh: fresh };
  }

  // ── CAPS-FIX ──
  var CONTRACTION = /([A-Za-z])(['’])(t|s|m|d|ll|re|ve)(?![A-Za-z0-9])/gi;
  /** "Don'T Stop Believin'" -> "Don't Stop Believin'". Leaves O'Brien, D'Angelo and an all-capitals "DON'T STOP". */
  function fixCaps(v) {
    var s = v == null ? '' : String(v);
    if (!/[a-z]/.test(s.replace(CONTRACTION, '$1$2'))) return s;   // typed all in capitals: as typed
    return s.replace(CONTRACTION, function (m, a, q, end) { return a + q + end.toLowerCase(); });
  }
  /**
   * Every saved place a title or artist needs its capitals fixed:
   *   [{ before, after, where:[label…], edits:[{ kind:'library'|'setlist'|'agenda', id, … }] }], one per distinct text.
   * library: [{ id, title, artist }]; sets: [{ id, name, songs:[{ t, divider }] }]; agendas: { eventId: { songs:[title], cues:{ title: cue } } };
   * eventName(eventId) names a rehearsal.
   */
  function capsPlan(library, sets, agendas, eventName) {
    var by = {}, order = [];
    function add(before, after, where) {
      if (!by[before]) { by[before] = { before: before, after: after, where: [] }; order.push(before); }
      if (where && by[before].where.indexOf(where) < 0) by[before].where.push(where);
    }
    var edits = [];
    (library || []).forEach(function (s) {
      if (!s) return;
      var patch = {};
      ['title', 'artist'].forEach(function (f) { var v = s[f] == null ? '' : String(s[f]), a = fixCaps(v); if (v && a !== v) { patch[f] = a; add(v, a, f === 'title' ? 'Songs' : 'Artist in Songs'); } });
      if (Object.keys(patch).length) edits.push({ kind: 'library', id: String(s.id), patch: patch });
    });
    (sets || []).forEach(function (sl) {
      if (!sl) return;
      var changed = false;
      var songs = (sl.songs || []).map(function (r) {
        if (!r || r.divider) return r;
        var v = r.t == null ? '' : String(r.t), a = fixCaps(v);
        if (a === v) return r;
        changed = true; add(v, a, 'Setlist: ' + (sl.name || 'Untitled'));
        var o = {}; Object.keys(r).forEach(function (k) { o[k] = r[k]; }); o.t = a; return o;
      });
      if (changed) edits.push({ kind: 'setlist', id: String(sl.id), songs: songs });
    });
    Object.keys(agendas || {}).forEach(function (eid) {
      var ag = agendas[eid]; if (!ag || !Array.isArray(ag.songs)) return;
      var changed = false, label = 'Rehearsal: ' + ((eventName && eventName(eid)) || 'agenda');
      var songs = ag.songs.map(function (t) { var v = String(t == null ? '' : t), a = fixCaps(v); if (a !== v) { changed = true; add(v, a, label); } return a; });
      var cues = null;
      if (ag.cues && typeof ag.cues === 'object') {
        cues = {};
        Object.keys(ag.cues).forEach(function (k) { var a = fixCaps(k); if (a !== k) { changed = true; add(k, a, label); } if (!(a in cues) || a === k) cues[a] = ag.cues[k]; });
      }
      if (changed) { var e = { kind: 'agenda', id: String(eid), songs: songs }; if (cues) e.cues = cues; edits.push(e); }
    });
    return { changes: order.map(function (k) { return by[k]; }), edits: edits };
  }

  /** Tap tempo: the beats per minute of the last taps (ms timestamps), or 0 until there are two. A pause over 2 s starts again. */
  function tapBpm(times) {
    var t = (times || []).slice(-9);
    if (t.length < 2) return 0;
    var span = t[t.length - 1] - t[0], n = t.length - 1;
    if (!(span > 0)) return 0;
    var bpm = Math.round(60000 * n / span);
    return bpm < 20 ? 20 : bpm > 400 ? 400 : bpm;
  }

  var api = { FIELDS: FIELDS, LABELS: LABELS, blanks: blanks, sig: sig, valid: valid, unchecked: unchecked, remember: remember, notFoundOf: notFoundOf, resig: resig, keepLookup: keepLookup, summary: summary, fixCaps: fixCaps, capsPlan: capsPlan, tapBpm: tapBpm };

  // ───────────────────────────── In the app (browser only) ─────────────────────────────
  api._boot = function (W) {
    var D = W.document;
    var CSS =
      '#songs-missing-note{flex:0 0 auto;align-self:flex-end;margin:2px 8px 6px;font:500 12.5px/1.35 Arial,sans-serif;color:#b9cbe8;display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:flex-end;}' +
      '#songs-missing-note[hidden],.sd-findmissing[hidden]{display:none!important;}' +
      '#songs-missing-note .smn-done{color:#39d98a;font-weight:700;} body.light #songs-missing-note .smn-done{color:#11733f;}' +
      '#songs-missing-note .smn-review{background:none;border:0;padding:6px 2px;min-height:32px;color:#f5c518;font:700 12.5px Arial,sans-serif;text-decoration:underline;cursor:pointer;}' +
      'body.light #songs-missing-note{color:#46597a;} body.light #songs-missing-note .smn-review{color:#143c84;}' +
      '.sm-head{margin:8px 0 4px;font-weight:700;color:var(--sh-value,#fff);font-size:15px;line-height:1.35;}' +
      '.sm-sub{margin:0 0 10px;}' +
      '.sm-list{display:flex;flex-direction:column;gap:8px;margin:6px 0 4px;}' +
      '.sm-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px 10px;padding:10px 12px;border-radius:12px;background:var(--sh-field-bg,rgba(255,255,255,.07));}' +
      '.sm-row .sm-t{flex:1;min-width:0;}' +
      '.sm-row .sm-t b{display:block;color:var(--sh-value,#fff);font-size:14.5px;overflow-wrap:anywhere;}' +
      '.sm-row .sm-f{flex:1 0 100%;display:flex;flex-wrap:wrap;gap:6px;}' +
      '.sm-row .sm-chip{min-height:32px;padding:0 10px;border-radius:999px;border:1.5px solid var(--sh-secondary-line,rgba(169,201,242,.75));background:transparent;color:var(--sh-secondary-ink,#e6f0ff);font:700 13px Arial,sans-serif;cursor:pointer;}' +
      '.sm-row .sm-chip small{font-weight:600;opacity:.85;font-size:12px;}' +
      '.sm-row .sm-why{display:block;color:var(--sh-muted,#c3d3ec);font-size:12px;margin-top:2px;}' +
      '.sm-row .sm-fill{flex:0 0 auto;min-height:36px;padding:0 14px;border-radius:10px;border:1.5px solid var(--sh-secondary-line,rgba(169,201,242,.75));background:transparent;color:var(--sh-secondary-ink,#e6f0ff);font:700 13px Arial,sans-serif;cursor:pointer;white-space:nowrap;}' +
      '.sm-done{margin:12px 0;color:var(--sh-value,#fff);}' +
      '.fc-list{display:flex;flex-direction:column;gap:8px;margin:8px 0;}' +
      '.fc-row{padding:10px 12px;border-radius:12px;background:var(--sh-field-bg,rgba(255,255,255,.07));}' +
      '.fc-row .fc-ba{display:block;color:var(--sh-value,#fff);font-size:14.5px;overflow-wrap:anywhere;}' +
      '.fc-row .fc-before{text-decoration:line-through;opacity:.75;font-weight:500;}' +
      '.fc-row .fc-arrow{margin:0 6px;color:var(--sh-icon,#8fb6e6);}' +
      '.fc-row .fc-after{font-weight:700;}' +
      '.fc-row .fc-where{display:block;color:var(--sh-muted,#c3d3ec);font-size:12px;margin-top:3px;}' +
      '.fc-note{margin:6px 0 10px;font-size:12.5px;}' +
      '.si-bpm-wrap{display:flex;align-items:center;gap:8px;}' +
      '#si-tap-tempo{min-height:36px;min-width:112px;text-align:center;padding:0 12px;border-radius:9px;border:1.5px solid rgba(169,201,242,.75);background:transparent;color:#e6f0ff;font:700 12.5px Arial,sans-serif;cursor:pointer;white-space:nowrap;touch-action:manipulation;user-select:none;-webkit-user-select:none;}' +
      '#si-tap-tempo.on{border-color:#f5c518;color:#f5c518;}' +
      'body.light #si-tap-tempo{color:#143c84;border-color:#6f8fbf;} body.light #si-tap-tempo.on{color:#7a5a00;border-color:#b58a00;}' +
      '.sd-nopractice{flex:1;display:flex;align-items:center;justify-content:center;min-height:44px;font-size:13px;color:var(--sh-muted,#c3d3ec);font-style:italic;text-align:center;}' +
      'body.light .sd-nopractice{color:#46597a;}';
    function injectCss() {
      if (D.getElementById('oot-song-fixes-css')) return;
      var st = D.createElement('style'); st.id = 'oot-song-fixes-css'; st.textContent = CSS; (D.head || D.documentElement).appendChild(st);
    }
    function fn(name) { return typeof W[name] === 'function' ? W[name] : null; }
    function esc(v) { var e = fn('_ootE'); return e ? e(v) : String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
    function bandMode() { try { return !!(fn('_ootIsBandMode') && W._ootIsBandMode()); } catch (e) { return false; } }
    function role() { try { return fn('_ootMyBandRole') ? W._ootMyBandRole() : null; } catch (e) { return null; } }
    function canFill() { return bandMode() && ['owner', 'admin', 'member'].indexOf(role()) >= 0; }
    function isLeader() { try { return bandMode() && !!(fn('_ootIsBandAdmin') && W._ootIsBandAdmin()); } catch (e) { return false; } }
    function lib() { try { return W.library || []; } catch (e) { return []; } }
    function dets() { try { return W.songDetails || {}; } catch (e) { return {}; } }
    function curOf(s) { var c = fn('_ootBulkCur'); return c ? c(s) : s; }
    function state() {
      var d = dets();
      return summary(lib().map(function (s) { return { s: s, cur: curOf(s), lookup: (d[String(s.id)] || {}).lookup }; }));
    }
    api.state = state;
    api.hasUnchecked = function (s) { return unchecked(curOf(s), (dets()[String(s.id)] || {}).lookup).length > 0; };
    function toast(msg, o) { try { W.toast(msg, o); } catch (e) {} }
    function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }

    // ── Remembering lookups ──
    /** items: [{ s, cur, rows:[{ field, action }], err }] (a finished Find missing details, or one song's). */
    api.rememberLookups = function (items) {
      if (!canFill() || !W.db || !fn('_ootBandScopedCollection')) return Promise.resolve();
      var col = W._ootBandScopedCollection('songdetails'), now = Date.now(), list = (items || []).filter(function (it) { return it && it.s && !it.err && it.rows; });
      if (!list.length) return Promise.resolve();
      var chunks = [];
      for (var i = 0; i < list.length; i += 400) chunks.push(list.slice(i, i + 400));
      return Promise.all(chunks.map(function (part) {
        var b = W.db.batch();
        part.forEach(function (it) {
          // LOOKUP-BUSY (Dec 17, the band's 88 songs): "MusicBrainz busy; try again in a minute", no connection or a
          // daily limit is not "not found": those blanks stay not looked up, so Find missing details asks again.
          var nf = notFoundOf(it.rows);
          var lk = remember(it.cur, nf, now);
          // FIND-STAYS: only what was not found counts as looked up; a value found but not filled (the sheet closed
          // without Fill, or left unticked) is offered again by the Songs tab's button.
          lk.checked = lk.notFound.slice();
          b.set(col.doc(String(it.s.id)), { lookup: lk }, { merge: true });
          var d = dets(), k = String(it.s.id); if (d[k]) d[k].lookup = lk; else d[k] = { lookup: lk };
        });
        return b.commit();
      })).then(function () { api.refresh(); }, function () {});
    };

    // ── The Songs tab: the button, or the quiet line ──
    api.refresh = function () {
      var btn = D.getElementById('songs-find-missing');
      if (!btn) return;
      var note = D.getElementById('songs-missing-note');
      if (!note) {
        note = D.createElement('div'); note.id = 'songs-missing-note'; note.hidden = true; note.setAttribute('role', 'status');
        btn.parentNode.insertBefore(note, btn.nextSibling);
      }
      if (!canFill() || !lib().length) { btn.hidden = true; note.hidden = true; renderOpen(); return; }
      var st = state();
      // FIND-COUNT (Rich, Dec 17: "88 songs … sounds like the lookup didn't work"): the button shows only while some
      // song has a blank the online lookup hasn't checked, and counts those songs. Once the lookup has run, a quiet line
      // says it worked and how much is filled: "✓ Lookup done · 264 of 352 details filled · See what's left", and
      // See what's left opens What's left to add (one row per song, only its own blanks). (Replaces FIND-STAYS, Dec 12.)
      // ONE-COUNT (request 341, Rich: "why is the number of missing items different … one number"): the header, this
      // button and What's left to add all count the same thing, songs with a detail still blank. The button checks every
      // one of them each time (the one-call lookup takes seconds a song), and See what's left lists them.
      var n = st.miss.length;
      btn.hidden = !n;
      if (n) {
        btn.textContent = 'Find missing details (' + n + ')';
        btn.setAttribute('aria-label', 'Find missing details for ' + plural(n, 'song'));
        btn.onclick = function () { if (fn('_ootOpenBulkMissing')) W._ootOpenBulkMissing(true, false); };
      }
      note.hidden = !n;
      if (n) {
        note.innerHTML = '<button type="button" class="smn-review">See what\'s left</button>';
        note.querySelector('.smn-review').onclick = function () { api.openStillMissing(); };
      }
      renderOpen();
    };

    // ── Still missing ──
    var SM = null;   // { headline, hidden, returnTo }
    function renderOpen() { if (SM && !SM.hidden && D.getElementById('oot-still')) render(); }
    function render() {
      var ov = D.getElementById('oot-still'); if (!ov || !SM) return;
      var st = state(), n = st.miss.length;
      var head = (SM.headline ? SM.headline + ' · ' : '') + (n ? plural(n, 'song has', 'songs have') + ' details left to add.' : 'every song has its artist, length, BPM and lyrics page.');   // FILL-DETAILS-TRUTH: what is checked
      var fewN = st.miss.filter(function (it) { return it.blanks.length <= 2; }).length;
      var sub = (n === 1 ? '' : fewN * 2 >= n ? 'Most need just one or two details, like the BPM or a lyrics page. ' : 'Each song shows only what it still needs. ') + 'Tap a detail to add it yourself, or Find missing details below checks ' + (n === 1 ? 'it' : 'all ' + n) + ' online.';
      head = head.charAt(0).toUpperCase() + head.slice(1);
      var keep = ov.querySelector('.sm-list'), sc = keep ? keep.scrollTop : 0, cardSc = ov.querySelector('.oot-sheet-card') ? ov.querySelector('.oot-sheet-card').scrollTop : 0;
      ov.innerHTML = '<div class="onb-card oot-sheet-card sm-card" role="dialog" aria-modal="true" aria-labelledby="oot-still-title"><div style="display:flex;align-items:center;gap:8px"><div class="onb-brand" id="oot-still-title" style="flex:1;margin:0">What\'s left to add</div>' + (fn('_ootCloseBtn') ? W._ootCloseBtn('sm-close', 'Close What\'s left to add') : '<button type="button" class="oot-x sm-close" aria-label="Close What\'s left to add">×</button>') + '</div>' +
        '<div class="sm-head" role="status">' + esc(head) + '</div>' +
        (n ? '<div class="onb-muted sm-sub">' + esc(sub) + '</div><div class="sm-list">' + st.miss.map(function (it) {
          var looked = !it.unchecked.length;
          // Each blank is its own button: it opens the song at that box (BPM sits beside Tap tempo).
          // The title and Find online share the top line; the detail buttons wrap across the whole row under them.
          return '<div class="sm-row" data-id="' + esc(it.s.id) + '"><span class="sm-t"><b>' + esc(it.s.title) + '</b>' +
            (looked ? '' : '<span class="sm-why">Not looked up yet</span>') + '</span>' +
            '<button type="button" class="sm-fill" data-id="' + esc(it.s.id) + '" aria-label="Search online again for ' + esc(it.s.title) + '">Find online</button>' +
            '<span class="sm-f">' + it.blanks.map(function (f) { return '<button type="button" class="sm-chip" data-id="' + esc(it.s.id) + '" data-f="' + f + '" aria-label="Add ' + esc(LABELS[f]) + ' for ' + esc(it.s.title) + '"><span class="sm-cl">' + esc(LABELS[f]) + '</span>' + (f === 'bpm' ? ' <small>· Tap tempo</small>' : '') + '</button>'; }).join('') + '</span></div>';
        }).join('') + '</div>' + ('<button type="button" class="onb-secondary sm-again">Find missing details (' + n + ')</button>')
          : '<div class="sm-done">Key and lead vocal are up to you: add them on a song when the band settles them.</div><button type="button" class="onb-primary sm-ok">Done</button>') + '</div>';
      var nl = ov.querySelector('.sm-list'); if (nl) nl.scrollTop = sc;
      var card = ov.querySelector('.oot-sheet-card'); if (card) card.scrollTop = cardSc;
      ov.querySelector('.sm-close').onclick = close;
      var ok = ov.querySelector('.sm-ok'); if (ok) ok.onclick = close;
      var fd = ov.querySelector('.sm-find'); if (fd) fd.onclick = function () { close(); try { W._ootOpenBulkMissing(true, true); } catch (e) {} };
      var ag = ov.querySelector('.sm-again'); if (ag) ag.onclick = function () { close(); try { W._ootOpenBulkMissing(true, false); } catch (e) {} };
      Array.prototype.forEach.call(ov.querySelectorAll('.sm-chip'), function (b) { b.onclick = function () { fillIn(b.getAttribute('data-id'), b.getAttribute('data-f')); }; });
      Array.prototype.forEach.call(ov.querySelectorAll('.sm-fill'), function (b) { b.onclick = function () { fillIn(b.getAttribute('data-id'), null, true); }; });
    }
    function close() { var ov = D.getElementById('oot-still'); if (ov) ov.remove(); SM = null; }
    /** o.filled / o.songs: what Fill just saved (the headline starts with it). True when the sheet opened. */
    api.openStillMissing = function (o) {
      try { if (fn('closeSongsMenu')) W.closeSongsMenu(); } catch (e) {}
      if (!canFill()) return false;
      o = o || {};
      SM = { headline: o.filled != null ? (o.filled ? 'Filled ' + plural(o.filled, 'detail') + ' in ' + plural(o.songs || 0, 'song') : 'Nothing filled') : '', hidden: false };
      var ov = D.getElementById('oot-still');
      if (!ov) {
        ov = D.createElement('div'); ov.id = 'oot-still'; ov.className = 'oot-sheet-ov';
        ov.onclick = function (e) { if (e.target === ov) close(); };
        D.body.appendChild(ov);
      }
      ov.style.display = 'flex';
      render();
      return true;
    };
    var FIELD_EL = { artist: 'si-artist-edit', dur: 'si-dur', bpm: 'si-bpm', lyrics: 'si-lyrics', title: 'si-title-edit' };
    /** FILL-SCROLL-CLEAN: a box cut in half under Song details' header is scrolled fully under it. */
    function cleanUnder(el) {
      try {
        var mo = el.closest('.mo'), hd = mo && mo.querySelector('.moh');
        if (!mo || !hd) return;
        // Fill-details take 7: the sheet scrolled was not .mo itself (its scrollTop stayed 0) but the box around it;
        // the nearest ancestor that actually scrolls is moved.
        var sc = el.parentElement;
        while (sc && !(sc.scrollHeight > sc.clientHeight + 1 && /(auto|scroll)/.test(W.getComputedStyle(sc).overflowY))) sc = sc.parentElement;
        if (!sc) return;
        var hb = hd.getBoundingClientRect().bottom, ins = mo.querySelectorAll('input, textarea, select');
        for (var i = 0; i < ins.length; i++) { var r = ins[i].getBoundingClientRect(); if (r.height && r.top < hb && r.bottom > hb) { sc.scrollTop += Math.ceil(r.bottom - hb) + 6; break; } }
      } catch (e) {}
    }
    /** Opens the song at one blank's box (field), or (online) with its own Find missing details started. */
    function fillIn(id, field, online) {
      var s = lib().find(function (x) { return String(x.id) === String(id); }); if (!s) { render(); return; }
      var ov = D.getElementById('oot-still'); if (ov) ov.style.display = 'none';
      SM.hidden = true; SM.waiting = true;
      try { if (fn('_ootOpenSong')) W._ootOpenSong(s.id, 'songs'); else W.showSongInfo(s.id); } catch (e) {}
      // FILL-OPEN-PLACED (fill-details frame review, Dec 23): the song used to paint one frame at its top before the
      // 60 ms step below scrolled it to the box. The box is brought into view now, in the same task that opened the
      // song (before its first paint); the step below runs as before and, with the layout unchanged, keeps it there.
      // Opening a song any other way is untouched.
      // The header check (FILL-SCROLL-CLEAN) runs in the same step, so that first frame has no box cut under it either.
      if (!online) { var el0 = D.getElementById(FIELD_EL[field] || 'si-bpm'); if (el0) { try { el0.scrollIntoView({ block: 'center' }); } catch (e) {} cleanUnder(el0); } }
      setTimeout(function () {
        if (online) { var fm = D.querySelector('#song-info-modal.on .sd-findmissing'); if (fm && !fm.hidden) { try { fm.scrollIntoView({ block: 'center' }); } catch (e) {} fm.click(); } return; }
        var el = D.getElementById(FIELD_EL[field] || 'si-bpm'); if (!el) return;
        try { el.scrollIntoView({ block: 'center' }); } catch (e) {}
        // FILL-SCROLL-CLEAN (fill-details frame review, Dec 23): a box cut in half under the sheet's header (Title, when
        // BPM is centred) is scrolled fully under it in the same step, so the form never shows a sliver or hops later.
        // Fill-details take 5: checked once at 60 ms, the sheet was still settling and a box ended up cut later; the
        // check now runs each frame while the sheet opens (about 0.4 s), so whatever settles last is still kept clean.
        var clean = function () { cleanUnder(el); };
        clean();
        var until = Date.now() + 450, tick = function () { clean(); if (Date.now() < until) W.requestAnimationFrame(tick); };
        try { W.requestAnimationFrame(tick); } catch (e) {}
        // BPM-OPEN-NO-KEYBOARD (lesson review, Dec 23): BPM is most often filled with Tap tempo, so its box isn't
        // focused: focusing it opened the keyboard over the form and switched on the keyboard layout, which then
        // dropped the sheet 12 px under the finger on the first Tap tempo tap. The other blanks are typed: focused.
        if (field === 'bpm') return;
        try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) {} }
      }, 60);
    }
    function onSongClosed() {
      if (!SM || !SM.waiting) return;
      SM.waiting = false; SM.hidden = false;
      var ov = D.getElementById('oot-still'); if (!ov) return;
      ov.style.display = 'flex';
      render();
      // The saved song arrives through the band's listener a moment later: draw again then.
      setTimeout(function () { if (SM && !SM.hidden) render(); }, 400);
      setTimeout(function () { if (SM && !SM.hidden) render(); }, 1500);
    }
    function watchSongModal() {
      var m = D.getElementById('song-info-modal'); if (!m || m._ootStillWatch) return;
      m._ootStillWatch = 1;
      var was = m.classList.contains('on');
      new W.MutationObserver(function () { var on = m.classList.contains('on'); if (was && !on) onSongClosed(); was = on; }).observe(m, { attributes: true, attributeFilter: ['class'] });
    }

    // ── Songs ⋮ entries ──
    /** btn(label, sub, icon, action) is toggleSongsMenu's own; entries go after Find missing details. */
    api.menu = function (sheet, btn, after) {
      if (!bandMode()) return;
      var ref = after && after.parentNode === sheet ? after.nextSibling : null;
      var put = function (b) { sheet.insertBefore(b, ref); };
      var st = canFill() ? state() : null;
      if (st && st.miss.length) {
        var b1 = btn('What\'s left to add (' + st.miss.length + ')', esc(plural(st.miss.length, 'song has', 'songs have') + ' details to add, one at a time'), '✎', function () { api.openStillMissing(); });
        b1.classList.add('ss-stillmissing'); put(b1);
      }
      if (isLeader()) {
        var plan = currentPlan();
        if (plan.changes.length) {
          var b2 = btn('Fix capitals (' + plan.changes.length + ')', esc('Old titles like ' + plan.changes[0].before + ': preview before anything changes'), 'Aa', function () { api.openFixCaps(); });
          b2.classList.add('ss-fixcaps'); put(b2);
        }
      }
    };

    // ── Fix capitals ──
    function currentPlan() {
      var evs = []; try { evs = W.events || []; } catch (e) {}
      var nm = function (eid) {
        var e = evs.find(function (x) { return String(x.id) === String(eid); });
        if (!e) return '';
        var dt = ''; try { dt = fn('_ootNoticeDate') ? W._ootNoticeDate(e.date) : e.date; } catch (er) {}
        return (e.title || 'Rehearsal') + (dt ? ' · ' + dt : '');
      };
      var ags = {}; try { ags = W.agendas || {}; } catch (e) {}
      // Agendas of events that are no longer on the calendar aren't shown anywhere: leave them.
      var live = {}; Object.keys(ags).forEach(function (k) { if (evs.some(function (x) { return String(x.id) === String(k); })) live[k] = ags[k]; });
      var sets = []; try { sets = W.sets || []; } catch (e) {}
      return capsPlan(lib(), sets, live, nm);
    }
    api.currentPlan = currentPlan;
    api.openFixCaps = function () {
      try { if (fn('closeSongsMenu')) W.closeSongsMenu(); } catch (e) {}
      if (!isLeader()) return;
      var plan = currentPlan();
      var ov = D.getElementById('oot-fixcaps');
      if (!ov) { ov = D.createElement('div'); ov.id = 'oot-fixcaps'; ov.className = 'oot-sheet-ov'; D.body.appendChild(ov); }
      ov.onclick = function (e) { if (e.target === ov) ov.remove(); };
      var n = plan.changes.length, places = plan.edits.length;
      ov.innerHTML = '<div class="onb-card oot-sheet-card fc-card" role="dialog" aria-modal="true" aria-labelledby="oot-fixcaps-title"><div style="display:flex;align-items:center;gap:8px"><div class="onb-brand" id="oot-fixcaps-title" style="flex:1;margin:0">Fix capitals</div>' + (fn('_ootCloseBtn') ? W._ootCloseBtn('fc-close', 'Close Fix capitals') : '<button type="button" class="oot-x fc-close" aria-label="Close Fix capitals">×</button>') + '</div>' +
        (n ? '<div class="onb-muted fc-note">Some older titles have a capital after an apostrophe, like Don\'T. Only those letters change; names like O\'Brien stay as they are. Nothing changes until you tap Fix.</div>' +
          '<div class="fc-list">' + plan.changes.map(function (c) { return '<div class="fc-row"><span class="fc-ba"><span class="fc-before">' + esc(c.before) + '</span> <span class="fc-arrow" aria-hidden="true">→</span> <span class="fc-after">' + esc(c.after) + '</span></span><span class="fc-where">' + esc(c.where.join(' · ')) + '</span></div>'; }).join('') + '</div>' +
          '<div class="onb-muted fc-note">Published setlists and song suggestions keep their saved copy; the app already shows them corrected.</div>' +
          '<div class="onb-error fc-err" style="display:none"></div><button type="button" class="onb-primary fc-go">Fix ' + plural(n, 'title') + '</button>'
          : '<div class="sm-done">Every title and artist already has the right capitals.</div>') + '</div>';
      ov.style.display = 'flex';
      ov.querySelector('.fc-close').onclick = function () { ov.remove(); };
      var go = ov.querySelector('.fc-go'); if (!go) return;
      go.onclick = function () {
        go.disabled = true; go.textContent = 'Fixing…';
        api.applyFixCaps(currentPlan()).then(function (r) {
          ov.remove();
          toast(r.failed ? 'Fixed ' + plural(r.done, 'place') + ' · couldn\'t save ' + r.failed : 'Fixed capitals in ' + plural(r.done, 'place'), { tone: r.failed ? 'error' : 'success', duration: 4500 });
          try { W.rLib(); } catch (e) {}
          try { var sc = D.getElementById('sc-sets'); if (sc && sc.classList.contains('on')) { if (W.setsViewState === 'edit' && W.aSL) W.rEd(); else W.rSets(); } } catch (e) {}
        });
      };
    };
    // CAPS-AUTO (Rich, Dec 17: "Don't" still showed "Don'T" on the song list because nobody had tapped Fix capitals):
    // when a bandleader or admin's Songs list draws and some saved title still has a contraction capital, the app
    // fixes it by itself, once a session, with the same safe rule, and says so. Fix capitals (N) stays in Songs ⋮ for
    // anything a save couldn't reach.
    var autoTried = {};
    api.autoFix = function () {
      if (!isLeader()) return;
      var plan = currentPlan();
      if (!plan.changes.length) return;
      var key = plan.changes.map(function (c) { return c.before; }).join('\n');
      if (autoTried[key]) return;
      autoTried[key] = 1;
      var first = plan.changes[0];
      api.applyFixCaps(plan).then(function (r) {
        if (r.done) toast('Fixed old capitals: ' + first.before + ' → ' + first.after + (plan.changes.length > 1 ? ' and ' + plural(plan.changes.length - 1, 'more') : ''), { tone: 'success', duration: 4500 });
        try { W.rLib(); } catch (e) {}
      });
    };
    api.applyFixCaps = function (plan) {
      var done = 0, failed = 0;
      var col = function (n) { return W._ootBandScopedCollection(n); };
      var wr = function (f) { return fn('_ootBandWrite') ? W._ootBandWrite(f, 'song') : f(); };
      var jobs = (plan.edits || []).map(function (e) {
        var p;
        if (e.kind === 'library') {
          var s = lib().find(function (x) { return String(x.id) === e.id; });
          if (s) Object.keys(e.patch).forEach(function (k) { s[k] = e.patch[k]; });
          p = wr(function () { return col('library').doc(e.id).update(e.patch); });
        } else if (e.kind === 'setlist') {
          var sl = (W.sets || []).find(function (x) { return String(x.id) === e.id; });
          if (!sl) return Promise.resolve();
          var copy = JSON.parse(JSON.stringify(sl)); copy.songs = e.songs;
          p = Promise.resolve(W.saveSet(copy)).then(function (ok) { if (ok === false) throw new Error('setlist'); });
        } else {
          var up = { songs: e.songs }; if (e.cues) up.cues = e.cues;
          var ag = (W.agendas || {})[e.id]; if (ag) { ag.songs = e.songs; if (e.cues) ag.cues = e.cues; }
          p = wr(function () { return col('agendas').doc(e.id).update(up); });
        }
        return Promise.resolve(p).then(function () { done++; }, function () { failed++; });
      });
      return Promise.all(jobs).then(function () { return { done: done, failed: failed }; });
    };

    // ── Tap tempo, beside BPM in the song editor ──
    function tapTempo() {
      var input = D.getElementById('si-bpm'); if (!input || D.getElementById('si-tap-tempo')) return;
      var wrap = D.createElement('span'); wrap.className = 'si-bpm-wrap';
      input.parentNode.insertBefore(wrap, input); wrap.appendChild(input);
      var b = D.createElement('button'); b.type = 'button'; b.id = 'si-tap-tempo'; b.textContent = 'Tap tempo';
      b.setAttribute('aria-label', 'Tap tempo: tap on the beat to set the BPM');
      wrap.insertBefore(b, input);
      var times = [], reset = null;
      b.addEventListener('click', function () {
        var now = Date.now();
        if (times.length && now - times[times.length - 1] > 2000) times = [];
        times.push(now); if (times.length > 9) times.shift();
        var bpm = tapBpm(times);
        b.classList.add('on');
        if (bpm) { input.value = String(bpm); try { input.dispatchEvent(new W.Event('input', { bubbles: true })); } catch (e) {} b.textContent = 'Tap · ' + bpm; }
        else b.textContent = 'Keep tapping';
        clearTimeout(reset); reset = setTimeout(function () { times = []; b.classList.remove('on'); b.textContent = 'Tap tempo'; try { input.dispatchEvent(new W.Event('oot-taptempo-end')); } catch (e) {} }, 2500);
      });
    }

    /** The song editor's Find missing details shows while one of artist, length, BPM or lyrics page is blank. */
    function findButtonFollowsFields() {
      var ids = { artist: 'si-artist-edit', dur: 'si-dur', bpm: 'si-bpm', lyrics: 'si-lyrics' };
      var sync = function () {
        var b = D.querySelector('#si-body .sd-findmissing'); if (!b) return;
        var cur = {}; Object.keys(ids).forEach(function (f) { var el = D.getElementById(ids[f]); cur[f] = el ? el.value : ''; });
        var show = blanks(cur).length > 0;
        if (!show && D.getElementById('si-lkone')) show = true;   // a lookup already open stays reachable
        // Lesson review (Dec 23): hiding it mid-Tap tempo moved the form up under the tapping finger (the next tap hit
        // Lead vocal). While Tap tempo is in use it stays; it goes once the tapping stops.
        if (!show && D.querySelector('#si-tap-tempo.on')) return;
        b.hidden = !show;
      };
      Object.keys(ids).forEach(function (f) { var el = D.getElementById(ids[f]); if (el) { el.addEventListener('input', sync); el.addEventListener('oot-taptempo-end', sync); } });
    }
    function boot() { injectCss(); tapTempo(); watchSongModal(); findButtonFollowsFields(); }
    if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', boot); else boot();
  };
  return api;
});
