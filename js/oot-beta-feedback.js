/**
 * OOT_BETA_FEEDBACK — "Send feedback" for the outside-band beta: what a report holds, where it was sent from,
 * the tester's outbox (a report waits on the phone until the server has it), and the inbox maths
 * (filters, grouping reports about the same issue, what changed since the tester last looked).
 * No DOM and no Firestore here; index.html (the form, My feedback) and js/oot-beta-dashboard.js (the inbox) use it.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./oot-brand.js'));
  else root.OOT_BETA_FEEDBACK = factory(root.OOT_BRAND);
})(typeof self !== 'undefined' ? self : this, function (BRAND) {
  'use strict';
  // Request 277: every band sends feedback, so the replies name the team by the product's name (js/oot-brand.js).
  var TEAM = ((BRAND && BRAND.name) || 'app') + ' team', TEAM_C = 'The ' + TEAM;

  var MAX_TEXT = 2000, MAX_NOTE = 300;
  var CATEGORIES = [
    { id: 'bug', label: 'Something broke', short: 'Bug', prompt: 'What did you try, and what happened?' },
    { id: 'idea', label: 'I have an idea', short: 'Idea', prompt: 'What would make this better for your band?' },
    { id: 'other', label: 'Other feedback', short: 'Other', prompt: 'What would you like the ' + TEAM + ' to know?' }
  ];
  var STATUSES = [
    { id: 'new', label: 'New' },
    { id: 'review', label: 'In review' },
    { id: 'planned', label: 'Planned' },
    { id: 'fixed', label: 'Fixed' },
    { id: 'closed', label: 'Closed' }
  ];
  // Where a report was sent from: [area, label]. The area is the feature filter in the inbox.
  var WHERE = {
    home: ['Home', 'Home'],
    calendar: ['Calendar', 'Calendar'],
    gig_details: ['Calendar', 'Calendar → Gig details'],
    rehearsal: ['Calendar', 'Calendar → Rehearsal'],
    proposals: ['Calendar', 'Calendar → Rehearsal proposals'],
    flyer_editor: ['Flyers', 'Calendar → Make flyer'],
    flyer_view: ['Flyers', 'Calendar → View flyer'],
    flyer_share: ['Flyers', 'Calendar → Share flyer'],
    songs: ['Songs', 'Songs'],
    song_add: ['Songs', 'Songs → Add Song'],
    song_details: ['Songs', 'Songs → Song details'],
    suggestions: ['Songs', 'Songs → Song suggestions'],
    setlists: ['Setlists', 'Setlists'],
    setlist: ['Setlists', 'Setlists → Setlist'],
    chat: ['Chat', 'Chat'],
    mates: ['Mates', 'Mates'],
    invite: ['Mates', 'Mates → Invite'],
    pay: ['Pay', 'Pay'],
    images: ['Home', 'Home → Band images'],
    show: ['Home', 'Home → Tonight’s show'],
    help: ['Help', 'Help & tutorials'],
    app: ['Other', 'The app']
  };
  var AREAS = ['Home', 'Calendar', 'Flyers', 'Songs', 'Setlists', 'Chat', 'Mates', 'Pay', 'Help', 'Other'];

  function cat(id) { return CATEGORIES.filter(function (c) { return c.id === id; })[0] || CATEGORIES[2]; }
  function status(id) { return STATUSES.filter(function (s) { return s.id === id; })[0] || STATUSES[0]; }
  function where(sc) { var w = WHERE[sc] || WHERE.app; return { sc: WHERE[sc] ? sc : 'app', area: w[0], label: w[1] }; }
  function ms(v) { if (!v) return 0; if (typeof v === 'number') return v; if (v.toMillis) return v.toMillis(); return Number(v) || 0; }

  /** A report id made on the phone before sending, so a retry writes the same report (the server refuses a second copy). */
  function newId(nowMs, rand) {
    var r = '';
    for (var i = 0; i < 8; i++) r += 'abcdefghijklmnopqrstuvwxyz0123456789'.charAt(Math.floor((rand ? rand() : Math.random()) * 36));
    var t = Math.max(0, Math.floor(Number(nowMs) || 0)).toString(36);
    while (t.length < 8) t = '0' + t;
    return 'fb' + t + r;
  }
  var ID_RE = /^fb[a-z0-9]{10,30}$/;

  /** The fields a report is sent with: what the tester typed and chose, and the context they were shown. */
  function report(form, ctx) {
    var text = String(form.text || '').trim();
    if (!text) return { error: 'Write a few words first.' };
    if (text.length > MAX_TEXT) return { error: 'That’s over ' + MAX_TEXT + ' characters. Shorten it a little.' };
    var w = where(ctx.sc);
    return {
      doc: {
        uid: String(ctx.uid), name: String(ctx.name || '').slice(0, 80), b: String(ctx.band), bn: String(ctx.bandName || '').slice(0, 80),
        cat: cat(form.cat).id, text: text, sc: w.sc, where: w.label, build: String(ctx.build || 'unknown').slice(0, 40),
        ct: Math.round(Number(ctx.nowMs) || 0), shot: !!form.shot, status: 'new'
      }
    };
  }
  /** What the tester is shown before sending ("Sent with your report"). */
  function contextLines(ctx, hasShot) {
    return [
      ['Where', where(ctx.sc).label],
      ['Build', String(ctx.build || 'unknown')],
      ['Time', fmtWhen(ctx.nowMs)],
      ['From', String(ctx.name || 'You') + (ctx.bandName ? ' · ' + ctx.bandName : '')],
      ['Screenshot', hasShot ? 'The one you chose' : 'None']
    ];
  }
  function fmtWhen(t) {
    if (!t) return '—';
    return new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  }

  // ── The outbox: a report stays on the phone (text, choice, screenshot) until the server confirms it. ──
  function outboxKey(uid) { return 'oot-fb-outbox:' + uid; }
  function readJSON(store, key, dflt) { try { var v = store && store.getItem(key); return v ? JSON.parse(v) : dflt; } catch (e) { return dflt; } }
  function writeJSON(store, key, v) { try { if (store) store.setItem(key, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function outbox(store, uid) { var o = readJSON(store, outboxKey(uid), []); return Array.isArray(o) ? o.filter(function (x) { return x && ID_RE.test(x.id); }) : []; }
  function queue(store, uid, item) {
    var o = outbox(store, uid).filter(function (x) { return x.id !== item.id; }); o.push(item);
    if (writeJSON(store, outboxKey(uid), o)) return true;
    // A screenshot can be too big for the phone's storage: keep the words at least.
    o[o.length - 1] = Object.assign({}, item, { shotData: '', shotDropped: !!item.shotData });
    return writeJSON(store, outboxKey(uid), o);
  }
  function unqueue(store, uid, id) { writeJSON(store, outboxKey(uid), outbox(store, uid).filter(function (x) { return x.id !== id; })); }
  // The unsent words in the form (kept if they close it, or the app, before sending).
  function draftKey(uid) { return 'oot-fb-draft:' + uid; }

  // ── Inbox maths ──
  function norm(r) {
    return Object.assign({}, r, { atMs: ms(r.at) || Number(r.ct) || 0, statusAtMs: ms(r.statusAt) || ms(r.at) || 0, area: where(r.sc).area, groupKey: r.group || r.id });
  }
  function filter(reports, f) {
    f = f || {};
    return reports.map(norm).filter(function (r) {
      return (!f.cat || f.cat === 'all' || r.cat === f.cat)
        && (!f.area || f.area === 'all' || r.area === f.area)
        && (!f.band || f.band === 'all' || r.b === f.band)
        && (!f.status || f.status === 'all' || (f.status === 'open' ? (r.status !== 'fixed' && r.status !== 'closed') : r.status === f.status));
    });
  }
  /** Reports about the same issue together, each keeping its own words; newest group first. */
  function groups(reports) {
    var by = {}, order = [];
    reports.map(norm).forEach(function (r) { if (!by[r.groupKey]) { by[r.groupKey] = []; order.push(r.groupKey); } by[r.groupKey].push(r); });
    return order.map(function (k) {
      var rs = by[k].sort(function (a, b) { return a.atMs - b.atMs || String(a.id).localeCompare(b.id); });
      var lead = rs.filter(function (r) { return r.id === k; })[0] || rs[0];
      var people = {}; rs.forEach(function (r) { people[r.uid] = 1; });
      var bands = {}; rs.forEach(function (r) { bands[r.bn || r.b] = 1; });
      return { key: k, lead: lead, reports: rs, people: Object.keys(people).length, bands: Object.keys(bands), latestAt: rs[rs.length - 1].atMs,
        status: lead.status || 'new', cats: rs.map(function (r) { return r.cat; }).filter(function (c, i, a) { return a.indexOf(c) === i; }) };
    }).sort(function (a, b) { return b.latestAt - a.latestAt; });
  }
  function counts(reports) {
    var c = { all: 0, bug: 0, idea: 0, other: 0, open: 0 };
    reports.map(norm).forEach(function (r) { c.all++; c[r.cat] = (c[r.cat] || 0) + 1; if (r.status !== 'fixed' && r.status !== 'closed') c.open++; });
    return c;
  }
  /** A status change the admin makes; Fixed carries the build to retest on and a short note. */
  function statusChange(next, fixBuild, fixNote) {
    var s = status(next).id;
    var ch = { status: s };
    if (s === 'fixed') {
      var b = String(fixBuild || '').trim(), n = String(fixNote || '').trim();
      if (!b) return { error: 'Add the build the fix is in, so they know what to retest.' };
      if (n.length > MAX_NOTE) return { error: 'Keep the note under ' + MAX_NOTE + ' characters.' };
      ch.fixBuild = b.slice(0, 40); ch.fixNote = n;
    }
    return { change: ch };
  }
  /** What the tester reads about one report in My feedback. */
  function testerLine(r) {
    var s = status(r.status);
    var note = String(r.fixNote || '').trim(), end = function (t) { return /[.!?]$/.test(t) ? t : t + '.'; };
    if (s.id === 'fixed') return end('Fixed' + (r.fixBuild ? ' in build ' + r.fixBuild : '') + (note ? ' — ' + note : '')) + ' Please try it again.';
    if (s.id === 'review') return TEAM_C + ' is looking at this.';
    if (s.id === 'planned') return 'Planned — it’s on the list.';
    if (s.id === 'closed') return 'Closed.' + (note ? ' ' + end(note) : '');
    return 'Received. ' + TEAM_C + ' will look at it.';
  }
  /** Reports whose status changed since the tester last opened My feedback. */
  function updates(reports, seenAt) {
    var seen = Number(seenAt) || 0;
    return reports.map(norm).filter(function (r) { return r.status && r.status !== 'new' && r.statusAtMs > seen; });
  }

  return {
    MAX_TEXT: MAX_TEXT, MAX_NOTE: MAX_NOTE, CATEGORIES: CATEGORIES, STATUSES: STATUSES, WHERE: WHERE, AREAS: AREAS, ID_RE: ID_RE,
    cat: cat, status: status, where: where, newId: newId, report: report, contextLines: contextLines, fmtWhen: fmtWhen,
    outbox: outbox, queue: queue, unqueue: unqueue, outboxKey: outboxKey, draftKey: draftKey,
    filter: filter, groups: groups, counts: counts, statusChange: statusChange, testerLine: testerLine, updates: updates, norm: norm
  };
});
