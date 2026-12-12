/**
 * OOT_HELP — Help & tutorials (Home ⋮): the lesson list and the player (moved out of index.html, Dec 9, tutorial track).
 *
 * The list: the overview card, then five topics in the order of the tutorial plan (tutorial-review PLAN.md, "Menu").
 * Every row says who the lesson is for (Bandleader / Everyone) and how long it is. Only lessons with a video are listed
 * (OOT_HELP_SHOW_PLANNED, a development preview, lists the planned ones too). Every topic shows to every band: the
 * lessons are for brand-new bands (the bandleader, Dec 12), so Members, invitations and roles sits under Running the band.
 * The first time someone opens Help, Start here is open; after that, the topic they had open (and the scroll) is kept.
 *
 * The player: ‹ Tutorials and a CC toggle above the video, the lesson title, the video, and a caption strip under it
 * (the lesson's .vtt, the cue that is playing, at most two lines). Captions are on by default. A lesson whose video
 * still has captions burned in (`burned: true`, until it is re-recorded) has no strip, and its CC shows off. The track
 * is loaded "hidden", so the browser never draws the captions a second time. When the video ends, an end panel offers
 * ▶ Next (the next lesson in the list's order), ↺ Replay and ‹ All tutorials.
 *
 * Each lesson's `rev` is the first 8 hex digits of its .mp4's SHA-1, so phones fetch a re-recorded lesson instead of a
 * cached one; `len` is its length (m:ss); the poster is tutorials/posters/<file name>.jpg, a payoff frame near the end
 * (tools/tutorials/posters.mjs makes both and checks them; the HELP1 test checks them too).
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_HELP = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var LEADER = 'leader', ALL = 'everyone';
  var AUD = { leader: 'Bandleader', everyone: 'Everyone' };
  // A lesson without `file` isn't recorded yet. Titles of recorded lessons say what their video teaches today; the
  // comment gives the plan's title for the re-recording where it differs.
  var TUTORIALS = {
    overview: { id: 'overview', title: 'Watch the overview', sub: 'One app for the whole band: plan it once, everyone knows what\'s next.', aud: ALL,
      file: 'tutorials/overview', len: '2:25', rev: '0396f9a8', burned: false },   // narrated, no captions in the picture
    topics: [
      { id: 'start', title: 'Start here', lessons: [
        { id: 'start-band', title: 'Create your band & invite your musicians', aud: LEADER, file: 'tutorials/create-band', len: '1:45', rev: '7f178f16', burned: true },
        { id: 'invited', title: 'Got an invite? Join your band', aud: ALL, file: 'tutorials/join-band', len: '1:18', rev: '8545f352', burned: true },
        { id: 'alerts', title: 'Get alerts on your phone', aud: ALL },
        { id: 'quick-start', title: 'Bandleader quick start: songs, first gig, invites', aud: LEADER },
        { id: 'profile-photo', title: 'Add your profile photo', aud: ALL }
      ] },
      { id: 'gigs', title: 'Gigs & rehearsals', lessons: [
        { id: 'gig-day', title: 'It\'s gig day: what do I open?', aud: ALL, file: 'tutorials/gig-day', len: '0:38', rev: '8ba6fdc0', burned: true },
        // Plan: "Book a gig, send changes, or cancel it" (with the new Cancel gig and banner).
        { id: 'book-gig', title: 'Book or change a gig', aud: LEADER, file: 'tutorials/book-gig', len: '1:40', rev: '16dd5e63', burned: true },
        { id: 'propose-rehearsal', title: 'Find a rehearsal date everyone can make', aud: ALL, file: 'tutorials/propose-rehearsal', len: '1:55', rev: 'f17a5a43', burned: true },
        { id: 'unavailable', title: 'Mark the dates you can\'t make', aud: ALL },
        { id: 'phone-calendar', title: 'Put a gig in your phone\'s calendar', aud: ALL },
        // Until "Put a gig in your phone's calendar" is recorded (then this one goes).
        { id: 'share-rehearsal', title: 'Share a rehearsal or save it to your calendar', aud: ALL, file: 'tutorials/share-rehearsal-options', len: '1:06', rev: '6dec3d8d', burned: true }
      ] },
      { id: 'songs', title: 'Songs & setlists', lessons: [
        // Plan: "Suggest a song".
        { id: 'propose-song', title: 'Propose a song', aud: ALL, file: 'tutorials/propose-song', len: '1:36', rev: '005aefbc', burned: true },
        // Plan: "Add a song with its recording and lyrics" (and its second half becomes "Fill in missing details").
        { id: 'find-recording', title: 'Find the right recording and lyrics', aud: LEADER, file: 'tutorials/find-recording', len: '2:02', rev: '64780a97', burned: true },
        { id: 'import-songs', title: 'Import your song list', aud: LEADER, file: 'tutorials/import-songs', len: '2:10', rev: '3ce00902', burned: false },
        { id: 'fill-details', title: 'Fill in missing details & fix capitals', aud: LEADER },
        { id: 'build-setlist', title: 'Build a timed setlist', aud: LEADER, file: 'tutorials/build-setlist', len: '2:01', rev: 'db193602', burned: true },
        // Plan: "Send the setlist to the band".
        { id: 'share-setlist', title: 'Share your setlist', aud: LEADER, file: 'tutorials/share-setlist', len: '3:01', rev: '6fd23379', burned: true }
      ] },
      { id: 'share', title: 'Chat, flyers & sharing', lessons: [
        { id: 'chat', title: 'Band chat and direct messages', aud: ALL, file: 'tutorials/chat', len: '2:24', rev: '65959fa2', burned: true },
        { id: 'flyer', title: 'Make and share a gig flyer', aud: LEADER, file: 'tutorials/gig-flyer', len: '1:34', rev: 'ac8851a1', burned: true },
        { id: 'announcement', title: 'Post an announcement', aud: LEADER, file: 'tutorials/announcement', len: '1:18', rev: 'eea9ecf9', burned: false }
      ] },
      { id: 'band', title: 'Running the band', lessons: [
        { id: 'band-look', title: 'Make it your band: logo and band photo', aud: LEADER, file: 'tutorials/band-look', len: '1:43', rev: '63673c24', burned: false },
        // Until "Make it your band" and "Add your profile photo" are recorded (it covers both, and flyer photos).
        { id: 'photos', title: 'Adding photos and images', aud: ALL, file: 'tutorials/photos-images', len: '2:45', rev: 'b989f73f', burned: true },
        // Covers the plan's "Roles: admins, musicians and guest subs" too.
        { id: 'mates', title: 'Members, invitations and roles', aud: LEADER, file: 'tutorials/members-roles', len: '2:21', rev: 'fbbb3dfe', burned: true },
        { id: 'sub-gig', title: 'Bring in a sub for a gig', aud: LEADER, file: 'tutorials/sub-gig', len: '2:06', rev: 'a2424a16', burned: false },
        // Dec 12: "Gig pay and band contacts" became two lessons. Pay: shares, who played, why, How to pay me, settle up.
        { id: 'pay', title: 'Gig pay: split it and settle up', aud: LEADER, file: 'tutorials/pay', len: '2:27', rev: '63af51b2', burned: true },
        { id: 'settle-up', title: 'Mark people paid, or report a pay mistake', aud: ALL, file: 'tutorials/settle-up', len: '1:21', rev: '95a86fc3', burned: false },
        { id: 'contacts', title: 'Band contacts: call, text, email from the app', aud: ALL, file: 'tutorials/contacts', len: '0:59', rev: 'f7a0b835', burned: true },
        { id: 'switch-bands', title: 'Switch between your bands', aud: ALL },
        { id: 'feedback', title: 'Send feedback', aud: ALL }
      ] }
    ]
  };

  // ── Pure helpers (unit tested in workspace-proof/test/help.unit.test.mjs) ──────────────────────────────────────────
  /** 105.9 → "1:46". */
  function fmtLen(sec) { var s = Math.round(Number(sec) || 0); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  /** The poster of a lesson: its file's name in tutorials/posters/. */
  function posterOf(l) { return l && l.file ? l.file.replace(/^tutorials\//, 'tutorials/posters/') + '.jpg' : ''; }
  /** Is this topic listed for this band? */
  /** Is this lesson listed? (recorded, or the planned-lessons preview is on) */
  function lessonShown(l, env) { return !!l.file || !!(env && env.planned); }
  /** The lessons as listed, in order (the overview first): Next follows this order. */
  function order(T, env) {
    var out = [T.overview];
    T.topics.forEach(function (tp) { tp.lessons.forEach(function (l) { if (l.file && lessonShown(l, env)) out.push(l); }); });
    return out;
  }
  /** The playable lesson after `id` in the listed order, or null at the end. */
  function nextOf(T, id, env) { var o = order(T, env); for (var i = 0; i < o.length - 1; i++) if (o[i].id === id) return o[i + 1]; return null; }
  function byId(T, id) { if (id === 'overview') return T.overview; var hit = null; T.topics.forEach(function (tp) { tp.lessons.forEach(function (l) { if (l.id === id) hit = l; }); }); return hit; }
  function vttTime(s) { var p = String(s).trim().split(':').map(Number); return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1]; }
  /** A .vtt's cues: [{ start, end, text }] (text keeps its own line breaks). */
  function parseVtt(text) {
    var out = [];
    String(text || '').replace(/\r/g, '').split(/\n\n+/).forEach(function (block) {
      var lines = block.split('\n'), i = lines.findIndex(function (x) { return x.indexOf('-->') >= 0; });
      if (i < 0) return;
      var m = /([\d:.]+)\s*-->\s*([\d:.]+)/.exec(lines[i]); if (!m) return;
      var t = lines.slice(i + 1).join('\n').trim(); if (t) out.push({ start: vttTime(m[1]), end: vttTime(m[2]), text: t });
    });
    return out;
  }
  /** The text of the cue playing at time t ('' between cues). */
  function cueAt(cues, t) {
    for (var i = 0; cues && i < cues.length; i++) {
      var c = cues[i], a = c.startTime != null ? c.startTime : c.start, b = c.endTime != null ? c.endTime : c.end;
      if (t >= a && t < b) return c.text;
    }
    return '';
  }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function src(l, ext) { return l.file + ext + (l.rev ? '?v=' + encodeURIComponent(l.rev) : ''); }
  function store(kind) { try { return kind === 'local' ? localStorage : sessionStorage; } catch (e) { return null; } }
  function get(kind, k) { try { var s = store(kind); return s ? s.getItem(k) : null; } catch (e) { return null; } }
  function set(kind, k, v) { try { var s = store(kind); if (s) s.setItem(k, v); } catch (e) {} }

  // ── Styles for what this module adds (the card, rows and topics keep their rules in index.html) ────────────────────
  var CSS = [
    '#oot-help .hlp-item small.hlp-meta{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:4px;}',
    '#oot-help .hlp-aud{display:inline-block;border-radius:999px;padding:1px 8px;font-size:11.5px;font-weight:650;letter-spacing:.2px;}',
    '#oot-help .hlp-aud-leader{background:rgba(245,197,24,.18);color:#ffd84a;border:1px solid rgba(245,197,24,.55);}',
    '#oot-help .hlp-aud-everyone{background:rgba(74,158,255,.18);color:#cfe0ff;border:1px solid rgba(74,158,255,.55);}',
    '#oot-help .hlp-overview .hlp-aud{background:#0d2050;color:#f5c518;border-color:#0d2050;}',
    '#oot-help .hlp-len{font-variant-numeric:tabular-nums;}',
    '#oot-help .hlp-pbar{display:flex;align-items:center;justify-content:space-between;gap:10px;flex:0 0 auto;}',
    '#oot-help .hlp-cc{min-width:48px;min-height:36px;border-radius:8px;border:1.5px solid rgba(143,194,255,.6);background:transparent;color:#cfe0ff;font:700 13px/1 system-ui,sans-serif;letter-spacing:.5px;cursor:pointer;}',
    '#oot-help .hlp-cc[aria-pressed="true"]{background:#f5c518;border-color:#f5c518;color:#0d2050;}',
    '#oot-help .hlp-cc:disabled{opacity:.55;cursor:default;}',
    '#oot-help .hlp-ptitle{flex:0 0 auto;font-weight:650;}',
    '#oot-help .hlp-stage{position:relative;display:flex;flex-direction:column;min-height:0;}',
    '#oot-help .hlp-card.hlp-playing .hlp-stage{flex:1 1 auto;}',
    '#oot-help .hlp-stage .hlp-video{width:100%;}',
    '#oot-help .hlp-cap{flex:0 0 auto;box-sizing:border-box;height:56px;margin:8px -8px 0;padding:4px 8px;overflow:hidden;border-radius:10px;background:#050b18;color:#fff;font:600 clamp(14px,4.1vw,17px)/1.3 system-ui,sans-serif;text-align:center;display:flex;align-items:center;justify-content:center;}',
    '#oot-help .hlp-cap[hidden]{display:none;}',
    '#oot-help .hlp-cap>span{display:block;max-width:100%;}',
    '#oot-help .hlp-end{position:absolute;inset:0;display:flex;flex-direction:column;align-items:stretch;justify-content:center;gap:10px;padding:18px;border-radius:10px;background:rgba(5,11,24,.86);}',
    '#oot-help .hlp-end[hidden]{display:none;}',
    '#oot-help .hlp-end button{min-height:48px;border-radius:12px;padding:10px 14px;font:650 15px/1.25 system-ui,sans-serif;text-align:left;cursor:pointer;border:1.5px solid rgba(143,194,255,.6);background:rgba(10,30,64,.9);color:#f3f7ff;}',
    '#oot-help .hlp-end .hlp-end-next{background:#f5c518;border-color:#f5c518;color:#0d2050;}',
    '#oot-help .hlp-end .hlp-end-next small{display:block;font-weight:500;font-size:12px;opacity:.85;margin-top:2px;}',
    'body.light #oot-help .hlp-aud-leader{background:#fff6d6;color:#6b4b00;border-color:#c99a00;}',
    'body.light #oot-help .hlp-aud-everyone{background:#e6f0ff;color:#1a3a8a;border-color:#9cbcf0;}',
    'body.light #oot-help .hlp-cc{color:#1a3a8a;border-color:#7a8aa6;}',
    'body.light #oot-help .hlp-cc[aria-pressed="true"]{background:#f5c518;border-color:#c99a00;color:#0d2050;}'
  ].join('\n');
  function injectCss(doc) {
    if (doc.getElementById('oot-help-css')) return;
    var st = doc.createElement('style'); st.id = 'oot-help-css'; st.textContent = CSS; doc.head.appendChild(st);
  }

  /**
   * Open Help. opts.play: a lesson id to play straight away. env: { planned: bool } (index.html).
   */
  function open(opts, env) {
    opts = opts || {}; env = env || {};
    var doc = document, T = TUTORIALS;
    injectCss(doc);
    var old = doc.getElementById('oot-help'); if (old) old.remove();
    var st = { open: '', top: 0 }, placed = get('session', 'oot_help_place');
    if (placed) { try { st = Object.assign(st, JSON.parse(placed)); } catch (e) {} }
    else if (!get('local', 'oot_help_seen')) st.open = 'start';   // the first time: Start here is open
    set('local', 'oot_help_seen', '1');
    var save = function () { set('session', 'oot_help_place', JSON.stringify(st)); };
    var cc = get('local', 'oot_help_cc') !== '0';
    var meta = function (l) {
      return '<small class="hlp-meta"><span class="hlp-aud hlp-aud-' + l.aud + '">' + AUD[l.aud] + '</span>' +
        (l.file ? '<span class="hlp-len" aria-label="' + esc(l.len.replace(':', ' minutes ') + ' seconds') + '">' + esc(l.len) + '</span>' : '<span class="hlp-soon">Planned — not recorded yet (preview only)</span>') + '</small>';
    };
    var row = function (l) {
      var ready = !!l.file;
      return '<button type="button" class="hlp-item"' + (ready ? ' data-l="' + esc(l.id) + '"' : ' disabled aria-disabled="true"') + '>' +
        '<span class="hlp-play" aria-hidden="true">' + (ready ? '▶' : '·') + '</span>' +
        '<span class="hlp-tx"><b>' + esc(l.title) + '</b>' + meta(l) + '</span></button>';
    };
    var topics = T.topics.map(function (tp) {
      var ls = tp.lessons.filter(function (l) { return lessonShown(l, env); });
      if (!ls.length) return '';
      var on = st.open === tp.id;
      return '<div class="hlp-topic" data-t="' + tp.id + '">' +
        '<button type="button" class="hlp-tbtn" id="hlp-t-' + tp.id + '" aria-expanded="' + on + '" aria-controls="hlp-p-' + tp.id + '">' +
          '<span class="hlp-ttl">' + esc(tp.title) + '</span><span class="hlp-n">' + ls.length + (ls.length === 1 ? ' video' : ' videos') + '</span><span class="hlp-chev" aria-hidden="true">›</span></button>' +
        '<div class="hlp-panel" id="hlp-p-' + tp.id + '" role="region" aria-labelledby="hlp-t-' + tp.id + '"' + (on ? '' : ' hidden') + '>' + ls.map(row).join('') + '</div></div>';
    }).join('');
    var ov = T.overview;
    var box = doc.createElement('div');
    box.id = 'oot-help'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Help and tutorials');
    box.innerHTML = '<div class="hlp-card"><div class="hlp-head"><b>Help &amp; tutorials</b><button type="button" class="hlp-close" aria-label="Close">✕</button></div>' +
      '<div class="hlp-list">' +
        '<button type="button" class="hlp-item hlp-overview" data-l="overview"><span class="hlp-play" aria-hidden="true">▶</span><span class="hlp-tx"><b>' + esc(ov.title) + '</b><small>' + esc(ov.sub) + '</small>' + meta(ov) + '</span></button>' +
        '<h3 class="hlp-section-title">Browse by topic</h3><div class="hlp-topics">' + topics + '</div>' +
      '</div>' +
      '<div class="hlp-player" hidden>' +
        '<div class="hlp-pbar"><button type="button" class="hlp-back">‹ Tutorials</button><button type="button" class="hlp-cc" aria-pressed="false" aria-label="Captions">CC</button></div>' +
        '<div class="hlp-ptitle"></div>' +
        '<div class="hlp-stage"><video class="hlp-video" controls playsinline preload="metadata"></video>' +
          '<div class="hlp-end" role="group" aria-label="Lesson finished" hidden></div></div>' +
        '<div class="hlp-cap" aria-hidden="true" hidden><span></span></div>' +
      '</div></div>';
    doc.body.appendChild(box);
    var q = function (s) { return box.querySelector(s); };
    var card = q('.hlp-card'), list = q('.hlp-list'), pl = q('.hlp-player'), v = q('video'), x = q('.hlp-close');
    var ccBtn = q('.hlp-cc'), cap = q('.hlp-cap'), capTx = q('.hlp-cap>span'), end = q('.hlp-end');
    var opener, cur = null, track = null;
    var tutorials = function () {
      if (pl.hidden || !box.isConnected) return;
      pl.hidden = true; card.classList.remove('hlp-playing'); end.hidden = true; cur = null; track = null;
      v.pause(); v.removeAttribute('src'); v.removeAttribute('poster'); v.replaceChildren(); v.load();
      list.hidden = false;
      x.setAttribute('aria-label', 'Close Help & tutorials');
      card.scrollTop = st.top || 0;
      (opener || x).focus({ preventScroll: true });
    };
    var close = function () { if (!pl.hidden) { tutorials(); return; } st.top = card.scrollTop; save(); box.remove(); };
    x.setAttribute('aria-label', 'Close Help & tutorials');
    x.onclick = close;
    q('.hlp-back').onclick = tutorials;
    box.addEventListener('click', function (e) { if (e.target === box) close(); });
    // ── Captions: the strip shows the cue that is playing; text that would need a third line is set smaller. ──
    var fit = function () {
      var fs = 17; capTx.style.fontSize = '';
      while (fs > 13 && capTx.offsetHeight > cap.clientHeight - 6) { fs--; capTx.style.fontSize = fs + 'px'; }
    };
    var syncCap = function () {
      var t = (track && track.cues) ? cueAt(track.cues, v.currentTime).replace(/\s*\n\s*/g, ' ') : '';
      if (capTx.textContent !== t) { capTx.textContent = t; if (!cap.hidden) fit(); }
    };
    var showCc = function () {
      var burned = !cur || cur.burned;
      ccBtn.disabled = burned;
      ccBtn.setAttribute('aria-pressed', String(!burned && cc));
      ccBtn.setAttribute('aria-label', burned ? 'Captions are in the video' : (cc ? 'Captions on' : 'Captions off'));
      cap.hidden = burned || !cc;
      if (!cap.hidden) fit();
    };
    ccBtn.onclick = function () { cc = !cc; set('local', 'oot_help_cc', cc ? '1' : '0'); showCc(); syncCap(); };
    ['timeupdate', 'seeked', 'loadeddata'].forEach(function (ev) { v.addEventListener(ev, syncCap); });
    // ── End of the video: Next, Replay, All tutorials. ──
    v.addEventListener('ended', function () {
      if (!v.ended || !cur) return;
      var nx = nextOf(T, cur.id, env);
      end.innerHTML = (nx ? '<button type="button" class="hlp-end-next"><span aria-hidden="true">▶</span> Next: ' + esc(nx.title) + '<small>' + AUD[nx.aud] + ' · ' + esc(nx.len) + '</small></button>' : '') +
        '<button type="button" class="hlp-end-replay"><span aria-hidden="true">↺</span> Replay</button>' +
        '<button type="button" class="hlp-end-list"><span aria-hidden="true">‹</span> All tutorials</button>';
      if (nx) end.querySelector('.hlp-end-next').onclick = function () { play(nx); };
      end.querySelector('.hlp-end-replay').onclick = function () { end.hidden = true; v.currentTime = 0; var p = v.play(); if (p && p.catch) p.catch(function () {}); };
      end.querySelector('.hlp-end-list').onclick = tutorials;
      end.hidden = false; capTx.textContent = '';
      end.querySelector('button').focus({ preventScroll: true });
    });
    v.addEventListener('play', function () { end.hidden = true; });
    var setOpen = function (id) {
      st.open = id; save();
      box.querySelectorAll('.hlp-topic').forEach(function (el) {
        var on = el.getAttribute('data-t') === id;
        el.querySelector('.hlp-tbtn').setAttribute('aria-expanded', String(on));
        el.querySelector('.hlp-panel').hidden = !on;
      });
    };
    box.querySelectorAll('.hlp-tbtn').forEach(function (b) {
      b.onclick = function () { var id = b.parentNode.getAttribute('data-t'); setOpen(st.open === id ? '' : id); if (st.open) b.scrollIntoView({ block: 'nearest' }); };
    });
    var play = function (l, from) {
      if (l && l.id === 'overview') set('local', 'oot_overview_watched', '1');   // Home's "New here?" line and the menu's dot go away
      if (pl.hidden) { opener = from; st.top = card.scrollTop; save(); }
      cur = l; end.hidden = true; capTx.textContent = '';
      q('.hlp-ptitle').textContent = l.title;
      v.removeAttribute('src');
      v.setAttribute('poster', posterOf(l) + (l.rev ? '?v=' + encodeURIComponent(l.rev) : ''));
      // The track is never `default`: the strip shows it, so the browser must not draw it too.
      v.innerHTML = '<source src="' + src(l, '.mp4') + '" type="video/mp4"><track kind="captions" srclang="en" label="English" src="' + src(l, '.vtt') + '">';
      var te = v.querySelector('track'); track = te.track; track.mode = 'hidden';
      te.addEventListener('load', syncCap);
      track.addEventListener('cuechange', syncCap);
      v.load();
      list.hidden = true; pl.hidden = false; card.classList.add('hlp-playing'); card.scrollTop = 0;
      showCc();
      x.setAttribute('aria-label', 'Close video and return to tutorials');
      q('.hlp-back').focus({ preventScroll: true });
      var p = v.play(); if (p && p.catch) p.catch(function () {});
    };
    box.querySelectorAll('.hlp-list .hlp-item[data-l]').forEach(function (b) {
      b.onclick = function () { play(byId(T, b.getAttribute('data-l')), b); };
    });
    if (st.top) card.scrollTop = st.top;
    var want = opts.play && byId(T, opts.play);
    if (want && want.file) play(want);
    return box;
  }

  /** Has this phone started the overview? (Home's "New here?" line, the Home ⋮ dot.) */
  function overviewWatched() { return get('local', 'oot_overview_watched') === '1'; }
  return { overviewWatched: overviewWatched, TUTORIALS: TUTORIALS, AUD: AUD, fmtLen: fmtLen, posterOf: posterOf, order: order, nextOf: nextOf, byId: byId, parseVtt: parseVtt, cueAt: cueAt, CSS: CSS, open: open };
});
