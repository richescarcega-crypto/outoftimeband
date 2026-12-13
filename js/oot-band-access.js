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
    'band.setlistSetting': ['owner', 'admin'],      // the "Let everyone edit setlists" switch
    'setlist.read':     ['owner', 'admin', 'member', 'guest'],
    // SETLIST-MEMBER-EDIT: musicians (role member) also create, edit and delete their own setlists while the band's
    // MEMBERS_EDIT_SETLISTS setting is true (see can()). Off or never set: leaders only.
    'setlist.create':   ['owner', 'admin'],
    'setlist.update':   ['owner', 'admin'],
    'setlist.delete':   ['owner', 'admin'],
    'notes.own':        ['owner', 'admin', 'member', 'guest'],
    'gig.read':         ['owner', 'admin', 'member', 'guest'],
    'membership.manage':['owner', 'admin']           // never grants or removes 'owner'
  };

  // Setlist document fields. The rules file has the same allow-list; a unit test
  // checks that the two lists match.
  var SETLIST_FIELDS = ['id', 'name', 'gd', 'songs', 'created', 'linkedGigId', 'createdBy', 'updatedAt', 'updatedBy'];
  // Band document field for the "Let everyone edit setlists" switch (bands/{bandId}.membersEditSetlists).
  var MEMBERS_EDIT_SETLISTS = 'membersEditSetlists';
  var SETLIST_NAME_MAX = 120;
  var SETLIST_SONGS_MAX = 300;
  var NOTE_TEXT_MAX = 5000;

  // r968 collections that have a band-scoped copy under bands/{bandId}/.
  var BAND_SCOPED_COLLECTIONS = ['setlists', 'events', 'gigdetails', 'gigdebriefs', 'agendas', 'library', 'songdetails', 'pay', 'contacts', 'activity', 'venues', 'flyers', 'gigChanges', 'gigNotices', 'setlistPubs', 'busy', 'importantDates', 'memberContacts', 'suggestions', 'announcements'];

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

  /** True when the band document lets musicians edit setlists. A band with no setting stored: false. */
  function membersEditSetlists(band) {
    return !!(band && band[MEMBERS_EDIT_SETLISTS] === true);
  }

  /**
   * can(membership, action, resource?, band?) -> boolean
   * `resource` is the target document when ownership matters
   * (e.g. a member deleting a setlist they created). `band` is the band document
   * (its settings); without it, settings count as off.
   */
  function can(membership, action, resource, band) {
    if (!isActive(membership)) return false;
    var allowed = PERMISSIONS[action];
    if (!allowed) return false;
    if (allowed.indexOf(membership.role) >= 0) return true;
    if (membership.role === 'member' && membersEditSetlists(band)) {
      if (action === 'setlist.create' || action === 'setlist.update') return true;
      if (action === 'setlist.delete') return !!(resource && resource.createdBy && resource.createdBy === membership.memberId);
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

    var session = {
      bandId: bandId,
      uid: uid,
      memberId: memberId,
      db: db,
      role: membership.role,
      displayName: membership.displayName || '',
      membership: membership,
      // The band document's settings this phone last saw (the screen keeps it live: setBand).
      band: {},
      setBand: function (data) { session.band = data || {}; },

      can: function (action, resource) { return can(membership, action, resource, session.band); },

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
    // The band document (its settings) is read alongside; if it can't be read, settings count as off.
    var bandDoc = Promise.resolve().then(function () { return docRef(db, paths.band(bandId)).get(); }).then(function (snap) { return snap && snap.exists ? (snap.data() || {}) : {}; }, function () { return {}; });
    return docRef(db, paths.membership(bandId, uid)).get().then(function (snap) {
      if (!snap.exists) throw accessError('not-a-member', 'You are not a member of this band');
      var m = snap.data() || {};
      if (!isActive(m)) throw accessError('membership-inactive', 'Your membership in this band is not active');
      return bandDoc.then(function (band) {
        var session = createSession(db, bandId, uid, m, opts);
        session.setBand(band);
        return session;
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
    LIMITS: { SETLIST_NAME_MAX: SETLIST_NAME_MAX, SETLIST_SONGS_MAX: SETLIST_SONGS_MAX, NOTE_TEXT_MAX: NOTE_TEXT_MAX },
    paths: paths,
    dmPairId: dmPairId,
    isValidBandId: isValidBandId,
    MEMBERS_EDIT_SETLISTS: MEMBERS_EDIT_SETLISTS,
    membersEditSetlists: membersEditSetlists,
    can: can,
    assignableRoles: assignableRoles,
    normalizeSetlist: normalizeSetlist,
    openBand: openBand
  };
});
