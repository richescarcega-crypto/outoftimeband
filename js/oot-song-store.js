/**
 * OOT_SONG_STORE — song data shared by the Songs screen and the Setlists song picker:
 * the song library, song details (key, BPM, length, links, band notes) and the
 * signed-in musician's personal song notes.
 *
 * Two modes, chosen the same way as OOT_SETLIST_STORE / OOT_GIG_STORE:
 *   legacy  (no config, r968)   the app keeps r968's own listeners, writes and the
 *                               one-time 83-song seed. This module supplies the
 *                               shared rules (doc → song row, details overlay, seed
 *                               decision, setlist usage) so both modes behave alike.
 *   band    (private workspace) listens to bands/{bandId}/library and songdetails and
 *                               to the member's own songNotes through the band
 *                               session. Never seeds and is never given the shared
 *                               collections. Until loaded it reports 'loading' with an
 *                               empty library.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.OOT_SONG_STORE = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function songError(code, message, cause) {
    var e = new Error(message || code);
    e.code = code;
    if (cause) e.cause = cause;
    return e;
  }

  function resolveMode(config) {
    if (config == null) return { mode: 'legacy' };
    var c = config.songs != null ? config.songs : (config.setlists != null ? config.setlists : config);
    if (!c || typeof c !== 'object') throw songError('invalid-config', 'Song storage config is invalid');
    if (c.mode === 'legacy') return { mode: 'legacy' };
    if (c.mode !== 'band') throw songError('invalid-config', 'Unknown song storage mode: ' + c.mode);
    if (typeof c.bandId !== 'string' || !c.bandId) throw songError('invalid-config', 'Private band mode needs a bandId');
    return { mode: 'band', bandId: c.bandId };
  }

  // ── Shared rules (same as r968's listenLibrary / listenSongDetails) ────
  /** One library row from a stored doc. Numeric doc ids become numbers, as in r968. */
  function songFromDoc(docId, data) {
    var d = {};
    var src = data || {};
    for (var k in src) { if (Object.prototype.hasOwnProperty.call(src, k)) d[k] = src[k]; }
    var idNum = parseInt(docId, 10);
    d.id = (!isNaN(idNum) && String(idNum) === docId) ? idNum : (d.id || docId);
    return d;
  }

  /** Copy key/BPM/length/vocal/keys from song details onto library rows (r968 overlay). */
  function overlayDetails(library, details) {
    Object.keys(details || {}).forEach(function (sid) {
      var libS = null;
      for (var i = 0; i < library.length; i++) { if (String(library[i].id) === sid) { libS = library[i]; break; } }
      if (!libS) return;
      var d = details[sid] || {};
      if (d.dur) libS.dur = d.dur;
      if (d.key) libS.key = d.key;
      if (d.bpm) libS.bpm = d.bpm;
      if (d.vocal) libS.vocal = d.vocal;
      if (d.keys !== undefined) libS.keys = d.keys;
    });
    return library;
  }

  function buildLibrary(docs, details) {
    return overlayDetails((docs || []).map(function (r) { return songFromDoc(r.docId, r.data); }), details);
  }

  /** r968 seeds the shared library once when it is empty. Private bands never seed. */
  function shouldSeed(mode, libraryIsEmpty, alreadySeededOnDevice) {
    return mode === 'legacy' && !!libraryIsEmpty && !alreadySeededOnDevice;
  }

  /** Setlists that include a library song (by libId). Used by the delete confirmation. */
  function setlistsUsingSong(setlists, songId) {
    var key = String(songId);
    return (setlists || []).filter(function (sl) {
      return (sl && sl.songs || []).some(function (sg) { return sg && sg.libId != null && String(sg.libId) === key; });
    });
  }

  /** Accurate wording for "Delete from library": setlists keep their own copy. */
  function deleteMessage(title, setlistCount) {
    var t = '“' + (title || 'this song') + '”';
    if (!setlistCount) return 'Delete ' + t + ' from the song library? No setlists include it.';
    return 'Delete ' + t + ' from the song library? ' + setlistCount + ' setlist' + (setlistCount === 1 ? ' includes' : 's include') +
      ' it and will keep ' + (setlistCount === 1 ? 'its' : 'their') + ' copy (title, key and length as added).';
  }

  // ── Stores ─────────────────────────────────────────────────────────────
  function createLegacyStore() {
    return {
      mode: 'legacy',
      bandId: null,
      status: function () { return 'ready'; },
      error: function () { return null; },
      // r968's own listeners own the data in legacy mode.
      library: function () { return null; },
      details: function () { return null; },
      myNotes: function () { return null; },
      listen: function () { return function () {}; },
      saveMyNote: function () { return Promise.reject(songError('legacy-mode', 'Use the r968 note path in legacy mode')); },
      dispose: function () {}
    };
  }

  function createBandStore(bandId, getSession) {
    var docs = [];
    var details = {};
    var notes = {};
    var state = 'loading';
    var lastError = null;
    var disposed = false;
    var unsubs = [];
    var listeners = [];
    var session = null;
    var gotSongs = false, gotNotes = false;

    function notify() {
      if (disposed) return;
      listeners.slice().forEach(function (fn) { try { fn(); } catch (e) {} });
    }
    function fail(err) {
      if (disposed) return;
      docs = []; details = {}; notes = {};
      state = 'error';
      lastError = err;
      notify();
    }
    function maybeReady() {
      if (gotSongs && gotNotes) { state = 'ready'; lastError = null; }
      notify();
    }

    var ready = Promise.resolve().then(function () {
      if (typeof getSession !== 'function') throw songError('no-session', 'Band session is not available');
      return getSession();
    }).then(function (s) {
      if (disposed) return null;
      if (!s || !s.songs || !s.notes || s.bandId !== bandId) throw songError('no-session', 'Band session is not available');
      session = s;
      unsubs.push(s.songs.listen(function (data) {
        if (disposed) return;
        docs = data.songs || [];
        details = data.details || {};
        gotSongs = true;
        maybeReady();
      }, function (err) { fail(songError('read-failed', 'Could not load your band\'s songs', err)); }));
      unsubs.push(s.notes.listen(function (map) {
        if (disposed) return;
        notes = map || {};
        gotNotes = true;
        maybeReady();
      }, function (err) { fail(songError('read-failed', 'Could not load your notes', err)); }));
      return s;
    });
    ready.catch(function (err) { fail(err); });

    return {
      mode: 'band',
      bandId: bandId,
      ready: ready,
      status: function () { return state; },
      error: function () { return lastError; },
      library: function () { return buildLibrary(docs, details); },
      details: function () { return details; },
      myNotes: function () { return notes; },
      listen: function (fn) {
        listeners.push(fn);
        return function () { listeners = listeners.filter(function (x) { return x !== fn; }); };
      },
      /** Personal note for the signed-in member only (bands/{b}/members/{me}/songNotes). */
      saveMyNote: function (songId, text) {
        return ready.then(function (s) {
          if (!s || disposed) throw songError('no-session', 'Band session is not available');
          return s.notes.save(String(songId), text);
        });
      },
      dispose: function () {
        disposed = true;
        docs = []; details = {}; notes = {};
        listeners = [];
        unsubs.forEach(function (u) { try { u(); } catch (e) {} });
        unsubs = [];
      }
    };
  }

  function createFailedStore(err) {
    return {
      mode: 'invalid',
      bandId: null,
      status: function () { return 'error'; },
      error: function () { return err; },
      library: function () { return []; },
      details: function () { return {}; },
      myNotes: function () { return {}; },
      listen: function () { return function () {}; },
      saveMyNote: function () { return Promise.reject(err); },
      dispose: function () {}
    };
  }

  /** create({ config, getSession }) -> store. Band mode only uses `getSession`. */
  function create(opts) {
    opts = opts || {};
    var resolved;
    try { resolved = resolveMode(opts.config); } catch (err) { return createFailedStore(err); }
    if (resolved.mode === 'legacy') return createLegacyStore();
    return createBandStore(resolved.bandId, opts.getSession);
  }

  return {
    resolveMode: resolveMode,
    create: create,
    songFromDoc: songFromDoc,
    overlayDetails: overlayDetails,
    buildLibrary: buildLibrary,
    shouldSeed: shouldSeed,
    setlistsUsingSong: setlistsUsingSong,
    deleteMessage: deleteMessage
  };
});
