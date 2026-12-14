/**
 * OOT_BETA_STUDY — the private beta study: what a participating tester shares with the beta administrator,
 * how their time is measured, and how the Beta dashboard reads it.
 *
 * What is recorded (only after the tester says yes, only for bands in the beta):
 *   - the NAME of each screen they open and each action they take, from the fixed catalogue below;
 *   - how long each screen was on their phone ("visible") and how long they were using it ("active").
 * Never recorded: anything typed, chat contents, calendar details, pay amounts, location, screen recordings.
 *
 * Time rules (plain language, also shown in the dashboard):
 *   - VISIBLE time counts while the screen is showing in the app. It pauses when the app goes to the background,
 *     another app is opened, or the phone locks.
 *   - ACTIVE time counts while the screen is visible AND the tester touched, typed or scrolled in the last
 *     60 seconds (ACTIVE_WINDOW_MS). Opening or returning to the app counts as a touch. A setlist left open on a
 *     music stand keeps adding visible time, but stops adding active time a minute after the last touch.
 *   - Each stretch of time is saved once, under its own name: a refresh, a repeated tap or a reconnect can resend
 *     it, but the server keeps the first copy only, so nothing is counted twice.
 *
 * Pure logic (no Firebase): works in the page and in Node tests.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_BETA_STUDY = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // 2: usage reporting became a condition of the private beta (Join beta / Decline). Everyone who answered
  // version 1 (the opt-in study) sees the terms again before using a beta band. Mirrored in firestore.rules (betaClear).
  var NOTICE_VERSION = 2;
  var ACTIVE_WINDOW_MS = 60 * 1000;
  var MIN_SEGMENT_MS = 1000;           // a screen glimpsed for under a second isn't a visit
  var REPEAT_TAP_MS = 2000;            // the same action twice within 2 s is one action
  var SESSION_GAP_MS = 30 * 60 * 1000; // 30 minutes without anything starts a new session
  var DAY = 24 * 3600 * 1000;
  var NAME_RE = /^[a-z][a-z0-9_.]{0,47}$/;

  // ── The catalogue: the only names the app ever sends ──
  var SCREENS = {
    home: 'Home', calendar: 'Calendar', setlists: 'Setlists', setlist: 'Setlist', songs: 'Songs', song_details: 'Song details',
    chat: 'Chat', mates: 'Mates', pay: 'Pay', gig_details: 'Gig details', show: 'Show view', flyer_editor: 'Make flyer',
    flyer_view: 'View flyer', flyer_share: 'Share flyer', proposals: 'Rehearsal proposals', rehearsal: 'Rehearsal sheet',
    suggestions: 'Song suggestions', help: 'Help', invite: 'Invite', images: 'Photo & logo'
  };
  // meaningful: counts as "using a feature" (Home on its own does not).
  var ACTIONS = {
    'app.opened': { label: 'Opened the app', meaningful: false },
    'setlist.opened': { label: 'Opened a setlist', meaningful: true },
    'setlist.saved': { label: 'Saved a setlist', meaningful: true },
    'gig.opened': { label: 'Opened a gig', meaningful: true },
    'gig.saved': { label: 'Saved a gig', meaningful: true },
    'gig.change_sent': { label: 'Sent a gig change', meaningful: true },
    'gig.change_acknowledged': { label: 'Said Got it to a change', meaningful: true },
    'rehearsal.proposals_opened': { label: 'Opened rehearsal proposals', meaningful: true },
    'rehearsal.responded': { label: 'Answered a rehearsal proposal', meaningful: true },
    'rehearsal.proposed': { label: 'Proposed a rehearsal', meaningful: true },
    'rehearsal.confirmed': { label: 'Confirmed a rehearsal', meaningful: true },
    'suggestion.opened': { label: 'Opened song suggestions', meaningful: true },
    'suggestion.sent': { label: 'Suggested a song', meaningful: true },
    'suggestion.accepted': { label: 'Accepted a song suggestion', meaningful: true },
    'song.opened': { label: 'Opened a song', meaningful: true },
    'song.added': { label: 'Added a song', meaningful: true },
    'flyer.started': { label: 'Opened Make flyer', meaningful: true },
    'flyer.previewed': { label: 'Saw the poster preview', meaningful: true },
    'flyer.saved': { label: 'Saved a flyer', meaningful: true },
    'flyer.viewed': { label: 'Opened View flyer', meaningful: true },
    'flyer.share_opened': { label: 'Opened Share', meaningful: true },
    'flyer.posted_to_chat': { label: 'Posted the flyer to band chat', meaningful: true },
    'flyer.sent_to_member': { label: 'Sent the flyer to one bandmate', meaningful: true },
    'chat.opened': { label: 'Opened chat', meaningful: true },
    'chat.message_sent': { label: 'Sent a chat message', meaningful: true },
    'invite.created': { label: 'Made an invitation link', meaningful: true },
    'help.opened': { label: 'Opened Help', meaningful: true }
  };
  // Opening these screens is itself an action worth a line in the timeline.
  var SCREEN_ACTIONS = {
    setlist: 'setlist.opened', gig_details: 'gig.opened', proposals: 'rehearsal.proposals_opened', rehearsal: 'rehearsal.proposals_opened',
    suggestions: 'suggestion.opened', song_details: 'song.opened', flyer_editor: 'flyer.started', flyer_view: 'flyer.viewed',
    flyer_share: 'flyer.share_opened', chat: 'chat.opened', help: 'help.opened'
  };
  // Workflows: steps in order. A try starts at step 1; later steps count in the same session.
  var WORKFLOWS = [
    { id: 'flyer', label: 'Make a flyer', steps: [['flyer.started', 'Opened Make flyer'], ['flyer.previewed', 'Saw the poster'], ['flyer.saved', 'Saved it'], ['flyer.share_opened', 'Opened Share']] },
    { id: 'flyer_share', label: 'Share the band’s flyer', steps: [['flyer.viewed', 'Opened View flyer'], ['flyer.share_opened', 'Opened Share']] },
    { id: 'rehearsal', label: 'Answer a rehearsal proposal', steps: [['rehearsal.proposals_opened', 'Opened proposals'], ['rehearsal.responded', 'Answered']] },
    { id: 'suggest', label: 'Suggest a song', steps: [['suggestion.opened', 'Opened suggestions'], ['suggestion.sent', 'Sent a suggestion']] },
    { id: 'accept', label: 'Accept a suggestion', steps: [['suggestion.opened', 'Opened suggestions'], ['suggestion.accepted', 'Accepted one']] },
    { id: 'setlist', label: 'Use a setlist', steps: [['setlist.opened', 'Opened a setlist'], ['setlist.saved', 'Saved changes']] }
  ];

  function validName(n) { return typeof n === 'string' && NAME_RE.test(n); }
  function isScreen(n) { return Object.prototype.hasOwnProperty.call(SCREENS, n); }
  // TUTORIAL-TRACK (Rich, Dec 12: "track who's watching and which they're watching"): one action per lesson play
  // and per lesson watched to the end, named from Help's fixed lesson list (tutorial.started.book_gig,
  // tutorial.finished.book_gig). Names only, like every other action: no position in the video, nothing typed.
  var TUT_RE = /^tutorial\.(started|finished)\.([a-z0-9_]{1,30})$/;
  function tutorialAction(kind, lessonId) {
    var n = 'tutorial.' + kind + '.' + String(lessonId || '').toLowerCase().replace(/-/g, '_');
    return TUT_RE.test(n) ? n : null;
  }
  function parseTutorial(n) { var m = TUT_RE.exec(n || ''); return m ? { kind: m[1], id: m[2] } : null; }
  /** The lesson's title from Help's list (js/oot-help.js), or its id when Help isn't loaded. */
  function lessonTitle(id) {
    try {
      var H = (typeof self !== 'undefined' && self.OOT_HELP) || null;
      if (H) { var all = [H.TUTORIALS.overview]; H.TUTORIALS.topics.forEach(function (t) { all = all.concat(t.lessons); });
        for (var i = 0; i < all.length; i++) if (all[i].id.replace(/-/g, '_') === id) return all[i].title; }
    } catch (e) {}
    return id.replace(/_/g, ' ');
  }
  /** Per lesson, from one tester's events: first and last start, plays, first time watched to the end. */
  function tutorialsOf(evs) {
    var by = {};
    sortEvents(evs || []).forEach(function (e) {
      if (e.k !== 'a') return; var t = parseTutorial(e.n); if (!t) return;
      var r = by[t.id] || (by[t.id] = { id: t.id, title: lessonTitle(t.id), plays: 0, firstStarted: 0, lastStarted: 0, finished: 0 });
      if (t.kind === 'started') { r.plays += 1; if (!r.firstStarted) r.firstStarted = e.ct; r.lastStarted = e.ct; }
      else if (!r.finished) r.finished = e.ct;
    });
    return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return (a.firstStarted || a.finished) - (b.firstStarted || b.finished); });
  }
  function isAction(n) { return Object.prototype.hasOwnProperty.call(ACTIONS, n) || !!parseTutorial(n); }
  function screenLabel(n) { return SCREENS[n] || n; }
  function actionLabel(n) {
    var t = parseTutorial(n); if (t) return (t.kind === 'started' ? 'Started lesson: ' : 'Watched to the end: ') + lessonTitle(t.id);
    return (ACTIONS[n] && ACTIONS[n].label) || n;
  }
  function randomId(n) { var s = '', a = 'abcdefghijklmnopqrstuvwxyz0123456789'; for (var i = 0; i < (n || 10); i++) s += a.charAt(Math.floor(Math.random() * a.length)); return s; }

  /**
   * The tester's phone: turns screens, touches and background/foreground into events.
   * opts: { now(), emit(event) , store (localStorage-like, optional), key (storage key), sid (optional) }
   * Events: { id, k: 's'|'a'|'t', n, sc?, ct, v?, a? } — k 's' = opened a screen, 'a' = action, 't' = time on a screen.
   */
  function createTracker(opts) {
    var now = opts.now || function () { return Date.now(); };
    var emit = opts.emit;
    var store = opts.store || null;
    var key = opts.key || 'oot-beta-seg';
    var activeWindow = opts.activeWindowMs || ACTIVE_WINDOW_MS;
    var sid = opts.sid || randomId(10);
    var seq = 0;
    var screen = null, prevScreen = null, visible = true, seg = null, lastTouch = -Infinity, tPrev = now(), lastAction = {};

    function nextId(tag) { seq += 1; var n = String(seq); while (n.length < 4) n = '0' + n; return sid + '-' + tag + n; }
    function accrue(t) {
      if (seg && visible && t > tPrev) {
        seg.v += t - tPrev;
        var activeEnd = lastTouch + activeWindow;
        if (activeEnd > tPrev) seg.a += Math.min(t, activeEnd) - tPrev;
      }
      tPrev = t;
    }
    // Each stretch is kept on the phone under its own id until the server confirms it (ack), so a reload
    // or a lost connection can resend it later; the server keeps the first copy only.
    function save(s) {
      if (!store || !s) return;
      try { store.setItem(key + ':' + s.id, JSON.stringify(s)); } catch (e) {}
    }
    function forget(id) { if (store) try { store.removeItem(key + ':' + id); } catch (e) {} }
    function closeSeg() {
      var t = now(); accrue(t);
      var s = seg; seg = null;
      if (!s) return;
      if (s.v < MIN_SEGMENT_MS) { forget(s.id); return; }
      save(s);
      emit({ id: s.id, k: 't', n: s.sc, ct: s.start, v: Math.round(s.v), a: Math.round(Math.min(s.a, s.v)) });
    }
    function openSeg() {
      if (!screen || !visible) return;
      seg = { id: nextId('t'), sc: screen, start: now(), v: 0, a: 0 }; tPrev = seg.start;
    }
    var api = {
      sid: sid,
      /** The screen on the phone changed (detector already ignores flicker). */
      screen: function (name) {
        if (!isScreen(name) || name === screen) return;
        closeSeg();
        // Back on the screen under a sheet that just closed (View flyer after Share): the path shows it, but it
        // isn't "opened" again.
        var returning = name === prevScreen;
        prevScreen = screen; screen = name;
        lastTouch = now(); // the tap that opened it
        if (visible) emit({ id: nextId('s'), k: 's', n: name, ct: now() });
        if (SCREEN_ACTIONS[name] && visible && !returning) api.action(SCREEN_ACTIONS[name]);
        openSeg();
      },
      /** A touch, key or scroll. */
      touch: function () { var t = now(); accrue(t); lastTouch = t; },
      /** The app went to the background / phone locked (false), or came back (true). */
      visible: function (on) {
        on = !!on; if (on === visible) return;
        if (!on) { closeSeg(); visible = false; return; }
        visible = true; tPrev = now(); lastTouch = now(); openSeg();
      },
      action: function (name) {
        if (!isAction(name)) return false;
        var t = now();
        if (lastAction[name] != null && t - lastAction[name] < REPEAT_TAP_MS) return false;
        lastAction[name] = t;
        emit({ id: nextId('a'), k: 'a', n: name, sc: screen || '', ct: t });
        return true;
      },
      /** Save the running stretch on this phone (call every few seconds) so a refresh can still send it. */
      checkpoint: function () { accrue(now()); if (seg && seg.v >= MIN_SEGMENT_MS) save(seg); },
      /** The server has this stretch (saved now, or already had it): stop keeping it on the phone. */
      ack: function (id) { if (!seg || seg.id !== id) forget(id); },
      /** End the running stretch now (sign-out, stop participating). */
      flush: function () { closeSeg(); },
      current: function () { return screen; },
      state: function () { accrue(now()); return seg ? { sc: seg.sc, v: seg.v, a: seg.a } : null; }
    };
    return api;
  }
  /**
   * Stretches left on this phone by a refresh, a closed tab or a lost connection (saved by checkpoint / close).
   * Returns the events to send again, each with its original id, so a copy the server already has is refused.
   * They stay on the phone until acknowledged (forgetSegment).
   */
  function pendingSegments(store, key) {
    key = (key || 'oot-beta-seg') + ':';
    var out = [];
    try {
      for (var i = 0; store && i < store.length; i++) {
        var k = store.key(i); if (!k || k.indexOf(key) !== 0) continue;
        var s = null; try { s = JSON.parse(store.getItem(k)); } catch (e) {}
        if (!s || !s.id || !isScreen(s.sc) || !(s.v >= MIN_SEGMENT_MS)) continue;
        out.push({ id: s.id, k: 't', n: s.sc, ct: s.start, v: Math.round(s.v), a: Math.round(Math.min(s.a, s.v)) });
      }
    } catch (e) {}
    return out;
  }
  function forgetSegment(store, key, id) { try { store.removeItem((key || 'oot-beta-seg') + ':' + id); } catch (e) {} }

  // ── Dashboard maths ──
  function rangeStart(range, nowMs, betaStart) {
    if (range === '7d') return nowMs - 7 * DAY;
    if (range === '30d') return nowMs - 30 * DAY;
    return betaStart || 0;
  }
  // Same millisecond: the order they happened on the phone (the number at the end of the id).
  function seqOf(id) { var m = /-[sat](\d+)$/.exec(String(id || '')); return m ? Number(m[1]) : 0; }
  function sortEvents(evs) { return (evs || []).slice().sort(function (a, b) { return (a.ct - b.ct) || (seqOf(a.id) - seqOf(b.id)) || String(a.id).localeCompare(String(b.id)); }); }
  /** Splits a tester's events into sessions (a gap of 30 minutes starts a new one). */
  function sessions(evs) {
    var out = [], cur = null, lastT = -Infinity;
    sortEvents(evs).forEach(function (e) {
      var end = e.k === 't' ? e.ct + (e.v || 0) : e.ct;
      if (!cur || e.ct - lastT > SESSION_GAP_MS) { cur = { start: e.ct, end: end, events: [] }; out.push(cur); }
      cur.events.push(e); cur.end = Math.max(cur.end, end); lastT = Math.max(lastT, end);
    });
    return out;
  }
  function meaningful(e) {
    if (e.k === 'a') return !!((ACTIONS[e.n] && ACTIONS[e.n].meaningful) || parseTutorial(e.n));
    if (e.k === 's') return e.n !== 'home';
    return false;
  }
  /** The last thing they DID (an action), or, if they never acted, the last feature screen they opened. */
  function lastMeaningful(evs) {
    var s = sortEvents(evs).filter(meaningful);
    var acts = s.filter(function (e) { return e.k === 'a'; });
    var e = acts.length ? acts[acts.length - 1] : s[s.length - 1];
    if (!e) return null;
    // A screen that is itself an action ("Opened song suggestions") reads as the action.
    var label = e.k === 'a' ? actionLabel(e.n) : (SCREEN_ACTIONS[e.n] ? actionLabel(SCREEN_ACTIONS[e.n]) : 'Opened ' + screenLabel(e.n));
    return { name: e.n, kind: e.k, label: label, at: e.ct };
  }
  /** "Calendar → Gig details → View flyer → Share opened" for one session; repeats in a row collapse. */
  function path(session) {
    var steps = [];
    session.events.forEach(function (e) {
      var label = null;
      if (e.k === 's') label = screenLabel(e.n);
      else if (e.k === 'a' && !(SCREEN_ACTIONS_REV[e.n])) label = actionLabel(e.n);
      if (label && steps[steps.length - 1] !== label) steps.push(label);
    });
    return steps;
  }
  var SCREEN_ACTIONS_REV = {}; Object.keys(SCREEN_ACTIONS).forEach(function (k) { SCREEN_ACTIONS_REV[SCREEN_ACTIONS[k]] = k; });

  function timeTotals(evs) {
    var by = {}, v = 0, a = 0;
    evs.forEach(function (e) {
      if (e.k !== 't') return;
      v += e.v || 0; a += e.a || 0;
      var r = by[e.n] || (by[e.n] = { visible: 0, active: 0 }); r.visible += e.v || 0; r.active += e.a || 0;
    });
    return { visible: v, active: a, byScreen: by };
  }
  /** Workflow progress for one tester: each try, and the furthest step. */
  function workflowTries(evs, wf) {
    var tries = [];
    sessions(evs).forEach(function (s) {
      var cur = null;
      s.events.forEach(function (e) {
        if (e.k !== 'a') return;
        if (e.n === wf.steps[0][0]) { cur = { reached: 1, at: e.ct }; tries.push(cur); return; }
        if (!cur) return;
        var i = -1; for (var j = 0; j < wf.steps.length; j++) if (wf.steps[j][0] === e.n) i = j;
        if (i === cur.reached) cur.reached = i + 1; // in order; a step out of order doesn't skip ahead
      });
    });
    return tries;
  }

  /**
   * The private-beta gate for one musician and one band (the same test as betaClear in firestore.rules).
   * band: the betaBands document (null when the band isn't in the beta); p: the musician's betaParticipants document.
   * 'open' (not a beta band) | 'ok' (accepted the current terms) | 'ask' | 'renew' (accepted older terms) |
   * 'left' (left or declined after joining) | 'revoked' (Rich ended their access) | 'removed' (Rich removed the band).
   */
  function gateState(band, p) {
    if (!band) return 'open';
    if (band.removed === true) return 'removed';
    if (p && p.revoked === true) return 'revoked';
    if (p && p.state === 'in' && (Number(p.notice) || 0) >= NOTICE_VERSION) return 'ok';
    if (p && p.state === 'in') return 'renew';
    if (p && p.everIn) return 'left';
    return 'ask';
  }
  /** The fields a tester's own answer is saved with (merged, so Rich's revocation is never overwritten). */
  function answerDoc(state, prev, serverTime) {
    return { state: state === 'in' ? 'in' : 'out', notice: NOTICE_VERSION, at: serverTime, everIn: state === 'in' || !!(prev && prev.everIn) };
  }
  /** Where a person stands in the beta, for the dashboard. */
  function coverageOf(part) {
    if (part && part.revoked === true) return 'revoked';
    if (!part || !part.state) return 'no-answer';
    if (part.state === 'in') return (Number(part.notice) || 0) >= NOTICE_VERSION ? 'in' : 'renew';
    return part.everIn ? 'stopped' : 'declined';
  }

  /**
   * Status of one roster person. coverage: 'in' (taking part) | 'no-answer' | 'declined' | 'stopped' | 'renew' | 'revoked' | 'no-account'.
   * Only testers taking part get an activity status; everyone else is "outside the study", never "inactive".
   */
  function statusOf(p, nowMs) {
    if (p.coverage !== 'in') return { key: 'outside', label: ({ 'removed-band': 'Band removed from the beta', 'no-answer': 'Hasn’t joined the beta yet', declined: 'Declined the beta', stopped: 'Left the beta', renew: 'Hasn’t accepted the new beta terms', revoked: 'Access revoked', 'no-account': 'No account yet' })[p.coverage] || 'Outside the study' };
    var last = p.lastMeaningful;
    if (!last) return { key: 'no-feature', label: 'Joined, hasn’t used a feature' };
    var quiet = nowMs - (p.lastUseAt || last.at); // any feature use counts as not quiet
    if (quiet < 7 * DAY) return { key: 'active', label: 'Active this week' };
    if (quiet >= 30 * DAY) return { key: 'quiet30', label: 'Quiet 30+ days', days: Math.floor(quiet / DAY) };
    if (quiet >= 14 * DAY) return { key: 'quiet14', label: 'Quiet 14+ days', days: Math.floor(quiet / DAY) };
    return { key: 'quiet7', label: 'Quiet 7+ days', days: Math.floor(quiet / DAY) };
  }
  var FILTERS = [
    ['all', 'Everyone'], ['invited', 'Invited, never joined'], ['no-feature', 'Joined, hasn’t used a feature'], ['active', 'Active this week'],
    ['quiet7', 'Quiet 7+ days'], ['quiet14', 'Quiet 14+ days'], ['quiet30', 'Quiet 30+ days'], ['outside', 'Outside the study']
  ];
  function matchesFilter(row, f) {
    if (!f || f === 'all') return true;
    if (f === 'invited') return row.kind === 'invite';
    if (row.kind !== 'person') return false;
    var k = row.status.key;
    if (f === 'quiet7') return k === 'quiet7' || k === 'quiet14' || k === 'quiet30';
    if (f === 'quiet14') return k === 'quiet14' || k === 'quiet30';
    return k === f;
  }

  /**
   * bands: [{ id, name, addedAt, memberships:[{uid, memberId, displayName, role, status, joinedAt, inviteToken}],
   *           roster:[{id, name, uid?, sample?}], invites:[{token, forName?, createdAt, expiresAt, status}],
   *           participants:{uid:{state, at}}, events:{uid:[event]} }]
   * Returns { betaStart, start, bands:[...], people:[...], features:[...] } for the range ('7d'|'30d'|'all').
   */
  function build(bands, range, nowMs) {
    // The whole beta: from the first band added or the first activity recorded, whichever is earlier
    // (a phone with a wrong clock can't hide anything from "Full beta").
    var firsts = bands.map(function (b) { return b.addedAt || nowMs; });
    bands.forEach(function (b) { Object.keys(b.events || {}).forEach(function (u) { (b.events[u] || []).forEach(function (e) { if (e.ct) firsts.push(e.ct); }); }); });
    var betaStart = Math.min.apply(null, firsts.concat([nowMs]));
    var start = rangeStart(range, nowMs, betaStart);
    var people = [], bandRows = [];
    bands.forEach(function (b) {
      var rows = [];
      var active = (b.memberships || []).filter(function (m) { return m.status !== 'removed'; });
      active.forEach(function (m) {
        var part = (b.participants || {})[m.uid] || null;
        var coverage = b.removed ? 'removed-band' : coverageOf(part);
        var all = sortEvents(((b.events || {})[m.uid] || []).filter(function (e) { return e.b == null || e.b === b.id; }));
        var inRange = all.filter(function (e) { return e.ct >= start && e.ct <= nowMs; });
        var ss = sessions(inRange);
        var days = {}; inRange.forEach(function (e) { days[new Date(e.ct).toISOString().slice(0, 10)] = 1; });
        var t = timeTotals(inRange);
        var p = {
          kind: 'person', bandId: b.id, bandName: b.name, uid: m.uid, name: m.displayName || 'Musician', role: m.role || 'member', joinedAt: m.joinedAt || 0,
          coverage: coverage, hasEvents: all.length > 0,
          lastMeaningful: lastMeaningful(all),
          lastUseAt: (function () { var m = all.filter(meaningful); return m.length ? m[m.length - 1].ct : 0; })(),
          firstSeen: all.length ? all[0].ct : null, sessions: ss.length, days: Object.keys(days).length,
          visible: t.visible, active: t.active, byScreen: t.byScreen,
          screens: inRange.filter(function (e) { return e.k === 's'; }).length,
          actions: inRange.filter(function (e) { return e.k === 'a'; }).length,
          tutorials: tutorialsOf(all),
          _all: all, _inRange: inRange
        };
        p.status = statusOf(p, nowMs);
        // Came back after first trying: sessions on 2+ different days.
        var allDays = {}; all.forEach(function (e) { allDays[new Date(e.ct).toISOString().slice(0, 10)] = 1; });
        p.daysEver = Object.keys(allDays).length;
        p.cameBack = p.daysEver >= 2;
        rows.push(p);
      });
      // Roster musicians with no account (e.g. from the original app) are outside the study, never "inactive".
      var uids = {}; active.forEach(function (m) { uids[m.uid] = 1; uids[m.memberId] = 1; });
      (b.roster || []).forEach(function (r) {
        if (r.sample || uids[r.id] || (r.uid && uids[r.uid])) return;
        var p = { kind: 'person', bandId: b.id, bandName: b.name, uid: null, name: r.name || 'Musician', role: 'roster', coverage: 'no-account', lastMeaningful: null, sessions: 0, days: 0, visible: 0, active: 0, byScreen: {}, screens: 0, actions: 0, _all: [], _inRange: [] };
        p.status = statusOf(p, nowMs); rows.push(p);
      });
      // Invitations nobody has used. Only one issued to a named person is shown under that name.
      var used = {}; (b.memberships || []).forEach(function (m) { if (m.inviteToken) used[m.inviteToken] = 1; });
      var open = [], named = [];
      (b.invites || []).forEach(function (i) {
        if (used[i.token] || i.status === 'revoked') return;
        var expired = i.expiresAt && i.expiresAt < nowMs;
        if (i.forName) named.push({ kind: 'invite', bandId: b.id, bandName: b.name, name: i.forName, sentAt: i.createdAt || 0, expired: !!expired, status: { key: 'invited', label: expired ? 'Invited, never joined (link expired)' : 'Invited, never joined' } });
        else open.push({ sentAt: i.createdAt || 0, expired: !!expired });
      });
      rows = rows.concat(named);
      people = people.concat(rows);
      var ppl = rows.filter(function (r) { return r.kind === 'person'; });
      var inStudy = ppl.filter(function (r) { return r.coverage === 'in'; });
      var count = function (k) { return ppl.filter(function (r) { return r.status.key === k; }).length; };
      bandRows.push({
        id: b.id, name: b.name, addedAt: b.addedAt || 0, members: ppl.filter(function (r) { return r.role !== 'roster'; }).length, rosterOnly: ppl.filter(function (r) { return r.role === 'roster'; }).length,
        inStudy: inStudy.length, outside: count('outside'), active: count('active'), noFeature: count('no-feature'),
        quiet: ppl.filter(function (r) { return /^quiet/.test(r.status.key); }).length,
        invitedNamed: named.length, openLinks: open.filter(function (o) { return !o.expired; }).length,
        usedInRange: inStudy.filter(function (r) { return r._inRange.some(meaningful); }).length,
        sessions: inStudy.reduce(function (s, r) { return s + r.sessions; }, 0),
        visible: inStudy.reduce(function (s, r) { return s + r.visible; }, 0), active2: inStudy.reduce(function (s, r) { return s + r.active; }, 0)
      });
    });
    var testers = people.filter(function (p) { return p.kind === 'person' && p.coverage === 'in'; });
    var features = WORKFLOWS.map(function (wf) {
      var reachedPeople = wf.steps.map(function () { return 0; }), reachedTries = wf.steps.map(function () { return 0; });
      var leftAt = wf.steps.map(function () { return 0; });
      testers.forEach(function (p) {
        var tries = workflowTries(p._inRange, wf); if (!tries.length) return;
        var best = 0; tries.forEach(function (tr) { best = Math.max(best, tr.reached); for (var i = 0; i < tr.reached; i++) reachedTries[i] += 1; });
        for (var i = 0; i < best; i++) reachedPeople[i] += 1;
        if (best < wf.steps.length) leftAt[best - 1] += 1;
      });
      return {
        id: wf.id, label: wf.label,
        steps: wf.steps.map(function (s, i) { return { name: s[0], label: s[1], people: reachedPeople[i], tries: reachedTries[i], leftHere: i < wf.steps.length - 1 ? leftAt[i] : 0 }; }),
        started: reachedPeople[0], finished: reachedPeople[wf.steps.length - 1], left: reachedPeople[0] - reachedPeople[wf.steps.length - 1]
      };
    });
    // Screens: distinct people beside visits, so one keen tester doesn't make a screen look popular.
    var screenRows = Object.keys(SCREENS).map(function (n) {
      var who = 0, visits = 0, vis = 0, act = 0;
      testers.forEach(function (p) {
        var v = p._inRange.filter(function (e) { return e.k === 's' && e.n === n; }).length;
        if (v) { who += 1; visits += v; }
        var t = p.byScreen[n]; if (t) { vis += t.visible; act += t.active; }
      });
      return { name: n, label: SCREENS[n], people: who, visits: visits, visible: vis, active: act };
    }).filter(function (r) { return r.people || r.visible; }).sort(function (a, b) { return b.people - a.people || b.visits - a.visits; });
    // Tutorials (this period): per lesson, the people who started it and who watched it to the end, by name.
    var tut = {};
    testers.forEach(function (p) {
      tutorialsOf(p._inRange).forEach(function (r) {
        var row = tut[r.id] || (tut[r.id] = { id: r.id, title: r.title, started: [], finished: [], plays: 0 });
        if (r.plays) row.started.push(p.name);
        if (r.finished) row.finished.push(p.name);
        row.plays += r.plays;
      });
    });
    var tutorialRows = Object.keys(tut).map(function (k) { return tut[k]; }).sort(function (a, b) { return b.started.length - a.started.length || b.finished.length - a.finished.length || String(a.title).localeCompare(b.title); });
    return { betaStart: betaStart, start: start, range: range, bands: bandRows, people: people, features: features, screens: screenRows, tutorials: tutorialRows, testers: testers.length };
  }
  /** One tester's recent sessions, newest first: [{ start, end, steps:[...], visible, active }]. */
  function timeline(evs, limit) {
    return sessions(evs).reverse().slice(0, limit || 10).map(function (s) {
      var t = timeTotals(s.events);
      return { start: s.start, end: s.end, steps: path(s), visible: t.visible, active: t.active };
    });
  }
  function fmtDuration(ms) {
    ms = Math.max(0, Math.round(ms || 0)); var m = Math.round(ms / 60000);
    if (ms < 60000) return Math.round(ms / 1000) + ' s';
    if (m < 60) return m + ' min';
    return Math.floor(m / 60) + ' h ' + (m % 60 ? (m % 60) + ' min' : '');
  }

  return {
    NOTICE_VERSION: NOTICE_VERSION, gateState: gateState, answerDoc: answerDoc, coverageOf: coverageOf, ACTIVE_WINDOW_MS: ACTIVE_WINDOW_MS, MIN_SEGMENT_MS: MIN_SEGMENT_MS, REPEAT_TAP_MS: REPEAT_TAP_MS, SESSION_GAP_MS: SESSION_GAP_MS,
    SCREENS: SCREENS, ACTIONS: ACTIONS, SCREEN_ACTIONS: SCREEN_ACTIONS, WORKFLOWS: WORKFLOWS, FILTERS: FILTERS,
    validName: validName, isScreen: isScreen, isAction: isAction, screenLabel: screenLabel, actionLabel: actionLabel,
    tutorialAction: tutorialAction, parseTutorial: parseTutorial, tutorialsOf: tutorialsOf,
    createTracker: createTracker, pendingSegments: pendingSegments, forgetSegment: forgetSegment,
    sessions: sessions, path: path, lastMeaningful: lastMeaningful, statusOf: statusOf, matchesFilter: matchesFilter,
    workflowTries: workflowTries, build: build, timeline: timeline, fmtDuration: fmtDuration, rangeStart: rangeStart
  };
});
