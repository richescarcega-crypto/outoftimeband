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
 * STAGE-TIP (request 504, Rich Dec 28: "the first time somebody opens the stage mode there needs to be a flash button that
 *   says watch this tutorial", with a way to dismiss it; "I want that message to come up a second time and then never come up
 *   again"): a strip above the song offers the Stage mode lesson (opts.tip). Not now: once more the next time, then never.
 *   Watching it ends it too. It's gone while a song plays, and only there once the lesson is filmed. The lesson is always
 *   in ⋮ (Stage settings) as well.
 * words(get): newer lyrics while it's open (STAGE-TABLET-2); only when opened with opts.live (not the editor's preview).
 * items(songs, lookup, isDivider): the cards, pure (unit-tested).
 * THE SIMPLER STAGE SCREEN (Rich Dec 24, with the design team): the top bar is ✕, where you are, the click's two boxes
 * (a lyrics song) and ⋮ for Stage settings (js/oot-stage-settings.js; never mid-song). A−/A+ became a pinch: two fingers
 * anywhere resize the words, for every song on this device until the next pinch (Dec 31: "have the size in pinch applied to
 * all songs until I pinch and change again"). While the fingers move the words are only stretched (the browser does that
 * without laying the page out again); they wrap to the new size once, on letting go, the gold line staying put. The size
 * shows in the top bar, over the song's name, so it covers no words. While a song plays, the screen-sleep note lives in
 * Stage settings.
 * STAGE-GIG-FIXES (Rich Dec 25, after a song on his phone: "there's no way to close out of the stage mode... the X is
 * not the same X we use throughout the app to close a page... plus, it should go on the right hand side. the two
 * flashing boxes need to be separated"):
 *  - The close is the app's one close button (js/oot-close.js: the round quiet circle with the drawn X), top right, and
 *    one tap closes Stage mode, mid-song too (no hold, no confirm: no close in the app asks). Closing mid-song stops the
 *    song; reopening Stage mode comes back to that song at Ready.
 *  - The phone's Back closes Stage mode (Stage settings first, when it's open): the app's Back handler asks back()
 *    before anything underneath, so Back never changes the screen under Stage mode while it stays open.
 *  - The click's two boxes sit apart: one in the top-left corner, one beside the close button in the top-right.
 *  - ‹ Previous (it said ‹ Back, which read as a way out) goes to the song before.
 * STAGE-FULL (request 551, the bandleader, Dec 30: "there should be a button ... that allows you to go full screen with the lyrics and
 * get all the other [clutter] off the screen except maybe a next button or a back button"):
 *  - One button beside ⋮ (four corners). On: only the words, larger sideways, the click's two boxes, a thin line along the
 *    bottom for how far through the song, and the same button to come back, beside the right-hand box. For half a second after
 *    either tap, Close and ⋮ take no taps, so a double tap can't close Stage mode. Going in or out never touches the song or the line.
 *  - While a song plays, a tap on the words only shows the buttons for 5 s, and the next tap puts them away: however many
 *    taps, the line never moves. To catch up: drag to find the line, then tap it, or the pedal. The buttons have to be held
 *    (and say so), so a brush never changes the song; at Ready and Song done one tap does. "Not set to scroll yet" and the
 *    no-tempo line stay at Ready and go while the song plays.
 *  - Kept on this device: on for the next song and the next gig. Back leaves full screen first, then Stage mode.
 *  - The browser's own full screen is used as well where it helps (Android, a computer). Not on an iPad: there a downward drag
 *    ends it and Safari adds its own button over the words (MDN's compatibility notes for requestFullscreen); an iPhone has
 *    none. On those, opened from the Home Screen the app has no browser bars at all; said once, and in Stage settings.
 */
(function (root) {
  'use strict';
  var st = null;
  var HOLD_MS = 600, CTLS_MS = 5000, TWICE_MS = 500, FULLTIP = 'oot_stage_full_tip';   // STAGE-FULL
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
      // Always dark: the shared close button takes the sheets' dark quiet colours here, whatever the app's theme.
      '#oot-stagemode{--sh-quiet-bg:rgba(255,255,255,.13);--sh-quiet-ink:#e6effc;--sh-focus:#f5c518}',
      '#oot-stagemode{position:fixed;inset:0;z-index:100000;background:#000;color:#fff;display:flex;flex-direction:column;font-family:"Exo 2",system-ui,sans-serif;touch-action:pan-y;user-select:none;-webkit-user-select:none;padding:env(safe-area-inset-top,0) env(safe-area-inset-right,0) env(safe-area-inset-bottom,0) env(safe-area-inset-left,0)}',
      // The app behind Stage mode isn't drawn or measured while a show is on: a bandmate's change can't hold up the words.
      // It keeps its places (scroll, an open setlist) and is back before Stage mode goes.
      'body.oot-onstage>#app,body.oot-onstage>.ov{content-visibility:hidden}',
      '#oot-stagemode .sm-top{display:flex;align-items:center;gap:6px;padding:6px 8px;border-bottom:1px solid #1d2a44}',
      '#oot-stagemode .sm-top button{min-width:48px;min-height:48px;background:none;border:1px solid #2b3f66;border-radius:10px;color:#e8f0ff;font-size:18px}',
      // Always dark: the app's light theme styles buttons in pop-ups; not here.
      'body.light #oot-stagemode button,#oot-stagemode button{background:#0b1424!important;color:#e8f0ff!important;-webkit-text-fill-color:#e8f0ff!important;box-shadow:none!important}',
      'body.light #oot-stagemode .sm-nav .sm-fwd,#oot-stagemode .sm-nav .sm-fwd{background:#13254a!important}',
      '#oot-stagemode .sm-top button:not(.sm-x){border-radius:10px!important;border:1px solid #2b3f66!important}',
      // The close: the app's one close button (js/oot-close.js), last on the row, top right.
      '#oot-stagemode .sm-top .sm-x{margin-left:2px}',
      '#oot-stagemode .sm-where{flex:1;min-width:0;text-align:center;font-size:16px;color:#c9d8f5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '#oot-stagemode .sm-where b{color:#ffd84a;font-weight:700}',
      // A lyrics song: the title on the left with "Song 1 of 5" under it; the boxes and ⋮ on the right.
      '#oot-stagemode.sm-lyrsong .sm-where{text-align:left;font-size:clamp(17px,4.6vw,30px);font-weight:700;color:#fff;padding-left:4px}',
      '#oot-stagemode .sm-where small{display:block;font-size:.72em;font-weight:500;color:#8a93a8}',
      '#oot-stagemode.sm-running .sm-where{font-size:clamp(15px,3.8vw,24px);color:#8a93a8;font-weight:600}',
      '#oot-stagemode.sm-running .sm-where small{display:none}',
      // The click's two boxes, apart: one in each top corner (the right one just inside the close button).
      '#oot-stagemode .sm-cue{display:flex;align-items:center;flex:0 0 auto}',
      '#oot-stagemode .sm-cue:empty{display:none}',
      '#oot-stagemode.sm-running .sm-menu{display:none}',
      // The size after a pinch ("Text 120%", "all songs"), over the song's name in the top bar: never on the words.
      '#oot-stagemode .sm-top{position:relative}',
      '#oot-stagemode .sm-toast{position:absolute;top:0;bottom:0;z-index:5;display:flex;flex-direction:column;justify-content:center;background:#000;color:#fff;padding-left:4px;font-size:clamp(17px,4.6vw,30px);font-weight:700;line-height:1.2;white-space:nowrap;overflow:hidden;pointer-events:none;contain:strict}',
      '#oot-stagemode .sm-toast small{font-size:.72em;font-weight:500;color:#c9d8f5}',
      '#oot-stagemode .sm-toast[hidden]{display:none}',
      '#oot-stagemode.sm-lyrsong{touch-action:none}',
      '#oot-stagemode .sm-fwd small,#oot-stagemode .sm-back small{display:block;font-size:.62em;font-weight:500;color:#9fb3d9;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '#oot-stagemode.sm-lyrsong .sm-nav .sm-back{flex:0 0 auto;min-width:min(30%,150px);padding:0 14px}',   // the word never touches the button's edges
      // STAGE-TIP: in the page's flow, so it never covers the words; gone while a song plays. A lesson plays on top.
      '#oot-stagemode .sm-tip{margin:8px max(3vw,10px) 0;padding:10px 12px;background:#13254a;border:1px solid #ffd84a;border-radius:14px;font-size:16px;line-height:1.35;color:#e8f0ff}',
      '#oot-stagemode .sm-tip b{color:#ffd84a}',
      '#oot-stagemode .sm-tip-b{display:flex;gap:8px;margin-top:8px}',
      '#oot-stagemode .sm-tip button{min-height:48px!important;border-radius:12px!important;font-size:16px!important;font-weight:700;padding:0 14px}',
      '#oot-stagemode .sm-tip .sm-tip-watch{flex:1;background:#ffd84a!important;border-color:#ffd84a!important;color:#1a1400!important;-webkit-text-fill-color:#1a1400!important;animation:smTip 1.6s ease-in-out 5}',
      '@keyframes smTip{50%{box-shadow:0 0 0 5px rgba(255,216,74,.4)}}',
      '@media (prefers-reduced-motion:reduce){#oot-stagemode .sm-tip .sm-tip-watch{animation:none}}',
      '#oot-stagemode.sm-running .sm-tip{display:none}',
      'body #oot-help#oot-help:is(:has(~ #oot-stagemode),#oot-stagemode ~ *){z-index:100010}',
      // STAGE-FULL: the button, then only the words.
      '#oot-stagemode .sm-top .sm-fs{display:flex;align-items:center;justify-content:center;gap:8px;flex:0 0 auto;padding:0 10px;font-family:"Exo 2",system-ui,sans-serif}',
      '#oot-stagemode .sm-fs svg{width:24px;height:24px;flex:0 0 auto}',
      '#oot-stagemode .sm-fs span{display:none;font-size:17px;font-weight:700;white-space:nowrap}',
      '#oot-stagemode.sm-full .sm-draft,#oot-stagemode.sm-full .sm-tip,#oot-stagemode.sm-full .sm-saved,#oot-stagemode.sm-full .sl-evenrun,#oot-stagemode.sm-full .sl-hint{display:none!important}',
      '#oot-stagemode.sm-full .sm-top{border-bottom-color:transparent}',
      '#oot-stagemode.sm-full.sm-running .sm-where{visibility:hidden}',
      '#oot-stagemode.sm-full:not(.sm-running) .sm-top .sm-cue{display:none}',   // the click's boxes, idle before the song
      '@media (max-width:600px),(max-height:500px){#oot-stagemode:not(.sm-running) .sm-top .sm-cue{display:none}}',   // on a phone the title has that room; they come on at Start
      '#oot-stagemode.sm-full.sm-running .sm-top{padding-top:4px;padding-bottom:0}',
      '#oot-stagemode.sm-full.sm-running:not(.sm-ctls) .sm-fs{opacity:.6}',
      '#oot-stagemode.sm-full.sm-running.sm-ctls .sm-fs span{display:inline}',   // the way out in words, on every size
      '#oot-stagemode.sm-full{--sl-base:max(13px,calc(clamp(24px,min(5.9vw,6.4vh),72px)*var(--sm-scale,1)))}',   // sideways: as wide as upright
      '@media (max-height:500px) and (orientation:landscape){#oot-stagemode.sm-full{--sl-base:max(13px,calc(clamp(24px,min(5.9vw,7.5vh),72px)*var(--sm-scale,1)))}}',   // a phone on its side
      '#oot-stagemode.sm-full .sl-col{max-width:calc(var(--sl-base)*21)}',
      '#oot-stagemode.sm-full .sl:not(.looking) .sl-ph:not(.on):not([data-d="p"]):not([data-d^="-"]){opacity:.7}',   // part names still to come
      '#oot-stagemode .sm-prog{display:none;position:absolute;left:0;right:0;bottom:0;height:3px;z-index:3;pointer-events:none}',
      '#oot-stagemode.sm-full.sm-running .sm-prog{display:block}',
      '#oot-stagemode .sm-prog i{display:block;height:100%;width:100%;background:#ffd84a;opacity:.7;transform:scaleX(0);transform-origin:0 50%;transition:transform .3s linear}',
      // Mid-song: ‹ Previous and Next song over the last, faded lines, after a tap; the words behind never move.
      '#oot-stagemode.sm-full.sm-running.sm-ctls .sm-nav{display:flex;position:absolute;left:0;right:0;bottom:0;z-index:4;background:#000;border-top:1px solid #1d2a44;padding-bottom:calc(env(safe-area-inset-bottom,0px) + 12px);padding-left:max(5vw,18px,env(safe-area-inset-left,0px));padding-right:max(5vw,18px,env(safe-area-inset-right,0px))}',
      '#oot-stagemode.sm-full.sm-running.sm-ctls .sm-nav button{flex:1 1 0;min-width:0;padding:0 8px;line-height:1.15}',
      '#oot-stagemode.sm-full.sm-running.sm-ctls .sm-nav .sm-fwd{flex:1.4 1 0}',
      '@media (max-width:600px){#oot-stagemode.sm-full.sm-running.sm-ctls .sm-nav button{font-size:19px}}',   // Next on one row; Previous takes two
      '#oot-stagemode .sm-nav button{position:relative;overflow:hidden;touch-action:manipulation;-webkit-touch-callout:none}',
      '#oot-stagemode .sm-nav button::after{content:"";position:absolute;left:0;right:0;bottom:0;height:6px;background:#ffd84a;transform:scaleX(0);transform-origin:0 50%}',
      '#oot-stagemode .sm-nav button.sm-holding::after{transform:scaleX(1);transition:transform ' + HOLD_MS + 'ms linear}',
      '#oot-stagemode .sm-say{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}',
      '#oot-stagemode .sm-long[hidden]{display:none}',
      '#oot-stagemode .sm-long{position:absolute;left:50%;transform:translateX(-50%);z-index:5;background:#13254a;border:1px solid #4a9eff;color:#fff;padding:8px 16px;font-size:clamp(15px,3.6vw,22px);font-weight:700;pointer-events:none;bottom:calc(env(safe-area-inset-bottom,0px) + clamp(96px,17vmin,150px));white-space:normal;width:max-content;max-width:min(86vw,560px);text-align:center;text-wrap:balance;border-radius:18px;line-height:1.35;box-sizing:border-box}',
      '@media (max-height:500px){#oot-stagemode .sm-long{bottom:auto;top:calc(env(safe-area-inset-top,0px) + 3px);max-width:46vw;padding:5px 14px;font-size:16px;line-height:1.3}}',   // a phone on its side: in the top bar, clear of the words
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
      '#oot-stagemode.sm-lyrsong .sm-nav .sm-back{padding:0 clamp(18px,3vmin,30px)}',
      '#oot-stagemode .sm-nav button{min-height:clamp(64px,10vmin,96px);font-size:clamp(22px,3.7vmin,36px);border-radius:clamp(14px,2vmin,20px)}',
      '#oot-stagemode .sm-saved{font-size:clamp(12.5px,1.9vmin,17px)}',
      '#oot-stagemode:not(.sm-running) .sm-fs span{display:inline}',
      '#oot-stagemode .sm-fs svg{width:28px;height:28px}',
      '}'
    ].join('\n');
    document.head.appendChild(s);
  }

  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; }

  function SET() { return root.OOT_STAGE_SETTINGS || null; }
  // STAGE-TIP
  var TIP = 'oot_stage_tip', TIP_TIMES = 2;
  /** The Stage mode lesson, once it is filmed. */
  function lesson() { var H = root.OOT_HELP, l = null; try { l = H && H.byId(H.TUTORIALS, 'stage-mode'); } catch (e) {} return l && l.file && root._ootOpenHelp ? l : null; }
  function watch() { store(TIP, 'done'); var b = st && st.ov.querySelector('.sm-tip'); if (b) b.remove(); if (SET()) SET().close(); root._ootOpenHelp({ play: 'stage-mode' }); }
  /** seen: how often it has been offered ('1' …, or 'done' once watched). */
  function tipDue(seen) { return seen !== 'done' && !(Number(seen) >= TIP_TIMES); }
  function tip(ov) {
    var l = lesson(), seen = store(TIP);
    if (!l || !tipDue(seen)) return;
    store(TIP, String((Number(seen) || 0) + 1));
    var b = document.createElement('div'); b.className = 'sm-tip'; b.setAttribute('role', 'group'); b.setAttribute('aria-label', 'Gig mode lesson');
    b.innerHTML = '<div class="sm-tip-t"><b>New to Gig mode?</b> See how to get your lyrics scrolling on stage. The lesson is always in \u22ee above.</div>' +
      '<div class="sm-tip-b"><button type="button" class="sm-tip-watch">\u25b6 Watch the tutorial' + (l.len ? ' \u00b7 ' + esc(l.len) : '') + '</button><button type="button" class="sm-tip-no">Not now</button></div>';
    ov.insertBefore(b, ov.querySelector('.sm-body'));
    b.querySelector('.sm-tip-watch').onclick = function (e) { e.stopPropagation(); watch(); };
    b.querySelector('.sm-tip-no').onclick = function (e) { e.stopPropagation(); b.remove(); if (st && st.lyr && st.lyr.relayout) st.lyr.relayout(); };
  }
  /** Keep the screen awake (Stage settings can turn it off); whether this device can is shown in Stage settings. */
  function wake() {
    if (st && SET() && !SET().prefs().awake) { try { if (st.lock) st.lock.release(); } catch (e) {} st.lock = null; st.awake = 'off'; return; }
    if (!st || !navigator.wakeLock || !navigator.wakeLock.request) { if (st) st.awake = 'no'; return; }
    navigator.wakeLock.request('screen').then(function (l) { if (!st) { try { l.release(); } catch (e) {} return; } st.lock = l; st.awake = 'yes'; },
      function () { if (st) st.awake = 'no'; });
  }
  function onVis() { if (st && !document.hidden) wake(); }
  function scaleFor() { var S2 = SET(); return S2 ? S2.size.device() : (Number(store('oot_stage_scale')) || 1); }
  // ── STAGE-FULL ──
  var ICO = { on: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', off: 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5' };
  /** What to do about the browser's own full screen. env: { api (this browser has it), apple (iPhone or iPad), standalone
   *  (opened from the Home Screen) } -> 'use' | 'home' (say that the Home Screen has no browser bars) | 'none'. */
  function nativeFull(env) { return env.apple ? (env.standalone ? 'none' : 'home') : env.api ? 'use' : 'none'; }
  function nativeEnv() {
    var N = root.navigator || {}, ua = N.userAgent || '', alone = false;
    try { alone = !!(N.standalone || root.matchMedia('(display-mode: standalone)').matches || root.matchMedia('(display-mode: fullscreen)').matches); } catch (e) {}
    return { api: !!document.documentElement.requestFullscreen, apple: /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && N.maxTouchPoints > 1), standalone: alone };
  }
  function askNative() {   // needs a tap; a refusal changes nothing
    if (!st || !st.full || document.fullscreenElement || nativeFull(nativeEnv()) !== 'use') return;
    try {
      var p = document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      if (p && p.then) p.then(function () { if (st && st.full) st.native = true; else leaveNative(true); }, function () {});
    } catch (e) {}
  }
  function leaveNative(mine) {
    if (!mine || !document.fullscreenElement) return;
    try { var p = document.exitFullscreen(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
  }
  function paintFull() {
    var b = st.ov.querySelector('.sm-fs'), on = st.full, t = on ? 'Exit full screen' : 'Full screen';
    st.ov.classList.toggle('sm-full', on);
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + ICO[on ? 'off' : 'on'] + '"/></svg><span aria-hidden="true">' + t + '</span>';
    b.setAttribute('aria-label', t);
    // Inline, because the shared close button's own rules outrank a stylesheet here.
    ['.sm-x', '.sm-menu'].forEach(function (q) { var e = st.ov.querySelector(q); if (e) { if (on) e.style.setProperty('display', 'none', 'important'); else e.style.removeProperty('display'); } });
  }
  /** On or off. Only what's around the words changes: the song, the line and the click carry on. */
  function setFull(on) {
    if (!st || st.full === on) return;
    st.full = on; st.fullAt = Date.now(); hideCtls(); paintFull();
    if (SET()) SET().setPrefs({ full: on });
    if (on) { askNative(); fullTip(); } else { leaveNative(st.native); st.native = false; }
    if (st.lyr) st.lyr.relayout();
  }
  /** The first time: what a tap does. (How to lose the browser's bars is in Stage settings.) */
  function fullTip() {
    if (store(FULLTIP)) return;
    store(FULLTIP, '1');
    var t = st.ov.querySelector('.sm-long'); t.textContent = 'While a song plays, tap the words, then hold Next song.'; t.hidden = false;
    setTimeout(function () { t.hidden = true; }, 6000);
  }
  var ctlsT = null;
  function ctls(on) {
    clearTimeout(ctlsT); if (!st) return;
    var was = st.ov.classList.contains('sm-ctls');
    st.ov.classList.toggle('sm-ctls', on); if (was !== on) navWords();
    if (on) ctlsT = setTimeout(hideCtls, CTLS_MS);
  }
  function hideCtls() { ctls(false); }
  function showCtls() { ctls(true); }
  function flipCtls() { ctls(!st.ov.classList.contains('sm-ctls')); }
  /** Full screen with a song playing: a tap on the words only shows the buttons or puts them away, never moves the line. */
  function bare() { return !!(st && st.full && st.lyr && st.lyr.phase() === 'run'); }
  /** ‹ Previous and Next song: a tap; while a song plays (full screen only), a hold. */
  function navButton(b, act) {
    var t = null, fired = false;
    var playing = function () { return !!(st && st.lyr && st.lyr.running()); };
    var off = function () { clearTimeout(t); t = null; b.classList.remove('sm-holding'); };
    b.addEventListener('pointerdown', function () {
      off(); fired = false;
      if (!playing() || b.disabled) return;
      b.classList.add('sm-holding'); showCtls();
      t = setTimeout(function () { off(); fired = true; if (!st) return; if (playing()) st.lyr.toReady(); act(); }, HOLD_MS);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) { b.addEventListener(n, off); });
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    b.onclick = function (e) {
      if (fired) { fired = false; return; }   // the end of the hold that already changed the song
      if (playing()) { if (e.detail) return; st.lyr.toReady(); }   // a quick tap: nothing; a screen reader's press counts
      act();
      if (e.detail) b.blur();   // never left holding the pedal's Enter or Space
    };
  }
  function nextCard() { if (st.i === st.items.length - 1) { st.i = 0; store(st.posKey, '0'); lyrFresh(0); paint(); } else go(1); }

  var toastT = null;
  function toast(v, stay) {
    var t = st && st.ov.querySelector('.sm-toast'); if (!t) return;
    var text = 'Text ' + Math.round(v * 100) + '%';
    if (t.hidden) { var w = st.ov.querySelector('.sm-where'); t.style.left = w.offsetLeft + 'px'; t.style.width = w.offsetWidth + 'px'; t.hidden = false; }
    if (t.firstChild.data !== text) t.firstChild.data = text;
    clearTimeout(toastT); toastT = null;
    if (!stay) { st.ov.querySelector('.sm-say').textContent = text + ', all songs'; toastT = setTimeout(function () { t.hidden = true; }, 1800); }
  }
  /** SHOW-1: the saved-for-the-gig line, repainted when the signal comes and goes. */
  function paintSaved() {
    var el = st && st.ov.querySelector('.sm-saved'); if (!el) return;
    var o = null; try { o = st.status ? st.status() : null; } catch (e) {}
    el.textContent = o && o.text ? o.text : '';
    el.setAttribute('data-online', o && (o.online === false || o.saved === false) ? 'false' : 'true');   // amber: no signal, or not all saved yet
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
  /** STAGE-TABLET-2: newer words for this setlist's songs (get(libId): the song's lyrics, null for none, undefined when not
   *  known). Songs not on screen take them at once. The song on screen changes only at Ready or once it's done, never while
   *  it plays or under a finger. */
  function sameWords(a, b) {
    var pick = function (d) { return d ? JSON.stringify([d.parts, d.timing || null, d.countBars, d.countBy, d.countSec, d.settleBars]) : ''; };
    return pick(a) === pick(b);
  }
  function words(get) {
    if (!st || !st.live) return;
    st.items.forEach(function (it, i) {
      if (it.kind !== 'song' || !it.libId) return;
      var d = get(it.libId); if (d === undefined) return;
      d = d && (d.parts || []).length ? d : null;
      if (sameWords(it.lyrics, d)) return;
      it.lyrics = d;
      if (i === st.i) { st.swap = true; return; }
      if (root.OOT_STAGE_LYRICS) root.OOT_STAGE_LYRICS.reset(st.posKey + '#' + i);
      delete st.clocks[i];
    });
    swapWords();
  }
  var swapT = null;
  function swapWords() {
    clearTimeout(swapT);
    if (!st || !st.swap) return;
    if (st.touch || st.pinch || (st.lyr && (st.lyr.running() || st.lyr.busy()))) { swapT = setTimeout(swapWords, 250); return; }
    if (st.clocks[st.i]) { st.clocks[st.i].stop(); delete st.clocks[st.i]; }
    paint();
  }
  function onKey(e) {
    if (!st) return;
    if ((SET() && SET().isOpen()) || document.getElementById('oot-help')) return;   // Stage settings (the pedal test) or a lesson has the keys
    var k = e.key;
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
    else if (k === 'Escape') { e.preventDefault(); back(); }
  }

  /** The two buttons' words. In full screen while a song plays they have to be held, so they say Hold. */
  function navWords() {
    var it = st.items[st.i], ov = st.ov, last = st.i === st.items.length - 1, hold = ov.classList.contains('sm-ctls');
    var back = ov.querySelector('.sm-back'), fwd = ov.querySelector('.sm-fwd');
    back.disabled = st.i === 0;
    if (st.lyr) {
      var first = st.items.filter(function (x) { return x.kind === 'song'; })[0];
      fwd.innerHTML = last ? (hold ? 'Hold for the start' : 'Back to the start') + '<small>' + esc(first ? first.title : '') + '</small>' :
        (hold ? 'Hold for next song' : 'Next song ›') + (it.next ? '<small>' + esc(it.next) + '</small>' : '');
    } else fwd.textContent = last ? 'Back to the start' : 'Next ›';
    fwd.setAttribute('aria-label', last ? 'Back to the first song' : st.lyr ? 'Next song' + (it.next ? ': ' + it.next : '') : 'Next');
    back.textContent = hold ? 'Hold for previous song' : '‹ Previous';
    back.setAttribute('aria-label', 'Previous song');
  }

  function paint() {
    var it = st.items[st.i], ov = st.ov;
    st.swap = false;
    st.scale = scaleFor();
    ov.style.setProperty('--sm-scale', String(st.scale));
    var lyrSong = !!(it.kind === 'song' && it.lyrics && root.OOT_STAGE_LYRICS);
    ov.classList.toggle('sm-lyrsong', lyrSong);
    var pos = (it.set ? esc(it.set) + ' · ' : '') + 'Song ' + it.num + ' of ' + it.total;
    var where = lyrSong ? esc(it.title) + '<small>' + pos + '</small>' : it.kind === 'song' ? (it.set ? '<b>' + esc(it.set) + '</b> · ' : '') + 'Song ' + it.num + ' of ' + it.total : '<b>' + esc(it.title) + '</b>';
    ov.querySelector('.sm-where').innerHTML = where;
    var cueL = ov.querySelector('.sm-cue-l'), cueR = ov.querySelector('.sm-cue-r'); cueL.textContent = ''; cueR.textContent = '';
    var body = ov.querySelector('.sm-body');
    if (st.lyr) { st.lyr.destroy(); st.lyr = null; }
    if (st.cbar) { st.cbar.destroy(); st.cbar = null; }
    if (it.kind === 'song' && it.lyrics && root.OOT_STAGE_LYRICS) {
      st.lyr = root.OOT_STAGE_LYRICS.mount(body, it, { memKey: st.posKey + '#' + st.i, ov: ov, boxSlots: [cueL, cueR], clock: clockFor(it), bpm: bpmFor(it), tempoLine: tempoLine(it),
        nextSong: function () { if (st.i < st.items.length - 1) go(1); }, prevSong: function () { go(-1); },
        pinching: function () { return !!(st && st.pinch); },
        bare: bare, wake: flipCtls,   // STAGE-FULL: a tap while it plays only shows the buttons or puts them away
        onLine: function (i, n) { if (st) ov.querySelector('.sm-prog i').style.transform = 'scaleX(' + (n ? Math.min(1, (i + 1) / n) : 0).toFixed(4) + ')'; },
        onPhase: function (ph) { if (st && ph !== 'run') { hideCtls(); if (ph === 'settle' || ph === 'cue' || ph === 'count') askNative(); } } });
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
    navWords();
    ov.querySelector('.sm-menu').hidden = false;
  }

  function open(opts) {
    close();
    var list = items(opts.songs, opts.lookup, opts.isDivider || function (s) { return !!(s && s.divider); });
    if (!list.some(function (x) { return x.kind === 'song'; })) return false;
    css();
    var ov = document.createElement('div'); ov.id = 'oot-stagemode'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Gig mode');
    ov.innerHTML = (opts.revLabel && /draft/i.test(opts.revLabel) ? '<div class="sm-draft">' + esc(opts.revLabel) + '</div>' : '') +
      '<div class="sm-top"><div class="sm-cue sm-cue-l" aria-hidden="true"></div><div class="sm-where" aria-live="polite"></div><div class="sm-toast" hidden aria-hidden="true">Text<small>all songs</small></div><button type="button" class="sm-fs"></button>' +
      '<button type="button" class="sm-menu" aria-label="Gig setup">⋮</button><div class="sm-cue sm-cue-r" aria-hidden="true"></div>' +
      '<button type="button" class="sm-x oot-close" aria-label="Close Gig mode">' + (root._ootCloseSvg || '×') + '</button></div>' +
      '<div class="sm-body"></div><div class="sm-next"></div>' +
      '<div class="sm-nav"><button type="button" class="sm-back">‹ Previous</button><button type="button" class="sm-fwd">Next ›</button></div><div class="sm-saved" style="display:none"></div>' +
      '<div class="sm-say" aria-live="polite"></div><div class="sm-long" hidden aria-live="polite"></div><div class="sm-prog" aria-hidden="true"><i></i></div>';
    var spots = placesNow();   // before the app behind stops being laid out
    document.body.appendChild(ov); document.body.classList.add('oot-onstage');
    var posKey = 'oot_stage_pos_' + str(opts.key), saved = Number(store(posKey));
    st = { ov: ov, items: list, i: saved >= 0 && saved < list.length ? saved : 0, posKey: posKey, scale: 1, clocks: {}, awake: '', status: opts.status, onClose: opts.onClose, live: !!opts.live, touch: false,
      full: !!(SET() && SET().prefs().full), native: false, spots: spots };
    // One tap closes, mid-song too.
    ov.querySelector('.sm-x').onclick = function (e) { e.stopPropagation(); close(); };
    ov.querySelector('.sm-menu').onclick = function (e) {
      e.stopPropagation();
      if (!SET() || (st.lyr && st.lyr.running())) return;
      SET().open({ lesson: lesson(), onLesson: watch, onChange: function () { if (st) { wake(); var keep = st.lyr && st.lyr.phase ? st.lyr.phase() : ''; if (keep !== 'run') paint(); } } });
    };
    navButton(ov.querySelector('.sm-back'), function () { go(-1); });
    navButton(ov.querySelector('.sm-fwd'), nextCard);
    ov.querySelector('.sm-fs').onclick = function (e) { e.stopPropagation(); setFull(!st.full); if (e.detail) this.blur(); };
    ov.querySelector('.sm-top').addEventListener('click', function (e) {   // the second half of a double tap
      if (e.detail && Date.now() - (st.fullAt || 0) < TWICE_MS && e.target.closest('.sm-x,.sm-menu')) { e.stopPropagation(); e.preventDefault(); }
    }, true);
    ov.querySelector('.sm-top').addEventListener('click', function (e) { if (bare() && !e.target.closest('button')) flipCtls(); });
    paintFull(); askNative();   // kept from last time (asked again at Start, if opening took too long to count as a tap)
    if (root.OOT_STAGE_CLICK) root.OOT_STAGE_CLICK.unlock();   // the sound is awake before the first Start (only when it's on)
    if (opts.tip && !st.full) tip(ov);
    pinchAndSwipe(ov);
    ov.addEventListener('pointerdown', function () { if (st) st.touch = true; }, true);
    ['pointerup', 'pointercancel'].forEach(function (n) { ov.addEventListener(n, function () { setTimeout(function () { if (st) st.touch = false; }, 60); }, true); });   // after its click
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('visibilitychange', onVis);
    root.addEventListener('online', paintSaved); root.addEventListener('offline', paintSaved);
    paint(); wake(); paintSaved();
    return true;
  }
  /** Two fingers resize the words (never a tap or a drag), wherever they land; a quick sideways swipe of 50 px turns the
   *  page between songs, or moves one line in a song. */
  function pinchAndSwipe(ov) {
    var pts = {}, x0 = null, y0 = 0, t0 = 0, used = false, raf = null, ended = 0;
    var two = function () { var k = Object.keys(pts); return [pts[k[0]], pts[k[1]]]; };
    var dist = function () { var p = two(); return Math.max(40, Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y)); };
    ov.addEventListener('pointerdown', function (e) {
      if (e.target.closest('#oot-stageset')) return;
      if (e.isPrimary) pts = {};   // the first finger down: nothing else can still be on the screen
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      var ids = Object.keys(pts);
      if (ids.length === 2 && SET()) {
        var p = two();
        st.pinch = { d0: dist(), s0: st.scale, k: 1, v: st.scale, x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 }; used = true; x0 = null;
        ids.forEach(function (i) { try { ov.setPointerCapture(Number(i)); } catch (x) {} });   // the words under a finger may be drawn again
        if (st.lyr) st.lyr.cancelTouch();
        toast(st.scale, true);
        return;
      }
      if (ids.length === 1) { used = false; x0 = e.target.closest('button') ? null : e.clientX; y0 = e.clientY; t0 = Date.now(); }
    });
    /** At most once a screen frame, however often the fingers report. */
    function follow() {
      raf = null;
      if (!st || !st.pinch || Object.keys(pts).length < 2) return;
      var z = st.pinch, S2 = SET().size, k = Math.max(S2.MIN / z.s0, Math.min(S2.MAX / z.s0, dist() / z.d0));
      if (k === z.k) return;
      z.k = k; z.v = S2.clamp(z.s0 * k);
      if (st.lyr) st.lyr.stretch(k, z.x, z.y); else ov.style.setProperty('--sm-scale', String(z.v));   // a song card's few words are cheap to lay out
      toast(z.v, true);
    }
    ov.addEventListener('pointermove', function (e) {
      if (!pts[e.pointerId]) return;
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (st && st.pinch && !raf) raf = requestAnimationFrame(follow);
    });
    var up = function (e) {
      var was = !!pts[e.pointerId];
      if (!st) return;
      if (st.pinch && was) {
        if (raf) { cancelAnimationFrame(raf); follow(); }
        delete pts[e.pointerId];
        var z = st.pinch; st.pinch = null; ended = Date.now();
        if (z.v !== z.s0) SET().size.set(z.v);
        st.scale = z.v; ov.style.setProperty('--sm-scale', String(z.v));
        if (st.lyr) st.lyr.stretched();
        toast(z.v);
        return;
      }
      delete pts[e.pointerId];
      if (!was || used || x0 == null || e.type !== 'pointerup') { if (!Object.keys(pts).length) { x0 = null; used = false; } return; }
      var dx = e.clientX - x0, dy = e.clientY - y0, quick = Date.now() - t0 < 600; x0 = null;
      if (Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy) * 1.5 && quick) {
        if (st.lyr && st.lyr.running()) st.lyr.swipe(dx < 0 ? 1 : -1);   // STAGE-LYRICS: mid-song a swipe moves lines
        else go(dx < 0 ? 1 : -1);
      }
    };
    ov.addEventListener('pointerup', up);
    ov.addEventListener('pointercancel', up);
    // A finger of a pinch that was on a button never presses it.
    ov.addEventListener('click', function (e) { if ((st && st.pinch) || Date.now() - ended < 350) { e.preventDefault(); e.stopPropagation(); } }, true);
  }
  /** The phone's Back (js/oot-app.js _ootBackOne asks this first): Stage settings closes first, then Stage mode.
   *  true when Stage mode was open and took the Back. */
  function back() {
    if (!st) return false;
    if (document.getElementById('oot-help')) return false;   // a lesson opened from here is on top: it closes first
    if (SET() && SET().isOpen()) { SET().close(); return true; }
    if (st.full) { setFull(false); return true; }   // STAGE-FULL
    close();
    return true;
  }
  /** Where the app behind is scrolled to: it may be drawn again while Gig mode covers it, and is put back on close. In a
   *  setlist that means the same song at the same height: a line above the songs can come or go when it's drawn again. */
  var ROW = '.setlist-expanded-song';
  function rowTop(e, i) { var r = e.querySelectorAll(ROW)[i]; return r ? r.getBoundingClientRect().top - e.getBoundingClientRect().top : null; }
  function placesNow() {
    return Array.prototype.filter.call(document.querySelectorAll('#app *'), function (e) { return e.scrollTop > 0; }).map(function (e) {
      var rows = e.querySelectorAll(ROW), i = 0;
      while (i < rows.length && rowTop(e, i) < 0) i++;   // the first song showing from its top
      return { el: e, top: e.scrollTop, row: i, rows: rows.length, off: rowTop(e, i), find: e.id ? '#' + e.id : typeof e.className === 'string' && e.className.trim() ? '#app .' + e.className.trim().split(/\s+/)[0] : '' };
    });
  }
  function putBack(spots) {
    spots.forEach(function (s) {
      var e = s.el.isConnected ? s.el : s.find && document.querySelector(s.find); if (!e) return;
      if (e.scrollTop !== s.top) e.scrollTop = s.top;
      var now = s.off != null && e.querySelectorAll(ROW).length === s.rows ? rowTop(e, s.row) : null;
      if (now != null && Math.abs(now - s.off) > 1) e.scrollTop += now - s.off;
    });
  }
  function close() {
    if (!st) return;
    clearTimeout(ctlsT); leaveNative(st.native);
    try { if (st.lock) st.lock.release(); } catch (e) {}
    if (SET()) SET().close();
    if (st.lyr) { if (st.lyr.running()) st.lyr.toReady(); st.lyr.destroy(); st.lyr = null; }   // a song playing stops; reopening: Ready
    if (st.cbar) { st.cbar.destroy(); st.cbar = null; }
    Object.keys(st.clocks || {}).forEach(function (c) { st.clocks[c].stop(); });
    var after = st.onClose;   // STAGE-LYRICS: the setlist redraws (its no-tempo line counts what was on stage)
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('visibilitychange', onVis);
    root.removeEventListener('online', paintSaved); root.removeEventListener('offline', paintSaved);
    var ov = st.ov, spots = st.spots;
    st = null;
    // STAGE-GIG-FIXES: the screen underneath redraws while Stage mode still covers it, then Stage mode goes in one
    // step (it used to go first and the setlist redrew in view a moment later: the "choppy" close).
    document.body.classList.remove('oot-onstage');
    try { if (after) after(); } catch (e) {}
    putBack(spots);
    if (ov) ov.remove();
  }

  var api = { open: open, close: close, back: back, isOpen: function () { return !!st; }, items: items, tipDue: tipDue, nativeFull: nativeFull, barsStay: function () { return nativeFull(nativeEnv()) === 'home'; }, words: words, paintSaved: paintSaved, _state: function () { return st; } };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.OOT_STAGE_MODE = api;
})(typeof self !== 'undefined' ? self : this);
