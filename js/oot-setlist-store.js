/**
 * OOT_SETLIST_STORE — the single data path for the Setlists screen.
 *
 * Two modes:
 *   legacy  (default, r968 format)  top-level `setlists/{id}`; reads and writes are
 *                                   byte-for-byte what r968 did (orderBy('created'),
 *                                   doc(String(id)).set(sl), doc(id).delete()).
 *   band    (private workspace)     `bands/{bandId}/setlists/{id}` through
 *                                   OOT_BAND_ACCESS, enforced by Firestore rules.
 *
 * Mode selection is fail-closed:
 *   - No config at all          -> legacy (what r968 does today).
 *   - Config present            -> must be a valid band config. Any problem (unknown
 *                                  mode, bad band id, signed out, not a member, a denied
 *                                  read or write) surfaces as an error. A band-mode
 *                                  store never creates a reference to the legacy
 *                                  `setlists` collection, so it cannot fall back.
 *
 * Saves resolve only after Firestore acknowledges the write and reject on failure,
 * so the screen can report success honestly.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.OOT_SETLIST_STORE = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var LEGACY_COLLECTION = 'setlists';

  function storeError(code, message, cause) {
    var e = new Error(message || code);
    e.code = code;
    if (cause) e.cause = cause;
    return e;
  }

  // Same row shape r968 built: Object.assign({id: doc.id}, doc.data()).
  // A stored `id` field (r968 writes numeric ids) wins over the document key,
  // so re-saving a legacy setlist writes back exactly what was read.
  function legacyRowsFromSnapshot(qs) {
    var rows = [];
    qs.forEach(function (doc) {
      var d = doc.data() || {};
      var row = { id: doc.id };
      for (var k in d) { if (Object.prototype.hasOwnProperty.call(d, k)) row[k] = d[k]; }
      rows.push(row);
    });
    return rows;
  }

  /** Normalize window.OOT_DATA_CONFIG.setlists into { mode, bandId } or throw. */
  function resolveMode(config) {
    if (config == null) return { mode: 'legacy' };
    var c = config.setlists != null ? config.setlists : config;
    if (!c || typeof c !== 'object') throw storeError('invalid-config', 'Setlist storage config is invalid');
    if (c.mode === 'legacy') return { mode: 'legacy' };
    if (c.mode !== 'band') throw storeError('invalid-config', 'Unknown setlist storage mode: ' + c.mode);
    if (typeof c.bandId !== 'string' || !c.bandId) throw storeError('invalid-config', 'Private band mode needs a bandId');
    return { mode: 'band', bandId: c.bandId };
  }

  // ── Legacy (r968) store ────────────────────────────────────────────────
  function createLegacyStore(db) {
    var lastRows = [];
    return {
      mode: 'legacy',
      bandId: null,
      ready: Promise.resolve(),
      lastRows: function () { return lastRows; },
      can: function () { return true; },
      listen: function (onRows, onError) {
        return db.collection(LEGACY_COLLECTION).orderBy('created').onSnapshot(function (qs) {
          lastRows = legacyRowsFromSnapshot(qs);
          onRows(lastRows);
        }, function (err) {
          if (onError) onError(storeError('read-failed', 'Could not load setlists', err));
        });
      },
      save: function (sl) {
        if (!sl || sl.id == null) return Promise.reject(storeError('invalid-setlist', 'Setlist has no id'));
        return db.collection(LEGACY_COLLECTION).doc(String(sl.id)).set(sl).then(function () { return sl; }, function (err) {
          throw storeError('save-failed', 'Could not save setlist', err);
        });
      },
      remove: function (id) {
        return db.collection(LEGACY_COLLECTION).doc(String(id)).delete().catch(function (err) {
          throw storeError('delete-failed', 'Could not delete setlist', err);
        });
      }
    };
  }

  // ── Private band store ────────────────────────────────────────────────
  function createBandStore(db, bandId, opts) {
    var access = opts.bandAccess;
    var lastRows = [];
    var session = null;

    var ready = Promise.resolve().then(function () {
      if (!access || typeof access.openBand !== 'function') {
        throw storeError('no-band-access', 'Band access module is not loaded');
      }
      if (typeof opts.getUid !== 'function') throw storeError('not-signed-in', 'Sign in to open your band');
      return opts.getUid();
    }).then(function (uid) {
      if (!uid) throw storeError('not-signed-in', 'Sign in to open your band');
      return access.openBand(db, { bandId: bandId, uid: uid, copyFirst: true });
    }).then(function (s) {
      session = s;
      return s;
    }, function (err) {
      if (err && err.code && /^(not-signed-in|not-a-member|membership-inactive|invalid-band-id|no-band-access)$/.test(err.code)) throw err;
      throw storeError('band-unavailable', 'Could not open your band', err);
    });
    // Avoid unhandled-rejection noise; callers observe failures via listen/save.
    ready.catch(function () {});

    return {
      mode: 'band',
      bandId: bandId,
      ready: ready,
      session: function () { return session; },
      lastRows: function () { return lastRows; },
      can: function (action, resource) { return !!(session && session.can(action, resource)); },
      listen: function (onRows, onError) {
        var unsub = null;
        var cancelled = false;
        ready.then(function (s) {
          if (cancelled) return;
          unsub = s.setlists.listen(function (rows) {
            lastRows = rows;
            onRows(rows);
          }, function (err) {
            if (onError) onError(storeError('read-failed', 'Could not load your band\'s setlists', err));
          });
        }, function (err) {
          if (!cancelled && onError) onError(err);
        });
        return function () { cancelled = true; if (unsub) unsub(); };
      },
      save: function (sl) {
        return ready.then(function (s) {
          return s.setlists.save(sl);
        }).then(function (saved) {
          // Carry workspace stamps back onto the screen's object so later saves keep the creator.
          if (sl && saved) {
            if (sl.id == null) sl.id = saved.id;
            sl.createdBy = saved.createdBy;
            sl.created = saved.created;
          }
          return saved;
        }, function (err) {
          if (err && err.code === 'save-failed') throw err;
          throw storeError('save-failed', 'Could not save setlist', err);
        });
      },
      remove: function (id) {
        return ready.then(function (s) {
          return s.setlists.remove(id);
        }).catch(function (err) {
          throw storeError('delete-failed', 'Could not delete setlist', err);
        });
      }
    };
  }

  /**
   * create({ db, config, bandAccess, getUid }) -> store
   * Throws only for programmer errors (no db). Config problems produce a store
   * whose reads and writes fail, so the screen can show the error.
   */
  function create(opts) {
    opts = opts || {};
    if (!opts.db) throw storeError('no-db', 'A Firestore instance is required');
    var resolved;
    try {
      resolved = resolveMode(opts.config);
    } catch (err) {
      return createFailedStore(err);
    }
    if (resolved.mode === 'legacy') return createLegacyStore(opts.db);
    return createBandStore(opts.db, resolved.bandId, opts);
  }

  function createFailedStore(err) {
    var failed = Promise.reject(err);
    failed.catch(function () {});
    return {
      mode: 'invalid',
      bandId: null,
      ready: failed,
      lastRows: function () { return []; },
      can: function () { return false; },
      listen: function (onRows, onError) { if (onError) setTimeout(function () { onError(err); }, 0); return function () {}; },
      save: function () { return Promise.reject(err); },
      remove: function () { return Promise.reject(err); }
    };
  }

  /** Short, user-facing explanation for an error from this store. */
  function describeError(err) {
    var code = err && err.code;
    var cause = err && err.cause;
    var causeCode = cause && cause.code;
    if (code === 'not-signed-in') return 'Sign in to use your band\'s setlists.';
    if (code === 'not-a-member') return 'You are not a member of this band.';
    if (code === 'membership-inactive') return 'Your band membership is not active.';
    if (code === 'invalid-config' || code === 'invalid-band-id') return 'Setlist storage is not set up correctly.';
    if (code === 'no-band-access') return 'Band access is not available in this build.';
    if (causeCode === 'permission-denied' || code === 'permission-denied') return 'You don\'t have permission to change this setlist.';
    if (causeCode === 'unavailable') return 'No connection. Check your signal and try again.';
    if (code === 'invalid-setlist' || (cause && cause.code === 'invalid-setlist')) return (cause && cause.message) || 'This setlist could not be saved.';
    if (code === 'read-failed') return 'Could not load setlists.';
    if (code === 'delete-failed') return 'Could not delete the setlist.';
    return 'Could not save the setlist.';
  }

  return {
    LEGACY_COLLECTION: LEGACY_COLLECTION,
    resolveMode: resolveMode,
    create: create,
    describeError: describeError
  };
});
