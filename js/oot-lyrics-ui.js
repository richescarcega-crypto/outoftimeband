/**
 * OOT_LYRICS (screens) — STAGE-LYRICS, approved Dec 24. Built on the pure half in js/oot-lyrics.js.
 *
 *  - Store: bands/{b}/lyrics/{songId}, read when needed (Song details, Stage mode), kept in memory for the session;
 *    Firestore's copy on the device (OOT_OFFLINE, phase 0) keeps what was read for no signal.
 *  - keep(ids) / current(ids) / stage(ids) / onWords(fn): the newest words for Stage mode and the saved-for-tonight line
 *    (STAGE-TABLET-2 and 3), for one read when nothing changed.
 *  - look(song, say): does this song have lyrics? For Song details' ⋮ (js/oot-song-page.js).
 *  - openEditor(song): paste or type; parts and labels are found as you type and shown in a preview; "x2" offered
 *    written out; an instrumental line added at the cursor; Preview in Stage mode; Save.
 *  - openTiming(song): play the song's saved YouTube recording in the app's own player (or tap along live at
 *    rehearsal) and tap Next line, the white line, the pedal or Space as each line starts. Pause to fix a line, check it
 *    by playing it back with the lines lighting up, Save.
 * Who edits: whoever can edit songs (OOT_BAND_ACCESS 'library.create', the same rule). Subs read them.
 * SAFE-TEXT: every word a bandmate typed goes in through textContent or an input's value, never as HTML.
 */
(function (root) {
  'use strict';
  var L = root.OOT_LYRICS;
  var cache = {};       // bandId/songId -> doc | null
  var loading = {};
  var asked = {};      // the server has answered for this song since the app was opened

  function bandId() { try { return root._ootSetlistStore().bandId || ''; } catch (e) { return ''; } }
  function inBand() { try { return !!(root._ootIsBandMode && root._ootIsBandMode() && bandId() && root.OOT_BAND_ACCESS); } catch (e) { return false; } }
  function ref(songId) { return root.db.doc(root.OOT_BAND_ACCESS.paths.band(bandId()) + '/lyrics/' + String(songId)); }
  function key(songId) { return bandId() + '/' + String(songId); }
  function me() { return String(root.ME); }
  function canEdit() { try { return root._ootCan ? root._ootCan('library.create') : true; } catch (e) { return false; } }
  function toast(t, tone) { try { root.toast(t, { tone: tone || 'info' }); } catch (e) {} }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(cls, text, aria) { var b = el('button', cls, text); b.type = 'button'; if (aria) b.setAttribute('aria-label', aria); return b; }
  function memberName(id) { var m = (root.members || []).find(function (x) { return String(x.id) === String(id); }); return m ? (m.name || '') : ''; }
  function whenText(ts) {
    var ms = ts && typeof ts.toMillis === 'function' ? ts.toMillis() : (ts && ts.seconds ? ts.seconds * 1000 : Number(ts) || 0);
    if (!ms) return '';
    try { return new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); } catch (e) { return ''; }
  }

  // ── Store ───────────────────────────────────────────────────────────────────────────────────────────────
  function cached(songId) { var k = key(songId); return Object.prototype.hasOwnProperty.call(cache, k) ? cache[k] : undefined; }
  function get(songId, fresh) {
    if (!inBand() || songId == null) return Promise.resolve(null);
    var k = key(songId);
    if (!fresh && cache[k] !== undefined) return Promise.resolve(cache[k]);
    if (loading[k]) return loading[k];
    var t = T && T.band === bandId() && T.at ? T : null;   // the listener's starting point was already known: this counts as checked
    loading[k] = ref(songId).get().then(function (s) {
      var d = s.exists ? s.data() : null;
      if (d && !(d.parts || []).length) d = null;
      cache[k] = d; asked[k] = 1; delete loading[k];
      if (t && !s.metadata.fromCache && !t.ids[songId]) { t.ids[songId] = 1; keepT(t); }
      return d;
    }, function (err) { delete loading[k]; throw err; });
    return loading[k];
  }
  /** SONG-LYRICS-LAG: this phone's own copy (Firestore's), or undefined when it has none. Never waits for the server. */
  function copy(songId) {
    return ref(songId).get({ source: 'cache' }).then(function (s) { var d = s.exists ? s.data() : null; return d && !(d.parts || []).length ? null : d; }, function () { return undefined; });
  }
  /**
   * What these songs have, for the count on an open setlist: this phone's own copy first; the server only for a song the
   * phone has no copy of (each read counts against the band's daily limit). ask: ask the server about them, once each
   * while the app is open. An older copy never goes into `cache`: Stage mode still asks for what it plays.
   */
  var here = {};
  function known(ids, ask) {
    var server = function (id) { return get(id, true); };
    return Promise.all((ids || []).map(function (id) {
      var k = key(id), c = cached(id);
      if (ask && !asked[k]) return server(id);
      if (c !== undefined) return c;
      if (here[k]) return here[k];
      return here[k] = copy(id).then(function (d) { return d !== undefined ? d : server(id); }).catch(function (e) { delete here[k]; throw e; });
    }));
  }
  // ── STAGE-TABLET-2 and 3: the newest words, cheaply ──────────────────────────────────────────────────────────
  // Every save carries the server's time (updatedAt), so one listener for "saved since this device last looked" brings
  // each change once, from any device, while the app is open; opening it again costs one read when nothing changed.
  // A song this device has never checked is read once, after the listener's starting point is known, so no change can
  // fall between the two. Kept on the device: that starting point and the songs checked (cleared with the band's copy).
  var T = null, wordsFns = [];
  function tKey(b) { return 'oot_synced_lyr_' + b; }
  function online() { return navigator.onLine !== false; }
  function onWords(fn) { wordsFns.push(fn); }
  function told() { wordsFns.forEach(function (fn) { try { fn(); } catch (e) {} }); }
  function keepT(t) { try { localStorage.setItem(tKey(t.band), JSON.stringify({ s: t.at.seconds, n: t.at.nanoseconds, ids: Object.keys(t.ids) })); } catch (e) {} }
  function take(id, d) { if (d && !(d.parts || []).length) d = null; cache[key(id)] = d; asked[key(id)] = 1; }
  function track() {
    var b = bandId(), Stamp = root.firebase.firestore.Timestamp;
    if (T && T.band === b) return T;
    if (T && T.stop) T.stop();
    var t = T = { band: b, at: null, ids: {}, here: {}, live: false, lost: false, stop: null, since: Date.now(), pulls: {}, again: {} }, was = null;
    try { was = JSON.parse(localStorage.getItem(tKey(b)) || 'null'); } catch (e) {}
    var col = root.db.collection(root.OOT_BAND_ACCESS.paths.band(b) + '/lyrics');
    if (was && was.s >= 0) { t.at = new Stamp(was.s, was.n || 0); (was.ids || []).forEach(function (id) { t.ids[id] = 1; }); }
    t.anchor = t.at ? Promise.resolve() : col.orderBy('updatedAt', 'desc').limit(1).get({ source: 'server' }).then(function (qs) {
      qs.forEach(function (d) { t.at = d.data().updatedAt || null; });
      if (!t.at || typeof t.at.seconds !== 'number') t.at = new Stamp(0, 0);
      keepT(t);
    });
    t.synced = t.anchor.then(function () { return new Promise(function (res, rej) {
      if (T !== t) return rej(new Error('another band'));
      t.stop = col.where('updatedAt', '>', t.at).onSnapshot({ includeMetadataChanges: true }, function (qs) {
        if (T !== t) return;
        var was2 = t.live, any = false, moved = false;
        t.live = !qs.metadata.fromCache;
        if (was2 && !t.live) t.lost = true;
        if (t.live) {
          t.lost = false;
          qs.forEach(function (d) {
            if (d.metadata.hasPendingWrites) return;
            var x = d.data(), u = x.updatedAt;
            if (t.seen && t.seen[d.id] === String(u && u.seconds) + '.' + (u && u.nanoseconds)) return;
            (t.seen = t.seen || {})[d.id] = String(u && u.seconds) + '.' + (u && u.nanoseconds);
            take(d.id, x); t.ids[d.id] = 1; any = moved = true;
            if (u && (u.seconds > t.at.seconds || (u.seconds === t.at.seconds && u.nanoseconds > t.at.nanoseconds))) t.at = u;
          });
          if (moved) keepT(t);
          res();
        }
        if (any || was2 !== t.live) told();
      }, function (err) { if (T === t) { T = null; told(); } rej(err); });
    }); });
    t.anchor.catch(function () { if (T === t) T = null; });   // no answer: asked again next time
    t.synced.catch(function () {});
    return t;
  }
  function pull(t, id) {
    if (t.ids[id]) return Promise.resolve();
    if (t.pulls[id]) return t.pulls[id];
    return t.pulls[id] = ref(id).get({ source: 'server' }).then(function (s) {
      if (T !== t) return;
      take(id, s.exists ? s.data() : null); t.ids[id] = 1; delete t.pulls[id];
    }).catch(function () { delete t.pulls[id]; });
  }
  function idList(ids) { var u = []; (ids || []).forEach(function (id) { id = id == null ? '' : String(id); if (id && u.indexOf(id) < 0) u.push(id); }); return u; }
  /** Brings these songs' current words onto this device and says which aren't there. With no signal: which it has no copy of. */
  function keep(ids) {
    ids = idList(ids);
    if (!inBand() || !ids.length) return Promise.resolve([]);
    var lacking = function (t) {
      return Promise.all(ids.map(function (id) {
        if (t && t.here[id]) return '';
        return copy(id).then(function (d) { if (d === undefined) return id; if (t) t.here[id] = 1; return ''; });
      })).then(function (l) { return l.filter(Boolean); });
    };
    if (!online()) return lacking(null);
    var t = track();
    return t.anchor.then(function () {
      var need = ids.filter(function (id) { return !t.ids[id]; });
      return Promise.all(need.map(function (id) { return pull(t, id); })).then(function () { if (need.length && T === t) { keepT(t); told(); } });
    }).then(function () { return t.synced; }).then(function () { return lacking(t); }).then(function (l) {
      // Checked before, but its copy is gone (the browser cleared it, or can't keep one): read again, once while the app is open.
      var gone = T === t ? l.filter(function (id) { return t.ids[id] && !t.again[id] && cached(id) === undefined; }) : [];
      if (!gone.length) return l;
      gone.forEach(function (id) { t.again[id] = 1; delete t.ids[id]; });
      return Promise.all(gone.map(function (id) { return pull(t, id); })).then(function () { told(); return lacking(t); });
    }).then(function (l) {
      return ids.filter(function (id) { return !t.ids[id] || l.indexOf(id) >= 0; });
    });
  }
  /** Are these songs' current words on this device, as far as the server has said? 'yes', 'no', or 'lost' (it can't be reached). */
  function current(ids) {
    if (!T || T.band !== bandId()) return 'no';
    if (!T.live) return T.lost || Date.now() - T.since > 10000 ? 'lost' : 'no';
    return idList(ids).every(function (id) { return T.ids[id] && T.here[id]; }) ? 'yes' : 'no';
  }
  /** The words for Stage mode: what this device has, at once; the newest follow through onWords. Only a device with none of
   *  them waits for the server, at most `ms`, as it always did. */
  function stage(ids, ms) {
    ids = idList(ids);
    if (!inBand() || !ids.length) return Promise.resolve({});
    var fresh = keep(ids).catch(function () {}), out = {};
    return Promise.all(ids.map(function (id) { var c = cached(id); return c !== undefined ? c : copy(id); })).then(function (l) {
      var known = l.some(function (d) { return d !== undefined; });
      l.forEach(function (d, i) { if (d) out[ids[i]] = d; });
      if (known || !online()) return out;
      return Promise.race([fresh, new Promise(function (r) { setTimeout(r, ms || 3000); })]).then(function () {
        ids.forEach(function (id) { var c = cached(id); if (c) out[id] = c; });
        return out;
      });
    });
  }
  /** Lyrics for many songs at once (importing). Waits at most `ms`; what isn't back by then is left out. */
  function many(ids, ms) {
    var uniq = [];
    (ids || []).forEach(function (id) { if (id != null && id !== '' && uniq.indexOf(String(id)) < 0) uniq.push(String(id)); });
    if (!inBand() || !uniq.length) return Promise.resolve({});
    var out = {};
    var all = Promise.all(uniq.map(function (id) { return get(id).then(function (d) { if (d) out[id] = d; }, function () {}); }));
    return Promise.race([all, new Promise(function (r) { setTimeout(r, ms || 4000); })]).then(function () {
      uniq.forEach(function (id) { var c = cached(id); if (c && !out[id]) out[id] = c; });
      return out;
    });
  }
  function save(songId, parts, timing, extra) {
    var rec = L.record(songId, parts, me(), timing || null, extra);
    rec.updatedAt = root.firebase.firestore.FieldValue.serverTimestamp();
    var k = key(songId);
    var local = Object.assign({}, rec, { updatedAt: Date.now() });
    return ref(songId).set(rec).then(function () { cache[k] = rec.parts.length ? local : null; return cache[k]; });
  }
  /** With the song (owners and admins delete songs; the rules let them delete lyrics). */
  function removeFor(songId) {
    if (!inBand()) return Promise.resolve();
    delete cache[key(songId)];
    return ref(songId).delete().catch(function () {});
  }

  // ── Styles (the app's sheet colours; dark and light both come from the sheet tokens) ───────────────────────
  function css() {
    if (document.getElementById('oot-lyrics-css')) return;
    var s = document.createElement('style'); s.id = 'oot-lyrics-css';
    s.textContent = [
      // Editor sheet
      '#oot-lyred .lyr-text{width:100%;box-sizing:border-box;min-height:220px;resize:vertical;font-size:16px;line-height:1.45;}',
      '#oot-lyred .lyr-tools{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0 0;}',
      '#oot-lyred .lyr-tools button{flex:1 1 150px;}',
      '#oot-lyred .lyr-x2{margin-top:10px;padding:10px;border-radius:10px;background:rgba(245,197,24,.12);border:1px solid rgba(245,197,24,.5);font-size:14px;line-height:1.4;}',
      '#oot-lyred .lyr-x2 .lyr-x2-row{display:flex;gap:8px;margin-top:8px;}',
      '#oot-lyred .lyr-x2 .lyr-x2-row button{flex:1;}',
      '#oot-lyred .lyr-prev{margin-top:6px;display:flex;flex-direction:column;gap:8px;}',
      '#oot-lyred .lyr-part{border-left:4px solid var(--sh-label,#f5c518);padding:4px 0 4px 10px;}',
      '#oot-lyred .lyr-part.inst{border-left-style:dashed;}',
      '#oot-lyred .lyr-plabel{width:100%;max-width:260px;box-sizing:border-box;font-weight:700;margin:0 0 4px;}',
      '#oot-lyred .lyr-pline{font-size:15px;line-height:1.4;color:var(--sh-value,#fff);white-space:pre-wrap;overflow-wrap:anywhere;}',
      '#oot-lyred .lyr-pinst{font-size:14px;font-style:italic;color:var(--sh-muted,#d8e4f8);}',
      '#oot-lyred .lyr-count{font-size:13px;color:var(--sh-muted,#d8e4f8);margin-top:8px;}',
      '#oot-lyred .lyr-foot{display:flex;gap:8px;margin-top:14px;position:sticky;bottom:-1px;padding-top:8px;background:inherit;}',
      '#oot-lyred .lyr-foot button{flex:1;}',
      '#oot-lyred .lyr-empty{font-size:14px;color:var(--sh-muted,#d8e4f8);font-style:italic;}',
      // ChordPro (STAGE-LYRICS-CHORDPRO): bold and highlighted lines and performer notes, as Stage mode shows them.
      '.lyr-pline.lf-b{font-weight:800;}',
      '.lyr-pline.lf-i{font-style:italic;}',
      '.lyr-pline.lf-h{background:rgba(245,197,24,.22);box-shadow:inset 3px 0 0 var(--sh-label,#f5c518);padding-left:6px;border-radius:4px;}',
      '.lyr-pnote{font-size:13px;line-height:1.35;color:var(--sh-muted,#d8e4f8);font-style:italic;margin:2px 0;}',
      '.lyr-pnote::before{content:"✎ ";font-style:normal;}',
      '.lyr-pnote.nh{color:var(--sh-value,#fff);background:rgba(245,197,24,.18);border-radius:4px;padding:1px 6px;font-style:normal;}',
      '#oot-lyred .lyr-cp{margin-top:10px;padding:10px;border-radius:10px;border:1px solid var(--sh-secondary-line,#5b7fb6);font-size:14px;line-height:1.4;}',
      '#oot-lyred .lyr-cp button{margin-top:8px;width:100%;}',
      '#oot-chopro .cp-file{width:100%;margin:10px 0 6px;}',
      '#oot-chopro .cp-text{width:100%;box-sizing:border-box;min-height:120px;resize:vertical;font:14px/1.4 ui-monospace,Menlo,Consolas,monospace;}',
      '#oot-chopro .cp-src{font-size:13px;color:var(--sh-muted,#d8e4f8);margin-top:4px;min-height:1.2em;}',
      '#oot-chopro .cp-facts{display:flex;flex-direction:column;gap:6px;margin:10px 0 4px;}',
      '#oot-chopro .cp-fact{display:flex;align-items:center;gap:10px;min-height:40px;font-size:15px;color:var(--sh-value,#fff);}',
      '#oot-chopro .cp-fact b{min-width:4.2em;font-weight:600;color:var(--sh-muted,#d8e4f8);}',
      '#oot-chopro .cp-fact small{color:var(--sh-muted,#d8e4f8);font-size:13px;}',
      '#oot-chopro .cp-fact input[type=checkbox]{width:24px;height:24px;flex:0 0 auto;}',
      '#oot-chopro .cp-warn{font-size:13px;line-height:1.4;color:var(--sh-value,#fff);padding:8px 10px;border-radius:10px;background:rgba(245,197,24,.12);border:1px solid rgba(245,197,24,.5);margin-top:8px;}',
      '#oot-chopro .lyr-prev{display:flex;flex-direction:column;gap:8px;margin-top:6px;}',
      '#oot-chopro .lyr-part{border-left:4px solid var(--sh-label,#f5c518);padding:4px 0 4px 10px;}',
      '#oot-chopro .lyr-part.inst{border-left-style:dashed;}',
      '#oot-chopro .lyr-pline{font-size:15px;line-height:1.4;color:var(--sh-value,#fff);white-space:pre-wrap;overflow-wrap:anywhere;}',
      '#oot-chopro .lyr-pinst{font-size:14px;font-style:italic;color:var(--sh-muted,#d8e4f8);}',
      '#oot-chopro .cp-left{font-size:14px;line-height:1.4;color:var(--sh-value,#fff);margin-top:8px;overflow-wrap:anywhere}#oot-chopro .cp-left b{display:block;font-weight:600}',
      '#oot-chopro .cp-sum{font-size:13px;color:var(--sh-muted,#d8e4f8);margin-top:8px;}',
      '#oot-chopro .cp-foot{display:flex;gap:8px;margin-top:14px;position:sticky;bottom:-1px;padding-top:8px;background:inherit;}',
      '#oot-chopro .cp-foot button{flex:1;}'
    ].join('\n');
    document.head.appendChild(s);
  }

  // ── Song details' ⋮ (js/oot-song-page.js): does this song have lyrics? ─────────────────────────────────────────
  /**
   * say(state, doc): 'checking', then 'ready' (doc, or null for none yet) or 'failed'. SONG-LYRICS-LAG: the phone's own
   * copy answers at once; the server's answer follows (LYR-FOLDER: a bandmate's import or edit since this phone last
   * looked). No answer isn't "no lyrics": offering an empty editor there could write over a bandmate's lyrics, and a weak
   * signal can leave the question hanging, so after 10 seconds it is 'failed'; a late answer still fills it in.
   */
  function look(song, say) {
    var c0 = cached(song.id), answered = false;
    if (c0 !== undefined) say('ready', c0);
    else {
      say('checking', null);
      copy(song.id).then(function (d) { if (d && c0 === undefined && !answered) { c0 = d; cache[key(song.id)] = d; say('ready', d); } });
      setTimeout(noAnswer, 10000);
    }
    function noAnswer() { if (!answered && c0 === undefined) say('failed', null); }
    get(song.id, true).then(function (doc) { answered = true; say('ready', doc); }, noAnswer);
  }
  function refreshCards(songId) { try { root.OOT_SONG_PAGE.lyricsChanged(songId); } catch (e) {} try { root.OOT_SETLIST_STAGE.changed(); } catch (e) {} }

  // ── Editor ─────────────────────────────────────────────────────────────────────────────────────────────────
  function openEditor(song) {
    css();
    var edit = canEdit();
    var old = document.getElementById('oot-lyred'); if (old) old.remove();
    var ov = el('div', 'oot-sheet-ov'); ov.id = 'oot-lyred'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Lyrics');
    var cardEl = el('div', 'onb-card oot-sheet-card');
    var head = el('div'); head.style.cssText = 'display:flex;align-items:center;gap:8px';
    var brand = el('div', 'onb-brand', 'Lyrics'); brand.style.cssText = 'flex:1;margin:0';
    head.appendChild(brand);
    head.insertAdjacentHTML('beforeend', root._ootCloseBtn ? root._ootCloseBtn('lyr-close', 'Close lyrics') : '<button type="button" class="lyr-close" aria-label="Close lyrics">✕</button>');
    cardEl.appendChild(head);
    cardEl.appendChild(el('div', 'onb-muted lyr-song', song.title + (song.artist ? ' · ' + song.artist : '')));
    var by = el('div', 'onb-muted lyr-by'); by.hidden = true; cardEl.appendChild(by);   // who last edited them, and when
    var ta = null, tools = null, x2 = el('div', 'lyr-x2'); x2.hidden = true;
    if (edit) {
      cardEl.appendChild(el('div', 'onb-muted lyr-rights', 'Paste lyrics you have the right to use. They stay private to your band.'));
      ta = el('textarea', 'onb-input mi lyr-text');
      ta.setAttribute('aria-label', 'Lyrics');
      ta.placeholder = 'Paste or type the lyrics.\nA blank line starts a new part.\n[Chorus] or Verse 2: names it.';
      ta.spellcheck = false; ta.setAttribute('autocapitalize', 'sentences');
      cardEl.appendChild(ta);
      tools = el('div', 'lyr-tools');
      var inst = btn('onb-secondary lyr-addinst', '+ Solo or instrumental');
      tools.appendChild(inst);
      // LYR-OPENPAGE (Rich Dec 25): the song's lyrics page (Songs tab / Find missing details), so copy and paste is a
      // few taps: open it, copy the words, come back and paste. Nothing is fetched from it.
      var pageUrl = lyricsPage(song);
      if (pageUrl && root._openExternalUrl) {
        var openB = btn('onb-secondary lyr-openpage', '↗ Open lyrics page');
        openB.title = pageUrl;
        openB.onclick = function () { root._openExternalUrl(pageUrl); };
        tools.insertBefore(openB, tools.firstChild);   // first: open the page, copy, come back and paste
      }
      if (root.OOT_CHORDPRO) {
        var impB = btn('onb-secondary lyr-import', '📄 Import a file');
        impB.onclick = function () { openImport(song); };
        tools.appendChild(impB);
      }
      cardEl.appendChild(tools);
      cardEl.appendChild(x2);
      // Pasted ChordPro ({title:}, {soc}, [G] chords): offer the import, which keeps sections, formatting and chords.
      var cpOffer = el('div', 'lyr-cp'); cpOffer.hidden = true;
      cpOffer.appendChild(el('div', '', 'These lyrics have chords in them. Import them to keep the parts, bold and highlighted lines and notes; the chords are kept for later.'));
      var cpGo = btn('onb-primary lyr-cp-go', 'Import with the chords');
      cpGo.onclick = function () { openImport(song, ta.value); };
      cpOffer.appendChild(cpGo);
      cardEl.appendChild(cpOffer);
      inst.onclick = function () {
        var v = ta.value, at = ta.selectionStart != null ? ta.selectionStart : v.length;
        // At the end of the line the cursor is on, as its own part.
        var end = v.indexOf('\n', at); if (end < 0) end = v.length;
        var before = v.slice(0, end).replace(/\s+$/, ''), after = v.slice(end).replace(/^\s+/, '');
        var ins = '[Guitar solo]';
        ta.value = (before ? before + '\n\n' : '') + ins + (after ? '\n\n' + after : '');
        var pos = (before ? before.length + 2 : 0) + 1;
        try { ta.focus(); ta.setSelectionRange(pos, pos + ins.length - 2); } catch (e) {}
        draw();
      };
    }
    cardEl.appendChild(el('div', 'onb-label', 'PREVIEW'));
    var prev = el('div', 'lyr-prev'); cardEl.appendChild(prev);
    var count = el('div', 'lyr-count'); cardEl.appendChild(count);
    var foot = el('div', 'lyr-foot');
    var stageBtn = btn('onb-secondary lyr-stage', 'Preview in Stage mode');
    foot.appendChild(stageBtn);
    var saveBtn = null;
    if (edit) { saveBtn = btn('onb-primary lyr-save', 'Save'); foot.appendChild(saveBtn); }
    cardEl.appendChild(foot);
    ov.appendChild(cardEl);
    document.body.appendChild(ov); ov.style.display = 'flex';

    var doc = cached(song.id) || null, parts = doc ? doc.parts.slice() : [], baseline = '';
    // Lines that are still as imported keep their formatting, chords and notes (L.carry).
    function current() { return ta ? L.carry(doc ? doc.parts : [], L.parse(ta.value)) : parts; }
    function draw() {
      parts = current();
      prev.textContent = '';
      if (!parts.length) prev.appendChild(el('div', 'lyr-empty', edit ? 'The parts show here as you paste.' : 'No lyrics yet.'));
      parts.forEach(function (p, i) {
        var box = el('div', 'lyr-part' + (p.inst ? ' inst' : ''));
        if (edit) {
          var lab = el('input', 'onb-input mi lyr-plabel'); lab.value = p.label + (p.times > 1 ? ' x' + p.times : ''); lab.setAttribute('aria-label', 'Part name');
          lab.onchange = function () {
            var v = lab.value.trim(), m = v.match(/^(.*?)\s*[x×]\s*(\d)$/);
            parts[i].label = (m ? m[1] : v) || 'Part'; if (m) parts[i].times = Number(m[2]); else delete parts[i].times;
            ta.value = L.toText(parts); draw();
          };
          box.appendChild(lab);
        } else box.appendChild(el('div', 'onb-label', p.label + (p.times > 1 ? ' ×' + p.times : '')));
        partBody(box, p);
        prev.appendChild(box);
      });
      if (typeof cpOffer !== 'undefined' && cpOffer && root.OOT_CHORDPRO) cpOffer.hidden = !(ta && root.OOT_CHORDPRO.looksLike(ta.value));
      var sm = L.summary(parts);
      count.textContent = parts.length ? sm.parts + ' part' + (sm.parts === 1 ? '' : 's') + ' · ' + sm.lines + ' line' + (sm.lines === 1 ? '' : 's') : '';
      // "x2": written out is what Stage mode needs (every line in the order it's sung).
      var reps = parts.filter(function (p) { return p.times > 1; });
      x2.hidden = !(edit && reps.length);
      if (!x2.hidden) {
        x2.textContent = '';
        var r0 = reps[0];
        x2.appendChild(el('div', '', '“' + r0.label + '” is marked x' + r0.times + (reps.length > 1 ? ' (and ' + (reps.length - 1) + ' more)' : '') + '. Stage mode shows every line in the order it\'s sung.'));
        var row = el('div', 'lyr-x2-row');
        var out = btn('onb-primary lyr-x2-out', 'Write it out ' + (reps.length > 1 ? 'in full' : r0.times + ' times'));
        var once = btn('onb-secondary lyr-x2-once', 'Keep it once');
        out.onclick = function () { ta.value = L.toText(L.expandRepeats(parts)); draw(); };
        once.onclick = function () { ta.value = L.toText(L.keepOnce(parts)); draw(); };
        row.appendChild(out); row.appendChild(once); x2.appendChild(row);
      }
      if (saveBtn) saveBtn.disabled = ta.value === baseline;
    }
    function fill(d) {
      doc = d; parts = d ? d.parts.slice() : [];
      if (ta) { ta.value = d ? (d.text || L.toText(d.parts)) : ''; baseline = ta.value; }
      var who = d ? memberName(d.updatedBy) : '', when = d ? whenText(d.updatedAt) : '';
      by.textContent = who || when ? 'Last edited' + (who ? ' by ' + who : '') + (when ? ' · ' + when : '') : ''; by.hidden = !by.textContent;
      draw();
    }
    fill(doc);
    if (doc === null) get(song.id).then(function (d) { if (d && ta && ta.value === baseline) fill(d); else if (d && !ta) fill(d); }, function () {});
    if (ta) ta.addEventListener('input', draw);

    function close() { ov.remove(); }
    function tryClose() {
      if (!ta || ta.value === baseline) return close();
      Promise.resolve(root.appConfirm ? root.appConfirm({ title: 'Discard changes?', message: 'The lyrics you changed aren\'t saved.', okLabel: 'Discard', cancelLabel: 'Keep editing' }) : true).then(function (ok) { if (ok) close(); });
    }
    ov.querySelector('.lyr-close').onclick = tryClose;
    ov.addEventListener('click', function (e) { if (e.target === ov) tryClose(); });
    stageBtn.onclick = function () {
      var ps = current();
      if (!ps.length) { toast('Paste some lyrics first'); return; }
      previewStage(song, { parts: ps, timing: doc && doc.timing && L.lines(ps).length === L.lines(doc.parts).length ? doc.timing : null });
    };
    if (saveBtn) saveBtn.onclick = function () {
      var ps = current();
      var keep = doc && L.timingFor(doc) && L.lines(ps).length === L.lines(doc.parts).length ? doc.timing : null;
      var dropped = doc && L.timingFor(doc) && !keep;
      saveBtn.disabled = true; saveBtn.textContent = 'Saving…';
      save(song.id, ps, keep, doc ? { countBars: doc.countBars, countBy: doc.countBy, countSec: doc.countSec, settleBars: doc.settleBars } : null).then(function () {
        close();
        toast(ps.length ? 'Lyrics saved for ' + song.title + (dropped ? '. The lines changed, so set them to scroll again.' : '') : 'Lyrics removed from ' + song.title, ps.length ? 'success' : 'info');
        refreshCards(song.id);
      }, function (err) {
        saveBtn.disabled = false; saveBtn.textContent = 'Save';
        toast(/permission/i.test(String(err && (err.code || err.message))) ? 'Only band members who edit songs can change lyrics.' : 'Lyrics not saved. Check the connection and try again.', 'error');
      });
    };
    return ov;
  }

  /** The song's saved lyrics page (a web address), or ''. */
  function lyricsPage(song) {
    var det = (root.songDetails || {})[String(song.id)] || {};
    var u = String(det.lyrics || song.lyrics || '').trim();
    try { return root._ootWebUrl ? root._ootWebUrl(u) : (/^https?:\/\/\S+$/i.test(u) ? u : ''); } catch (e) { return ''; }
  }

  /** A part's lines in a preview: bold, italic and highlighted lines, and performer notes where they come. */
  function partBody(box, p) {
    var note = function (n) { box.appendChild(el('div', 'lyr-pnote' + (n.s === 'h' ? ' nh' : ''), n.text)); };
    if (p.inst) {
      (p.notes || []).forEach(note);
      box.appendChild(el('div', 'lyr-pinst', 'Instrumental: no words, one step on stage'));
      return;
    }
    p.lines.forEach(function (l, i) {
      (p.notes || []).forEach(function (n) { if (n.at === i) note(n); });
      var f = (p.fmt && p.fmt[i]) || '';
      box.appendChild(el('div', 'lyr-pline' + (f.indexOf('b') >= 0 ? ' lf-b' : '') + (f.indexOf('i') >= 0 ? ' lf-i' : '') + (f.indexOf('h') >= 0 ? ' lf-h' : ''), l));
    });
    (p.notes || []).forEach(function (n) { if (n.at >= p.lines.length) note(n); });
  }

  // ── ChordPro import (STAGE-LYRICS-CHORDPRO) ────────────────────────────────────────────────────────────────
  function songDet(id) { return (root.songDetails || {})[String(id)] || {}; }
  /** The song's key, BPM and time signature from a file: blanks are filled; a different value only when ticked. */
  function applyFacts(song, facts) {
    var id = String(song.id), det = Object.assign({}, songDet(id)), changed = [];
    facts.forEach(function (f) { if (f.use && String(det[f.k] || '') !== String(f.v)) { det[f.k] = f.v; changed.push(f.name); } });
    if (!changed.length) return { changed: changed, done: Promise.resolve() };
    try { root.songDetails[id] = det; } catch (e) {}
    var lib = (root.library || []).find(function (x) { return String(x.id) === id; });
    if (lib) { if (det.key) lib.key = det.key; if (det.bpm) lib.bpm = det.bpm; try { if (root._saveLibrarySong) root._saveLibrarySong(lib); } catch (e) {} }
    var w = null; try { w = root._ootSongDetailsWrite ? root._ootSongDetailsWrite(id, det) : null; } catch (e) {}
    return { changed: changed, done: Promise.resolve(w).catch(function () {}) };
  }
  function factsFor(song, meta) {
    var det = songDet(song.id), out = [];
    var add = function (k, name, v, now) {
      if (v == null || v === '') return;
      now = now == null ? '' : String(now);
      out.push({ k: k, name: name, v: v, now: now, use: !now, same: now === String(v) });
    };
    add('key', 'key', meta.key, det.key || song.key);
    add('bpm', 'BPM', meta.tempo, Number(det.bpm || song.bpm) > 0 ? Number(det.bpm || song.bpm) : '');
    // 4/4 is what the song editor saves when nobody chose (the default), so the file's time signature fills it in.
    add('ts', 'time', meta.time, det.ts && det.ts !== '4/4' ? det.ts : (meta.time === '4/4' && det.ts ? '4/4' : ''));
    return out;
  }
  /** Lyrics that replace what's there ask first. Resolves true to go ahead. */
  function askReplace(list) {
    if (!list.length) return Promise.resolve(true);
    var one = list.length === 1 ? list[0] : null;
    var msg = one ? one.title + ' already has lyrics (' + one.what + '). The import replaces them' + (one.timed ? ', and they have to be set to scroll again.' : '.')
      : list.length + ' songs already have lyrics: ' + list.map(function (x) { return x.title; }).join(', ') + '. The import replaces them' + (list.some(function (x) { return x.timed; }) ? ', and they have to be set to scroll again.' : '.');
    return Promise.resolve(root.appConfirm ? root.appConfirm({ title: one ? 'Replace the lyrics?' : 'Replace their lyrics?', message: msg, okLabel: 'Replace', cancelLabel: one ? 'Keep them' : 'Keep theirs' }) : true);
  }
  function existingSummary(doc) {
    var sm = L.summary(doc.parts);
    return { what: sm.parts + ' part' + (sm.parts === 1 ? '' : 's') + ' · ' + sm.lines + ' line' + (sm.lines === 1 ? '' : 's'), timed: !!L.timingFor(doc) };
  }
  function sameLines(a, b) { var x = L.lines(a).map(function (l) { return l.text; }), y = L.lines(b).map(function (l) { return l.text; }); return x.length === y.length && x.every(function (t, i) { return t === y[i]; }); }

  /** Import one song's lyrics, by file or paste, with a preview before anything is saved. Any kind Songs ⋮ → Import lyrics
   *  files takes (js/oot-lyrics-import.js readFile): PDF, Word, text, a spreadsheet, .rtf, ChordPro. */
  function openImport(song, text) {
    css();
    var C = root.OOT_CHORDPRO, I = root.OOT_LYRICS_IMPORT, F = root.OOT_LYRICS_FILES;
    if (!C || !I || !F || !canEdit()) return null;
    var old = document.getElementById('oot-chopro'); if (old) old.remove();
    var ov = el('div', 'oot-sheet-ov'); ov.id = 'oot-chopro'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Import lyrics');
    var card = el('div', 'onb-card oot-sheet-card');
    var head = el('div'); head.style.cssText = 'display:flex;align-items:center;gap:8px';
    var brand = el('div', 'onb-brand', 'Import lyrics'); brand.style.cssText = 'flex:1;margin:0';
    head.appendChild(brand);
    head.insertAdjacentHTML('beforeend', root._ootCloseBtn ? root._ootCloseBtn('cp-x', 'Close') : '<button type="button" class="cp-x" aria-label="Close">✕</button>');
    card.appendChild(head);
    card.appendChild(el('div', 'onb-muted cp-song', song.title + (song.artist ? ' · ' + song.artist : '')));
    card.appendChild(el('div', 'onb-muted cp-kinds', 'Choose the file with this song\u2019s lyrics: ' + I.KINDS + '. Have lyrics for many songs? Use Songs \u22ee \u2192 Import lyrics files.'));
    var fileBtn = btn('onb-secondary cp-file', '📄 Choose a file');
    var input = el('input'); input.type = 'file'; input.accept = F.ACCEPT; input.hidden = true; input.className = 'cp-input';
    card.appendChild(fileBtn); card.appendChild(input);
    var ta = el('textarea', 'onb-input mi cp-text'); ta.setAttribute('aria-label', 'Lyrics to import');
    ta.placeholder = 'Or paste the lyrics here';
    ta.spellcheck = false;
    card.appendChild(ta);
    var src = el('div', 'cp-src'); src.setAttribute('aria-live', 'polite'); card.appendChild(src);
    var out = el('div', 'cp-out'); card.appendChild(out);
    var foot = el('div', 'cp-foot');
    var cancel = btn('onb-secondary cp-cancel', 'Cancel'), use = btn('onb-primary cp-use', 'Use these lyrics');
    use.disabled = true;
    foot.appendChild(cancel); foot.appendChild(use); card.appendChild(foot);
    ov.appendChild(card); document.body.appendChild(ov); ov.style.display = 'flex';

    // from: the file's own title and artist, and whether it's a chord file (its name says so even with no chords in it).
    var res = null, facts = [], from = {}, turn = 0;
    function draw() {
      out.textContent = '';
      var imp = { left: [] };
      res = !ta.value.trim() ? null : from.chordPro || C.looksLike(ta.value) ? C.parse(ta.value) : { meta: {}, parts: L.parse(ta.value, imp), stats: {}, left: imp.left };
      if (res && !res.meta.title && from.title) { res.meta.title = from.title; res.meta.artist = res.meta.artist || from.artist; }
      use.disabled = !(res && res.parts.length);
      if (!res) return;
      if (!res.parts.length) { warn(['No lyrics found in it.'].concat(F.leftText(res.left)).join(' ')); return; }
      var big = F.limits(res.parts);
      if (big) { use.disabled = true; warn(big.why === 'line' ? 'One line is too long to show on stage. Put each line of the song on its own line, then try again.' : 'This is too long to be one song\u2019s lyrics. Remove what isn\u2019t part of the song, then try again.'); }
      var m = res.meta;
      if (m.title && norm(m.title) !== norm(song.title)) out.appendChild(el('div', 'cp-warn cp-other', 'The file is “' + m.title + '”' + (m.artist ? ' by ' + m.artist : '') + '. Check it\'s this song; it keeps its name, ' + song.title + '.'));
      facts = factsFor(song, m);
      if (facts.length || m.capo) {
        out.appendChild(el('div', 'onb-label', 'FROM THE FILE'));
        var box = el('div', 'cp-facts');
        facts.forEach(function (f) {
          var row = el('label', 'cp-fact'); row.setAttribute('data-k', f.k);
          row.appendChild(el('b', '', f.name === 'BPM' ? 'BPM' : cap(f.name)));
          if (f.same || !f.now) {
            row.appendChild(document.createTextNode(String(f.v)));
            row.appendChild(el('small', '', f.same ? 'same as the song' : 'added to the song'));
          } else {
            var cb = el('input'); cb.type = 'checkbox'; cb.className = 'cp-use-fact'; cb.checked = false;
            cb.onchange = function () { f.use = cb.checked; };
            row.insertBefore(cb, row.firstChild);
            row.appendChild(document.createTextNode('Use ' + f.v));
            row.appendChild(el('small', '', 'the song has ' + f.now));
          }
          box.appendChild(row);
        });
        if (m.capo) { var cr = el('div', 'cp-fact'); cr.appendChild(el('b', '', 'Capo')); cr.appendChild(document.createTextNode(String(m.capo))); cr.appendChild(el('small', '', 'for reference, not saved')); box.appendChild(cr); }
        out.appendChild(box);
      }
      out.appendChild(el('div', 'onb-label', 'PREVIEW'));
      var prev = el('div', 'lyr-prev');
      res.parts.forEach(function (p) {
        var b = el('div', 'lyr-part' + (p.inst ? ' inst' : ''));
        b.appendChild(el('div', 'onb-label', p.label + (p.times > 1 ? ' ×' + p.times : '')));
        partBody(b, p);
        prev.appendChild(b);
      });
      out.appendChild(prev);
      var sm = L.summary(res.parts), bits = [sm.parts + ' part' + (sm.parts === 1 ? '' : 's'), sm.lines + ' line' + (sm.lines === 1 ? '' : 's')];
      if (res.stats.notes) bits.push(res.stats.notes + ' note' + (res.stats.notes === 1 ? '' : 's'));
      if (res.stats.chords) bits.push('chords kept for later, not shown yet');
      if (res.stats.skipped) bits.push(res.stats.skipped + ' tab or grid section' + (res.stats.skipped === 1 ? '' : 's') + ' left out');
      out.appendChild(el('div', 'cp-sum', bits.join(' · ')));
      var lt = F.leftText(res.left);
      if (lt.length) { var lb = el('div', 'cp-left'); lb.appendChild(el('b', '', 'Not brought in')); lt.forEach(function (t) { lb.appendChild(el('div', '', t)); }); out.appendChild(lb); }
    }
    function warn(t) { out.appendChild(el('div', 'cp-warn', t)); }
    function norm(x) { return String(x || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
    function cap(x) { return x.charAt(0).toUpperCase() + x.slice(1); }
    ta.addEventListener('input', function () { turn++; src.textContent = ''; if (!ta.value.trim()) from = {}; draw(); });
    fileBtn.onclick = function () { input.click(); };
    input.onchange = function () {
      var f = input.files && input.files[0]; if (!f) return;
      var mine = ++turn;
      src.textContent = 'Reading ' + f.name + '\u2026';
      I.readFile(f).catch(function () { return { bad: 'The file couldn\u2019t be read.' }; }).then(function (r) {
        if (mine !== turn || !ov.isConnected) return;
        var items = (r.items || []).filter(function (x) { return x.parts && x.parts.length; });
        // A file with several songs in it: this song's, when one of them carries its name.
        var it = items.find(function (x) { return norm(x.title) === norm(song.title); }) || items[0];
        src.textContent = f.name + (items.length > 1 ? norm(it.title) === norm(song.title) ? ' · ' + it.title + ', one of ' + items.length + ' songs in it' : ' · the first of ' + items.length + ' songs in it' : '');
        from = it ? { title: it.title, artist: it.artist, chordPro: it.chordPro } : {};
        ta.value = it ? String(it.text || L.toText(it.parts)).trim() : '';
        draw();
        if (!it) warn(r.bad || 'No words found in it.');
      });
      try { input.value = ''; } catch (e) {}
    };
    if (text) { ta.value = text; draw(); }
    function close() { ov.remove(); }
    ov.querySelector('.cp-x').onclick = close; cancel.onclick = close;
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    use.onclick = function () {
      if (!res || !res.parts.length) return;
      var parts = res.parts;
      use.disabled = true;
      get(song.id, true).catch(function () { return cached(song.id) || null; }).then(function (doc) {
        var ask = doc ? [Object.assign({ title: song.title }, existingSummary(doc))] : [];
        return askReplace(ask).then(function (ok) {
          if (!ok) { use.disabled = false; return; }
          var keep = doc && L.timingFor(doc) && sameLines(doc.parts, parts) ? doc.timing : null;
          var fx = applyFacts(song, facts);
          return fx.done.then(function () {
            return save(song.id, parts, keep, doc ? { countBars: doc.countBars, countBy: doc.countBy, countSec: doc.countSec, settleBars: doc.settleBars } : null);
          }).then(function () {
            close();
            var ed = document.getElementById('oot-lyred'); if (ed) ed.remove();
            var sm = L.summary(parts);
            toast('Imported ' + song.title + ': ' + sm.parts + ' parts · ' + sm.lines + ' lines' + (fx.changed.length ? ' · ' + fx.changed.join(', ') + ' added' : ''), 'success');
            refreshCards(song.id);
            try { var si = document.getElementById('song-info-modal'); if (fx.changed.length && si && si.classList.contains('on') && String(root.editingSongId) === String(song.id) && root.showSongInfo) root.showSongInfo(song.id); } catch (e) {}
          });
        });
      }).catch(function (err) {
        use.disabled = false;
        toast(/permission/i.test(String(err && (err.code || err.message))) ? 'Only band members who edit songs can change lyrics.' : 'Lyrics not saved. Check the connection and try again.', 'error');
      });
    };
    return ov;
  }

  /** Songs ⋮ → Import or paste songs, with ChordPro files: after the songs are added or updated, their lyrics (and
   *  time signatures) are saved. jobs: [{ song, parts, ts }]. Songs that already have lyrics ask first, all at once. */
  function importMany(jobs) {
    jobs = (jobs || []).filter(function (j) { return j && j.song && j.parts && j.parts.length; });
    if (!jobs.length || !canEdit()) return Promise.resolve(0);
    return Promise.all(jobs.map(function (j) { return get(j.song.id, true).catch(function () { return null; }); })).then(function (docs) {
      var had = [];
      docs.forEach(function (d, i) { if (d) had.push(Object.assign({ title: jobs[i].song.title, i: i }, existingSummary(d))); });
      return askReplace(had).then(function (ok) {
        var go = jobs.filter(function (j, i) { return ok || !docs[i]; });
        return Promise.all(go.map(function (j) {
          var d = docs[jobs.indexOf(j)];
          if (j.ts) applyFacts(j.song, [{ k: 'ts', name: 'time', v: j.ts, use: true }]);
          return save(j.song.id, j.parts, null, d ? { countBars: d.countBars, countBy: d.countBy, countSec: d.countSec, settleBars: d.settleBars } : null).then(function () { return 1; }, function () { return 0; });
        })).then(function (r) {
          var n = r.reduce(function (a, b) { return a + b; }, 0), kept = jobs.length - go.length, failed = go.length - n;
          if (n || kept || failed) toast('Lyrics saved for ' + n + ' song' + (n === 1 ? '' : 's') + (kept ? ' · kept the lyrics of ' + kept : '') + (failed ? ' · ' + failed + ' not saved' : ''), failed ? 'error' : 'success');
          return n;
        });
      });
    });
  }

  /** One song in Stage mode, from what's in the editor (nothing saved). */
  function previewStage(song, doc) {
    if (!root.OOT_STAGE_MODE) return;
    var det = (root.songDetails || {})[String(song.id)] || {};
    root.OOT_STAGE_MODE.open({ key: 'lyrpreview_' + song.id, band: '', gig: song.title, revLabel: 'Preview',
      songs: [{ t: song.title, libId: song.id }], isDivider: function () { return false; },
      lookup: function () { return { artist: song.artist || '', key: det.key || song.key || '', bpm: det.bpm || song.bpm || '', dur: det.dur || song.dur || '', ts: det.ts || '', lyrics: doc }; } });   // ts: the cue and count follow the song's time
  }

  // ── Set lyrics to scroll (the timing) ─────────────────────────────────────────────────────────────────────────────────────────
  function ytApi() {
    if (root.YT && root.YT.Player) return Promise.resolve(root.YT);
    return new Promise(function (res, rej) {
      var prevReady = root.onYouTubeIframeAPIReady;
      root.onYouTubeIframeAPIReady = function () { try { if (prevReady) prevReady(); } catch (e) {} res(root.YT); };
      if (!document.getElementById('oot-yt-api')) {
        var s = document.createElement('script'); s.id = 'oot-yt-api'; s.src = 'https://www.youtube.com/iframe_api'; s.async = true;
        s.onerror = function () { rej(new Error('yt-api')); };
        document.head.appendChild(s);
      }
      setTimeout(function () { if (!(root.YT && root.YT.Player)) rej(new Error('yt-timeout')); }, 12000);
    });
  }
  function ytIdFor(song) {
    var det = (root.songDetails || {})[String(song.id)] || {};
    var links = [det.yt, song.yt, det.practice, song.practice];
    for (var i = 0; i < links.length; i++) { var id = ''; try { id = root._ootYtIdOf ? root._ootYtIdOf(links[i]) : ''; } catch (e) {} if (id) return id; }
    return '';
  }
  function timingCss() {
    if (document.getElementById('oot-lyrtime-css')) return;
    var s = document.createElement('style'); s.id = 'oot-lyrtime-css';
    // Always dark, like Stage mode (it's used with the song playing, often at rehearsal).
    s.textContent = [
      '#oot-lyrtime{position:fixed;inset:0;z-index:100000;background:#000;color:#fff;display:flex;flex-direction:column;font-family:"Exo 2",system-ui,sans-serif;padding:env(safe-area-inset-top,0) env(safe-area-inset-right,0) env(safe-area-inset-bottom,0) env(safe-area-inset-left,0)}',
      '#oot-lyrtime button{font-family:inherit;cursor:pointer;background:#0b1424!important;color:#e8f0ff!important;-webkit-text-fill-color:#e8f0ff!important;border:1px solid #2b3f66!important;border-radius:12px!important;box-shadow:none!important}',
      ':root:not(#_1):not(#_2):not(#_3):not(#_4):not(#_5):not(#_6):not(#_7):not(#_8):not(#_9) #oot-lyrtime button.lt-x{background:rgba(255,255,255,.14)!important;border:none!important;color:#fff!important}',
      // TAP-SCREEN (request 498, design A): the lyrics get all the room; the setup folds away once the song plays.
      '#oot-lyrtime .lt-colL,#oot-lyrtime .lt-colR{display:contents}',
      '#oot-lyrtime .lt-top{display:flex;align-items:center;gap:10px;padding:4px 8px;border-bottom:1px solid #1d2a44;flex:none}',
      '#oot-lyrtime .lt-top button{min-height:46px;padding:0 14px;font-size:15px;font-weight:700;white-space:nowrap}',
      '#oot-lyrtime .lt-title{flex:1;min-width:0;font-size:15px;line-height:1.25;color:#c9d8f5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '#oot-lyrtime .lt-title b{color:#ffd84a;display:block}',
      '#oot-lyrtime [hidden]{display:none!important}',
      '#oot-lyrtime button:disabled{opacity:.45}',
      '#oot-lyrtime .lt-src{order:3;flex:none;display:flex;flex-direction:column;align-items:center;gap:0;padding:0 max(4vw,12px)}',
      '#oot-lyrtime .lt-src-say{font-size:15px;line-height:1.35;text-align:center;color:#c9d6f5;padding-top:6px}',
      '#oot-lyrtime .lt-src button{min-height:44px;font-size:15px;background:none!important;border:0!important;padding:0 14px;color:#9db8ff!important;-webkit-text-fill-color:#9db8ff!important;text-decoration:underline;text-underline-offset:3px}',
      '#oot-lyrtime .lt-player{order:2;flex:none;margin:8px max(4vw,12px) 0;height:200px;background:#0b1424;border-radius:10px;overflow:hidden;display:flex;align-items:center;justify-content:center;color:#9fb3d9;font-size:15px;text-align:center}',
      '#oot-lyrtime .lt-player iframe,#oot-lyrtime .lt-player > div{width:100%;height:100%}',
      '#oot-lyrtime.live .lt-player{height:72px}',
      '#oot-lyrtime .lt-sum{order:3;flex:none;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:6px max(4vw,12px) 0;font-size:15px;color:#c9d8f5}',
      '#oot-lyrtime .lt-sum button{min-height:44px;padding:0 14px;font-size:15px}',
      '#oot-lyrtime .lt-clock{font:700 clamp(28px,8vw,56px) "Russo One",sans-serif;color:#8fb4ff}',
      '#oot-lyrtime .lt-set{order:5;flex:1;min-height:0;overflow-y:auto;align-content:flex-start;display:flex;align-items:center;justify-content:space-between;gap:8px 16px;padding:8px max(4vw,12px) 0;font-size:clamp(15px,3.6vw,20px);color:#c9d8f5;flex-wrap:wrap}',
      '#oot-lyrtime .lt-grp{display:flex;align-items:center;gap:6px;white-space:nowrap}',
      '#oot-lyrtime .lt-set input{width:3.6em;min-height:48px;font-size:18px;text-align:center;background:#0b1424;color:#fff;border:1px solid #2b3f66;border-radius:10px}',
      '#oot-lyrtime .lt-set button{min-width:56px;min-height:56px;font-size:22px}',
      '#oot-lyrtime .lt-grp[hidden],#oot-lyrtime .lt-set button[hidden]{display:none}',
      '#oot-lyrtime .lt-ask{order:5;margin:10px max(4vw,12px) 0;padding:12px;border:1px solid #ffd84a;border-radius:12px;background:#1a1606;color:#f3ead0}',
      '#oot-lyrtime .lt-ask-h{display:block;font-size:17px;color:#ffd84a}',
      '#oot-lyrtime .lt-ask-say,#oot-lyrtime .lt-ask-note{font-size:14px;margin-top:4px;color:#e8dcb8}',
      '#oot-lyrtime .lt-ask-row{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}',
      '#oot-lyrtime .lt-ask-row input{width:5em;min-height:56px;font-size:18px;text-align:center;background:#0b1424;color:#fff;border:1px solid #2b3f66;border-radius:10px}',
      '#oot-lyrtime .lt-ask-row button{min-height:56px;padding:0 14px;font-size:16px}',
      '#oot-lyrtime .lt-ask-use{border-color:#ffd84a!important;color:#ffd84a!important;-webkit-text-fill-color:#ffd84a!important}',
      '#oot-lyrtime .lt-ts{font-weight:700;color:#fff;padding:0 6px}',
      '#oot-lyrtime .lt-countby{min-height:56px;padding:0 12px;font-size:16px}',
      '#oot-lyrtime .lt-settle{min-width:4.2em;text-align:center;font-weight:700;color:#fff}',
      '#oot-lyrtime .lt-cin{min-width:4.2em;text-align:center;font-weight:700;color:#fff}',
      '#oot-lyrtime .lt-row .lt-t small{display:block;font-size:.8em;opacity:.85}',
      '#oot-lyrtime .lt-row.start .lt-l{color:#8fb4ff;font-weight:700}',
      '#oot-lyrtime .lt-help{order:4;flex:none;padding:8px max(4vw,12px) 4px;font-size:clamp(15px,3.9vw,20px);color:#e4ecfb;line-height:1.35;text-align:center;min-height:2.1em}',
      '#oot-lyrtime .lt-already{order:4;flex:none;padding:8px max(4vw,12px) 0;font-size:18px;font-weight:700;color:#7fe3bd;text-align:center}',
      '#oot-lyrtime .lt-list{order:5;flex:1;min-height:0;overflow-y:auto;position:relative;margin:2px 0 0;padding:0 max(4vw,12px)}',
      '#oot-lyrtime .lt-row{display:flex;gap:10px;align-items:baseline;padding:8px 6px;border-bottom:1px solid #121c30;cursor:pointer}',
      '#oot-lyrtime .lt-row .lt-t{flex:0 0 5.2em;font-variant-numeric:tabular-nums;color:#7f93b8;font-size:clamp(13px,3.4vw,18px)}',
      '#oot-lyrtime .lt-row .lt-l{flex:1;min-width:0;font-size:clamp(17px,4.6vw,30px);line-height:1.25;color:#c9d8f5;overflow-wrap:anywhere}',
      '#oot-lyrtime .lt-row.inst .lt-l{font-style:italic;color:#9fb3d9}',
      '#oot-lyrtime .lt-row.done .lt-t{color:#9db0d0}',
      // Gold is always the line being sung (as in Practice); the white box is the one to tap next.
      '#oot-lyrtime .lt-row.lit{box-shadow:inset 6px 0 0 #ffd84a;background:rgba(255,216,74,.10);padding-left:16px}',
      '#oot-lyrtime .lt-row.lit .lt-l{color:#ffd84a;font-weight:700}',
      '#oot-lyrtime .lt-row.next{border:2px solid #fff;border-radius:12px;padding:10px 12px;margin:6px 0}',
      '#oot-lyrtime .lt-row.next .lt-l{color:#fff;font-weight:700}',
      '#oot-lyrtime .lt-row.next .lt-l::after{content:"Tap when this starts";display:block;font-size:14px;font-weight:600;font-style:normal;color:#c9d8f5;margin-top:2px}',
      '#oot-lyrtime.tapping .lt-row .lt-t,#oot-lyrtime.before .lt-row .lt-t{display:none}',
      '#oot-lyrtime.tapping .lt-row:not(.next){padding-top:6px;padding-bottom:6px}',
      '#oot-lyrtime.tapping .lt-part{padding-top:7px}',
      '#oot-lyrtime.tapping .lt-row.done:not(.lit) .lt-l{color:#8494b4}',
      '#oot-lyrtime.before .lt-row.start,#oot-lyrtime.tapping .lt-row.start{display:none}',
      '#oot-lyrtime .lt-row.sel{outline:1px solid #4a9eff;outline-offset:-1px}',
      '#oot-lyrtime .lt-part{font-family:"Russo One",sans-serif;font-size:12px;letter-spacing:1.5px;color:#8fb4ff;padding:10px 6px 2px;text-transform:uppercase}',
      '#oot-lyrtime .lt-nav{order:7;flex:none;display:flex;gap:8px;padding:8px max(4vw,12px) 0}',
      '#oot-lyrtime .lt-nav button{flex:1;min-height:56px;font-size:clamp(14px,3.9vw,17px);font-weight:700;padding:0 2px;white-space:nowrap}',
      '#oot-lyrtime .lt-big,#oot-lyrtime .lt-foot{order:8;flex:none;display:flex;gap:8px;padding:8px max(4vw,12px) 12px}',
      '#oot-lyrtime .lt-big button{flex:1;min-height:88px;font-size:clamp(22px,6vw,32px);font-weight:700;background:#13254a!important;border-color:#ffd84a!important;color:#ffd84a!important;-webkit-text-fill-color:#ffd84a!important}',
      '#oot-lyrtime .lt-foot button{flex:1;min-height:72px;font-size:18px;font-weight:700}',
      '#oot-lyrtime .lt-fix{order:8;flex:none;padding:8px max(4vw,12px) 12px;border-top:1px solid #1d2a44}',
      '#oot-lyrtime .lt-fix-say{font-size:16px;color:#e4ecfb;text-align:center;overflow-wrap:anywhere}',
      '#oot-lyrtime .lt-tools{display:flex;gap:8px;margin-top:8px}',
      '#oot-lyrtime .lt-tools button{flex:1;min-height:56px;padding:0 8px;font-size:16px;font-weight:700}',
      '@media (orientation:landscape) and (min-width:640px){',
      '#oot-lyrtime{display:grid;grid-template-columns:minmax(324px,40%) minmax(0,1fr);grid-template-rows:auto minmax(0,1fr)}',
      '#oot-lyrtime .lt-top{grid-column:1/3}',
      '#oot-lyrtime .lt-colL,#oot-lyrtime .lt-colR{display:flex;flex-direction:column;min-height:0;min-width:0;overflow-y:auto}',
      '#oot-lyrtime .lt-big button{min-height:72px;font-size:24px}',
      '#oot-lyrtime .lt-row .lt-l{font-size:clamp(18px,5vmin,30px)}',
      '#oot-lyrtime .lt-help{font-size:16px}',
      '#oot-lyrtime .lt-nav button{font-size:15px}',
      '}',
      '@media (orientation:landscape) and (min-height:600px){#oot-lyrtime:not(.live) .lt-player{height:min(36vh,22vw);min-height:200px}}',
      '#oot-lyrtime .lt-save{background:#ffd84a!important;color:#0b1a36!important;-webkit-text-fill-color:#0b1a36!important;border-color:#ffd84a!important}',
      '#oot-lyrtime .lt-src button,#oot-lyrtime .lt-top button{flex-shrink:0}'
    ].join('\n');
    document.head.appendChild(s);
  }

  /** A clock for the timing: the YouTube player's time, or for live tapping, seconds since Start. */
  function liveClock() {
    var at = null, base = 0, rate = 1;
    return {
      kind: 'live',
      now: function () { return at == null ? base : base + (Date.now() - at) / 1000 * rate; },
      playing: function () { return at != null; },
      play: function () { if (at == null) at = Date.now(); },
      pause: function () { if (at != null) { base = this.now(); at = null; } },
      seek: function (s) { base = Math.max(0, s); if (at != null) at = Date.now(); }
    };
  }
  function ytClock(player) {
    return {
      kind: 'yt',
      now: function () { try { return Number(player.getCurrentTime()) || 0; } catch (e) { return 0; } },
      playing: function () { try { return player.getPlayerState() === 1; } catch (e) { return false; } },
      loading: function () { try { return player.getPlayerState() === 3; } catch (e) { return false; } },
      play: function () { try { player.playVideo(); } catch (e) {} },
      pause: function () { try { player.pauseVideo(); } catch (e) {} },
      seek: function (s) { try { player.seekTo(Math.max(0, s), true); } catch (e) {} },
      destroy: function () { try { player.destroy(); } catch (e) {} }
    };
  }

  function openTiming(song) {
    timingCss();
    var old = document.getElementById('oot-lyrtime'); if (old) old.remove();
    return get(song.id).then(function (doc) {
      if (!doc) { toast('Add the lyrics first'); return null; }
      var ls = L.lines(doc.parts), n = ls.length;
      var det = (root.songDetails || {})[String(song.id)] || {};
      var songBpm = Number(det.bpm || song.bpm) || 0;
      var saved = L.timingFor(doc), yt = ytIdFor(song);
      // Clock times (the recording's, or seconds since the first tap when live): the song's first downbeat, each line.
      var startAbs = saved && typeof saved.start === 'number' ? saved.start : null;
      var abs = saved && startAbs != null ? saved.t.map(function (x) { return startAbs + x; }) : new Array(n).fill(null);
      if (startAbs == null) abs = new Array(n).fill(null);
      var st = { src: saved ? saved.src : (yt ? 'yt' : 'live'), next: startAbs != null && saved ? n : -1, sel: null, checking: false, clock: null, timer: null, changed: false, setCh: false, setOpen: false, asking: false, note: '', guard: 0, last: 0,
        bpm: Number(saved && saved.bpm) || songBpm, countBars: Number(doc.countBars) === 2 ? 2 : 1, countBy: doc.countBy === 'each' ? 'each' : 'pulse',
        countSec: doc.countSec != null ? Number(doc.countSec) : 3,
        settleBars: doc.settleBars != null ? Number(doc.settleBars) : null };   // get-ready bars for this song (null: each device's own setting)
      var CLK = root.OOT_STAGE_CLICK, ts = det.ts || '4/4';
      function mtr() { return CLK ? CLK.meter(ts, st.countBy) : { ts: ts, compound: false, pulses: 4, note: '♩' }; }
      if (st.src === 'yt' && !yt) st.src = 'live';

      var ov = el('div'); ov.id = 'oot-lyrtime'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Set lyrics to scroll');
      var top = el('div', 'lt-top');
      var x = btn('lt-x lt-close', '✕ Cancel', 'Cancel Set lyrics to scroll');
      var tt = el('div', 'lt-title'); tt.appendChild(el('b', '', 'Set lyrics to scroll')); tt.appendChild(document.createTextNode(song.title));
      top.appendChild(x); top.appendChild(tt); ov.appendChild(top);
      // Two groups: one column on a phone, side by side in landscape.
      var colL = el('div', 'lt-colL'), colR = el('div', 'lt-colR'); ov.appendChild(colL); ov.appendChild(colR);
      var srcRow = el('div', 'lt-src');
      // The recording nearly always: tapping along with the band in the room is a small link, not half the top of the screen.
      var srcSay = el('span', 'lt-src-say'), srcYt = btn('lt-src-yt', 'Use the recording'), srcLive = btn('lt-src-live', 'Tap along live instead');
      srcRow.appendChild(srcSay); srcRow.appendChild(srcYt); srcRow.appendChild(srcLive); colL.appendChild(srcRow);
      var player = el('div', 'lt-player'); colL.appendChild(player);
      var sum = el('div', 'lt-sum'), sumSay = el('span', 'lt-sum-say'), sumB = btn('lt-sum-change', 'Change'); sum.appendChild(sumSay); sum.appendChild(sumB); colL.appendChild(sum);
      // The song's BPM (the map is kept in beats, so the lyrics follow the click) and its count-in.
      var setRow = el('div', 'lt-set');
      var bpmL = el('label', 'lt-bpm-l'), bpmWord = el('span', 'lt-bpm-w', 'BPM ');
      bpmL.appendChild(bpmWord);
      var bpmIn = el('input', 'lt-bpm'); bpmIn.type = 'number'; bpmIn.min = '30'; bpmIn.max = '300'; bpmIn.inputMode = 'numeric'; bpmIn.value = st.bpm ? String(st.bpm) : ''; bpmIn.setAttribute('aria-label', 'Song BPM');
      bpmL.appendChild(bpmIn);
      var tsShow = el('span', 'lt-ts', ts); tsShow.title = 'The time signature is set in Song details';
      var cMinus = btn('lt-cin-minus', '−', 'Shorter count-in'), cVal = el('span', 'lt-cin'), cPlus = btn('lt-cin-plus', '+', 'Longer count-in');
      var g1 = el('div', 'lt-grp'), g2 = el('div', 'lt-grp');   // each group stays whole; on a narrow phone the count-in takes the next line
      g1.appendChild(tsShow);
      g1.appendChild(bpmL);
      g2.appendChild(el('span', 'lt-cin-l', 'Count in')); g2.appendChild(cMinus); g2.appendChild(cVal); g2.appendChild(cPlus);
      // Get ready before the count-in, in beats for this song (otherwise each player's device setting).
      var g3 = el('div', 'lt-grp lt-settle-g');
      var sMinus = btn('lt-settle-minus', '−', 'Less time to get ready'), sVal = el('span', 'lt-settle'), sPlus = btn('lt-settle-plus', '+', 'More time to get ready'), sReset = btn('lt-settle-reset', '↺', 'Use each device\'s own setting');
      g3.appendChild(el('span', 'lt-cin-l', 'Get ready')); g3.appendChild(sMinus); g3.appendChild(sVal); g3.appendChild(sPlus); g3.appendChild(sReset);
      // 6/8, 9/8, 12/8: count the big pulse (most bands) or every eighth.
      var g4 = el('div', 'lt-grp'), cBy = btn('lt-countby', '');
      g4.appendChild(el('span', 'lt-cin-l', 'Count')); g4.appendChild(cBy);
      setRow.appendChild(g1); setRow.appendChild(g2); setRow.appendChild(g4); setRow.appendChild(g3);
      colR.appendChild(setRow);
      // No BPM yet: ask for it first (type it, or Tap tempo along with the song). Skip keeps the timing in seconds.
      var ask = null;
      if (!st.bpm && !saved) {   // a song already set to scroll isn't asked again: Change has it
        ask = el('div', 'lt-ask'); ask.setAttribute('role', 'group'); ask.setAttribute('aria-label', 'The song\'s tempo');
        ask.appendChild(el('b', 'lt-ask-h', 'First, the song\'s tempo'));
        ask.appendChild(el('div', 'lt-ask-say', 'The click and the count-in run on the BPM. Type it, or tap along with the song.'));
        var arow = el('div', 'lt-ask-row');
        var aIn = el('input', 'lt-ask-bpm'); aIn.type = 'number'; aIn.min = '30'; aIn.max = '300'; aIn.inputMode = 'numeric'; aIn.placeholder = 'BPM'; aIn.setAttribute('aria-label', 'Song BPM');
        var aTap = btn('lt-ask-tap', 'Tap tempo', 'Tap tempo: tap on the beat');
        if (root.OOT_STAGE_TEMPO) root.OOT_STAGE_TEMPO.tapper(aTap, function (b) { aIn.value = String(b); });
        var aUse = btn('lt-ask-use', 'Use this tempo'), aSkip = btn('lt-ask-skip', 'Skip');
        arow.appendChild(aIn); arow.appendChild(aTap); arow.appendChild(aUse); arow.appendChild(aSkip);
        ask.appendChild(arow);
        ask.appendChild(el('div', 'lt-ask-note', 'Skip: the lyrics still scroll, with no click or count-in.'));
        colR.appendChild(ask);
        aUse.onclick = function () {
          var v = Math.round(Number(aIn.value)) || 0;
          if (v < 30 || v > 300) { aIn.focus(); return; }
          st.bpm = v; bpmIn.value = String(v); st.setCh = true; ask.remove(); ask = null; draw();
        };
        aSkip.onclick = function () { ask.remove(); ask = null; draw(); };
      }
      var okB = el('div', 'lt-already', '✓ Already set to scroll'); okB.hidden = true; colL.appendChild(okB);
      var help = el('div', 'lt-help'); help.setAttribute('aria-live', 'polite'); colL.appendChild(help);
      var list = el('div', 'lt-list'); colR.appendChild(list);
      var nav = el('div', 'lt-nav');
      var back = btn('lt-back', '‹ Back one'), play = btn('lt-play', '❚❚ Pause'), over = btn('lt-over', '↺ Start over');
      nav.appendChild(back); nav.appendChild(play); nav.appendChild(over); colL.appendChild(nav);
      var bigRow = el('div', 'lt-big'), next = btn('lt-next', ''); bigRow.appendChild(next); colR.appendChild(bigRow);
      var foot = el('div', 'lt-foot');
      var check = btn('lt-check', '▶ Check it'), saveB = btn('lt-save', 'Save');
      foot.appendChild(check); foot.appendChild(saveB); colR.appendChild(foot);
      var fix = el('div', 'lt-fix'); colR.appendChild(fix);
      document.body.appendChild(ov);

      /** What the screen is for right now: one job at a time. */
      function phase() {
        if (st.sel != null) return 'fix';
        if (st.checking) return 'check';
        if (startAbs != null && st.next >= n) return 'done';
        return startAbs == null && !(running() && st.src === 'yt') ? 'before' : 'tap';
      }
      function running() { var c = st.clock; return !!c && (c.playing() || !!(c.loading && c.loading())); }
      function setMsg(t) { st.note = t || ''; }
      function stopCheck() { st.checking = false; }
      /** Play, and say where to tap when the phone won't let the app start the video itself. */
      function playNow() {
        var c = st.clock; if (!c) return;
        c.play();
        if (c.kind === 'yt') setTimeout(function () { if (document.body.contains(ov) && st.clock === c && !running() && !st.asking && !st.held) { setMsg('Tap play on the video.'); draw(); } }, 2500);
        st.held = false;
      }
      function hold() { if (st.clock) { st.held = true; st.clock.pause(); } }
      function tick() {
        var c = st.clock; if (!c) return;
        var on = running();
        if (on !== st.wasOn) { st.wasOn = on; if (on && /^Tap play/.test(st.note)) setMsg(''); draw(); }
        if (c.kind === 'live') { var ck = player.querySelector('.lt-clock'); if (ck) ck.textContent = L.fmtTime(c.now()); }
        if (st.checking) paintLit(c.now());
      }
      function paintLit(t) {
        var lit = startAbs != null && t >= startAbs ? 'start' : '';
        for (var i = 0; i < n; i++) if (abs[i] != null && abs[i] <= t + 1e-6) lit = String(i);
        list.querySelectorAll('.lt-row').forEach(function (r) { r.classList.toggle('lit', r.getAttribute('data-i') === lit); });
        var row = list.querySelector('.lt-row.lit');
        if (row && row.getAttribute('data-shown') !== '1') { list.querySelectorAll('[data-shown]').forEach(function (r) { r.removeAttribute('data-shown'); }); row.setAttribute('data-shown', '1'); place(row); }
      }
      /** The line sits a third of the way down, at once: the thumb never chases it. */
      function place(row) { list.scrollTop = Math.max(0, row.offsetTop - list.clientHeight / 3); }
      function rel(i) { return abs[i] == null || startAbs == null ? null : abs[i] - startAbs; }
      /** The time on the recording's own clock, the one the video shows, and (with a BPM) the beats from the song's start under it. */
      function timeCell(i) {
        var c = el('span', 'lt-t'), r = rel(i);
        if (r == null) { c.textContent = '—'; return c; }
        c.textContent = L.fmtTime(abs[i]);
        if (st.bpm > 0) c.appendChild(el('small', '', '+' + (Math.round(r * st.bpm / 60 * 10) / 10) + ' beats'));
        return c;
      }
      function row(i, text) {
        var key = i < 0 ? 'start' : String(i), ph = phase(), tapping = ph === 'tap' || ph === 'before';
        var done = i < 0 ? startAbs != null : abs[i] != null;
        var isNext = i >= 0 && tapping && i === Math.max(0, st.next), now = i >= 0 && ph === 'tap' && startAbs != null && i === st.next - 1;
        var r = el('div', 'lt-row' + (i >= 0 && ls[i].inst ? ' inst' : '') + (i < 0 ? ' start' : '') + (done ? ' done' : '') + (isNext && st.next >= 0 ? ' next' : '') + (now ? ' lit' : '') + (st.sel === i ? ' sel' : ''));
        r.setAttribute('data-i', key);
        r.appendChild(i < 0 ? el('span', 'lt-t', startAbs != null ? L.fmtTime(startAbs) : '—') : timeCell(i));
        r.appendChild(el('span', 'lt-l', text));
        r.onclick = function () {
          if (st.sel == null && !st.checking && phase() === 'tap' && running()) {   // the song is playing: the white line is a button
            if (i === st.next) return tap();
            setMsg(st.next < 0 ? 'Tap Song starts first, on beat 1.' : 'Tap the white line. To fix another, pause first.'); draw(); return;
          }
          if (!done) return;   // nothing to fix yet
          hold(); stopCheck(); setMsg(''); st.sel = i; draw();
        };
        list.appendChild(r);
      }
      /** Fixing one line, at the bottom, so the lyrics don't jump. */
      function drawFix() {
        fix.textContent = '';
        var i = st.sel; if (i == null) return;
        fix.appendChild(el('div', 'lt-fix-say', i < 0 ? 'Song starts at ' + L.fmtTime(startAbs) : '“' + ls[i].text.slice(0, 40) + '” starts at ' + L.fmtTime(abs[i])));
        var a = el('div', 'lt-tools'), b = el('div', 'lt-tools');
        var minus = btn('lt-nudge-minus', '0.25 s earlier'), plus = btn('lt-nudge-plus', '0.25 s later');
        minus.onclick = function () { nudge(i, -0.25); }; plus.onclick = function () { nudge(i, 0.25); };
        a.appendChild(minus); a.appendChild(plus); fix.appendChild(a);
        if (i >= 0) { var re = btn('lt-retap', 'Tap again from here'); re.onclick = function () { askRetap(i); }; b.appendChild(re); }   // the start: Start over does that
        var ok = btn('lt-fix-done', 'Done'); ok.onclick = function () { st.sel = null; draw(); }; b.appendChild(ok);
        fix.appendChild(b);
      }
      function draw() {
        srcLive.hidden = st.src !== 'yt'; srcYt.hidden = st.src === 'yt' || !yt;
        srcSay.textContent = st.src === 'yt' ? '' : 'Tap while the band plays. Live timing works in Stage mode, not in Practice.' + (yt ? '' : ' To use a recording, add its YouTube link in Song details.');
        srcSay.hidden = st.src === 'yt';
        var m = mtr();
        bpmWord.textContent = 'BPM ' + m.note + ' ';
        // STAGE-GIG-FIXES: the count-in is each player's Stage setting (3 bars unless changed); 2 here is this song's floor.
        cVal.textContent = st.bpm > 0 ? (st.countBars === 2 ? '2+ bars' : 'Device') : st.countSec + ' s';
        cMinus.disabled = st.bpm > 0 ? st.countBars === 1 : st.countSec <= 0; cPlus.disabled = st.bpm > 0 ? st.countBars === 2 : st.countSec >= 15;
        g4.hidden = !(st.bpm > 0 && m.compound);
        var nums = []; for (var q = 1; q <= m.pulses; q++) nums.push(q);
        cBy.textContent = (st.countBy === 'each' ? 'Every ♪ (' : 'Big pulse (') + nums.join(' ') + ')';
        g3.hidden = !(st.bpm > 0);
        sVal.textContent = st.settleBars == null ? 'Device' : st.settleBars === 0 ? 'None' : st.settleBars + ' bar' + (st.settleBars === 1 ? '' : 's');
        sReset.hidden = st.settleBars == null;
        var ph = phase(), on = running(), fresh = !!saved && !st.changed && !st.setCh;   // opened, nothing touched: what's saved is what's here
        okB.hidden = !(fresh && ph === 'done') || !!ask; x.textContent = fresh ? '✕ Close' : '✕ Cancel'; x.setAttribute('aria-label', (fresh ? 'Close' : 'Cancel') + ' Set lyrics to scroll');
        ov.classList.toggle('before', ph === 'before'); ov.classList.toggle('tapping', ph === 'tap'); ov.classList.toggle('live', st.src === 'live');
        help.textContent = st.note || (ask ? '' : ph === 'fix' ? 'Move this line, or tap again from here.'
          : ph === 'check' ? 'Watch the gold line. Wrong time? Tap that line.'
          : ph === 'done' && fresh ? 'Check it, tap a line to fix it, or start over.'
          : ph === 'done' ? 'Every line has a time. Check it, then save.'
          : ph === 'before' ? (st.src === 'yt' ? 'Play the song. Then tap Song starts on beat 1.' : 'Tap Song starts when the band hits beat 1.')
          : !on ? 'Paused. Tap a line to fix it.'
          : st.next < 0 ? 'Tap Song starts on beat 1.'
          : st.next === 0 ? 'Tap as the first line starts.' : 'Tap as the next line starts.');
        next.textContent = ph === 'before' ? (st.src === 'yt' ? '▶ Play the song' : '♩ Song starts') : !on ? '▶ Play' : st.next < 0 ? '♩ Song starts' : st.next === 0 ? 'First line ›' : 'Next line ›';
        var setup = (ph === 'before' || ph === 'done') && !ask;
        srcRow.hidden = ph !== 'before'; sum.hidden = !setup; if (!setup) st.setOpen = false;
        sumSay.textContent = (st.bpm > 0 ? st.bpm + ' BPM' : 'No BPM') + ' · ' + ts;
        sumB.textContent = st.setOpen ? 'Done' : 'Change'; sumB.setAttribute('aria-label', st.setOpen ? 'Done with BPM and count-in' : 'Change BPM and count-in');
        setRow.hidden = !st.setOpen; list.hidden = st.setOpen || !!ask;
        nav.hidden = !(ph === 'tap' || ph === 'done'); bigRow.hidden = !(ph === 'tap' || ph === 'before') || !!ask || st.setOpen;
        foot.hidden = !(ph === 'done' || ph === 'check') || st.setOpen; saveB.hidden = ph === 'check' || fresh; check.textContent = ph === 'check' ? '■ Stop checking' : '▶ Check it';
        fix.hidden = ph !== 'fix'; drawFix();
        play.textContent = ph === 'done' && !on ? '▶ Play' : '❚❚ Pause'; play.disabled = ph === 'tap' && !on;   // paused: the big button is Play
        over.disabled = startAbs == null;
        list.textContent = '';
        row(-1, '♩ Song starts (beat 1)');
        var lastPart = -1;
        ls.forEach(function (l, i) {
          if (l.part !== lastPart) { lastPart = l.part; list.appendChild(el('div', 'lt-part', l.label)); }
          row(i, l.text);
        });
        // Keep the line being sung in view with the next one under it.
        var cur = list.querySelector('.lt-row.sel') || list.querySelector('.lt-row.lit') || list.querySelector('.lt-row.next');
        if (cur) place(cur);
        var missing = startAbs == null || abs.some(function (v) { return v == null; }), wait = Date.now() < st.guard;
        saveB.disabled = missing || !(st.changed || st.setCh) || wait;
        next.disabled = !st.clock;
        back.disabled = startAbs == null;
        check.disabled = startAbs == null || wait;
      }
      /** The time the finger went down, not when it lifted. */
      ov.addEventListener('pointerdown', function () { if (st.clock) st.down = { t: st.clock.now(), at: Date.now() }; }, true);
      function tap(e) {
        var c = st.clock, d = st.down; st.down = null;
        if (!c || st.asking || st.sel != null || st.next >= n) return;
        if (st.checking) { stopCheck(); draw(); }
        // Paused, a tap only plays: it never marks a line.
        if (!c.playing() && !(c.kind === 'live' && startAbs == null)) {
          if (c.loading && c.loading()) { setMsg('Wait for the song.'); draw(); return; }
          setMsg(''); playNow(); st.wasOn = running(); draw(); return;
        }
        if (Date.now() - st.last < 160) return;   // a bounce
        st.last = Date.now();
        if (!c.playing()) c.play();
        var t = d && Date.now() - d.at < 700 && c.kind === 'yt' ? d.t : c.now();
        if (st.next < 0) {
          startAbs = t;
          st.next = abs.indexOf(null); if (st.next < 0) st.next = n;
        } else {
          var prev = st.next > 0 ? abs[st.next - 1] : startAbs;
          if (prev != null && t < prev) t = prev;
          abs[st.next] = t;
          var nx = abs.indexOf(null, st.next + 1); st.next = nx < 0 ? n : nx;
          // One tap too many must not press Check it or Save, which take Next line's place.
          if (st.next >= n) { st.guard = Date.now() + 700; setTimeout(function () { if (document.body.contains(ov)) draw(); }, 720); }
        }
        st.wasOn = true; st.changed = true;
        setMsg(''); draw();
      }
      /** A question over this screen: the recording waits, the pedal does nothing. Live, the band doesn't stop, so nor does the clock. */
      function askOver(o) {
        var c = st.clock, was = running(), ac = document.getElementById('app-confirm'), z = ac ? ac.style.zIndex : '';
        if (st.asking) return Promise.resolve(false);
        st.asking = true; if (c && c.kind === 'yt') hold();
        if (ac) ac.style.zIndex = '100001';   // the app's question sits above this full-screen view
        return Promise.resolve(root.appConfirm ? root.appConfirm(o) : true).then(function (ok) {
          st.asking = false; if (ac) ac.style.zIndex = z;
          if (!ok && was && c && c.kind === 'yt') { playNow(); st.wasOn = running(); draw(); }
          return ok;
        });
      }
      function startOver() {
        askOver({ title: 'Start over?', message: 'This clears your taps and goes back to the start of the song.', okLabel: 'Start over', cancelLabel: 'Keep going' }).then(function (ok) {
          if (!ok) return;
          startAbs = null; for (var k = 0; k < n; k++) abs[k] = null;
          st.next = -1; st.sel = null; st.changed = false; stopCheck(); setMsg('');
          if (st.clock) { hold(); st.clock.seek(0); }
          draw();
        });
      }
      function askRetap(i) {
        if (!abs.slice(i + 1).some(function (v) { return v != null; })) return retapFrom(i);
        askOver({ title: 'Tap again from this line?', message: 'This clears the times from this line to the end.', okLabel: 'Tap again', cancelLabel: 'Keep them' }).then(function (ok) { if (ok) retapFrom(i); });
      }
      function backOne() {
        if (startAbs == null) return;
        var last = -1; for (var i = Math.min(st.next, n) - 1; i >= 0; i--) if (abs[i] != null) { last = i; break; }
        var at = last >= 0 ? abs[last] : startAbs;
        if (last >= 0) { abs[last] = null; st.next = last; } else { startAbs = null; st.next = -1; }
        // The recording goes back too, so that line can be heard again. Live, the band plays on.
        if (st.clock && st.clock.kind === 'yt') st.clock.seek(Math.max(0, at - 3));
        st.changed = true; setMsg(''); draw();
      }
      function retapFrom(i) {
        stopCheck(); st.sel = null; st.down = null;
        var c = st.clock, anchor = i > 0 ? abs[i - 1] : startAbs;
        for (var k = i; k < n; k++) abs[k] = null;
        st.next = i; setMsg('');
        // The recording starts again a moment before; live, the clock follows on from the line before.
        if (c) { c.seek(Math.max(0, c.kind === 'yt' ? anchor - 1 : anchor)); if (c.kind === 'yt') playNow(); else c.play(); st.wasOn = running(); }
        st.changed = true; draw();
      }
      function nudge(i, d) {
        if (i < 0) {   // the first downbeat: every line's offset moves the other way
          var hi = abs[0] != null ? abs[0] : Infinity;
          startAbs = Math.round(Math.max(0, Math.min(hi, startAbs + d)) * 100) / 100;
        } else {
          var lo = i > 0 && abs[i - 1] != null ? abs[i - 1] : (startAbs != null ? startAbs : -Infinity), hi2 = i + 1 < n && abs[i + 1] != null ? abs[i + 1] : Infinity;
          abs[i] = Math.round(Math.max(lo, Math.min(hi2, abs[i] + d)) * 100) / 100;
        }
        st.changed = true; draw();
      }
      function useSource(src) {
        if (st.clock && st.clock.destroy) st.clock.destroy();
        st.src = src; st.clock = null; st.wasOn = false; stopCheck();
        player.textContent = '';
        if (src === 'live') {
          st.clock = liveClock();
          player.appendChild(el('div', 'lt-clock', '0:00.00'));
          draw(); return;
        }
        player.appendChild(el('div', 'lt-loading', 'Loading the recording…'));
        ytApi().then(function (YT) {
          if (!document.body.contains(ov) || st.src !== 'yt') return;
          player.textContent = '';
          var holder = el('div', 'lt-yt'); player.appendChild(holder);
          var p = new YT.Player(holder, { videoId: yt, playerVars: { playsinline: 1, rel: 0, modestbranding: 1 },
            events: { onReady: function () { st.clock = ytClock(p); draw(); } } });
        }, function () {
          if (!document.body.contains(ov)) return;
          player.textContent = 'The recording couldn\'t load here (no signal?). Tap along live instead, or try again with a connection.';
        });
        draw();
      }
      srcYt.onclick = function () { if (yt && st.src !== 'yt') useSource('yt'); };
      srcLive.onclick = function () { if (st.src !== 'live') useSource('live'); };
      next.onclick = tap;
      back.onclick = backOne;
      over.onclick = startOver;
      sumB.onclick = function () { st.setOpen = !st.setOpen; draw(); };
      play.onclick = function () { if (!st.clock) return; if (running()) hold(); else playNow(); setMsg(''); st.wasOn = running(); draw(); next.focus({ preventScroll: true }); };   // Space goes back to marking lines, not to Pause
      bpmIn.oninput = function () { var v = Math.round(Number(bpmIn.value)) || 0; st.bpm = v >= 30 && v <= 300 ? v : 0; st.setCh = true; draw(); };
      cMinus.onclick = function () { if (st.bpm > 0) st.countBars = 1; else st.countSec = Math.max(0, st.countSec - 1); st.setCh = true; draw(); };
      cPlus.onclick = function () { if (st.bpm > 0) st.countBars = 2; else st.countSec = Math.min(15, st.countSec + 1); st.setCh = true; draw(); };
      cBy.onclick = function () { st.countBy = st.countBy === 'each' ? 'pulse' : 'each'; st.setCh = true; draw(); };
      function settleBase() { if (st.settleBars != null) return st.settleBars; var m = mtr(), C = CLK; return C && st.bpm > 0 ? C.settleFor(60000 / (st.bpm * m.sub), m.clicks).bars : 1; }
      sMinus.onclick = function () { st.settleBars = Math.max(0, settleBase() - 1); st.setCh = true; draw(); };
      sPlus.onclick = function () { st.settleBars = Math.min(4, settleBase() + 1); st.setCh = true; draw(); };
      sReset.onclick = function () { st.settleBars = null; st.setCh = true; draw(); };
      check.onclick = function () {
        var c = st.clock; if (!c || startAbs == null) return;
        if (st.checking) { stopCheck(); hold(); st.wasOn = false; draw(); return; }
        st.checking = true; st.sel = null; setMsg('');
        c.seek(Math.max(0, startAbs - 2)); playNow(); st.wasOn = running(); draw(); paintLit(c.now());
      };
      saveB.onclick = function () {
        if (startAbs == null || abs.some(function (v) { return v == null; })) { setMsg('Tap Song starts and every line first.'); draw(); return; }
        var timing = Object.assign(L.mapFromTaps(startAbs, abs, st.bpm), { src: st.src, yt: st.src === 'yt' ? yt : '', by: me(), at: Date.now() });
        saveB.disabled = true; saveB.textContent = 'Saving…';
        var bpmChanged = st.bpm > 0 && st.bpm !== songBpm;
        save(song.id, doc.parts, timing, { countBars: st.countBars, countBy: mtr().compound ? st.countBy : null, countSec: st.countSec, settleBars: st.bpm > 0 ? st.settleBars : null }).then(function () {
          // A corrected BPM is the song's BPM (Stage mode's click and the setlist use it too).
          if (bpmChanged) { try { var d2 = Object.assign({}, (root.songDetails || {})[String(song.id)] || {}, { bpm: st.bpm }); root._ootSongDetailsWrite(song.id, d2); root.songDetails[String(song.id)] = d2; var lib = (root.library || []).find(function (q) { return String(q.id) === String(song.id); }); if (lib) { lib.bpm = st.bpm; if (root._saveLibrarySong) root._saveLibrarySong(lib); } var bf = document.getElementById('si-bpm'); if (bf && root.editingSongId === song.id) bf.value = String(st.bpm); } catch (e) {} }
          close();
          toast('Lyrics set to scroll for ' + song.title + (bpmChanged ? ' (BPM ' + st.bpm + ')' : '') + (st.src === 'yt' ? ', for practice and for Stage mode at the gig' : ', for Stage mode at the gig'), 'success');
          refreshCards(song.id);
        }, function () { saveB.textContent = 'Save'; setMsg('Not saved. Check the connection and try again.'); draw(); });
      };
      function onKey(e) {
        if (!document.body.contains(ov)) return;
        var k = e.key; st.down = null;
        if (e.target && e.target.tagName === 'INPUT') return;
        if (st.asking) return;   // a question is up: the pedal must not mark a line behind it
        if ((ask || st.sel != null || st.setOpen) && k !== 'Escape') return;   // answering the tempo question first
        if (k === 'ArrowRight' || k === 'ArrowDown' || k === 'PageDown' || k === ' ' || k === 'Enter') {
          if (e.target && e.target.tagName === 'BUTTON' && (k === ' ' || k === 'Enter')) return;   // a focused button (Next line too) clicks itself
          e.preventDefault(); e.stopPropagation(); if (!e.repeat) tap();
        } else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'PageUp') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) backOne(); }
        else if (k === 'Escape') { e.preventDefault(); tryClose(); }
      }
      function close() {
        clearInterval(st.timer); document.removeEventListener('keydown', onKey, true);
        if (st.clock && st.clock.destroy) st.clock.destroy();
        ov.remove();
      }
      function tryClose() {
        if (st.asking) return;
        if (!st.changed && !st.setCh) return close();
        askOver({ title: 'Stop without saving?', message: (st.changed ? 'Your new taps will be lost.' : 'Your changes will be lost.') + (saved ? ' The timing you saved before stays.' : ''), okLabel: 'Stop, don’t save', cancelLabel: 'Keep going' }).then(function (ok) { if (ok) close(); });
      }
      x.onclick = tryClose;
      document.addEventListener('keydown', onKey, true);
      st.timer = setInterval(tick, 100);
      useSource(st.src);
      return ov;
    }, function () { toast('The lyrics couldn\'t load. Check the connection and try again.', 'error'); return null; });
  }

  Object.assign(L, { get: get, cached: cached, known: known, many: many, keep: keep, current: current, stage: stage, onWords: onWords, save: save, removeFor: removeFor, look: look, hasRecording: function (s) { return !!ytIdFor(s); }, openEditor: openEditor, openTiming: openTiming, previewStage: previewStage,
    openImport: openImport, importMany: importMany,
    _liveClock: liveClock, _ytApi: ytApi, _ytIdFor: ytIdFor });
})(typeof self !== 'undefined' ? self : this);
