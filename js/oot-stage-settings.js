/**
 * OOT_STAGE_SETTINGS (STAGE-LYRICS, the simpler stage screen, Rich Dec 24: "i need lyrics and click cue... the menu
 * should allow a selection between visual and audio click"; "don't need time, key, etc... unless the design team thinks
 * there's real value"). Everything set once per device moves off the stage into one screen, opened from Stage mode's
 * ⋮ at Ready (never mid-song), from the setlist's ⋮ and from Ready for the gig:
 *  - Click: Visual / Audio / Both / Off, volume, accent beat 1 (js/oot-stage-click.js keeps them).
 *  - Time to get ready after Start (1 bar unless changed; None to 4 bars).
 *  - Text size with a live preview, and Reset song sizes (sizes kept for one song after a pinch).
 *  - Pedal buttons: one pedal works with no setup; a stomp box with several buttons can teach each job its button.
 *  - Keep the screen awake, and whether this device can.
 *  - Show song info (key, tempo, time) at Ready: off by default.
 *  - Show line buttons (‹ Line, Line ›, Part ») while a song plays: off by default, for big buttons.
 * All of it on this device only (localStorage), never in the band's data, so no database rule is involved.
 *
 * Text size (Rich Dec 24: "best to show more lyrics per square inch of screen, maybe allow a pinch to increase or
 * decrease size... have a save and apply to all selection or apply to this one only"): a scale on Stage mode's type.
 *  size.get(songKey): tonight's pinch for that song, else its kept size, else this device's size.
 *  size.setDefault(v, songKey?) (All songs), size.setSong(k, v) (This song only), size.setTonight(k, v) (a pinch with
 *  no choice: this song, tonight, this device), size.resetSongs().
 *
 * Pedals (Rich Dec 24, approved: one pedal = press to Start at Ready, hold for the next song; press for the next line in
 * a song; and "i have a 5 or 6 pedal stomp"): pedal.action(key) -> 'go' | 'back' | 'song' | 'part' | null.
 *  - go: Start at Ready (on release; held: next song), the next line in a song (held: the next part).
 *  - back: back a line (held: the start of the part), Cancel before the song, the song before at Ready.
 *  - song: the next song, only between songs (never mid-song).  part: the next part, only in a song.
 *  A learned button wins; the arrows, PageUp/PageDown, Space and Enter keep their usual jobs unless a learned button
 *  took them. Any other key does nothing.
 * prefs() -> { songInfo, lineButtons, awake, full (STAGE-FULL: only the words, js/oot-stage-mode.js) };  setPrefs(change);  open(opts) / close();  isOpen().
 */
(function (root) {
  'use strict';
  var PREFS = 'oot_stage_prefs', SIZE = 'oot_stage_scale', SONGS = 'oot_stage_song_sizes', TONIGHT = 'oot_stage_tonight_sizes', KEYS = 'oot_pedal_keys';
  var MIN = 0.55, MAX = 2;   // the next lines never under 13 px on a phone (24 px × 0.55); Stage mode also floors at 13 px

  function read(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function clamp(v) { v = Number(v); return isFinite(v) && v > 0 ? Math.max(MIN, Math.min(MAX, Math.round(v * 100) / 100)) : 1; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }

  function prefs() {
    var p = read(PREFS, {}) || {};
    return { songInfo: p.songInfo === true, lineButtons: p.lineButtons === true, full: p.full === true, awake: p.awake !== false };
  }
  function setPrefs(ch) { var p = prefs(); Object.keys(ch || {}).forEach(function (k) { p[k] = ch[k]; }); write(PREFS, p); return p; }

  function tonightMap() { var t = read(TONIGHT, null); return t && t.day === today() && t.sizes ? t.sizes : {}; }
  var size = {
    MIN: MIN, MAX: MAX, clamp: clamp,
    device: function () { return clamp(Number(read(SIZE, 1)) || 1); },
    get: function (k) {
      var t = tonightMap(); if (k && t[k]) return clamp(t[k]);
      var s = read(SONGS, {}) || {}; if (k && s[k]) return clamp(s[k]);
      return size.device();
    },
    /** Where a song's size comes from: 'tonight', 'song' (kept for it) or 'device'. */
    source: function (k) { if (k && tonightMap()[k]) return 'tonight'; var s = read(SONGS, {}) || {}; return k && s[k] ? 'song' : 'device'; },
    setDefault: function (v, k) { write(SIZE, clamp(v)); if (k) { size.clearSong(k); size.clearTonight(k); } },
    setSong: function (k, v) { if (!k) return; var s = read(SONGS, {}) || {}; s[k] = clamp(v); write(SONGS, s); size.clearTonight(k); },
    setTonight: function (k, v) { if (!k) return; var t = tonightMap(); t[k] = clamp(v); write(TONIGHT, { day: today(), sizes: t }); },
    clearSong: function (k) { var s = read(SONGS, {}) || {}; if (k in s) { delete s[k]; write(SONGS, s); } },
    clearTonight: function (k) { var t = tonightMap(); if (k in t) { delete t[k]; write(TONIGHT, { day: today(), sizes: t }); } },
    songCount: function () { var s = read(SONGS, {}) || {}, all = {}; Object.keys(s).concat(Object.keys(tonightMap())).forEach(function (k) { all[k] = 1; }); return Object.keys(all).length; },
    resetSongs: function () { write(SONGS, {}); write(TONIGHT, { day: today(), sizes: {} }); }
  };

  var JOBS = ['go', 'back', 'song', 'part'];
  var DEF_GO = /^(ArrowRight|ArrowDown|PageDown| |Enter)$/, DEF_BACK = /^(ArrowLeft|ArrowUp|PageUp)$/;
  var pedal = {
    JOBS: JOBS,
    keys: function () { var k = read(KEYS, {}) || {}, o = {}; JOBS.forEach(function (j) { if (typeof k[j] === 'string' && k[j]) o[j] = k[j]; }); return o; },
    learn: function (job, key) {
      if (JOBS.indexOf(job) < 0 || !key) return;
      var k = pedal.keys();
      JOBS.forEach(function (j) { if (k[j] === key) delete k[j]; });   // one button, one job
      k[job] = key; write(KEYS, k);
    },
    clear: function (job) { var k = pedal.keys(); if (job) delete k[job]; else k = {}; write(KEYS, k); },
    action: function (key) {
      var k = pedal.keys();
      for (var i = 0; i < JOBS.length; i++) if (k[JOBS[i]] === key) return JOBS[i];
      var taken = JOBS.some(function (j) { return k[j] === key; });
      if (!taken && DEF_GO.test(key)) return 'go';
      if (!taken && DEF_BACK.test(key)) return 'back';
      return null;
    },
    name: function (key) { return key === ' ' ? 'Space' : ({ ArrowRight: '→', ArrowLeft: '←', ArrowUp: '↑', ArrowDown: '↓' })[key] || key; }
  };

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function button(cls, text, aria) { var b = el('button', cls, text); b.type = 'button'; if (aria) b.setAttribute('aria-label', aria); return b; }

  function css() {
    if (document.getElementById('oot-stageset-css')) return;
    var s = document.createElement('style'); s.id = 'oot-stageset-css';
    s.textContent = [
      // Always dark, like Stage mode itself (it opens over it, and before a show).
      '#oot-stageset{position:fixed;inset:0;z-index:100002;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;padding:12px;box-sizing:border-box;font-family:"Exo 2",system-ui,sans-serif}',
      '#oot-stageset .ss-card{background:#0b1424;color:#e8f0ff;width:100%;max-width:560px;max-height:90vh;overflow:auto;border-radius:18px;border:1px solid #2b3f66;padding:10px 16px 16px;box-shadow:0 10px 30px rgba(0,0,0,.6)}',
      '#oot-stageset .ss-head{display:flex;align-items:center;justify-content:space-between;gap:8px;position:sticky;top:-10px;background:#0b1424;padding:4px 0 6px;z-index:1}',
      '#oot-stageset .ss-head b{font:400 20px "Russo One",sans-serif;color:#ffd84a;letter-spacing:.3px}',
      '#oot-stageset button{font:inherit;cursor:pointer;color:#e8f0ff;-webkit-text-fill-color:#e8f0ff;background:#10213f;border:1px solid #2b3f66;border-radius:12px;min-height:48px;min-width:48px;box-shadow:none}',
      '#oot-stageset button:disabled{opacity:.45}',
      '#oot-stageset .ss-done{background:#13254a;border-color:#4a9eff;font-weight:700;padding:0 18px}',
      '#oot-stageset .ss-lesson{display:block;width:100%;margin-top:10px;font-weight:700;font-size:16px;text-align:left;padding:0 14px}',
      '#oot-stageset h3{margin:16px 0 6px;font:700 13px "Exo 2",sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#9fb3d9}',
      '#oot-stageset .ss-seg{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}',
      '#oot-stageset .ss-seg button{font-weight:700;font-size:16px}',
      '#oot-stageset .ss-seg button[aria-pressed="true"]{background:#2a2206;border-color:#ffd84a;color:#ffd84a;-webkit-text-fill-color:#ffd84a}',
      '#oot-stageset .ss-help{font-size:14px;color:#9fb3d9;margin:6px 0 0;line-height:1.35}',
      '#oot-stageset label.ss-row{display:flex;align-items:center;gap:12px;min-height:52px;font-size:16px}',
      '#oot-stageset label.ss-row input[type=checkbox]{width:26px;height:26px;flex:0 0 auto;accent-color:#ffd84a}',
      '#oot-stageset label.ss-row span small{display:block;color:#9fb3d9;font-size:13.5px}',
      '#oot-stageset .ss-vol{display:flex;align-items:center;gap:12px;min-height:52px;font-size:16px}',
      '#oot-stageset .ss-vol[hidden]{display:none}',
      '#oot-stageset input[type=range]{flex:1;min-height:40px;accent-color:#ffd84a}',
      '#oot-stageset .ss-step{display:flex;align-items:center;gap:10px}',
      '#oot-stageset .ss-step button{font-size:20px;font-weight:700}',
      '#oot-stageset .ss-val{min-width:5.5em;text-align:center;font-weight:700;font-size:17px}',
      '#oot-stageset .ss-prev{margin-top:8px;background:#000;border:1px solid #1d2a44;border-radius:12px;padding:10px 12px;overflow:hidden}',
      '#oot-stageset .ss-prev div{line-height:1.2;overflow-wrap:anywhere}',
      '#oot-stageset .ss-prev .c{color:#ffd84a;font-weight:700;font-size:1.2em}',
      '#oot-stageset .ss-prev .n{color:#e8f0ff;opacity:.92}',
      '#oot-stageset .ss-reset{margin-top:8px;padding:0 14px}',
      '#oot-stageset .ss-pedals{display:flex;flex-direction:column;gap:6px}',
      '#oot-stageset .ss-pd{display:flex;align-items:center;gap:8px;min-height:52px;font-size:16px}',
      '#oot-stageset .ss-pd>span{flex:1;min-width:0}',
      '#oot-stageset .ss-pd>span small{display:block;color:#9fb3d9;font-size:13.5px}',
      '#oot-stageset .ss-pd .ss-learn{padding:0 12px;font-weight:700}',
      '#oot-stageset .ss-pd.listening{outline:2px solid #ffd84a;border-radius:12px;outline-offset:2px}',
      '#oot-stageset .ss-pd .ss-learn[data-listening="true"]{background:#2a2206;border-color:#ffd84a;color:#ffd84a;-webkit-text-fill-color:#ffd84a}',
      '#oot-stageset .ss-pd .ss-unlearn{padding:0 10px;color:#9fb3d9;-webkit-text-fill-color:#9fb3d9}',
      '#oot-stageset .ss-pedal{margin-top:6px;border:1px dashed #2b3f66;border-radius:12px;padding:12px;font-size:15px;min-height:48px;color:#c9d8f5}',
      '#oot-stageset .ss-pedal.ok{border-style:solid;border-color:#7fe3bd;color:#7fe3bd}',
      '#oot-stageset .ss-awake{font-size:14px;margin:4px 0 0;color:#7fe3bd}',
      '#oot-stageset .ss-awake[data-ok="false"]{color:#ffe08a}',
      // The app's light theme restyles buttons in pop-ups; not here.
      'body.light #oot-stageset button{background:#10213f!important;color:#e8f0ff!important;-webkit-text-fill-color:#e8f0ff!important;border-color:#2b3f66!important}',
      'body.light #oot-stageset .ss-seg button[aria-pressed="true"],body.light #oot-stageset .ss-pd .ss-learn[data-listening="true"]{background:#2a2206!important;color:#ffd84a!important;-webkit-text-fill-color:#ffd84a!important;border-color:#ffd84a!important}',
      'body.light #oot-stageset .ss-done{background:#13254a!important;border-color:#4a9eff!important}'
    ].join('\n');
    document.head.appendChild(s);
  }

  var cur = null;
  function isOpen() { return !!cur; }
  function close() {
    if (!cur) return;
    var c = cur; cur = null;
    document.removeEventListener('keydown', c.onKey, true);
    c.ov.remove();
    try { if (c.onClose) c.onClose(); } catch (e) {}
  }
  /** Open the screen. opts: { onChange() (Stage mode repaints), onClose() } */
  function open(opts) {
    opts = opts || {};
    close(); css();
    var C = root.OOT_STAGE_CLICK;
    var ov = el('div'); ov.id = 'oot-stageset'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Stage settings');
    var card = el('div', 'ss-card'); ov.appendChild(card);
    var head = el('div', 'ss-head'); head.appendChild(el('b', '', 'Stage settings'));
    var done = button('ss-done', 'Done'); head.appendChild(done); card.appendChild(head);
    card.appendChild(el('div', 'ss-help', 'For this phone or tablet only. Each song\u2019s scrolling and count-in are in its Set lyrics to scroll.'));
    if (opts.lesson && opts.onLesson) {   // STAGE-TIP: the lesson, always here
      var lb = button('ss-lesson', '\u25b6 Watch the Stage mode lesson' + (opts.lesson.len ? ' \u00b7 ' + opts.lesson.len : ''));
      lb.onclick = opts.onLesson; card.appendChild(lb);
    }
    var changed = function () { try { if (opts.onChange) opts.onChange(); } catch (e) {} };

    // Click
    card.appendChild(el('h3', '', 'Click'));
    var seg = el('div', 'ss-seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Click');
    var LBL = { visual: 'Visual', audio: 'Audio', both: 'Both', off: 'Off' };
    var HELP = { visual: 'The two boxes flash on the beat. The cue and count words show on screen.',
      audio: 'A click you hear (headphones or the speaker), with the cue and count spoken on the beat: \u201cready, set, three, four\u201d, then \u201cone, two, three, four\u201d. The words show on screen too.',
      both: 'The boxes flash and you hear the click, with the cue and count spoken on the beat.',
      off: 'No click. The cue and count words still show on screen.' };
    var segHelp = el('div', 'ss-help ss-click-help');
    (C ? C.MODES : []).forEach(function (m) {
      var b = button('ss-click', LBL[m]); b.setAttribute('data-mode', m);
      b.onclick = function () { C.setPrefs({ mode: m }); C.unlock(); paintClick(); changed(); };
      seg.appendChild(b);
    });
    card.appendChild(seg); card.appendChild(segHelp);
    var volRow = el('label', 'ss-vol'); volRow.appendChild(document.createTextNode('Volume'));
    var vol = el('input', 'ss-volume'); vol.type = 'range'; vol.min = '0'; vol.max = '1'; vol.step = '0.05'; vol.setAttribute('aria-label', 'Click volume');
    volRow.appendChild(vol); card.appendChild(volRow);
    var accRow = el('label', 'ss-row'), acc = el('input', 'ss-accent'); acc.type = 'checkbox';
    accRow.appendChild(acc); accRow.appendChild(el('span', '', 'Accent the first beat of each bar')); card.appendChild(accRow);
    vol.oninput = vol.onchange = function () { C.setPrefs({ volume: Number(vol.value) }); };
    acc.onchange = function () { C.setPrefs({ accent: acc.checked }); changed(); };
    function paintClick() {
      var p = C ? C.prefs() : { mode: 'visual', volume: 0.85, accent: true, sound: false };
      seg.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-mode') === p.mode)); });
      segHelp.textContent = HELP[p.mode] || '';
      vol.value = String(p.volume); acc.checked = p.accent;
      volRow.hidden = !p.sound;
    }
    paintClick();

    // Get ready
    card.appendChild(el('h3', '', 'Time to get ready after Start'));
    var gs = el('div', 'ss-step');
    var gm = button('ss-settle-minus', '\u2212', 'Less time to get ready'), gv = el('span', 'ss-val ss-settle'), gp = button('ss-settle-plus', '+', 'More time to get ready');
    gs.appendChild(gm); gs.appendChild(gv); gs.appendChild(gp); card.appendChild(gs);
    card.appendChild(el('div', 'ss-help', 'Bars of the click in the song\u2019s time (4 clicks in 4/4, 3 in 3/4) before READY SET. A song with no tempo: 2 seconds.'));
    var sv = C ? C.prefs().settleBars : null;
    if (sv == null) sv = 1;
    function paintSettle() { gv.textContent = sv === 0 ? 'None' : sv + ' bar' + (sv === 1 ? '' : 's'); gm.disabled = sv === 0; gp.disabled = sv === 4; }
    gm.onclick = function () { sv = Math.max(0, sv - 1); C.setPrefs({ settleBars: sv }); paintSettle(); changed(); };
    gp.onclick = function () { sv = Math.min(4, sv + 1); C.setPrefs({ settleBars: sv }); paintSettle(); changed(); };
    paintSettle();

    // Count-in (STAGE-GIG-FIXES, Rich Dec 25: "The Count in is too short. it's on me too fast. ii need two more bars of
    // count in."): bars of 1 2 3 4 after READY SET, 3 unless changed. The lyrics' timing starts after it, so the words
    // still land on time.
    card.appendChild(el('h3', '', 'Count-in'));
    var cs = el('div', 'ss-step');
    var cm = button('ss-count-minus', '\u2212', 'Shorter count-in'), cv = el('span', 'ss-val ss-count'), cp = button('ss-count-plus', '+', 'Longer count-in');
    cs.appendChild(cm); cs.appendChild(cv); cs.appendChild(cp); card.appendChild(cs);
    card.appendChild(el('div', 'ss-help', 'Bars of 1 2 3 4 after READY SET, before the song. A song set to 2 bars in Set lyrics to scroll gets at least 2.'));
    var cb = C ? C.prefs().countBars : null;
    if (cb == null) cb = (root.OOT_LYRICS && root.OOT_LYRICS.COUNT_BARS) || 3;
    function paintCount() { cv.textContent = cb + ' bar' + (cb === 1 ? '' : 's'); cm.disabled = cb <= 1; cp.disabled = cb >= 4; }
    cm.onclick = function () { cb = Math.max(1, cb - 1); C.setPrefs({ countBars: cb }); paintCount(); changed(); };
    cp.onclick = function () { cb = Math.min(4, cb + 1); C.setPrefs({ countBars: cb }); paintCount(); changed(); };
    paintCount();

    // Text size
    card.appendChild(el('h3', '', 'Text size'));
    var ts = el('div', 'ss-step');
    var tm = button('ss-size-minus', 'A\u2212', 'Smaller text'), tv = el('span', 'ss-val ss-size'), tp = button('ss-size-plus', 'A+', 'Bigger text');
    ts.appendChild(tm); ts.appendChild(tv); ts.appendChild(tp); card.appendChild(ts);
    var prev = el('div', 'ss-prev'); prev.setAttribute('aria-hidden', 'true');
    prev.appendChild(el('div', 'c', 'Hold on, the tide is turning')); prev.appendChild(el('div', 'n', 'Northbound, homeward, slow'));
    card.appendChild(prev);
    card.appendChild(el('div', 'ss-help', 'In Stage mode, pinch the words with two fingers to change the size; you can keep it for all songs or one song.'));
    var reset = button('ss-reset', ''); card.appendChild(reset);
    function base() { var w = root.innerWidth || 412, h = root.innerHeight || 915; return Math.max(24, Math.min(54, Math.min(w * 0.059, h * 0.046))); }
    function paintSize() {
      var v = size.device();
      tv.textContent = Math.round(v * 100) + '%';
      prev.style.fontSize = Math.max(13, base() * v) + 'px';
      tm.disabled = v <= MIN + 1e-9; tp.disabled = v >= MAX - 1e-9;
      var n = size.songCount();
      reset.textContent = n ? 'Reset song sizes (' + n + ')' : 'Reset song sizes';
      reset.disabled = !n;
    }
    tm.onclick = function () { size.setDefault(size.device() - 0.1); paintSize(); changed(); };
    tp.onclick = function () { size.setDefault(size.device() + 0.1); paintSize(); changed(); };
    reset.onclick = function () { size.resetSongs(); paintSize(); changed(); };
    paintSize();

    // Pedal buttons
    card.appendChild(el('h3', '', 'Pedal buttons'));
    card.appendChild(el('div', 'ss-help', 'One pedal works with no setup: at Ready press to start, hold for the next song; in a song press for the next line, hold for the next part. A stomp box with more buttons: tap Set, then press the button you want.'));
    var pds = el('div', 'ss-pedals'); card.appendChild(pds);
    var PJ = { go: ['Start / next line', 'Held: next song at Ready, next part in a song'], back: ['Back a line', 'Optional. Held: start of the part; before the song: Cancel'],
      song: ['Next song', 'Optional. Only between songs'], part: ['Next part', 'Optional. Only in a song'] };
    var DEF = { go: '→ ↓ PageDown Space', back: '← ↑ PageUp', song: '', part: '' };
    var listen = null;
    var tested = el('div', 'ss-pedal', 'Press a pedal button to test it.'); tested.setAttribute('aria-live', 'polite');
    function paintPedals() {
      var k = pedal.keys();
      pds.textContent = '';
      JOBS.forEach(function (j) {
        var row = el('div', 'ss-pd' + (listen === j ? ' listening' : '')); row.setAttribute('data-job', j);
        var sp = el('span', '', PJ[j][0]);
        sp.appendChild(el('small', 'ss-pd-key', listen === j ? 'Press the button now\u2026' : k[j] ? 'Button: ' + pedal.name(k[j]) : DEF[j] ? 'Usual keys: ' + DEF[j] : 'Not set'));
        row.appendChild(sp);
        var b = button('ss-learn', listen === j ? 'Waiting' : 'Set', 'Set the button for ' + PJ[j][0]); b.setAttribute('data-listening', String(listen === j));
        b.onclick = function () { listen = listen === j ? null : j; paintPedals(); };
        row.appendChild(b);
        if (k[j]) { var x = button('ss-unlearn', 'Clear', 'Clear the button for ' + PJ[j][0]); x.onclick = function () { pedal.clear(j); paintPedals(); }; row.appendChild(x); }
        pds.appendChild(row);
      });
    }
    paintPedals();
    card.appendChild(tested);
    var onKey = function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (listen) { listen = null; paintPedals(); } else close(); return; }
      if (/^(Shift|Control|Alt|Meta|Tab|CapsLock)$/.test(e.key)) return;
      if (listen) {
        e.preventDefault(); e.stopPropagation();
        if (e.repeat) return;
        pedal.learn(listen, e.key);
        tested.className = 'ss-pedal ok'; tested.textContent = PJ[listen][0] + ': ' + pedal.name(e.key) + ' saved.';
        listen = null; paintPedals();
        try { localStorage.setItem('oot_pedal_seen', '1'); } catch (x) {}
        return;
      }
      if ((e.key === ' ' || e.key === 'Enter') && e.target && /^(BUTTON|INPUT)$/.test(e.target.tagName)) return;   // a focused control keeps its keys
      var job = pedal.action(e.key);
      e.preventDefault(); e.stopPropagation();   // nothing reaches the stage behind this screen
      if (!job || e.repeat) { if (!job) { tested.className = 'ss-pedal'; tested.textContent = pedal.name(e.key) + ' does nothing in Stage mode.'; } return; }
      try { localStorage.setItem('oot_pedal_seen', '1'); } catch (x) {}
      tested.className = 'ss-pedal ok';
      tested.textContent = pedal.name(e.key) + ' works: ' + PJ[job][0] + '.';
    };
    document.addEventListener('keydown', onKey, true);

    // Screen
    card.appendChild(el('h3', '', 'Screen'));
    var awRow = el('label', 'ss-row'), aw = el('input', 'ss-awake-on'); aw.type = 'checkbox'; aw.checked = prefs().awake;
    awRow.appendChild(aw); awRow.appendChild(el('span', '', 'Keep the screen awake in Stage mode')); card.appendChild(awRow);
    var canWake = !!(navigator.wakeLock && navigator.wakeLock.request);
    var awNote = el('div', 'ss-awake', canWake ? 'This device keeps the screen on while Stage mode is open.' : 'The screen may sleep: set it to stay on for the show.');
    awNote.setAttribute('data-ok', String(canWake));
    card.appendChild(awNote);
    aw.onchange = function () { setPrefs({ awake: aw.checked }); changed(); };
    // STAGE-FULL: an iPad or iPhone in a browser tab can only lose the browser's bars from the Home Screen.
    if (root.OOT_STAGE_MODE && root.OOT_STAGE_MODE.barsStay()) card.appendChild(el('div', 'ss-help ss-bars', 'The browser\u2019s bars stay on screen in a browser tab. To lose them, tap Share, then Add to Home Screen, and open the app from its icon.'));

    // More on the stage screen
    card.appendChild(el('h3', '', 'On the stage screen'));
    var row = function (cls, label, sub, on, key) {
      var l = el('label', 'ss-row'), i = el('input', cls); i.type = 'checkbox'; i.checked = on;
      var sp = el('span', '', label); if (sub) sp.appendChild(el('small', '', sub));
      l.appendChild(i); l.appendChild(sp); card.appendChild(l);
      i.onchange = function () { var c = {}; c[key] = i.checked; setPrefs(c); changed(); };
    };
    var p = prefs();
    row('ss-songinfo', 'Show song info (key, tempo, time)', 'At Ready, above Start.', p.songInfo, 'songInfo');
    row('ss-linebtns', 'Show line buttons', '\u2039 Line, Line \u203a and Part \u00bb under the words while a song plays.', p.lineButtons, 'lineButtons');

    done.onclick = close;
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    document.body.appendChild(ov);
    cur = { ov: ov, onKey: onKey, onClose: opts.onClose };
    try { done.focus({ preventScroll: true }); } catch (e) {}
    return true;
  }

  var api = { open: open, close: close, isOpen: isOpen, prefs: prefs, setPrefs: setPrefs, size: size, pedal: pedal };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.OOT_STAGE_SETTINGS = api;
})(typeof self !== 'undefined' ? self : this);
