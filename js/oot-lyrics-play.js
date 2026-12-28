/**
 * Practice this song, first called Play along (LYR-PLAYALONG, Rich Dec 25): what Songbook gives him at home. Open a song, press play, hear the
 * recording and watch the lyrics scroll with it.
 *
 *  - From Song details, on a song with lyrics and a YouTube recording. The recording plays in the app's own YouTube
 *    player (the one Set lyrics to scroll uses); the gold line follows the recording's time through play, pause, seek and
 *    replay, using the saved timing. A tap on a line plays from there.
 *  - No timing tapped to this recording yet: Set lyrics to scroll first (tap along once; whoever edits songs), or play with
 *    the words moving at an even pace through the recording, said plainly ("they won't match the singer exactly").
 *  - The words run a little behind or ahead of the singer (taps are often late)? Whoever edits songs taps "Words off?" and
 *    moves every line together, a quarter second at a time, while the song plays, then saves it for the band (SCROLL-SHIFT,
 *    request 497). Stage mode follows the same lines, so it moves there too.
 *  - Always dark, like Stage mode and Set lyrics to scroll. Phone: the player small at the top, the words big below.
 *    A tablet held sideways: the player and the buttons on the left, the words on the right.
 *  Pure (unit-tested): times(doc, ytId, durationSec), lineAt(times, t) and shift(timing, seconds) and oneLineUp(timing).
 */
(function (root) {
  'use strict';
  var L = root.OOT_LYRICS || (typeof require === 'function' ? require('./oot-lyrics.js') : null);

  /** Was this timing tapped along to this recording? (Not live at rehearsal, nor to another recording.) */
  function tapped(tm, yt) { return !!(tm && tm.src === 'yt' && typeof tm.start === 'number' && (!tm.yt || !yt || tm.yt === yt)); }
  /**
   * When each stage line starts, in the recording's seconds. { t: [...], synced } — synced when the timing was tapped
   * to this recording (its first downbeat is saved, so every line is that plus its offset); otherwise an even spread
   * over the recording's length (synced false), or null when the length isn't known.
   */
  function times(doc, yt, dur) {
    var n = L.lines(doc && doc.parts).length;
    if (!n) return null;
    var tm = L.timingFor(doc);
    if (tapped(tm, yt)) {
      return { t: tm.t.map(function (x) { return Math.round((tm.start + x) * 1000) / 1000; }), synced: true };
    }
    dur = Number(dur) || 0;
    if (!(dur > 0)) return null;
    var out = [];
    for (var i = 0; i < n; i++) out.push(Math.round(dur * i / n * 100) / 100);
    return { t: out, synced: false, why: tm ? (tm.src === 'live' ? 'live' : 'other') : 'none' };
  }
  /** The line being sung at the recording's time t (-1 before the first line). */
  function lineAt(ts, t) {
    var i = -1; if (!ts) return i;
    while (i + 1 < ts.length && ts[i + 1] <= t + 1e-6) i++;
    return i;
  }
  /** The timing with every line moved by d seconds (minus: earlier). The song's first beat stays; no line goes before the recording starts. */
  function shift(tm, d) {
    var r = function (x) { return Math.round(x * 100) / 100; };
    d = r(Math.max(Number(d) || 0, -(tm.start + tm.t[0])));
    var out = Object.assign({}, tm, { t: tm.t.map(function (x) { return r(x + d); }) });
    if (Array.isArray(tm.b) && tm.bpm > 0) out.b = tm.b.map(function (x) { return r(x + d * tm.bpm / 60); });
    return out;
  }
  /**
   * Every line tapped as the one after it started (the old tapping screen's gold line meant "next", Practice's means "now")?
   * Each line takes the time of the line before it. The first line's own start was never tapped: one usual line earlier,
   * never before the song's first beat.
   */
  function oneLineUp(tm) {
    var r = function (x) { return Math.round(x * 100) / 100; }, t = tm.t, gaps = [];
    for (var i = 1; i < t.length; i++) if (t[i] > t[i - 1]) gaps.push(t[i] - t[i - 1]);
    gaps.sort(function (a, b) { return a - b; });
    var first = r(Math.max(Math.min(0, t[0]), t[0] - (gaps.length ? gaps[Math.floor((gaps.length - 1) / 2)] : 0)));
    var out = Object.assign({}, tm, { t: [first].concat(t.slice(0, -1)) });
    if (Array.isArray(tm.b) && tm.bpm > 0) out.b = out.t.map(function (x) { return r(x * tm.bpm / 60); });
    return out;
  }
  function durSec(s) { var m = String(s || '').match(/^(\d{1,3}):(\d{2})$/); return m ? Number(m[1]) * 60 + Number(m[2]) : 0; }

  // ── The screen ──────────────────────────────────────────────────────────────────────────────────────────
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(cls, text, aria) { var b = el('button', cls, text); b.type = 'button'; if (aria) b.setAttribute('aria-label', aria); return b; }
  function toast(t, tone) { try { root.toast(t, { tone: tone || 'info' }); } catch (e) {} }
  function canEdit() { try { return root._ootCan ? root._ootCan('library.create') : true; } catch (e) { return false; } }
  function css() {
    if (document.getElementById('oot-playalong-css')) return;
    var s = document.createElement('style'); s.id = 'oot-playalong-css';
    s.textContent = [
      '#oot-playalong{position:fixed;inset:0;z-index:100000;background:#000;color:#fff;display:flex;flex-direction:column;font-family:"Exo 2",system-ui,sans-serif;padding:env(safe-area-inset-top,0) env(safe-area-inset-right,0) env(safe-area-inset-bottom,0) env(safe-area-inset-left,0)}',
      '#oot-playalong button{font-family:inherit;cursor:pointer;background:#0b1424!important;color:#e8f0ff!important;-webkit-text-fill-color:#e8f0ff!important;border:1px solid #2b3f66!important;border-radius:12px!important;box-shadow:none!important}',
      ':root:not(#_1):not(#_2):not(#_3):not(#_4):not(#_5):not(#_6):not(#_7):not(#_8):not(#_9) #oot-playalong button.pa-x{background:rgba(255,255,255,.14)!important;border:none!important;color:#fff!important}',
      '#oot-playalong .pa-top{display:flex;align-items:center;gap:8px;padding:6px 8px;border-bottom:1px solid #1d2a44}',
      '#oot-playalong .pa-top button{min-width:56px;min-height:56px;font-size:20px}',
      '#oot-playalong .pa-title{flex:1;min-width:0;font-size:16px;color:#c9d8f5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '#oot-playalong .pa-title b{color:#ffd84a}',
      '#oot-playalong .pa-main{flex:1;min-height:0;display:flex;flex-direction:column}',
      '#oot-playalong .pa-side{display:flex;flex-direction:column}',
      '#oot-playalong .pa-player{margin:8px max(4vw,12px) 0;aspect-ratio:16/9;max-height:26vh;align-self:center;width:min(100% - 2*max(4vw,12px),46.2vh);background:#0b1424;border-radius:10px;overflow:hidden;display:flex;align-items:center;justify-content:center;color:#9fb3d9;font-size:15px;text-align:center}',
      '#oot-playalong .pa-player iframe,#oot-playalong .pa-player > div{width:100%;height:100%}',
      '#oot-playalong .pa-note{margin:8px max(4vw,12px) 0;font-size:14px;line-height:1.4;color:#ffe08a}',
      '#oot-playalong .pa-note:empty{display:none}',
      '#oot-playalong .pa-ask{margin:10px max(4vw,12px) 0;padding:12px;border:1px solid #ffd84a;border-radius:12px;background:#1a1606;color:#f3ead0}',
      '#oot-playalong .pa-ask b{display:block;font-size:17px;color:#ffd84a}',
      '#oot-playalong .pa-ask p{margin:4px 0 0;font-size:14px;line-height:1.4;color:#e8dcb8}',
      '#oot-playalong .pa-ask-row{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}',
      '#oot-playalong .pa-ask-row button{flex:1 1 180px;min-height:56px;padding:0 14px;font-size:16px;font-weight:700}',
      '#oot-playalong .pa-ask-row .pa-settime{border-color:#ffd84a!important;color:#ffd84a!important;-webkit-text-fill-color:#ffd84a!important}',
      '#oot-playalong .pa-list{flex:1;min-height:0;overflow-y:auto;position:relative;margin:8px 0 0;padding:0 max(5vw,14px) 45vh;scroll-behavior:smooth}',
      '#oot-playalong .pa-part{font-family:"Russo One",sans-serif;font-size:clamp(11px,2.6vw,15px);letter-spacing:1.5px;color:#8fb4ff;padding:14px 0 2px;text-transform:uppercase}',
      '#oot-playalong .pa-line{font-size:clamp(22px,6.2vw,46px);line-height:1.25;font-weight:600;color:#8d9cb8;padding:6px 0 6px 12px;border-left:6px solid transparent;overflow-wrap:anywhere;cursor:pointer;transition:color .15s}',
      '#oot-playalong .pa-line.inst{font-style:italic;font-weight:400}',
      '#oot-playalong .pa-line.done{color:#5f6d88}',
      '#oot-playalong .pa-line.cur{color:#ffd84a;font-weight:800;border-left-color:#ffd84a}',
      '#oot-playalong .pa-line.soon{color:#e8f0ff}',
      '#oot-playalong .pa-nav{display:flex;gap:8px;padding:8px max(4vw,12px) 10px}',
      '#oot-playalong .pa-nav button{min-height:clamp(60px,9vmin,88px);font-size:clamp(17px,4.2vw,26px);font-weight:700}',
      '#oot-playalong .pa-restart{flex:1}',
      '#oot-playalong .pa-play{flex:2.2;background:#13254a!important;border-color:#ffd84a!important;color:#ffd84a!important;-webkit-text-fill-color:#ffd84a!important}',
      '#oot-playalong .pa-play:disabled,#oot-playalong .pa-restart:disabled{opacity:.45}',
      '#oot-playalong .pa-time{font-variant-numeric:tabular-nums;color:#9fb3d9;font-size:14px;text-align:center;padding:4px 0 0}',
      '#oot-playalong .pa-off{align-self:center;min-height:44px;padding:0 12px;font-size:14px;background:none!important;border:none!important;color:#9fc0ff!important;-webkit-text-fill-color:#9fc0ff!important;text-decoration:underline;text-underline-offset:3px}',
      '#oot-playalong .pa-move{margin:8px max(4vw,12px) 0;padding:10px;border:1px solid #2b3f66;border-radius:12px;background:#0b1424}',
      '#oot-playalong .pa-move[hidden],#oot-playalong .pa-off[hidden]{display:none}',
      '#oot-playalong .pa-move-say{font-size:14px;line-height:1.4;color:#c9d8f5;text-align:center}',
      '#oot-playalong .pa-move-row{display:flex;gap:8px;margin-top:8px}',
      '#oot-playalong .pa-move-row button{flex:1;min-height:52px;font-size:16px;font-weight:700}',
      '#oot-playalong .pa-line{width:100%;min-height:48px;margin-top:8px;font-size:15px}',
      '#oot-playalong .pa-line[hidden]{display:none}',
      '#oot-playalong .pa-move-save{border-color:#ffd84a!important;color:#ffd84a!important;-webkit-text-fill-color:#ffd84a!important}',
      '#oot-playalong .pa-move-row button:disabled{opacity:.45}',
      '@media (min-width:900px) and (orientation:landscape){#oot-playalong .pa-main{flex-direction:row}#oot-playalong .pa-side{flex:0 0 42%;justify-content:flex-start}#oot-playalong .pa-player{max-height:none;width:auto;align-self:stretch}#oot-playalong .pa-list{padding-top:8px}}'
    ].join('\n');
    document.head.appendChild(s);
  }

  function open(song) {
    css();
    var old = document.getElementById('oot-playalong'); if (old) old.remove();
    var yt = L._ytIdFor ? L._ytIdFor(song) : '';
    if (!yt) { toast('Save the song\'s YouTube link in Song details first'); return Promise.resolve(null); }
    return L.get(song.id).then(function (doc) {
      if (!doc) { toast('Add the lyrics first'); return null; }
      var det = (root.songDetails || {})[String(song.id)] || {};
      var ls = L.lines(doc.parts), n = ls.length;
      var st = { clock: null, player: null, ts: times(doc, yt, 0), off: 0, line: false, saving: false, even: false, cur: -2, timer: null };

      var ov = el('div'); ov.id = 'oot-playalong'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Practice this song');
      var top = el('div', 'pa-top');
      var x = btn('pa-x', '✕', 'Close practice');
      var tt = el('div', 'pa-title'); tt.appendChild(el('b', '', 'Practice')); tt.appendChild(document.createTextNode(' · ' + song.title));
      top.appendChild(x); top.appendChild(tt); ov.appendChild(top);
      var main = el('div', 'pa-main'), side = el('div', 'pa-side');
      var player = el('div', 'pa-player', 'Loading the recording…'); side.appendChild(player);
      var note = el('div', 'pa-note'); note.setAttribute('aria-live', 'polite'); side.appendChild(note);
      var ask = el('div', 'pa-ask'); ask.hidden = true; side.appendChild(ask);
      var time = el('div', 'pa-time'); side.appendChild(time);
      // SCROLL-SHIFT: one quiet link; the buttons show only when it's tapped.
      var offB = btn('pa-off', 'Words off? Move them'), move = el('div', 'pa-move'), moveSay = el('div', 'pa-move-say'), moveRow = el('div', 'pa-move-row');
      var earlier = btn('pa-earlier', '‹ Earlier', 'Move the words a quarter second earlier'), keep = btn('pa-move-save', 'Save'), later = btn('pa-later', 'Later ›', 'Move the words a quarter second later');
      offB.hidden = !(st.ts && st.ts.synced && canEdit()); move.hidden = true; moveSay.setAttribute('aria-live', 'polite');
      moveRow.appendChild(earlier); moveRow.appendChild(keep); moveRow.appendChild(later); move.appendChild(moveSay); move.appendChild(moveRow);
      var lineB = btn('pa-line', 'One line late? Fix it'); move.appendChild(lineB); lineB.hidden = !(doc.timing && doc.timing.t.length > 1);
      side.appendChild(offB); side.appendChild(move);
      var nav = el('div', 'pa-nav');
      var restart = btn('pa-restart', '↺ Start over'), play = btn('pa-play', '▶ Play');
      restart.disabled = play.disabled = true;
      nav.appendChild(restart); nav.appendChild(play); side.appendChild(nav);
      var list = el('div', 'pa-list'); list.setAttribute('aria-label', 'Lyrics');
      main.appendChild(side); main.appendChild(list); ov.appendChild(main);
      document.body.appendChild(ov);

      var lastPart = -1, rows = [];
      ls.forEach(function (l, i) {
        if (l.part !== lastPart) { lastPart = l.part; list.appendChild(el('div', 'pa-part', l.label)); }
        var r = el('div', 'pa-line' + (l.inst ? ' inst' : ''), l.inst ? '♪ ' + l.text : l.text);
        r.setAttribute('data-i', String(i));
        r.onclick = function () { jump(i); };
        list.appendChild(r); rows.push(r);
      });

      function noteFor() {
        if (!st.ts) return '';
        if (st.ts.synced) return '';
        var why = st.ts.why === 'live' ? 'These lyrics were set to scroll live at rehearsal, not to this recording, so ' : (st.ts.why === 'other' ? 'These lyrics were set to scroll with another recording, so ' : 'Not set to scroll yet, so ');
        return why + 'the words move at an even pace through the recording. They won\'t match the singer exactly.' + (canEdit() ? ' Set them to scroll once to make them follow.' : '');
      }
      function drawMove() {
        var a = Math.abs(st.off);
        lineB.textContent = st.line ? 'Undo: one line up' : 'One line late? Fix it'; lineB.disabled = st.saving;
        moveSay.textContent = st.line ? 'Every line moved up by one' + (a ? ', and ' + String(a) + ' s ' + (st.off < 0 ? 'earlier' : 'later') : '') + '. Check the first line, then Save.' : !a ? 'Words behind the singer? Tap Earlier. Ahead? Tap Later.'
          : 'Every line ' + String(a) + ' second' + (a === 1 ? '' : 's') + (st.off < 0 ? ' earlier' : ' later');
        keep.disabled = !(a || st.line) || st.saving; keep.textContent = st.saving ? 'Saving…' : 'Save';
        earlier.disabled = st.saving || st.ts.t[0] <= 0; later.disabled = st.saving;
      }
      function moved(tm) { return shift(st.line ? oneLineUp(tm) : tm, st.off); }
      function moveBy(d) {
        st.off = Math.round((st.off + d) * 100) / 100;
        st.ts = times(Object.assign({}, doc, { timing: moved(doc.timing) }), yt, 0);
        drawMove(); paint(true);
      }
      offB.onclick = function () { offB.hidden = true; move.hidden = false; drawMove(); };
      earlier.onclick = function () { moveBy(-0.25); };
      later.onclick = function () { moveBy(0.25); };
      lineB.onclick = function () { st.line = !st.line; moveBy(0); };
      keep.onclick = function () {
        st.saving = true; drawMove();
        // Read again first: a bandmate may have changed the words or tapped the song again meanwhile.
        L.get(song.id, true).then(function (now) {
          var tm = L.timingFor(now);
          if (!tm || tm.at !== doc.timing.at || JSON.stringify(now.parts) !== JSON.stringify(doc.parts)) { st.saving = false; drawMove(); toast('A bandmate just changed these lyrics. Close Practice and open it again.', 'error'); return; }
          var by = root.ME != null ? String(root.ME) : '';
          return L.save(song.id, now.parts, Object.assign(moved(tm), { by: by, at: Date.now() }), { countBars: now.countBars, countBy: now.countBy, countSec: now.countSec, settleBars: now.settleBars }).then(function (d) {
            doc = d; st.off = 0; st.line = false; st.saving = false; st.ts = times(doc, yt, 0);
            move.hidden = true; offB.hidden = false; paint(true);
            toast('Saved. The words moved for the whole band, in Practice and Stage mode.', 'success');
          });
        }).catch(function () { st.saving = false; drawMove(); toast('Not saved. Check the connection and try again.', 'error'); });
      };
      function askFirst() {
        ask.textContent = '';
        ask.appendChild(el('b', '', 'These lyrics aren\'t set to scroll with this recording yet'));
        ask.appendChild(el('p', '', canEdit() ? 'Tap along once and the gold line follows the singer from then on, here and in Stage mode. Or play now with the words moving at an even pace: they won\'t match exactly.'
          : 'Whoever edits songs can set them to scroll once. Until then the words move at an even pace through the recording: they won\'t match the singer exactly.'));
        var row = el('div', 'pa-ask-row');
        if (canEdit() && L.openTiming) {
          var setT = btn('pa-settime', '⏱ Set lyrics to scroll');
          setT.onclick = function () { close(); L.openTiming(song); };
          row.appendChild(setT);
        }
        var even = btn('pa-even', '▶ Play with even scrolling');
        even.onclick = function () { ask.hidden = true; st.even = true; useEven(); if (st.clock) st.clock.play(); };
        row.appendChild(even);
        ask.appendChild(row);
        ask.hidden = false;
      }
      function useEven() {
        var d = 0; try { d = Number(st.player && st.player.getDuration && st.player.getDuration()) || 0; } catch (e) {}
        if (!(d > 0)) d = durSec(det.dur || song.dur);
        st.ts = times(doc, yt, d || 180);
        note.textContent = noteFor() + (d ? '' : ' (The recording\'s length isn\'t known yet, so it\'s a guess.)');
        paint(true);
      }
      function paint(force) {
        var c = st.clock, t = c ? c.now() : 0;
        play.textContent = c && c.playing() ? '❚❚ Pause' : '▶ Play';
        time.textContent = L.fmtTime(t).replace(/\.\d+$/, '');
        var i = st.ts ? lineAt(st.ts.t, t) : -1;
        if (i === st.cur && !force) return;
        st.cur = i;
        rows.forEach(function (r, k) { r.classList.toggle('cur', k === i); r.classList.toggle('done', k < i); r.classList.toggle('soon', k === i + 1 || (i < 0 && k === 0)); });
        ov.setAttribute('data-line', String(i));
        var target = rows[Math.max(0, i)];
        // The words start right at the top; then the line being sung stays a quarter of the way down, with what's coming under it.
        if (target) list.scrollTop = i < 1 ? 0 : Math.max(0, target.offsetTop - list.clientHeight / 4);
      }
      function jump(i) {
        if (!st.clock || !st.ts) return;
        st.clock.seek(Math.max(0, st.ts.t[i] - (st.ts.synced ? 0.4 : 0)));
        st.clock.play(); paint(true);
      }
      function ready(p) {
        st.player = p;
        st.clock = {
          now: function () { try { return Number(p.getCurrentTime()) || 0; } catch (e) { return 0; } },
          playing: function () { try { return p.getPlayerState() === 1; } catch (e) { return false; } },
          play: function () { try { p.playVideo(); } catch (e) {} },
          pause: function () { try { p.pauseVideo(); } catch (e) {} },
          seek: function (s) { try { p.seekTo(Math.max(0, s), true); } catch (e) {} },
          destroy: function () { try { p.destroy(); } catch (e) {} }
        };
        restart.disabled = play.disabled = false;
        if (!st.ts) askFirst();
        paint(true);
      }
      (L._ytApi ? L._ytApi() : Promise.reject(new Error('no-yt'))).then(function (YT) {
        if (!document.body.contains(ov)) return;
        player.textContent = '';
        var holder = el('div', 'pa-yt'); player.appendChild(holder);
        var p = new YT.Player(holder, { videoId: yt, playerVars: { playsinline: 1, rel: 0, modestbranding: 1 }, events: { onReady: function () { ready(p); } } });
      }, function () {
        if (!document.body.contains(ov)) return;
        player.textContent = 'The recording couldn\'t load here (no signal?). Try again with a connection.';
      });
      note.textContent = noteFor();

      play.onclick = function () {
        var c = st.clock; if (!c) return;
        if (!st.ts) { askFirst(); return; }
        if (c.playing()) c.pause(); else c.play();
        paint(true);
      };
      restart.onclick = function () { var c = st.clock; if (!c) return; c.seek(0); if (st.ts) c.play(); paint(true); };
      function onKey(e) {
        if (!document.body.contains(ov)) return;
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); tryClose(); }
        else if (e.key === ' ' && !(e.target && /^(BUTTON|INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName))) { e.preventDefault(); play.onclick(); }
      }
      function close() {
        clearInterval(st.timer); document.removeEventListener('keydown', onKey, true);
        if (st.clock && st.clock.destroy) st.clock.destroy();
        ov.remove();
      }
      function tryClose() {
        if (!(st.off || st.line) || st.saving || !root._ootDiscardPrompt) return close();
        // The question sits above this full-screen view (the app's confirm is under it otherwise).
        var ac = document.getElementById('app-confirm'), z = ac ? ac.style.zIndex : '';
        if (ac && ac.style.display === 'flex') return;
        if (ac) ac.style.zIndex = '100001';
        root._ootDiscardPrompt('You moved the words but haven\'t saved it.').then(function (ok) { if (ac) ac.style.zIndex = z; if (ok) close(); });
      }
      x.onclick = tryClose;
      document.addEventListener('keydown', onKey, true);
      st.timer = setInterval(function () { if (!document.body.contains(ov)) { clearInterval(st.timer); return; } paint(false); }, 150);
      paint(true);
      return ov;
    }, function () { toast('The lyrics couldn\'t load. Check the connection and try again.', 'error'); return null; });
  }

  var api = { times: times, lineAt: lineAt, shift: shift, oneLineUp: oneLineUp, open: open };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.OOT_LYRICS_PLAY = api; if (root.OOT_LYRICS) { root.OOT_LYRICS.openPlayAlong = open; root.OOT_LYRICS.tappedTo = function (doc, yt) { return tapped(L.timingFor(doc), yt); }; } }
})(typeof self !== 'undefined' ? self : this);
