/**
 * OOT_GIG_STORE — the gig data the Setlists screen shows: the linked-gig label on
 * each setlist, the LINKED GIG picker, and the "Upcoming gig needs a setlist" banner.
 *
 * Two modes, chosen the same way as OOT_SETLIST_STORE:
 *   legacy  (no config, r968)   reads the app's existing in-memory `events` and
 *                               `gigDetails` (loaded by r968's own listeners), with
 *                               r968's exact lookup and label rules.
 *   band    (private workspace) listens to bands/{bandId}/events (all types, for
 *                               Home and Calendar) and bands/{bandId}/gigdetails
 *                               through the band session.
 *                               A band store is never given the legacy getters, so it
 *                               cannot show the shared gig list; until the band's gigs
 *                               load (or if they fail) it reports loading/error and
 *                               an empty list.
 *
 * Labels (identical to r968):
 *   linked  = [title || 'Gig', venue, city, formatDate(date)]
 *   picker  = [date, title || 'Gig', venue]
 *   banner  = [date, title || 'Gig', venue, city]
 *   venue   = gigdetails.venue || event.note
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.OOT_GIG_STORE = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function gigError(code, message, cause) {
    var e = new Error(message || code);
    e.code = code;
    if (cause) e.cause = cause;
    return e;
  }

  function resolveMode(config) {
    if (config == null) return { mode: 'legacy' };
    var c = config.gigs != null ? config.gigs : (config.setlists != null ? config.setlists : config);
    if (!c || typeof c !== 'object') throw gigError('invalid-config', 'Gig storage config is invalid');
    if (c.mode === 'legacy') return { mode: 'legacy' };
    if (c.mode !== 'band') throw gigError('invalid-config', 'Unknown gig storage mode: ' + c.mode);
    if (typeof c.bandId !== 'string' || !c.bandId) throw gigError('invalid-config', 'Private band mode needs a bandId');
    return { mode: 'band', bandId: c.bandId };
  }

  // ── Pure helpers ─────────────────────────────────────────────────────
  /** One gig view from an r968-shaped event and its gigdetails record. */
  function buildGig(ev, det) {
    det = det || {};
    return {
      id: String(ev.id),
      date: ev.date || '',
      title: ev.title || '',
      venue: det.venue || ev.note || '',
      city: det.city || '',
      event: ev,
      details: det
    };
  }

  function gigsFrom(events, details) {
    var out = [];
    (events || []).forEach(function (ev) {
      if (!ev || ev.type !== 'gig') return;
      out.push(buildGig(ev, (details && details[String(ev.id)]) || {}));
    });
    return out;
  }

  function dateSortValue(g) {
    var t = g && g.date ? new Date(g.date + 'T00:00:00').getTime() : 0;
    return isNaN(t) ? 0 : t;
  }

  /** r968 picker order: newest date first, then title. */
  function sortForPicker(gigs) {
    return (gigs || []).slice().sort(function (a, b) {
      var da = dateSortValue(a), db = dateSortValue(b);
      if (da !== db) return db - da;
      return String(a.title || '').localeCompare(String(b.title || ''));
    });
  }

  /** r968 order for the banner and the create dialog: soonest first, then title. */
  function sortSoonestFirst(gigs) {
    return (gigs || []).slice().sort(function (a, b) {
      var da = dateSortValue(a), db = dateSortValue(b);
      if (da !== db) return da - db;
      return String(a.title || '').localeCompare(String(b.title || ''));
    });
  }

  /** True when a setlist is simply named after its gig: the gig's title, or (older setlists) "<title> · <date>".
   *  Compared trimmed and case-insensitive, against the live gig, so renaming the gig ends the match. */
  function nameIsGigTitle(name, gig, formatDate) {
    var norm = function (x) { return String(x == null ? '' : x).trim().replace(/\s+/g, ' ').toLowerCase(); };
    var t = norm(gig && gig.title), n = norm(name);
    if (!t || !n) return false;
    if (n === t) return true;
    if (!gig.date) return false;
    var date = typeof formatDate === 'function' ? formatDate(gig.date) : gig.date;
    return n === t + ' · ' + norm(date) || n === t + ' · ' + norm(gig.date);
  }
  /** The setlist header's gig line. Given the setlist's name and it repeats the gig title, the title is not said twice:
   *  "Gig · venue · city · date". */
  function linkedLabel(gig, formatDate, setlistName) {
    if (!gig) return '';
    var date = gig.date ? (typeof formatDate === 'function' ? formatDate(gig.date) : gig.date) : '';
    var first = nameIsGigTitle(setlistName, gig, formatDate) ? 'Gig' : (gig.title || 'Gig');
    // SETLIST-SUB-CUT (Dec 24): a gig named after its venue ("Friday at Pier Street Hall") doesn't say the venue twice.
    var venue = gig.venue && first !== 'Gig' && String(first).toLowerCase().indexOf(String(gig.venue).trim().toLowerCase()) >= 0 ? '' : gig.venue;
    return [first, venue, gig.city, date].filter(Boolean).join(' · ');
  }
  // GIG-DATE-WORDS (content audit, Dec 24): the app passes its date words (formatDate: "Sat, Dec 19"); without one the
  // label keeps the stored date, as before.
  function fmtDate(gig, formatDate) { return gig.date ? (typeof formatDate === 'function' ? (formatDate(gig.date) || gig.date) : gig.date) : ''; }
  function pickerLabel(gig, formatDate) {
    if (!gig) return '';
    return [fmtDate(gig, formatDate), gig.title || 'Gig', gig.venue || ''].filter(Boolean).join(' · ');
  }
  function bannerLabel(gig, formatDate) {
    if (!gig) return 'Gig';
    return [fmtDate(gig, formatDate), gig.title || 'Gig', gig.venue || '', gig.city || ''].filter(Boolean).join(' · ');
  }

  /** Upcoming gigs (date >= todayKey or undated) with no setlist linked, soonest first. */
  function upcomingUnlinked(gigs, setlists, todayKey) {
    var linked = {};
    (setlists || []).forEach(function (sl) { if (sl && sl.linkedGigId) linked[String(sl.linkedGigId)] = true; });
    return sortSoonestFirst(sortForPicker(gigs).filter(function (g) {
      if (g.date && g.date < todayKey) return false;
      return !linked[g.id];
    }));
  }

  // ── Stores ───────────────────────────────────────────────────────────
  function createLegacyStore(legacy) {
    var getEvents = legacy && legacy.getEvents;
    var getDetails = legacy && legacy.getGigDetails;
    function allEvents() { return (typeof getEvents === 'function' ? getEvents() : null) || []; }
    function detailsMap() { return (typeof getDetails === 'function' ? getDetails() : null) || {}; }
    function list() { return gigsFrom(allEvents(), detailsMap()); }
    return {
      mode: 'legacy',
      bandId: null,
      status: function () { return 'ready'; },
      allEvents: allEvents,
      allEventRows: function () { return allEvents().map(function (ev) { return { docId: String(ev.id), event: ev }; }); },
      detailsMap: detailsMap,
      error: function () { return null; },
      list: list,
      get: function (id) {
        var key = String(id || '');
        if (!key) return null;
        var hits = list().filter(function (g) { return g.id === key; });
        return hits[0] || null;
      },
      // r968 did not re-render setlists when gigs changed; keep that.
      listen: function () { return function () {}; },
      dispose: function () {}
    };
  }

  function createBandStore(bandId, getSession) {
    var gigs = [];
    var rows = [];
    var details = {};
    var state = 'loading';
    var lastError = null;
    var disposed = false;
    var unsub = null;
    var listeners = [];

    function notify() {
      if (disposed) return;
      listeners.slice().forEach(function (fn) { try { fn(); } catch (e) {} });
    }

    Promise.resolve().then(function () {
      if (typeof getSession !== 'function') throw gigError('no-session', 'Band session is not available');
      return getSession();
    }).then(function (session) {
      if (disposed) return;
      if (!session || !session.calendar || session.bandId !== bandId) throw gigError('no-session', 'Band session is not available');
      unsub = session.calendar.listen(function (data) {
        if (disposed) return;
        rows = data.rows || [];
        details = data.details || {};
        gigs = gigsFrom(rows.map(function (r) { return r.event; }), details);
        state = 'ready';
        lastError = null;
        notify();
      }, function (err) {
        if (disposed) return;
        gigs = []; rows = []; details = {};
        state = 'error';
        lastError = gigError('read-failed', 'Could not load your band\'s gigs', err);
        notify();
      });
    }).catch(function (err) {
      if (disposed) return;
      gigs = []; rows = []; details = {};
      state = 'error';
      lastError = err;
      notify();
    });

    return {
      mode: 'band',
      bandId: bandId,
      status: function () { return state; },
      error: function () { return lastError; },
      /** Every band event (any type), r968 shape, ordered by date. */
      allEvents: function () { return rows.map(function (r) { return r.event; }); },
      allEventRows: function () { return rows.slice(); },
      detailsMap: function () { return details; },
      list: function () { return gigs.slice(); },
      get: function (id) {
        var key = String(id || '');
        if (!key) return null;
        for (var i = 0; i < gigs.length; i++) { if (gigs[i].id === key) return gigs[i]; }
        return null;
      },
      listen: function (fn) {
        listeners.push(fn);
        return function () { listeners = listeners.filter(function (x) { return x !== fn; }); };
      },
      dispose: function () {
        disposed = true;
        gigs = []; rows = []; details = {};
        listeners = [];
        if (unsub) { try { unsub(); } catch (e) {} }
      }
    };
  }

  function createFailedStore(err) {
    return {
      mode: 'invalid',
      bandId: null,
      status: function () { return 'error'; },
      error: function () { return err; },
      allEvents: function () { return []; },
      allEventRows: function () { return []; },
      detailsMap: function () { return {}; },
      list: function () { return []; },
      get: function () { return null; },
      listen: function () { return function () {}; },
      dispose: function () {}
    };
  }

  /**
   * create({ config, getSession, legacy: { getEvents, getGigDetails } }) -> store
   * In band mode only `getSession` is used; the legacy getters are not kept.
   */
  function create(opts) {
    opts = opts || {};
    var resolved;
    try { resolved = resolveMode(opts.config); } catch (err) { return createFailedStore(err); }
    if (resolved.mode === 'legacy') return createLegacyStore(opts.legacy);
    return createBandStore(resolved.bandId, opts.getSession);
  }

  return {
    resolveMode: resolveMode,
    create: create,
    buildGig: buildGig,
    gigsFrom: gigsFrom,
    sortForPicker: sortForPicker,
    sortSoonestFirst: sortSoonestFirst,
    linkedLabel: linkedLabel,
    nameIsGigTitle: nameIsGigTitle,
    pickerLabel: pickerLabel,
    bannerLabel: bannerLabel,
    upcomingUnlinked: upcomingUnlinked
  };
});
