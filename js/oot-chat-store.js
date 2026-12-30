/**
 * OOT_CHAT_STORE — chat and in-app sharing for a private band.
 *
 * Legacy (no config, r968): the app keeps r968's shared `messages` / `reactions` /
 * `members` code; this store is not used for data.
 *
 * Band (private workspace), all through the band session:
 *   roster     bands/{b}/members/{memberId}                 (active members only)
 *   band chat  bands/{b}/messages, bands/{b}/reactions
 *   DMs        bands/{b}/dms/{pairId}/messages|reactions     (pairId = sorted member ids)
 *
 * The sender is always the session's member id (rules enforce it). DM recipients must
 * be active roster members. The store never references the shared chat collections,
 * and it listens only to DM threads that include the signed-in member.
 * Messages keep r968's shape: Object.assign({id: docId}, data) with who/to/txt/ts/...
 *
 * Opening the app (CHECKLIST CHAT-OPEN-BANNER): the store is 'ready' only once the roster, band chat and every DM
 * thread known then have delivered their first snapshot (or DM_WAIT_MS has passed, so one slow thread can't hold
 * chat back). Every message that came in a thread's first snapshot — including threads that open later (a new
 * bandmate, a slow thread) — is history: isFirstLoad(id) says so, and the app never pops a banner for it.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.OOT_CHAT_STORE = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function chatError(code, message, cause) {
    var e = new Error(message || code);
    e.code = code;
    if (cause) e.cause = cause;
    return e;
  }

  function resolveMode(config) {
    if (config == null) return { mode: 'legacy' };
    var c = config.chat != null ? config.chat : (config.setlists != null ? config.setlists : config);
    if (!c || typeof c !== 'object') throw chatError('invalid-config', 'Chat config is invalid');
    if (c.mode === 'legacy') return { mode: 'legacy' };
    if (c.mode !== 'band') throw chatError('invalid-config', 'Unknown chat mode: ' + c.mode);
    if (typeof c.bandId !== 'string' || !c.bandId) throw chatError('invalid-config', 'Private band mode needs a bandId');
    return { mode: 'band', bandId: c.bandId };
  }

  /** Roster doc → the app's member shape {id, name, inst, av, color}. */
  function memberFromRoster(docId, d) {
    d = d || {};
    var name = String(d.name || d.displayName || docId);
    // SAFE-TEXT: a colour must be a colour and initials are a few letters, whatever a profile holds (they are placed in
    // style attributes and badges on every bandmate's phone).
    var av = String(d.av || name.split(/\s+/).filter(Boolean).slice(0, 2).map(function (p) { return p.charAt(0).toUpperCase(); }).join('')).replace(/[<>"'&`]/g, '').slice(0, 4);
    // `order` is the band's roster order (pay splits give leftover cents in this order).
    // `role` mirrors the membership (owner/admin/member/guest); profiles without one are members.
    return { id: String(docId), name: name, inst: d.inst || '', av: av, color: (typeof d.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(d.color)) ? d.color : '#4a9eff', ph: '', em: '', addr: '', order: typeof d.order === 'number' ? d.order : 1e9, role: d.role || 'member', roleSet: !!d.role, portraitAssetId: typeof d.portraitAssetId === 'string' ? d.portraitAssetId : '',
      uid: typeof d.uid === 'string' ? d.uid : '', sample: d.sample === true, status: d.status || 'active',
      r968Id: typeof d.r968Id === 'number' ? d.r968Id : null,   // moved from r968 (its member number)
      mergedR968: typeof d.mergedR968 === 'number' ? d.mergedR968 : null };   // the leader confirmed this account is that r968 musician
  }

  function tsSeconds(m) {
    var ts = m && m.ts;
    if (!ts) return Number.MAX_SAFE_INTEGER; // pending server timestamp: newest
    if (typeof ts.seconds === 'number') return ts.seconds + (ts.nanoseconds || 0) / 1e9;
    if (typeof ts.toMillis === 'function') return ts.toMillis() / 1000;
    return 0;
  }

  /** CHAT-TIME-ZERO (content audit, Dec 24): phones stamp messages "06:21 PM" (toLocaleTimeString with a 2-digit
   *  hour); the app shows "6:21 PM" everywhere else, so a stored stamp reads without the leading zero. */
  function cleanTime(t) { return typeof t === 'string' ? t.replace(/^0(\d:\d\d)/, '$1') : t; }

  /** CHAT-SENDER-CLOCK (Dec 30): a message carries the time its sender's phone wrote, in the sender's time zone, but the
   *  thread is ordered by the server's time. With a slow phone clock, or a bandmate on the road, the newest message read
   *  an hour older than the one above it. So the time and day shown are the server's, on the reader's own clock.
   *  The sender's words stay while the message is still on its way (no server time yet), and when this phone's own clock
   *  is a day or more behind the server (then it's this phone that is wrong). `now`: for tests. */
  function readerClock(row, now) {
    if (!row) return row;
    if (row.time) row.time = cleanTime(row.time);
    var ts = row.ts, s = ts && (typeof ts.seconds === 'number' || typeof ts.toMillis === 'function') ? tsSeconds(row) : 0;
    if (!row.time || !s || s * 1000 - (now || Date.now()) >= 864e5) return row;
    try {
      var d = new Date(s * 1000);
      row.time = cleanTime(d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      if (row.day) row.day = d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
    } catch (e) {}
    return row;
  }

  // Message fields a client may send (rules use the same list).
  var MESSAGE_FIELDS = ['who', 'to', 'txt', 'ts', 'time', 'day', 'notificationId', 'shareType', 'exportFilename', 'image', 'imageKind', 'seenBy'];

  var DM_WAIT_MS = 6000;

  function createBandStore(bandId, getSession, access, FieldValue, dmWaitMs) {
    var session = null;
    var disposed = false;
    var listeners = [];
    var roster = [];             // active members, app shape
    var former = [];             // removed members: their names stay on past messages, votes and setlists
    var rosterLoaded = false;
    var bandMsgs = null;         // array or null until loaded
    var bandRx = {};
    var dm = {};                 // pairId -> { msgs: [], rx: {}, unsubs: [], loaded }
    var firstLoad = {};          // message id -> true: it arrived in its thread's first snapshot (history, not news)
    var dmWaitOver = false, dmWaitTimer = null;
    var pathById = {};           // message id -> { msg: path, rx: path }
    var unsubs = [];
    var state = 'loading';
    var lastError = null;

    function notify() {
      if (disposed) return;
      listeners.slice().forEach(function (fn) { try { fn(); } catch (e) {} });
    }
    function fail(err) {
      if (disposed) return;
      state = 'error';
      lastError = err;
      notify();
    }
    function dmLoaded() {
      return dmWaitOver || Object.keys(dm).every(function (pid) { return dm[pid].loaded; });
    }
    function maybeReady() {
      if (rosterLoaded && bandMsgs !== null && (state === 'ready' || dmLoaded())) { state = 'ready'; lastError = null; }
      notify();
    }
    function markFirst(rows) { rows.forEach(function (r) { firstLoad[r.id] = true; }); }
    function rowsFrom(qs, msgPath, rxPath) {
      var rows = [];
      qs.forEach(function (doc) {
        var d = doc.data() || {};
        var row = { id: doc.id };
        for (var k in d) { if (Object.prototype.hasOwnProperty.call(d, k)) row[k] = d[k]; }
        rows.push(readerClock(row));
        pathById[doc.id] = { msg: msgPath + '/' + doc.id, rx: rxPath + '/' + doc.id };
      });
      return rows;
    }
    function syncDmThreads() {
      var me = session.memberId;
      var want = {};
      roster.forEach(function (m) { if (m.id !== me) want[access.dmPairId(me, m.id)] = true; });
      // DM-AFTER-REMOVAL (Rich, request 170): a removed bandmate's thread stays readable for the member who had it
      // (the rules let a current member read their own pairs); nothing new can be sent to them.
      former.forEach(function (m) { if (m.id !== me) want[access.dmPairId(me, m.id)] = true; });
      Object.keys(dm).forEach(function (pid) {
        if (want[pid]) return;
        dm[pid].unsubs.forEach(function (u) { try { u(); } catch (e) {} });
        delete dm[pid];
      });
      Object.keys(want).forEach(function (pid) {
        if (dm[pid]) return;
        var entry = { msgs: [], rx: {}, unsubs: [], loaded: false };
        dm[pid] = entry;
        var mPath = access.paths.dmMessages(bandId, pid);
        var rPath = access.paths.dmReactions(bandId, pid);
        entry.unsubs.push(session.db.collection(mPath).orderBy('ts').limitToLast(100).onSnapshot(function (qs) {
          if (disposed || dm[pid] !== entry) return;
          entry.msgs = rowsFrom(qs, mPath, rPath);
          if (!entry.loaded) { entry.loaded = true; markFirst(entry.msgs); }
          maybeReady();
        }, function (err) { entry.loaded = true; fail(chatError('read-failed', 'Could not load direct messages', err)); }));
        entry.unsubs.push(session.db.collection(rPath).onSnapshot(function (qs) {
          if (disposed || dm[pid] !== entry) return;
          var map = {};
          qs.forEach(function (doc) { map[doc.id] = doc.data() || {}; });
          entry.rx = map;
          notify();
        }, function () {}));
      });
    }

    var ready = Promise.resolve().then(function () {
      if (typeof getSession !== 'function') throw chatError('no-session', 'Band session is not available');
      return getSession();
    }).then(function (s) {
      if (disposed) return null;
      if (!s || !s.db || s.bandId !== bandId) throw chatError('no-session', 'Band session is not available');
      session = s;
      var mPath = access.paths.bandMessages(bandId);
      var rPath = access.paths.bandReactions(bandId);
      unsubs.push(s.db.collection(access.paths.roster(bandId)).onSnapshot(function (qs) {
        if (disposed) return;
        var next = [], gone = [];
        qs.forEach(function (doc) {
          var d = doc.data() || {};
          if (d.status && d.status !== 'active') { gone.push(memberFromRoster(doc.id, d)); return; }
          next.push(memberFromRoster(doc.id, d));
        });
        former = gone;
        next.sort(function (a, b) { return (a.order - b.order) || String(a.name || "").localeCompare(String(b.name || "")) || (a.id < b.id ? -1 : 1); });
        roster = next;
        if (!rosterLoaded) dmWaitTimer = setTimeout(function () { dmWaitOver = true; if (!disposed) maybeReady(); }, dmWaitMs);
        if (dmWaitTimer && dmWaitTimer.unref) dmWaitTimer.unref();
        rosterLoaded = true;
        syncDmThreads();
        maybeReady();
      }, function (err) { fail(chatError('read-failed', 'Could not load the band roster', err)); }));
      unsubs.push(s.db.collection(mPath).orderBy('ts').limitToLast(100).onSnapshot(function (qs) {
        if (disposed) return;
        var first = bandMsgs === null;
        bandMsgs = rowsFrom(qs, mPath, rPath);
        if (first) markFirst(bandMsgs);
        maybeReady();
      }, function (err) { fail(chatError('read-failed', 'Could not load band chat', err)); }));
      unsubs.push(s.db.collection(rPath).onSnapshot(function (qs) {
        if (disposed) return;
        var map = {};
        qs.forEach(function (doc) { map[doc.id] = doc.data() || {}; });
        bandRx = map;
        notify();
      }, function () {}));
      return s;
    });
    ready.catch(function (err) { fail(err); });

    function requireSession() {
      if (!session || disposed) throw chatError('no-session', 'Band chat is not ready yet');
      return session;
    }

    return {
      mode: 'band',
      bandId: bandId,
      ready: ready,
      status: function () { return state; },
      error: function () { return lastError; },
      me: function () { return session ? session.memberId : null; },
      displayName: function () {
        if (!session) return '';
        var mine = roster.filter(function (m) { return m.id === session.memberId; })[0];
        return mine ? mine.name : (session.displayName || session.memberId);
      },
      roster: function () { return roster.slice(); },
      /** True for a message that came with its thread's first load (old history): never a banner. */
      isFirstLoad: function (id) { return firstLoad[String(id)] === true; },
      formerRoster: function () { return former.slice(); },
      messages: function () {
        var all = (bandMsgs || []).slice();
        Object.keys(dm).forEach(function (pid) { all = all.concat(dm[pid].msgs); });
        return all.sort(function (a, b) { return tsSeconds(a) - tsSeconds(b); });
      },
      reactions: function () {
        var out = {};
        Object.keys(bandRx).forEach(function (k) { out[k] = bandRx[k]; });
        Object.keys(dm).forEach(function (pid) { Object.keys(dm[pid].rx).forEach(function (k) { out[k] = dm[pid].rx[k]; }); });
        return out;
      },
      listen: function (fn) {
        listeners.push(fn);
        return function () { listeners = listeners.filter(function (x) { return x !== fn; }); };
      },
      /**
       * Send a message. `msg.to` is 'band' or a member id. The sender is always this
       * member. Resolves with the new message id; rejects if the recipient is not an
       * active bandmate or the write is refused.
       */
      send: function (msg) {
        return ready.then(function () {
          var s = requireSession();
          var data = {};
          MESSAGE_FIELDS.forEach(function (k) { if (msg && msg[k] !== undefined && k !== 'ts' && k !== 'seenBy') data[k] = msg[k]; });
          data.who = s.memberId;
          data.ts = FieldValue.serverTimestamp();
          var to = (msg && msg.to != null) ? String(msg.to) : 'band';
          if (to === 'band') {
            data.to = 'band';
            return s.db.collection(access.paths.bandMessages(bandId)).add(data);
          }
          if (to === s.memberId) throw chatError('invalid-recipient', 'You can\'t send a message to yourself');
          if (!roster.some(function (m) { return m.id === to; })) throw chatError('invalid-recipient', 'That person is not in this band');
          data.to = to;
          return s.db.collection(access.paths.dmMessages(bandId, access.dmPairId(s.memberId, to))).add(data);
        }).then(function (ref) { return ref.id; });
      },
      /** Document reference for a loaded message (null if unknown). */
      messageRef: function (id) {
        var p = pathById[String(id)];
        return (p && session) ? session.db.doc(p.msg) : null;
      },
      reactionRef: function (id) {
        var p = pathById[String(id)];
        return (p && session) ? session.db.doc(p.rx) : null;
      },
      dispose: function () {
        disposed = true;
        listeners = [];
        if (dmWaitTimer) clearTimeout(dmWaitTimer);
        unsubs.forEach(function (u) { try { u(); } catch (e) {} });
        unsubs = [];
        Object.keys(dm).forEach(function (pid) { dm[pid].unsubs.forEach(function (u) { try { u(); } catch (e) {} }); });
        dm = {};
        roster = []; former = []; bandMsgs = null; bandRx = {}; pathById = {};
      }
    };
  }

  function createLegacyStore() {
    return { mode: 'legacy', bandId: null, status: function () { return 'ready'; }, listen: function () { return function () {}; }, dispose: function () {} };
  }
  function createFailedStore(err) {
    return {
      mode: 'invalid', bandId: null, ready: Promise.reject(err).catch(function () {}),
      status: function () { return 'error'; }, error: function () { return err; }, me: function () { return null; },
      displayName: function () { return ''; }, roster: function () { return []; }, messages: function () { return []; },
      reactions: function () { return {}; }, listen: function () { return function () {}; },
      send: function () { return Promise.reject(err); }, messageRef: function () { return null; }, reactionRef: function () { return null; },
      dispose: function () {}
    };
  }

  /** create({ config, getSession, bandAccess, FieldValue }) -> store */
  function create(opts) {
    opts = opts || {};
    var resolved;
    try { resolved = resolveMode(opts.config); } catch (err) { return createFailedStore(err); }
    if (resolved.mode === 'legacy') return createLegacyStore();
    if (!opts.bandAccess || !opts.FieldValue) return createFailedStore(chatError('no-band-access', 'Band access is not available'));
    return createBandStore(resolved.bandId, opts.getSession, opts.bandAccess, opts.FieldValue, typeof opts.dmWaitMs === 'number' ? opts.dmWaitMs : DM_WAIT_MS);
  }

  return {
    resolveMode: resolveMode,
    create: create,
    memberFromRoster: memberFromRoster,
    cleanTime: cleanTime,
    readerClock: readerClock,
    DM_WAIT_MS: DM_WAIT_MS,
    MESSAGE_FIELDS: MESSAGE_FIELDS.slice()
  };
});
