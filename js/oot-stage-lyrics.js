/**
 * OOT_STAGE_LYRICS (STAGE-LYRICS, approved Dec 24). A song with lyrics inside Stage mode (js/oot-stage-mode.js hands
 * this module its card's body). Phone first, one design that grows with the screen (clamp on the viewport) to an 820 x
 * 1180 or 1180 x 820 tablet. Built equally for a stomp box and for hands: every pedal action has a 56 px touch control,
 * and nothing needs a pedal (pedal hints appear only once a pedal key has been pressed).
 *
 * The live routine (Rich, Dec 24): next song → start the click → Start when the band is ready → get ready → the cue
 * bar → the count-in he speaks to the band → the song starts → the gold line follows. All of it on the click, on the
 * song's meter (js/oot-stage-click.js meter):
 *  - Get ready: free time to get into playing position (this device's setting, default 2 s, rounded to whole clicks;
 *    0 skips it). A calm ring while the click's boxes already flash. Go now (a second Start tap) skips to the cue bar.
 *  - The cue bar: one bar, big words on the beat: READY · SET · 3 · 4 (3/4: READY · SET · 3; 2/4: READY · SET).
 *  - The count-in: 1 or 2 bars (the song's setting) of big 1 · 2 · 3 · 4, which he says to the band. 6/8 and 12/8
 *    count the big pulse (1 · 2; 1 · 2 · 3 · 4) unless the song counts every eighth. With no BPM: a countdown in seconds.
 *  - Play: the song's first beat; the lyrics clock starts there.
 *  A pedal press or Cancel during get ready, the cue bar or the count-in goes back to Ready (a false start is easy to
 *  fix).
 *  - Ready: Start (button, or the pedal). Between songs the pedal, a swipe or the buttons change songs; holding the
 *    pedal at Ready skips to the next song.
 *  - Running: the pedal, a swipe, ‹ Line / Line › and Part » move lines only; a tap on a line jumps there; a part label
 *    jumps to that part. With timing the line moves by itself on the click's clock; any press or tap snaps to that line
 *    and gently re-learns tonight's tempo. After 3 lines with no correction it shows it's guessing (an outline, and
 *    more lines around it). The current line and at least the next 2 are always on screen. Next song is hidden: a
 *    stray touch can't leave the song. End song: hold the button (or hold the pedal, or the End key), or go past the
 *    last line.
 *  - Done: "Song done"; the pedal, a swipe or Next song moves on; Start again replays it.
 * Words go in through textContent only (SAFE-TEXT).
 *
 * mount(body, item, ctx) -> { key(e), keyup(e), swipe(dir), running(), state(), destroy() };  reset(memKey).
 * item: Stage mode's song card (bpm, ts) with .lyrics = { parts, timing, countBars, countBy, countSec };  ctx: { memKey, ov, nextSong(),
 * prevSong(), clock (OOT_STAGE_CLICK clock for this song, or null) }.
 */
(function (root) {
  'use strict';
  var L = root.OOT_LYRICS;
  var mem = {};        // memKey -> song state (kept across A−/A+ and a reopen; reset on arriving at the song)
  var HOLD_MS = 600, END_HOLD_MS = 700;
  var PEDAL = 'oot_pedal_seen';

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function button(cls, text, aria) { var b = el('button', cls, text); b.type = 'button'; if (aria) b.setAttribute('aria-label', aria); return b; }
  function now() { return Date.now(); }
  function pedalSeen() { try { return localStorage.getItem(PEDAL) === '1'; } catch (e) { return false; } }
  function markPedal() { try { localStorage.setItem(PEDAL, '1'); } catch (e) {} }

  function css() {
    if (document.getElementById('oot-stagelyrics-css')) return;
    var s = document.createElement('style'); s.id = 'oot-stagelyrics-css';
    s.textContent = [
      '#oot-stagemode{--sl-cur:calc(clamp(26px,min(7.4vw,5.6vh),68px)*var(--sm-scale,1))}',
      '#oot-stagemode .sm-body.sm-lyr{justify-content:flex-start;overflow:hidden;padding:clamp(6px,1.2vh,14px) max(4vw,14px) 0}',
      // While a song runs, Stage mode's Back / Next song row gives way to the line controls (no stray song change).
      '#oot-stagemode.sm-running .sm-nav{display:none}',
      '#oot-stagemode .sl{display:flex;flex-direction:column;flex:1;min-height:0}',
      '#oot-stagemode .sl-head{display:flex;align-items:baseline;gap:4px 14px;flex-wrap:wrap}',
      '#oot-stagemode .sl-num{font-family:"Russo One",sans-serif;font-size:clamp(16px,3.6vw,30px);color:#8fb4ff}',
      '#oot-stagemode .sl-title{font-family:"Russo One",sans-serif;font-size:clamp(20px,5vw,42px);line-height:1.1;flex:1 1 auto;min-width:0;overflow-wrap:anywhere}',
      '#oot-stagemode .sl-facts{display:flex;gap:6px 16px;font-weight:700;font-size:clamp(18px,4.2vw,36px);white-space:nowrap}',
      '#oot-stagemode .sl-facts small{font-size:.6em;color:#9fb3d9;font-weight:400;margin-right:4px}',
      '#oot-stagemode .sl-key{color:#ffd84a}',
      '#oot-stagemode .sl-note{margin-top:4px;font-size:clamp(14px,3.3vw,24px);color:#c9d8f5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;border-left:3px solid #4a9eff;padding-left:8px}',
      '#oot-stagemode .sl-note.cue{border-left-color:#ffd84a}',
      '#oot-stagemode .sl-strip{display:flex;align-items:center;gap:8px;margin:clamp(6px,1.2vh,12px) 0 0}',
      '#oot-stagemode .sl-parts{display:flex;gap:6px;overflow-x:auto;flex:1;min-width:0;scrollbar-width:none;padding:2px 0}',
      '#oot-stagemode .sl-parts::-webkit-scrollbar{display:none}',
      '#oot-stagemode .sl-parts button{flex:0 0 auto;min-height:56px;min-width:56px!important;padding:0 clamp(12px,2.6vw,20px);border-radius:999px!important;font-size:clamp(15px,3.5vw,22px);font-weight:600;white-space:nowrap}',
      '#oot-stagemode .sl-parts button[aria-current="true"]{border-color:#ffd84a!important;color:#ffd84a!important;-webkit-text-fill-color:#ffd84a!important;background:#2a2206!important}',
      '#oot-stagemode .sl-mode{display:block;margin-top:4px;font-size:clamp(13px,3vw,18px);color:#9fb3d9;min-height:1.3em}',
      '#oot-stagemode .sl-mode[data-m="follow"]{color:#7fe3bd}',
      '#oot-stagemode .sl-mode[data-m="guess"],#oot-stagemode .sl-mode[data-m="done"]{color:#ffe08a}',
      '#oot-stagemode .sl-view{position:relative;flex:1;min-height:0;overflow:hidden;margin-top:2px;-webkit-mask-image:linear-gradient(#000 calc(100% - 28px),transparent);mask-image:linear-gradient(#000 calc(100% - 28px),transparent)}',
      '#oot-stagemode .sl-col{position:absolute;left:0;right:0;top:0;transition:transform .18s ease-out;will-change:transform}',
      '@media (prefers-reduced-motion:reduce){#oot-stagemode .sl-col{transition:none}}',
      '#oot-stagemode .sl-line{font-size:calc(var(--sl-cur)*.8);line-height:1.22;padding:clamp(4px,.8vh,8px) 0 clamp(4px,.8vh,8px) clamp(12px,2.4vw,22px);border-left:clamp(5px,.9vw,8px) solid transparent;color:#e8f0ff;opacity:0;transition:opacity .18s;overflow-wrap:anywhere;cursor:pointer}',
      '#oot-stagemode .sl-line.inst{font-style:italic;color:#8fb4ff}',
      '#oot-stagemode .sl-line[data-d="-1"]{opacity:.36}',
      '#oot-stagemode .sl-line[data-d="1"]{opacity:.92}',
      '#oot-stagemode .sl-line[data-d="2"]{opacity:.7}',
      '#oot-stagemode .sl-line[data-d="3"]{opacity:.5}',
      '#oot-stagemode .sl-line[data-d="4"]{opacity:.32}',
      // Guessing: more around the line, never less.
      '#oot-stagemode .sl.guessing .sl-line[data-d="-2"]{opacity:.3}',
      '#oot-stagemode .sl.guessing .sl-line[data-d="-1"]{opacity:.55}',
      '#oot-stagemode .sl.guessing .sl-line[data-d="2"],#oot-stagemode .sl.guessing .sl-line[data-d="3"]{opacity:.8}',
      '#oot-stagemode .sl.guessing .sl-line[data-d="4"],#oot-stagemode .sl.guessing .sl-line[data-d="5"]{opacity:.6}',
      '#oot-stagemode .sl-line.cur{opacity:1;font-size:var(--sl-cur);font-weight:700;color:#ffd84a;border-left-color:#ffd84a;background:rgba(255,216,74,.08);border-radius:0 10px 10px 0}',
      // Guessing: an outline instead of solid gold, so a wrong guess never looks certain.
      '#oot-stagemode .sl-line.cur.guess{background:none;border-left-color:transparent;outline:2px dashed #ffd84a;outline-offset:-2px;color:#ffe9a3;border-radius:10px}',
      // Ready, the count-in and the intro: the first line waits in white at the reading spot.
      '#oot-stagemode .sl-line.ready{opacity:1;font-size:var(--sl-cur);font-weight:700;color:#fff;border-left-color:#3a4a6a}',
      '#oot-stagemode .sl-over{position:absolute;left:0;right:0;top:0;height:31%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:clamp(4px,1vh,10px);text-align:center;background:linear-gradient(#000 80%,rgba(0,0,0,0))}',
      '#oot-stagemode .sl-over[hidden]{display:none}',
      '#oot-stagemode .sl-over .sl-say{font-size:clamp(15px,3.6vw,26px);color:#c9d8f5;line-height:1.3;max-width:34em}',
      '#oot-stagemode .sl-over .sl-start{min-height:clamp(64px,9vh,96px);min-width:clamp(180px,48vw,340px);font-size:clamp(22px,5.6vw,40px);font-weight:800;border-radius:18px!important;border:2px solid #ffd84a!important;color:#ffd84a!important;-webkit-text-fill-color:#ffd84a!important;background:#2a2206!important}',
      '#oot-stagemode .sl-count{font:400 clamp(64px,22vw,190px)/1 "Russo One",sans-serif;color:#ffd84a}',
      '#oot-stagemode .sl-count small{display:block;font:600 clamp(14px,3.4vw,22px) "Exo 2",sans-serif;color:#9fb3d9;margin-top:4px}',
      '#oot-stagemode .sl-over .sl-cancel{min-height:56px;min-width:120px;font-size:clamp(15px,3.6vw,20px)}',
      '#oot-stagemode .sl-over .sl-row{display:flex;gap:10px;flex-wrap:wrap;justify-content:center}',
      '#oot-stagemode .sl-over .sl-skip{min-height:56px;font-size:clamp(16px,3.8vw,22px);font-weight:700;border-color:#ffd84a!important;color:#ffd84a!important;-webkit-text-fill-color:#ffd84a!important}',
      '#oot-stagemode .sl-ring{--p:0;width:clamp(72px,18vw,140px);height:clamp(72px,18vw,140px);border-radius:50%;display:flex;align-items:center;justify-content:center;background:conic-gradient(#8fb4ff calc(var(--p)*1turn),#1a2742 0);position:relative}',
      '#oot-stagemode .sl-ring::before{content:"";position:absolute;inset:clamp(6px,1.4vw,10px);border-radius:50%;background:#000}',
      '#oot-stagemode .sl-ring b{position:relative;font:400 clamp(20px,5vw,40px) "Russo One",sans-serif;color:#e8f0ff}',
      '#oot-stagemode .sl-count.play{color:#7fe3bd}',
      '#oot-stagemode .sl-count.cue{color:#8fb4ff;font-size:clamp(48px,16vw,150px)}',
      '#oot-stagemode .sl-beats{display:flex;gap:clamp(8px,2vw,16px);font:400 clamp(16px,3.8vw,28px) "Russo One",sans-serif;color:#3d4f72}',
      '#oot-stagemode .sl-beats .on{color:#fff}',
      '#oot-stagemode .sl-beats .done{color:#7d8fb3}',
      '#oot-stagemode .sl-ctl{display:flex;gap:clamp(6px,1.6vw,12px);padding:8px 0 clamp(8px,1.4vh,14px)}',
      '#oot-stagemode .sl-ctl[hidden]{display:none}',
      '#oot-stagemode .sl-ctl button{flex:1;min-height:clamp(64px,10vmin,96px);font-size:clamp(17px,4.2vw,30px);font-weight:700;border-radius:14px!important;position:relative;overflow:hidden}',
      '#oot-stagemode .sl-ctl .sl-next{flex:1.6;background:#13254a!important;border-color:#4a9eff!important}',
      '#oot-stagemode .sl-ctl .sl-end{flex:1.1;color:#ffb3b8!important;-webkit-text-fill-color:#ffb3b8!important}',
      '#oot-stagemode .sl-ctl .sl-end i{position:absolute;left:0;bottom:0;height:5px;width:0;background:#ff6b74}',
      '#oot-stagemode .sl-ctl .sl-end.holding i{width:100%;transition:width .7s linear}',
      '#oot-stagemode .sl-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}'
    ].join('\n');
    document.head.appendChild(s);
  }

  function reset(memKey) { delete mem[memKey]; }

  function mount(body, it, ctx) {
    css();
    ctx = ctx || {};
    var doc = it.lyrics, ls = L.lines(doc.parts), parts = L.partStarts(doc.parts), n = ls.length;
    var bpm = Number(ctx.bpm || it.bpm) || 0;   // the saved BPM, or tonight's tapped tempo (this device only)
    var timing = L.timingFor(doc), times = timing ? L.timesAt(timing, bpm) : null;
    var CL = root.OOT_STAGE_CLICK;
    var clock = ctx.clock || null;
    var count = L.countIn(doc, clock ? clock.beatMs : 0, clock ? clock.beatsPerBar : 0);
    var words = L.cueWords(count.clicks, count.bars);
    var PRE = { settle: 1, cue: 1, count: 1 };   // after Start, before the song
    var k = ctx.memKey || 'x';
    var S = mem[k] || (mem[k] = { phase: 'ready', cur: -1, guess: false, songAt: 0, cueAt: 0, countAt: 0, settleMs: 0, follow: null });
    var hold = null, timer = null, dead = false, msg = '', msgUntil = 0;
    var ov = ctx.ov || document.getElementById('oot-stagemode');

    body.className = 'sm-body sm-lyr';
    body.textContent = '';
    var wrap = el('div', 'sl');
    var head = el('div', 'sl-head');
    head.appendChild(el('span', 'sl-num', String(it.num)));
    head.appendChild(el('span', 'sl-title', it.title));
    var facts = el('span', 'sl-facts');
    if (it.key) { var kf = el('span', 'sl-key'); kf.appendChild(el('small', '', 'Key')); kf.appendChild(document.createTextNode(it.key)); facts.appendChild(kf); }
    var mt = clock && clock.meter;
    if (mt && mt.ts !== '4/4') { var tf = el('span', 'sl-ts'); tf.appendChild(el('small', '', 'Time')); tf.appendChild(document.createTextNode(mt.ts)); facts.appendChild(tf); }
    if (bpm) { var bf = el('span', 'sl-bpm'); bf.appendChild(el('small', '', 'BPM')); bf.appendChild(document.createTextNode(String(bpm))); facts.appendChild(bf); }
    if (facts.childNodes.length) head.appendChild(facts);
    wrap.appendChild(head);
    if (it.note) wrap.appendChild(el('div', 'sl-note', 'Band note: ' + it.note));
    if (it.cue) wrap.appendChild(el('div', 'sl-note cue', 'My cue: ' + it.cue));
    if (ctx.tempoLine) wrap.appendChild(ctx.tempoLine);
    var bar = clock && root.OOT_STAGE_CLICK ? root.OOT_STAGE_CLICK.bar(clock) : null;
    if (bar) wrap.appendChild(bar.el);
    var strip = el('div', 'sl-strip');
    var chips = el('div', 'sl-parts'); chips.setAttribute('aria-label', 'Parts: tap to jump');
    parts.forEach(function (p) {
      var b = button('sl-part', p.label); b.setAttribute('data-at', String(p.at));
      b.onclick = function (e) { e.stopPropagation(); jump(p.at, true); };
      chips.appendChild(b);
    });
    strip.appendChild(chips);
    wrap.appendChild(strip);
    var mode = el('span', 'sl-mode'); mode.setAttribute('aria-live', 'polite'); wrap.appendChild(mode);
    var view = el('div', 'sl-view');
    var col = el('div', 'sl-col');
    var rows = ls.map(function (l, i) {
      var r = el('div', 'sl-line' + (l.inst ? ' inst' : ''), l.inst ? '♪ ' + l.text : l.text);
      r.setAttribute('data-i', String(i));
      col.appendChild(r);
      return r;
    });
    view.appendChild(col);
    var over = el('div', 'sl-over');
    view.appendChild(over);
    var sr = el('div', 'sl-sr'); sr.setAttribute('aria-live', 'polite'); view.appendChild(sr);
    wrap.appendChild(view);
    var ctl = el('div', 'sl-ctl');
    var cPrev = button('sl-prev', '‹ Line', 'Back a line'), cNext = button('sl-next', 'Line ›', 'Next line'), cPart = button('sl-npart', 'Part »', 'Next part'), cEnd = button('sl-end', 'Hold to end', 'End song (hold)');
    cEnd.appendChild(el('i'));
    [cPrev, cNext, cPart, cEnd].forEach(function (b) { ctl.appendChild(b); });
    wrap.appendChild(ctl);
    body.appendChild(wrap);

    cPrev.onclick = function (e) { e.stopPropagation(); step(-1); };
    cNext.onclick = function (e) { e.stopPropagation(); step(1); };
    cPart.onclick = function (e) { e.stopPropagation(); var to = nextPartFrom(S.cur); if (to >= 0) jump(to, true); };
    // End song: a hold, so a stray touch never stops the song.
    var endT = null;
    cEnd.addEventListener('pointerdown', function (e) { e.stopPropagation(); cEnd.classList.add('holding'); endT = setTimeout(function () { endT = null; cEnd.classList.remove('holding'); finish(); }, END_HOLD_MS); });
    var endOff = function () { if (endT) { clearTimeout(endT); endT = null; } cEnd.classList.remove('holding'); };
    cEnd.addEventListener('pointerup', endOff); cEnd.addEventListener('pointerleave', endOff); cEnd.addEventListener('pointercancel', endOff);
    cEnd.onclick = function (e) { e.stopPropagation(); if (S.phase === 'run' && !endT) flash('Hold the button to end the song'); };

    // A tap on a line jumps there (not the end of a swipe).
    var down = null;
    col.addEventListener('pointerdown', function (e) { down = { x: e.clientX, y: e.clientY }; });
    col.addEventListener('click', function (e) {
      var r = e.target.closest('.sl-line'); if (!r) return;
      if (down && (Math.abs(e.clientX - down.x) > 14 || Math.abs(e.clientY - down.y) > 14)) return;
      if (S.phase === 'ready' || S.phase === 'done') return;   // Start first; a tap never starts a song by accident
      jump(Number(r.getAttribute('data-i')), false);
    });

    function partOf(i) { var p = 0; for (var j = 0; j < parts.length; j++) if (parts[j].at <= i) p = j; return p; }
    function nextPartFrom(i) { var p = partOf(Math.max(0, i)); return p + 1 < parts.length ? parts[p + 1].at : -1; }
    function flash(t) { msg = t; msgUntil = now() + 2500; paint(); }

    /** The current line and at least the next 2 always on screen: the reading spot (34% down) moves up when they
     *  wouldn't fit below it, and to the top for a line taller than the screen. */
    function place() {
      var i = S.cur < 0 ? 0 : S.cur, r = rows[i]; if (!r) return;
      var H = view.clientHeight, spot = H * (S.guess ? 0.27 : 0.34);
      var need = r.offsetHeight;
      for (var j = 1; j <= 2 && rows[i + j]; j++) need += rows[i + j].offsetHeight;
      var top = Math.max(0, Math.min(spot, H - need - 4));
      col.style.transform = 'translateY(' + Math.round(top - r.offsetTop) + 'px)';
    }
    function sayOver() {
      over.textContent = '';
      var p = pedalSeen();
      if (S.phase === 'ready' || S.phase === 'done') {
        var lead = S.phase === 'done' ? 'Song done.' : '';
        var sf = CL ? CL.settleFor(count.bars ? count.beatMs : 0, count.clicks, doc.settleBars) : { ms: 0 };
        var how = count.bars ? 'a cue bar (' + words.cue.join(' · ') + '), then count the band in (' + words.count.slice(0, count.clicks).join(' · ') + (count.bars === 2 ? ', twice' : '') + ')'
          : (count.secs ? 'a ' + count.secs + '-second countdown' : 'no countdown');
        if (sf.ms > 0) how = (sf.secs != null ? sf.secs + ' s' : sf.bars + ' bar' + (sf.bars === 1 ? '' : 's')) + ' to get ready, ' + how;
        over.appendChild(el('div', 'sl-say', (lead ? lead + ' ' : '') + (S.phase === 'done' ? 'Next song is below' + (p ? ', or press the pedal' : ', or swipe') + '.' : 'Start when the band\'s ready: ' + how + (timing ? ', then the line follows the song.' : ', then tap or swipe for each line.'))));
        var b = button('sl-start', S.phase === 'done' ? '↺ Start again' : '▶ Start');
        b.onclick = function (e) { e.stopPropagation(); begin(); };
        over.appendChild(b);
        if (p && S.phase === 'ready') over.appendChild(el('div', 'sl-say sl-pedalhint', 'Pedal: press to start · hold for the next song'));
      } else if (S.phase === 'settle') {
        var ring = el('div', 'sl-ring'); ring.appendChild(el('b', '', ''));
        over.appendChild(ring);
        over.appendChild(el('div', 'sl-say', 'Get ready · ' + (count.bars ? 'the cue bar follows' : 'the countdown follows')));
        var row = el('div', 'sl-row');
        var sk = button('sl-skip', '▶ Go now'); sk.onclick = function (e) { e.stopPropagation(); skipSettle(); };
        var xc = button('sl-cancel', 'Cancel'); xc.onclick = function (e) { e.stopPropagation(); stop('ready'); };
        row.appendChild(sk); row.appendChild(xc); over.appendChild(row);
      } else if (S.phase === 'cue' || S.phase === 'count') {
        var c = el('div', 'sl-count' + (S.phase === 'cue' ? ' cue' : '')); c.setAttribute('aria-live', 'assertive');
        over.appendChild(c);
        if (count.bars) {
          var bs = el('div', 'sl-beats'); bs.setAttribute('aria-hidden', 'true');
          (S.phase === 'cue' ? words.cue : words.count.slice(0, count.clicks)).forEach(function (w) { bs.appendChild(el('span', '', w)); });
          over.appendChild(bs);
        }
        var x = button('sl-cancel', 'Cancel'); x.onclick = function (e) { e.stopPropagation(); stop('ready'); }; over.appendChild(x);
      } else if (S.phase === 'run' && S.cur < 0) {
        over.appendChild(el('div', 'sl-count sl-intro'));
      }
    }
    var lastOver = '';
    function paint() {
      if (dead) return;
      var t = now();
      var running = !!PRE[S.phase] || S.phase === 'run';
      if (ov) ov.classList.toggle('sm-running', running);
      var waiting = S.cur < 0 || S.phase === 'ready' || S.phase === 'done';
      var ovKey = S.phase + (S.phase === 'run' && S.cur < 0 ? ':intro' : '') + '|' + pedalSeen() + '|' + (CL && S.phase === 'ready' ? CL.prefs().settleBars : '');
      if (ovKey !== lastOver) { lastOver = ovKey; sayOver(); }
      over.hidden = !(S.phase !== 'run' || S.cur < 0);
      if (S.phase === 'settle') {
        var rg = over.querySelector('.sl-ring');
        var pr = S.settleMs > 0 ? Math.max(0, Math.min(1, 1 - (S.cueAt - t) / S.settleMs)) : 1;
        // On the click: the beat of the bar (1 2 3 4 …) while getting ready; seconds left with no BPM.
        var w = count.bars ? String(((Math.floor((t - S.cueAt) / count.beatMs + 1e-6) % count.clicks) + count.clicks) % count.clicks + 1) : String(Math.max(1, Math.ceil((S.cueAt - t) / 1000 - 1e-6)));
        if (rg) { rg.style.setProperty('--p', pr.toFixed(3)); if (rg.firstChild.textContent !== w) rg.firstChild.textContent = w; rg.setAttribute('data-n', w); }
      } else if (S.phase === 'cue' || S.phase === 'count') {
        var c = over.querySelector('.sl-count'), big, k2 = -1, sub = '';
        if (!count.bars) { big = String(Math.max(1, Math.ceil((S.songAt - t) / 1000 - 1e-6))); sub = 'Starts in'; }
        else if (S.phase === 'cue') { k2 = Math.max(0, Math.min(count.clicks - 1, Math.floor((t - S.cueAt) / count.beatMs + 1e-6))); big = words.cue[k2]; sub = 'Cue'; }
        else { var kk = Math.max(0, Math.min(words.count.length - 1, Math.floor((t - S.countAt) / count.beatMs + 1e-6))); big = words.count[kk]; k2 = kk % count.clicks; sub = count.bars === 2 ? 'Count in · bar ' + (Math.floor(kk / count.clicks) + 1) + ' of 2' : 'Count in'; }
        if (c && c.getAttribute('data-n') !== big) {
          c.setAttribute('data-n', big); c.textContent = big; c.appendChild(el('small', '', sub));
          over.querySelectorAll('.sl-beats span').forEach(function (x, j) { x.className = j === k2 ? 'on' : (j < k2 ? 'done' : ''); });
        }
      } else if (S.phase === 'run' && S.cur < 0) {
        var ci = over.querySelector('.sl-count');
        var u = S.follow ? S.follow.until(0, t) : 0;
        var play = t - S.songAt < (count.bars ? count.beatMs : 600);   // "… 3, 4, play": the song's first beat
        var txt = play ? 'Play' : (u != null && u > 0 ? String(Math.ceil(u)) : '');
        if (ci && ci.getAttribute('data-n') !== txt) { ci.setAttribute('data-n', txt); ci.textContent = txt; ci.classList.toggle('play', play); if (!play) ci.appendChild(el('small', '', 'Intro: first line in')); }
      }
      wrap.classList.toggle('guessing', S.phase === 'run' && S.guess);
      rows.forEach(function (r, i) {
        var d = waiting ? i : i - S.cur;
        var isCur = !waiting && d === 0;
        r.classList.toggle('cur', isCur);
        r.classList.toggle('guess', isCur && S.guess);
        r.classList.toggle('ready', waiting && i === 0);
        if (isCur) r.setAttribute('aria-current', 'true'); else r.removeAttribute('aria-current');
        r.setAttribute('data-d', String(d >= -2 && d <= 5 ? d : 9));
      });
      var pi = waiting ? -1 : partOf(S.cur);
      chips.querySelectorAll('button').forEach(function (b, j) {
        var on = j === pi;
        if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
        if (on && b.getAttribute('data-shown') !== '1') { chips.querySelectorAll('[data-shown]').forEach(function (x) { x.removeAttribute('data-shown'); }); b.setAttribute('data-shown', '1'); try { b.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) {} }
      });
      ctl.hidden = S.phase !== 'run';
      cPart.disabled = nextPartFrom(S.cur) < 0;
      var m = 'step', txt2 = '';
      if (t < msgUntil) { m = 'msg'; txt2 = msg; }
      else if (S.phase === 'ready') { m = 'ready'; txt2 = timing ? 'Timed · the line follows the song' : 'Not timed yet · tap or swipe for each line'; }
      else if (S.phase === 'settle') { m = 'count'; txt2 = 'Get ready…'; }
      else if (S.phase === 'cue') { m = 'count'; txt2 = 'Cue bar…'; }
      else if (S.phase === 'count') { m = 'count'; txt2 = count.bars ? 'Count the band in…' : 'Starting…'; }
      else if (S.phase === 'done') { m = 'done'; txt2 = 'Song done · next song below'; }
      else if (S.cur < 0) { m = 'follow'; txt2 = '● Song started · intro'; }
      else if (timing && S.guess) { m = 'guess'; txt2 = '◌ Guessing · tap your line'; }
      else if (timing) { m = 'follow'; txt2 = '● Following'; }
      else { m = 'step'; txt2 = S.cur === n - 1 ? 'Last line · Line › ends the song' : 'Tap or swipe for the next line'; }
      mode.setAttribute('data-m', m); if (mode.textContent !== txt2) mode.textContent = txt2;
      if (!waiting && ls[S.cur] && sr.getAttribute('data-i') !== String(S.cur)) { sr.setAttribute('data-i', String(S.cur)); sr.textContent = ls[S.cur].text; }
      place();
    }
    function tick() {
      if (dead) return;
      var t = now();
      if (S.phase === 'settle' && t >= S.cueAt) S.phase = count.bars ? 'cue' : 'count';
      if (S.phase === 'cue' && t >= S.countAt) S.phase = 'count';
      if (S.phase === 'count' && t >= S.songAt) startSong();
      else if (S.phase === 'run' && S.follow) {
        var a = S.follow.at(t);
        if (a.i !== S.cur || a.guessing !== S.guess) { S.cur = a.i; S.guess = a.guessing; }
      }
      if (msgUntil && t >= msgUntil) msgUntil = 0;
      paint();
    }
    function ensureTimer() { if (!timer) timer = setInterval(tick, 20); }
    /** Start: get ready, the cue bar, then the count-in, all on the click (it starts now if it isn't running, so its
     *  boxes flash while he gets ready). Each part lands on a click; the cue bar starts on a bar's beat 1. */
    function begin() {
      if (CL) CL.unlock();
      msgUntil = 0;
      var t = now(), first = t;
      if (clock && count.bars) {
        if (!clock.running()) { clock.start(t); if (bar) bar.paint(); }
        first = clock.nextBeat(t);
      }
      var settle = CL ? CL.settleFor(count.bars ? count.beatMs : 0, count.clicks, doc.settleBars) : { ms: 0 };
      S.cur = -1; S.guess = false; S.follow = null;
      plan(first + settle.ms, settle.ms);
      S.phase = settle.ms > 0 ? 'settle' : (count.bars ? 'cue' : 'count');
      ensureTimer();
      tick();
    }
    function plan(cueAt, settleMs) {
      S.settleMs = settleMs; S.cueAt = cueAt;
      if (clock && count.bars) clock.align(cueAt);   // the click's beat 1 (accented) is the cue bar's READY
      S.countAt = cueAt + count.cueMs; S.songAt = S.countAt + count.ms;
    }
    /** Go now (a second Start tap while getting ready): the cue bar starts on the click's next beat. */
    function skipSettle() {
      if (S.phase !== 'settle') return;
      var t = now();
      plan(clock && count.bars ? clock.nextBeat(t) : t, 0);
      S.phase = count.bars ? 'cue' : 'count';
      tick();
    }
    function startSong() {
      S.phase = 'run';
      if (times) { S.follow = L.follower(times); S.follow.start(S.songAt); var a = S.follow.at(now()); S.cur = a.i; S.guess = a.guessing; }
      else { S.cur = 0; S.guess = false; }
      paint();
    }
    function stop(phase) { msgUntil = 0; S.phase = phase; S.cur = -1; S.guess = false; S.follow = null; paint(); }
    function finish() { if (S.phase === 'run') stop('done'); else if (PRE[S.phase]) stop('ready'); }
    function jump(i, isPart) {
      if (S.phase !== 'run') return;
      i = Math.max(0, Math.min(n - 1, i));
      if (S.follow) { var a = S.follow.snap(i, now(), { jump: isPart || i <= S.cur }); S.cur = a.i; S.guess = a.guessing; }
      else { S.cur = i; S.guess = false; }
      paint();
    }
    function step(d) {
      if (S.phase !== 'run') return;
      if (d > 0 && S.cur >= n - 1) { finish(); return; }
      if (d < 0 && S.cur <= 0) { flash('First line'); return; }
      var to = S.cur < 0 ? 0 : S.cur + d;
      if (S.follow) { var a = S.follow.snap(to, now(), { jump: d < 0 }); S.cur = a.i; S.guess = a.guessing; }
      else S.cur = to;
      paint();
    }

    var NEXT = /^(ArrowRight|ArrowDown|PageDown| |Enter)$/, PREV = /^(ArrowLeft|ArrowUp|PageUp)$/;
    function key(e) {
      var kk = e.key;
      if (NEXT.test(kk) && e.target && e.target.tagName === 'BUTTON' && (kk === ' ' || kk === 'Enter')) return false;   // a focused button keeps its own Enter
      if (NEXT.test(kk) || PREV.test(kk) || kk === 'End') { e.preventDefault(); if (!pedalSeen()) { markPedal(); lastOver = ''; } }
      if (kk === 'End') { finish(); return true; }
      if (NEXT.test(kk)) {
        if (e.repeat && !hold) return true;   // a key still held from the song before: never a new press
        if (!e.repeat) {
          hold = { at: now(), phase: S.phase, done: false };
          if (S.phase === 'ready') { hold.pending = true; return true; }   // on release: Start; held: next song
          if (S.phase === 'done') { if (ctx.nextSong) ctx.nextSong(); return true; }
          if (PRE[S.phase]) { hold.done = true; stop('ready'); flash('Stopped · press again to start'); return true; }   // a false start
          if (S.phase === 'run') step(1);
          return true;
        }
        if (!hold.done && now() - hold.at >= HOLD_MS) {
          hold.done = true;
          if (hold.phase === 'ready') { hold.pending = false; if (ctx.nextSong) ctx.nextSong(); }
          else if (hold.phase === 'run') finish();
        }
        return true;
      }
      if (PREV.test(kk)) {
        if (e.repeat) return true;
        hold = null;
        if (S.phase === 'run') step(-1);
        else if (PRE[S.phase]) stop('ready');
        else if (ctx.prevSong) ctx.prevSong();
        return true;
      }
      return false;
    }
    function keyup(e) {
      if (!hold || !NEXT.test(e.key)) return;
      var h = hold; hold = null;
      if (h.pending && !dead && S.phase === 'ready') begin();
    }
    /** A sideways swipe while the song runs moves lines, never songs. */
    function swipe(dir) { if (S.phase === 'run') step(dir); }

    document.addEventListener('keyup', keyup, true);
    var onResize = function () { place(); };
    root.addEventListener('resize', onResize);
    if (PRE[S.phase] || S.phase === 'run') ensureTimer();
    paint();
    setTimeout(function () { if (!dead) place(); }, 60);

    return {
      key: key,
      swipe: swipe,
      running: function () { return !!PRE[S.phase] || S.phase === 'run'; },
      state: function () { return { phase: S.phase, cur: S.cur, guess: S.guess, timed: !!timing, lines: n, follow: S.follow ? S.follow.state() : null }; },
      destroy: function () {
        dead = true; clearInterval(timer); endOff();
        if (bar) bar.destroy();
        if (ov) ov.classList.remove('sm-running');
        document.removeEventListener('keyup', keyup, true); root.removeEventListener('resize', onResize);
      }
    };
  }

  root.OOT_STAGE_LYRICS = { mount: mount, reset: reset };
})(typeof self !== 'undefined' ? self : this);

