/**
 * OOT_STAGE_CLICK (STAGE-LYRICS, Rich Dec 24: "we need a metronome built with this feature so playing live, there's a
 * visual cue, two boxes flashing the bpm and an option for audio click in case someone prefers headphones").
 *
 *  - One beat clock per song: an origin (ms) and the BPM. The two boxes flash in turn on each beat, the first beat of
 *    each bar accented in gold. The lyrics' count-in and the gold line run on the same clock, so if the band follows
 *    the click, the lyrics follow the band.
 *  - The sound (for headphones or the phone's speaker) is booked ahead on the Web Audio clock (a 25 ms look-ahead loop
 *    books each click up to 120 ms early at an exact audio time), so it doesn't drift the way a timer would. With the
 *    click set to Audio or Both, the cue bar and the count-in are spoken on their beats too ("ready", "set", "three",
 *    "four", then "one" … "four"; js/oot-stage-voice.js), booked the same way; a pitched tone stands in for a word that
 *    hasn't loaded (lower for the cue, higher for the count, beat 1 accented).
 *  - Settings on this device only (Stage settings, js/oot-stage-settings.js): the click Visual / Audio / Both / Off,
 *    volume, accent, and the time to get ready after Start (1 bar of the song's meter unless changed).
 *
 *  - The flashes (STAGE-FLASH, Dec 31: "it's not alternating sides properly... sometimes one side keeps flashing"): they
 *    were painted by a 20 ms timer, and a page busy for a quarter of a second skipped one whole. Now each side's flashes
 *    are one repeating animation set going once from the click's time, which the browser runs apart from the page's own
 *    work. The sides take turns from Start to the end of the song, whatever the meter and wherever the bar starts again.
 *
 * now(): ms, the time every method here takes and gives. The phone's own clock being changed doesn't move it.
 * create({ bpm, meter }) -> { start(atMs?), align(at), last(from, to), say(words), stop(), running(), origin(), beatMs,
 *   beatAt(now), nextBeat(now), bpm }
 * boxes(clock) -> { el, paint(), split(left, right), destroy() }: the two boxes only; split() puts them in Stage
 *   mode's two top corners on a lyrics song (STAGE-GIG-FIXES).
 * showing(): what the running click's boxes should show now, "G." (left, gold), ".B" (right, blue), "g"/"L" the last
 *   count-in bar's greens (beat 1, the others): for the tests.
 * bar(clock) -> { el, paint(now), toggle(on), destroy() }: ♩ Click and the two boxes (a song card with no lyrics).
 * log: every sound booked ({ type: click|voice|tone, at (ms), when, ctxAt, word, n }), newest last, for the proof.
 */
(function (root) {
  'use strict';
  var PREFS = 'oot_click_prefs';
  var audio = null;

  var MODES = { visual: [true, false], audio: [false, true], both: [true, true], off: [false, false] };
  function prefs() {
    var p = {}; try { p = JSON.parse(localStorage.getItem(PREFS) || '{}') || {}; } catch (e) {}
    // The click: Visual (the boxes), Audio (the sound, and the spoken cue and count), Both or Off. Older saved
    // settings had two switches (visual, sound); they read as the same choice.
    var mode = MODES[p.mode] ? p.mode : (p.visual === false ? (p.sound === true ? 'audio' : 'off') : (p.sound === true ? 'both' : 'visual'));
    return { mode: mode, visual: MODES[mode][0], sound: MODES[mode][1],
      volume: typeof p.volume === 'number' ? Math.max(0, Math.min(1, p.volume)) : 0.85, accent: p.accent !== false,
      // Get ready (Rich Dec 24: "tapping start should start the click... for a beat of 4 or whatever the Time is"):
      // whole bars of the click at the song's tempo after Start, before the cue bar. null: the default, 1 bar.
      settleBars: typeof p.settleBars === 'number' ? Math.max(0, Math.min(4, Math.round(p.settleBars))) : null,
      // STAGE-GIG-FIXES (Rich Dec 25: "i need two more bars of count in"): bars of count-in after READY SET, 1 to 8.
      // null: the default, 3 bars (js/oot-lyrics.js countIn).
      countBars: typeof p.countBars === 'number' ? Math.max(1, Math.min(8, Math.round(p.countBars))) : null };
  }
  function setPrefs(ch) {
    var p = prefs(), o = { mode: p.mode, volume: p.volume, accent: p.accent, settleBars: p.settleBars, countBars: p.countBars };
    Object.keys(ch || {}).forEach(function (k) { o[k] = ch[k]; });
    savePrefs(o);
    return prefs();
  }
  var SETTLE_SEC = 2;   // the seconds for a song with no BPM
  /**
   * The get-ready time: whole bars (the song's own setting, else this device's, else 1 bar: 4 clicks in 4/4, 3 in 3/4,
   * 2 big pulses in 6/8), or 2 seconds for a song with no BPM.
   */
  function settleFor(beatMs, clicksPerBar, songBars) {
    if (!(beatMs > 0)) return { bars: 0, ms: SETTLE_SEC * 1000, secs: SETTLE_SEC };
    var barMs = beatMs * Math.max(1, Number(clicksPerBar) || 4);
    var own = songBars != null && songBars !== '' && isFinite(Number(songBars)) ? Math.max(0, Math.min(4, Math.round(Number(songBars)))) : null;
    var dev = prefs().settleBars;
    var bars = own != null ? own : (dev != null ? dev : 1);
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
  function savePrefs(p) { try { localStorage.setItem(PREFS, JSON.stringify(p)); } catch (e) {} pairs.forEach(function (b) { b.sync(); }); }

  // One time for the click, the flashes and the words (js/oot-stage-lyrics.js reads it too).
  var live = [], pairs = [];   // the clocks running now; the pairs of boxes on screen
  function perf() { return root.performance && root.performance.now ? root.performance.now() : Date.now(); }
  var epoch = Date.now() - perf();
  function now() { return perf() + epoch; }
  /** Between songs only: read the same as the phone's clock. */
  function sync() { if (!live.length) epoch = Date.now() - perf(); }
  // Locked mid-song: some phones stop this timer while they sleep. The band played on, so the time asleep is added back.
  if (root.document && document.addEventListener) {
    var hid = null;
    document.addEventListener('visibilitychange', function () {
      var d = Date.now() - now();
      if (document.hidden) { hid = d; return; }
      if (hid != null && d - hid > 300) epoch += d - hid;
      hid = null;
      pairs.forEach(function (b) { b.sync(true); });
    });
  }

  function ctx() {
    if (audio) return audio;
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    try { audio = new AC(); } catch (e) { audio = null; }
    return audio;
  }
  /** Called from a tap or key press (phones only start sound from one). Loads the spoken words too. */
  function unlock() {
    if (!prefs().sound) return;
    var a = ctx(); if (!a) return;
    if (a.state === 'suspended') { try { a.resume(); } catch (e) {} }
    if (root.OOT_STAGE_VOICE) root.OOT_STAGE_VOICE.load(a);
    else if (root._ootLater) root._ootLater().then(function () { if (root.OOT_STAGE_VOICE) root.OOT_STAGE_VOICE.load(a); });   // still on its way (js/oot-later.js)
  }
  var log = [];
  function note(o) { log.push(o); if (log.length > 400) log.splice(0, log.length - 400); }
  /** A short click or tone at an audio time. */
  function beep(a, when, freq, gain, len) {
    var osc = a.createOscillator(), g = a.createGain();
    osc.type = 'square'; osc.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, gain), when + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, when + len);
    osc.connect(g); g.connect(a.destination);
    osc.start(when); osc.stop(when + len + 0.01);
  }

  function create(o) {
    var mt = (o && o.meter) || meter('4/4');
    var bpm = Number(o && o.bpm) || 0, per = Math.max(1, Math.min(16, Number(o && o.beatsPerBar) || mt.clicks));
    var beatMs = bpm > 0 ? 60000 / (bpm * mt.sub) : 0;   // one click (an eighth when a compound meter counts every eighth)
    var s = { origin: null, timer: null, booked: null, words: [], side: 0, last: null };
    function beatAt(now) {
      if (s.origin == null || !beatMs) return null;
      var n = Math.floor((now - s.origin) / beatMs + 1e-6);
      return { n: n, inBar: ((n % per) + per) % per, side: (((n + s.side) % 2) + 2) % 2, phase: (now - s.origin - n * beatMs) / beatMs };
    }
    function book() {
      var p = prefs(), a = p.sound ? ctx() : null;
      if (!a || s.origin == null) return;
      var t0 = now(), V = root.OOT_STAGE_VOICE, ct = a.currentTime;   // one reading of each clock per pass
      var at = function (ms) { return ct + Math.max(0, (ms - t0) / 1000); };
      // The spoken cue and count words first, so a click on the same beat can step back under the word.
      var spoken = {};
      while (s.words.length && s.words[0].at <= t0 + 120) {
        var w = s.words.shift();
        if (w.at < t0 - 40) continue;   // too late to say on its beat (the screen was asleep): skip it
        var when = at(w.at), v = V && V.get(w.word);
        try {
          if (v) {
            var src = a.createBufferSource(), g = a.createGain();
            src.buffer = v.buf; g.gain.value = Math.min(1.4, p.volume * 1.5);
            src.connect(g); g.connect(a.destination); src.start(when, v.off);
            note({ type: 'voice', word: w.word, at: w.at, when: when, ctxAt: ct, now: t0 });
          } else {
            beep(a, when, w.kind === 'count' ? (w.down ? 1760 : 1320) : 660, p.volume * 0.55, 0.12);
            note({ type: 'tone', word: w.word, at: w.at, when: when, ctxAt: ct, now: t0 });
          }
        } catch (e) {}
        spoken[Math.round(w.at)] = true;
      }
      var n = s.booked == null ? Math.ceil((t0 - s.origin) / beatMs - 1e-6) : s.booked + 1;
      for (; s.origin + n * beatMs <= t0 + 120; n++) {
        var t = s.origin + n * beatMs, down = (((n % per) + per) % per) === 0 && p.accent;   // beat 1 of each bar
        try {
          beep(a, at(t), down ? 1500 : 1000, p.volume * (down ? 0.42 : 0.3) * (spoken[Math.round(t)] ? 0.4 : 1), 0.05);
          note({ type: 'click', n: n, down: down, at: t, when: at(t), ctxAt: ct, now: t0 });
        } catch (e) {}
        s.booked = n;
      }
    }
    var told = function () { pairs.forEach(function (b) { if (b.clock === self) b.sync(); }); };
    var self = {
      bpm: bpm, beatMs: beatMs, beatsPerBar: per, meter: mt,
      start: function (at) {
        if (!beatMs) return;
        if (s.origin == null) { if (at == null) { sync(); at = now(); } s.origin = at; s.booked = null; s.side = 0; s.last = null; if (live.indexOf(self) < 0) live.push(self); told(); }
        if (!s.timer) s.timer = setInterval(book, 25);
        book();
      },
      /** Beat 1 of a bar falls at `at` (a beat already on this click's grid): the cue bar starts on a bar's first beat.
       *  The tempo doesn't move; clicks already booked stay booked. */
      align: function (at) {
        if (s.origin == null) return;
        if (s.booked != null) s.booked = Math.round((s.origin + s.booked * beatMs - at) / beatMs);
        s.side += Math.round((at - s.origin) / beatMs);   // the sides go on taking turns
        s.origin = at; told();
      },
      /** The count-in's last bar, from `from` to `to`: its flashes are green (STAGE-LAST-BAR). */
      last: function (from, to) { s.last = to > from ? { from: from, to: to } : null; told(); },
      plan: function () { return s.origin == null ? null : { origin: s.origin, side: s.side, last: s.last }; },
      /** The spoken cue and count: [{ at (ms, on a beat), word ("READY", "1"…), kind: cue|count, down }]. Booked with
       *  the clicks, only when the click is set to Audio or Both. Replaces any words still to come. */
      say: function (list) { s.words = (list || []).slice().sort(function (x, y) { return x.at - y.at; }); book(); },
      stop: function () { s.origin = null; clearInterval(s.timer); s.timer = null; s.booked = null; s.words = []; s.last = null; var i = live.indexOf(self); if (i >= 0) live.splice(i, 1); told(); },
      running: function () { return s.origin != null; },
      origin: function () { return s.origin; },
      beatAt: beatAt,
      /** The first beat at or after `now` (a count-in starts there, on the click). */
      nextBeat: function (now) { if (s.origin == null) return now; var k = Math.ceil((now - s.origin) / beatMs - 1e-6); return s.origin + k * beatMs; }
    };
    return self;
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
      '#oot-stagemode .sc-box{position:relative}',
      '#oot-stagemode .sc-box i{position:absolute;inset:-2px;border-radius:inherit;border:2px solid #8fc2ff;background:#4a9eff;box-sizing:border-box;opacity:0;will-change:opacity;pointer-events:none}',
      '#oot-stagemode .sc-box i.accent{background:#ffd84a;border-color:#fff1b0}',
      '#oot-stagemode .sc-box i.last{background:#2fb98a;border-color:#7fe3bd}',
      '#oot-stagemode .sc-box i.last.accent{background:#7fe3bd;border-color:#eafff6}',
      // In Stage mode's top bar (a lyrics song): small but high-contrast, readable at the edge of sight.
      '#oot-stagemode .sm-top .sc-boxes{gap:clamp(6px,1vw,10px)}',
      '#oot-stagemode .sm-top .sc-box{width:clamp(30px,5.2vmin,48px);height:clamp(30px,5.2vmin,48px);border-radius:8px}',
      // STAGE-GIG-FIXES (Rich Dec 25: "the two flashing boxes need to be separated to provide better feedback to the
      // eyes"): one box in each top corner of Stage mode, the size of the close button's circle or bigger, so the
      // left-right swing reads at a glance from a mic stand in the dark.
      '#oot-stagemode .sm-top .sm-cue .sc-box{width:clamp(40px,7vmin,64px);height:clamp(40px,7vmin,64px);border-radius:10px;border-width:2px}',
      '#oot-stagemode .sm-top .sm-cue .sc-box[hidden]{display:none}'
    ].join('\n');
    document.head.appendChild(st);
  }

  var LIT = 0.45;      // a box lights for the first 45% of its beat
  var EARLY = 16;      // a flash is asked for one screen frame early: that's about how long it takes to be seen
  /** The colour of beat n (counted from the bar's origin): 'gold' or 'blue'; in the count-in's last bar 'last1' or 'last'. */
  function shade(clock, plan, n, accent) {
    var at = plan.origin + (n + 0.5) * clock.beatMs, first = ((n % clock.beatsPerBar) + clock.beatsPerBar) % clock.beatsPerBar === 0;
    var green = plan.last && at > plan.last.from && at < plan.last.to;
    return green ? (first && accent ? 'last1' : 'last') : (first && accent ? 'gold' : 'blue');
  }
  function showing() {
    var c = live[live.length - 1], pr = prefs(), b = c && pr.visual ? c.beatAt(now()) : null;
    if (!b || b.phase < 0 || b.phase >= LIT) return '..';
    var x = { gold: 'G', blue: 'B', last1: 'g', last: 'L' }[shade(c, c.plan(), b.n, pr.accent)];
    return b.side ? '.' + x : x + '.';
  }
  /**
   * The flashes as animations, from the click's plan: [{ side, look, from (ms), ms (one round), rounds, frames }]. A stretch
   * starts half a beat before its first beat, so it is always under way before anything shows. A round is the fewest beats
   * after which sides and bars both repeat (4 in 4/4, 6 in 3/4, 10 in 5/4).
   */
  function flashes(clock, accent) {
    var plan = clock.plan(), per = clock.beatsPerBar, B = clock.beatMs, out = [];
    if (!plan || !B) return out;
    var first = -plan.side, ends = [first], L = plan.last;   // beat 0 of Start, counted from the bar's origin
    if (L) ends.push(Math.round((L.from - plan.origin) / B), Math.round((L.to - plan.origin) / B));
    ends.push(Infinity);
    for (var k = 0; k < ends.length - 1; k++) {
      var a = Math.max(first, ends[k]), z = ends[k + 1], round = per % 2 ? per * 2 : per, by = {};
      if (!(z > a)) continue;
      for (var j = 0; j < Math.min(round, z - a); j++) {
        var n = a + j, side = (((n + plan.side) % 2) + 2) % 2, look = shade(clock, plan, n, accent), id = side + look;
        var f = (by[id] = by[id] || { side: side, look: look, frames: [{ offset: 0, opacity: 0 }] }).frames;
        var on = (j + 0.5) / round, off = (j + 0.5 + LIT) / round;
        f.push({ offset: on, opacity: 0 }, { offset: on, opacity: 1 }, { offset: off, opacity: 1 }, { offset: off, opacity: 0 });
      }
      Object.keys(by).forEach(function (id) {
        by[id].frames.push({ offset: 1, opacity: 0 });
        out.push({ side: by[id].side, look: by[id].look, from: plan.origin + (a - 0.5) * B, ms: round * B, rounds: (z - a) / round, frames: by[id].frames });
      });
    }
    return out;
  }

  /** The two boxes: they flash in turn on each beat, beat 1 of a bar gold. Hidden when the click isn't Visual or Both. */
  function boxes(clock) {
    css();
    var el = document.createElement('div'); el.className = 'sc-boxes'; el.setAttribute('aria-hidden', 'true');
    var b0 = document.createElement('div'); b0.className = 'sc-box'; var b1 = document.createElement('div'); b1.className = 'sc-box';
    el.appendChild(b0); el.appendChild(b1);
    var CLS = { blue: '', gold: 'accent', last: 'last', last1: 'last accent' };
    var key = '', dead = false, split = false, runs = [], timer = null, can = !!(b0.animate && root.KeyframeEffect);
    function clear() { runs.forEach(function (r) { if (r.anim) r.anim.cancel(); r.el.remove(); }); runs = []; clearInterval(timer); timer = null; }
    /** Set the flashes going from the click's time; only when something about them changed (or `again`: back from a lock). */
    function sync(again) {
      if (dead) return;
      var pr = prefs(), plan = clock.running() && pr.visual ? clock.plan() : null;
      el.hidden = b0.hidden = b1.hidden = !pr.visual;
      var k = plan ? JSON.stringify([plan, pr.accent, epoch]) : '';
      if (k === key && !again) return;
      key = k;
      var old = runs; runs = [];
      clearInterval(timer); timer = null;
      if (plan) {
        runs = flashes(clock, pr.accent).map(function (f) {
          var i = document.createElement('i'); i.className = CLS[f.look];
          (f.side ? b1 : b0).appendChild(i);
          var r = { el: i, f: f };
          if (can) {
            r.anim = i.animate(f.frames, { duration: f.ms, iterations: f.rounds, fill: 'both' });
            r.anim.startTime = f.from - epoch - EARLY;   // the page's own timeline counts from the same zero as perf()
          }
          return r;
        });
        if (!can) timer = setInterval(plain, 20);   // a browser too old for this: painted by hand
      }
      old.forEach(function (r) { if (r.anim) r.anim.cancel(); r.el.remove(); });
    }
    function plain() {
      var t = now();
      runs.forEach(function (r) {
        var at = (t - r.f.from) / r.f.ms, on = 0;
        if (at >= 0 && at < r.f.rounds) { at %= 1; r.f.frames.forEach(function (x) { if (x.offset <= at) on = x.opacity; }); }
        if (r.on !== on) { r.on = on; r.el.style.opacity = on; }
      });
    }
    var self = { clock: clock, sync: sync };
    pairs.push(self); sync();
    return { el: el, paint: function () { sync(); },
      /** STAGE-GIG-FIXES: the first box into `left`, the second into `right` (Stage mode's two top corners). */
      split: function (left, right) { split = true; left.textContent = ''; right.textContent = ''; left.appendChild(b0); right.appendChild(b1); sync(true); },
      destroy: function () { dead = true; clear(); var i = pairs.indexOf(self); if (i >= 0) pairs.splice(i, 1); if (split) { if (b0.parentNode) b0.remove(); if (b1.parentNode) b1.remove(); } } };
  }
  /** A song card with no lyrics: ♩ Click to start or stop the click, and the two boxes. Its settings are in Stage
   *  settings. */
  function bar(clock, opts) {
    css();
    var el = document.createElement('div'); el.className = 'sc-bar';
    var go = document.createElement('button'); go.type = 'button'; go.className = 'sc-go'; go.textContent = '♩ Click'; go.setAttribute('aria-pressed', 'false');
    go.setAttribute('aria-label', 'Click at ' + clock.bpm + ' BPM');
    var bx = boxes(clock);
    el.appendChild(go); el.appendChild(bx.el);
    function paint() { var on = clock.running(); go.setAttribute('aria-pressed', String(on)); go.textContent = on ? '■ Click' : '♩ Click'; bx.paint(); }
    function toggle(on) {
      unlock();
      if (on) clock.start(); else clock.stop();
      if (opts && opts.onToggle) opts.onToggle(on);
      paint();
    }
    go.onclick = function (e) { e.stopPropagation(); toggle(!clock.running()); };
    paint();
    return { el: el, paint: paint, toggle: toggle, destroy: function () { bx.destroy(); } };
  }

  root.OOT_STAGE_CLICK = { create: create, bar: bar, boxes: boxes, prefs: prefs, savePrefs: savePrefs, setPrefs: setPrefs, unlock: unlock, now: now, showing: showing, flashes: flashes, settleFor: settleFor, meter: meter, log: log, MODES: Object.keys(MODES) };
})(typeof self !== 'undefined' ? self : this);
