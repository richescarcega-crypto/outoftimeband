/**
 * OOT_STAGE_MODE (STAGE-MODE, approved plan Dec 21; Rich, Dec 22: "do a lot and do it really well", the stage part being
 * the setlist itself, big and readable). One song at a time in large type, for a phone or tablet on a mic stand:
 * swipe, tap Next / Back, or press a page-turner pedal (it sends the arrow and page keys). Set breaks get their own
 * card. The screen is kept awake while it's open (Wake Lock), where the phone allows it. It is always dark, whichever
 * theme the app is in, so it doesn't light up the stage. The place in the list is remembered on this phone for that
 * version of the setlist, so reopening it after a call or a lock goes back to the same song.
 *
 * open(opts): { key, band, gig, date, revLabel, songs:[{t,k,d,libId,divider}], lookup(song) -> { artist, key, bpm, dur,
 *   bandNote, myCue }, isDivider(song) }
 * items(songs, lookup, isDivider): the cards, pure (unit-tested).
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
        key: str(s.k || l.key), bpm: l.bpm ? String(l.bpm) : '', dur: str(l.dur || s.d), note: str(l.bandNote), cue: str(l.myCue) });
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
      '#oot-stagemode .sm-awake{font-size:12.5px;color:#9fb3d9;text-align:center;padding:0 12px 6px}',
      '#oot-stagemode .sm-draft{background:#3a2a00;color:#ffe08a;text-align:center;font-size:14px;padding:4px}'
    ].join('\n');
    document.head.appendChild(s);
  }

  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; }

  function wake() {
    if (!st || !navigator.wakeLock || !navigator.wakeLock.request) { if (st) st.awake = 'no'; return; }
    navigator.wakeLock.request('screen').then(function (l) { if (!st) { try { l.release(); } catch (e) {} return; } st.lock = l; st.awake = 'yes'; paintAwake(); },
      function () { if (st) { st.awake = 'no'; paintAwake(); } });
  }
  function onVis() { if (st && !document.hidden) wake(); }
  function paintAwake() {
    var el = st && st.ov.querySelector('.sm-awake'); if (!el) return;
    el.textContent = st.awake === 'yes' ? 'Screen stays on while this is open.' : st.awake === 'no' ? 'This phone may dim: turn off Auto-Lock (or Screen timeout) for the show.' : '';
  }

  function go(d) {
    if (!st) return;
    var i = Math.max(0, Math.min(st.items.length - 1, st.i + d));
    if (i === st.i) return;
    st.i = i; store(st.posKey, String(i)); paint();
  }
  function onKey(e) {
    if (!st) return;
    var k = e.key;
    if (k === 'ArrowRight' || k === 'ArrowDown' || k === 'PageDown' || k === ' ' || k === 'Enter') { e.preventDefault(); go(1); }
    else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'PageUp') { e.preventDefault(); go(-1); }
    else if (k === 'Escape') { e.preventDefault(); close(); }
  }

  function paint() {
    var it = st.items[st.i], ov = st.ov, last = st.i === st.items.length - 1;
    ov.style.setProperty('--sm-scale', String(st.scale));
    var where = it.kind === 'song' ? (it.set ? '<b>' + esc(it.set) + '</b> · ' : '') + 'Song ' + it.num + ' of ' + it.total : '<b>' + esc(it.title) + '</b>';
    ov.querySelector('.sm-where').innerHTML = where;
    var body = ov.querySelector('.sm-body');
    if (it.kind === 'break') {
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
    body.scrollTop = 0;
    ov.querySelector('.sm-next').innerHTML = it.next ? 'Next: <b>' + esc(it.next) + '</b>' : 'Last song of the night';
    ov.querySelector('.sm-back').disabled = st.i === 0;
    var fwd = ov.querySelector('.sm-fwd');
    fwd.textContent = last ? 'Back to the start' : 'Next ›';
    fwd.setAttribute('aria-label', last ? 'Back to the first song' : 'Next');
  }

  function open(opts) {
    close();
    var list = items(opts.songs, opts.lookup, opts.isDivider || function (s) { return !!(s && s.divider); });
    if (!list.some(function (x) { return x.kind === 'song'; })) return false;
    css();
    var ov = document.createElement('div'); ov.id = 'oot-stagemode'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Stage mode');
    ov.innerHTML = (opts.revLabel && /draft/i.test(opts.revLabel) ? '<div class="sm-draft">' + esc(opts.revLabel) + '</div>' : '') +
      '<div class="sm-top"><button type="button" class="sm-x" aria-label="Close stage mode">✕</button><div class="sm-where" aria-live="polite"></div>' +
      '<button type="button" class="sm-smaller" aria-label="Smaller text">A−</button><button type="button" class="sm-bigger" aria-label="Bigger text">A+</button></div>' +
      '<div class="sm-body"></div><div class="sm-next"></div>' +
      '<div class="sm-nav"><button type="button" class="sm-back">‹ Back</button><button type="button" class="sm-fwd">Next ›</button></div><div class="sm-awake"></div>';
    document.body.appendChild(ov);
    var posKey = 'oot_stage_pos_' + str(opts.key), saved = Number(store(posKey));
    var scale = Number(store('oot_stage_scale')) || 1;
    st = { ov: ov, items: list, i: saved >= 0 && saved < list.length ? saved : 0, posKey: posKey, scale: scale, awake: '' };
    ov.querySelector('.sm-x').onclick = close;
    ov.querySelector('.sm-back').onclick = function () { go(-1); };
    ov.querySelector('.sm-fwd').onclick = function () { if (st.i === st.items.length - 1) { st.i = 0; store(st.posKey, '0'); paint(); } else go(1); };
    var size = function (d) { st.scale = Math.max(0.8, Math.min(1.6, Math.round((st.scale + d) * 10) / 10)); store('oot_stage_scale', String(st.scale)); paint(); };
    ov.querySelector('.sm-smaller').onclick = function () { size(-0.1); };
    ov.querySelector('.sm-bigger').onclick = function () { size(0.1); };
    // A sideways swipe of 50px or more turns the page; a tap does nothing (no accidental skips on stage).
    var x0 = null, y0 = 0;
    ov.addEventListener('pointerdown', function (e) { if (e.target.closest('button')) return; x0 = e.clientX; y0 = e.clientY; });
    ov.addEventListener('pointerup', function (e) {
      if (x0 == null) return; var dx = e.clientX - x0, dy = e.clientY - y0; x0 = null;
      if (Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
    });
    ov.addEventListener('pointercancel', function () { x0 = null; });
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('visibilitychange', onVis);
    paint(); wake();
    return true;
  }
  function close() {
    if (!st) return;
    try { if (st.lock) st.lock.release(); } catch (e) {}
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('visibilitychange', onVis);
    if (st.ov) st.ov.remove();
    st = null;
  }

  var api = { open: open, close: close, items: items, _state: function () { return st; } };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.OOT_STAGE_MODE = api;
})(typeof self !== 'undefined' ? self : this);
