/* Tablet timing test only. Stands in for the Firebase libraries: the made-up band is already in the page, so there is no
 * server, no account and no internet. Only what the app asks of Firebase is here. Changes live until the page is loaded
 * again. What this leaves out of the timing: Firebase's own work (see TABLET-TEST.md). */
(function () {
  'use strict';
  var B = window.__OOT_BAND, docs = new Map(Object.keys(B.docs).map(function (k) { return [k, B.docs[k]]; })), subs = [], n = 0;
  function Timestamp(ms) { this.ms = ms; this.seconds = Math.floor(ms / 1000); this.nanoseconds = (ms % 1000) * 1e6; }
  Timestamp.prototype.toDate = function () { return new Date(this.ms); };
  Timestamp.prototype.toMillis = function () { return this.ms; };
  Timestamp.prototype.valueOf = function () { return String(this.ms).padStart(16, '0'); };
  Timestamp.prototype.isEqual = function (o) { return !!o && o.ms === this.ms; };
  Timestamp.now = function () { return new Timestamp(Date.now()); };
  Timestamp.fromDate = function (d) { return new Timestamp(d.getTime()); };
  Timestamp.fromMillis = function (m) { return new Timestamp(m); };
  function FV(op, arg) { this.op = op; this.arg = arg; }
  var FieldValue = {
    serverTimestamp: function () { return new FV('now'); }, delete: function () { return new FV('del'); }, increment: function (x) { return new FV('inc', x); },
    arrayUnion: function () { return new FV('add', [].slice.call(arguments)); }, arrayRemove: function () { return new FV('rem', [].slice.call(arguments)); }
  };
  function FieldPath() { this.parts = [].slice.call(arguments); }
  FieldPath.documentId = function () { return new FieldPath('__name__'); };
  function parts(f) { return f instanceof FieldPath ? f.parts : String(f).split('.'); }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function plain(v) { return v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) && !(v instanceof Timestamp) && !(v instanceof FV); }
  /* stored form: plain JSON, times as { __ts } */
  function put(v, was) {
    if (v instanceof FV) {
      if (v.op === 'now') return { __ts: Date.now() };
      if (v.op === 'inc') return (typeof was === 'number' ? was : 0) + v.arg;
      var a = Array.isArray(was) ? was.slice() : [], xs = v.arg.map(function (x) { return put(x); });
      if (v.op === 'add') { xs.forEach(function (x) { if (!a.some(function (y) { return same(x, y); })) a.push(x); }); return a; }
      return a.filter(function (y) { return !xs.some(function (x) { return same(x, y); }); });
    }
    if (v instanceof Date) return { __ts: v.getTime() };
    if (v instanceof Timestamp) return { __ts: v.ms };
    if (Array.isArray(v)) return v.map(function (x) { return put(x); });
    if (v && typeof v === 'object') { var o = {}; Object.keys(v).forEach(function (k) { if (v[k] !== undefined && !(v[k] instanceof FV && v[k].op === 'del')) o[k] = put(v[k]); }); return o; }
    return v;
  }
  function out(v) {
    if (Array.isArray(v)) return v.map(out);
    if (v && typeof v === 'object') { if ('__ts' in v) return new Timestamp(v.__ts); var o = {}; Object.keys(v).forEach(function (k) { o[k] = out(v[k]); }); return o; }
    return v;
  }
  function setAt(o, path, v) {
    for (var i = 0; i < path.length - 1; i++) { var c = o[path[i]]; o = o[path[i]] = c && typeof c === 'object' && !Array.isArray(c) ? Object.assign({}, c) : {}; }
    var k = path[path.length - 1]; if (v instanceof FV && v.op === 'del') delete o[k]; else o[k] = put(v, o[k]);
  }
  function getAt(o, path) { for (var i = 0; i < path.length; i++) { if (o == null) return undefined; o = o[path[i]]; } return o; }
  function merge(o, d, at) { Object.keys(d).forEach(function (k) { if (d[k] === undefined) return; if (plain(d[k]) && Object.keys(d[k]).length) merge(o, d[k], at.concat(k)); else setAt(o, at.concat(k), d[k]); }); }
  function write(w) {
    var was = docs.get(w.path), o;
    if (w.kind === 'delete') { docs.delete(w.path); return; }
    if (w.kind === 'update') {
      if (!was) { var e = new Error('No document to update: ' + w.path); e.code = 'not-found'; throw e; }
      o = Object.assign({}, was); w.pairs.forEach(function (p) { setAt(o, parts(p[0]), p[1]); });
    } else if (w.opts && (w.opts.merge || w.opts.mergeFields)) { o = Object.assign({}, was || {}); merge(o, w.data, []); } else o = put(w.data);
    docs.set(w.path, o);
  }
  function changed() { subs.slice().forEach(function (s) { if (s.due) return; s.due = setTimeout(function () { s.due = 0; if (!s.off) s.tell(); }, 0); }); }
  function commit(ws) { return new Promise(function (ok, no) { try { ws.forEach(write); } catch (e) { return no(e); } changed(); setTimeout(ok, 5); }); }
  function id() { return 'made' + Date.now().toString(36) + (n++); }
  var META = { fromCache: false, hasPendingWrites: false, isEqual: function () { return true; } };

  function DocSnap(ref, d) { this.ref = ref; this.id = ref.id; this._d = d; this.exists = !!d; this.metadata = META; }
  DocSnap.prototype.data = function () { return this._d ? out(this._d) : undefined; };
  DocSnap.prototype.get = function (f) { return out(getAt(this._d, parts(f))); };
  function watch(read, key, args) {
    var a = [].slice.call(args), cb = typeof a[0] === 'function' ? a[0] : typeof a[1] === 'function' ? a[1] : (a[0] && a[0].next) || function () {}, last = null, s = { off: false };
    s.tell = function () { var r = read(), k = key(r); if (last !== null && k.length === last.length && k.every(function (x, i) { return x === last[i]; })) return; r._was = last; last = k; cb(r); };
    s.due = setTimeout(function () { s.due = 0; if (!s.off) s.tell(); }, 10); subs.push(s);
    return function () { s.off = true; subs = subs.filter(function (x) { return x !== s; }); };
  }
  function Doc(path) { this.path = path; this.id = path.split('/').pop(); this.firestore = db; }
  Object.defineProperty(Doc.prototype, 'parent', { get: function () { return new Col(this.path.split('/').slice(0, -1).join('/')); } });
  Doc.prototype = Object.assign(Doc.prototype, {
    collection: function (p) { return new Col(this.path + '/' + p); },
    _snap: function () { return new DocSnap(this, docs.get(this.path)); },
    get: function () { var t = this; return new Promise(function (ok) { setTimeout(function () { ok(t._snap()); }, 5); }); },
    set: function (d, o) { return commit([{ kind: 'set', path: this.path, data: d, opts: o }]); },
    update: function () { return commit([upd(this, arguments)]); },
    delete: function () { return commit([{ kind: 'delete', path: this.path }]); },
    onSnapshot: function () { var t = this; return watch(function () { return t._snap(); }, function (s) { return [s._d]; }, arguments); },
    isEqual: function (o) { return !!o && o.path === this.path; }
  });
  function upd(ref, a) { var p = []; if (a.length === 1) Object.keys(a[0]).forEach(function (k) { if (a[0][k] !== undefined) p.push([k, a[0][k]]); }); else for (var i = 0; i < a.length; i += 2) p.push([a[i], a[i + 1]]); return { kind: 'update', path: ref.path, pairs: p }; }

  function raw(v) { return v instanceof Date ? v.getTime() : v instanceof Timestamp ? v.ms : v && typeof v === 'object' && '__ts' in v ? v.__ts : v; }
  function cmp(a, b) { a = raw(a); b = raw(b); return a === b ? 0 : typeof a !== typeof b ? (typeof a < typeof b ? -1 : 1) : a < b ? -1 : 1; }
  function field(p, d, f) { var k = parts(f); return k[0] === '__name__' ? p.split('/').pop() : getAt(d, k); }
  var OPS = {
    '==': function (a, b) { return same(raw(a), raw(b)); }, '!=': function (a, b) { return !same(raw(a), raw(b)); }, '<': function (a, b) { return cmp(a, b) < 0; }, '<=': function (a, b) { return cmp(a, b) <= 0; },
    '>': function (a, b) { return cmp(a, b) > 0; }, '>=': function (a, b) { return cmp(a, b) >= 0; }, in: function (a, b) { return b.some(function (x) { return same(a, x); }); },
    'array-contains': function (a, b) { return Array.isArray(a) && a.some(function (x) { return same(x, b); }); }, 'array-contains-any': function (a, b) { return Array.isArray(a) && a.some(function (x) { return b.some(function (y) { return same(x, y); }); }); }
  };
  function Query(path, q) { this.path = path; this._q = q || { where: [], order: [], group: false }; this.firestore = db; }
  function more(t, ch) { return new Query(t.path, Object.assign({}, t._q, ch)); }
  Query.prototype = {
    where: function (f, op, v) { if (!OPS[op]) throw new Error('stand-in: no ' + op); return more(this, { where: this._q.where.concat([[f, op, v]]) }); },
    orderBy: function (f, dir) { return more(this, { order: this._q.order.concat([[f, dir === 'desc' ? -1 : 1]]) }); },
    limit: function (k) { return more(this, { first: k }); }, limitToLast: function (k) { return more(this, { last: k }); },
    startAfter: function (x) { return more(this, { after: x }); }, endBefore: function (x) { return more(this, { before: x }); }, startAt: function (x) { return more(this, { from: x }); },
    _rows: function () {
      var q = this._q, path = this.path, depth = path.split('/').length + 1, rows = [];
      docs.forEach(function (d, p) {
        if (q.group ? p.split('/').slice(-2)[0] !== path : !(p.startsWith(path + '/') && p.split('/').length === depth)) return;
        if (q.where.every(function (w) { var v = field(p, d, w[0]); return v !== undefined && OPS[w[1]](v, w[2]); }) && q.order.every(function (o) { return field(p, d, o[0]) !== undefined; })) rows.push([p, d]);
      });
      rows.sort(function (a, b) { for (var i = 0; i < q.order.length; i++) { var c = cmp(field(a[0], a[1], q.order[i][0]), field(b[0], b[1], q.order[i][0])) * q.order[i][1]; if (c) return c; } return a[0] < b[0] ? -1 : 1; });
      var o = q.order[0], mark = function (x) { return x instanceof DocSnap ? field(x.ref.path, x._d, o[0]) : x; }, side = function (r, x) { return cmp(field(r[0], r[1], o[0]), mark(x)) * o[1]; };
      if (q.after !== undefined) rows = rows.filter(function (r) { return side(r, q.after) > 0; });
      if (q.from !== undefined) rows = rows.filter(function (r) { return side(r, q.from) >= 0; });
      if (q.before !== undefined) rows = rows.filter(function (r) { return side(r, q.before) < 0; });
      return q.first ? rows.slice(0, q.first) : q.last ? rows.slice(-q.last) : rows;
    },
    _snap: function () {
      var rows = this._rows(), ds = rows.map(function (r) { return new DocSnap(new Doc(r[0]), r[1]); });
      return { docs: ds, size: ds.length, empty: !ds.length, metadata: META, query: this, _was: null, forEach: function (f, t) { ds.forEach(f, t); },
        docChanges: function () {
          var was = this._was || [], old = {}, list = []; for (var i = 0; i < was.length; i += 2) old[was[i]] = [was[i + 1], i / 2];
          ds.forEach(function (d, i) { var w = old[d.ref.path]; if (!w) list.push({ type: 'added', doc: d, oldIndex: -1, newIndex: i }); else if (w[0] !== d._d) list.push({ type: 'modified', doc: d, oldIndex: w[1], newIndex: i }); delete old[d.ref.path]; });
          Object.keys(old).forEach(function (p) { list.push({ type: 'removed', doc: new DocSnap(new Doc(p), old[p][0]), oldIndex: old[p][1], newIndex: -1 }); });
          return list;
        } };
    },
    get: function () { var t = this; return new Promise(function (ok) { setTimeout(function () { ok(t._snap()); }, 5); }); },
    onSnapshot: function () { var t = this; return watch(function () { return t._snap(); }, function (s) { var k = []; s.docs.forEach(function (d) { k.push(d.ref.path, d._d); }); return k; }, arguments); }
  };
  function Col(path) { Query.call(this, path); this.id = path.split('/').pop(); }
  Col.prototype = Object.create(Query.prototype);
  Object.defineProperty(Col.prototype, 'parent', { get: function () { var p = this.path.split('/').slice(0, -1).join('/'); return p ? new Doc(p) : null; } });
  Col.prototype.doc = function (x) { return new Doc(this.path + '/' + (x === undefined ? id() : x)); };
  Col.prototype.add = function (d) { var r = this.doc(); return r.set(d).then(function () { return r; }); };

  function Batch() { this.w = []; }
  Batch.prototype = {
    set: function (r, d, o) { this.w.push({ kind: 'set', path: r.path, data: d, opts: o }); return this; },
    update: function (r) { this.w.push(upd(r, [].slice.call(arguments, 1))); return this; },
    delete: function (r) { this.w.push({ kind: 'delete', path: r.path }); return this; },
    commit: function () { return commit(this.w); }
  };
  var ok = function () { return Promise.resolve(); };
  var db = { app: null, collection: function (p) { return new Col(p); }, doc: function (p) { return new Doc(p); }, collectionGroup: function (p) { return new Query(p, { where: [], order: [], group: true }); },
    batch: function () { return new Batch(); }, settings: function () {}, enablePersistence: ok, clearPersistence: ok, terminate: ok, enableNetwork: ok, disableNetwork: ok, waitForPendingWrites: ok,
    runTransaction: function (f) { var b = new Batch(); b.get = function (r) { return r.get(); }; return Promise.resolve(f(b)).then(function (x) { return b.commit().then(function () { return x; }); }); } };

  var user = { uid: B.uid, email: 'pat@example.test', emailVerified: true, displayName: 'Pat Rivera', isAnonymous: false, providerData: [{ providerId: 'password', uid: 'pat@example.test', email: 'pat@example.test' }],
    metadata: { creationTime: new Date().toUTCString(), lastSignInTime: new Date().toUTCString() }, getIdToken: function () { return Promise.resolve('made-up'); }, reload: ok };
  var auth = { currentUser: null, onAuthStateChanged: function (f) { var g = typeof f === 'function' ? f : f.next; setTimeout(function () { auth.currentUser = user; g(user); }, 20); return function () {}; },
    setPersistence: ok, signOut: ok, useDeviceLanguage: function () {}, getRedirectResult: function () { return Promise.resolve({ user: null }); } };
  auth.onIdTokenChanged = auth.onAuthStateChanged;
  var app = { name: '[DEFAULT]', options: {} };
  db.app = app;
  var fb = window.firebase = { apps: [], SDK_VERSION: 'stand-in', initializeApp: function (c) { app.options = c || {}; fb.apps = [app]; return app; }, app: function () { return app; },
    firestore: function () { return db; }, auth: function () { return auth; },
    messaging: function () { return { getToken: function () { return Promise.resolve(''); }, onMessage: function () {}, onBackgroundMessage: function () {} }; } };
  fb.firestore.FieldValue = FieldValue; fb.firestore.Timestamp = Timestamp; fb.firestore.FieldPath = FieldPath;
  fb.auth.GoogleAuthProvider = function () {}; fb.auth.EmailAuthProvider = { credential: function () { return {}; } }; fb.auth.Auth = { Persistence: { LOCAL: 'local' } };
  fb.messaging.isSupported = function () { return false; };
  Object.assign(app, { firestore: fb.firestore, auth: fb.auth, messaging: fb.messaging });
})();
