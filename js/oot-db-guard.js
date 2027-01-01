/**
 * OOT_DB_GUARD (DB-CRASH, Dec 31): when the database library dies, the app notices, reconnects and finishes the save.
 *
 * Firestore's library can hit an "INTERNAL ASSERTION FAILED: Unexpected state" and stop for good: nothing more is saved
 * or received on that page, and it says so only in the console. Only a fresh page brings it back.
 *
 *  1. Avoid (hold): the cause we can reproduce. A read the server is about to refuse is stopped and started again
 *     before the refusal arrives; the library then counts one answer too many and dies. So a listener stopped before
 *     its first answer goes quiet at once, but is let go of only when that answer is in.
 *  2. Notice: the failed call, or the page's own error event, confirmed by asking it for something harmless. The app open
 *     twice on one phone also ends this way: the copy left in the background loses the phone's saved data to the other one.
 *  3. Recover: the page loads again by itself, on the same tab. Never over someone typing, an open window or Stage
 *     mode: then a small notice offers Reconnect, and it waits.
 *  4. Finish the save: saves with no answer yet are kept across the reload, compared with what the band really has, and
 *     done again only where they're missing, to the same place, so nothing is doubled. Words typed but not saved are
 *     shown again to copy. If a save can't be checked, it says so.
 *
 * Loaded straight after the Firebase scripts, before anything uses the database. The kept record is in this tab's
 * sessionStorage, only from the crash until the reconnect, and is used only by the same account.
 */
(function (root) {
  'use strict';
  var KEY = 'oot_db_resume', TIMES = 'oot_db_reloads';
  var CRASH = /INTERNAL ASSERTION FAILED|INTERNAL UNHANDLED ERROR/;
  // Another open copy of the app has the phone's saved data now. This page's library refuses every save and read, then stops.
  var TAKEN = /Failed to obtain exclusive access/;
  var HOLD_MS = 20000, FRESH_MS = 10 * 60000, LOOP_MS = 5 * 60000, LOOP_MAX = 3;

  // ── Pure: a save as plain data, and whether it is already there ──
  function plain(v) { return !!v && typeof v === 'object' && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null); }
  /** A value as JSON-safe data: { v } plain, { a } list, { m } map, { s, args } a server instruction, { t } a time. Throws if it can't be kept. */
  function pack(v, sentinel) {
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return { v: v };
    if (typeof v === 'number') { if (!isFinite(v)) throw new Error('number'); return { v: v }; }
    var s = v && typeof v === 'object' && sentinel ? sentinel(v) : null;
    if (s) return { s: s.name, args: s.args.map(function (x) { return pack(x); }) };
    if (Array.isArray(v)) return { a: v.map(function (x) { return pack(x, sentinel); }) };
    if (v instanceof Date) return { t: [Math.floor(v.getTime() / 1000), (v.getTime() - Math.floor(v.getTime() / 1000) * 1000) * 1e6] };
    if (v && typeof v.toMillis === 'function' && typeof v.seconds === 'number') return { t: [v.seconds, v.nanoseconds] };
    if (plain(v)) { var m = {}; Object.keys(v).forEach(function (k) { m[k] = pack(v[k], sentinel); }); return { m: m }; }
    throw new Error('kind');
  }
  function unpack(p, fs) {
    if ('v' in p) return p.v;
    if (p.a) return p.a.map(function (x) { return unpack(x, fs); });
    if (p.t) return new fs.Timestamp(p.t[0], p.t[1]);
    if (p.s) return fs.FieldValue[p.s].apply(fs.FieldValue, p.args.map(function (x) { return unpack(x, fs); }));
    var o = {}; Object.keys(p.m).forEach(function (k) { o[k] = unpack(p.m[k], fs); }); return o;
  }
  var ANY = null;   // "can't tell from the data" (a server time)
  /**
   * Is packed value p what's there now? true / false / null (can't tell). Exactly: a key that's there and wasn't sent is
   * one the save took away. deep (a merge): the keys sent are there, and others may be; an empty map still empties.
   */
  function same(p, now, deep) {
    if (p.s === 'serverTimestamp') return now === undefined ? false : ANY;
    if (p.s === 'delete') return now === undefined;
    if (p.s === 'arrayUnion' || p.s === 'arrayRemove') {
      var list = Array.isArray(now) ? now : [], want = p.s === 'arrayUnion';
      return p.args.every(function (x) { return list.some(function (y) { return same(x, y) === true; }) === want; });
    }
    if (p.s) return ANY;
    if ('v' in p) return p.v === now;
    if (p.t) return !!now && now.seconds === p.t[0] && now.nanoseconds === p.t[1];
    if (p.a) return Array.isArray(now) && now.length === p.a.length && all(p.a.map(function (x, i) { return same(x, now[i]); }));
    if (!plain(now)) return false;
    var sent = Object.keys(p.m);
    if ((!deep || !sent.length) && Object.keys(now).some(function (k) { return sent.indexOf(k) < 0; })) return false;
    return all(sent.map(function (k) { return same(p.m[k], now[k], deep); }));
  }
  function all(rs) { return rs.indexOf(false) >= 0 ? false : (!rs.length || rs.indexOf(true) >= 0 ? true : ANY); }
  function at(data, path) { return path.split('.').reduce(function (o, k) { return o == null ? undefined : o[k]; }, data); }
  /** One operation { p: path, k: set | update | delete, d: packed, mf: only these fields } against the document's data now (null: none). */
  function applied(op, data) {
    if (op.k === 'delete') return data === null;
    if (data === null) return false;
    if (op.mf) return all(op.mf.map(function (f) { return same(op.d.m[f], data[f]); }));
    if (op.k === 'update') return all(Object.keys(op.d.m).map(function (f) { return same(op.d.m[f], at(data, f)); }));
    return op.merge && !Object.keys(op.d.m).length ? true : same(op.d, data, !!op.merge);
  }
  /** The fields an operation replaces, as paths; null: the whole document (or it can't be told). */
  function fields(op) {
    if (op.k === 'delete' || !op.d || (op.k === 'set' && !op.merge && !op.mf)) return null;
    if (op.mf) return op.mf;
    if (op.k === 'update') return Object.keys(op.d.m);
    var out = []; (function walk(m, at) { Object.keys(m).forEach(function (k) { var x = m[k]; if (x.m && Object.keys(x.m).length) walk(x.m, at + k + '.'); else out.push(at + k); }); })(op.d.m, '');
    return out;
  }
  function inside(x, y) { return x === y || x.indexOf(y + '.') === 0; }
  /** Does the later operation b replace everything a wrote? */
  function covers(b, a) {
    if (a.p !== b.p) return false;
    var fb = fields(b), fa = fields(a);
    if (!fb) return b.k === 'delete' || !!b.d;
    return !!fa && fa.every(function (x) { return fb.some(function (y) { return inside(x, y); }); });
  }
  /** Would doing a again undo part of the later b? */
  function touches(a, b) {
    if (a.p !== b.p) return false;
    var fa = fields(a), fb = fields(b);
    return !fa || !fb || fa.some(function (x) { return fb.some(function (y) { return inside(x, y) || inside(y, x); }); });
  }
  /**
   * Which saves to do again. states: each save's true (there) / false (not there) / null (can't tell), in the order made.
   * Not there → again, unless later saves that are there replaced all of it. What a repeat would undo of a later save is
   * then done again after it, so the newest always wins. Can't tell → never done again on a guess; it is reported.
   */
  function plan(writes, states) {
    var again = [], unsure = [];
    var fixed = function (i) { return states[i] === null || writes[i].no || writes[i].old; };   // not to be repeated
    /** i and every later save it would undo, or null when one of those can't be repeated. */
    var chain = function (i) {
      var set = [i];
      for (var n = 0; n < set.length; n++) for (var j = set[n] + 1; j < writes.length; j++) {
        if (set.indexOf(j) >= 0 || !writes[set[n]].ops.some(function (a) { return writes[j].ops.some(function (b) { return touches(a, b); }); })) continue;
        if (fixed(j)) return null;
        set.push(j);
      }
      return set;
    };
    writes.forEach(function (w, i) {
      if (states[i] === true) return;
      var gone = w.ops.length && w.ops.every(function (a) { return writes.some(function (x, j) { return j > i && states[j] === true && x.ops.some(function (b) { return covers(b, a); }); }); });
      if (gone) return;
      var set = fixed(i) ? null : chain(i);
      if (!set) { unsure.push(i); return; }
      set.forEach(function (j) { if (again.indexOf(j) < 0) again.push(j); });
    });
    return { again: again.sort(function (a, b) { return a - b; }), unsure: unsure };
  }
  /**
   * Is this save the whole of what the person did? Only for ones known to be a single step: a message, a reaction, a
   * personal event and its busy times (js/oot-app.js starts all of those at once), and an invitation made or canceled (only
   * the list of them is looked up after). Anywhere else the app may have had a next step the crash cut off, which can't be
   * seen from here: the person is asked to check instead of told "saved".
   */
  var ONE_STEP = /^(bands\/[^/]+\/(dms\/[^/]+\/)?(messages|reactions)\/[^/]+|users\/[^/]+\/personal\/[^/]+)$/, INVITE = /^bands\/[^/]+\/invites\/[^/]+$/, BUSY = /^bands\/[^/]+\/busy\/[^/]+__p[^/]*$/;
  function whole(w) { return w.ops.length > 0 && w.ops.every(function (o) { return ONE_STEP.test(o.p) || INVITE.test(o.p) || BUSY.test(o.p); }); }

  /** What a save was of, when it's a whole save of something with a name: gig, rehearsal, song or setlist. '' anything else. */
  function thing(w) {
    var found = '';
    for (var i = 0; i < w.ops.length; i++) {
      var o = w.ops[i], m = /^bands\/[^/]+\/(events|gigdetails|gigPrivate|library|songdetails|setlists)\//.exec(o.p); if (!m) continue;
      var type = o.d && o.d.m && o.d.m.type, n = o.k !== 'set' ? '' : m[1] === 'events' ? (type && /^(gig|rehearsal)$/.test(type.v) ? type.v : '') : /^gig/.test(m[1]) ? 'gig' : m[1] === 'setlists' ? 'setlist' : 'song';
      if (!n || (found && found !== n)) return '';
      found = n;
    }
    return found;
  }
  /** The one thing all of it was about, or ''. items: { tap: which tap it came from, n: its name or '' }. A tap with no name at all may be another change. */
  function oneThing(items) {
    var by = {}, all = {};
    items.forEach(function (x) { by[x.tap] = by[x.tap] || {}; if (x.n) by[x.tap][x.n] = 1; });
    Object.keys(by).forEach(function (t) { var n = Object.keys(by[t]); all[n.length === 1 ? n[0] : ''] = 1; });
    var k = Object.keys(all); return k.length === 1 ? k[0] : '';
  }
  /** Does this button finish something (Save, Remove, the Yes of a question)? Tabs, menus, cards and Close only show things. */
  function finishes(b) { return b.id === 'app-confirm-ok' || /(^|[\s-])(primary|danger|save|accept|decline|remove|delete|sb|roles-set)($|[\s-])/.test(b.id + ' ' + (b.getAttribute('class') || '')); }

  /** Where in the library a stack was, innermost first. Base 36: the error log blanks long numbers. */
  function placeOf(stack) { return (String(stack || '').match(/firebase-firestore[^\s)]*:\d+:\d+/g) || []).slice(0, 9).map(function (x) { return Number(x.split(':').pop()).toString(36); }).join('<'); }
  var api = { CRASH: CRASH, pack: pack, unpack: unpack, applied: applied, plan: plan, whole: whole, thing: thing, oneThing: oneThing, finishes: finishes, placeOf: placeOf };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  root.OOT_DB_GUARD = api;

  // ── In the page ──
  var fb = root.firebase, fs = fb && fb.firestore, doc = root.document;
  var pending = [], running = 0, dead = false, leaving = false, asked = false, hooks = [], keepers = {};
  var open = null;   // a kept record not finished yet: carried on if the library dies again
  var touched = [], lastInput = 0, lastTap = 0, lastDo = 0, held = 0;
  api._stats = function () { return { dead: dead, pending: pending.length, held: held, leaving: leaving }; };
  var never = function () { return new Promise(function () {}); };
  var safely = function (f, d) { try { return f(); } catch (e) { return d; } };
  function text(e) { return String((e && e.message) || e || ''); }
  function crashed(e) { return CRASH.test(text(e)); }
  function over(e) { return crashed(e) || TAKEN.test(text(e)); }   // a call answered with this: the page is done for
  function store(k, v) { return safely(function () { if (v === undefined) return sessionStorage.getItem(k); if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); return true; }, false); }
  function uid() { return safely(function () { var u = fb.auth().currentUser; return u ? u.uid : ''; }, ''); }
  api.ready = Promise.resolve();
  /** fn() → facts to keep across the reload (or null), handed back by kept(name) afterwards. */
  api.keep = function (name, fn) { hooks.push([name, fn]); };
  api.background = api.own = function (fn) { return fn(); };
  api.kept = function (name) { var v = keepers[name]; delete keepers[name]; return v || null; };
  if (!fs || !fs.DocumentReference) return;

  // 1. Avoid: let go of a listener only once its first answer has arrived.
  function patchListen(proto) {
    var real = proto.onSnapshot;
    proto.onSnapshot = function () {
      var a = Array.prototype.slice.call(arguments), i = a[0] && typeof a[0] === 'object' && !a[0].next && !a[0].error && !a[0].complete ? 1 : 0;
      var o = a[i] && typeof a[i] === 'object' ? a[i] : null;
      var next = o ? o.next && o.next.bind(o) : a[i], fail = o ? o.error && o.error.bind(o) : a[i + 1];
      var settled = false, stopped = false, off = null, timer = null;
      var letGo = function () { if (timer) { clearTimeout(timer); timer = null; held--; } if (off) { var f = off; off = null; safely(f); } };
      var answer = function () { settled = true; if (stopped) setTimeout(letGo, 0); };
      var args = a.slice(0, i);
      args.push(function (s) { if (!s.metadata.fromCache) answer(); if (!stopped && next) next(s); },
        function (e) { answer(); if (stopped) return; if (fail) fail(e); else console.error('Uncaught Error in snapshot listener:', String(e)); });
      try { off = real.apply(this, args); } catch (e) { if (!crashed(e)) throw e; notice(); return function () {}; }
      return function () {
        if (stopped) return;
        stopped = true;
        if (settled || dead) return letGo();
        held++; timer = setTimeout(letGo, HOLD_MS);
      };
    };
  }
  patchListen(fs.DocumentReference.prototype); patchListen(fs.Query.prototype);

  // 4. Every save is remembered until it is answered.
  var own = false;
  /** A save or look-up the app makes by itself (busy times from another band): done again if it's lost, never spoken of. */
  api.own = function (fn) { var was = own; own = true; try { return fn(); } finally { own = was; } };
  function theirs(list) { return list.filter(function (w) { return !w.own; }); }
  var marks = typeof WeakMap === 'function' ? new WeakMap() : null;
  ['serverTimestamp', 'delete', 'arrayUnion', 'arrayRemove', 'increment'].forEach(function (n) {
    var real = fs.FieldValue[n]; if (!real || !marks) return;
    fs.FieldValue[n] = function () { var v = real.apply(fs.FieldValue, arguments); marks.set(v, { name: n, args: Array.prototype.slice.call(arguments) }); return v; };
  });
  /** Just after a tap: what is being done is what the person asked for. */
  function tapped() { return Date.now() - lastTap < 3000; }
  var steps = [];   // saves the person tapped for, answered, that may have a next step
  /** A look-up or a call started as one was answered may lead to its next step. Gives what to do when that is over. */
  function follow(what) {
    var now = Date.now(), on = steps.filter(function (x) { return now - x.last < 300; });
    on.forEach(function (x) { x.open++; x.then = what; });
    return function () { on.forEach(function (x) { x.open--; x.last = Date.now(); }); };
  }
  /**
   * The ones that may still have a next step: what was started after it is still unanswered, however long that takes (a weak
   * signal: the gig is saved, and who to tell is still being looked up), or was answered only just now; else, for 3 seconds,
   * while it's the last thing they tapped. Once they've tapped something else, with nothing more under way, it is finished,
   * and no reason to doubt what they do now.
   */
  function recent() {
    var now = Date.now();
    return steps = steps.filter(function (x) { return x.open > 0 || now - x.last < 300 || (x.tap === lastTap && now - x.at < 3000); });
  }
  var sentinel = function (v) { return marks && marks.get(v) || null; };
  /** An operation as plain data, or one marked "can't be repeated". */
  function op(kind, ref, args) {
    var o = { p: ref.path, k: kind };
    if (kind === 'delete') return o;
    try {
      var d = args[0];
      if (args.length > 1 && kind === 'update') { d = {}; for (var i = 0; i < args.length; i += 2) { if (typeof args[i] !== 'string') throw new Error('path'); d[args[i]] = args[i + 1]; } }
      var only = args[1] && args[1].mergeFields;
      if (only) {   // just the fields named, each replaced whole
        if (!only.length || only.some(function (f) { return typeof f !== 'string' || f.indexOf('.') >= 0 || !(f in d); })) throw new Error('mergeFields');
        var part = {}; only.forEach(function (f) { part[f] = d[f]; }); d = part; o.mf = only.slice();
      }
      o.d = pack(d, sentinel);
      if (kind === 'set' && args[1] && args[1].merge) o.merge = 1;
      if (/"s":"increment"/.test(JSON.stringify(o.d))) o.no = 1;   // adding twice would be wrong
    } catch (e) { o.no = 1; delete o.d; }
    return o;
  }
  function track(ops, run) {
    if (quiet) {   // the app's own record: never waited for, repeated or spoken of
      if (dead) return never();
      try { return run().then(null, function (e) { if (over(e)) { notice(false, e); return never(); } throw e; }); } catch (e) { if (!crashed(e)) throw e; notice(); return never(); }
    }
    var w = { at: Date.now(), ops: ops }, mine = !own;
    if (own) w.own = 1; else if (tapped()) w.tap = lastTap;
    if (ops.some(function (o) { return o.no; })) w.no = 1;
    pending.push(w);
    var done = function () { var i = pending.indexOf(w); if (i >= 0) pending.splice(i, 1); if (w.tap && ops.length === 1 && INVITE.test(ops[0].p)) {   // that tap is finished: what's looked up, since it or from now on, is only the list
        if (w.tap === lastDo) lastDo = 0;
        nextUntil = 0; asks = asks.filter(function (x) { return x.tap !== w.tap; });
      }
      if (w.tap && !whole(w)) recent().push({ at: Date.now(), last: Date.now(), open: 0, tap: w.tap, n: thing(w), p: ops.map(function (o) { return o.p; }).join(' ') }); };
    if (dead) { notice(mine); return never(); }
    var p;
    try { p = run(); } catch (e) { if (!crashed(e)) { done(); throw e; } notice(mine); return never(); }
    return p.then(function (r) { done(); return r; }, function (e) { if (over(e)) { notice(mine, e); return never(); } done(); throw e; });
  }
  var D = fs.DocumentReference.prototype, B = fs.WriteBatch.prototype, C = fs.CollectionReference.prototype;
  ['set', 'update', 'delete'].forEach(function (k) {
    var one = D[k], many = B[k];
    D[k] = function () { var self = this, a = arguments; return track([op(k, this, a)], function () { return one.apply(self, a); }); };
    B[k] = function (ref) { var r = many.apply(this, arguments); (this._ootOps = this._ootOps || []).push(op(k, ref, Array.prototype.slice.call(arguments, 1))); return r; };
  });
  var commit = B.commit;
  B.commit = function () { var self = this; return track(this._ootOps || [], function () { return commit.call(self); }); };
  C.add = function (data) { var ref = this.doc(); return ref.set(data).then(function () { return ref; }); };   // as the library does, with its new id known before it's saved
  /** The app's own housekeeping (screen counters, usage records, read receipts): not a change of the person's, so nothing is said about it. */
  var quiet = false;
  api.background = function (fn) { quiet = true; try { return fn(); } finally { quiet = false; } };
  var cut = '';   // why the person is asked to check: a step just before had perhaps a next one
  /**
   * Reads started just after a tap that finishes something, and not answered yet. Remove, a new role, handing over and
   * deleting the band look something up first: if the library dies then, that read never returns and nothing was saved, so
   * the person is asked to check. A read for what's on screen (a tab, a card, the app's own) is never in here.
   */
  var asks = [], nextUntil = 0;   // nextUntil: a read started as one of these is answered is its next step
  function why() { return cut || (asks.length ? 'read ' + asks[0].p : ''); }
  /** Reads on a dead page wait for the new one instead of failing in the caller's face. */
  function guardRead(proto, name, counts) {
    var real = proto[name];
    proto[name] = function () {
      var counted = counts && !quiet && !own, now = Date.now(), mine = !quiet && !own && (now - lastDo < 3000 || now < nextUntil) ? { p: this.path || 'list', tap: lastTap } : null;
      if (counted) running++; if (mine) asks.push(mine); var ended = quiet || own ? function () {} : follow(this.path || 'list');
      var end = function (ok) { ended(); if (counted) running--; var i = asks.indexOf(mine); if (i >= 0) { asks.splice(i, 1); if (ok) nextUntil = Date.now() + 100; } };
      var died = function (e) { notice(counted, e); return never(); };   // it stays in the list
      try { return real.apply(this, arguments).then(function (r) { end(true); return r; }, function (e) { if (over(e)) return died(e); end(); throw e; }); }
      catch (e) { if (!crashed(e)) { end(); throw e; } return died(e); }
    };
  }
  guardRead(D, 'get'); guardRead(fs.Query.prototype, 'get'); guardRead(fs.Firestore.prototype, 'runTransaction', true);

  // Calls that change something outside the database (making the account, its name, a push): never cut off by the reload.
  var calls = 0, lastCall = 0, realFetch = root.fetch;
  if (realFetch) root.fetch = function (u, o) {
    var how = String((o && o.method) || (u && u.method) || 'GET').toUpperCase(), to = String((u && u.url) || u);
    var p = realFetch.apply(root, arguments);
    if (how === 'GET' || how === 'HEAD' || /google\.firestore/.test(to)) return p;
    // A phone alert is the end of a change, never on the way to its next step: all that's saved after it is who it reached (the app's own note).
    var ended = root.OOT_BAND_PUSH && to === String(root.OOT_BAND_PUSH.url) ? function () {} : follow('call'); calls++; var end = function () { ended(); calls--; lastCall = Date.now(); }; p.then(end, end);
    return p;
  };
  /** One is under way, or just answered (its next step follows). Waited for up to 12 s after the library died. */
  function calling() { return Date.now() - diedAt < 12000 && (calls > 0 || Date.now() - lastCall < 400); }

  // 2. Notice.
  /**
   * Is it dead? It is asked for something harmless: word that what's on screen is up to date, which it gives at once.
   * A dead library throws. But one that failed before its work queue could note it (seen Jan 1) says nothing: every
   * request just ends, unanswered, in the same error again. So after an error it is asked and then watched: an answer
   * means it's alive; the same error again means it's dead. Each question to such a library makes another error, so
   * nothing is asked from inside the error handler: that kept the page busy for ever, and no reload could start.
   */
  var suspect = null, taken = false;
  function ask() {
    var s = suspect, off = null;
    try { off = fs().onSnapshotsInSync(function () { if (suspect === s) suspect = null; setTimeout(function () { if (off) safely(off); off = null; }, 0); }); return false; }
    catch (e) { return crashed(e); }
  }
  function notice(saving, e) {
    if (saving && tapped()) asked = true;
    if (e && TAKEN.test(text(e))) taken = true;
    if (dead || leaving) return;
    if (taken) { died(); return; }
    if (suspect) {
      if (e && suspect.seen.indexOf(e) >= 0) { if (suspect.asked) died(); } else if (e) suspect.seen.push(e);
      return;
    }
    var s = suspect = { seen: e ? [e] : [], asked: false };
    if (ask()) { died(); return; }
    [50, 500, 2000].forEach(function (ms) { setTimeout(function () { if (dead || suspect !== s) return; s.asked = true; if (ask()) died(); }, ms); });   // the error can come just before it stops
  }
  var diedAt = 0;
  function died() { if (dead) return; dead = true; diedAt = Date.now(); if (recent().length) { var st = steps[steps.length - 1]; cut = 'step ' + st.p + (st.then ? ' then ' + st.then : ''); } setTimeout(decide, 400); }   // a moment for a tap's other saves to be added
  // The page's own error events tell. (firebase.onLog can't: each Firebase file has its own logger, so Firestore's lines never
  // reach it.) The first ones also say where in the library it failed: "Unexpected state" alone names any of some 70 places.
  var where = [];
  function told(e) {
    // Any error from inside the library may have stopped it (a full phone, say), whatever its words.
    if (!over(e) && !placeOf(e && e.stack)) return;
    var at = crashed(e) && placeOf(e && e.stack).split('<').slice(0, 6).join('<');
    if (at && where.length < 2 && where.indexOf(at) < 0) where.push(at);
    notice(false, e);
  }
  root.addEventListener('error', function (e) { told(e.error || e.message); });
  root.addEventListener('unhandledrejection', function (e) { told(e.reason); });

  // 3. Recover.
  var TEXT = /^(text|search|email|tel|url|number|date|time|datetime-local|month|week)$/;
  function shown(el) { return el && el.isConnected && el.getClientRects().length > 0; }
  doc.addEventListener('input', function (e) {
    var t = e.target; if (!t || !(t.tagName === 'TEXTAREA' || t.isContentEditable || (t.tagName === 'INPUT' && TEXT.test(t.type)))) return;
    lastInput = Date.now(); if (touched.indexOf(t) < 0) touched.push(t); if (touched.length > 60) touched.shift();
  }, true);
  doc.addEventListener('click', function (e) { var b = e.target && e.target.closest && e.target.closest('button,a,[role="button"]'); if (b && !b.closest('#oot-dbg')) { lastTap = Date.now(); lastDo = finishes(b) ? lastTap : 0; } }, true);
  doc.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target && e.target.tagName !== 'TEXTAREA') { lastTap = Date.now(); lastDo = e.target.tagName === 'INPUT' && e.target.type !== 'search' ? lastTap : 0; } }, true);   // Enter sends, as a tap does
  function words(el) { return String(el.isContentEditable ? el.innerText : el.value || '').trim(); }
  function nameOf(el) {
    var l = el.closest('label') || (el.labels && el.labels[0]), t = '';
    if (l) { var c = l.cloneNode(true); Array.prototype.forEach.call(c.querySelectorAll('input,textarea,select,button'), function (x) { x.remove(); }); t = c.textContent; }
    return String(t || el.getAttribute('aria-label') || el.getAttribute('placeholder') || 'Text').replace(/\s+/g, ' ').trim().slice(0, 60);
  }
  /** What was typed and isn't saved. Search boxes don't matter; Create my band
   *  and Join put their own words back (js/oot-app.js). */
  function typed() {
    return touched.filter(function (el) {
      if (!shown(el) || el.type === 'search' || !words(el)) return false;
      var o = el.closest('#oot-onboard'), at = o ? o.getAttribute('data-onb') : '';
      return at !== 'create-band' && at !== 'join' && !(/^(create-account|sign-in)$/.test(at) && uid());   // the account is made: its name and email are in it
    });
  }
  /** …and isn't in a save that is waiting either. */
  function unsaved() {
    var json = JSON.stringify((open ? open.writes : []).concat(pending));
    return typed().filter(function (el) { return json.indexOf(JSON.stringify(words(el)).slice(1, -1)) < 0; });
  }
  function layer() {
    return Array.prototype.some.call(doc.querySelectorAll('.ov.on, .oot-sheet-ov, #oot-flyer, #oot-media, #oot-lyrtime, #oot-show, #oot-help'), shown);
  }
  /** Stage mode, or playing along to a song: nothing is shown or reloaded over it; closing it carries on. */
  function stage() { return shown(doc.getElementById('oot-stagemode')) || shown(doc.getElementById('oot-playalong')); }
  var poll = null, checking = false, noSignal = false, wanted = false, cantKeep = false;   // wanted: they tapped Reconnect; cantKeep: this tab's storage refuses
  /**
   * May the page be loaded again now? With nothing typed and no window open: yes. With a window open only when the
   * person's own save is waiting, and every word they typed is in it. Otherwise it asks first.
   */
  function free() {
    if (stage() || calling()) return false;
    if (wanted) return true;
    if (tooMany() || cantKeep || unsaved().length || (typed().length && lastInput > lastTap)) return false;
    return !layer() || asked || pending.some(function (w) { return w.tap; });
  }
  function decide() {
    if (!poll) poll = setInterval(decide, 700);
    if (leaving || checking) return;
    if (free()) leave();
    if (stage()) hide(); else if (noSignal || (!checking && !calling())) show();
  }
  function times() { return safely(function () { return (JSON.parse(store(TIMES) || '[]') || []).filter(function (t) { return Date.now() - t < LOOP_MS; }); }, []); }
  function tooMany() { return times().length >= LOOP_MAX; }
  function reconnect() { wanted = true; decide(); }
  function hide() { var b = doc.getElementById('oot-dbg'); if (b) b.remove(); }
  function show() {
    if (!doc.body) return;
    var again = tooMany(), says = noSignal ? 'The app has stopped saving. It reconnects when your signal is back. Keep it open.'
      : cantKeep ? 'The app has stopped saving. ' + (asked || why() || running || theirs(pending).length || typed().length || (open && theirs(open.writes).length) ? 'Your last change isn\'t saved and can\'t be kept: copy it before you reconnect.' : 'Reconnect to carry on.')
      : again ? 'The app still can\'t save. ' + (asked || theirs(pending).length || (open && theirs(open.writes).length) ? 'Your last change isn\'t saved yet. ' : '') + 'Check your signal, then try again.'
        : 'The app has stopped saving. Reconnect to carry on. What you typed is kept.';
    var had = doc.getElementById('oot-dbg'); if (had) { if (had.firstChild.textContent !== says) had.firstChild.textContent = says; return; }
    css();
    var b = doc.createElement('div'); b.id = 'oot-dbg'; b.setAttribute('role', 'alert');
    b.innerHTML = '<span></span><button type="button">' + (again ? 'Try again' : 'Reconnect') + '</button>';
    b.firstChild.textContent = says;
    b.lastChild.onclick = reconnect;
    doc.body.appendChild(b);
  }
  function css() {
    if (doc.getElementById('oot-dbg-css')) return;
    var s = doc.createElement('style'); s.id = 'oot-dbg-css';
    s.textContent = '#oot-dbg{position:fixed;left:12px;right:12px;top:calc(env(safe-area-inset-top,0px) + 10px);margin:0 auto;max-width:460px;box-sizing:border-box;z-index:100020;display:flex;align-items:center;gap:12px;' +
      'padding:10px 10px 10px 16px;border-radius:14px;background:#3a2a00;color:#ffe08a;border:1px solid #6b5200;font:600 14px/1.35 "Exo 2",system-ui,sans-serif;box-shadow:0 4px 18px rgba(0,0,0,.45)}' +
      '#oot-dbg span{flex:1}#oot-dbg button{flex:none;min-height:44px;padding:0 16px;border:0;border-radius:22px;background:#f5c518;color:#1a1300;font:700 14px/1 "Exo 2",system-ui,sans-serif;cursor:pointer}' +
      '#oot-kept .kp-row{margin:14px 0}#oot-kept .kp-row span{display:block;white-space:pre-wrap;overflow-wrap:anywhere;max-height:30vh;overflow:auto;font-size:16px;line-height:1.4}';
    doc.head.appendChild(s);
  }
  /** Would the app open again now? Yes with its own files kept on this device (oot-offline-sw.js), or an answer from its server. */
  function canOpen() {
    var kept = root.caches && navigator.serviceWorker && navigator.serviceWorker.controller
      ? root.caches.open('oot-shell-v1').then(function (c) { return c.match(new URL('./', root.location.href).href); }).catch(function () { return null; }) : Promise.resolve(null);
    return kept.then(function (hit) {
      return hit ? true : Promise.race([realFetch.call(root, root.location.href, { method: 'HEAD', cache: 'no-store' }).then(function (r) { return r.ok; }, function () { return false; }),
        new Promise(function (r) { setTimeout(function () { r(false); }, 8000); })]);
    });
  }
  function leave() {
    checking = true;
    canOpen().then(function (ok) {
      if (ok) { checking = noSignal = false; if (free()) go(); return; }
      // No signal and no copy of the app here: a reload would open the browser's error page. Stay, and ask again soon.
      noSignal = true; if (!stage()) show();
      setTimeout(function () { checking = false; }, 2500);
    });
  }
  /** The conversation open in Chat, to come back to. */
  function inChat() { return safely(function () { return shown(doc.getElementById('chat-thread-screen')) ? String(root.chatTo) : ''; }, ''); }
  /** What to ask them to check, when it's one thing we can name. */
  function named(writes, left) {
    var items = writes.filter(function (w) { return w.tap && !whole(w); }).map(function (w) { return { tap: w.tap, n: thing(w) }; }).concat(cut ? steps : [], asks.map(function (x) { return { tap: x.tap, n: '' }; }));
    if (left && left.check) items.push({ tap: 'before', n: left.named || '' });
    return oneThing(items);
  }
  function go() {
    if (leaving) return;
    var force = cantKeep && wanted;   // told that it can't be kept, and they tapped Reconnect all the same
    var me = uid(), left = open && (!me || me === open.uid) ? open : null;   // died again before the last reconnect had finished: carry its saves on
    var writes = (left ? left.writes : []).concat(pending);
    writes.forEach(function (w) { if (Date.now() - w.at > FRESH_MS) w.old = 1; });   // compared, never repeated: a bandmate may have changed it since
    var rec = { at: Date.now(), uid: me || (left ? left.uid : ''), writes: writes, lost: running > 0 || !!(left && left.lost), where: (left && left.where) || where.join('/'), check: (left && left.check) || why(), named: named(writes, left), chat: inChat(), onb: !left && lastTap > 0 && shown(doc.getElementById('oot-onboard')), keep: {}, taken: taken || !!(left && left.taken),
      tab: (left && left.tab) || (safely(function () { return doc.querySelector('.sc.on').id; }, '') || '').replace(/^sc-/, ''),
      // words that are part of a save being finished aren't shown again
      typed: (left && left.typed || []).concat(unsaved().filter(function (el) { return el.id !== 'cin'; }).map(function (el) { return { n: nameOf(el), t: words(el) }; })) };   // chat's own box keeps its draft by itself (js/oot-drafts.js)
    if (left) Object.keys(keepers).forEach(function (k) { rec.keep[k] = keepers[k]; });
    hooks.forEach(function (h) { var v = safely(h[1]); if (v) rec.keep[h[0]] = v; });
    // The count first: without it a page that dies on every load would reload for ever. Neither kept → no reload by itself.
    var before = store(TIMES);
    if (!store(TIMES, JSON.stringify(times().concat(Date.now()))) || !store(KEY, JSON.stringify(rec))) {
      store(TIMES, before || null);
      if (!force) { cantKeep = true; wanted = false; show(); return; }
    }
    leaving = true; if (poll) clearInterval(poll);
    safely(function () { root.OOT_BACK.hold(); });   // as an update does: closing windows mustn't cancel the load
    root.location.reload();
    setTimeout(function () { root.location.reload(); }, 10000);   // a dropped load is started again
  }

  // After the reload.
  function resume(rec) {
    keepers = rec.keep || {}; open = rec;
    api.resuming = true;
    api.noCopy = !!rec.taken;   // js/oot-offline.js: this load leaves the phone's saved data to the other copy
    var signedIn = new Promise(function (res) {   // DOMContentLoaded: the app's own setup of Firebase has run by then
      doc.addEventListener('DOMContentLoaded', function () { if (!rec.uid) return res(''); var off = safely(function () { return fb.auth().onAuthStateChanged(function (u) { setTimeout(function () { off && off(); }, 0); res(u ? u.uid : ''); }); }); if (!off) res(''); });
    });
    var finish = signedIn.then(function (u) {
      if (u !== rec.uid) { keepers = {}; open = null; store(KEY, null); return null; }   // another account: nothing of the last one's is used
      return finishSaves(rec);
    });
    // The app's first screen waits for this (a band half made must be there, or not, before it asks), but not for ever.
    api.ready = Promise.race([finish, new Promise(function (r) { setTimeout(r, navigator.onLine === false ? 0 : 12000); })]).then(function () {}, function () {});
    finish.then(function (r) { if (r) atHome(function () { back(rec, r); }); }, function () {});
  }
  function online() { return navigator.onLine !== false ? Promise.resolve() : new Promise(function (r) { root.addEventListener('online', r, { once: true }); }); }
  /** Is it on the server? A copy on this phone, or a save still on its way, proves nothing yet: asked again for up to 10 s. */
  function look(ref, o, left) {
    return ref.get().then(function (s) {
      var is = applied(o, s.exists ? s.data() : null);
      if (is !== true || !(s.metadata.hasPendingWrites || s.metadata.fromCache)) return is;
      return left ? new Promise(function (r) { setTimeout(r, 500); }).then(function () { return look(ref, o, left - 1); }) : ANY;
    }, function () { return ANY; });
  }
  function finishSaves(rec) {
    var db = fs(), W = rec.writes || [], mine = theirs(W);
    rec.personal = mine.some(function (w) { return w.ops.some(function (o) { return /\/personal\/|\/busy\//.test(o.p); }); });
    if (!W.length) return Promise.resolve({ ok: !rec.lost, n: 0, whole: true });
    var one = mine.every(whole); rec.steps = mine.filter(function (w) { return !whole(w); }).map(function (w) { return (w.tap ? 'tapped ' : 'own ') + w.ops.map(function (o) { return o.p; }).join(' '); });
    return online().then(function () {
      return Promise.all(W.map(function (w) {
        return Promise.all(w.ops.map(function (o) { return o.d || o.k === 'delete' ? look(db.doc(o.p), o, 20) : ANY; })).then(all);
      }));
    }).then(function (states) {
      var todo = plan(W, states), ok = !rec.lost && !todo.unsure.some(function (i) { return !W[i].own; });
      rec.writes = todo.again.map(function (i) { return W[i]; }); if (!ok) rec.lost = true;
      return todo.again.reduce(function (p, i) {
        return p.then(function () {
          rec.writes = rec.writes.filter(function (w) { return w !== W[i]; });   // from here it is the library's own again (and tracked again above)
          var b = db.batch();
          W[i].ops.forEach(function (o) { var ref = db.doc(o.p); if (o.k === 'delete') b.delete(ref); else if (o.k === 'update') b.update(ref, unpack(o.d, fs)); else b.set(ref, unpack(o.d, fs), o.mf ? { mergeFields: o.mf } : o.merge ? { merge: true } : {}); });
          var go = function () { return b.commit().catch(function () { if (!W[i].own) ok = false; }); };
          return W[i].own ? api.own(go) : go();
        });
      }, Promise.resolve()).then(function () { return { ok: ok, n: mine.length, whole: one }; });
    });
  }
  /** Once the app is on screen (not still on its opening or sign-in screens). */
  function atHome(fn) {
    var t0 = Date.now(), t = setInterval(function () {
      var onb = doc.getElementById('oot-onboard');
      if ((!doc.querySelector('.sc.on') || shown(doc.getElementById('oot-splash')) || shown(onb)) && Date.now() - t0 < 60000) return;
      clearInterval(t); setTimeout(fn, 300);
    }, 200);
  }
  function back(rec, r) {
    api.asked = rec.check || (r.whole ? '' : 'saves ' + (rec.steps || []).join(' '));   // for the tests: why it asks
    open = null; store(KEY, null);   // all of it is in, and said
    // The tab they were on, unless they have already gone somewhere.
    var b = doc.getElementById('tb-' + rec.tab);
    if (rec.tab && rec.tab !== 'home' && b && !lastTap) safely(function () { root.go(rec.tab, b); if (rec.tab === 'chat' && rec.chat) root.openThread(rec.chat); });
    var say = root.toast || function () {};
    if (rec.keep['delete-account']) return;   // the app says that itself (js/oot-delete-account.js)
    if ((rec.keep['create-band'] || rec.keep.join) && r.ok) return;   // the band opens with its own welcome
    // "Saved" only when all of it is proven. Otherwise they are asked to look.
    var mine = (rec.personal ? 'Please check your personal event: your bands may still see you as busy.' : '');
    if (!r.ok) say('Reconnected. ' + (mine || 'We couldn\'t tell if your ' + (rec.named || 'last change') + ' was saved. Please check it.'), { tone: 'error', duration: 8000 });
    else if (rec.onb) say = null;   // they were signing up (not just the app's opening screen): the screen they are on shows where they are
    else if (rec.check || !r.whole) say('Reconnected. Please check ' + (rec.named ? 'the ' + rec.named + ' you just saved.' : 'your last change.'), { tone: 'info', duration: 8000 });
    else if (r.n) say('Reconnected. Your last change is saved.', { tone: 'success', duration: 5000 });
    else say('Reconnected.', { tone: 'success', duration: 3000 });
    if (rec.typed && rec.typed.length) showTyped(rec.typed);
    // So we know how often this happens (a plain count, no names: js/oot-error-log.js).
    safely(function () { root.OOT_ERROR_LOG.record({ message: 'Database library stopped; the app reconnected' + (r.ok ? '' : ' (a save could not be checked)') + (rec.taken ? ' (open twice)' : '') + (rec.where ? ' at ' + rec.where : '') }); });
  }
  function showTyped(list) {
    css();
    var ov = doc.createElement('div'); ov.id = 'oot-kept'; ov.className = 'oot-sheet-ov'; ov.style.display = 'flex';
    ov.innerHTML = '<div class="onb-card oot-sheet-card"><div style="display:flex;align-items:center;gap:8px"><div class="onb-brand" style="flex:1;margin:0">What you typed</div>' + (root._ootCloseBtn ? root._ootCloseBtn('kp-close') : '') + '</div>' +
      '<div class="onb-muted" style="margin:4px 0 8px">The app had to reconnect before this was saved. Copy it, then open that screen again and paste it in.</div><div class="kp-list"></div></div>';
    list.forEach(function (x) {
      var row = doc.createElement('div'); row.className = 'kp-row'; row.innerHTML = '<div><b class="onb-label" style="display:block;margin:0"></b><span></span></div><button type="button" class="onb-secondary">Copy</button>';
      row.querySelector('b').textContent = x.n; row.querySelector('span').textContent = x.t;
      var c = row.querySelector('button');
      c.onclick = function () { navigator.clipboard.writeText(x.t).then(function () { c.textContent = 'Copied'; }, function () { root.getSelection().selectAllChildren(row.querySelector('span')); c.textContent = 'Selected'; }); };
      ov.querySelector('.kp-list').appendChild(row);
    });
    var x = ov.querySelector('.kp-close'); if (x) x.onclick = function () { ov.remove(); };
    doc.body.appendChild(ov);
  }

  var rec = safely(function () { return JSON.parse(store(KEY) || 'null'); }, null);
  if (rec && Date.now() - rec.at < FRESH_MS) resume(rec); else if (rec) store(KEY, null);
})(typeof self !== 'undefined' ? self : this);
