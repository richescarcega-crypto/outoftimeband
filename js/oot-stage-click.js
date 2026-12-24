/**
 * OOT_STAGE_CLICK (STAGE-LYRICS, Rich Dec 24: "we need a metronome built with this feature so playing live, there's a
 * visual cue, two boxes flashing the bpm and an option for audio click in case someone prefers headphones").
 *
 *  - One beat clock per song: an origin (ms) and the BPM. The two boxes flash in turn on each beat, the first beat of
 *    each bar accented in gold. The lyrics' count-in and the gold line run on the same clock, so if the band follows
 *    the click, the lyrics follow the band.
 *  - The sound (for headphones) is booked ahead on the Web Audio clock (a 25 ms look-ahead loop books each click up
 *    to 120 ms early at an exact audio time), so it doesn't drift the way a timer would.
 *  - Settings on this device only: boxes on/off, sound on/off, volume, accent.
 *  - Touch first: ♩ Click is a 56 px button; nothing here needs a pedal.
 *
 * create({ bpm, beatsPerBar }) -> { start(atMs?), stop(), running(), origin(), beatMs, beatAt(now), nextBeat(now), bpm }
 * bar(clock, opts) -> { el, paint(now), toggle(on), destroy() }: ♩ Click, the two boxes, the BPM and ⚙.
 */
(function (root) {
  'use strict';
  var PREFS = 'oot_click_prefs';
  var audio = null;

  function prefs() {
    var p = {}; try { p = JSON.parse(localStorage.getItem(PREFS) || '{}') || {}; } catch (e) {}
    return { visual: p.visual !== false, sound: p.sound === true, volume: typeof p.volume === 'number' ? Math.max(0, Math.min(1, p.volume)) : 0.6, accent: p.accent !== false,
      // Get ready (STAGE-LYRICS, Rich Dec 24): time to get into playing position after Start, before the cue bar, on
      // the song's own click: whole bars at its tempo. null: automatic, the fewest whole bars lasting about 2 s.
      settleBars: typeof p.settleBars === 'number' ? Math.max(0, Math.min(4, Math.round(p.settleBars))) : null };
  }
  var SETTLE_SEC = 2;   // the automatic length, and the seconds for a song with no BPM
  /**
   * The get-ready time: whole bars (the song's own setting, else this device's, else automatic: the fewest bars that
   * last at least 2 s: 1 bar of 4/4 at 60 BPM, 2 bars at 180), or 2 seconds for a song with no BPM.
   */
  function settleFor(beatMs, clicksPerBar, songBars) {
    if (!(beatMs > 0)) return { bars: 0, ms: SETTLE_SEC * 1000, secs: SETTLE_SEC };
    var barMs = beatMs * Math.max(1, Number(clicksPerBar) || 4);
    var own = songBars != null && songBars !== '' && isFinite(Number(songBars)) ? Math.max(0, Math.min(4, Math.round(Number(songBars)))) : null;
    var dev = prefs().settleBars;
    var bars = own != null ? own : (dev != null ? dev : Math.max(1, Math.ceil(SETTLE_SEC * 1000 / barMs - 1e-6)));
    return { bars: bars, ms: bars * barMs, auto: own == null && dev == null };
  }
  /**
   * A song's meter: "4/4" (the default), 2/4, 3/4, 5/4, 6/8, 7/8, 9/8, 12/8 or any n/d. The song's BPM is the counted
   * pulse: a quarter note in n/4, an eighth in 7/8 and the other odd meters (every beat counted), and the dotted quarter
   * in 6/8, 9/8 and 12/8. Those compound meters count the big pulse by default (6/8 "1 · 2", 12/8 "1 · 2 · 3 · 4");
   * countBy "each" counts and clicks every eighth (three to the pulse) instead.
   * -> { n, d, ts, compound, pulses (counted beats a bar), sub (clicks a pulse), clicks (a bar), note (BPM's note) }
   */
  function meter(ts, countBy) {
    var m = /^\s*(\d{1,2})\s*\/\s*(1|2|4|8|16)\s*$/.exec(String(ts || ''));
    var n = m ? Number(m[1]) : 4, d = m ? Number(m[2]) : 4;
    if (n < 1 || n > 16) { n = 4; d = 4; }
    var compound = d === 8 && n >= 6 && n % 3 === 0, each = countBy === 'each';
    var pulses = compound && !each ? n / 3 : n, sub = compound && each ? 3 : 1;
    var note = compound ? '♩.' : (d === 8 ? '♪' : d === 2 ? '𝅗𝅥' : d === 16 ? '𝅘𝅥𝅯' : '♩');
    return { n: n, d: d, ts: n + '/' + d, compound: compound, pulses: pulses, sub: sub, clicks: compound && each ? n : pulses, note: note };
  }
  function savePrefs(p) { try { localStorage.setItem(PREFS, JSON.stringify(p)); } catch (e) {} }

  function ctx() {
    if (audio) return audio;
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    try { audio = new AC(); } catch (e) { audio = null; }
    return audio;
  }
  /** Called from a tap or key press (phones only start sound from one). */
  function unlock() { if (!prefs().sound) return; var a = ctx(); if (a && a.state === 'suspended') { try { a.resume(); } catch (e) {} } }

  function create(o) {
    var mt = (o && o.meter) || meter('4/4');
    var bpm = Number(o && o.bpm) || 0, per = Math.max(1, Math.min(16, Number(o && o.beatsPerBar) || mt.clicks));
    var beatMs = bpm > 0 ? 60000 / (bpm * mt.sub) : 0;   // one click (an eighth when a compound meter counts every eighth)
    var s = { origin: null, timer: null, booked: null };
    function beatAt(now) {
      if (s.origin == null || !beatMs) return null;
      var n = Math.floor((now - s.origin) / beatMs + 1e-6);
      return { n: n, inBar: ((n % per) + per) % per, phase: (now - s.origin - n * beatMs) / beatMs };
    }
    function book() {
      var p = prefs(), a = p.sound ? ctx() : null;
      if (!a || s.origin == null) return;
      var now = Date.now();
      var n = s.booked == null ? Math.ceil((now - s.origin) / beatMs - 1e-6) : s.booked + 1;
      for (; s.origin + n * beatMs <= now + 120; n++) {
        var when = a.currentTime + Math.max(0, (s.origin + n * beatMs - now) / 1000);
        var down = (((n % per) + per) % per) === 0 && p.accent;   // beat 1 of each bar
        try {
          var osc = a.createOscillator(), g = a.createGain();
          osc.frequency.value = down ? 1500 : 1000;
          g.gain.setValueAtTime(0.0001, when);
          g.gain.exponentialRampToValueAtTime(Math.max(0.001, p.volume * (down ? 1 : 0.7)), when + 0.002);
          g.gain.exponentialRampToValueAtTime(0.0001, when + 0.05);
          osc.connect(g); g.connect(a.destination);
          osc.start(when); osc.stop(when + 0.06);
        } catch (e) {}
        s.booked = n;
      }
    }
    return {
      bpm: bpm, beatMs: beatMs, beatsPerBar: per, meter: mt,
      start: function (at) {
        if (!beatMs) return;
        if (s.origin == null) { s.origin = at != null ? at : Date.now(); s.booked = null; }
        if (!s.timer) s.timer = setInterval(book, 25);
        book();
      },
      /** Beat 1 of a bar falls at `at` (a beat already on this click's grid): the cue bar starts on a bar's first beat.
       *  The tempo doesn't move; clicks already booked stay booked. */
      align: function (at) {
        if (s.origin == null) return;
        if (s.booked != null) s.booked = Math.round((s.origin + s.booked * beatMs - at) / beatMs);
        s.origin = at;
      },
      stop: function () { s.origin = null; clearInterval(s.timer); s.timer = null; s.booked = null; },
      running: function () { return s.origin != null; },
      origin: function () { return s.origin; },
      beatAt: beatAt,
      /** The first beat at or after `now` (a count-in starts there, on the click). */
      nextBeat: function (now) { if (s.origin == null) return now; var k = Math.ceil((now - s.origin) / beatMs - 1e-6); return s.origin + k * beatMs; }
    };
  }

  function css() {
    if (document.getElementById('oot-stageclick-css')) return;
    var st = document.createElement('style'); st.id = 'oot-stageclick-css';
    st.textContent = [
      '#oot-stagemode .sc-bar{display:flex;align-items:center;gap:clamp(6px,1.6vw,12px);margin-top:clamp(6px,1.2vh,12px);position:relative}',
      '#oot-stagemode .sc-bar button{min-height:56px;min-width:56px!important;padding:0 clamp(10px,2.4vw,16px);font-size:clamp(16px,3.8vw,24px);font-weight:700;border-radius:14px!important}',
      '#oot-stagemode .sc-bar .sc-go[aria-pressed="true"]{border-color:#7fe3bd!important;color:#7fe3bd!important;-webkit-text-fill-color:#7fe3bd!important}',
      '#oot-stagemode .sc-boxes{display:flex;gap:clamp(6px,1.4vw,12px)}',
      '#oot-stagemode .sc-boxes[hidden]{display:none}',
      '#oot-stagemode .sc-box{width:clamp(40px,11vw,84px);height:clamp(40px,11vw,84px);border-radius:12px;border:2px solid #2b3f66;background:#0b1424}',
      '#oot-stagemode .sc-box.on{background:#4a9eff;border-color:#8fc2ff}',
      '#oot-stagemode .sc-box.on.accent{background:#ffd84a;border-color:#fff1b0}',
      '#oot-stagemode .sc-bpm{font-size:clamp(14px,3.2vw,20px);color:#9fb3d9;white-space:nowrap}',
      '#oot-stagemode .sc-sp{flex:1}',
      '#oot-stagemode .sc-prefs{position:absolute;right:0;top:100%;z-index:5;margin-top:6px;background:#0b1424;border:1px solid #2b3f66;border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:6px;min-width:min(320px,86vw);box-shadow:0 8px 28px rgba(0,0,0,.6)}',
      '#oot-stagemode .sc-prefs label{display:flex;align-items:center;gap:12px;font-size:17px;color:#e8f0ff;min-height:56px}',
      '#oot-stagemode .sc-prefs input[type=checkbox]{width:28px;height:28px}',
      '#oot-stagemode .sc-settle{display:flex;align-items:center;gap:8px;font-size:17px;color:#e8f0ff;flex-wrap:wrap}',
      '#oot-stagemode .sc-settle-l{flex:1 1 100%}',
      '#oot-stagemode .sc-settle button{min-width:56px;min-height:56px;font-size:22px}',
      '#oot-stagemode .sc-p-settle{min-width:4em;text-align:center;font-weight:700}',
      '#oot-stagemode .sc-prefs input[type=range]{flex:1;min-height:40px}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function bar(clock, opts) {
    css();
    var el = document.createElement('div'); el.className = 'sc-bar';
    var go = document.createElement('button'); go.type = 'button'; go.className = 'sc-go'; go.textContent = '♩ Click'; go.setAttribute('aria-pressed', 'false');
    go.setAttribute('aria-label', 'Metronome at ' + clock.bpm + ' BPM');
    var boxes = document.createElement('div'); boxes.className = 'sc-boxes'; boxes.setAttribute('aria-hidden', 'true');
    var b0 = document.createElement('div'); b0.className = 'sc-box'; var b1 = document.createElement('div'); b1.className = 'sc-box';
    boxes.appendChild(b0); boxes.appendChild(b1);
    var bpm = document.createElement('span'); bpm.className = 'sc-bpm';
    var mt = clock.meter || meter('4/4');
    bpm.textContent = clock.bpm + ' BPM ' + mt.note + (mt.ts !== '4/4' ? ' · ' + mt.ts : '') + (mt.sub > 1 ? ' · every ♪' : '');
    var sp = document.createElement('span'); sp.className = 'sc-sp';
    var gear = document.createElement('button'); gear.type = 'button'; gear.className = 'sc-gear'; gear.textContent = '⚙'; gear.setAttribute('aria-label', 'Click settings');
    el.appendChild(go); el.appendChild(boxes); el.appendChild(bpm); el.appendChild(sp); el.appendChild(gear);
    var panel = null, timer = null, last = '', dead = false;
    function paint(now) {
      var on = clock.running(), pr = prefs();
      if (on) ensure();   // started from here, by Start's count-in, or before this bar was drawn
      go.setAttribute('aria-pressed', String(on));
      go.textContent = on ? '■ Click' : '♩ Click';
      boxes.hidden = !pr.visual;
      var b = on ? clock.beatAt(now == null ? Date.now() : now) : null;
      // A box lights for the first 45% of its beat, the two in turn; the first beat of each bar is gold.
      var lit = b && b.phase < 0.45 ? (b.n % 2 === 0 ? 0 : 1) : -1, acc = !!(b && b.inBar === 0 && pr.accent);
      var sig = lit + '|' + acc + '|' + (b ? b.n : '') + '|' + on;
      if (sig === last) return; last = sig;
      [b0, b1].forEach(function (x, i) { x.classList.toggle('on', i === lit); x.classList.toggle('accent', i === lit && acc); });
      boxes.setAttribute('data-beat', b ? String(b.n) : '');
    }
    function ensure() { if (!timer && !dead) timer = setInterval(function () { paint(); }, 20); }
    function toggle(on) {
      unlock();
      if (on) clock.start(); else clock.stop();
      if (opts && opts.onToggle) opts.onToggle(on);
      ensure(); last = ''; paint();
    }
    go.onclick = function (e) { e.stopPropagation(); toggle(!clock.running()); };
    gear.onclick = function (e) {
      e.stopPropagation();
      if (panel) { panel.remove(); panel = null; return; }
      var p = prefs();
      panel = document.createElement('div'); panel.className = 'sc-prefs'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Click settings');
      var row = function (label, input) { var l = document.createElement('label'); l.appendChild(input); l.appendChild(document.createTextNode(label)); panel.appendChild(l); return input; };
      var chk = function (v, cls) { var i = document.createElement('input'); i.type = 'checkbox'; i.checked = v; i.className = cls; return i; };
      var vis = row('Flashing boxes', chk(p.visual, 'sc-p-visual')), snd = row('Click sound (headphones)', chk(p.sound, 'sc-p-sound')), acc = row('Accent the first beat', chk(p.accent, 'sc-p-accent'));
      var vol = document.createElement('input'); vol.type = 'range'; vol.min = '0'; vol.max = '1'; vol.step = '0.05'; vol.value = String(p.volume); vol.className = 'sc-p-volume'; vol.setAttribute('aria-label', 'Click volume');
      var vl = document.createElement('label'); vl.appendChild(document.createTextNode('Volume')); vl.appendChild(vol); panel.appendChild(vl);
      // Time to get ready after Start, before the cue bar: this device's own setting, in bars of the song (or Auto).
      var sv = p.settleBars;   // null: Auto
      var sl = document.createElement('div'); sl.className = 'sc-settle';
      var sm = document.createElement('button'); sm.type = 'button'; sm.className = 'sc-p-settle-minus'; sm.textContent = '−'; sm.setAttribute('aria-label', 'Less time to get ready');
      var sval = document.createElement('span'); sval.className = 'sc-p-settle';
      var spl = document.createElement('button'); spl.type = 'button'; spl.className = 'sc-p-settle-plus'; spl.textContent = '+'; spl.setAttribute('aria-label', 'More time to get ready');
      var st0 = document.createElement('span'); st0.className = 'sc-settle-l'; st0.textContent = 'Time to get ready after Start';
      sl.appendChild(st0); sl.appendChild(sm); sl.appendChild(sval); sl.appendChild(spl); panel.appendChild(sl);
      var showSv = function () { sval.textContent = sv == null ? 'Auto (~2 s)' : sv === 0 ? 'None' : sv + ' bar' + (sv === 1 ? '' : 's'); sm.disabled = sv === 0; spl.disabled = sv === 4; };
      showSv();
      var save = function () { savePrefs({ visual: vis.checked, sound: snd.checked, accent: acc.checked, volume: Number(vol.value), settleBars: sv }); unlock(); last = ''; paint(); };
      // Auto sits between None and 1 bar: − from Auto is None, + from Auto is 1 bar.
      sm.onclick = function (ev) { ev.stopPropagation(); sv = sv == null ? 0 : sv === 1 ? null : Math.max(0, sv - 1); showSv(); save(); };
      spl.onclick = function (ev) { ev.stopPropagation(); sv = sv == null ? 1 : sv === 0 ? null : Math.min(4, sv + 1); showSv(); save(); };
      [vis, snd, acc, vol].forEach(function (i) { i.onchange = save; i.oninput = save; });
      panel.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); });
      el.appendChild(panel);
    };
    if (clock.running()) ensure();
    paint();
    return { el: el, paint: paint, toggle: toggle, destroy: function () { dead = true; clearInterval(timer); timer = null; if (panel) panel.remove(); } };
  }

  root.OOT_STAGE_CLICK = { create: create, bar: bar, prefs: prefs, savePrefs: savePrefs, unlock: unlock, settleFor: settleFor, meter: meter };
})(typeof self !== 'undefined' ? self : this);
