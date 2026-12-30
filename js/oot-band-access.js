/**
 * OOT_BAND_ACCESS — private band workspace access module (proof, not loaded by index.html).
 *
 * Purpose
 *   One place that knows (1) where a band's data lives, (2) what each role may do,
 *   and (3) how to read/write setlists and personal song notes for the signed-in
 *   member. Screens call this module instead of `db.collection(...)` directly.
 *
 * Data layout (workspace model)
 *   bands/{bandId}                                     band profile (name, ownerUid, ...)
 *   bands/{bandId}/memberships/{uid}                   { uid, memberId, role, status, displayName }
 *   bands/{bandId}/setlists/{setlistId}                shared with the whole band
 *   bands/{bandId}/members/{memberId}/songNotes/{songId}  private to that member
 *
 * Security model
 *   Firestore security rules are the enforcement (see workspace-proof/firestore.rules).
 *   The `can()` checks here mirror those rules so the UI can hide controls a member
 *   cannot use; they are a convenience, never the protection.
 *
 * Compatibility
 *   Uses the Firebase compat API (`db.collection().doc().get/set/delete/onSnapshot`)
 *   so it drops into the existing app, which uses firebase-*-compat 10.7.1.
 *   No Firebase import: callers pass their `db` instance.
 *   Works as a browser global (window.OOT_BAND_ACCESS) and as a CommonJS module.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.OOT_BAND_ACCESS = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var VERSION = 'workspace-proof-1';

  // Ordered from most to least privileged.
  var ROLES = ['owner', 'admin', 'member', 'guest'];
  var MEMBERSHIP_STATUSES = ['active', 'removed'];

  // Action -> roles allowed. Keep in step with workspace-proof/firestore.rules.
  var PERMISSIONS = {
    'band.read':        ['owner', 'admin', 'member', 'guest'],
    'band.update':      ['owner'],
    'setlist.read':     ['owner', 'admin', 'member', 'guest'],
    // SETLIST-MEMBER-EDIT (Dec 14): owners and admins always; musicians only when the band's "Who can change setlists"
    // is "Everyone in the band" (bands/{b}.setlistEdit == 'everyone'; missing means owners and admins). See can().
    'setlist.create':   ['owner', 'admin'],
    'setlist.update':   ['owner', 'admin'],
    'setlist.delete':   ['owner', 'admin'],          // with "Everyone", members may also delete setlists they created
    'band.setlistEdit': ['owner', 'admin'],          // change "Who can change setlists"
    'band.payOpen':     ['owner', 'admin'],          // change "Who sees the band's money" (PAY-OPEN-SETTING)
    'notes.own':        ['owner', 'admin', 'member', 'guest'],
    'gig.read':         ['owner', 'admin', 'member', 'guest'],
    'membership.manage':['owner', 'admin'],          // never grants or removes 'owner'
    // GUEST-UI (Dec 13): what the app shows follows these, and these follow the rules (pay, library, proposals and
    // contacts blocks in firestore.rules; test/band-access.unit.test.mjs U-GUEST keeps them in step). A guest (a sub)
    // reads gigs, setlists and chat; the band's pay, its song list edits, rehearsal proposals and contacts are not theirs.
    'pay.read':         ['owner', 'admin', 'member'],
    'library.create':   ['owner', 'admin', 'member'],
    'proposal.read':    ['owner', 'admin', 'member'],
    'proposal.create':  ['owner', 'admin', 'member'],
    'contacts.read':    ['owner', 'admin', 'member'],
    'suggestion.create':['owner', 'admin', 'member'],   // SUB-HELP (Dec 30): Suggest a song (suggestions create)
    'suggestion.vote':  ['owner', 'admin', 'member'],   // a vote on a song suggestion (suggestions update)
    'gigOffer.read':    ['owner', 'admin', 'member'],   // gig offers: see and answer one
    'gigOffer.create':  ['owner', 'admin', 'member'],   // send one (GIG-OFFER-ANY-MEMBER)
    'portrait.own':     ['owner', 'admin', 'member']   // SUB-PHOTO (Dec 29): a new profile photo; the rules refuse a guest's
  };

  // Setlist document fields. The rules file has the same allow-list; a unit test
  // checks that the two lists match.
  var SETLIST_FIELDS = ['id', 'name', 'gd', 'songs', 'created', 'linkedGigId', 'createdBy', 'updatedAt', 'updatedBy'];
  var SETLIST_NAME_MAX = 120;
  var SETLIST_SONGS_MAX = 300;
  var NOTE_TEXT_MAX = 5000;

  // r968 collections that have a band-scoped copy under bands/{bandId}/.
  var BAND_SCOPED_COLLECTIONS = ['setlists', 'events', 'gigdetails', 'gigdebriefs', 'agendas', 'library', 'songdetails', 'pay', 'contacts', 'activity', 'venues', 'flyers', 'gigChanges', 'gigNotices', 'setlistPubs', 'busy', 'importantDates', 'memberContacts', 'suggestions', 'announcements'];

  // "Who can change setlists" (bands/{bandId}.setlistEdit). Missing or anything else: owners and admins.
  var SETLIST_EDIT = { ADMINS: 'admins', EVERYONE: 'everyone' };
  var SETLIST_EDIT_ACTIONS = ['setlist.create', 'setlist.update', 'setlist.delete'];
  function setlistEditOf(band) {
    return band && band.setlistEdit === SETLIST_EDIT.EVERYONE ? SETLIST_EDIT.EVERYONE : SETLIST_EDIT.ADMINS;
  }

 // PAY-OPEN-SETTING (request 433): "Who sees the band's money" (bands/{bandId}.payOpen). Only true opens it: then every
  // musician (role 'member', never a guest) reads the pay log, every part, gig payment terms and debrief payment notes.
  function payOpenOf(band) { return !!(band && band.payOpen === true); }

  var BAND_ID_RE = /^[a-z0-9][a-z0-9-]{1,39}$/;
  var DOC_ID_RE = /^[A-Za-z0-9._-]{1,120}$/;

  /** Stable id for a two-member DM thread: the two member ids sorted, joined by '__'. */
  function dmPairId(a, b) {
    var x = String(a), y = String(b);
    if (!x || !y || x === y || x.indexOf('__') >= 0 || y.indexOf('__') >= 0) throw accessError('invalid-dm', 'A direct message needs two different members');
    return [x, y].sort().join('__');
  }

  function accessError(code, message) {
    var e = new Error(message || code);
    e.code = code;
    return e;
  }

  function isValidBandId(bandId) {
    return typeof bandId === 'string' && BAND_ID_RE.test(bandId);
  }

  function isValidDocId(id) {
    return typeof id === 'string' && DOC_ID_RE.test(id) && id !== '.' && id !== '..';
  }

  function requireBandId(bandId) {
    if (!isValidBandId(bandId)) throw accessError('invalid-band-id', 'Invalid band id: ' + bandId);
    return bandId;
  }

  function requireDocId(id, label) {
    var s = (id === null || typeof id === 'undefined') ? '' : String(id);
    if (!isValidDocId(s)) throw accessError('invalid-id', 'Invalid ' + (label || 'id') + ': ' + s);
    return s;
  }

  // ── Paths ───────────────────────────────────────────────────────────────
  var paths = {
    band: function (bandId) {
      return 'bands/' + requireBandId(bandId);
    },
    membership: function (bandId, uid) {
      return paths.band(bandId) + '/memberships/' + requireDocId(uid, 'uid');
    },
    setlists: function (bandId) {
      return paths.band(bandId) + '/setlists';
    },
    setlist: function (bandId, setlistId) {
      return paths.setlists(bandId) + '/' + requireDocId(setlistId, 'setlist id');
    },
    songNotes: function (bandId, memberId) {
      return paths.band(bandId) + '/members/' + requireDocId(memberId, 'member id') + '/songNotes';
    },
    songNote: function (bandId, memberId, songId) {
      return paths.songNotes(bandId, memberId) + '/' + requireDocId(songId, 'song id');
    },
    // Calendar events and gig details keep r968's shapes (events + gigdetails keyed
    // by event id), scoped to the band, so a later migration is a straight copy.
    events: function (bandId) {
      return paths.band(bandId) + '/events';
    },
    event: function (bandId, eventId) {
      return paths.events(bandId) + '/' + requireDocId(eventId, 'event id');
    },
    gigDetails: function (bandId) {
      return paths.band(bandId) + '/gigdetails';
    },
    gigDetail: function (bandId, eventId) {
      return paths.gigDetails(bandId) + '/' + requireDocId(eventId, 'event id');
    },
    // GCH-2: the booking contact, owners and admins only (musicians and subs can't read it).
    gigPrivates: function (bandId) {
      return paths.band(bandId) + '/gigPrivate';
    },
    gigPrivate: function (bandId, eventId) {
      return paths.gigPrivates(bandId) + '/' + requireDocId(eventId, 'event id');
    },
    // PAY-TERMS / PAY-OPEN-SETTING: a gig's payment terms. Owners and admins; musicians too when the band's money is open.
    gigTermsAll: function (bandId) {
      return paths.band(bandId) + '/gigTerms';
    },
    gigTerms: function (bandId, eventId) {
      return paths.gigTermsAll(bandId) + '/' + requireDocId(eventId, 'event id');
    },
    /** Band copy of one of the r968 calendar collections (see BAND_SCOPED_COLLECTIONS). */
    /** Band roster profile (name, instrument, colour, status) readable by the whole band. */
    rosterMember: function (bandId, memberId) {
      return paths.band(bandId) + '/members/' + requireDocId(memberId, 'member id');
    },
    roster: function (bandId) {
      return paths.band(bandId) + '/members';
    },
    /** Band chat (to: 'band'). */
    bandMessages: function (bandId) {
      return paths.band(bandId) + '/messages';
    },
    bandReactions: function (bandId) {
      return paths.band(bandId) + '/reactions';
    },
    /** Direct messages between two members; readable only by those two. */
    dmMessages: function (bandId, pairId) {
      return paths.band(bandId) + '/dms/' + requireDocId(pairId, 'dm pair id') + '/messages';
    },
    dmReactions: function (bandId, pairId) {
      return paths.band(bandId) + '/dms/' + requireDocId(pairId, 'dm pair id') + '/reactions';
    },
    bandCollection: function (bandId, name) {
      if (BAND_SCOPED_COLLECTIONS.indexOf(name) < 0) throw accessError('invalid-collection', 'Not a band-scoped collection: ' + name);
      return paths.band(bandId) + '/' + name;
    }
  };

  // ── Permissions ─────────────────────────────────────────────────────────
  function isActive(membership) {
    return !!(membership && membership.status === 'active' && ROLES.indexOf(membership.role) >= 0);
  }

  /**
   * can(membership, action, resource?, band?) -> boolean
   * `resource` is the target document when ownership matters
   * (e.g. a member deleting a setlist they created).
   * `band` is the band record ({ setlistEdit }) when the band's settings matter: with "Everyone in the band"
   * a member makes and changes setlists, and deletes the ones they made. Without it, owners and admins only.
   */
  function can(membership, action, resource, band) {
    if (!isActive(membership)) return false;
    var allowed = PERMISSIONS[action];
    if (!allowed) return false;
    if (allowed.indexOf(membership.role) >= 0) return true;
    if (membership.role === 'member' && SETLIST_EDIT_ACTIONS.indexOf(action) >= 0 && setlistEditOf(band) === SETLIST_EDIT.EVERYONE) {
      if (action !== 'setlist.delete') return true;
      return !!(resource && resource.createdBy && resource.createdBy === membership.memberId);
    }
    return false;
  }

  /** Roles an actor may assign to someone else. Nobody can assign 'owner'. */
  function assignableRoles(membership) {
    if (!can(membership, 'membership.manage')) return [];
    return ['admin', 'member', 'guest'];
  }

  // ── Setlist shape ───────────────────────────────────────────────────────
  /**
   * Returns a clean setlist record limited to SETLIST_FIELDS.
   * Accepts the existing app's setlist objects ({id,name,gd,songs,created,linkedGigId}).
   */
  function normalizeSetlist(input) {
    var s = input || {};
    var name = String(s.name == null ? '' : s.name).trim();
    if (!name) throw accessError('invalid-setlist', 'Setlist name is required');
    if (name.length > SETLIST_NAME_MAX) throw accessError('invalid-setlist', 'Setlist name is too long');
    var songs = Array.isArray(s.songs) ? s.songs.slice() : [];
    if (songs.length > SETLIST_SONGS_MAX) throw accessError('invalid-setlist', 'Too many songs');
    var out = { name: name, songs: songs };
    if (s.id != null) out.id = String(s.id);
    if (s.gd != null) out.gd = String(s.gd);
    if (typeof s.created === 'number') out.created = s.created;
    if (s.linkedGigId != null && s.linkedGigId !== '') out.linkedGigId = String(s.linkedGigId);
    if (s.createdBy != null) out.createdBy = String(s.createdBy);
    if (typeof s.updatedAt === 'number') out.updatedAt = s.updatedAt;
    if (s.updatedBy != null) out.updatedBy = String(s.updatedBy);
    return out;
  }

  // ── Session (requires a Firestore compat instance) ──────────────────────
  function docRef(db, path) {
    return db.doc(path);
  }

  function snapData(snap) {
    if (!snap || !snap.exists) return null;
    var d = snap.data() || {};
    var out = {};
    for (var k in d) { if (Object.prototype.hasOwnProperty.call(d, k)) out[k] = d[k]; }
    out.id = snap.id;
    return out;
  }

  function createSession(db, bandId, uid, membership, opts) {
    var now = (opts && typeof opts.now === 'function') ? opts.now : function () { return Date.now(); };
    var memberId = String(membership.memberId);
    function isLeader() { return session.role === 'owner' || session.role === 'admin'; }

    var session = {
      bandId: bandId,
      uid: uid,
      memberId: memberId,
      db: db,
      role: membership.role,
      displayName: membership.displayName || '',
      membership: membership,

      /** The band record's settings ({ setlistEdit }), read when the band opens; setBand() keeps it current. */
      band: (opts && opts.band) || {},
      setBand: function (b) { session.band = { setlistEdit: setlistEditOf(b), payOpen: payOpenOf(b) }; return session.band; },

      can: function (action, resource) { return can(membership, action, resource, session.band); },

      /** Owners/admins: "Who can change setlists" — 'admins' (owners and admins) or 'everyone' (musicians too). */
      setSetlistEdit: function (value) {
        if (value !== SETLIST_EDIT.ADMINS && value !== SETLIST_EDIT.EVERYONE) return Promise.reject(accessError('invalid-setting', 'Unknown setting: ' + value));
        if (!session.can('band.setlistEdit')) return Promise.reject(accessError('permission-denied', 'Only owners and admins change this'));
        return docRef(db, paths.band(bandId)).update({ setlistEdit: value }).then(function () { return session.setBand({ setlistEdit: value }); });
      },

      /** PAY-OPEN-SETTING: owners/admins turn "Bandmates see the band's money" on (true) or off (false). */
      setPayOpen: function (open) {
        if (open !== true && open !== false) return Promise.reject(accessError('invalid-setting', 'payOpen is true or false'));
        if (!session.can('band.payOpen')) return Promise.reject(accessError('permission-denied', 'Only owners and admins change this'));
        return docRef(db, paths.band(bandId)).update({ payOpen: open }).then(function () {
          session.band = { setlistEdit: setlistEditOf(session.band), payOpen: open }; return session.band;
        });
      },

      /**
       * LEAVE-BAND-SELF: this account leaves the band. Membership and roster entry go to 'removed' in one batch;
       * the owner can't leave. Resolves { already: true } when the membership is no longer active.
       */
      leaveBand: function () {
        var mRef = docRef(db, paths.membership(bandId, uid));
        return mRef.get().then(function (snap) {
          var m = snap.exists ? (snap.data() || {}) : null;
          if (!m || m.status !== 'active') return { already: true };
          if (m.role === 'owner') throw accessError('owner-cannot-leave', 'The person who started the band can\u2019t leave it');
          var rRef = docRef(db, paths.rosterMember(bandId, m.memberId));
          return rRef.get().then(function (r) {
            var batch = db.batch();
            batch.update(mRef, { status: 'removed' });
            if (r.exists) batch.set(rRef, { uid: String(uid), role: m.role, status: 'removed' }, { merge: true });
            return batch.commit().then(function () { return { already: false }; });
          });
        });
      },

      /**
       * Owners/admins: change another member's role or status. The membership and the
       * roster profile (which bandmates can read) change together in one batch; the rules
       * refuse either write if they would disagree. Never grants or removes 'owner'.
       */
      setMemberRole: function (targetUid, role, status) {
        var mRef = docRef(db, paths.membership(bandId, targetUid));
        return mRef.get().then(function (snap) {
          if (!snap.exists) throw accessError('not-a-member', 'That person is not in this band');
          var m = snap.data() || {};
          var nextRole = role || m.role;
          var nextStatus = status || m.status;
          var batch = db.batch();
          batch.update(mRef, { role: nextRole, status: nextStatus });
          batch.set(docRef(db, paths.rosterMember(bandId, m.memberId)), { uid: String(targetUid), role: nextRole, status: nextStatus }, { merge: true });
          return batch.commit();
        });
      },

      /**
       * OWNER-HANDOVER (Dec 21): the owner hands the band to an active admin. One batch: the band's ownerUid, the new
       * owner's membership and roster role ('owner'), and the caller's own ('admin'). The rules accept nothing less.
       */
      handOver: function (newOwnerUid) {
        if (session.role !== 'owner') return Promise.reject(accessError('not-owner', 'Only the person who runs the band can hand it over'));
        if (!newOwnerUid || String(newOwnerUid) === String(uid)) return Promise.reject(accessError('bad-target', 'Pick another bandleader'));
        var nRef = docRef(db, paths.membership(bandId, newOwnerUid)), meRef = docRef(db, paths.membership(bandId, uid));
        return Promise.all([nRef.get(), meRef.get()]).then(function (r) {
          var n = r[0].exists ? (r[0].data() || {}) : null, me = r[1].exists ? (r[1].data() || {}) : null;
          if (!n || n.status !== 'active' || n.role !== 'admin') throw accessError('not-admin', 'Make them an Admin first');
          var batch = db.batch();
          batch.update(docRef(db, paths.band(bandId)), { ownerUid: String(newOwnerUid) });
          batch.update(nRef, { role: 'owner' });
          batch.update(meRef, { role: 'admin' });
          batch.set(docRef(db, paths.rosterMember(bandId, n.memberId)), { uid: String(newOwnerUid), role: 'owner', status: 'active' }, { merge: true });
          batch.set(docRef(db, paths.rosterMember(bandId, me.memberId)), { uid: String(uid), role: 'admin', status: 'active' }, { merge: true });
          return batch.commit().then(function () { session.role = 'admin'; });
        });
      },

      /**
       * BAND-CLOSE (Dec 24): the owner deletes the band. One batch: the band's closedAt (serverTime: the caller's
       * FieldValue.serverTimestamp()), unused invitations canceled, every active membership and roster entry to
       * 'removed', the owner's own last.
       * Nobody can open it or join it afterwards; its records are purged within 30 days (migration/purge-closed.mjs).
       * Resolves with how many bandmates were taken out.
       */
      closeBand: function (serverTime) {
        if (session.role !== 'owner') return Promise.reject(accessError('not-owner', 'Only the person who runs the band can delete it'));
        if (!serverTime) return Promise.reject(accessError('no-server-time', 'closeBand needs the server time sentinel'));
        return Promise.all([
          db.collection(paths.band(bandId) + '/memberships').get(),
          db.collection(paths.roster(bandId)).get(),
          db.collection(paths.band(bandId) + '/invites').where('status', '==', 'active').get()
        ]).then(function (r) {
          var roster = {};
          r[1].forEach(function (d) { roster[d.id] = true; });
          var others = [], mine = null;
          r[0].forEach(function (d) {
            var m = d.data() || {};
            if (d.id === String(uid)) mine = m;
            else if (m.status === 'active' && m.role !== 'owner') others.push({ uid: d.id, m: m });
          });
          if (!mine || mine.status !== 'active' || mine.role !== 'owner') throw accessError('not-owner', 'Only the person who runs the band can delete it');
          if (others.length * 2 + r[2].size > 490) throw accessError('too-many', 'Too many members to remove at once');
          var batch = db.batch();
          // Unused invitations are canceled, so a link sent earlier says so instead of offering to join.
          r[2].forEach(function (d) { batch.update(d.ref, { status: 'revoked', revokedBy: String(memberId), revokedAt: now() }); });
          others.forEach(function (o) {
            batch.update(docRef(db, paths.membership(bandId, o.uid)), { status: 'removed' });
            if (roster[o.m.memberId]) batch.set(docRef(db, paths.rosterMember(bandId, o.m.memberId)), { uid: String(o.uid), role: o.m.role, status: 'removed' }, { merge: true });
          });
          batch.update(docRef(db, paths.band(bandId)), { closedAt: serverTime });
          batch.update(docRef(db, paths.membership(bandId, uid)), { status: 'removed' });
          if (roster[mine.memberId]) batch.set(docRef(db, paths.rosterMember(bandId, mine.memberId)), { uid: String(uid), role: 'owner', status: 'removed' }, { merge: true });
          return batch.commit().then(function () { return others.length; });
        });
      },

      setlists: {
        /** Live list ordered by `created`. Returns an unsubscribe function. */
        listen: function (onChange, onError) {
          return db.collection(paths.setlists(bandId)).orderBy('created').onSnapshot(function (qs) {
            var rows = [];
            qs.forEach(function (doc) { rows.push(snapData(doc)); });
            onChange(rows);
          }, onError);
        },
        list: function () {
          return db.collection(paths.setlists(bandId)).orderBy('created').get().then(function (qs) {
            var rows = [];
            qs.forEach(function (doc) { rows.push(snapData(doc)); });
            return rows;
          });
        },
        get: function (setlistId) {
          return docRef(db, paths.setlist(bandId, setlistId)).get().then(snapData);
        },
        /**
         * Create or replace a setlist. New setlists (no createdBy) are stamped
         * with this member; existing ones keep their creator.
         */
        save: function (setlist) {
          var rec = normalizeSetlist(setlist);
          if (!rec.id) rec.id = String(now());
          var isNew = !rec.createdBy;
          if (!session.can(isNew ? 'setlist.create' : 'setlist.update')) {
            return Promise.reject(accessError('permission-denied', 'Your role cannot save setlists'));
          }
          if (isNew) rec.createdBy = memberId;
          if (typeof rec.created !== 'number') rec.created = now();
          rec.updatedAt = now();
          rec.updatedBy = memberId;
          return docRef(db, paths.setlist(bandId, rec.id)).set(rec).then(function () { return rec; });
        },
        remove: function (setlist) {
          var id = (setlist && typeof setlist === 'object') ? setlist.id : setlist;
          var resource = (setlist && typeof setlist === 'object') ? setlist : null;
          if (resource && !session.can('setlist.delete', resource)) {
            return Promise.reject(accessError('permission-denied', 'Your role cannot delete this setlist'));
          }
          return docRef(db, paths.setlist(bandId, id)).delete();
        }
      },

      /**
       * Band gigs: events of type 'gig' plus their gigdetails, from this band only.
       * onChange({ events: [...], details: { [eventId]: {...} } }) fires once both
       * have loaded and on every later change. Returns an unsubscribe function.
       */
      gigs: {
        listen: function (onChange, onError) {
          var events = null, details = null, stopped = false;
          function emit() {
            if (stopped || events === null || details === null) return;
            onChange({ events: events, details: details });
          }
          function fail(err) { if (!stopped && onError) onError(err); }
          var unsubEvents = db.collection(paths.events(bandId)).onSnapshot(function (qs) {
            var rows = [];
            qs.forEach(function (doc) {
              var d = snapData(doc);
              if (d && d.type === 'gig') rows.push(d);
            });
            events = rows;
            emit();
          }, fail);
          var unsubDetails = db.collection(paths.gigDetails(bandId)).onSnapshot(function (qs) {
            var map = {};
            qs.forEach(function (doc) { map[doc.id] = doc.data() || {}; });
            details = map;
            emit();
          }, fail);
          return function () { stopped = true; unsubEvents(); unsubDetails(); };
        }
      },

      /**
       * Whole band calendar for Home and Calendar: every event (any type) ordered by
       * date like r968's listener, plus gigdetails. Rows keep r968's shape
       * (Object.assign({id: docId}, data)). onChange({ rows: [{ docId, event }], details })
       * fires once both have loaded and on every later change.
       */
      calendar: {
        listen: function (onChange, onError) {
          var rows = null, details = null, stopped = false;
          function emit() {
            if (stopped || rows === null || details === null) return;
            onChange({ rows: rows, details: details });
          }
          function fail(err) { if (!stopped && onError) onError(err); }
          var unsubEvents = db.collection(paths.events(bandId)).orderBy('date').onSnapshot(function (qs) {
            var next = [];
            qs.forEach(function (doc) {
              var d = doc.data() || {};
              var ev = { id: doc.id };
              for (var k in d) { if (Object.prototype.hasOwnProperty.call(d, k)) ev[k] = d[k]; }
              next.push({ docId: doc.id, event: ev });
            });
            rows = next;
            emit();
          }, fail);
          // GCH-2: leaders also read gigPrivate and see its booking contact merged into each gig's details.
          // Everyone else never asks for it (the rules refuse them); an older contact still on gigdetails shows
          // until a leader's app moves it (moveBookingContacts).
          var raw = null, priv = isLeader() ? null : {}, terms = isLeader() ? null : {};
          function mergeDetails() {
            if (raw === null || priv === null || terms === null) return;
            var map = {};
            Object.keys(raw).forEach(function (id) {
              var d = {}; for (var k in raw[id]) { if (Object.prototype.hasOwnProperty.call(raw[id], k)) d[k] = raw[id][k]; }
              if (priv[id] && typeof priv[id].contact === 'string') d.contact = priv[id].contact;
              // PAY-TERMS (Dec 24): each gig's payment terms (js/oot-pay-terms.js), from gigTerms; terms a leader saved
              // in gigPrivate before PAY-OPEN-SETTING show until their app moves them (moveGigTerms).
              if (terms[id] && terms[id].terms && typeof terms[id].terms === 'object') d.terms = terms[id].terms;
              else if (priv[id] && priv[id].terms && typeof priv[id].terms === 'object') d.terms = priv[id].terms;
              map[id] = d;
            });
            details = map;
            emit();
          }
          var unsubDetails = db.collection(paths.gigDetails(bandId)).onSnapshot(function (qs) {
            var map = {};
            qs.forEach(function (doc) { map[doc.id] = doc.data() || {}; });
            raw = map;
            mergeDetails();
          }, fail);
          var unsubPriv = function () {};
          if (priv === null) {
            unsubPriv = db.collection(paths.gigPrivates(bandId)).onSnapshot(function (qs) {
              var map = {};
              qs.forEach(function (doc) { map[doc.id] = doc.data() || {}; });
              priv = map;
              mergeDetails();
            }, function () { priv = {}; mergeDetails(); });
          }
          // PAY-OPEN-SETTING: leaders always read the terms; a musician only while the band's money is open, followed
          // live (the band record), so their open gig pages gain or lose the Payment card without a reload.
          var unsubTerms = null, unsubBand = function () {};
          function termsOn() {
            if (unsubTerms || stopped) return;
            unsubTerms = db.collection(paths.gigTermsAll(bandId)).onSnapshot(function (qs) {
              var map = {};
              qs.forEach(function (doc) { map[doc.id] = doc.data() || {}; });
              terms = map;
              mergeDetails();
            }, function () { unsubTerms = null; terms = {}; mergeDetails(); });
          }
          function termsOff() { if (unsubTerms) { unsubTerms(); unsubTerms = null; } if (terms && Object.keys(terms).length) { terms = {}; mergeDetails(); } }
          if (isLeader()) termsOn();
          else if (session.role === 'member') {
            unsubBand = db.doc(paths.band(bandId)).onSnapshot(function (b) {
              if (payOpenOf((b && b.exists && b.data()) || {})) termsOn(); else termsOff();
            }, function () { termsOff(); });
          }
          return function () { stopped = true; unsubEvents(); unsubDetails(); unsubPriv(); unsubBand(); if (unsubTerms) unsubTerms(); };
        }
      },

      /**
       * GCH-2: save a gig's booking contact where only owners and admins can read it, and take it off the
       * band-wide gig record. Resolves when both writes are confirmed.
       */
      saveBookingContact: function (eventId, contact) {
        if (!isLeader()) return Promise.reject(accessError('forbidden', 'Only owners and admins can set the booking contact.'));
        var batch = db.batch();
        batch.set(db.doc(paths.gigPrivate(bandId, eventId)), { contact: String(contact == null ? '' : contact) }, { merge: true });
        batch.set(db.doc(paths.gigDetail(bandId, eventId)), { contact: '' }, { merge: true });
        return batch.commit();
      },

      /**
       * ACCOUNT-DELETE (Dec 21): before leaving, take this member's own private details out of the band: payment
       * handles, private song notes, alert settings, busy times, phone/email/address/birthday (blanked: the rules let a
       * member blank them, not delete them) and portrait. Name, role history and what they added stay with the band.
       * Resolves with how many records changed. Run while still an active member (then leaveBand).
       */
      forgetMe: function () {
        var B = paths.band(bandId), m = memberId, refs = [], sets = [];
        refs.push(db.doc(B + '/payHandles/' + m), db.doc(B + '/members/' + m + '/settings/notifications'));
        return Promise.all([
          db.collection(B + '/members/' + m + '/songNotes').get(),
          db.collection(B + '/busy').where('memberId', '==', m).get(),
          db.doc(B + '/memberContacts/' + m).get().catch(function () { return null; }),   // subs can't read contacts
          db.doc(B + '/members/' + m).get()
        ]).then(function (r) {
          r[0].forEach(function (d) { refs.push(d.ref); });
          r[1].forEach(function (d) { refs.push(d.ref); });
          if (!r[2] || r[2].exists) sets.push([db.doc(B + '/memberContacts/' + m), { ph: '', em: '', addr: '', bday: '', source: 'deleted', updatedBy: m, updatedAt: now() }]);
          var me = r[3].exists ? (r[3].data() || {}) : {};
          if (me.portraitAssetId || me.av) sets.push([r[3].ref, { portraitAssetId: '', av: '' }]);
          var batch = db.batch();
          refs.forEach(function (ref) { batch.delete(ref); });
          sets.forEach(function (x) { batch.set(x[0], x[1], { merge: true }); });
          return batch.commit().then(function () { return refs.length + sets.length; });
        });
      },

      /** GCH-2: a leader's app moves any booking contact still on gigdetails (saved before Dec 21) to gigPrivate. */
      moveBookingContacts: function () {
        if (!isLeader()) return Promise.resolve(0);
        return db.collection(paths.gigDetails(bandId)).get().then(function (qs) {
          var moves = [];
          qs.forEach(function (doc) {
            var d = doc.data() || {};
            if (d.contact != null && d.contact !== '') moves.push({ id: doc.id, contact: d.contact });
          });
          if (!moves.length) return 0;
          var privRefs = moves.map(function (m) { return db.doc(paths.gigPrivate(bandId, m.id)); });
          return Promise.all(privRefs.map(function (r) { return r.get(); })).then(function (snaps) {
            var batch = db.batch();
            moves.forEach(function (m, i) {
              var have = snaps[i].exists ? (snaps[i].data() || {}).contact : undefined;
              // A contact a leader already saved privately wins over the older copy.
              if (typeof have !== 'string' && typeof m.contact === 'string' && m.contact) batch.set(privRefs[i], { contact: m.contact }, { merge: true });
              batch.set(db.doc(paths.gigDetail(bandId, m.id)), { contact: '' }, { merge: true });
            });
            return batch.commit().then(function () { return moves.length; });
          });
        });
      },

      /** PAY-OPEN-SETTING: a leader's app moves payment terms saved in gigPrivate (before Dec 24) to gigTerms. */
      moveGigTerms: function () {
        if (!isLeader()) return Promise.resolve(0);
        return db.collection(paths.gigPrivates(bandId)).get().then(function (qs) {
          var moves = [];
          qs.forEach(function (doc) { var d = doc.data() || {}; if (d.terms && typeof d.terms === 'object') moves.push({ id: doc.id, terms: d.terms, contact: d.contact }); });
          if (!moves.length) return 0;
          var refs = moves.map(function (m) { return db.doc(paths.gigTerms(bandId, m.id)); });
          return Promise.all(refs.map(function (r) { return r.get(); })).then(function (snaps) {
            var batch = db.batch();
            moves.forEach(function (m, i) {
              // Terms a leader already saved in gigTerms win over the older copy.
              if (!(snaps[i].exists && (snaps[i].data() || {}).terms)) batch.set(refs[i], { terms: m.terms });
              // gigPrivate keeps only the booking contact (a whole write, so no FieldValue is needed here).
              batch.set(db.doc(paths.gigPrivate(bandId, m.id)), typeof m.contact === 'string' ? { contact: m.contact } : {});
            });
            return batch.commit().then(function () { return moves.length; });
          });
        });
      },

      /**
       * Band song library and song details for the Songs screen and the setlist
       * song picker. onChange({ songs: [{ docId, data }], details: { [songId]: {...} } })
       * fires once both have loaded and on every later change.
       */
      songs: {
        listen: function (onChange, onError) {
          var songs = null, details = null, stopped = false;
          function emit() {
            if (stopped || songs === null || details === null) return;
            onChange({ songs: songs, details: details });
          }
          function fail(err) { if (!stopped && onError) onError(err); }
          var unsubLib = db.collection(paths.bandCollection(bandId, 'library')).onSnapshot(function (qs) {
            var next = [];
            qs.forEach(function (doc) { next.push({ docId: doc.id, data: doc.data() || {} }); });
            songs = next;
            emit();
          }, fail);
          var unsubDet = db.collection(paths.bandCollection(bandId, 'songdetails')).onSnapshot(function (qs) {
            var map = {};
            qs.forEach(function (doc) { map[doc.id] = doc.data() || {}; });
            details = map;
            emit();
          }, fail);
          return function () { stopped = true; unsubLib(); unsubDet(); };
        }
      },

      /** Personal song notes: always scoped to the signed-in member. */
      notes: {
        get: function (songId) {
          return docRef(db, paths.songNote(bandId, memberId, songId)).get().then(function (snap) {
            var d = snapData(snap);
            return d ? String(d.text || '') : '';
          });
        },
        save: function (songId, text) {
          var t = String(text == null ? '' : text);
          if (t.length > NOTE_TEXT_MAX) return Promise.reject(accessError('invalid-note', 'Note is too long'));
          return docRef(db, paths.songNote(bandId, memberId, songId)).set({ text: t, updatedAt: now() });
        },
        remove: function (songId) {
          return docRef(db, paths.songNote(bandId, memberId, songId)).delete();
        },
        listen: function (onChange, onError) {
          return db.collection(paths.songNotes(bandId, memberId)).onSnapshot(function (qs) {
            var map = {};
            qs.forEach(function (doc) { map[doc.id] = String((doc.data() || {}).text || ''); });
            onChange(map);
          }, onError);
        }
      }
    };
    return session;
  }

  /**
   * openBand(db, { bandId, uid }) -> Promise<session>
   * Loads the signed-in member's membership for `bandId`.
   * Rejects with code 'not-signed-in', 'not-a-member' or 'membership-inactive'.
   */
  function openBand(db, opts) {
    opts = opts || {};
    if (!db || typeof db.doc !== 'function') return Promise.reject(accessError('no-db', 'A Firestore instance is required'));
    if (!opts.uid) return Promise.reject(accessError('not-signed-in', 'Sign in to open a band'));
    var bandId;
    try { bandId = requireBandId(opts.bandId); } catch (e) { return Promise.reject(e); }
    var uid = String(opts.uid);
    // FAST-OPEN: copyFirst (opening the app) reads this device's own copy first and asks the server behind it, so Home
    // doesn't wait. A role changed meanwhile is taken up here; a membership that ended is watched by the app.
    var sess = null, late = [];
    var fresh = function (fn) { return function (s) { if (!s.exists) return; if (sess) fn(s.data() || {}); else late.push(function () { fn(s.data() || {}); }); }; };
    var read = function (ref, after) {
      if (!opts.copyFirst) return ref.get();
      return ref.get({ source: 'cache' }).then(function (s) {
        if (!s.exists) return ref.get();
        if (after) ref.get({ source: 'server' }).then(after, function () {});
        return s;
      }, function () { return ref.get(); });
    };
    return read(docRef(db, paths.membership(bandId, uid)), fresh(function (d) { sess.role = d.role; sess.displayName = d.displayName || ''; Object.assign(sess.membership, d); })).then(function (snap) {
      if (!snap.exists) throw accessError('not-a-member', 'You are not a member of this band');
      var m = snap.data() || {};
      if (!isActive(m)) throw accessError('membership-inactive', 'Your membership in this band is not active');
      // The band's settings (who can change setlists). If they can't be read, the safe default: owners and admins.
      return read(docRef(db, paths.band(bandId)), fresh(function (d) { sess.setBand(d); })).then(function (b) {
        var d = (b && b.exists && b.data()) || {};
        return { setlistEdit: setlistEditOf(d), payOpen: payOpenOf(d) };
      }, function () { return { setlistEdit: SETLIST_EDIT.ADMINS, payOpen: false }; }).then(function (band) {
        sess = createSession(db, bandId, uid, m, Object.assign({}, opts, { band: band }));
        late.forEach(function (fn) { fn(); });
        return sess;
      });
    });
  }

  return {
    VERSION: VERSION,
    ROLES: ROLES.slice(),
    MEMBERSHIP_STATUSES: MEMBERSHIP_STATUSES.slice(),
    PERMISSIONS: PERMISSIONS,
    SETLIST_FIELDS: SETLIST_FIELDS.slice(),
    BAND_SCOPED_COLLECTIONS: BAND_SCOPED_COLLECTIONS.slice(),
    SETLIST_EDIT: SETLIST_EDIT,
    setlistEditOf: setlistEditOf,
    payOpenOf: payOpenOf,
    LIMITS: { SETLIST_NAME_MAX: SETLIST_NAME_MAX, SETLIST_SONGS_MAX: SETLIST_SONGS_MAX, NOTE_TEXT_MAX: NOTE_TEXT_MAX },
    paths: paths,
    dmPairId: dmPairId,
    isValidBandId: isValidBandId,
    can: can,
    assignableRoles: assignableRoles,
    normalizeSetlist: normalizeSetlist,
    openBand: openBand
  };
});
