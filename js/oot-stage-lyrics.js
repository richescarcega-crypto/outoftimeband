/**
 * OOT_STAGE_LYRICS (STAGE-LYRICS, approved Dec 24; the simpler stage screen, Rich Dec 24: "i need lyrics and click
 * cue"). A song with lyrics inside Stage mode (js/oot-stage-mode.js hands this module its card's body). Phone first,
 * one design that grows with the screen to an 820 x 1180 or 1180 x 820 tablet.
 *
 * While the song plays the screen is only the words and the click (the two boxes in Stage mode's top corners) and the
 * close button (and Full screen beside it: STAGE-FULL).
 * Part names (CHORUS, VERSE 2) sit in the lyrics as small labels. The gold current line stays about a third down with
 * the last 2 lines sung above it (3 on a tablet) and as many next lines as fit below.
 *
 * The live routine (Rich, Dec 24: "tapping start should start the click... for a beat of 4 or whatever the Time is for
 * that song... then, the audio cue, then the count in"). All of it on the click, on the song's meter:
 *  - Start (tap, or press the pedal): the click starts at once (seen, heard or both: Stage settings).
 *  - Get ready: 1 bar of the click by default (Stage settings: none to 4 bars; a song can have its own). A calm ring
 *    beside GET READY.
 *  - The cue bar: one bar of big words on the beat: READY · SET · 3 · 4 (3/4: READY · SET · 3; 2/4: READY · SET).
 *  - The count-in he says to the band: 3 bars of big 1 · 2 · 3 · 4 unless changed (STAGE-GIG-FIXES, Rich Dec 25: "i
 *    need two more bars of count in"; Stage settings → Count-in, 1 to 8 bars). Each bar starts with its number (1 2 3 4, 2 2 3 4,
 *    3 2 3 4) and the last one is green, words and flashes, and says "Last bar" (Dec 31: "okay, here's the last bar"). With the click set to Audio or Both, the
 *    cue and the count are spoken on their beats too (js/oot-stage-click.js say). With no BPM: a countdown in seconds.
 *  - Play: the song's first beat; the lyrics clock starts there. Until the first line comes, one slim line above the words
 *    counts down to it (Dec 31: "make it much smaller so I can see more lyrics to start").
 *  The back pedal or the small Cancel goes back to Ready (a false start is easy to fix).
 *
 * Hands-free (STAGE-GIG-FIXES, Rich Dec 25: "there will hardly ever be a time during a live gig when i'll be able to
 * reach for the screen to tap it"): the gold line moves by itself from the song's beat 1 to its last line and the song
 * ends by itself. A timed song follows its timing; a song with no timing yet moves at an even pace from its length (or
 * 2 bars a line at its BPM), with "Not set to scroll yet · moving at an even pace" under the words. Nothing ever waits for a
 * tap, and the line never turns into a "Tap your line" box. Taps, swipes and the pedal stay as optional corrections.
 *
 * Catching up, with no buttons (the design team's review, Dec 24):
 *  - Tap the line you're on: it becomes the current line and teaches tonight's tempo. A tap is under 10 px of movement
 *    and under 300 ms. A line already sung needs a 0.3 s press, so a brush never jumps back.
 *  - Drag the words to look. Dragging never changes the line; the view glides back 3 s after you let go.
 *  - A quick sideways swipe moves one line. Two fingers pinch the text size (Stage mode), never a tap or a drag.
 *  - Pedal (approved Dec 24): press = next line, back = back a line, hold forward = next part, hold back = the start
 *    of this part (at the start of the first part: stop the song). A stomp box can teach each job a button.
 *  - The song ends by itself after the last line. To stop early: hold the back pedal at the start of the song, or the
 *    End key. Stage mode's ✕ closes Stage mode (one tap) and stops the song; reopening comes back to it at Ready.
 *  - Ready: ▶ Start, the first lines waiting; between songs the pedal, a swipe or the buttons change songs.
 *  - Done: "Song done" and ↺ Start again; Next song is Stage mode's button.
 * Words go in through textContent only (SAFE-TEXT).
 *
 * mount(body, item, ctx) -> { key(e), swipe(dir), running(), state(), stopSong(), toReady(), cancelTouch(),
 *   relayout(), stretch(k, x, y) and stretched() (a pinch: while the fingers move, and once they let go), destroy() };
 * reset(memKey).
 * item: Stage mode's song card (bpm, ts, key) with .lyrics = { parts, timing, countBars, countBy, countSec, settleBars };
 * ctx: { memKey, ov, boxSlots ([left, right]: the top corners for the click's two boxes), clock, bpm, tempoLine, nextSong(), prevSong(),
 *   pinching(), onPhase(phase), onLine(line, of); STAGE-FULL: bare() (full screen, a song playing: a tap or a press may only
 *   show the buttons or put them away, never move the line) and wake() (do that) }.
 */
(function (root) {
  'use strict';
  var L = root.OOT_LYRICS;
  var mem = {};        // memKey -> song state (kept across a repaint and a reopen; reset on arriving at the song)
  var HOLD_MS = 600;   // a held pedal
  var TAP_MS = 300, TAP_PX = 10, BACK_MS = 300, LOOK_MS = 3000;
  var PEDAL = 'oot_pedal_seen', HINT = 'oot_stage_hint_day';

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function button(cls, text, aria) { var b = el('button', cls, text); b.type = 'button'; if (aria) b.setAttribute('aria-label', aria); return b; }
  /** The click's own time (js/oot-stage-click.js), so the words, the flashes and the sound can't part. */
  function now() { var C = root.OOT_STAGE_CLICK; return C && C.now ? C.now() : Date.now(); }
  function pedalSeen() { try { return localStorage.getItem(PEDAL) === '1'; } catch (e) { return false; } }
  function markPedal() { try { localStorage.setItem(PEDAL, '1'); } catch (e) {} }
  function day() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function SP() { return root.OOT_STAGE_SETTINGS ? root.OOT_STAGE_SETTINGS.prefs() : { songInfo: false, lineButtons: false }; }
  function pedalJob(k) {
    if (root.OOT_STAGE_SETTINGS) return root.OOT_STAGE_SETTINGS.pedal.action(k);
    return /^(ArrowRight|ArrowDown|PageDown| |Enter)$/.test(k) ? 'go' : /^(ArrowLeft|ArrowUp|PageUp)$/.test(k) ? 'back' : null;
  }

  function css() {
    if (document.getElementById('oot-stagelyrics-css')) return;
    var s = document.createElement('style'); s.id = 'oot-stagelyrics-css';
    s.textContent = [
      // Dense by default (Rich Dec 24: "more lyrics per square inch"): the next lines are the base size, never under
      // 13 px; the gold current line a fifth larger. A pinch or Stage settings scales both (--sm-scale).
      '#oot-stagemode{--sl-base:max(13px,calc(clamp(24px,min(5.9vw,4.6vh),54px)*var(--sm-scale,1)));--sl-cur:calc(var(--sl-base)*1.2)}',
      '#oot-stagemode .sm-body.sm-lyr{justify-content:flex-start;overflow:hidden;padding:0 max(3.5vw,12px);touch-action:none}',
      // While a song runs, Stage mode's Back / Next song row goes (no stray song change).
      '#oot-stagemode.sm-running .sm-nav{display:none}',
      '#oot-stagemode .sl{display:flex;flex-direction:column;flex:1;min-height:0}',
      // Ready only: song info (if chosen), the band note, my cue, the no-tempo line.
      '#oot-stagemode .sl-pre{display:flex;flex-direction:column;gap:4px;padding-top:clamp(6px,1.2vh,12px)}',
      '#oot-stagemode .sl-pre:empty{display:none}',
      '#oot-stagemode .sl-pre:not(:empty){padding-bottom:5px}',
      '#oot-stagemode.sm-running .sl-pre{display:none}',
      '#oot-stagemode .sl-facts{display:flex;gap:6px 18px;font-weight:700;font-size:clamp(17px,4.2vw,32px);white-space:nowrap}',
      '#oot-stagemode .sl-facts small{font-size:.6em;color:#9fb3d9;font-weight:400;margin-right:4px}',
      '#oot-stagemode .sl-key{color:#ffd84a}',
      '#oot-stagemode .sl-note{font-size:clamp(14px,3.3vw,24px);color:#c9d8f5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;border-left:3px solid #4a9eff;padding-left:8px}',
      '#oot-stagemode .sl-note.cue{border-left-color:#ffd84a}',
      '#oot-stagemode .sl-view{position:relative;flex:1;min-height:0;overflow:hidden}',
      // The words fade out at the top and bottom edges: black over black, cheaper to draw than a mask on every frame.
      '#oot-stagemode .sl-view::before,#oot-stagemode .sl-view::after{content:"";position:absolute;left:0;right:0;z-index:1;pointer-events:none}',
      '#oot-stagemode .sl-view::before{top:0;height:14px;background:linear-gradient(#000,transparent)}',
      '#oot-stagemode .sl-view::after{bottom:0;height:24px;background:linear-gradient(transparent,#000)}',
      '#oot-stagemode .sl-over{z-index:2}',
      // Before the song nothing scrolls out at the top, so no fade there: it cut Start's top edge (STAGE-READY-CLIP).
      '#oot-stagemode:not(.sm-running) .sl-view::before{display:none}',
      // The column: about 34 characters wide at most, centred (a tablet on its side keeps lines readable).
      '#oot-stagemode .sl-col{position:absolute;left:0;right:0;top:0;margin:0 auto;max-width:calc(var(--sl-base)*19);transition:transform .18s ease-out;will-change:transform}',
      '#oot-stagemode .sl-col.drag{transition:none}',
      '#oot-stagemode .sl-col.glide{transition:transform .45s ease-in-out}',
      '@media (prefers-reduced-motion:reduce){#oot-stagemode .sl-col,#oot-stagemode .sl-col.glide{transition:none}}',
      '#oot-stagemode .sl-line{font-size:var(--sl-base);line-height:1.18;padding:.1em 0 .1em clamp(10px,2vw,18px);border-left:clamp(4px,.8vw,7px) solid transparent;color:#e8f0ff;opacity:.38;transition:opacity .18s,background-color .18s;overflow-wrap:anywhere;cursor:pointer}',
      '#oot-stagemode .sl-line.inst{font-style:italic;color:#8fb4ff}',
      // What was just sung stays above the line, dimmed: 2 lines on a phone, 3 on a tall screen.
      '#oot-stagemode .sl-line[data-d="p"],#oot-stagemode .sl-line[data-d="-3"]{opacity:0}',
      '#oot-stagemode .sl-line[data-d="-1"]{opacity:.45}',
      '#oot-stagemode .sl-line[data-d="-2"]{opacity:.28}',
      '@media (min-height:1000px){#oot-stagemode .sl-line[data-d="-3"]{opacity:.18}}',
      '#oot-stagemode .sl-line[data-d="1"]{opacity:.96}',
      '#oot-stagemode .sl-line[data-d="2"]{opacity:.88}',
      '#oot-stagemode .sl-line[data-d="3"]{opacity:.78}',
      '#oot-stagemode .sl-line[data-d="4"]{opacity:.68}',
      '#oot-stagemode .sl-line[data-d="5"]{opacity:.58}',
      '#oot-stagemode .sl-line[data-d="6"],#oot-stagemode .sl-line[data-d="7"],#oot-stagemode .sl-line[data-d="8"]{opacity:.48}',
      // Looking (a drag): every line readable.
      '#oot-stagemode .sl.looking .sl-line:not(.cur){opacity:.8}',
      '#oot-stagemode .sl-line.pressing{background:rgba(255,216,74,.12)}',
      // Part names in the column (VERSE 1, CHORUS), small, as on a lyric sheet; gold for the part being sung.
      '#oot-stagemode .sl-ph{font:700 max(12px,calc(var(--sl-base)*.46))/1 "Exo 2",system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#8a93a8;padding:.9em 0 .3em clamp(14px,2.8vw,25px);opacity:.38;transition:opacity .18s;pointer-events:none}',
      '#oot-stagemode .sl-ph[data-d="p"],#oot-stagemode .sl-ph[data-d="-3"]{opacity:0}',
      '#oot-stagemode .sl-ph[data-d="-2"],#oot-stagemode .sl-ph[data-d="-1"]{opacity:.45}',
      '#oot-stagemode .sl-ph[data-d="0"],#oot-stagemode .sl-ph[data-d="1"],#oot-stagemode .sl-ph[data-d="2"],#oot-stagemode .sl-ph[data-d="3"]{opacity:.9}',
      '#oot-stagemode .sl-ph.on{color:#ffd84a;opacity:1}',
      '#oot-stagemode .sl.looking .sl-ph{opacity:.8}',
      // From a ChordPro import: performer notes, and bold, italic or highlighted lines.
      '#oot-stagemode .sl-nt{font:italic 600 max(12px,calc(var(--sl-base)*.56))/1.25 "Exo 2",system-ui,sans-serif;color:#7fe3bd;padding:.15em 0 .15em clamp(14px,2.8vw,25px);opacity:.38;transition:opacity .18s;pointer-events:none;overflow-wrap:anywhere}',
      '#oot-stagemode .sl-nt::before{content:"✎ ";font-style:normal}',
      '#oot-stagemode .sl-nt.nh{color:#ffe08a}',
      '#oot-stagemode .sl-nt[data-d="p"],#oot-stagemode .sl-nt[data-d="-3"]{opacity:0}',
      '#oot-stagemode .sl-nt[data-d="-2"],#oot-stagemode .sl-nt[data-d="-1"]{opacity:.4}',
      '#oot-stagemode .sl-nt[data-d="0"],#oot-stagemode .sl-nt[data-d="1"],#oot-stagemode .sl-nt[data-d="2"],#oot-stagemode .sl-nt[data-d="3"]{opacity:.95}',
      '#oot-stagemode .sl-line.lf-b{font-weight:800}',
      '#oot-stagemode .sl-line.lf-i{font-style:italic}',
      '#oot-stagemode .sl-line.lf-h{background:rgba(255,216,74,.13);border-radius:0 10px 10px 0}',
      '#oot-stagemode .sl-line.lf-h:not(.cur){box-shadow:inset 0 -3px 0 rgba(255,216,74,.45)}',
      '#oot-stagemode .sl-line.cur{opacity:1;font-size:var(--sl-cur);font-weight:800;color:#ffd84a;border-left-color:#ffd84a;background:rgba(255,216,74,.1);border-radius:0 10px 10px 0;padding-top:.14em;padding-bottom:.14em}',
      // Ready, the count-in and the intro: the first line waits in white at the reading spot.
      '#oot-stagemode .sl-line.ready{opacity:1;font-size:var(--sl-cur);font-weight:800;color:#fff;border-left-color:#3a4a6a;padding-top:.14em;padding-bottom:.14em}',
      // The panel above the reading spot (Start, get ready, the cue bar, the count-in, the intro, Song done). place()
      // sizes it to end just above the first line; everything in it scales with that space (container units).
      '#oot-stagemode .sl-over{position:absolute;left:0;right:0;top:0;height:36%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;background:#000;container-type:size;overflow:hidden}',
      '#oot-stagemode .sl-over[hidden]{display:none}',
      '#oot-stagemode .sl-in{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:clamp(4px,3cqh,14px);max-width:100%}',
      // A short panel on a wide screen (a tablet on its side): side by side, so the words stay big.
      '@container (max-height:170px) and (min-width:560px){#oot-stagemode .sl-in{flex-direction:row;gap:clamp(16px,3vw,36px)}#oot-stagemode .sl-in .sl-count,#oot-stagemode .sl-in .sl-count.cue{font-size:clamp(40px,84cqh,200px)}#oot-stagemode .sl-in .sl-start{height:clamp(56px,70cqh,120px)}#oot-stagemode .sl-in .sl-say{text-align:left;max-width:22em}#oot-stagemode .sl-in .sl-beats{font-size:clamp(15px,22cqh,32px);flex-wrap:nowrap}#oot-stagemode .sl-in .sl-ring{width:clamp(56px,80cqh,150px);height:clamp(56px,80cqh,150px)}#oot-stagemode .sl-in .sl-get{font-size:clamp(26px,40cqh,84px)}}',
      '#oot-stagemode .sl-over .sl-say{font-size:clamp(13px,min(3.6vw,10cqh),24px);color:#9fb3d9;line-height:1.3;max-width:34em}',
      '#oot-stagemode .sl-plan b{font-family:"Russo One","Exo 2",system-ui,sans-serif;font-weight:900;font-synthesis:none;letter-spacing:.04em;color:#fff;white-space:nowrap}',
      '#oot-stagemode .sl-plan b.n{color:#ffd84a}',
      '#oot-stagemode .sl-over .sl-start{min-height:64px;height:clamp(64px,46cqh,124px);width:min(100%,560px);font-size:clamp(26px,min(8vw,22cqh),48px);font-weight:800;border-radius:22px!important;border:3px solid #ffd84a!important;color:#ffd84a!important;-webkit-text-fill-color:#ffd84a!important;background:#2a2206!important}',
      '#oot-stagemode .sl-done{font:900 clamp(26px,min(8vw,24cqh),64px)/1 "Russo One","Exo 2",system-ui,sans-serif;font-synthesis:none;color:#7fe3bd}',
      '#oot-stagemode .sl-over .sl-again{min-height:56px;height:clamp(56px,32cqh,88px);min-width:min(100%,300px);font-size:clamp(18px,min(5vw,15cqh),30px);font-weight:700;border-radius:16px!important}',
      // The cue and count words: the heaviest type on the screen, readable from a drum stool. READY · SET in white,
      // the numbers in gold, Play in green. Each word pops in on its click.
      '#oot-stagemode .sl-count{font:900 clamp(56px,min(22vw,74cqh),220px)/.92 "Russo One","Exo 2",system-ui,sans-serif;font-synthesis:none;letter-spacing:.02em;color:#ffd84a;text-shadow:0 0 .35em rgba(255,216,74,.28)}',
      '#oot-stagemode .sl-count.cue{color:#fff;font-size:clamp(48px,min(17vw,70cqh),200px);text-shadow:0 0 .3em rgba(255,255,255,.22)}',
      '#oot-stagemode .sl-count.cue.num{color:#ffd84a;text-shadow:0 0 .35em rgba(255,216,74,.28)}',
      // The count-in's last bar: green, its first beat the brighter of the two (Play's green).
      '#oot-stagemode .sl-count.last{color:#2fb98a;text-shadow:0 0 .35em rgba(47,185,138,.35)}',
      '#oot-stagemode .sl-count.last.down{color:#7fe3bd;text-shadow:0 0 .4em rgba(127,227,189,.45)}',
      '#oot-stagemode .sl-count small{display:block;font:700 clamp(13px,min(3.4vw,9cqh),22px) "Exo 2",system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#9fb3d9;margin-bottom:clamp(2px,2cqh,10px);text-shadow:none}',
      '#oot-stagemode .sl-count.a{animation:sl-popa .16s ease-out}',
      '#oot-stagemode .sl-count.b{animation:sl-popb .16s ease-out}',
      '@keyframes sl-popa{from{transform:scale(1.12)}to{transform:none}}',
      '@keyframes sl-popb{from{transform:scale(1.12)}to{transform:none}}',
      '@media (prefers-reduced-motion:reduce){#oot-stagemode .sl-count.a,#oot-stagemode .sl-count.b{animation:none}}',
      // Get ready: a ring on the click (the beat of the bar) beside a bold GET READY.
      '#oot-stagemode .sl-settle{display:flex;align-items:center;gap:clamp(12px,3vw,28px)}',
      '#oot-stagemode .sl-ring{--p:0;flex:0 0 auto;width:clamp(56px,min(18vw,48cqh),150px);height:clamp(56px,min(18vw,48cqh),150px);border-radius:50%;display:flex;align-items:center;justify-content:center;background:conic-gradient(#ffd84a calc(var(--p)*1turn),#1a2742 0);position:relative}',
      '#oot-stagemode .sl-ring::before{content:"";position:absolute;inset:clamp(5px,1.4vw,10px);border-radius:50%;background:#000}',
      '#oot-stagemode .sl-ring b{position:relative;font:900 clamp(22px,6vw,48px) "Russo One","Exo 2",system-ui,sans-serif;font-synthesis:none;color:#fff}',
      '#oot-stagemode .sl-get{font:900 clamp(26px,min(9vw,26cqh),84px)/1 "Russo One","Exo 2",system-ui,sans-serif;font-synthesis:none;letter-spacing:.03em;color:#fff;text-align:left}',
      // The whole routine in one row: the cue words, then the count-in; done words dim, the word on now lit.
      '#oot-stagemode .sl-beats{display:flex;flex-wrap:wrap;justify-content:center;align-items:baseline;gap:4px clamp(8px,2.2vw,18px);font:900 clamp(15px,min(4vw,10cqh),32px) "Russo One","Exo 2",system-ui,sans-serif;font-synthesis:none;color:#34456a}',
      '#oot-stagemode .sl-beats i{width:1px;align-self:stretch;background:#2b3f66;margin:0 clamp(2px,1vw,8px)}',
      '#oot-stagemode .sl-beats .done{color:#64779e}',
      '#oot-stagemode .sl-beats .on{color:#fff}',
      '#oot-stagemode .sl-beats .n.on{color:#ffd84a}',
      '#oot-stagemode .sl-beats.last .n.on,#oot-stagemode .sl-beats.last em.on{color:#7fe3bd}',
      // First song of the night only: how to catch up, faint, at the very bottom.
      '#oot-stagemode .sl-hint{text-align:center;font-size:clamp(13px,3.3vw,20px);color:#5d6680;padding:4px 0 clamp(8px,1.4vh,14px)}',
      '#oot-stagemode .sl-hint[hidden]{display:none}',
      // A song with no timing yet: what the line is doing, at Ready and (quietly) under the words while it plays.
      '#oot-stagemode .sl-even{font-size:clamp(14px,3.3vw,22px);color:#c9d8f5;line-height:1.3;border-left:3px solid #8a93a8;padding-left:8px}',
      '#oot-stagemode .sl-evenrun{text-align:center;font-size:clamp(13px,3.1vw,19px);color:#8a93a8;padding:4px 0 clamp(8px,1.4vh,14px)}',
      '#oot-stagemode .sl-evenrun[hidden]{display:none}',
      // The count-in's bars: "×3" under Start, "bar 2 of 3" while counting.
      '#oot-stagemode .sl-beats em{font-style:normal;color:#64779e;font-size:.8em}',
      '#oot-stagemode .sl-beats em.on{color:#ffd84a}',
      // The way to the first line: one slim line, its number in gold. Never taller than the room above the words (--sl-room).
      '#oot-stagemode .sl-over.slim{container-type:normal;justify-content:flex-end;background:none}',
      '#oot-stagemode .sl-slim{font-size:min(max(13px,min(36px,calc(var(--sl-base)*.6))),calc(var(--sl-room,99px)/1.12));line-height:1.1;font-weight:600;color:#9fb3d9;white-space:nowrap}',
      '#oot-stagemode .sl-slim b{font:900 min(60px,var(--sl-base),calc(var(--sl-room,99px)/1.12))/1.1 "Russo One","Exo 2",system-ui,sans-serif;font-synthesis:none;color:#ffd84a;margin-left:.25em}',
      '#oot-stagemode .sl-slim.play b{color:#7fe3bd;margin:0}',
      '#oot-stagemode .sl-ctl{display:flex;gap:clamp(6px,1.6vw,12px);padding:8px 0 clamp(8px,1.4vh,14px);justify-content:center}',
      '#oot-stagemode .sl-ctl[hidden],#oot-stagemode .sl-ctl button[hidden]{display:none}',
      // Before the song: a small Cancel (the back pedal does the same).
      '#oot-stagemode .sl-ctl .sl-cancel{flex:0 0 auto;min-height:48px;min-width:min(46%,220px);font-size:clamp(16px,3.8vw,24px);font-weight:600;border-radius:14px!important;color:#c9d8f5!important;-webkit-text-fill-color:#c9d8f5!important}',
      // Stage settings → Show line buttons: big buttons under the words while the song plays.
      '#oot-stagemode .sl-ctl .sl-lb{flex:1;min-height:clamp(64px,10vmin,96px);font-size:clamp(17px,4.2vw,30px);font-weight:700;border-radius:14px!important}',
      '#oot-stagemode .sl-ctl .sl-next{flex:1.6;background:#13254a!important;border-color:#4a9eff!important}',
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
    var count = L.countIn(doc, clock ? clock.beatMs : 0, clock ? clock.beatsPerBar : 0, CL ? CL.prefs().countBars : null);
    // No timing yet: an even pace from the song's length, else its BPM (STAGE-GIG-FIXES). Taps and the pedal correct it.
    var even = !timing && n ? L.evenTimes(ls, { dur: L.durSec(it.dur), beatMs: clock ? clock.beatMs : 0, clicks: clock ? clock.beatsPerBar : 4 }) : null;
    if (even) times = even.times;
    var words = L.cueWords(count.clicks, count.bars);
    var PRE = { settle: 1, cue: 1, count: 1 };   // after Start, before the song
    var k = ctx.memKey || 'x';
    var S = mem[k] || (mem[k] = { phase: 'ready', cur: -1, guess: false, songAt: 0, cueAt: 0, countAt: 0, settleMs: 0, follow: null, hint: false });
    var hold = null, timer = null, dead = false;
    var ov = ctx.ov || document.getElementById('oot-stagemode');
    var sp = SP();

    body.className = 'sm-body sm-lyr';
    body.textContent = '';
    var wrap = el('div', 'sl');
    // Ready only: song info (Stage settings), the band note, my cue, and the no-tempo line with Tap tempo.
    var pre = el('div', 'sl-pre');
    var mt = clock && clock.meter;
    if (sp.songInfo) {
      var facts = el('div', 'sl-facts');
      if (it.key) { var kf = el('span', 'sl-key'); kf.appendChild(el('small', '', 'Key')); kf.appendChild(document.createTextNode(it.key)); facts.appendChild(kf); }
      if (bpm) { var bf = el('span', 'sl-bpm'); bf.appendChild(el('small', '', 'BPM')); bf.appendChild(document.createTextNode(String(bpm))); facts.appendChild(bf); }
      if (mt) { var tf = el('span', 'sl-ts'); tf.appendChild(el('small', '', 'Time')); tf.appendChild(document.createTextNode(mt.ts)); facts.appendChild(tf); }
      if (facts.childNodes.length) pre.appendChild(facts);
    }
    if (it.note) pre.appendChild(el('div', 'sl-note', 'Band note: ' + it.note));
    if (it.cue) pre.appendChild(el('div', 'sl-note cue', 'My cue: ' + it.cue));
    // One notice, never two (STAGE-GIG-DUPES): a song with no tempo says it all in its no-tempo line.
    if (even && !(ctx.tempoLine && ctx.tempoLine.getAttribute('data-says') === 'words')) pre.appendChild(el('div', 'sl-even', 'Not set to scroll yet · the words will move at an even pace.'));
    if (ctx.tempoLine) pre.appendChild(ctx.tempoLine);
    wrap.appendChild(pre);
    // The click: the two boxes, one in each top corner of Stage mode (hidden unless the click is Visual or Both).
    var bx = clock && CL ? CL.boxes(clock) : null;
    if (bx && ctx.boxSlots) bx.split(ctx.boxSlots[0], ctx.boxSlots[1]);
    else if (bx && ctx.boxSlot) { ctx.boxSlot.textContent = ''; ctx.boxSlot.appendChild(bx.el); }
    var view = el('div', 'sl-view');
    var col = el('div', 'sl-col drag');   // drawn in its place: the words never slide in
    // The column: part names (an instrumental part's line already names it), performer notes from a ChordPro import
    // where they come, and the lines (bold, italic or highlighted as imported; chords never shown here yet).
    var rows = ls.map(function (l, i) {
      var deco = [];
      if (l.first && !l.inst) { var h = el('div', 'sl-ph', l.label); h.setAttribute('aria-hidden', 'true'); col.appendChild(h); deco.push(h); }
      (l.notes || []).forEach(function (nt) { var ne = el('div', 'sl-nt' + (nt.s === 'h' ? ' nh' : ''), nt.text); col.appendChild(ne); deco.push(ne); });
      var f = l.fmt || '';
      var r = el('div', 'sl-line' + (l.inst ? ' inst' : '') + (f.indexOf('b') >= 0 ? ' lf-b' : '') + (f.indexOf('i') >= 0 ? ' lf-i' : '') + (f.indexOf('h') >= 0 ? ' lf-h' : ''), l.inst ? '♪ ' + l.text : l.text);
      r.setAttribute('data-i', String(i));
      col.appendChild(r);
      (l.after || []).forEach(function (nt) { var ne = el('div', 'sl-nt' + (nt.s === 'h' ? ' nh' : ''), nt.text); col.appendChild(ne); deco.push(ne); });
      r.deco = deco;
      r.headEl = deco.length && deco[0].compareDocumentPosition(r) & 4 ? deco[0] : null;   // the first thing above the line
      return r;
    });
    view.appendChild(col);
    var over = el('div', 'sl-over');
    view.appendChild(over);
    var sr = el('div', 'sl-sr'); sr.setAttribute('aria-live', 'polite'); view.appendChild(sr);
    wrap.appendChild(view);
    var hint = el('div', 'sl-hint', 'Drag to look · tap your line to catch up'); hint.hidden = true;
    wrap.appendChild(hint);
    var evenRun = el('div', 'sl-evenrun', 'Not set to scroll yet · moving at an even pace'); evenRun.hidden = true;
    wrap.appendChild(evenRun);
    var ctl = el('div', 'sl-ctl');
    var cCancel = button('sl-cancel', 'Cancel', 'Cancel: back to Start');
    cCancel.onclick = function (e) { e.stopPropagation(); stop('ready'); };
    ctl.appendChild(cCancel);
    var lb = [];
    if (sp.lineButtons) {
      var cPrev = button('sl-lb sl-prev', '‹ Line', 'Back a line'), cNext = button('sl-lb sl-next', 'Line ›', 'Next line'), cPart = button('sl-lb sl-npart', 'Part »', 'Next part');
      cPrev.onclick = function (e) { e.stopPropagation(); step(-1); };
      cNext.onclick = function (e) { e.stopPropagation(); step(1); };
      cPart.onclick = function (e) { e.stopPropagation(); var to = nextPartFrom(S.cur); if (to >= 0) jump(to, true); };
      lb = [cPrev, cNext, cPart];
      lb.forEach(function (b) { ctl.appendChild(b); });
    }
    wrap.appendChild(ctl);
    body.appendChild(wrap);

    function partOf(i) { var p = 0; for (var j = 0; j < parts.length; j++) if (parts[j].at <= i) p = j; return p; }
    function nextPartFrom(i) { var p = partOf(Math.max(0, i)); return p + 1 < parts.length ? parts[p + 1].at : -1; }

    // ---- Touch: tap your line, drag to look (never moves the line), a press on a sung line ----
    var tp = null, look = null, lookT = null, shown = 0;
    function endLook(glides) {
      clearTimeout(lookT); lookT = null;
      if (!look) return;
      look = null; wrap.classList.remove('looking'); col.classList.remove('drag');
      if (glides) glide();
      place();
    }
    /** STAGE-FULL: a tap only shows the buttons or puts them away; after a drag to look, a tap on a line is meant for the line. */
    function bare() { return !look && !!(ctx.bare && ctx.bare()); }
    function cancelTouch() {
      if (!tp) return;
      clearTimeout(tp.holdT);
      if (tp.row) tp.row.classList.remove('pressing');
      var wasDrag = tp.drag; tp = null;
      if (wasDrag) { col.classList.remove('drag'); lookT = setTimeout(function () { endLook(true); }, LOOK_MS); }
    }
    view.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button')) return;
      if (tp || (ctx.pinching && ctx.pinching())) { cancelTouch(); return; }   // a second finger: a pinch, never a tap
      var r = e.target.closest('.sl-line'), i = r ? Number(r.getAttribute('data-i')) : -1;
      tp = { id: e.pointerId, x: e.clientX, y: e.clientY, t: now(), i: i, row: r, moved: false, drag: false, held: false, base: shown };
      // A line already sung: a 0.3 s press, so a brush never jumps back a verse.
      if (r && S.phase === 'run' && S.cur >= 0 && i < S.cur && !bare()) {
        r.classList.add('pressing');
        tp.holdT = setTimeout(function () {
          if (!tp || tp.moved || tp.i !== i) return;
          tp.held = true; r.classList.remove('pressing');
          endLook(false); jump(i, true);
        }, BACK_MS);
      }
    });
    view.addEventListener('pointermove', function (e) {
      if (!tp || e.pointerId !== tp.id) return;
      if (ctx.pinching && ctx.pinching()) { cancelTouch(); return; }
      var dx = e.clientX - tp.x, dy = e.clientY - tp.y;
      if (!tp.moved && (Math.abs(dx) >= TAP_PX || Math.abs(dy) >= TAP_PX)) {
        tp.moved = true; clearTimeout(tp.holdT); if (tp.row) tp.row.classList.remove('pressing');
        if (Math.abs(dy) >= Math.abs(dx)) {
          tp.drag = true; clearTimeout(lookT);
          look = { base: look ? look.base + look.dy : tp.base, dy: 0 };
          wrap.classList.add('looking'); col.classList.add('drag');
          S.hint = false;
        }
      }
      if (tp.drag && look) { look.dy = dy; col.style.transform = 'translateY(' + Math.round(look.base + dy) + 'px)'; }
    });
    view.addEventListener('pointerup', function (e) {
      if (!tp || e.pointerId !== tp.id) return;
      var t = tp; tp = null;
      clearTimeout(t.holdT); if (t.row) t.row.classList.remove('pressing');
      if (t.drag) { col.classList.remove('drag'); look.base += look.dy; look.dy = 0; lookT = setTimeout(function () { endLook(true); }, LOOK_MS); return; }
      if (!t.moved && !t.held && bare()) { ctx.wake(); return; }
      if (t.moved || t.held || t.i < 0) return;
      if (now() - t.t >= TAP_MS) return;   // a long touch isn't a tap
      if (S.phase !== 'run') return;   // Start first; a tap never starts a song by accident
      if (S.cur >= 0 && t.i < S.cur) return;   // a sung line needs the press
      endLook(false);
      S.hint = false;
      jump(t.i, false);
    });
    view.addEventListener('pointercancel', function (e) { if (tp && e.pointerId === tp.id) cancelTouch(); });

    /** STAGE-TABLET-1: the panel (Start, the count-in, Song done) is whole at every text size; the waiting words give way
     *  below it. At 100% it takes the space it always took, unless what's in it wouldn't fit. */
    var roomKey = '', room = 0;
    function panelRoom(h, H) {
      var k = (S.phase === 'done') + '|' + H + '|' + view.clientWidth, box = over.firstChild;
      if (k !== roomKey) { roomKey = k; room = 0; }
      if (over.hidden || !box) return h;
      var bigger = (parseFloat(getComputedStyle(ov || wrap).getPropertyValue('--sm-scale')) || 1) > 1;
      h = Math.max(h, room, bigger ? Math.round(H * 0.3) : 0);
      // What's in the panel grows a little with it, so ask again until it fits.
      for (var j = 0; j < 8; j++) {
        if (over.style.height !== h + 'px') over.style.height = h + 'px';
        var want = Math.min(H, box.offsetHeight);
        if (want <= h) break;
        h = room = want;
      }
      return h;
    }
    var zoom = null;   // two fingers on the words: { k (times bigger), x, y (between the fingers, in the view) }
    function put() { col.style.transform = zoom ? 'translate(' + (zoom.x * (1 - zoom.k)).toFixed(1) + 'px,' + (zoom.y - zoom.k * (zoom.y - shown)).toFixed(1) + 'px) scale(' + zoom.k.toFixed(4) + ')' : 'translateY(' + shown + 'px)'; }
    /** While the fingers move: only stretched, nothing laid out. x, y: the point between them when they landed. */
    function stretch(k, x, y) {
      if (!zoom) {
        var vr = view.getBoundingClientRect(); endLook(false);
        zoom = { k: 1, x: x - vr.left - col.offsetLeft, y: y - vr.top }; col.classList.add('drag'); col.style.transformOrigin = '0 0';
      }
      zoom.k = k; put();
    }
    /** They let go: the words wrap to their new size once, the gold line where it was, then glide to their place. */
    function stretched() {
      if (!zoom) { dirty = true; paint(); return; }
      var r = rows[Math.max(0, S.cur)], was = zoom.y - zoom.k * (zoom.y - shown - (r ? r.wasTop : 0)); zoom = null;
      dirty = true; paint();
      if (!r) return;
      var to = shown, H = view.clientHeight; shown = Math.round(Math.max(-r.offsetHeight / 2, Math.min(H - r.offsetHeight / 2, was)) - r.offsetTop); put();
      void col.offsetWidth; shown = to; col.classList.remove('drag'); glide(); put();
    }
    var glideT = null;
    function glide() { col.classList.add('glide'); clearTimeout(glideT); glideT = setTimeout(function () { col.classList.remove('glide'); }, 500); }
    /** Where the current line sits: about a third down, with the last 2 sung lines above it (3 on a tall screen), and
     *  the line and at least the next 2 always on screen. Before the song the panel above ends just over it. */
    function place() {
      var i = S.cur < 0 ? 0 : S.cur, r = rows[i]; if (!r) return;
      var H = view.clientHeight, top;
      var run = S.phase === 'run';   // waiting for the first line too: it sits where it will be sung, and doesn't move again
      var base = run && i === 0 ? parseFloat(getComputedStyle(r).fontSize) / 1.2 : 0, lead = r.headEl ? r.offsetTop - r.headEl.offsetTop : 0;
      if (run) {
        var back = H >= 900 ? 3 : 2, pr = rows[Math.max(0, i - back)];
        var above = r.offsetTop - (i - back >= 0 ? pr.offsetTop : (rows[0].headEl ? rows[0].headEl.offsetTop : rows[0].offsetTop));
        var spot = Math.min(H * 0.36, Math.max(H * 0.18, above + 8, base ? base * 1.25 + lead + 4 : 0));   // room above line 1 for the slim countdown; about a third down at most, never jammed at the top
        var last = rows[Math.min(n - 1, i + 2)];
        var need = last.offsetTop + last.offsetHeight - r.offsetTop;   // the line and the next 2 (with any part name between)
        top = Math.max(0, Math.min(spot, H - need - 4));
      } else {
        var lastR = rows[Math.min(n - 1, i + 1)];
        var needR = lastR.offsetTop + lastR.offsetHeight - (r.headEl ? r.headEl.offsetTop : r.offsetTop);
        top = Math.max(0, Math.min(H * (S.phase === 'ready' ? 0.4 : 0.42), H - needR - 4));
      }
      var lift = run && S.cur >= 0 ? 0 : lead;
      var oh = Math.max(0, Math.round(top - lift - 4));
      if (!run) {
        var fit = panelRoom(oh, H);
        if (fit > oh) { oh = fit; top = fit + lift + 4; }   // the part's name just under the panel, then its first line
      } else {
        if (oh < 16) oh = 0;   // big words on a small screen: no room for a countdown anyone could read
        over.style.setProperty('--sl-room', oh + 'px');
      }
      r.wasTop = r.offsetTop; shown = Math.round(top - r.offsetTop);
      if (!look) put();
      if (over.style.height !== oh + 'px') over.style.height = oh + 'px';
    }
    function barsText() { return count.bars + ' bar' + (count.bars === 1 ? '' : 's'); }
    /** The routine as words under the big word: cue words, then the count-in. */
    function beatRow() {
      var bs = el('div', 'sl-beats'); bs.setAttribute('aria-hidden', 'true');
      words.cue.forEach(function (w) { bs.appendChild(el('span', 'c', w)); });
      bs.appendChild(el('i'));
      words.count.slice(0, count.clicks).forEach(function (w) { bs.appendChild(el('span', 'n', w)); });   // one bar's numbers
      if (count.bars) bs.appendChild(el('em', 'sl-bars', barsText()));
      return bs;
    }
    function settleNow() { return CL ? CL.settleFor(count.bars ? count.beatMs : 0, count.clicks, doc.settleBars) : { ms: 0 }; }
    function sayOver() {
      over.textContent = ''; over.classList.toggle('slim', S.phase === 'run');
      var box = el('div', 'sl-in'); over.appendChild(box);
      if (S.phase === 'done') {
        box.appendChild(el('div', 'sl-done', 'Song done'));
        var again = button('sl-again', '↺ Start again');
        again.onclick = function (e) { e.stopPropagation(); begin(); };
        box.appendChild(again);
      } else if (S.phase === 'ready') {
        var b = button('sl-start', '▶ Start');
        b.onclick = function (e) { e.stopPropagation(); begin(); };
        box.appendChild(b);
        // Under Start, in one line: "or stomp · click 1 bar · READY SET 3 4 · count 3 bars".
        var say = el('div', 'sl-say sl-plan');
        var sf = settleNow(), bits = [document.createTextNode('or stomp')];
        if (count.bars) {
          if (sf.ms > 0) bits.push(document.createTextNode('click ' + sf.bars + ' bar' + (sf.bars === 1 ? '' : 's')));
          bits.push(el('b', 'c', words.cue.join(' ')));
          var cn = document.createDocumentFragment(); cn.appendChild(document.createTextNode('count ')); cn.appendChild(el('b', 'n', barsText())); bits.push(cn);
        } else bits.push(document.createTextNode(count.secs ? count.secs + '-second countdown' : 'no countdown'));
        bits.forEach(function (x, j) { if (j) say.appendChild(document.createTextNode(' · ')); say.appendChild(x); });
        box.appendChild(say);
      } else if (S.phase === 'settle') {
        var row = el('div', 'sl-settle');
        var ring = el('div', 'sl-ring'); ring.appendChild(el('b', '', ''));
        row.appendChild(ring);
        row.appendChild(el('div', 'sl-get', 'Get ready'));
        box.appendChild(row);
        if (count.bars) box.appendChild(beatRow());
      } else if (S.phase === 'cue' || S.phase === 'count') {
        var c = el('div', 'sl-count' + (S.phase === 'cue' ? ' cue' : '')); c.setAttribute('aria-live', 'assertive');
        box.appendChild(c);
        if (count.bars) box.appendChild(beatRow());
      } else if (S.phase === 'run' && S.cur < 0) {
        var slim = el('div', 'sl-slim'); slim.appendChild(document.createTextNode('')); slim.appendChild(el('b')); box.appendChild(slim);
      }
    }
    var lastOver = '', lastPhase = '', lastRows = '', dirty = true;   // dirty: the size of something changed, so measure again
    function paint() {
      if (dead) return;
      var t = now();
      var running = !!PRE[S.phase] || S.phase === 'run';
      if (ov) ov.classList.toggle('sm-running', running);
      if (S.phase !== lastPhase) { lastPhase = S.phase; if (ctx.onPhase) try { ctx.onPhase(S.phase); } catch (e) {} }
      var waiting = S.cur < 0 || S.phase === 'ready' || S.phase === 'done';
      var ovKey = S.phase + (S.phase === 'run' && S.cur < 0 ? ':intro' : '') + '|' + (CL && S.phase === 'ready' ? CL.prefs().settleBars : '');
      if (ovKey !== lastOver) { lastOver = ovKey; dirty = true; sayOver(); }
      over.hidden = !(S.phase !== 'run' || S.cur < 0);
      if (S.phase === 'settle') {
        var rg = over.querySelector('.sl-ring');
        var pr = S.settleMs > 0 ? Math.max(0, Math.min(1, 1 - (S.cueAt - t) / S.settleMs)) : 1;
        // On the click: the beat of the bar (1 2 3 4 …) while getting ready; seconds left with no BPM.
        var w = count.bars ? String(((Math.floor((t - S.cueAt) / count.beatMs + 1e-6) % count.clicks) + count.clicks) % count.clicks + 1) : String(Math.max(1, Math.ceil((S.cueAt - t) / 1000 - 1e-6)));
        if (rg) { pr = pr.toFixed(2); if (rg.getAttribute('data-p') !== pr) { rg.setAttribute('data-p', pr); rg.style.setProperty('--p', pr); } if (rg.firstChild.textContent !== w) rg.firstChild.textContent = w; rg.setAttribute('data-n', w); }
      } else if (S.phase === 'cue' || S.phase === 'count') {
        // The big word on each click, and the row lit where he is in the whole routine (cue words, then the count).
        var c = over.querySelector('.sl-count'), big, k2 = -1, sub = '';
        if (!count.bars) { big = String(Math.max(1, Math.ceil((S.songAt - t) / 1000 - 1e-6))); sub = 'Starts in'; }
        else if (S.phase === 'cue') { k2 = Math.max(0, Math.min(count.clicks - 1, Math.floor((t - S.cueAt) / count.beatMs + 1e-6))); big = words.cue[k2]; }
        else { var kk = Math.max(0, Math.min(words.count.length - 1, Math.floor((t - S.countAt) / count.beatMs + 1e-6))); big = words.count[kk]; k2 = count.clicks + kk % count.clicks; var barNo = Math.floor(kk / count.clicks) + 1; }
        var bt = over.querySelector('.sl-bars');
        if (bt) { var fin = barNo === count.bars, btx = fin ? 'Last bar' : barNo ? 'bar ' + barNo + ' of ' + count.bars : barsText();
          if (bt.textContent !== btx) {
            bt.textContent = btx; bt.classList.toggle('on', S.phase === 'count'); bt.parentNode.classList.toggle('last', fin);
            if (barNo) bt.parentNode.querySelector('.n').textContent = String(barNo);   // this bar's own words: 2 2 3 4
          } }
        if (c && (c.getAttribute('data-n') !== big || c.getAttribute('data-k') !== String(k2 + (barNo || 0) * 100))) {
          c.setAttribute('data-k', String(k2 + (barNo || 0) * 100));
          c.setAttribute('data-n', big); c.textContent = big; if (sub) c.insertBefore(el('small', '', sub), c.firstChild);
          c.classList.toggle('last', !!count.bars && barNo === count.bars); c.classList.toggle('down', !!barNo && kk % count.clicks === 0);
          c.classList.toggle('num', S.phase === 'cue' && /^\d/.test(big));   // READY SET in white, then gold numbers
          var pop = c.classList.contains('a') ? 'b' : 'a'; c.classList.remove('a', 'b'); c.classList.add(pop);
          over.querySelectorAll('.sl-beats span').forEach(function (x, j) { x.classList.toggle('on', j === k2); x.classList.toggle('done', j < k2); });
        }
      } else if (S.phase === 'run' && S.cur < 0) {
        var ci = over.querySelector('.sl-slim'), u = S.follow ? S.follow.until(0, t) : 0;
        var play = t - S.songAt < (count.bars ? count.beatMs : 600);   // "… 3, 4, play": the song's first beat
        var num = play ? 'Play' : (u != null && u > 0 ? String(Math.ceil(u)) : '');
        if (ci.getAttribute('data-n') !== num) { ci.setAttribute('data-n', num); ci.firstChild.data = play || !num ? '' : 'First line in'; ci.lastChild.textContent = num; ci.classList.toggle('play', play); }
      }
      // The words, the buttons and their places: only when something changed (this runs 50 times a second).
      var rk = S.phase + '|' + S.cur + '|' + S.hint;
      if (rk === lastRows && !dirty) return;
      if (rk !== lastRows) paintRows(waiting);
      lastRows = rk; dirty = false;
      place();
    }
    function paintRows(waiting) {
      var curPart = waiting ? -1 : (ls[S.cur] || {}).part;
      var put = function (x, v) { if (x.dd !== v) { x.dd = v; x.setAttribute('data-d', v); } };
      rows.forEach(function (r, i) {
        var d = waiting ? i : i - S.cur;
        var k = !waiting && d === 0 ? 'cur' : waiting && i === 0 ? 'ready' : '';
        if (r.kind !== k) {
          r.kind = k; r.classList.toggle('cur', k === 'cur'); r.classList.toggle('ready', k === 'ready');
          if (k === 'cur') r.setAttribute('aria-current', 'true'); else r.removeAttribute('aria-current');
        }
        var dd = d < -3 ? 'p' : d > 8 ? 'f' : String(d);
        put(r, dd);
        r.deco.forEach(function (x) {
          put(x, waiting && i === 0 ? '0' : dd);
          var on = ls[i].part === curPart;
          if (x.on !== on && x.classList.contains('sl-ph')) { x.on = on; x.classList.toggle('on', on); }
        });
      });
      ctl.hidden = !(PRE[S.phase] || (S.phase === 'run' && lb.length));
      cCancel.hidden = !PRE[S.phase];
      lb.forEach(function (x) { x.hidden = S.phase !== 'run'; });
      if (lb.length) lb[2].disabled = nextPartFrom(S.cur) < 0;
      hint.hidden = !(S.phase === 'run' && S.hint);
      evenRun.hidden = !(even && S.phase === 'run');
      if (ctx.onLine) ctx.onLine(S.phase === 'run' ? S.cur : -1, n);
      if (!waiting && ls[S.cur] && sr.getAttribute('data-i') !== String(S.cur)) { sr.setAttribute('data-i', String(S.cur)); sr.textContent = ls[S.cur].text; }
    }
    function tick() {
      if (dead) return;
      var t = now();
      if (S.phase === 'settle' && t >= S.cueAt) S.phase = count.bars ? 'cue' : 'count';
      if (S.phase === 'cue' && t >= S.countAt) S.phase = 'count';
      if (S.phase === 'count' && t >= S.songAt) startSong();
      else if (S.phase === 'run' && S.follow) {
        var a = S.follow.at(t);
        if (a.i !== S.cur) S.cur = a.i;   // never "guessing": the line just moves on
        // The song ends by itself after the last line (its length: the gap before it, 2 to 8 s).
        if (S.cur === n - 1 && times && n) {
          var tail = n > 1 ? Math.max(2, Math.min(8, times[n - 1] - times[n - 2])) : 4;
          var u = S.follow.until(n - 1, t);
          if (u != null && u < -tail) { finish(); return; }
        }
      }
      paint();
      edge(t);
    }
    // Between Start and the song's beat 1 the screen also wakes exactly on the next beat, so each big word appears on
    // its click rather than up to one 20 ms tick late.
    var edgeT = null;
    function edge(t) {
      clearTimeout(edgeT); edgeT = null;
      if (dead || !(S.phase === 'settle' || S.phase === 'cue' || S.phase === 'count')) return;
      var b = count.beatMs, next;
      if (b > 0) next = S.cueAt + (Math.floor((t - S.cueAt) / b) + 1) * b;
      else next = [S.cueAt, S.countAt, S.songAt].filter(function (x) { return x > t; })[0];
      if (next != null && next - t < 1000) edgeT = setTimeout(tick, Math.max(0, Math.ceil(next - t)));
    }
    function ensureTimer() { if (!timer) timer = setInterval(tick, 20); }
    /** Start: the click starts now; get ready (1 bar by default), the cue bar, then the count-in, each on the click.
     *  With the click set to Audio or Both, the cue and count words are booked on their beats as well. */
    function begin() {
      if (CL) CL.unlock();
      var settle = settleNow();
      S.cur = -1; S.guess = false; S.follow = null;
      S.phase = settle.ms > 0 ? 'settle' : (count.bars ? 'cue' : 'count');
      S.settleMs = settle.ms; S.cueAt = now() + settle.ms; S.countAt = S.cueAt + count.cueMs; S.songAt = S.countAt + count.ms;
      paint();   // the big change of screen first, so the first flash isn't held up behind it
      var first = now();
      if (clock && count.bars) {
        if (clock.running()) clock.stop();
        clock.start();   // the first click sounds (and flashes) now
        first = clock.origin();
      }
      plan(first + settle.ms, settle.ms);
      ensureTimer();
      tick();
    }
    function plan(cueAt, settleMs) {
      S.settleMs = settleMs; S.cueAt = cueAt;
      if (clock && count.bars) clock.align(cueAt);   // the click's beat 1 (accented) is the cue bar's READY
      S.countAt = cueAt + count.cueMs; S.songAt = S.countAt + count.ms;
      if (clock && count.bars) clock.last(S.songAt - count.clicks * count.beatMs, S.songAt);
      if (clock && count.bars && clock.say) {
        var list = [];
        words.cue.forEach(function (w, j) { list.push({ at: S.cueAt + j * count.beatMs, word: w, kind: 'cue', down: j === 0 }); });
        words.count.forEach(function (w, j) { list.push({ at: S.countAt + j * count.beatMs, word: w, kind: 'count', down: j % count.clicks === 0 }); });
        clock.say(list);
      }
    }
    /** Go now (the pedal while getting ready): the cue bar starts on the click's next beat, or the one after when that is
     *  so close that its flash and sound are already on their way (its box would change color mid-flash). */
    function skipSettle() {
      if (S.phase !== 'settle') return;
      var t = now();
      plan(clock && count.bars ? clock.nextBeat(t + Math.min(150, count.beatMs / 4)) : t, 0);
      S.phase = count.bars ? 'cue' : 'count';
      tick();
    }
    function startSong() {
      S.phase = 'run';
      // The hint, on the first song of the night only.
      var seen = ''; try { seen = localStorage.getItem(HINT) || ''; } catch (e) {}
      S.hint = seen !== day();
      try { localStorage.setItem(HINT, day()); } catch (e) {}
      S.guess = false; glide();   // the big words go and the lyrics move up, once
      if (times) { S.follow = L.follower(times); S.follow.start(S.songAt); S.cur = S.follow.at(now()).i; }
      else S.cur = 0;
      paint();
    }
    function stop(phase) {
      endLook(false); cancelTouch();
      S.phase = phase; S.cur = -1; S.guess = false; S.follow = null; S.hint = false;
      if (clock) { if (clock.say) clock.say([]); clock.stop(); if (bx) bx.paint(); }   // the click stops with the song
      paint();
    }
    function finish() { if (S.phase === 'run') stop('done'); else if (PRE[S.phase]) stop('ready'); }
    function jump(i, isPart) {
      if (S.phase !== 'run') return;
      i = Math.max(0, Math.min(n - 1, i));
      if (S.follow) S.cur = S.follow.snap(i, now(), { jump: isPart || i < S.cur }).i;
      else S.cur = i;
      paint();
    }
    function step(d) {
      if (S.phase !== 'run') return;
      if (d > 0 && S.cur >= n - 1) { finish(); return; }
      if (d < 0 && S.cur <= 0) return;
      var to = S.cur < 0 ? 0 : S.cur + d;
      endLook(false);
      if (S.follow) S.cur = S.follow.snap(to, now(), { jump: d < 0 }).i;
      else S.cur = to;
      paint();
    }
    /** Hold back: the start of the part the press began in; already there, the part before; at the very start of
     *  the song, stop it. */
    function holdBack(from) {
      var p = partOf(Math.max(0, from)), to = parts[p] ? parts[p].at : 0;
      if (to === from) { if (from <= 0) { finish(); return; } to = p > 0 ? parts[p - 1].at : 0; }
      jump(to, true);
    }

    function key(e) {
      var kk = e.key, job = pedalJob(kk);
      if (kk === 'End') { e.preventDefault(); finish(); return true; }
      if (!job) return false;
      if ((kk === ' ' || kk === 'Enter') && e.target && e.target.tagName === 'BUTTON') return false;   // a focused button keeps its own keys
      e.preventDefault();
      if (!pedalSeen()) markPedal();
      if (job === 'go') {
        if (e.repeat && !hold) return true;   // a key still held from the song before: never a new press
        if (!e.repeat) {
          hold = { at: now(), job: 'go', phase: S.phase, from: S.cur, done: false, key: kk };
          if (S.phase === 'ready') { hold.pending = true; return true; }   // on release: Start; held: next song
          if (S.phase === 'done') { hold.done = true; if (ctx.nextSong) ctx.nextSong(); return true; }
          if (S.phase === 'settle') { hold.done = true; skipSettle(); return true; }   // Go now
          if (PRE[S.phase]) { hold.done = true; return true; }   // the cue bar and the count run on; back cancels
          if (S.phase === 'run') step(1);
          return true;
        }
        if (!hold.done && hold.job === 'go' && now() - hold.at >= HOLD_MS) {
          hold.done = true;
          if (hold.phase === 'ready') { hold.pending = false; if (ctx.nextSong) ctx.nextSong(); }
          else if (hold.phase === 'run' && S.phase === 'run') { var to = nextPartFrom(hold.from); if (to >= 0) jump(to, true); }
        }
        return true;
      }
      if (job === 'back') {
        if (e.repeat && !hold) return true;
        if (!e.repeat) {
          hold = { at: now(), job: 'back', phase: S.phase, from: S.cur, done: false, key: kk };
          if (S.phase === 'run') step(-1);
          else if (PRE[S.phase]) { hold.done = true; stop('ready'); }   // Cancel
          else { hold.done = true; if (ctx.prevSong) ctx.prevSong(); }
          return true;
        }
        if (!hold.done && hold.job === 'back' && now() - hold.at >= HOLD_MS) {
          hold.done = true;
          if (hold.phase === 'run' && S.phase === 'run') holdBack(hold.from);
        }
        return true;
      }
      if (e.repeat) return true;
      if (job === 'song') { if (S.phase === 'ready' || S.phase === 'done') { if (ctx.nextSong) ctx.nextSong(); } return true; }   // never mid-song
      if (job === 'part') { if (S.phase === 'run') { var np = nextPartFrom(S.cur); if (np >= 0) jump(np, true); } return true; }
      return true;
    }
    function keyup(e) {
      if (!hold || e.key !== hold.key) return;
      var h = hold; hold = null;
      if (h.pending && !dead && S.phase === 'ready') begin();
    }
    /** A sideways swipe while the song runs moves lines, never songs. */
    function swipe(dir) { if (S.phase === 'run') { S.hint = false; step(dir); } }

    document.addEventListener('keyup', keyup, true);
    var onResize = function () { dirty = true; place(); };
    root.addEventListener('resize', onResize);
    var ro = root.ResizeObserver ? new root.ResizeObserver(onResize) : null; if (ro) ro.observe(view);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (!dead) onResize(); });
    if (PRE[S.phase] || S.phase === 'run') ensureTimer();
    paint();
    setTimeout(function () { if (dead) return; place(); if (!look) { void col.offsetWidth; col.classList.remove('drag'); } }, 60);

    return {
      key: key,
      swipe: swipe,
      running: function () { return !!PRE[S.phase] || S.phase === 'run'; },
      phase: function () { return S.phase; },
      busy: function () { return !!hold || !!tp || !!look; },   // a finger or a pedal is on it
      stopSong: function () { finish(); },
      toReady: function () { if (PRE[S.phase] || S.phase === 'run') stop('ready'); },
      cancelTouch: function () { cancelTouch(); },
      relayout: function () { dirty = true; paint(); },
      stretch: stretch, stretched: stretched,
      state: function () { return { phase: S.phase, cur: S.cur, guess: false, timed: !!timing, even: even ? { from: even.from, unit: even.unit } : null, count: { bars: count.bars, clicks: count.clicks, beatMs: count.beatMs }, songAt: S.songAt, countAt: S.countAt, cueAt: S.cueAt, lines: n, looking: !!look, follow: S.follow ? S.follow.state() : null }; },
      destroy: function () {
        dead = true; clearInterval(timer); clearTimeout(edgeT); clearTimeout(lookT); if (tp) clearTimeout(tp.holdT);
        if (bx) { bx.destroy(); if (bx.el.parentNode) bx.el.remove(); }
        if (ov) ov.classList.remove('sm-running');
        document.removeEventListener('keyup', keyup, true); root.removeEventListener('resize', onResize); if (ro) ro.disconnect();
      }
    };
  }

  root.OOT_STAGE_LYRICS = { mount: mount, reset: reset };
})(typeof self !== 'undefined' ? self : this);
