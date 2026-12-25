/**
 * OOT_STAGE_MODE (STAGE-MODE, approved plan Dec 21; Rich, Dec 22: "do a lot and do it really well", the stage part being
 * the setlist itself, big and readable). One song at a time in large type, for a phone or tablet on a mic stand:
 * swipe, tap Next / Back, or press a page-turner pedal (it sends the arrow and page keys). Set breaks get their own
 * card. The screen is kept awake while it's open (Wake Lock), where the phone allows it. It is always dark, whichever
 * theme the app is in, so it doesn't light up the stage. The place in the list is remembered on this phone for that
 * version of the setlist, so reopening it after a call or a lock goes back to the same song.
 *
 * open(opts): { key, band, gig, date, revLabel, songs:[{t,k,d,libId,divider}], lookup(song) -> { artist, key, bpm, dur,
 *   bandNote, myCue }, isDivider(song), status() -> { online, text } (SHOW-1: "Saved for tonight · no signal needed") }
 * TABLETS (SHOW-1 phase 0): on a screen at least 700 x 600 the text and buttons grow with the screen (clamp on vmin), so
 * an iPad or Android tablet on a mic stand uses its space, upright or sideways. Phones keep exactly the sizes they had.
 * items(songs, lookup, isDivider): the cards, pure (unit-tested).
 * THE SIMPLER STAGE SCREEN (Rich Dec 24, with the design team): the top bar is ✕, where you are, the click's two boxes
 * (a lyrics song) and ⋮ for Stage settings (js/oot-stage-settings.js; never mid-song). A−/A+ became a pinch: two
 * fingers anywhere resize the words ("Text 120%"), then a small pill offers "Keep this size: All songs · This song
 * only" for 5 s (after the song, if one is playing). With no choice the size stays for this song tonight. While a song
 * plays, ✕ only stops it by a 1 s hold ("Stop this song?"), and the screen-sleep note lives in Stage settings.
 */
(function (root) {
  'use strict';
  var st = null;
  function str(v) { return v == null ? '' : String(v).replace(/\s+/g, ' ').trim(); }
  function esc(s) { return str(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /** Cards in playing order: a song card per song, a break card between sets (none before the first song). Each song
   *  card knows its set, its number in the whole show, and the next song's title. */
  function items(songs, lookup, isDivider) {
    var out = [], set = '', n = 0, hasBreaks = (songs || []).some(function (s) { return isDivider(s); });
    (songs || []).forEach(function (s) {
      if (isDivider(s)) { set = str(s.t) || 'Set break'; if (n) out.push({ kind: 'break', title: set }); return; }
      n++;
      var l = (lookup ? lookup(s) : null) || {};
      out.push({ kind: 'song', num: n, set: set || (hasBreaks ? 'Set 1' : ''), title: str(s.t), artist: str(l.artist),
        key: str(s.k || l.key), bpm: l.bpm ? String(l.bpm) : '', dur: str(l.dur || s.d), note: str(l.bandNote), cue: str(l.myCue),
        ts: str(l.ts), libId: str(l.libId), lyrics: l.lyrics && (l.lyrics.parts || []).length ? l.lyrics : null });   // STAGE-LYRICS: js/oot-stage-lyrics.js
    });
    var total = n;
    out.forEach(function (it, i) {
      if (it.kind === 'song') it.total = total;
      var nx = out.slice(i + 1).filter(function (x) { return x.kind === 'song'; })[0];
      it.next = nx ? nx.title : '';
    });
    return out;
  }

  function css() {
    if (document.getElementById('oot-stagemode-css')) return;
    var s = document.createElement('style'); s.id = 'oot-stagemode-css';
    s.textContent = [
      '#oot-stagemode{position:fixed;inset:0;z-index:100000;background:#000;color:#fff;display:flex;flex-direction:column;font-family:"Exo 2",system-ui,sans-serif;touch-action:pan-y;user-select:none;-webkit-user-select:none;padding:env(safe-area-inset-top,0) env(safe-area-inset-right,0) env(safe-area-inset-bottom,0) env(safe-area-inset-left,0)}',
      '#oot-stagemode .sm-top{display:flex;align-items:center;gap:6px;padding:6px 8px;border-bottom:1px solid #1d2a44}',
      '#oot-stagemode .sm-top button{min-width:48px;min-height:48px;background:none;border:1px solid #2b3f66;border-radius:10px;color:#e8f0ff;font-size:18px}',
      '#oot-stagemode .sm-x{font-size:22px!important}',
      // Always dark: the app's light theme styles buttons in pop-ups; not here.
      'body.light #oot-stagemode button,#oot-stagemode button{background:#0b1424!important;color:#e8f0ff!important;-webkit-text-fill-color:#e8f0ff!important;box-shadow:none!important}',
      'body.light #oot-stagemode .sm-nav .sm-fwd,#oot-stagemode .sm-nav .sm-fwd{background:#13254a!important}',
      '#oot-stagemode .sm-top button:not(.sm-x){border-radius:10px!important;border:1px solid #2b3f66!important}',
      // The app turns every ✕ into its round close button (.oot-close) and lightens it in light mode; here it stays dark.
      ':root:not(#_1):not(#_2):not(#_3):not(#_4):not(#_5):not(#_6):not(#_7):not(#_8):not(#_9) #oot-stagemode button.sm-x{background:rgba(255,255,255,.14)!important;color:#fff!important;-webkit-text-fill-color:#fff!important;border:none!important}',
      '#oot-stagemode .sm-where{flex:1;min-width:0;text-align:center;font-size:16px;color:#c9d8f5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '#oot-stagemode .sm-where b{color:#ffd84a;font-weight:700}',
      // A lyrics song: the title on the left with "Song 1 of 5" under it; the boxes and ⋮ on the right.
      '#oot-stagemode.sm-lyrsong .sm-where{text-align:left;font-size:clamp(17px,4.6vw,30px);font-weight:700;color:#fff;padding-left:4px}',
      '#oot-stagemode .sm-where small{display:block;font-size:.72em;font-weight:500;color:#8a93a8}',
      '#oot-stagemode.sm-running .sm-where{font-size:clamp(15px,3.8vw,24px);color:#8a93a8;font-weight:600}',
      '#oot-stagemode.sm-running .sm-where small{display:none}',
      '#oot-stagemode .sm-bx{display:flex;align-items:center}',
      '#oot-stagemode .sm-bx:empty{display:none}',
      '#oot-stagemode.sm-running .sm-menu{display:none}',
      // Mid-song ✕ is only a hold-to-stop: dim, and a ring fills while it's held.
      '#oot-stagemode.sm-running .sm-x{opacity:.5}',
      '#oot-stagemode .sm-x{position:relative;overflow:hidden}',
      '#oot-stagemode .sm-x i{position:absolute;inset:0;border-radius:inherit;background:conic-gradient(#ff6b74 calc(var(--h,0)*1turn),transparent 0);opacity:.85;pointer-events:none}',
      '#oot-stagemode.sm-running .sm-x.holding{opacity:1}',
      // Small messages under the top bar: "Text 120%", "Hold ✕ to stop this song", "Stop this song?".
      '#oot-stagemode .sm-toast{position:absolute;left:50%;top:calc(env(safe-area-inset-top,0px) + 66px);transform:translateX(-50%);z-index:5;background:#13254a;border:1px solid #4a9eff;color:#fff;border-radius:999px;padding:8px 16px;font-size:clamp(15px,3.6vw,22px);font-weight:700;white-space:nowrap;pointer-events:none}',
      '#oot-stagemode .sm-toast[hidden]{display:none}',
      '#oot-stagemode .sm-toast.stop{background:#3a0e14;border-color:#ff6b74}',
      // After a pinch: keep the size for all songs, or this song only.
      '#oot-stagemode .sm-keep{position:absolute;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 96px);transform:translateX(-50%);z-index:6;display:flex;align-items:center;gap:8px;background:#0b1424;border:1px solid #4a9eff;border-radius:999px;padding:6px 6px 6px 14px;box-shadow:0 6px 24px rgba(0,0,0,.6);white-space:nowrap;font-size:clamp(14px,3.4vw,19px);color:#c9d8f5}',
      '#oot-stagemode .sm-keep[hidden]{display:none}',
      '#oot-stagemode .sm-keep button{min-height:44px!important;min-width:0!important;padding:0 14px;border-radius:999px!important;font-size:inherit!important;font-weight:700}',
      '#oot-stagemode .sm-keep .sm-keep-all{border-color:#4a9eff!important;background:#13254a!important}',
      '#oot-stagemode .sm-fwd small,#oot-stagemode .sm-back small{display:block;font-size:.62em;font-weight:500;color:#9fb3d9;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '#oot-stagemode.sm-lyrsong .sm-nav .sm-back{flex:0 0 auto;min-width:min(30%,150px)}',
      '#oot-stagemode .sm-body{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;padding:12px max(5vw,18px);overflow-y:auto}',
      '#oot-stagemode .sm-num{font-family:"Russo One",sans-serif;font-size:calc(20px*var(--sm-scale,1));color:#8fb4ff;letter-spacing:1px}',
      '#oot-stagemode .sm-title{font-family:"Russo One",sans-serif;font-size:calc(46px*var(--sm-scale,1));line-height:1.08;margin:4px 0 6px;overflow-wrap:anywhere}',
      '#oot-stagemode .sm-artist{font-size:calc(22px*var(--sm-scale,1));color:#c9d8f5;margin-bottom:12px}',
      '#oot-stagemode .sm-facts{display:flex;flex-wrap:wrap;gap:8px 18px;font-size:calc(26px*var(--sm-scale,1));font-weight:700}',
      '#oot-stagemode .sm-key{color:#ffd84a}',
      '#oot-stagemode .sm-facts span small{font-size:.6em;color:#9fb3d9;font-weight:400;margin-right:4px}',
      '#oot-stagemode .sm-note{margin-top:14px;font-size:calc(20px*var(--sm-scale,1));line-height:1.35;color:#e8f0ff;border-left:4px solid #4a9eff;padding-left:10px}',
      '#oot-stagemode .sm-cue{border-left-color:#ffd84a}',
      '#oot-stagemode .sm-note small{display:block;font-size:.7em;color:#9fb3d9}',
      '#oot-stagemode .sm-break{text-align:center}',
      '#oot-stagemode .sm-break .sm-title{font-size:calc(60px*var(--sm-scale,1));color:#ffd84a}',
      '#oot-stagemode .sm-next{padding:8px max(5vw,18px);font-size:18px;color:#c9d8f5;border-top:1px solid #1d2a44;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '#oot-stagemode .sm-next b{color:#fff}',
      '#oot-stagemode .sm-nav{display:flex;gap:10px;padding:8px max(5vw,18px) 12px}',
      '#oot-stagemode .sm-nav button{flex:1;min-height:64px;border-radius:14px;font-size:22px;font-weight:700;border:1px solid #2b3f66;background:#0b1424;color:#e8f0ff}',
      '#oot-stagemode .sm-nav .sm-fwd{flex:2;background:#13254a;border-color:#4a9eff}',
      '#oot-stagemode .sm-nav button:disabled{opacity:.35}',
      '#oot-stagemode .sm-draft{background:#3a2a00;color:#ffe08a;text-align:center;font-size:14px;padding:4px}',
      // SHOW-1: what's saved for the gig, under the screen line; amber with no signal.
      '#oot-stagemode .sm-saved{font-size:12.5px;color:#7fe3bd;text-align:center;padding:0 12px 6px}',
      '#oot-stagemode .sm-saved[data-online="false"]{color:#ffe08a}',
      '#oot-stagemode.sm-running .sm-saved{display:none!important}',
      // Tablets: everything grows with the screen's shorter side (820 x 1180 upright and 1180 x 820 sideways read the
      // same). The phone sizes above are the floor, so nothing is ever smaller than on a phone.
      '@media (min-width:700px) and (min-height:600px){',
      '#oot-stagemode .sm-top{padding:clamp(6px,1.2vmin,12px) clamp(8px,2vmin,20px);gap:clamp(6px,1.2vmin,12px)}',
      '#oot-stagemode .sm-top button{min-width:clamp(48px,7.4vmin,68px);min-height:clamp(48px,7.4vmin,68px);font-size:clamp(18px,2.9vmin,26px)}',
      '#oot-stagemode .sm-x{font-size:clamp(22px,3.4vmin,30px)!important}',
      '#oot-stagemode .sm-where{font-size:clamp(16px,2.7vmin,26px)}',
      '#oot-stagemode .sm-body{padding:clamp(12px,2.4vmin,28px) max(5vw,18px)}',
      '#oot-stagemode .sm-num{font-size:calc(clamp(20px,3.6vmin,38px)*var(--sm-scale,1))}',
      '#oot-stagemode .sm-title{font-size:calc(clamp(46px,11.5vmin,120px)*var(--sm-scale,1))}',
      '#oot-stagemode .sm-artist{font-size:calc(clamp(22px,4.6vmin,46px)*var(--sm-scale,1));margin-bottom:clamp(12px,2vmin,22px)}',
      '#oot-stagemode .sm-facts{font-size:calc(clamp(26px,5.6vmin,58px)*var(--sm-scale,1));gap:clamp(8px,1.4vmin,16px) clamp(18px,3.4vmin,40px)}',
      '#oot-stagemode .sm-note{margin-top:clamp(14px,2.4vmin,26px);font-size:calc(clamp(20px,4vmin,42px)*var(--sm-scale,1));border-left-width:clamp(4px,.7vmin,7px);padding-left:clamp(10px,1.8vmin,18px)}',
      '#oot-stagemode .sm-break .sm-title{font-size:calc(clamp(60px,13.5vmin,150px)*var(--sm-scale,1))}',
      '#oot-stagemode .sm-next{font-size:clamp(18px,3.1vmin,32px);padding:clamp(8px,1.4vmin,14px) max(5vw,18px)}',
      '#oot-stagemode .sm-nav{gap:clamp(10px,1.8vmin,18px);padding:clamp(8px,1.4vmin,14px) max(5vw,18px) clamp(12px,2vmin,20px)}',
      '#oot-stagemode .sm-nav button{min-height:clamp(64px,10vmin,96px);font-size:clamp(22px,3.7vmin,36px);border-radius:clamp(14px,2vmin,20px)}',
      '#oot-stagemode .sm-saved{font-size:clamp(12.5px,1.9vmin,17px)}',
      '}'
    ].join('\n');
    document.head.appendChild(s);
  }

  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; }

  function SET() { return root.OOT_STAGE_SETTINGS || null; }
  /** Keep the screen awake (Stage settings can turn it off); whether this device can is shown in Stage settings. */
  function wake() {
    if (st && SET() && !SET().prefs().awake) { try { if (st.lock) st.lock.release(); } catch (e) {} st.lock = null; st.awake = 'off'; return; }
    if (!st || !navigator.wakeLock || !navigator.wakeLock.request) { if (st) st.awake = 'no'; return; }
    navigator.wakeLock.request('screen').then(function (l) { if (!st) { try { l.release(); } catch (e) {} return; } st.lock = l; st.awake = 'yes'; },
      function () { if (st) st.awake = 'no'; });
  }
  function onVis() { if (st && !document.hidden) wake(); }
  /** The song's key for a size kept for it on this device. */
  function songKey(it) { return it && it.kind === 'song' ? String(it.libId || it.title || '').slice(0, 120) : ''; }
  function scaleFor(it) { var S2 = SET(); return S2 ? S2.size.get(songKey(it)) : (Number(store('oot_stage_scale')) || 1); }
  var toastT = null;
  function toast(text, cls) {
    var t = st && st.ov.querySelector('.sm-toast'); if (!t) return;
    t.textContent = text; t.className = 'sm-toast' + (cls ? ' ' + cls : ''); t.hidden = !text;
    clearTimeout(toastT); if (text) toastT = setTimeout(function () { if (t) t.hidden = true; }, 1800);
  }
  /** SHOW-1: the saved-for-the-gig line, repainted when the signal comes and goes. */
  function paintSaved() {
    var el = st && st.ov.querySelector('.sm-saved'); if (!el) return;
    var o = null; try { o = st.status ? st.status() : null; } catch (e) {}
    el.textContent = o && o.text ? o.text : '';
    el.setAttribute('data-online', o && o.online === false ? 'false' : 'true');
    el.style.display = o && o.text ? '' : 'none';
  }

  function go(d) {
    if (!st) return;
    var i = Math.max(0, Math.min(st.items.length - 1, st.i + d));
    if (i === st.i) return;
    st.i = i; store(st.posKey, String(i)); lyrFresh(i); paint();
  }
  /** STAGE-LYRICS: arriving at a song starts its lyrics at Ready (A−/A+ and reopening keep the place). */
  function lyrFresh(i) {
    if (root.OOT_STAGE_LYRICS) root.OOT_STAGE_LYRICS.reset(st.posKey + '#' + i);
    Object.keys(st.clocks).forEach(function (c) { st.clocks[c].stop(); });   // each song starts its own click
  }
  /** STAGE-LYRICS: the song's beat clock (the metronome, and the lyrics' count-in and timing run on it). */
  /** The song's tempo: its saved BPM, or one tapped for tonight on this device (js/oot-stage-tempo.js). */
  function bpmFor(it) {
    if (Number(it.bpm) > 0) return Number(it.bpm);
    var T = root.OOT_STAGE_TEMPO;
    return T && it.libId ? T.tonight.get(it.libId) : 0;
  }
  function clockFor(it) {
    if (!it || it.kind !== 'song' || !root.OOT_STAGE_CLICK) return null;
    var bpm = bpmFor(it); if (!(bpm > 0)) return null;
    var C = root.OOT_STAGE_CLICK, c = st.clocks[st.i];   // the song's meter: beat 1 of each bar accented (a compound meter can count every eighth)
    if (c && c.bpm === bpm) return c;
    if (c) c.stop();
    return (st.clocks[st.i] = C.create({ bpm: bpm, meter: C.meter(it.ts, it.lyrics && it.lyrics.countBy) }));
  }
  /** No saved tempo: the quiet line, with Tap tempo for tonight (never blocks Start). */
  function tempoLine(it) {
    var T = root.OOT_STAGE_TEMPO;
    if (!T || it.kind !== 'song' || Number(it.bpm) > 0) return null;
    return T.stageLine(it, function () { if (root.OOT_STAGE_LYRICS) root.OOT_STAGE_LYRICS.reset(st.posKey + '#' + st.i); paint(); });
  }
  function onKey(e) {
    if (!st) return;
    if (SET() && SET().isOpen()) return;   // Stage settings has the keys (the pedal test)
    var k = e.key;
    if (k === 'Escape' && st.lyr && st.lyr.running()) { e.preventDefault(); toast('Hold ✕ to stop this song'); return; }   // never mid-song
    // STAGE-LYRICS: on a song with lyrics the pedal moves the line, never the song (Next song stays a button).
    if (st.lyr && k !== 'Escape') { st.lyr.key(e); return; }
    if (SET() && k !== 'Escape') {   // a stomp box's learned buttons on a song card with no lyrics
      var job = SET().pedal.action(k);
      if (job === 'song') k = 'ArrowRight'; else if (job === 'go' && !/^(ArrowRight|ArrowDown|PageDown| |Enter)$/.test(k)) k = 'ArrowRight';
      else if (job === 'back' && !/^(ArrowLeft|ArrowUp|PageUp)$/.test(k)) k = 'ArrowLeft';
      else if (!job || job === 'part') return;
    }
    if (e.repeat && k !== 'Escape') { e.preventDefault(); return; }   // a held pedal moves one song, not several
    if ((k === ' ' || k === 'Enter') && e.target && e.target.tagName === 'BUTTON') return;
    if (k === 'ArrowRight' || k === 'ArrowDown' || k === 'PageDown' || k === ' ' || k === 'Enter') { e.preventDefault(); go(1); }
    else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'PageUp') { e.preventDefault(); go(-1); }
    else if (k === 'Escape') { e.preventDefault(); close(); }
  }

  function paint() {
    var it = st.items[st.i], ov = st.ov, last = st.i === st.items.length - 1;
    st.scale = scaleFor(it);
    ov.style.setProperty('--sm-scale', String(st.scale));
    var lyrSong = !!(it.kind === 'song' && it.lyrics && root.OOT_STAGE_LYRICS);
    ov.classList.toggle('sm-lyrsong', lyrSong);
    var pos = (it.set ? esc(it.set) + ' · ' : '') + 'Song ' + it.num + ' of ' + it.total;
    var where = lyrSong ? esc(it.title) + '<small>' + pos + '</small>' : it.kind === 'song' ? (it.set ? '<b>' + esc(it.set) + '</b> · ' : '') + 'Song ' + it.num + ' of ' + it.total : '<b>' + esc(it.title) + '</b>';
    ov.querySelector('.sm-where').innerHTML = where;
    var slot = ov.querySelector('.sm-bx'); slot.textContent = '';
    var body = ov.querySelector('.sm-body');
    if (st.lyr) { st.lyr.destroy(); st.lyr = null; }
    if (st.cbar) { st.cbar.destroy(); st.cbar = null; }
    if (it.kind === 'song' && it.lyrics && root.OOT_STAGE_LYRICS) {
      st.lyr = root.OOT_STAGE_LYRICS.mount(body, it, { memKey: st.posKey + '#' + st.i, ov: ov, boxSlot: slot, clock: clockFor(it), bpm: bpmFor(it), tempoLine: tempoLine(it),
        nextSong: function () { if (st.i < st.items.length - 1) go(1); }, prevSong: function () { go(-1); },
        pinching: function () { return !!(st && st.pinch); },
        onPhase: function (ph) { if (st && ph === 'done' && st.keepLater) { var kl = st.keepLater; st.keepLater = null; keepPill(kl.key, kl.v); } } });
    } else if (it.kind === 'break') {
      body.className = 'sm-body sm-break';
      body.innerHTML = '<div class="sm-num">SET BREAK</div><div class="sm-title">' + esc(it.title) + '</div>';
    } else {
      body.className = 'sm-body';
      var facts = [];
      if (it.key) facts.push('<span class="sm-key"><small>Key</small>' + esc(it.key) + '</span>');
      if (it.bpm) facts.push('<span><small>BPM</small>' + esc(it.bpm) + '</span>');
      if (it.dur) facts.push('<span><small>Length</small>' + esc(it.dur) + '</span>');
      body.innerHTML = '<div class="sm-num">' + it.num + '</div><div class="sm-title">' + esc(it.title) + '</div>' +
        (it.artist ? '<div class="sm-artist">' + esc(it.artist) + '</div>' : '') +
        (facts.length ? '<div class="sm-facts">' + facts.join('') + '</div>' : '') +
        (it.note ? '<div class="sm-note"><small>Band note</small>' + esc(it.note) + '</div>' : '') +
        (it.cue ? '<div class="sm-note sm-cue"><small>My cue (only on my phone)</small>' + esc(it.cue) + '</div>' : '');
    }
    // STAGE-LYRICS: the click (two flashing boxes, an optional sound) on every song with a BPM.
    if (!st.lyr && it.kind === 'song') { var tl = tempoLine(it); if (tl) body.appendChild(tl); }
    if (!st.lyr && clockFor(it)) { st.cbar = root.OOT_STAGE_CLICK.bar(clockFor(it)); body.appendChild(st.cbar.el); }
    body.scrollTop = 0;
    var nx = ov.querySelector('.sm-next');
    nx.innerHTML = it.next ? 'Next: <b>' + esc(it.next) + '</b>' : 'Last song of the night';
    nx.style.display = st.lyr ? 'none' : '';   // a lyrics song: the next song's name is inside the button
    ov.querySelector('.sm-back').disabled = st.i === 0;
    var fwd = ov.querySelector('.sm-fwd');
    if (st.lyr) {
      var first = st.items.filter(function (x) { return x.kind === 'song'; })[0];
      fwd.innerHTML = last ? 'Back to the start<small>' + esc(first ? first.title : '') + '</small>' : 'Next song ›' + (it.next ? '<small>' + esc(it.next) + '</small>' : '');
    } else fwd.textContent = last ? 'Back to the start' : 'Next ›';
    fwd.setAttribute('aria-label', last ? 'Back to the first song' : st.lyr ? 'Next song' + (it.next ? ': ' + it.next : '') : 'Next');
    ov.querySelector('.sm-back').textContent = '‹ Back';
    ov.querySelector('.sm-menu').hidden = false;
  }

  function open(opts) {
    close();
    var list = items(opts.songs, opts.lookup, opts.isDivider || function (s) { return !!(s && s.divider); });
    if (!list.some(function (x) { return x.kind === 'song'; })) return false;
    css();
    var ov = document.createElement('div'); ov.id = 'oot-stagemode'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Stage mode');
    ov.innerHTML = (opts.revLabel && /draft/i.test(opts.revLabel) ? '<div class="sm-draft">' + esc(opts.revLabel) + '</div>' : '') +
      '<div class="sm-top"><button type="button" class="sm-x" aria-label="Close stage mode">✕<i></i></button><div class="sm-where" aria-live="polite"></div>' +
      '<div class="sm-bx"></div><button type="button" class="sm-menu" aria-label="Stage settings">⋮</button></div>' +
      '<div class="sm-body"></div><div class="sm-next"></div>' +
      '<div class="sm-nav"><button type="button" class="sm-back">‹ Back</button><button type="button" class="sm-fwd">Next ›</button></div><div class="sm-saved" style="display:none"></div>' +
      '<div class="sm-toast" hidden aria-live="polite"></div><div class="sm-keep" hidden role="group" aria-label="Keep this size"></div>';
    document.body.appendChild(ov);
    var posKey = 'oot_stage_pos_' + str(opts.key), saved = Number(store(posKey));
    st = { ov: ov, items: list, i: saved >= 0 && saved < list.length ? saved : 0, posKey: posKey, scale: 1, clocks: {}, awake: '', status: opts.status, onClose: opts.onClose };
    holdToStop(ov.querySelector('.sm-x'));
    ov.querySelector('.sm-menu').onclick = function (e) {
      e.stopPropagation();
      if (!SET() || (st.lyr && st.lyr.running())) return;
      SET().open({ onChange: function () { if (st) { wake(); var keep = st.lyr && st.lyr.phase ? st.lyr.phase() : ''; if (keep !== 'run') paint(); } } });
    };
    ov.querySelector('.sm-back').onclick = function () { go(-1); };
    ov.querySelector('.sm-fwd').onclick = function () { if (st.i === st.items.length - 1) { st.i = 0; store(st.posKey, '0'); lyrFresh(0); paint(); } else go(1); };
    pinchAndSwipe(ov);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('visibilitychange', onVis);
    root.addEventListener('online', paintSaved); root.addEventListener('offline', paintSaved);
    paint(); wake(); paintSaved();
    return true;
  }
  /** ✕: a tap closes Stage mode between songs. While a song plays it only stops the song, by a 1 s hold. */
  function holdToStop(x) {
    var t0 = 0, raf = null, done = false;
    function off() { if (raf) cancelAnimationFrame(raf); raf = null; t0 = 0; x.classList.remove('holding'); x.style.setProperty('--h', '0'); }
    x.addEventListener('pointerdown', function (e) {
      if (!st || !st.lyr || !st.lyr.running()) return;
      e.stopPropagation(); done = false; t0 = Date.now(); x.classList.add('holding'); toast('Stop this song?', 'stop');
      var loop = function () {
        if (!t0) return;
        var p = Math.min(1, (Date.now() - t0) / 1000); x.style.setProperty('--h', p.toFixed(3));
        if (p >= 1) { done = true; off(); toast(''); if (st && st.lyr) st.lyr.stopSong(); return; }
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { x.addEventListener(ev, function () { if (t0) { off(); toast('Hold ✕ to stop this song'); } }); });
    x.onclick = function (e) {
      e.stopPropagation();
      if (done) { done = false; return; }
      if (st && st.lyr && st.lyr.running()) return;   // mid-song: only the hold
      close();
    };
  }
  /** The size choice after a pinch (5 s). No choice: this song keeps it tonight, on this device. */
  var keepT = null;
  function keepPill(key, v) {
    var box = st && st.ov.querySelector('.sm-keep'); if (!box || !SET()) return;
    box.textContent = '';
    box.appendChild(document.createTextNode('Keep this size:'));
    var all = document.createElement('button'); all.type = 'button'; all.className = 'sm-keep-all'; all.textContent = 'All songs';
    var one = document.createElement('button'); one.type = 'button'; one.className = 'sm-keep-one'; one.textContent = 'This song only';
    all.onclick = function (e) { e.stopPropagation(); SET().size.setDefault(v, key); box.hidden = true; toast('Text ' + Math.round(v * 100) + '% for all songs'); };
    one.onclick = function (e) { e.stopPropagation(); SET().size.setSong(key, v); box.hidden = true; toast('Text ' + Math.round(v * 100) + '% kept for this song'); };
    box.appendChild(all); box.appendChild(one); box.hidden = false;
    clearTimeout(keepT); keepT = setTimeout(function () { if (box) box.hidden = true; }, 5000);
  }
  /** Two fingers resize the words (never a tap or a drag); a quick sideways swipe of 50 px turns the page between
   *  songs, or moves one line in a song. */
  function pinchAndSwipe(ov) {
    var pts = {}, x0 = null, y0 = 0, t0 = 0, used = false;
    var dist = function () { var k = Object.keys(pts); if (k.length < 2) return 0; var a = pts[k[0]], b = pts[k[1]]; return Math.hypot(a.x - b.x, a.y - b.y); };
    ov.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button') || e.target.closest('#oot-stageset')) return;
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (Object.keys(pts).length === 2 && SET()) {
        var d = dist(); if (d < 20) return;
        st.pinch = { d0: d, s0: st.scale, v: st.scale, key: songKey(st.items[st.i]) }; used = true; x0 = null;
        if (st.lyr) st.lyr.cancelTouch();
        return;
      }
      if (Object.keys(pts).length === 1) { x0 = e.clientX; y0 = e.clientY; t0 = Date.now(); used = false; }
    });
    ov.addEventListener('pointermove', function (e) {
      if (!pts[e.pointerId]) return;
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (!st || !st.pinch) return;
      var S2 = SET(), v = S2.size.clamp(st.pinch.s0 * dist() / st.pinch.d0);
      if (v === st.pinch.v) return;
      st.pinch.v = v; st.scale = v;
      ov.style.setProperty('--sm-scale', String(v));
      if (st.lyr) st.lyr.relayout();
      toast('Text ' + Math.round(v * 100) + '%');
    });
    var up = function (e) {
      var was = !!pts[e.pointerId]; delete pts[e.pointerId];
      if (!st) return;
      if (st.pinch) {
        if (Object.keys(pts).length < 2) {
          var p = st.pinch; st.pinch = null;
          if (Math.abs(p.v - p.s0) >= 0.01) {
            SET().size.setTonight(p.key, p.v);   // until a choice: this song, tonight, this device
            if (st.lyr && st.lyr.running()) st.keepLater = { key: p.key, v: p.v };   // nothing pops up mid-song
            else keepPill(p.key, p.v);
          }
        }
        return;
      }
      if (!was || used || x0 == null || e.type !== 'pointerup') { if (!Object.keys(pts).length) { x0 = null; used = false; } return; }
      var dx = e.clientX - x0, dy = e.clientY - y0, quick = Date.now() - t0 < 600; x0 = null;
      if (Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy) * 1.5 && quick) {
        if (st.lyr && st.lyr.running()) st.lyr.swipe(dx < 0 ? 1 : -1);   // STAGE-LYRICS: mid-song a swipe moves lines
        else go(dx < 0 ? 1 : -1);
      }
    };
    ov.addEventListener('pointerup', up);
    ov.addEventListener('pointercancel', up);
  }
  function close() {
    if (!st) return;
    try { if (st.lock) st.lock.release(); } catch (e) {}
    if (SET()) SET().close();
    if (st.lyr) { st.lyr.destroy(); st.lyr = null; }
    if (st.cbar) { st.cbar.destroy(); st.cbar = null; }
    Object.keys(st.clocks || {}).forEach(function (c) { st.clocks[c].stop(); });
    var after = st.onClose;   // STAGE-LYRICS: the setlist redraws (its no-tempo line counts what was on stage)
    setTimeout(function () { try { if (after) after(); } catch (e) {} }, 0);
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('visibilitychange', onVis);
    root.removeEventListener('online', paintSaved); root.removeEventListener('offline', paintSaved);
    if (st.ov) st.ov.remove();
    st = null;
  }

  var api = { open: open, close: close, items: items, songKey: songKey, _state: function () { return st; } };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.OOT_STAGE_MODE = api;
})(typeof self !== 'undefined' ? self : this);
