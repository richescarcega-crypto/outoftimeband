/**
 * OOT_STAGE_TEMPO (STAGE-LYRICS, Rich Dec 24): songs with no tempo (BPM). The click, the get-ready time, the cue bar,
 * the count-in and the moving lyrics all run on a song's BPM, so the band is told, quietly, where one is missing. It's
 * easy to ignore: no push, no Home banner.
 *  - Only songs that matter: a song with lyrics in the app, or any song of a setlist opened in Stage mode on this device.
 *  - The setlist line: "2 songs have no tempo: no click or count-in for them · Fix", with "Don't remind me for this setlist"
 *    (this person, this device). It comes back only when a song not in that list turns up without a tempo. When the
 *    setlist also has songs with no length (its "Find missing lengths" card), the two are one card (STAGE-GIG-DUPES,
 *    Dec 25 duplicates review): "Missing details: 1 tempo, 2 lengths · Fix", and Fix asks which to fix first.
 *    (A song with no tempo still scrolls its lyrics: by its timing, or at an even pace. Only the click needs a BPM.)
 *  - Fix: Find tempos first (the app's own tempo lookup, _ootLkSuggest bpmOnly, with its honest wording), then a BPM field
 *    and Tap tempo for each song. Saving needs the song-edit permission; anyone else is asked to tell the bandleader.
 *  - Stage mode, before Start: one line, "No tempo saved: no click or count-in; the words move at an even pace (not set to scroll yet)"
 *    (or "still scroll in time"), and Tap tempo for tonight (this device only, nothing saved to the band).
 *  - The gig's show view: the same count, with Fix.
 * User text goes in through textContent only (SAFE-TEXT).
 */
(function (root) {
  'use strict';
  var QUIET = 'oot_tempo_quiet', OPENED = 'oot_stage_opened', TONIGHT = 'oot_tonight_bpm', TONIGHT_MS = 18 * 3600 * 1000;

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(cls, text, aria) { var b = el('button', cls, text); b.type = 'button'; if (aria) b.setAttribute('aria-label', aria); return b; }
  function band() { try { return String(root._ootBandIdNow ? root._ootBandIdNow() : ''); } catch (e) { return ''; } }
  function uid() { try { return String((root.OOT_ONB && root.OOT_ONB.user && root.OOT_ONB.user.uid) || ''); } catch (e) { return ''; } }
  function read(k) { try { return JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch (e) { return {}; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function toast(m, t) { try { if (root.toast) root.toast(m, t ? { tone: t } : undefined); } catch (e) {} }
  function canEdit() { try { return root._ootCan ? !!root._ootCan('library.create') : false; } catch (e) { return false; } }
  function libRow(id) { return (root.library || []).find(function (s) { return String(s.id) === String(id); }) || null; }
  function det(id) { return (root.songDetails || {})[String(id)] || {}; }
  function bpmOf(id) { var d = det(id), l = libRow(id); var b = Number(d.bpm || (l && l.bpm)) || 0; return b > 0 ? b : 0; }
  function titleOf(id) { var l = libRow(id); return l ? String(l.title || '') : ''; }
  function idsOf(songs) {
    var out = [];
    (songs || []).forEach(function (x) { var id = x && !x.divider && x.libId != null ? String(x.libId) : ''; if (id && out.indexOf(id) < 0) out.push(id); });
    return out;
  }

  // ── Setlists opened in Stage mode on this device (their songs all matter then) ──
  function markOpened(setlistId) { var o = read(OPENED); o[band() + '|' + setlistId] = Date.now(); write(OPENED, o); }
  function opened(setlistId) { return !!read(OPENED)[band() + '|' + setlistId]; }

  /** Of these songs, the ones with no tempo that matter: with lyrics, or all of them in a setlist opened in Stage mode. */
  function missing(ids, setlistId) {
    var none = ids.filter(function (id) { return !bpmOf(id); });
    if (!none.length) return Promise.resolve([]);
    if (setlistId && opened(setlistId)) return Promise.resolve(none);
    var L = root.OOT_LYRICS;
    if (!L || !L.known) return Promise.resolve([]);
    // The phone's own copy first (OOT_LYRICS.known): this line shows every time a setlist opens. A song that doesn't
    // answer in 3 s is left out.
    var has = {};
    var all = Promise.all(none.map(function (id) { return L.known([id]).then(function (d) { if (d[0]) has[id] = 1; }, function () {}); }));
    return Promise.race([all, new Promise(function (r) { setTimeout(r, 3000); })]).then(function () { return none.filter(function (id) { return has[id]; }); });
  }

  // ── "Don't remind me for this setlist" ──
  function qKey(setlistId) { return band() + '|' + uid() + '|' + setlistId; }
  function quiet(setlistId, ids) { var q = read(QUIET)[qKey(setlistId)]; return !!q && ids.every(function (id) { return q.indexOf(id) >= 0; }); }
  function hush(setlistId, ids) { var q = read(QUIET); q[qKey(setlistId)] = ids.slice(); write(QUIET, q); }

  function words(n) { return n + (n === 1 ? ' song has' : ' songs have') + ' no tempo'; }

  function css() {
    if (document.getElementById('oot-stagetempo-css')) return;
    var s = document.createElement('style'); s.id = 'oot-stagetempo-css';
    s.textContent = [
      '.sl-tempo-bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 10px;margin:0 0 8px;border:1px dashed var(--sh-secondary-line,#2b3f66);border-radius:10px;font-size:13px;color:var(--sh-muted,#c9d8f5)}',
      '.sl-tempo-bar .st-say{flex:1 1 200px}',
      // One card with the setlist's "need a length" card (its look): the quiet link takes its own line.
      '.setlist-expanded-panel .sl-findtimes-bar.st-merged{flex-wrap:wrap;row-gap:2px}',
      '.setlist-expanded-panel .sl-findtimes-bar.st-merged .st-say{flex:1 1 160px}',
      '.setlist-expanded-panel .sl-findtimes-bar.st-merged .st-fix{min-width:76px}',
      '.setlist-expanded-panel .sl-findtimes-bar.st-merged .st-quiet{flex:1 1 100%;color:inherit!important;-webkit-text-fill-color:currentColor!important;opacity:.8}',
      '.sl-tempo-bar button{min-height:40px;width:auto!important;padding:0 14px;border-radius:8px;font-size:13px}',
      '.sl-tempo-bar .st-quiet{flex:1 1 100%;text-align:left;min-height:32px;padding:0!important;background:none!important;border:none!important;box-shadow:none!important;text-decoration:underline;font-size:12px;color:var(--sh-muted,#c9d8f5)!important;-webkit-text-fill-color:var(--sh-muted,#c9d8f5)!important}',
      '#oot-tempofix .tf-head{display:flex;align-items:center;gap:8px;margin-bottom:4px}',
      '#oot-tempofix .tf-head .onb-brand{flex:1;margin:0}',
      '#oot-tempofix .tf-find{width:100%;margin:10px 0 2px}',
      '#oot-tempofix button.tf-tap,#oot-tempofix button.tf-use{width:auto!important;flex:0 0 auto;margin:0!important}',
      '#oot-tempofix .tf-sug .tf-use{margin-left:8px!important;min-height:40px}',
      '#oot-tempofix .tf-row{padding:10px 0;border-bottom:1px solid var(--sh-secondary-line,#1a2b4a)}',
      '#oot-tempofix .tf-t{font-weight:700;color:var(--sh-value,#fff)}',
      '#oot-tempofix .tf-a{font-size:12px;color:var(--sh-muted,#9fb3d9)}',
      '#oot-tempofix .tf-ctl{display:flex;align-items:center;gap:8px;margin-top:6px;flex-wrap:wrap}',
      '#oot-tempofix .tf-bpm{width:5.5em!important;flex:0 0 auto;min-height:44px;margin:0!important;text-align:center;font-size:17px}',
      '#oot-tempofix .tf-tap,#oot-tempofix .tf-use{min-height:44px;padding:0 12px}',
      '#oot-tempofix .tf-sug{font-size:13px;color:var(--sh-muted,#c9d8f5);margin-top:4px}',
      '#oot-tempofix .tf-sug[data-state="found"]{color:var(--sh-value,#fff)}',
      '#oot-tempofix .tf-foot{display:flex;gap:10px;margin-top:12px}',
      '#oot-tempofix .tf-foot button{flex:1;min-height:48px}',
      '#oot-stagemode .st-notempo{display:flex;align-items:center;gap:8px 12px;flex-wrap:wrap;margin-top:6px;font-size:clamp(14px,3.3vw,20px);color:#c9d8f5}',
      '#oot-stagemode .st-notempo span{flex:1 1 220px}',
      '#oot-stagemode .st-notempo button{min-height:56px;min-width:56px;padding:0 14px;font-size:clamp(15px,3.6vw,20px);font-weight:700;border-radius:12px!important}',
      '#oot-stagemode.sm-running .st-notempo{display:none}',
      '.sv-notempo{display:flex;align-items:center;gap:8px;margin:6px 0;font-size:13px;color:var(--sh-muted,#c9d8f5)}',
      '.sv-notempo button{min-height:36px;padding:0 10px}'
    ].join('\n');
    document.head.appendChild(s);
  }

  /**
   * The quiet setlist line. panel: the open setlist; setlist: its record; songs: the songs shown; opts.lengths:
   * { n, open() } when the setlist also shows "N songs need a length · Find missing lengths" (the app draws that card
   * first, so a setlist with only lengths missing looks exactly as before). With tempos missing too, the two become
   * one card: "Missing details: 1 tempo, 2 lengths · Fix", and Fix asks which to fix.
   */
  function setlistLine(panel, setlist, songs, opts) {
    if (!panel || !setlist) return;
    css();
    var ids = idsOf(songs || setlist.songs);
    var sid = String(setlist.id);
    var len = opts && opts.lengths && opts.lengths.n > 0 ? opts.lengths : null;
    missing(ids, sid).then(function (miss) {
      var old = panel.querySelector('.sl-tempo-bar'); if (old) old.remove();
      // The app's own lengths card stays in the panel (hidden while merged), so a redraw or a dismiss brings it back.
      var lenBar = panel.querySelector('.sl-findtimes-bar:not(.st-merged)');
      if (lenBar) lenBar.style.display = '';
      if (!len) lenBar = null;
      if (!miss.length || quiet(sid, miss) || !document.body.contains(panel)) return;
      var redo = function () { setlistLine(panel, setlist, songs, opts); };
      var bar = el('div', 'sl-tempo-bar' + (lenBar ? ' sl-findtimes-bar st-merged' : ''));
      bar.setAttribute('role', 'note');
      var fix;
      if (lenBar) {
        bar.appendChild(el('span', 'st-say', 'Missing details: ' + miss.length + (miss.length === 1 ? ' tempo, ' : ' tempos, ') + len.n + (len.n === 1 ? ' length' : ' lengths')));
        fix = btn('sl-findtimes st-fix', 'Fix', 'Fix missing tempos and lengths');
        fix.onclick = function (e) {
          e.stopPropagation();
          var pick = [
            { label: '♩ Add tempos (' + miss.length + (miss.length === 1 ? ' song)' : ' songs)'), cls: 'st-pick-tempo', fn: function () { openFix(miss, redo); } },
            { label: '⏱ Find missing lengths (' + len.n + (len.n === 1 ? ' song)' : ' songs)'), cls: 'st-pick-length', fn: function () { len.open(); } }
          ];
          if (root._ootPopMenu) root._ootPopMenu(fix, 'setlist-details-' + sid, pick, { title: 'Fix missing details', sub: 'Tempos run the click; lengths add up the set' });
          else openFix(miss, redo);
        };
      } else {
        bar.appendChild(el('span', 'st-say', words(miss.length) + ': no click or count-in for ' + (miss.length === 1 ? 'it' : 'them')));
        fix = btn('st-fix', 'Fix'); fix.onclick = function (e) { e.stopPropagation(); openFix(miss, redo); };
      }
      var q = btn('st-quiet', lenBar ? 'Don\'t remind me about tempos for this setlist' : 'Don\'t remind me for this setlist');
      q.onclick = function (e) { e.stopPropagation(); hush(sid, miss); bar.remove(); if (lenBar) lenBar.style.display = ''; };
      bar.appendChild(fix); bar.appendChild(q);
      if (lenBar) lenBar.style.display = 'none';
      panel.insertBefore(bar, panel.firstChild);
    });
  }

  /** The show view's line: the same count, with Fix. */
  function showLine(host, songs, setlistId) {
    if (!host) return;
    css();
    missing(idsOf(songs), setlistId ? String(setlistId) : '').then(function (miss) {
      host.textContent = ''; host.hidden = !miss.length;
      if (!miss.length) return;
      host.appendChild(el('span', '', words(miss.length) + ': no click or count-in for ' + (miss.length === 1 ? 'it' : 'them')));
      var fix = btn('st-fix', 'Fix'); fix.onclick = function () { openFix(miss, function () { showLine(host, songs, setlistId); }); };
      host.appendChild(fix);
    });
  }

  /** Saves a song's BPM for the band (Song details and the library row), as the song editor does. */
  function saveBpm(id, bpm) {
    id = String(id); bpm = Math.round(Number(bpm));
    var d2 = Object.assign({}, det(id), { bpm: bpm });
    var p = Promise.resolve(root._ootSongDetailsWrite ? root._ootSongDetailsWrite(id, d2) : null);
    try { root.songDetails[id] = d2; } catch (e) {}
    var lib = libRow(id); if (lib) { lib.bpm = bpm; try { if (root._saveLibrarySong) root._saveLibrarySong(lib); } catch (e) {} }
    return p;
  }

  /** Tap tempo on a button (the song editor's own reckoning, OOT_SONG_FIXES.tapBpm): onBpm(bpm) after 4 or more taps. */
  function tapper(b, onBpm, idle) {
    var times = [], reset = null, label = b.textContent;
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      var now = Date.now();
      if (times.length && now - times[times.length - 1] > 2000) times = [];
      times.push(now); if (times.length > 9) times.shift();
      var F = root.OOT_SONG_FIXES, bpm = F && F.tapBpm ? F.tapBpm(times) : 0;
      if (bpm) { b.textContent = 'Tap · ' + bpm; onBpm(bpm, false); } else b.textContent = 'Keep tapping';
      clearTimeout(reset);
      reset = setTimeout(function () { var last = bpm; times = []; b.textContent = label; if (last) onBpm(last, true); if (idle) idle(); }, 2000);
    });
  }

  /** The Fix list: Find tempos (the lookup), then a BPM field and Tap tempo for each song; Save tempos. */
  function openFix(ids, done) {
    css();
    var old = document.getElementById('oot-tempofix'); if (old) old.remove();
    var edit = canEdit();
    var ov = el('div', 'oot-sheet-ov'); ov.id = 'oot-tempofix'; ov.style.display = 'flex'; ov.style.zIndex = '9995';   // above the gig's show view (9993), where Fix opens it too
    var card = el('div', 'oot-sheet-card onb-card'); card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', 'Songs with no tempo');
    var x = root._ootCloseBtn ? (function () { var w = el('div'); w.innerHTML = root._ootCloseBtn('tf-x', 'Close'); return w.firstChild; })() : btn('tf-x', '✕', 'Close');
    var head = el('div', 'tf-head'); head.appendChild(el('div', 'onb-brand', 'Songs with no tempo')); head.appendChild(x);
    card.appendChild(head);
    card.appendChild(el('div', 'onb-muted', 'Stage mode\'s click and count-in run on each song\'s BPM. The words scroll without one.'));
    var find = null;
    if (edit && root._ootLkSuggest) { find = btn('onb-secondary tf-find', '🔎 Find tempos'); card.appendChild(find); }
    if (!edit) card.appendChild(el('div', 'onb-muted tf-ask', 'Ask your bandleader to add these tempos. For tonight, Stage mode has Tap tempo for tonight on each song, just for your phone.'));
    var rows = {};
    ids.forEach(function (id) {
      var r = el('div', 'tf-row'); r.setAttribute('data-id', id);
      r.appendChild(el('div', 'tf-t', titleOf(id) || 'Song'));
      var l = libRow(id); if (l && l.artist) r.appendChild(el('div', 'tf-a', l.artist));
      var sug = el('div', 'tf-sug'); r.appendChild(sug);
      var input = null;
      if (edit) {
        var ctl = el('div', 'tf-ctl');
        input = el('input', 'onb-input tf-bpm'); input.type = 'number'; input.min = '30'; input.max = '300'; input.inputMode = 'numeric'; input.placeholder = 'BPM'; input.setAttribute('aria-label', 'BPM for ' + (titleOf(id) || 'this song'));
        var tap = btn('onb-secondary tf-tap', 'Tap tempo', 'Tap tempo: tap on the beat');
        tapper(tap, function (b) { input.value = String(b); check(); });
        input.oninput = check;
        ctl.appendChild(input); ctl.appendChild(tap); r.appendChild(ctl);
      }
      rows[id] = { row: r, input: input, sug: sug };
      card.appendChild(r);
    });
    var foot = el('div', 'tf-foot');
    var save = edit ? btn('onb-primary tf-save', 'Save tempos') : null;
    var close = btn('onb-secondary tf-close', edit ? 'Not now' : 'Close');
    if (save) foot.appendChild(save);
    foot.appendChild(close); card.appendChild(foot);
    ov.appendChild(card); document.body.appendChild(ov);

    function valid(v) { var n = Math.round(Number(v)); return n >= 30 && n <= 300 ? n : 0; }
    function check() { if (!save) return; var any = ids.some(function (id) { return rows[id].input && valid(rows[id].input.value); }); save.disabled = !any; save.style.opacity = any ? '' : '.5'; }
    check();
    function shut() { ov.remove(); if (done) done(); }
    x.onclick = shut; close.onclick = shut;
    ov.addEventListener('click', function (e) { if (e.target === ov) shut(); });
    if (find) find.onclick = function () {
      find.disabled = true; find.textContent = 'Finding tempos…';
      var queue = ids.slice(), active = 0, left = ids.length;
      var next = function () {
        while (active < 4 && queue.length) one(queue.shift());
        if (!left) { find.textContent = '🔎 Find tempos'; find.disabled = false; }
      };
      var one = function (id) {
        active++;
        var R = rows[id], l = libRow(id) || {};
        R.sug.setAttribute('data-state', 'looking'); R.sug.textContent = 'Looking…';
        Promise.resolve().then(function () { return root._ootLkSuggest({ title: String(l.title || ''), artist: String(l.artist || ''), bpmOnly: true }); }).then(function (res) {
          var f = res && res.fields && res.fields.bpm;
          var v = f && f.state === 'found' ? valid(f.value) : 0;
          R.sug.textContent = ''; R.sug.setAttribute('data-state', v ? 'found' : 'none');
          if (v) {
            R.sug.appendChild(document.createTextNode('Found ' + v + ' BPM' + (f.source && f.source.name ? ' · ' + f.source.name : '') + ' '));
            var use = btn('onb-secondary tf-use', 'Use ' + v); use.onclick = function () { R.input.value = String(v); check(); };
            R.sug.appendChild(use);
          } else R.sug.textContent = 'Not found' + (f && f.note ? ': ' + f.note : '') + '. Type it, or use Tap tempo.';
        }, function () { R.sug.setAttribute('data-state', 'none'); R.sug.textContent = 'Couldn\'t look it up just now (no connection?). Type it, or use Tap tempo.'; })
          .then(function () { active--; left--; next(); });
      };
      next();
    };
    if (save) save.onclick = function () {
      var todo = ids.filter(function (id) { return rows[id].input && valid(rows[id].input.value); });
      if (!todo.length) return;
      save.disabled = true; save.textContent = 'Saving…';
      Promise.all(todo.map(function (id) { return saveBpm(id, valid(rows[id].input.value)); })).then(function () {
        toast('Saved ' + todo.length + (todo.length === 1 ? ' tempo' : ' tempos'), 'success');
        shut();
      }, function () { save.disabled = false; save.textContent = 'Save tempos'; toast('Not saved. Check the connection and try again.', 'error'); });
    };
    return ov;
  }

  // ── Tap tempo for tonight: this device only, never saved to the band ──
  function tonightGet(id) {
    var o = read(TONIGHT)[band() + '|' + id];
    return o && Date.now() - o.at < TONIGHT_MS && o.bpm >= 30 && o.bpm <= 300 ? o.bpm : 0;
  }
  function tonightSet(id, bpm) { var o = read(TONIGHT); if (bpm) o[band() + '|' + id] = { bpm: Math.round(bpm), at: Date.now() }; else delete o[band() + '|' + id]; write(TONIGHT, o); }

  /** STAGE-GIG-DUPES: the one true line for a lyrics song with no tempo (it replaces Stage mode's "Not set to scroll yet" line
   *  for such a song): how the words move. Start's own line already says the countdown. */
  function lyricsLine(doc) {
    var L = root.OOT_LYRICS, timed = !!(L && L.timingFor && L.timingFor(doc));
    return 'No tempo saved: no click or count-in; the words ' + (timed ? 'still scroll in time.' : 'move at an even pace (not set to scroll yet).');
  }
  /** Stage mode's line for a song with no saved tempo. it: the song card; onSet(): repaint with the new tempo. */
  function stageLine(it, onSet) {
    css();
    var id = String(it.libId || ''), t = id ? tonightGet(id) : 0;
    var box = el('div', 'st-notempo'); box.setAttribute('role', 'note');
    if (t) {
      box.appendChild(el('span', '', 'Tonight\'s tempo: ' + t + ' BPM, on this phone only.'));
      var clr = btn('st-clear', 'Clear'); clr.onclick = function (e) { e.stopPropagation(); tonightSet(id, 0); onSet(); };
      box.appendChild(clr);
      return box;
    }
    box.appendChild(el('span', 'st-say', it.lyrics ? lyricsLine(it.lyrics) : 'No tempo saved: no click for this song.'));
    if (it.lyrics) box.setAttribute('data-says', 'words');   // Stage lyrics then shows no separate "Not set to scroll yet" line
    if (id) {
      var tap = btn('st-tap', 'Tap tempo for tonight', 'Tap tempo for tonight: tap on the beat, this phone only');
      tapper(tap, function (b, end) { if (end) { tonightSet(id, b); onSet(); } });
      box.appendChild(tap);
    }
    return box;
  }

  root.OOT_STAGE_TEMPO = { missing: missing, setlistLine: setlistLine, showLine: showLine, openFix: openFix, saveBpm: saveBpm, tapper: tapper,
    markOpened: markOpened, opened: opened, bpmOf: bpmOf, stageLine: stageLine, tonight: { get: tonightGet, set: tonightSet }, _quiet: quiet };
})(typeof self !== 'undefined' ? self : this);
