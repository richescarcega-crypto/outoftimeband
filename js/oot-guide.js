/**
 * "Show me" walkthroughs (Dec 12, the bandleader: "I want you guys to better design these"; replaces recorded videos for
 * everyday tasks). A walkthrough runs on the member's own screen: everything dims except the one control to use next,
 * which gets a gold ring, and a card says what to do in one line. The member does the real thing; the walkthrough moves
 * on when the screen shows the step is done. Nothing is recorded, no voice, nothing goes out of date: if the app
 * changes, the test for each walkthrough fails before it ships.
 *
 * The rules (from the bandleader's notes on the videos, Dec 12):
 *  - one action per step, and the words name what is on the screen ("Tap Suggest a song", not "go to suggestions");
 *  - the step the member is on is always visible: never a blank or black screen, never a step with nothing highlighted;
 *  - it finishes on the result (the thing they made), not on a menu;
 *  - go-ahead controls are gold or green, never red (red is only delete or danger);
 *  - everyday words ("text the band" for chat; announcements are for news to everyone);
 *  - nothing about the original app.
 * The member can leave at any step (✕ Exit) and nothing they did is undone.
 *
 * A step: { tab, target, text, done, next, final }
 *   tab     the tab to be on first (the walkthrough switches to it, as a person would tap it)
 *   target  CSS selector of the control to highlight (the first visible match)
 *   text    the one line on the card
 *   done    () => true once the step is done (default: the next step's target is on screen)
 *   next    true: the card shows a Next button (for an optional step such as a note)
 *   final   true: the last card (Finish), on the result
 *   say     what the voice says when it differs from text (a symbol such as ⋮ is spoken as words)
 *   enter   () => void, run once the step's tab is showing (a tour opens a menu or sheet to show it)
 *   leave   () => void, run when the walkthrough moves off the step, either way (closes what enter opened)
 * A guide with `auto: true` is a tour the member watches (the bandleader, Dec 14: "it needs to move through those
 * screens on its own … get rid of the next button … add a pause button … or return button"): each card moves on by
 * itself once its line is spoken plus READ_MS to read it, a gold bar fills while it waits, and the card has Back and
 * Pause instead of Next. The tour shows the controls itself, so in a tour the ringed control isn't tappable.
 * Narration: each step's line is spoken (tutorials/guide/<id>/<step>.mp3, made with tools/tutorials/narrate-guides.py,
 * voice af_bella, Rich's pick); 🔊 on the card mutes it, remembered on this phone. The words are always on the card too.
 */
(function (root) {
  'use strict';
  var GUIDES = {
    'propose-song': {
      title: 'Suggest a song',
      steps: [
        { tab: 'songs', target: '#songs-menu-btn', text: 'Tap ⋮ for the song options.', say: 'Tap the three dots for the song options.' },
        { target: '.ss-suggest', text: 'Tap Suggest a song.' },
        { target: '#oot-sugg .sg-find-row', text: 'Type the song and artist, then tap Find.',
          done: function () { return !!document.querySelector('#oot-sugg .sg-result'); } },
        { target: '#oot-sugg .sg-results', text: 'Tap the version the band should learn. Its length and lyrics fill in for you.',
          done: function () { var t = document.querySelector('#oot-sugg .sg-title'); return !!(t && t.value && !document.querySelector('#oot-sugg .sg-result')); } },
        { target: '#oot-sugg .sg-note', text: 'Add a note for the band if you like. It’s optional.', next: true },
        { target: '#oot-sugg .sg-save', text: 'Tap Suggest song. Your bandmates can listen and vote.',
          done: function () { return !document.querySelector('#oot-sugg .sg-save'); } },
        { target: '#oot-sugg .sg-row', text: 'Done. Your suggestion is in Song suggestions, where the band votes and the leader accepts it into Songs.', final: true }
      ]
    }
  };

  var st = null;   // { id, i, timer }
  var MUTE = 'oot_guide_mute', audio = null, clips = {};
  var READ_MS = 3500;   // reading time after a tour card's line is spoken (the bandleader: "3 seconds 4 seconds")
  function muted() { try { return localStorage.getItem(MUTE) === '1'; } catch (e) { return false; } }
  function setMuted(m) { try { localStorage.setItem(MUTE, m ? '1' : '0'); } catch (e) {} }
  function hush() { if (audio) { try { audio.pause(); audio.onended = audio.onerror = null; } catch (e) {} audio = null; } }
  function clipUrl(id, n) { return 'tutorials/guide/' + id + '/' + n + '.mp3'; }
  /** Every clip of a walkthrough starts downloading when it opens, so no card waits on the network for its voice
   *  (the bandleader, Dec 14: a card sat silent for 3 to 4 seconds, "I thought the thing froze"). */
  function preload(id) {
    if (typeof Audio === 'undefined' || muted()) return;
    for (var n = 1; n <= GUIDES[id].steps.length; n++) {
      var u = clipUrl(id, n);
      if (!clips[u]) { try { var a = new Audio(); a.preload = 'auto'; a.src = u; clips[u] = a; } catch (e) {} }
    }
  }
  /** Speaks the step's line; onDone runs when it has been spoken (or at once when the voice is off or can't play). */
  function speak(onDone) {
    hush();
    var done = function () { if (onDone) { var f = onDone; onDone = null; f(); } };
    if (!st || muted() || typeof Audio === 'undefined') { done(); return; }
    try {
      var u = clipUrl(st.id, st.i + 1);
      audio = clips[u] || new Audio(u);
      try { audio.currentTime = 0; } catch (e) {}
      audio.onended = done; audio.onerror = done;
      var p = audio.play(); if (p && p.catch) p.catch(done);
    } catch (e) { audio = null; done(); }
  }
  /** The first visible match; a list of selectors is tried in order (the first that is on screen wins). */
  function q(sel) {
    if (!sel) return null;
    if (Array.isArray(sel)) { for (var j = 0; j < sel.length; j++) { var hit = q(sel[j]); if (hit) return hit; } return null; }
    var all = document.querySelectorAll(sel);
    for (var k = 0; k < all.length; k++) { var r = all[k].getBoundingClientRect(); if (r.width > 0 && r.height > 0) return all[k]; }
    return null;
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function onTab(tab) {
    var sc = document.getElementById('sc-' + tab);
    if (sc && sc.classList.contains('on')) return;
    var tb = document.getElementById('tb-' + tab);
    if (tb) tb.click();
  }
  function layer() {
    var g = document.getElementById('oot-guide');
    if (g) return g;
    g = document.createElement('div');
    g.id = 'oot-guide';
    g.innerHTML = '<div class="gd-shade gd-t"></div><div class="gd-shade gd-l"></div><div class="gd-shade gd-r"></div><div class="gd-shade gd-b"></div>' +
      '<div class="gd-ring" aria-hidden="true"></div>' +
      '<div class="gd-card" role="dialog" aria-live="polite"><div class="gd-top"><span class="gd-step"></span><button type="button" class="gd-snd"></button><button type="button" class="gd-x" aria-label="Exit the walkthrough">✕ Exit</button></div>' +
      '<p class="gd-text"></p><div class="gd-bar" aria-hidden="true"><i></i></div><div class="gd-acts"></div></div>';
    document.body.appendChild(g);
    g.querySelector('.gd-x').onclick = stop;
    var snd = g.querySelector('.gd-snd');
    var paint = function () { var m = muted(); snd.textContent = m ? '🔇' : '🔊'; snd.setAttribute('aria-label', m ? 'Turn the voice on' : 'Turn the voice off'); snd.setAttribute('aria-pressed', String(m)); };
    snd.onclick = function () {
      setMuted(!muted()); paint();
      if (st && st.auto) { if (!st.paused) { clearTimers(); if (muted()) { hush(); waitToRead(); } else speakThenRead(); } return; }
      if (muted()) hush(); else speak();
    };
    paint();
    return g;
  }
  /** Dim everything but the target (four panels around it, so the target itself is tapped for real). */
  function frame(el) {
    var g = layer(), vw = window.innerWidth, vh = window.innerHeight, pad = 6;
    var r = el ? el.getBoundingClientRect() : { left: vw / 2, top: vh / 2, right: vw / 2, bottom: vh / 2, width: 0, height: 0 };
    var L = Math.max(0, r.left - pad), T = Math.max(0, r.top - pad), R = Math.min(vw, r.right + pad), B = Math.min(vh, r.bottom + pad);
    var set = function (c, css) { var e = g.querySelector(c); for (var k in css) e.style[k] = css[k]; };
    set('.gd-t', { left: '0', top: '0', width: vw + 'px', height: T + 'px' });
    set('.gd-b', { left: '0', top: B + 'px', width: vw + 'px', height: Math.max(0, vh - B) + 'px' });
    set('.gd-l', { left: '0', top: T + 'px', width: L + 'px', height: Math.max(0, B - T) + 'px' });
    set('.gd-r', { left: R + 'px', top: T + 'px', width: Math.max(0, vw - R) + 'px', height: Math.max(0, B - T) + 'px' });
    set('.gd-ring', { left: L + 'px', top: T + 'px', width: Math.max(0, R - L) + 'px', height: Math.max(0, B - T) + 'px', display: el ? 'block' : 'none' });
    // The card sits on the side with more room, clear of the target.
    var card = g.querySelector('.gd-card'), ch = card.offsetHeight || 140;
    var below = vh - B, above = T;
    // A target taller than the room left (a long list) keeps its top clear: the card sits at the foot of the screen,
    // over the end of the list, which scrolls.
    if (below < ch + 16 && above < ch + 16) { card.style.top = (vh - ch - 12) + 'px'; card.style.bottom = 'auto'; }
    else if (below >= ch + 16 || below >= above) { card.style.top = Math.min(vh - ch - 12, B + 12) + 'px'; card.style.bottom = 'auto'; }
    else { card.style.top = Math.max(12, T - ch - 12) + 'px'; card.style.bottom = 'auto'; }
  }
  function show() {
    var G = GUIDES[st.id], s = G.steps[st.i], g = layer();
    g.querySelector('.gd-step').textContent = G.title + ' · step ' + (st.i + 1) + ' of ' + G.steps.length;
    g.querySelector('.gd-text').textContent = s.text;
    var acts = g.querySelector('.gd-acts');
    if (st.auto) {
      // A tour: Back and Pause, and Finish on the last card. No Next: each card moves on by itself.
      acts.innerHTML = '<div class="gd-row"><button type="button" class="gd-back"' + (st.i ? '' : ' disabled') + '>◀ Back</button>' +
        (s.final ? '<button type="button" class="gd-go">Finish</button>' : '<button type="button" class="gd-pause" aria-pressed="false">❚❚ Pause</button>') + '</div>';
      acts.querySelector('.gd-back').onclick = back;
      var pz = acts.querySelector('.gd-pause'); if (pz) pz.onclick = togglePause;
    } else acts.innerHTML = s.final ? '<button type="button" class="gd-go">Finish</button>' : (s.next ? '<button type="button" class="gd-go">Next</button>' : '');
    var go = acts.querySelector('.gd-go');
    if (go) go.onclick = function () { if (s.final) stop(); else advance(); };
    g.setAttribute('data-step', String(st.i + 1));
    g.classList.toggle('gd-final', !!s.final);
    g.classList.toggle('gd-auto', !!st.auto);
    g.classList.remove('gd-paused');
    bar(0, 0);
    if (st.auto) { st.paused = false; if (s.final) speak(); else speakThenRead(); } else speak();
  }
  function leaveStep() { clearTimers(); var s = st && GUIDES[st.id].steps[st.i]; if (s && s.leave && st.entered) { try { s.leave(); } catch (e) {} } }
  function go(i) { leaveStep(); st.i = i; st.shownAt = Date.now(); st.tabbed = false; st.entered = false; show(); }
  function advance() { go(st.i + 1); }   // each step with a `tab` switches to it, Next included
  function back() { if (st && st.i > 0) { go(st.i - 1); tick(); } }
  // ── A tour's clock: the line is spoken, then READ_MS to read it (the bar fills), then the next card. ──
  function clearTimers() { if (st && st.readT) { clearTimeout(st.readT); st.readT = null; } }
  function bar(pct, ms) {
    var b = document.querySelector('#oot-guide .gd-bar i'); if (!b) return;
    b.style.transition = 'none'; b.style.width = pct + '%';
    if (ms) { void b.offsetWidth; b.style.transition = 'width ' + ms + 'ms linear'; b.style.width = '100%'; }
  }
  function speakThenRead() {
    var at = st.i;
    st.phase = 'say';
    // Without the voice, the line's own speaking time stands in for it, so the card isn't rushed.
    var words = String(GUIDES[st.id].steps[st.i].text).split(/\s+/).length;
    if (muted() || typeof Audio === 'undefined') { st.readLeft = st.readTotal = READ_MS + Math.max(2000, words * 380); waitToRead(); return; }
    speak(function () { if (!st || st.i !== at) return; st.readLeft = st.readTotal = READ_MS; if (!st.paused) waitToRead(); });
  }
  function waitToRead() {
    var at = st.i, ms = st.readLeft || READ_MS, total = Math.max(ms, st.readTotal || READ_MS);
    st.readLeft = ms; st.phase = 'read'; st.readFrom = Date.now();
    bar(100 * (1 - ms / total), ms);
    clearTimers();
    st.readT = setTimeout(function () { if (st && st.i === at && !st.paused) advance(); }, ms);
  }
  function togglePause() {
    if (!st || !st.auto) return;
    var g = document.getElementById('oot-guide'), pz = g && g.querySelector('.gd-pause');
    st.paused = !st.paused;
    if (st.paused) {
      if (st.phase === 'read') {
        clearTimers(); st.readLeft = Math.max(0, (st.readLeft || READ_MS) - (Date.now() - st.readFrom));
        var b = g.querySelector('.gd-bar i'); var w = b.getBoundingClientRect().width, full = b.parentNode.getBoundingClientRect().width;
        b.style.transition = 'none'; b.style.width = (full ? 100 * w / full : 0) + '%';
      } else if (audio) { try { audio.pause(); } catch (e) {} }
    } else {
      if (st.phase === 'read') waitToRead();
      else if (audio && !audio.ended) { var p = audio.play(); if (p && p.catch) p.catch(function () {}); }
      else waitToRead();
    }
    g.classList.toggle('gd-paused', st.paused);
    if (pz) { pz.textContent = st.paused ? '▶ Resume' : '❚❚ Pause'; pz.setAttribute('aria-pressed', String(st.paused)); }
  }
  function stepDone(s, i) {
    if (s.final || s.next || st.auto) return false;
    if (s.done) return s.done();
    var nx = GUIDES[st.id].steps[i + 1];
    return !!(nx && q(nx.target));
  }
  function tick() {
    if (!st) return;
    var G = GUIDES[st.id], s = G.steps[st.i];
    if (s.tab && !st.tabbed) { st.tabbed = true; onTab(s.tab); }
    if (s.enter && !st.entered) { st.entered = true; try { s.enter(); } catch (e) {} } else st.entered = true;
    if (stepDone(s, st.i)) { advance(); s = G.steps[st.i]; if (s.tab) onTab(s.tab); }
    var el = q(s.target);
    // `optional`: a step whose control this screen doesn't have (a gig with no venue has no Directions) is skipped.
    if (!el && s.optional && !s.final && Date.now() - st.shownAt > 1500) { advance(); return; }
    // A control below or above the screen is brought into view once per step, as a person would scroll to it.
    if (el && st.scrolled !== st.i) {
      var r = el.getBoundingClientRect();
      if (r.top < 60 || r.bottom > window.innerHeight - 200) { try { el.scrollIntoView({ block: 'center' }); } catch (e) {} }
      st.scrolled = st.i;
    }
    frame(el);
    var g = document.getElementById('oot-guide');
    if (g) g.classList.toggle('gd-wait', !el);
  }
  function start(id) {
    if (!GUIDES[id]) return false;
    stop();
    st = { id: id, i: 0, shownAt: Date.now(), auto: !!GUIDES[id].auto };
    preload(id);
    layer(); show(); tick();
    st.timer = setInterval(function () { try { tick(); } catch (e) {} }, 250);
    window.addEventListener('resize', tick);
    return true;
  }
  function stop() {
    if (st) leaveStep();
    hush();
    if (st && st.timer) clearInterval(st.timer);
    st = null;
    window.removeEventListener('resize', tick);
    var g = document.getElementById('oot-guide'); if (g) g.remove();
  }

  var CSS =
    '#oot-guide{position:fixed;inset:0;z-index:100000;pointer-events:none;}' +
    // GUIDE-TOAST-ON-TOP: the app's short messages wait out the walkthrough instead of covering the ringed control.
    'body:has(#oot-guide) #app-toast{visibility:hidden !important;}' +
    '#oot-guide .gd-shade{position:fixed;background:rgba(2,8,20,.62);pointer-events:auto;transition:all .18s ease;}' +
    '#oot-guide.gd-final .gd-shade{background:rgba(2,8,20,.25);}' +
    '#oot-guide .gd-ring{position:fixed;border:3px solid #f5c518;border-radius:12px;box-shadow:0 0 0 4px rgba(245,197,24,.25),0 0 18px rgba(245,197,24,.55);pointer-events:none;transition:all .18s ease;animation:gdPulse 1.6s ease-in-out infinite;}' +
    '@keyframes gdPulse{0%,100%{box-shadow:0 0 0 4px rgba(245,197,24,.25),0 0 18px rgba(245,197,24,.5);}50%{box-shadow:0 0 0 8px rgba(245,197,24,.12),0 0 26px rgba(245,197,24,.7);}}' +
    '#oot-guide .gd-card{position:fixed;left:12px;right:12px;max-width:440px;margin:0 auto;pointer-events:auto;background:linear-gradient(180deg,rgba(14,26,58,.98),rgba(6,14,28,.99));border:1px solid rgba(245,197,24,.6);border-radius:16px;padding:12px 14px 14px;color:#e8f0ff;font-family:"Exo 2",sans-serif;box-shadow:0 14px 40px rgba(0,0,0,.55);box-sizing:border-box;}' +
    '#oot-guide .gd-top{display:flex;align-items:center;gap:8px;}' +
    '#oot-guide .gd-step{flex:1;font:400 11px/1.3 "Russo One",sans-serif;letter-spacing:1px;text-transform:uppercase;color:#f5c518;}' +
    '#oot-guide .gd-snd{min-width:40px;min-height:36px;border-radius:10px;border:1px solid rgba(74,158,255,.55);background:transparent;color:#cfe0ff;font-size:16px;cursor:pointer;}' +
    'body.light #oot-guide .gd-snd{border-color:#8aa8d6;}' +
    '#oot-guide .gd-x{min-height:36px;padding:0 12px;border-radius:10px;border:1px solid rgba(74,158,255,.55);background:transparent;color:#cfe0ff;font:600 13px "Exo 2",sans-serif;cursor:pointer;}' +
    '#oot-guide .gd-text{margin:8px 0 0;font-size:16px;line-height:1.4;color:#fff;}' +
    '#oot-guide .gd-acts:empty{display:none;}' +
    '#oot-guide .gd-acts{margin-top:12px;}' +
    '#oot-guide .gd-go{width:100%;min-height:46px;border:0;border-radius:12px;background:#f5c518;color:#0d2050;font:400 15px "Russo One",sans-serif;cursor:pointer;}' +
    '#oot-guide.gd-wait .gd-text::after{content:" …";}' +
    // A tour shows the controls itself: the ringed control isn't tapped through (the ring covers it).
    '#oot-guide.gd-auto .gd-ring{pointer-events:auto;}' +
    '#oot-guide .gd-bar{display:none;height:4px;margin-top:10px;border-radius:2px;background:rgba(245,197,24,.2);overflow:hidden;}' +
    '#oot-guide.gd-auto:not(.gd-final) .gd-bar{display:block;}' +
    '#oot-guide .gd-bar i{display:block;height:100%;width:0;background:#f5c518;}' +
    '#oot-guide .gd-row{display:flex;gap:8px;}' +
    '#oot-guide .gd-row>button{flex:1;min-height:46px;border-radius:12px;font:400 15px "Russo One",sans-serif;cursor:pointer;}' +
    '#oot-guide .gd-back,#oot-guide .gd-pause{border:1px solid rgba(245,197,24,.7);background:transparent;color:#f5c518;}' +
    '#oot-guide .gd-back:disabled{opacity:.4;cursor:default;}' +
    '#oot-guide.gd-paused .gd-pause{background:#f5c518;color:#0d2050;}' +
    'body.light #oot-guide .gd-back,body.light #oot-guide .gd-pause{color:#8a6200;border-color:#c99a00;}' +
    'body.light #oot-guide.gd-paused .gd-pause{background:#f5c518;color:#0d2050;}' +
    'body.light #oot-guide .gd-card{background:#fffdf4;color:#1a2a4a;border-color:#c99a00;}' +
    'body.light #oot-guide .gd-text{color:#1a2a4a;}' +
    'body.light #oot-guide .gd-step{color:#8a6200;}' +
    'body.light #oot-guide .gd-x{color:#1a2a4a;border-color:#8aa8d6;}';

  if (typeof document !== 'undefined') {
    var css = document.createElement('style'); css.id = 'oot-guide-css'; css.textContent = CSS; document.head.appendChild(css);
  }
  /** More walkthroughs live in js/guides/<id>.js and register themselves: OOT_GUIDE.add('<lesson id>', { title, steps }). */
  function add(id, def) { GUIDES[id] = def; }
  var api = { GUIDES: GUIDES, add: add, start: start, stop: stop, has: function (id) { var g = GUIDES[id]; if (!g) return false; if (!g.when) return true; try { return !!g.when(); } catch (e) { return false; } }, running: function () { return st ? { id: st.id, step: st.i + 1 } : null; } };
  root.OOT_GUIDE = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
