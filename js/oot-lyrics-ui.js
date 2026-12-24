/**
 * OOT_LYRICS (screens) — STAGE-LYRICS, approved Dec 24. Built on the pure half in js/oot-lyrics.js.
 *
 *  - Store: bands/{b}/lyrics/{songId}, read when needed (Song details, Stage mode), kept in memory for the session;
 *    Firestore's copy on the device (OOT_OFFLINE, phase 0) keeps what was read for no signal.
 *  - card(song): the "Lyrics for Stage mode" block in Song details: what's there, who edited it, Edit, Set the timing.
 *  - openEditor(song): paste or type; parts and labels are found as you type and shown in a preview; "x2" offered
 *    written out; an instrumental line added at the cursor; Preview in Stage mode; Save.
 *  - openTiming(song): play the song's saved YouTube recording in the app's own player (or tap along live at
 *    rehearsal) and tap Next line, the pedal or Space as each line starts. Re-tap from a line, nudge ±0.25 s, check it
 *    by playing it back with the lines lighting up, Save.
 * Who edits: whoever can edit songs (OOT_BAND_ACCESS 'library.create', the same rule). Subs read them.
 * SAFE-TEXT: every word a bandmate typed goes in through textContent or an input's value, never as HTML.
 */
(function (root) {
  'use strict';
  var L = root.OOT_LYRICS;
  var cache = {};       // bandId/songId -> doc | null
  var loading = {};

  function bandId() { try { return root._ootSetlistStore().bandId || ''; } catch (e) { return ''; } }
  function inBand() { try { return !!(root._ootIsBandMode && root._ootIsBandMode() && bandId() && root.OOT_BAND_ACCESS); } catch (e) { return false; } }
  function ref(songId) { return root.db.doc(root.OOT_BAND_ACCESS.paths.band(bandId()) + '/lyrics/' + String(songId)); }
  function key(songId) { return bandId() + '/' + String(songId); }
  function me() { return String(root.ME); }
  function canEdit() { try { return root._ootCan ? root._ootCan('library.create') : true; } catch (e) { return false; } }
  function memberName(id) { var m = (root.members || []).find(function (x) { return String(x.id) === String(id); }); return m ? (m.name || '') : ''; }
  function toast(t, tone) { try { root.toast(t, { tone: tone || 'info' }); } catch (e) {} }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(cls, text, aria) { var b = el('button', cls, text); b.type = 'button'; if (aria) b.setAttribute('aria-label', aria); return b; }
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
    loading[k] = ref(songId).get().then(function (s) {
      var d = s.exists ? s.data() : null;
      if (d && !(d.parts || []).length) d = null;
      cache[k] = d; delete loading[k]; return d;
    }, function (err) { delete loading[k]; throw err; });
    return loading[k];
  }
  /** Lyrics for many songs at once (Stage mode, the gig save). Waits at most `ms`; what isn't back by then is left out. */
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
      '.sd-lyr{margin:10px 0 2px;padding:12px;border-radius:12px;border:1.5px solid var(--sh-secondary-line,#5b7fb6);}',
      '.sd-lyr-h{display:flex;align-items:center;gap:8px;font-family:"Russo One",sans-serif;font-size:11px;letter-spacing:1.5px;color:var(--sh-label,#f5c518);text-transform:uppercase;}',
      '.sd-lyr-sum{margin-top:6px;font-size:15px;font-weight:600;color:var(--sh-value,#fff);line-height:1.35;overflow-wrap:anywhere;}',
      '.sd-lyr-by{margin-top:2px;font-size:13px;color:var(--sh-muted,#d8e4f8);}',
      '.sd-lyr-row{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;}',
      '.sd-lyr-row button{flex:1 1 140px;min-height:44px;border-radius:12px;font:600 15px "Exo 2",sans-serif;border:1.5px solid var(--sh-secondary-line,#5b7fb6);background:transparent;color:var(--sh-secondary-ink,#e6f0ff);cursor:pointer;}',
      '.sd-lyr-row .sd-lyr-edit{background:var(--sh-primary-bg,#f5c518);color:var(--sh-primary-ink,#0b1a36);border-color:transparent;}',
      '.sd-lyr-add{display:block;width:100%;margin:10px 0 2px;padding:12px;border-radius:12px;border:1.5px dashed var(--sh-secondary-line,#5b7fb6);background:transparent;color:var(--sh-secondary-ink,#e6f0ff);font:600 15px "Exo 2",sans-serif;text-align:left;cursor:pointer;}',
      '.sd-lyr-add small{display:block;font-weight:400;font-size:13px;color:var(--sh-muted,#d8e4f8);margin-top:2px;}',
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
      '#oot-lyred .lyr-empty{font-size:14px;color:var(--sh-muted,#d8e4f8);font-style:italic;}'
    ].join('\n');
    document.head.appendChild(s);
  }

  // ── Song details: the Lyrics block ─────────────────────────────────────────────────────────────────────────
  /** The block for Song details, filled in when the song's lyrics arrive. */
  function card(song) {
    css();
    var box = el('div', 'sd-lyr-wrap');
    box.setAttribute('data-song', String(song.id));
    var paint = function (doc) {
      box.textContent = '';
      var edit = canEdit();
      if (!doc) {
        if (!edit) return;   // a sub: nothing to show yet
        var add = btn('sd-lyr-add', '🎤 Add lyrics for Stage mode');
        add.appendChild(el('small', '', 'Paste them once; the band sees them line by line on stage.'));
        add.onclick = function () { openEditor(song); };
        box.appendChild(add);
        return;
      }
      var c = el('div', 'sd-lyr');
      c.appendChild(el('div', 'sd-lyr-h', '🎤 Lyrics for Stage mode'));
      var sm = L.summary(doc.parts), labels = doc.parts.map(function (p) { return p.label; });
      var short = labels.slice(0, 5).join(' · ') + (labels.length > 5 ? ' …' : '');
      c.appendChild(el('div', 'sd-lyr-sum', short + ' · ' + sm.lines + ' line' + (sm.lines === 1 ? '' : 's')));
      var t = L.timingFor(doc), who = memberName(doc.updatedBy), when = whenText(doc.updatedAt);
      var by = (who ? 'Edited by ' + who + (when ? ' · ' + when : '') : (when ? 'Edited ' + when : ''));
      var timed = t ? 'Timing set' + (memberName(t.by) ? ' by ' + memberName(t.by) : '') + ': the line moves by itself' : (doc.timing ? 'The lines changed: set the timing again' : 'No timing yet: a tap or swipe moves the line');
      c.appendChild(el('div', 'sd-lyr-by', by));
      c.appendChild(el('div', 'sd-lyr-by sd-lyr-timed', timed));
      var row = el('div', 'sd-lyr-row');
      var e = btn('sd-lyr-edit', edit ? 'Edit lyrics' : 'View lyrics');
      e.onclick = function () { openEditor(song); };
      row.appendChild(e);
      if (edit) {
        var tm = btn('sd-lyr-time', t ? '⏱ Fix the timing' : '⏱ Set the timing');
        tm.onclick = function () { openTiming(song); };
        row.appendChild(tm);
      }
      c.appendChild(row);
      box.appendChild(c);
    };
    var c0 = cached(song.id);
    if (c0 !== undefined) paint(c0);
    get(song.id).then(paint, function () { if (c0 === undefined) paint(null); });
    return box;
  }
  function refreshCards(songId) {
    document.querySelectorAll('.sd-lyr-wrap[data-song="' + String(songId).replace(/"/g, '') + '"]').forEach(function (b) {
      var s = (root.library || []).find(function (x) { return String(x.id) === String(songId); });
      if (s && b.parentNode) b.parentNode.replaceChild(card(s), b);
    });
  }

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
      cardEl.appendChild(tools);
      cardEl.appendChild(x2);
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
    function current() { return ta ? L.parse(ta.value) : parts; }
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
        if (p.inst) box.appendChild(el('div', 'lyr-pinst', 'Instrumental: no words, one step on stage'));
        else p.lines.forEach(function (l) { box.appendChild(el('div', 'lyr-pline', l)); });
        prev.appendChild(box);
      });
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
        toast(ps.length ? 'Lyrics saved for ' + song.title + (dropped ? '. The lines changed, so set the timing again.' : '') : 'Lyrics removed from ' + song.title, ps.length ? 'success' : 'info');
        refreshCards(song.id);
      }, function (err) {
        saveBtn.disabled = false; saveBtn.textContent = 'Save';
        toast(/permission/i.test(String(err && (err.code || err.message))) ? 'Only band members who edit songs can change lyrics.' : 'Lyrics not saved. Check the connection and try again.', 'error');
      });
    };
    return ov;
  }

  /** One song in Stage mode, from what's in the editor (nothing saved). */
  function previewStage(song, doc) {
    if (!root.OOT_STAGE_MODE) return;
    var det = (root.songDetails || {})[String(song.id)] || {};
    root.OOT_STAGE_MODE.open({ key: 'lyrpreview_' + song.id, band: '', gig: song.title, revLabel: 'Preview',
      songs: [{ t: song.title, libId: song.id }], isDivider: function () { return false; },
      lookup: function () { return { artist: song.artist || '', key: det.key || song.key || '', bpm: det.bpm || song.bpm || '', dur: det.dur || song.dur || '', lyrics: doc }; } });
  }

  // ── Set the timing ─────────────────────────────────────────────────────────────────────────────────────────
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
      '#oot-lyrtime .lt-top{display:flex;align-items:center;gap:8px;padding:6px 8px;border-bottom:1px solid #1d2a44}',
      '#oot-lyrtime .lt-top button{min-width:56px;min-height:56px;font-size:20px}',
      '#oot-lyrtime .lt-title{flex:1;min-width:0;font-size:16px;color:#c9d8f5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '#oot-lyrtime .lt-title b{color:#ffd84a}',
      '#oot-lyrtime .lt-src{display:flex;gap:6px;padding:8px max(4vw,12px) 0}',
      '#oot-lyrtime .lt-src button{flex:1;min-height:56px;font-size:15px}',
      '#oot-lyrtime .lt-src button[aria-pressed="true"]{border-color:#ffd84a!important;color:#ffd84a!important;-webkit-text-fill-color:#ffd84a!important}',
      '#oot-lyrtime .lt-player{margin:8px max(4vw,12px) 0;aspect-ratio:16/9;max-height:28vh;background:#0b1424;border-radius:10px;overflow:hidden;display:flex;align-items:center;justify-content:center;color:#9fb3d9;font-size:15px;text-align:center}',
      '#oot-lyrtime .lt-player iframe,#oot-lyrtime .lt-player > div{width:100%;height:100%}',
      '#oot-lyrtime .lt-clock{font:700 clamp(28px,8vw,56px) "Russo One",sans-serif;color:#8fb4ff}',
      '#oot-lyrtime .lt-set{display:flex;align-items:center;justify-content:space-between;gap:8px 16px;padding:8px max(4vw,12px) 0;font-size:clamp(15px,3.6vw,20px);color:#c9d8f5;flex-wrap:wrap}',
      '#oot-lyrtime .lt-grp{display:flex;align-items:center;gap:6px;white-space:nowrap}',
      '#oot-lyrtime .lt-set input{width:3.6em;min-height:48px;font-size:18px;text-align:center;background:#0b1424;color:#fff;border:1px solid #2b3f66;border-radius:10px}',
      '#oot-lyrtime .lt-set button{min-width:56px;min-height:56px;font-size:22px}',
      '#oot-lyrtime .lt-grp[hidden],#oot-lyrtime .lt-set button[hidden]{display:none}',
      '#oot-lyrtime .lt-ask{margin:10px max(4vw,12px) 0;padding:12px;border:1px solid #ffd84a;border-radius:12px;background:#1a1606;color:#f3ead0}',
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
      '#oot-lyrtime .lt-help{padding:8px max(4vw,12px) 0;font-size:clamp(14px,3.6vw,20px);color:#c9d8f5;line-height:1.35}',
      '#oot-lyrtime .lt-list{flex:1;min-height:0;overflow-y:auto;margin:8px 0 0;padding:0 max(4vw,12px)}',
      '#oot-lyrtime .lt-row{display:flex;gap:10px;align-items:baseline;padding:8px 6px;border-bottom:1px solid #121c30;cursor:pointer}',
      '#oot-lyrtime .lt-row .lt-t{flex:0 0 5.2em;font-variant-numeric:tabular-nums;color:#7f93b8;font-size:clamp(13px,3.4vw,18px)}',
      '#oot-lyrtime .lt-row .lt-l{flex:1;min-width:0;font-size:clamp(17px,4.6vw,30px);line-height:1.25;color:#c9d8f5;overflow-wrap:anywhere}',
      '#oot-lyrtime .lt-row.inst .lt-l{font-style:italic;color:#9fb3d9}',
      '#oot-lyrtime .lt-row.done .lt-t{color:#7fe3bd}',
      '#oot-lyrtime .lt-row.next{background:rgba(255,216,74,.10);box-shadow:inset 6px 0 0 #ffd84a}',
      '#oot-lyrtime .lt-row.next .lt-l{color:#ffd84a;font-weight:700}',
      '#oot-lyrtime .lt-row.lit .lt-l{color:#ffd84a;font-weight:700}',
      '#oot-lyrtime .lt-row.lit{box-shadow:inset 6px 0 0 #ffd84a}',
      '#oot-lyrtime .lt-row.sel{outline:1px solid #4a9eff;outline-offset:-1px}',
      '#oot-lyrtime .lt-part{font-family:"Russo One",sans-serif;font-size:12px;letter-spacing:1.5px;color:#8fb4ff;padding:10px 6px 2px;text-transform:uppercase}',
      '#oot-lyrtime .lt-tools{display:flex;gap:6px;padding:0 6px 8px 5.9em;flex-wrap:wrap}',
      '#oot-lyrtime .lt-tools button{min-height:56px;padding:0 14px;font-size:15px}',
      '#oot-lyrtime .lt-nav{display:flex;gap:8px;padding:8px max(4vw,12px) 6px}',
      '#oot-lyrtime .lt-nav button{min-height:clamp(64px,10vmin,96px);font-size:clamp(18px,4.4vw,30px);font-weight:700}',
      '#oot-lyrtime .lt-back{flex:1}',
      '#oot-lyrtime .lt-next{flex:2.4;background:#13254a!important;border-color:#ffd84a!important;color:#ffd84a!important;-webkit-text-fill-color:#ffd84a!important}',
      '#oot-lyrtime .lt-play{flex:1.2}',
      '#oot-lyrtime .lt-foot{display:flex;gap:8px;padding:0 max(4vw,12px) 10px}',
      '#oot-lyrtime .lt-foot button{flex:1;min-height:56px;font-size:16px;font-weight:700}',
      '#oot-lyrtime .lt-save{background:#ffd84a!important;color:#0b1a36!important;-webkit-text-fill-color:#0b1a36!important;border-color:#ffd84a!important}',
      '#oot-lyrtime .lt-save:disabled{opacity:.45}',
      '#oot-lyrtime .lt-msg{padding:0 max(4vw,12px) 6px;font-size:14px;color:#ffe08a;min-height:1.2em}'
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
      var st = { src: saved ? saved.src : (yt ? 'yt' : 'live'), next: startAbs != null && saved ? n : -1, sel: null, checking: false, clock: null, timer: null, changed: false,
        bpm: Number(saved && saved.bpm) || songBpm, countBars: Number(doc.countBars) === 2 ? 2 : 1, countBy: doc.countBy === 'each' ? 'each' : 'pulse',
        countSec: doc.countSec != null ? Number(doc.countSec) : 3,
        settleBars: doc.settleBars != null ? Number(doc.settleBars) : null };   // get-ready bars for this song (null: each device's own setting)
      var CLK = root.OOT_STAGE_CLICK, ts = det.ts || '4/4';
      function mtr() { return CLK ? CLK.meter(ts, st.countBy) : { ts: ts, compound: false, pulses: 4, note: '♩' }; }
      if (st.src === 'yt' && !yt) st.src = 'live';

      var ov = el('div'); ov.id = 'oot-lyrtime'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Set the timing');
      var top = el('div', 'lt-top');
      var x = btn('lt-x', '✕', 'Close the timing');
      var tt = el('div', 'lt-title'); tt.appendChild(el('b', '', 'Set the timing')); tt.appendChild(document.createTextNode(' · ' + song.title));
      top.appendChild(x); top.appendChild(tt); ov.appendChild(top);
      var srcRow = el('div', 'lt-src');
      var srcYt = btn('lt-src-yt', '▶ The recording'), srcLive = btn('lt-src-live', '♪ Live at rehearsal');
      srcRow.appendChild(srcYt); srcRow.appendChild(srcLive); ov.appendChild(srcRow);
      var player = el('div', 'lt-player'); ov.appendChild(player);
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
      ov.appendChild(setRow);
      // No BPM yet: ask for it first (type it, or Tap tempo along with the song). Skip keeps the timing in seconds.
      var ask = null;
      if (!st.bpm) {
        ask = el('div', 'lt-ask'); ask.setAttribute('role', 'group'); ask.setAttribute('aria-label', 'The song\'s tempo');
        ask.appendChild(el('b', 'lt-ask-h', 'First, the song\'s tempo'));
        ask.appendChild(el('div', 'lt-ask-say', 'The click, the count-in and the moving lyrics follow the BPM. Type it, or tap along with the song.'));
        var arow = el('div', 'lt-ask-row');
        var aIn = el('input', 'lt-ask-bpm'); aIn.type = 'number'; aIn.min = '30'; aIn.max = '300'; aIn.inputMode = 'numeric'; aIn.placeholder = 'BPM'; aIn.setAttribute('aria-label', 'Song BPM');
        var aTap = btn('lt-ask-tap', 'Tap tempo', 'Tap tempo: tap on the beat');
        if (root.OOT_STAGE_TEMPO) root.OOT_STAGE_TEMPO.tapper(aTap, function (b) { aIn.value = String(b); });
        var aUse = btn('lt-ask-use', 'Use this tempo'), aSkip = btn('lt-ask-skip', 'Skip');
        arow.appendChild(aIn); arow.appendChild(aTap); arow.appendChild(aUse); arow.appendChild(aSkip);
        ask.appendChild(arow);
        ask.appendChild(el('div', 'lt-ask-note', 'Skip: the timing is kept in seconds, with no click or count-in.'));
        ov.appendChild(ask);
        aUse.onclick = function () {
          var v = Math.round(Number(aIn.value)) || 0;
          if (v < 30 || v > 300) { aIn.focus(); return; }
          st.bpm = v; bpmIn.value = String(v); st.changed = true; ask.remove(); ask = null; draw();
        };
        aSkip.onclick = function () { ask.remove(); ask = null; draw(); };
      }
      var help = el('div', 'lt-help'); ov.appendChild(help);
      var list = el('div', 'lt-list'); ov.appendChild(list);
      var msg = el('div', 'lt-msg'); msg.setAttribute('aria-live', 'polite'); ov.appendChild(msg);
      var nav = el('div', 'lt-nav');
      var back = btn('lt-back', '‹ Back one'), play = btn('lt-play', '▶ Play'), next = btn('lt-next', 'Song starts');
      nav.appendChild(back); nav.appendChild(play); nav.appendChild(next); ov.appendChild(nav);
      var foot = el('div', 'lt-foot');
      var check = btn('lt-check', '▶ Check it'), saveB = btn('lt-save', 'Save timing');
      foot.appendChild(check); foot.appendChild(saveB); ov.appendChild(foot);
      document.body.appendChild(ov);

      function setMsg(t) { msg.textContent = t || ''; }
      function stopCheck() { st.checking = false; check.textContent = '▶ Check it'; }
      function tick() {
        var c = st.clock; if (!c) return;
        play.textContent = c.playing() ? '❚❚ Pause' : '▶ Play';
        if (c.kind === 'live') { var ck = player.querySelector('.lt-clock'); if (ck) ck.textContent = L.fmtTime(c.now()); }
        if (st.checking) paintLit(c.now());
      }
      function paintLit(t) {
        var lit = startAbs != null && t >= startAbs ? 'start' : '';
        for (var i = 0; i < n; i++) if (abs[i] != null && abs[i] <= t + 1e-6) lit = String(i);
        list.querySelectorAll('.lt-row').forEach(function (r) { r.classList.toggle('lit', r.getAttribute('data-i') === lit); });
        var row = list.querySelector('.lt-row.lit');
        if (row && row.getAttribute('data-shown') !== '1') { list.querySelectorAll('[data-shown]').forEach(function (r) { r.removeAttribute('data-shown'); }); row.setAttribute('data-shown', '1'); try { row.scrollIntoView({ block: 'center' }); } catch (e) {} }
      }
      function rel(i) { return abs[i] == null || startAbs == null ? null : abs[i] - startAbs; }
      /** The line's time from the song's start, and (with a BPM) in beats under it. */
      function timeCell(i) {
        var c = el('span', 'lt-t'), r = rel(i);
        if (r == null) { c.textContent = '—'; return c; }
        c.textContent = L.fmtTime(r);
        if (st.bpm > 0) c.appendChild(el('small', '', '+' + (Math.round(r * st.bpm / 60 * 10) / 10) + ' beats'));
        return c;
      }
      function row(i, text, label) {
        var key = i < 0 ? 'start' : String(i);
        var done = i < 0 ? startAbs != null : abs[i] != null;
        var r = el('div', 'lt-row' + (i >= 0 && ls[i].inst ? ' inst' : '') + (i < 0 ? ' start' : '') + (done ? ' done' : '') + (i === st.next && !st.checking ? ' next' : '') + (st.sel === i ? ' sel' : ''));
        r.setAttribute('data-i', key);
        r.appendChild(i < 0 ? el('span', 'lt-t', startAbs != null ? L.fmtTime(startAbs) : '—') : timeCell(i));
        r.appendChild(el('span', 'lt-l', text));
        r.onclick = function () { st.sel = st.sel === i ? null : i; draw(); };
        list.appendChild(r);
        if (st.sel === i) {
          var tools = el('div', 'lt-tools');
          var re = btn('lt-retap', 'Re-tap from here');
          re.onclick = function (e) { e.stopPropagation(); retapFrom(i); };
          tools.appendChild(re);
          if (done) {
            var minus = btn('lt-nudge-minus', '−0.25 s', 'Earlier by a quarter second'), plus = btn('lt-nudge-plus', '+0.25 s', 'Later by a quarter second');
            minus.onclick = function (e) { e.stopPropagation(); nudge(i, -0.25); };
            plus.onclick = function (e) { e.stopPropagation(); nudge(i, 0.25); };
            tools.appendChild(minus); tools.appendChild(plus);
          }
          list.appendChild(tools);
        }
      }
      function draw() {
        srcYt.setAttribute('aria-pressed', String(st.src === 'yt')); srcLive.setAttribute('aria-pressed', String(st.src === 'live'));
        srcYt.disabled = !yt;
        if (!yt) srcYt.title = 'Save the song\'s YouTube link in Song details first';
        var m = mtr();
        bpmWord.textContent = 'BPM ' + m.note + ' ';
        cVal.textContent = st.bpm > 0 ? st.countBars + ' bar' + (st.countBars === 1 ? '' : 's') : st.countSec + ' s';
        cMinus.disabled = st.bpm > 0 ? st.countBars === 1 : st.countSec <= 0; cPlus.disabled = st.bpm > 0 ? st.countBars === 2 : st.countSec >= 15;
        g4.hidden = !(st.bpm > 0 && m.compound);
        var nums = []; for (var q = 1; q <= m.pulses; q++) nums.push(q);
        cBy.textContent = (st.countBy === 'each' ? 'Every ♪ (' : 'Big pulse (') + nums.join(' ') + ')';
        g3.hidden = !(st.bpm > 0);
        sVal.textContent = st.settleBars == null ? 'Device' : st.settleBars === 0 ? 'None' : st.settleBars + ' bar' + (st.settleBars === 1 ? '' : 's');
        sReset.hidden = st.settleBars == null;
        help.textContent = st.checking ? 'Watch the lines light up with the song. Tap a line to fix it.'
          : st.next >= n ? 'Every line has a time. Check it, nudge a line, or Save.'
          : st.next < 0 ? (st.src === 'yt' ? 'Play the song. Tap Song starts on its first downbeat (beat 1), then Next line as each line starts. The pedal or Space works too.' : 'Tap Song starts when the band hits beat 1, then Next line as each line starts.')
          : 'Tap Next line as each line starts.';
        next.textContent = st.next < 0 ? '♩ Song starts' : 'Next line ›';
        list.textContent = '';
        row(-1, '♩ Song starts (beat 1)');
        var lastPart = -1;
        ls.forEach(function (l, i) {
          if (l.part !== lastPart) { lastPart = l.part; list.appendChild(el('div', 'lt-part', l.label)); }
          row(i, l.text);
        });
        var cur = list.querySelector('.lt-row.next') || list.querySelector('.lt-row.sel');
        if (cur) { try { cur.scrollIntoView({ block: 'center' }); } catch (e) {} }
        var missing = startAbs == null || abs.some(function (v) { return v == null; });
        saveB.disabled = missing || !st.changed;
        next.disabled = st.next >= n || !st.clock;
        back.disabled = st.next < 0;
        check.disabled = startAbs == null;
      }
      function tap() {
        if (st.next >= n || !st.clock) return;
        if (st.checking) stopCheck();
        var c = st.clock;
        if (!c.playing()) c.play();
        var t = c.now();
        if (st.next < 0) {
          startAbs = t;
          st.next = abs.indexOf(null); if (st.next < 0) st.next = n;
        } else {
          var prev = st.next > 0 ? abs[st.next - 1] : startAbs;
          if (prev != null && t < prev) t = prev;
          abs[st.next] = t;
          var nx = abs.indexOf(null, st.next + 1); st.next = nx < 0 ? n : nx;
        }
        st.sel = null; st.changed = true;
        setMsg(''); draw();
      }
      function backOne() {
        if (st.next < 0) return;
        var last = -1; for (var i = Math.min(st.next, n) - 1; i >= 0; i--) if (abs[i] != null) { last = i; break; }
        if (last >= 0) { abs[last] = null; st.next = last; } else { startAbs = null; st.next = -1; }
        st.changed = true; draw();
      }
      function retapFrom(i) {
        stopCheck(); st.sel = null;
        var c = st.clock;
        var anchor = i < 0 ? startAbs : (i > 0 ? abs[i - 1] : startAbs);
        if (i >= 0) for (var k = i; k < n; k++) abs[k] = null;
        st.next = i;
        if (c && c.kind === 'yt') {
          var from = i < 0 ? (startAbs != null ? startAbs - 3 : 0) : (anchor != null ? anchor - 1 : 0);
          c.seek(Math.max(0, from)); c.play();
          setMsg(i < 0 ? 'Playing from just before the start. Tap Song starts on beat 1.' : 'Playing from just before “' + ls[i].text.slice(0, 40) + '”. Tap Next line as it starts.');
        } else if (c) {
          // Live: the band plays it again; the clock goes back to the line before, so the times after it follow on.
          if (i < 0) { c.pause(); c.seek(0); setMsg('Start again: tap Song starts on beat 1.'); }
          else { if (anchor != null) c.seek(anchor); c.play(); setMsg('Tap Next line as the band reaches “' + ls[i].text.slice(0, 40) + '”.'); }
        }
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
        st.src = src; st.clock = null; stopCheck();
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
      play.onclick = function () { var c = st.clock; if (!c) return; if (c.playing()) c.pause(); else c.play(); tick(); };
      bpmIn.oninput = function () { var v = Math.round(Number(bpmIn.value)) || 0; st.bpm = v >= 30 && v <= 300 ? v : 0; st.changed = true; draw(); };
      cMinus.onclick = function () { if (st.bpm > 0) st.countBars = 1; else st.countSec = Math.max(0, st.countSec - 1); st.changed = true; draw(); };
      cPlus.onclick = function () { if (st.bpm > 0) st.countBars = 2; else st.countSec = Math.min(15, st.countSec + 1); st.changed = true; draw(); };
      cBy.onclick = function () { st.countBy = st.countBy === 'each' ? 'pulse' : 'each'; st.changed = true; draw(); };
      function settleBase() { if (st.settleBars != null) return st.settleBars; var m = mtr(), C = CLK; return C && st.bpm > 0 ? C.settleFor(60000 / (st.bpm * m.sub), m.clicks).bars : 1; }
      sMinus.onclick = function () { st.settleBars = Math.max(0, settleBase() - 1); st.changed = true; draw(); };
      sPlus.onclick = function () { st.settleBars = Math.min(4, settleBase() + 1); st.changed = true; draw(); };
      sReset.onclick = function () { st.settleBars = null; st.changed = true; draw(); };
      check.onclick = function () {
        var c = st.clock; if (!c || startAbs == null) return;
        if (st.checking) { stopCheck(); c.pause(); draw(); return; }
        st.checking = true; check.textContent = '■ Stop checking'; st.sel = null;
        c.seek(Math.max(0, startAbs - 2)); c.play(); draw(); paintLit(c.now());
      };
      saveB.onclick = function () {
        if (startAbs == null || abs.some(function (v) { return v == null; })) { setMsg('Tap Song starts and every line first.'); return; }
        var timing = Object.assign(L.mapFromTaps(startAbs, abs, st.bpm), { src: st.src, yt: st.src === 'yt' ? yt : '', by: me(), at: Date.now() });
        saveB.disabled = true; saveB.textContent = 'Saving…';
        var bpmChanged = st.bpm > 0 && st.bpm !== songBpm;
        save(song.id, doc.parts, timing, { countBars: st.countBars, countBy: mtr().compound ? st.countBy : null, countSec: st.countSec, settleBars: st.bpm > 0 ? st.settleBars : null }).then(function () {
          // A corrected BPM is the song's BPM (Stage mode's click and the setlist use it too).
          if (bpmChanged) { try { var d2 = Object.assign({}, (root.songDetails || {})[String(song.id)] || {}, { bpm: st.bpm }); root._ootSongDetailsWrite(song.id, d2); root.songDetails[String(song.id)] = d2; var lib = (root.library || []).find(function (q) { return String(q.id) === String(song.id); }); if (lib) { lib.bpm = st.bpm; if (root._saveLibrarySong) root._saveLibrarySong(lib); } var bf = document.getElementById('si-bpm'); if (bf && root.editingSongId === song.id) bf.value = String(st.bpm); } catch (e) {} }
          close();
          toast('Timing saved for ' + song.title + (bpmChanged ? ' (BPM ' + st.bpm + ')' : '') + ': in Stage mode, Start counts the band in and the line follows', 'success');
          refreshCards(song.id);
        }, function () { saveB.disabled = false; saveB.textContent = 'Save timing'; setMsg('Not saved. Check the connection and try again.'); });
      };
      function onKey(e) {
        if (!document.body.contains(ov)) return;
        var k = e.key;
        if (e.target && e.target.tagName === 'INPUT') return;
        if (ask && k !== 'Escape') return;   // answering the tempo question first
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
        if (!st.changed) return close();
        // The question sits above this full-screen view (the app's confirm is under it otherwise).
        var ac = document.getElementById('app-confirm'), z = ac ? ac.style.zIndex : '';
        if (ac) ac.style.zIndex = '100001';
        Promise.resolve(root.appConfirm ? root.appConfirm({ title: 'Discard the timing?', message: 'The times you tapped aren\'t saved.', okLabel: 'Discard', cancelLabel: 'Keep going' }) : true).then(function (ok) { if (ac) ac.style.zIndex = z; if (ok) close(); });
      }
      x.onclick = tryClose;
      document.addEventListener('keydown', onKey, true);
      st.timer = setInterval(tick, 100);
      useSource(st.src);
      return ov;
    }, function () { toast('The lyrics couldn\'t load. Check the connection and try again.', 'error'); return null; });
  }

  Object.assign(L, { get: get, cached: cached, many: many, save: save, removeFor: removeFor, card: card, openEditor: openEditor, openTiming: openTiming, previewStage: previewStage,
    _liveClock: liveClock });
})(typeof self !== 'undefined' ? self : this);
